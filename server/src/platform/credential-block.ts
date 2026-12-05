import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * 자격 차단 환경: 이슈 에이전트·질의 세션(Claude Code)과 봇이 돌리는 검증 명령(빌드·`node --check`)이
 * 사용자의 git·gh 인증(키체인 도우미·askpass·ssh-agent·gh 로그인·`GH_TOKEN`)을 **실수로** 쓰지 않게 하는 환경이다.
 * 세션이 고친 빌드 스크립트나 세션이 띄운 명령이 사용자 계정으로 푸시·병합하는 사고를 막으려는 것이다(설계서 9-1).
 *
 * **보안 경계가 아니다.** 같은 사용자로 도는 프로세스는 마음먹으면 돌아갈 수 있다 — 알려진 구멍:
 * - `~/.netrc` 의 계정(git 의 https 와 curl 이 스스로 읽는다)
 * - 명령줄 설정(`git -c credential.helper=osxkeychain …`)으로 도우미를 다시 켜기
 * - 키체인 도우미(`git-credential-osxkeychain` 등)를 직접 부르거나 `~/.config/gh/hosts.yml` 을 직접 읽기
 * - 코드 안에서 환경변수를 다시 넣기(`GH_CONFIG_DIR`·`SSH_AUTH_SOCK` 을 원래 값으로)
 * 그래서 뒤 단계의 자동 병합은 이 차단을 믿지 말고 「봇이 하지 않은 병합」을 찾아내는 쪽으로 지켜야 한다.
 *
 * 무엇을 하나:
 * - 명령줄 범위(`GIT_CONFIG_*`)의 빈 `credential.helper` 는 그 앞에 읽은 도우미 목록을 비운다. 저장소별 `credential.<url>.helper` 도 같이 비워진다.
 * - 빈 `core.askPass` 는 설정의 askpass 와 `SSH_ASKPASS` 대신 아무것도 부르지 않게 한다. 터미널 묻기도 끈다.
 * - ssh 는 `false` 로 바꿔 키·에이전트로 붙지 못하게 하고, ssh-agent 소켓(`SSH_AUTH_SOCK`·`SSH_AGENT_PID`)도 지운다.
 * - gh 는 빈 설정 폴더를 써 로그인이 없고, gh 가 읽는 토큰(`GH_TOKEN`·`GH_ENTERPRISE_TOKEN`·`GITHUB_ENTERPRISE_TOKEN`)을 지운다.
 *   이 토큰들은 앱 비밀(`SECRET_KEYS`)이 아니라 사용자의 것이다 — 작업 공간·플랫폼 관리 세션과 MCP 의 `${GH_TOKEN}` 은 그대로 쓴다.
 * - 물려받은 askpass(git 은 터미널 묻기를 꺼도 부른다 — VS Code 터미널의 GitHub 로그인)와 명령줄 설정(남으면 비운 도우미 목록에 다시 더해진다)을 지운다.
 *
 * 봇의 git(`GitRunner`)은 자기 환경을 따로 만들므로 영향이 없다.
 */

/** 차단 환경에서 지우는 변수(대소문자 무시 — Windows 환경변수는 대소문자를 가리지 않는다). */
const REMOVED =
  /^(GIT_ASKPASS|SSH_ASKPASS|SSH_AUTH_SOCK|SSH_AGENT_PID|GIT_CONFIG_COUNT|GIT_CONFIG_KEY_\d+|GIT_CONFIG_VALUE_\d+|GIT_CONFIG_PARAMETERS|GH_TOKEN|GH_ENTERPRISE_TOKEN|GITHUB_ENTERPRISE_TOKEN)$/i;

/** 차단 환경에서 얹는 값. */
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

/** 차단 환경의 `GH_CONFIG_DIR`: 빈 임시 폴더. 세션이 무엇을 써 두었거나 지워졌으면 새로 만든다. */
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
 * `env` 에 자격 차단을 건 새 환경. 원래 객체는 건드리지 않는다.
 * 앱이 얹는 다른 값(MCP 의 `${ENV}` 값 등)보다 **마지막에** 불러야 한다 — 그래야 그 값으로 차단이 풀리지 않는다.
 * 얹는 이름의 대소문자 변형도 지운다(Windows 에서 두 이름이 함께 넘어가면 어느 쪽이 쓰일지 모른다).
 */
export function blockCredentials(env: Readonly<Record<string, string>>, ghConfigDir: string): Record<string, string> {
  const block = credentialBlock(ghConfigDir);
  const set = new Set(Object.keys(block).map((k) => k.toLowerCase()));
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (!REMOVED.test(key) && !set.has(key.toLowerCase())) {
      out[key] = value;
    }
  }
  return Object.assign(out, block);
}
