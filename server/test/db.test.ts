import { Database } from 'bun:sqlite';
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { eq, inArray, is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { type DrizzleSQLiteSnapshotJSON, generateSQLiteDrizzleJson, generateSQLiteMigration } from 'drizzle-kit/api';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { DB_BACKUP_FILE, DB_FILE, open, openDatabase, openMemoryDatabase, STATEMENT_CACHE_SIZE } from '../src/db/database.ts';
import { migrate, type Migration } from '../src/db/migrate.ts';
import { MIGRATIONS } from '../src/db/migrations/index.ts';
import * as schema from '../src/db/schema.ts';
import { log } from '../src/log.ts';

const { issueEvent, issueSession, notification, researchJob, routine, workspace } = schema;

const root = mkdtempSync(join(tmpdir(), 'dev-agent-db-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/**
 * 원본 연결로 한 번만 돌릴 질의. Bun 의 `query()` 는 문장을 20개까지만 기억해 그 뒤 문장은 정리되지 않는다 —
 * 표마다 PRAGMA 를 돌리면 그 수를 넘으니 문장을 바로 정리한다.
 */
function pragma<T>(sqlite: Database, sql: string): T[] {
  const stmt = sqlite.prepare<T, []>(sql);
  try {
    return stmt.all();
  } finally {
    stmt.finalize();
  }
}

function home(name: string): string {
  return mkdtempSync(join(root, `${name}-`));
}

const TABLES = [
  'agent_skill',
  'bot_setting',
  'claude_usage',
  'issue_event',
  'issue_session',
  'maintain_turn',
  'mcp_server',
  'notification',
  'pr_review',
  'research_job',
  'routine',
  'workspace',
  'workspace_turn',
];

describe('스키마', () => {
  test('빈 DB 에 테이블 13개를 만든다', () => {
    const d = openMemoryDatabase();
    const names = d.sqlite
      .query<{ name: string }, []>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'schema_migration' ORDER BY name",
      )
      .all()
      .map((r) => r.name);
    expect(names).toEqual(TABLES);
    expect(d.migrated.applied).toEqual(MIGRATIONS.map((m) => m.tag));
    d.close();
  });

  test('시각은 밀리초 정수로 저장되고 Date 로 읽힌다', () => {
    const d = openMemoryDatabase();
    const before = Date.now();
    d.db.insert(notification).values({ kind: 'system', level: 'info', title: '시작' }).run();
    const row = d.db.select().from(notification).get();
    expect(row?.createdAt).toBeInstanceOf(Date);
    expect(row!.createdAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(row!.createdAt.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
    // API 응답에서는 ISO 문자열이 된다
    expect(JSON.parse(JSON.stringify(row)).createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    const raw = d.sqlite.query<{ created_at: number }, []>('SELECT created_at FROM notification').get();
    expect(Number.isInteger(raw?.created_at)).toBe(true);
    d.close();
  });

  test('기본값과 참·거짓', () => {
    const d = openMemoryDatabase();
    d.db.insert(workspace).values({ name: '논문', path: '/tmp/paper' }).run();
    const w = d.db.select().from(workspace).get();
    expect(w).toMatchObject({ id: 1, mode: 'bypass', opsMcp: false, mcpServers: null, skills: null });

    d.db.insert(researchJob).values({ question: 'q', projects: 'a/b', state: 'NEW' }).run();
    const j = d.db.select().from(researchJob).get();
    expect(j).toMatchObject({ rootId: 0, kind: 'doc', notify: false, verify: false, turns: 0, startedAt: null });

    d.db.insert(routine).values({ name: 'r', question: 'q', projects: 'a/b', runAt: '09:00' }).run();
    expect(d.db.select().from(routine).get()).toMatchObject({ enabled: true, notify: false, verify: null });
    d.close();
  });

  test('같은 이슈의 세션은 하나만', () => {
    const d = openMemoryDatabase();
    const row = { projectPath: 'a/b', issueNumber: 7, state: 'NEW' };
    d.db.insert(issueSession).values(row).run();
    expect(() => d.db.insert(issueSession).values(row).run()).toThrow();
    d.db.insert(issueSession).values({ ...row, issueNumber: 8 }).run();
    d.close();
  });

  test('지운 행의 id 를 다시 쓰지 않는다', () => {
    const d = openMemoryDatabase();
    d.db.insert(issueSession).values({ projectPath: 'a/b', issueNumber: 1, state: 'NEW' }).run();
    d.db.insert(issueSession).values({ projectPath: 'a/b', issueNumber: 2, state: 'NEW' }).run();
    d.db.delete(issueSession).where(eq(issueSession.id, 2)).run();
    const next = d.db.insert(issueSession).values({ projectPath: 'a/b', issueNumber: 3, state: 'NEW' }).returning().get();
    expect(next.id).toBe(3);
    d.close();
  });

  test('이벤트의 세션 번호는 30억대까지 담는다', () => {
    const d = openMemoryDatabase();
    const sessionId = 3_000_000_000 + 12;
    d.db.insert(issueEvent).values({ sessionId, kind: 'INFO', message: '작업 공간' }).run();
    expect(d.db.select().from(issueEvent).where(eq(issueEvent.sessionId, sessionId)).get()?.message).toBe('작업 공간');
    d.close();
  });

  test('고치면 updated_at 이 바뀐다', async () => {
    const d = openMemoryDatabase();
    d.db.insert(workspace).values({ name: 'w', path: '/p', updatedAt: new Date(1000) }).run();
    d.db.update(workspace).set({ name: 'w2' }).where(eq(workspace.id, 1)).run();
    expect(d.db.select().from(workspace).get()!.updatedAt.getTime()).toBeGreaterThan(1000);
    d.close();
  });
});

describe('DB 파일', () => {
  test('첫 기동에 파일을 만들고, 다시 열면 그대로 쓴다', () => {
    const h = home('first');
    const first = openDatabase(h);
    expect(existsSync(join(h, DB_FILE))).toBe(true);
    expect(first.migrated.applied.length).toBe(MIGRATIONS.length);
    expect(first.migrated.backup).toBeNull();
    expect(first.sqlite.query<{ journal_mode: string }, []>('PRAGMA journal_mode').get()?.journal_mode).toBe('wal');
    first.db.insert(notification).values({ kind: 'system', level: 'info', title: '남는다' }).run();
    first.close();

    const again = openDatabase(h);
    expect(again.migrated.applied).toEqual([]);
    expect(again.db.select().from(notification).get()?.title).toBe('남는다');
    // 새로 적용할 것이 없으면 사본을 뜨지 않는다
    expect(existsSync(join(h, DB_BACKUP_FILE))).toBe(false);
    again.close();
  });
});

describe('닫기', () => {
  /** Windows 에서는 문장이 남은 채 닫으면 DB 파일이 잠겨 있다 — 어느 OS 에서나 같은 조건을 확인한다. */
  test('Drizzle 로 질의한 뒤에도 남는 문장 없이 닫힌다', () => {
    const h = home('close');
    const d = openDatabase(h);
    d.db.insert(notification).values({ kind: 'system', level: 'info', title: 'a' }).run();
    d.db.select().from(notification).all();
    d.db.update(notification).set({ title: 'b' }).where(eq(notification.id, 1)).run();
    d.db.transaction((tx) => {
      tx.insert(notification).values({ kind: 'system', level: 'info', title: 'c' }).run();
    });
    expect(d.db.select().from(notification).all().map((n) => n.title)).toEqual(['b', 'c']);
    // 닫기는 엄격하게 닫아 보고(close(true)), 정리되지 않은 문장이 있으면 경고를 찍는다
    const warn = spyOn(log, 'warn');
    try {
      d.close();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
    rmSync(h, { recursive: true, force: true });
    expect(existsSync(h)).toBe(false);
  });

  /** Bun 의 `query()` 캐시는 20개뿐이라 그 뒤 문장은 정리되지 않았다(실측) — 질의 모양이 많아도 남는 문장이 없어야 한다. */
  test('질의 모양이 많아도(캐시 상한을 넘겨도) 남는 문장 없이 닫힌다', () => {
    const h = home('close-many');
    const d = openDatabase(h);
    d.db.insert(notification).values({ kind: 'system', level: 'info', title: 'a' }).run();
    // inArray 는 값 개수마다 SQL 이 다르다 → 서로 다른 질의 STATEMENT_CACHE_SIZE + 10 개
    for (let n = 1; n <= STATEMENT_CACHE_SIZE + 10; n++) {
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      expect(d.db.select().from(notification).where(inArray(notification.id, ids)).all()).toHaveLength(1);
    }
    // 밀려나 정리된 모양을 다시 써도 된다
    expect(d.db.select().from(notification).where(inArray(notification.id, [1])).all()).toHaveLength(1);
    const warn = spyOn(log, 'warn');
    try {
      d.close();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
    rmSync(h, { recursive: true, force: true });
    expect(existsSync(h)).toBe(false);
  });

  test('같은 SQL 을 여러 번 돌려도 값이 섞이지 않는다', () => {
    const d = openMemoryDatabase();
    for (const title of ['x', 'y', 'z']) {
      d.db.insert(notification).values({ kind: 'k', level: 'info', title }).run();
    }
    const byId = (n: number) => d.db.select().from(notification).where(eq(notification.id, n)).get()?.title;
    expect([byId(1), byId(3), byId(2), byId(9)]).toEqual(['x', 'z', 'y', undefined]);
    d.close();
  });
});

describe('마이그레이션', () => {
  const V1: Migration = { tag: '0000_a', sql: 'CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT);' };
  const V2: Migration = {
    tag: '0001_b',
    sql: 'ALTER TABLE t ADD COLUMN n INTEGER DEFAULT 0 NOT NULL;\n--> statement-breakpoint\nCREATE INDEX idx_t_n ON t (n);',
  };

  test('적용하지 않은 것만 순서대로 적용한다', () => {
    const sqlite = new Database(':memory:');
    expect(migrate(sqlite, [V1]).applied).toEqual(['0000_a']);
    expect(migrate(sqlite, [V1]).applied).toEqual([]);
    expect(migrate(sqlite, [V1, V2]).applied).toEqual(['0001_b']);
    sqlite.run("INSERT INTO t (v) VALUES ('x')");
    expect(sqlite.query<{ n: number }, []>('SELECT n FROM t').get()?.n).toBe(0);
    sqlite.close();
  });

  test('실패한 마이그레이션은 흔적을 남기지 않는다', () => {
    const sqlite = new Database(':memory:');
    migrate(sqlite, [V1]);
    const broken: Migration = {
      tag: '0001_broken',
      sql: 'ALTER TABLE t ADD COLUMN ok INTEGER;\n--> statement-breakpoint\nALTER TABLE missing ADD COLUMN x INTEGER;',
    };
    expect(() => migrate(sqlite, [V1, broken])).toThrow('0001_broken');
    const columns = sqlite.query<{ name: string }, []>('PRAGMA table_info(t)').all().map((c) => c.name);
    expect(columns).toEqual(['id', 'v']);
    expect(sqlite.query('SELECT tag FROM schema_migration').all()).toEqual([{ tag: '0000_a' }]);
    sqlite.close();
  });

  test('여럿을 올리다 하나가 실패하면 앞의 것도 적용되지 않는다', () => {
    const sqlite = new Database(':memory:');
    migrate(sqlite, [V1]);
    const broken: Migration = { tag: '0002_broken', sql: 'ALTER TABLE missing ADD COLUMN x INTEGER;' };
    expect(() => migrate(sqlite, [V1, V2, broken])).toThrow('0002_broken');
    expect(sqlite.query('SELECT tag FROM schema_migration').all()).toEqual([{ tag: '0000_a' }]);
    expect(sqlite.query<{ name: string }, []>('PRAGMA table_info(t)').all().map((c) => c.name)).toEqual(['id', 'v']);
    sqlite.close();
  });

  test('올리다 실패한 뒤 다시 띄워도 사본은 올리기 전 모습이다', () => {
    const h = home('retry');
    const file = join(h, DB_FILE);
    const backup = join(h, DB_BACKUP_FILE);
    open(file, [V1], backup).close();
    const broken: Migration = { tag: '0002_broken', sql: 'ALTER TABLE missing ADD COLUMN x INTEGER;' };

    for (let attempt = 0; attempt < 2; attempt++) {
      // 감시자가 다시 띄우는 경우처럼 두 번 실패한다
      expect(() => open(file, [V1, V2, broken], backup)).toThrow(backup);
      const kept = new Database(backup, { readonly: true });
      expect(kept.query('SELECT tag FROM schema_migration').all()).toEqual([{ tag: '0000_a' }]);
      kept.close();
    }
    // 원본도 그대로라 옛 버전으로 다시 열 수 있다
    const old = open(file, [V1], backup);
    expect(old.migrated.applied).toEqual([]);
    old.close();
  });

  test('테이블을 다시 만드는 마이그레이션이 자식 행을 지우지 않는다', () => {
    const sqlite = new Database(':memory:');
    sqlite.run('PRAGMA foreign_keys = ON');
    const base: Migration = {
      tag: '0000_fk',
      sql: [
        'CREATE TABLE parent (id INTEGER PRIMARY KEY, name TEXT);',
        'CREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL REFERENCES parent(id) ON DELETE CASCADE);',
      ].join('\n--> statement-breakpoint\n'),
    };
    migrate(sqlite, [base]);
    sqlite.run("INSERT INTO parent (id, name) VALUES (1, 'p')");
    sqlite.run('INSERT INTO child (id, parent_id) VALUES (10, 1)');

    // drizzle-kit 이 컬럼 형식을 바꿀 때 만드는 모양: 새 테이블로 옮기고 옛 테이블을 지운다
    const rebuild: Migration = {
      tag: '0001_rebuild',
      sql: [
        'PRAGMA foreign_keys=OFF;',
        'CREATE TABLE __new_parent (id INTEGER PRIMARY KEY, name TEXT NOT NULL);',
        'INSERT INTO __new_parent (id, name) SELECT id, name FROM parent;',
        'DROP TABLE parent;',
        'ALTER TABLE __new_parent RENAME TO parent;',
        'PRAGMA foreign_keys=ON;',
      ].join('\n--> statement-breakpoint\n'),
    };
    migrate(sqlite, [base, rebuild]);
    expect(sqlite.query('SELECT id, parent_id FROM child').all()).toEqual([{ id: 10, parent_id: 1 }]);
    // 끝나면 외래 키 검사가 다시 켜져 있다
    expect(sqlite.query<{ foreign_keys: number }, []>('PRAGMA foreign_keys').get()?.foreign_keys).toBe(1);
    expect(() => sqlite.run('INSERT INTO child (id, parent_id) VALUES (11, 99)')).toThrow();
    sqlite.close();
  });

  test('외래 키가 어긋나게 되는 마이그레이션은 적용하지 않는다', () => {
    const sqlite = new Database(':memory:');
    sqlite.run('PRAGMA foreign_keys = ON');
    const base: Migration = {
      tag: '0000_fk',
      sql: 'CREATE TABLE parent (id INTEGER PRIMARY KEY);\n--> statement-breakpoint\nCREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES parent(id));',
    };
    migrate(sqlite, [base]);
    sqlite.run('INSERT INTO parent (id) VALUES (1)');
    sqlite.run('INSERT INTO child (id, parent_id) VALUES (10, 1)');
    const orphaning: Migration = { tag: '0001_orphan', sql: 'DELETE FROM parent;' };
    expect(() => migrate(sqlite, [base, orphaning])).toThrow('외래 키');
    expect(sqlite.query('SELECT count(*) AS n FROM parent').get()).toEqual({ n: 1 });
    sqlite.close();
  });

  test('더 새 버전이 쓰던 DB 는 손대지 않고 거부한다', () => {
    const sqlite = new Database(':memory:');
    migrate(sqlite, [V1, V2]);
    expect(() => migrate(sqlite, [V1])).toThrow('더 새 버전');
    sqlite.close();
  });

  test('쓰던 DB 를 올릴 때는 적용 전의 사본을 떠 둔다', () => {
    const h = home('upgrade');
    const file = join(h, DB_FILE);
    const backup = join(h, DB_BACKUP_FILE);

    const v1 = open(file, [V1], backup);
    expect(v1.migrated.backup).toBeNull();
    v1.sqlite.run("INSERT INTO t (v) VALUES ('옛 값')");
    v1.close();

    const v2 = open(file, [V1, V2], backup);
    expect(v2.migrated.backup).toBe(backup);
    v2.close();

    // 사본은 올리기 전 모습이다: 값은 있고 새 컬럼은 없다
    const old = new Database(backup, { readonly: true });
    expect(old.query<{ v: string }, []>('SELECT v FROM t').get()?.v).toBe('옛 값');
    expect(old.query<{ name: string }, []>('PRAGMA table_info(t)').all().map((c) => c.name)).toEqual(['id', 'v']);
    old.close();
  });
});

describe('마이그레이션 목록', () => {
  const dir = resolve(import.meta.dir, '../src/db/migrations');

  test('만든 SQL 파일이 모두 목록에 있다', () => {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .map((f) => f.slice(0, -4))
      .sort();
    expect(MIGRATIONS.map((m) => m.tag)).toEqual(files);
    for (const m of MIGRATIONS) {
      expect(m.sql, m.tag).toBe(readFileSync(join(dir, `${m.tag}.sql`), 'utf8'));
    }
  });

  /**
   * `schema.ts` 를 고치고 `bun run db:generate` 를 잊으면 여기서 걸린다: drizzle-kit 이 마지막 스냅샷과 지금 스키마를
   * 비교해 만들 SQL 이 없어야 한다(기본값·인덱스의 컬럼·유일 여부처럼 아래 테스트가 못 보는 차이까지 잡는다).
   */
  test('schema.ts 를 고치고 만들지 않은 마이그레이션이 없다', async () => {
    const journal = JSON.parse(readFileSync(join(dir, 'meta/_journal.json'), 'utf8')) as {
      entries: { idx: number; tag: string }[];
    };
    const last = journal.entries.reduce((a, b) => (b.idx > a.idx ? b : a));
    const snapshotFile = join(dir, 'meta', `${String(last.idx).padStart(4, '0')}_snapshot.json`);
    const previous = JSON.parse(readFileSync(snapshotFile, 'utf8')) as DrizzleSQLiteSnapshotJSON;
    const current = await generateSQLiteDrizzleJson(schema, previous.id);
    expect(await generateSQLiteMigration(previous, current)).toEqual([]);
  });

  /** 마이그레이션 SQL 이 실제로 만드는 것이 스키마와 같은지(테이블·컬럼·NOT NULL·기본 키·인덱스의 이름과 유일 여부). */
  test('마이그레이션을 적용한 DB 가 schema.ts 와 같다', () => {
    const d = openMemoryDatabase();
    const tables = (Object.values(schema) as unknown[]).filter((v): v is SQLiteTable => is(v, SQLiteTable));
    expect(tables.map((t) => getTableConfig(t).name).sort()).toEqual(TABLES);

    for (const table of tables) {
      const config = getTableConfig(table);
      const expected = config.columns
        .map((c) => ({ name: c.name, type: c.getSQLType().toUpperCase(), notnull: c.notNull ? 1 : 0, pk: c.primary ? 1 : 0 }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const actual = pragma<{ name: string; type: string; notnull: number; pk: number }>(d.sqlite, `PRAGMA table_info(${config.name})`)
        .map((c) => ({ name: c.name, type: c.type.toUpperCase(), notnull: c.notnull, pk: c.pk }))
        .sort((a, b) => a.name.localeCompare(b.name));
      expect(actual, config.name).toEqual(expected);

      const indexes = pragma<{ name: string; unique: number }>(d.sqlite, `PRAGMA index_list(${config.name})`)
        .filter((i) => !i.name.startsWith('sqlite_autoindex_'))
        .map((i) => `${i.name}${i.unique === 1 ? ' (unique)' : ''}`)
        .sort();
      const declared = config.indexes.map((i) => `${i.config.name}${i.config.unique ? ' (unique)' : ''}`).sort();
      expect(indexes, config.name).toEqual(declared);
    }
    d.close();
  });
});
