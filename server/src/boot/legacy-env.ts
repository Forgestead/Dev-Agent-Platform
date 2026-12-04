/**
 * 업그레이드 뒤 설정에 남은, 더 읽지 않는 키 찾기. 키 이름만 다루고 값은 읽지도 찍지도 않는다.
 *
 * - `GITLAB_*`: `ISSUE_*` 로 이름이 바뀌었다(2.2.0). 남아 있으면 이슈 에이전트가 조용히 꺼진다.
 * - `DB_*`·`SPRING_DATASOURCE_*`: DB 가 홈 폴더의 파일(SQLite)이 되면서 없어졌다(3.0.0).
 */
export interface LegacyKeys {
  readonly gitlab: readonly string[];
  readonly db: readonly string[];
}

const GITLAB_PREFIX = 'GITLAB_';
const DB_KEYS = new Set([
  'DB_URL',
  'DB_USERNAME',
  'DB_PASSWORD',
  'DB_EMBEDDED_PORT',
  'SPRING_DATASOURCE_URL',
  'SPRING_DATASOURCE_USERNAME',
  'SPRING_DATASOURCE_PASSWORD',
]);

/** 여러 환경의 키 이름에서 옛 키를 모아 정렬·중복 제거해 돌려준다. */
export function findLegacyKeys(...envs: Iterable<string>[]): LegacyKeys {
  const gitlab = new Set<string>();
  const db = new Set<string>();
  for (const names of envs) {
    for (const name of names) {
      if (name.startsWith(GITLAB_PREFIX)) {
        gitlab.add(name);
      } else if (DB_KEYS.has(name)) {
        db.add(name);
      }
    }
  }
  return { gitlab: [...gitlab].sort(), db: [...db].sort() };
}

/** 고치는 방법(종류마다 한 줄, 키 이름만). 옛 키가 없으면 빈 목록. */
export function legacyHints(keys: LegacyKeys): string[] {
  const out: string[] = [];
  if (keys.gitlab.length > 0) {
    out.push(
      `옛 키(${keys.gitlab.join(', ')})는 더 읽히지 않습니다. .env 에서 GITLAB_* 를 ISSUE_* 로 바꾸세요` +
        '(GITLAB_CREATE_MR 은 ISSUE_CREATE_PR).',
    );
  }
  if (keys.db.length > 0) {
    out.push(
      `옛 키(${keys.db.join(', ')})는 더 읽히지 않습니다. 데이터는 홈 폴더의 dev-agent.db 파일에 있습니다.`,
    );
  }
  return out;
}
