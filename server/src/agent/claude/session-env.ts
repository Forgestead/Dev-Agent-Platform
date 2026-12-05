import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
   * 사용자의 git·gh 인증을 끊을 때 쓸 빈 `GH_CONFIG_DIR`(이슈 에이전트·질의 세션).
   * null·없음이면 손대지 않는다(작업 공간·플랫폼 관리 — 사용자의 도구를 그대로 쓴다).
   */
  readonly blockCredentials?: string | null;
}

/** 지울 환경: askpass(터미널 묻기를 꺼도 git 이 부른다)와 물려받은 명령줄 설정(남으면 비운 도우미 목록에 다시 더해진다). */
const INHERITED = /^(GIT_ASKPASS|SSH_ASKPASS|GIT_CONFIG_COUNT|GIT_CONFIG_KEY_\d+|GIT_CONFIG_VALUE_\d+|GIT_CONFIG_PARAMETERS)$/i;

/**
 * 세션(또는 세션이 돌린 빌드 스크립트)이 사용자의 키체인·ssh·gh 로그인으로 푸시·병합하지 못하게 하는 환경(설계서 9-1).
 * - 명령줄 범위(`GIT_CONFIG_*`)의 빈 `credential.helper` 는 그 앞에 읽은 도우미 목록을 비운다. 저장소별 `credential.<url>.helper` 도 같이 비워진다.
 * - 빈 `core.askPass` 는 설정의 askpass 와 `SSH_ASKPASS` 대신 아무것도 부르지 않게 한다. 터미널 묻기도 끈다.
 * - ssh 는 `false` 로 바꿔 키·에이전트로 붙지 못하게 한다. gh 는 빈 설정 폴더를 써 로그인이 없다(`GH_TOKEN` 은 `cleanEnv` 가 지운다).
 *
 * 봇의 git(`GitRunner`)은 자기 환경을 따로 만들므로 영향이 없다.
 */
export function credentialBlock(ghConfigDir: string): Record<string, string> {
  return {
    GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: 'credential.helper',
    GIT_CONFIG_VALUE_0: '',
    GIT_CONFIG_KEY_1: 'core.askPass',
    GIT_CONFIG_VALUE_1: '',
    GIT_TERMINAL_PROMPT: '0',
    GIT_SSH_COMMAND: 'false',
    GH_CONFIG_DIR: ghConfigDir,
  };
}

let ghConfigDir: string | null = null;

/** 이슈 에이전트 세션의 `GH_CONFIG_DIR`: 빈 임시 폴더. 세션이 무엇을 써 두었거나 지워졌으면 새로 만든다. */
export function emptyGhConfigDir(): string {
  let reusable = false;
  if (ghConfigDir !== null && existsSync(ghConfigDir)) {
    try {
      reusable = readdirSync(ghConfigDir).length === 0;
    } catch {
      reusable = false;
    }
  }
  if (!reusable || ghConfigDir === null) {
    ghConfigDir = mkdtempSync(join(tmpdir(), 'dev-agent-gh-'));
  }
  return ghConfigDir;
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
  if (options.blockCredentials != null) {
    // MCP 값보다 뒤에 둔다 — MCP 설정으로도 차단을 풀 수 없게
    for (const key of Object.keys(env)) {
      if (INHERITED.test(key)) {
        delete env[key];
      }
    }
    Object.assign(env, credentialBlock(options.blockCredentials));
  }
  return env;
}
