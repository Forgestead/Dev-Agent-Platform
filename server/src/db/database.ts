import { Database, type Statement } from 'bun:sqlite';
import { drizzle, type BunSQLiteDatabase } from 'drizzle-orm/bun-sqlite';
import { join } from 'node:path';

import { log } from '../log.ts';
import { migrate, type MigrateResult, type Migration } from './migrate.ts';
import { MIGRATIONS } from './migrations/index.ts';
import * as schema from './schema.ts';

export const DB_FILE = 'dev-agent.db';
/** 버전을 올리기 직전의 사본. 올린 뒤 문제가 있으면 이 파일로 되돌린다. */
export const DB_BACKUP_FILE = 'dev-agent.db.before-upgrade';

export type Db = BunSQLiteDatabase<typeof schema>;

export interface AppDatabase {
  /** 형식이 붙은 질의(Drizzle). 기능 코드는 이것을 쓴다. */
  readonly db: Db;
  /** 원본 연결. 마이그레이션·사본·닫기처럼 Drizzle 밖의 일에만 쓴다. */
  readonly sqlite: Database;
  readonly file: string;
  readonly migrated: MigrateResult;
  close(): void;
}

/** 홈 폴더의 DB 파일을 열고(없으면 만든다) 마이그레이션을 적용한다. */
export function openDatabase(home: string): AppDatabase {
  const file = join(home, DB_FILE);
  return open(file, MIGRATIONS, join(home, DB_BACKUP_FILE));
}

/** 메모리 DB(테스트용). 닫으면 사라진다. */
export function openMemoryDatabase(migrations: readonly Migration[] = MIGRATIONS): AppDatabase {
  return open(':memory:', migrations);
}

export function open(file: string, migrations: readonly Migration[], backupFile?: string): AppDatabase {
  const sqlite = new Database(file, { create: true, strict: true });
  try {
    // WAL: 읽는 쪽이 쓰는 쪽을 막지 않는다. 화면 폴링(읽기)과 에이전트 이벤트 기록(쓰기)이 겹친다.
    sqlite.run('PRAGMA journal_mode = WAL');
    // WAL 에서는 NORMAL 로도 DB 가 깨지지 않는다(정전 때 마지막 몇 건을 잃을 수 있을 뿐).
    sqlite.run('PRAGMA synchronous = NORMAL');
    // 다른 연결(사본 뜨기, sqlite3 로 들여다보기)이 잠근 동안 바로 실패하지 않고 기다린다.
    sqlite.run('PRAGMA busy_timeout = 5000');
    sqlite.run('PRAGMA foreign_keys = ON');
    const migrated = migrate(sqlite, migrations, backupFile);
    if (migrated.backup !== null) {
      log.info(`DB 를 올리기 전 사본: ${migrated.backup}`);
    }
    const statements = new StatementCache(sqlite);
    return {
      db: drizzle({ client: cachingClient(sqlite, statements), schema }),
      sqlite,
      file,
      migrated,
      close: () => {
        statements.finalizeAll();
        closeCleanly(sqlite);
      },
    };
  } catch (e) {
    sqlite.close();
    throw e;
  }
}

/** 기억해 둘 문장 수. 질의 모양(SQL 글)이 이보다 많아지면 가장 오래 쓰지 않은 문장을 정리한다. */
export const STATEMENT_CACHE_SIZE = 500;

/**
 * Drizzle 이 쓰는 문장 캐시. Drizzle 은 질의마다 `prepare` 로 문장을 새로 만들고 정리하지 않는다 → 그 문장이 남아 있는 동안
 * `close()` 를 해도 연결이 실제로는 닫히지 않고, Windows 에서는 DB 파일이 잠긴 채 남는다(실측: 닫은 뒤 폴더를 못 지움).
 * 같은 SQL 이면 문장을 다시 쓰고, 닫을 때 모두 정리한다.
 *
 * Bun 의 `query()` 도 같은 일을 하지만 **20개까지만 기억하고, 그 뒤로는 기억하지도 정리하지도 않는 문장을 돌려준다**
 * (`Database.MAX_QUERY_CACHE_SIZE`, 실측: 서로 다른 질의 30개 뒤 `close(true)` 가 "database is locked"). 앱의 질의 모양은
 * 그보다 훨씬 많으니(`inArray` 는 값 개수마다 SQL 이 다르다) 여기서 따로 기억한다.
 *
 * 밀려난 문장은 바로 정리한다 — Drizzle 은 문장을 받은 자리에서 실행하고 들고 있지 않으므로 안전하다.
 * 그래서 Drizzle 의 `.prepare()`(문장을 들고 있다가 나중에 실행)는 쓰지 않는다.
 */
class StatementCache {
  readonly #sqlite: Database;
  /** 넣은 순서 = 쓴 순서(쓸 때마다 뒤로 옮긴다). 맨 앞이 가장 오래 쓰지 않은 것. */
  readonly #statements = new Map<string, Statement>();

  constructor(sqlite: Database) {
    this.#sqlite = sqlite;
  }

  get(sql: string): Statement {
    const found = this.#statements.get(sql);
    if (found !== undefined) {
      this.#statements.delete(sql);
      this.#statements.set(sql, found);
      return found;
    }
    const stmt = this.#sqlite.prepare(sql);
    this.#statements.set(sql, stmt);
    if (this.#statements.size > STATEMENT_CACHE_SIZE) {
      const [oldest, old] = this.#statements.entries().next().value!;
      this.#statements.delete(oldest);
      old.finalize();
    }
    return stmt;
  }

  finalizeAll(): void {
    for (const stmt of this.#statements.values()) {
      stmt.finalize();
    }
    this.#statements.clear();
  }
}

/** Drizzle 에 넘길 연결: `prepare` 만 {@link StatementCache} 로 돌린다. */
function cachingClient(sqlite: Database, statements: StatementCache): Database {
  return new Proxy(sqlite, {
    get(target, prop) {
      if (prop === 'prepare') {
        return (sql: string) => statements.get(sql);
      }
      const value: unknown = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** 정리되지 않은 문장이 남아 있으면 알리고 닫는다(그때는 문장이 사라질 때 연결이 닫힌다). */
function closeCleanly(sqlite: Database): void {
  try {
    sqlite.close(true);
  } catch (e) {
    log.warn(`DB 를 바로 닫지 못했습니다(정리되지 않은 질의가 있습니다): ${(e as Error).message}`);
    sqlite.close();
  }
}
