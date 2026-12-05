import type { Database } from 'bun:sqlite';
import { existsSync, rmSync } from 'node:fs';

import { log } from '../log.ts';

/** 마이그레이션 하나. `sql` 은 drizzle-kit 이 만든 파일 내용이다(문장 사이에 `--> statement-breakpoint`). */
export interface Migration {
  readonly tag: string;
  readonly sql: string;
}

export interface MigrateResult {
  /** 이번에 적용한 마이그레이션 이름 */
  readonly applied: readonly string[];
  /** 적용 전에 떠 둔 사본의 경로(이미 쓰던 DB 를 올릴 때만) */
  readonly backup: string | null;
}

const BREAKPOINT = '--> statement-breakpoint';

/**
 * 아직 적용하지 않은 마이그레이션을 순서대로 적용한다.
 *
 * - **전부 한 트랜잭션**이다: 하나라도 실패하면 DB 는 올리기 전 그대로다. 반쯤 올라간 DB 가 생기지 않으므로,
 *   다시 띄워도 사본(`backupFile`)은 언제나 올리기 전 모습이다.
 * - 이 실행 파일이 모르는 마이그레이션이 DB 에 적용돼 있으면(더 새 버전이 쓰던 DB) 손대지 않고 오류를 낸다.
 * - 이미 쓰던 DB 를 올릴 때는 적용 전에 사본을 떠 둔다(`backupFile` 을 준 경우).
 * - 적용하는 동안 외래 키 검사를 끈다. drizzle-kit 은 테이블을 다시 만드는 마이그레이션에 `PRAGMA foreign_keys=OFF` 를
 *   넣는데, SQLite 는 트랜잭션 안의 그 문장을 무시한다 — 켜진 채 부모 테이블을 지우면 자식 행이 함께 지워진다.
 *   그래서 트랜잭션 밖에서 끄고, 끝나기 전에 `foreign_key_check` 로 어긋난 행이 없는지 본다.
 */
export function migrate(sqlite: Database, migrations: readonly Migration[], backupFile?: string): MigrateResult {
  sqlite.run(
    'CREATE TABLE IF NOT EXISTS schema_migration (tag TEXT PRIMARY KEY NOT NULL, applied_at INTEGER NOT NULL)',
  );
  const done = new Set(
    sqlite
      .query<{ tag: string }, []>('SELECT tag FROM schema_migration')
      .all()
      .map((r) => r.tag),
  );

  const known = new Set(migrations.map((m) => m.tag));
  const unknown = [...done].filter((tag) => !known.has(tag)).sort();
  if (unknown.length > 0) {
    throw new Error(
      `이 DB 는 더 새 버전의 Dev Agent 가 쓰던 것입니다(모르는 마이그레이션: ${unknown.join(', ')}). 새 버전으로 실행하세요.`,
    );
  }

  const pending = migrations.filter((m) => !done.has(m.tag));
  if (pending.length === 0) {
    return { applied: [], backup: null };
  }

  let backup: string | null = null;
  if (done.size > 0 && backupFile !== undefined) {
    backup = snapshot(sqlite, backupFile);
  }

  const foreignKeys = sqlite.query<{ foreign_keys: number }, []>('PRAGMA foreign_keys').get()?.foreign_keys === 1;
  const mark = sqlite.query('INSERT INTO schema_migration (tag, applied_at) VALUES (?, ?)');
  let current = '';
  const applyAll = sqlite.transaction(() => {
    for (const m of pending) {
      current = m.tag;
      for (const statement of m.sql.split(BREAKPOINT)) {
        if (statement.trim() !== '') {
          sqlite.run(statement);
        }
      }
      mark.run(m.tag, Date.now());
    }
    const broken = sqlite.query('PRAGMA foreign_key_check').all();
    if (broken.length > 0) {
      throw new Error(`외래 키가 맞지 않는 행이 ${broken.length}건 생깁니다`);
    }
  });

  sqlite.run('PRAGMA foreign_keys = OFF');
  try {
    applyAll();
  } catch (e) {
    const kept = backup === null ? '' : `, 올리기 전 사본: ${backup}`;
    throw new Error(
      `마이그레이션 ${current} 을 적용하지 못했습니다(DB 는 바뀌지 않았습니다${kept}): ${(e as Error).message}`,
    );
  } finally {
    sqlite.run(`PRAGMA foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}`);
  }

  for (const m of pending) {
    log.info(`DB 마이그레이션 적용: ${m.tag}`);
  }
  return { applied: pending.map((m) => m.tag), backup };
}

/** DB 전체를 다른 파일로 뜬다(쓰는 중이어도 일관된 사본). 같은 이름의 옛 사본은 덮어쓴다. */
export function snapshot(sqlite: Database, file: string): string {
  if (existsSync(file)) {
    rmSync(file);
  }
  sqlite.query('VACUUM INTO ?').run(file);
  return file;
}
