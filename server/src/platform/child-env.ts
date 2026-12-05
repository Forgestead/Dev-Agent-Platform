import type { EnvMap } from '../config/env.ts';

/**
 * 자식 프로세스(Claude Code·git·검증 빌드·도구 버전 확인)가 앱의 비밀 환경변수를 물려받지 않게 한다.
 * 자식 프로세스를 띄우는 코드는 모두 환경을 {@link cleanEnv} 로 만든다(`test/child-env.test.ts` 가 확인한다).
 *
 * 앱이 자식에게 일부러 넣는 값(git 인증 헤더 `GIT_CONFIG_*`, 사용자 정의 MCP 의 `${ENV}` 값 등)은
 * 반드시 이 정리 뒤에 넣는다 — 그래야 남는다.
 *
 * 목록은 이름 규칙(`*_TOKEN` 등)이 아니라 설정 키 기준이다: `CLAUDE_CODE_OAUTH_TOKEN`·`NPM_TOKEN`
 * 처럼 자식이 정당하게 쓰는 변수까지 지우지 않으려고. 새 비밀 설정 키가 생기면 여기에 더한다.
 */
export const SECRET_KEYS: readonly string[] = [
  // DB_*·SPRING_DATASOURCE_*: 2.x 의 `.env` 나 환경에 값이 남아 있을 수 있어 그대로 지운다
  'DB_URL',
  'DB_USERNAME',
  'DB_PASSWORD',
  'SPRING_DATASOURCE_URL',
  'SPRING_DATASOURCE_USERNAME',
  'SPRING_DATASOURCE_PASSWORD',
  'GITHUB_TOKEN',
  // gh CLI 가 읽는 토큰: 세션(또는 세션이 돌린 스크립트)이 사용자의 gh 인증으로 푸시·병합하지 못하게(설계서 9-1)
  'GH_TOKEN',
  'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN',
  'TELEGRAM_BOT_TOKEN',
  'GITLAB_TOKEN',
];

const SECRET_KEYS_LOWER = new Set(SECRET_KEYS.map((k) => k.toLowerCase()));

/** 앱 비밀 변수 이름인지(대소문자 무시 — Windows 환경변수는 대소문자를 구분하지 않는다). */
export function isSecretKey(name: string | null | undefined): boolean {
  return name != null && SECRET_KEYS_LOWER.has(name.toLowerCase());
}

/** 앱 비밀 변수를 뺀 새 환경(대소문자 변형 포함). 원래 객체는 건드리지 않는다. */
export function cleanEnv(env: EnvMap = process.env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && !isSecretKey(key)) {
      out[key] = value;
    }
  }
  return out;
}
