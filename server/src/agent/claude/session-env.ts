import { blockCredentials } from '../../platform/credential-block.ts';

/** Bash 도구의 기본 상한(10분). 이것이 없으면 기본 2분이라 빌드가 끊긴다. */
const BASH_DEFAULT_MS = 600_000;
/** Bash 도구 상한의 최대(50분). */
const BASH_MAX_MS = 3_000_000;

export interface SessionEnvOptions {
  /** 실을 MCP 서버가 쓰는 `${ENV}` 값. */
  readonly mcpEnv?: Readonly<Record<string, string>> | null;
  /** 화면 포트. */
  readonly port: number;
  /** 팀 에이전트 허용. */
  readonly teams: boolean;
  /** 이 실행의 시간 상한. */
  readonly timeoutMs: number;
  /**
   * 사용자의 git·gh 인증을 끊을 때 쓸 빈 `GH_CONFIG_DIR`(이슈 에이전트·질의 세션 — `platform/credential-block.ts`).
   * null·없음이면 손대지 않는다(작업 공간·플랫폼 관리 — 사용자의 도구를 그대로 쓴다).
   */
  readonly blockCredentials?: string | null;
}

/**
 * 세션(Claude Code)에 줄 환경. `base` 는 **비밀 변수를 지운 환경**(`cleanEnv()`)이어야 한다 —
 * 앱이 일부러 넣는 값은 그 정리 뒤에 여기서 얹는다.
 */
export function sessionEnv(base: Readonly<Record<string, string>>, options: SessionEnvOptions): Record<string, string> {
  const env: Record<string, string> = { ...base, ...(options.mcpEnv ?? {}) };
  env.DEV_AGENT_PORT = String(options.port);
  // 세션이 돌린 gradlew 가 데몬을 남기면 그 데몬이 작업 폴더의 파일을 잡는다
  env.GRADLE_OPTS = `${env.GRADLE_OPTS ?? ''} -Dorg.gradle.daemon=false`.trim();
  if (!options.teams) {
    // 이것만으로는 팀 도구가 사라지지 않는다(사용자 settings.json 이 우선) — 실제 효과는 도구 금지다
    env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS = '0';
  }
  env.BASH_DEFAULT_TIMEOUT_MS = String(BASH_DEFAULT_MS);
  // 실행 상한보다 1분 짧게, 10분~50분 사이
  env.BASH_MAX_TIMEOUT_MS = String(Math.max(BASH_DEFAULT_MS, Math.min(BASH_MAX_MS, options.timeoutMs - 60_000)));
  // 자격 차단은 마지막에 — MCP 값(`${GH_TOKEN}` 등)으로도 차단을 풀 수 없게
  return options.blockCredentials != null ? blockCredentials(env, options.blockCredentials) : env;
}
