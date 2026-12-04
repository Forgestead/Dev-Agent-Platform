import { Database } from 'bun:sqlite';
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
    return {
      db: drizzle({ client: sqlite, schema }),
      sqlite,
      file,
      migrated,
      close: () => sqlite.close(),
    };
  } catch (e) {
    sqlite.close();
    throw e;
  }
}
