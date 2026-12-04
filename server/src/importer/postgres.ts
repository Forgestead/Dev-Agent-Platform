import { SQL, type TransactionSQL } from 'bun';

import type { ImportSource } from './importer.ts';

/** 이어 읽기 키를 원본 컬럼 형식으로 바꿀 때 쓰는 형식(information_schema 의 data_type). 그 밖의 형식은 그대로 넘긴다. */
const CASTABLE = new Set(['bigint', 'integer', 'smallint', 'text', 'character varying']);

/** 원본 테이블·컬럼 이름(information_schema 에서 온 것)을 SQL 식별자로. */
function ident(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/**
 * 옛 설치의 PostgreSQL(읽기 전용). 하나의 트랜잭션(REPEATABLE READ READ ONLY) 안에서 읽으므로, 옮기는 동안 원본에 기록이 생겨도
 * 같은 시점의 모습을 읽는다. 원본에는 아무것도 쓰지 않는다.
 */
class PostgresSource implements ImportSource {
  readonly #sql: TransactionSQL;
  readonly #types = new Map<string, Map<string, string>>();
  readonly where: string;

  constructor(sql: TransactionSQL, where: string) {
    this.#sql = sql;
    this.where = where;
  }

  async tables(): Promise<ReadonlySet<string>> {
    const rows: { table_name: string }[] = await this.#sql`
      select table_name from information_schema.tables
      where table_schema = current_schema() and table_type = 'BASE TABLE'`;
    return new Set(rows.map((r) => r.table_name));
  }

  async columns(table: string): Promise<ReadonlySet<string>> {
    const rows: { column_name: string; data_type: string }[] = await this.#sql`
      select column_name, data_type from information_schema.columns
      where table_schema = current_schema() and table_name = ${table}`;
    this.#types.set(table, new Map(rows.map((r) => [r.column_name, r.data_type])));
    return new Set(rows.map((r) => r.column_name));
  }

  async page(table: string, columns: readonly string[], key: string, after: unknown, limit: number): Promise<Record<string, unknown>[]> {
    const select = `select ${columns.map(ident).join(', ')} from ${ident(table)}`;
    const order = `order by ${ident(key)} limit ${Math.max(1, Math.trunc(limit))}`;
    if (after === null || after === undefined) {
      return await this.#sql.unsafe(`${select} ${order}`);
    }
    // 키 값은 글로 넘기고 원본 형식으로 바꿔 비교한다(BIGINT 는 Bun.SQL 이 글로 줄 때가 있다)
    const type = this.#types.get(table)?.get(key);
    const param = type !== undefined && CASTABLE.has(type) ? `cast($1 as ${type})` : '$1';
    return await this.#sql.unsafe(`${select} where ${ident(key)} > ${param} ${order}`, [String(after)]);
  }

  async lastSequence(table: string): Promise<number | null> {
    // 순번을 못 읽어도(권한 등) 옮기기는 계속한다 — 트랜잭션이 깨지지 않게 저장점 안에서 읽는다
    try {
      const rows: { v: string | number | null }[] = await this.#sql.savepoint(
        (sp) => sp`select pg_sequence_last_value(pg_get_serial_sequence(${ident(table)}, 'id')::regclass) as v`,
      );
      const v = rows[0]?.v;
      return v === null || v === undefined ? null : Number(v);
    } catch {
      return null;
    }
  }
}

export interface PostgresInfo {
  /** 서버 버전(`16.4`) */
  readonly version: string;
}

/**
 * `url` 의 PostgreSQL 에 붙어 읽기 전용 트랜잭션 하나 안에서 `work` 를 돌린다. 끝나면 연결을 닫는다.
 * `dataDir` 를 주면 그 데이터 폴더의 서버인지 먼저 확인한다(내장 DB 포트에 다른 서버가 떠 있으면 거부 — `sameDir` 로 비교).
 */
export async function withPostgres<T>(
  url: string,
  work: (source: ImportSource, info: PostgresInfo) => Promise<T>,
  check?: { readonly dataDir: string; readonly sameDir: (a: string, b: string) => boolean },
): Promise<T> {
  const options = explicitOptions(url);
  const sql = new SQL({ url, ...options, max: 1, connectionTimeout: 10 });
  let connected = false;
  try {
    return await sql.begin('isolation level repeatable read read only', async (tx) => {
      connected = true;
      const [info]: { version: string; db: string; schema: string | null }[] =
        await tx`select current_setting('server_version') as version, current_database() as db, current_schema() as schema`;
      if (check !== undefined) {
        const [dir]: { dir: string }[] = await tx`select current_setting('data_directory') as dir`;
        if (dir === undefined || !check.sameDir(dir.dir, check.dataDir)) {
          throw new Error(`이 포트의 PostgreSQL 은 다른 데이터 폴더의 서버입니다(${dir?.dir ?? '알 수 없음'})`);
        }
      }
      const where = `${info?.db ?? '?'} DB 의 ${info?.schema ?? '(스키마 없음)'} 스키마`;
      return await work(new PostgresSource(tx, where), { version: info?.version ?? '?' });
    });
  } catch (e) {
    if (!connected) {
      // Bun.SQL 은 연결 거부도 "Connection closed" 로만 알린다 → 어디에 붙으려 했는지와 확인할 것을 붙인다
      throw new Error(
        `원본 DB(${options.hostname}:${options.port}/${options.database})에 붙지 못했습니다: ${e instanceof Error ? e.message : String(e)}. ` +
          '서버가 떠 있는지, 주소·사용자·비밀번호(주소에 없으면 PGPASSWORD)를 확인하세요.',
      );
    }
    throw e;
  } finally {
    await sql.close();
  }
}

/**
 * 주소의 각 부분을 옵션으로도 준다. Bun.SQL 은 환경변수 `PGDATABASE` 를 주소의 DB 이름보다 앞세우고, 주소에 없는 부분은
 * `PGHOST`·`PGUSER` 같은 환경변수에서 채운다 — 다른 프로젝트가 셸에 내보내 둔 값이 엉뚱한 DB 로 이끌지 않게 옵션(가장 앞선다)으로 못 박는다.
 * 비밀번호만은 주소에 없으면 비워 두어 `PGPASSWORD` 로 줄 수 있게 한다(명령줄에 비밀번호를 적지 않아도 되게).
 * DB 이름이 없으면 사용자 이름이다(libpq·pgjdbc·서버의 기본값과 같다). 둘 다 없으면 Bun 의 기본값에 맡긴다.
 */
export function explicitOptions(url: string): { hostname: string; port: number; database?: string; username?: string; password?: string } {
  const u = new URL(url);
  const username = decodePart(u.username, '사용자');
  const password = decodePart(u.password, '비밀번호');
  const database = decodePart(u.pathname.replace(/^\//, ''), 'DB 이름') || username;
  return {
    hostname: u.hostname.replace(/^\[(.*)\]$/, '$1') || '127.0.0.1',
    port: u.port === '' ? 5432 : Number(u.port),
    ...(database === '' ? {} : { database }),
    ...(username === '' ? {} : { username }),
    ...(password === '' ? {} : { password }),
  };
}

/** 주소의 퍼센트 인코딩을 푼다. 잘못된 인코딩(`50%off`)이면 어디가 틀렸는지 알린다(비밀번호는 싣지 않는다). */
export function decodePart(text: string, what: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    throw new Error(`DB 주소의 ${what}에 퍼센트 인코딩이 잘못된 글자가 있습니다(% 는 %25 로 적거나, 비밀번호는 PGPASSWORD 로 주세요).`);
  }
}
