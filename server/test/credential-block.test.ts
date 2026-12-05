import { afterEach, beforeEach, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { sessionEnv } from '../src/agent/claude/session-env.ts';
import { cleanEnv } from '../src/platform/child-env.ts';

/**
 * 자격 차단 환경이 실제 git 에서 듣는지.
 * - 가짜 자격 도우미 두 개를 둔다(저장소별 `credential.<url>.helper` 와 전역 `credential.helper`). 둘 다 임시 전역 설정 파일에 있다.
 * - `git credential fill` 을 돌린다.
 * - 시스템 설정(macOS 의 osxkeychain 등)과 사용자의 `~/.gitconfig` 는 읽지 않는다(GIT_CONFIG_NOSYSTEM·GIT_CONFIG_GLOBAL).
 *   그래서 이 시험은 사용자의 실제 자격을 건드리지 않는다.
 */
const git = Bun.which('git');
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dev-agent-cred-'));
  writeFileSync(
    join(dir, 'gitconfig'),
    '[credential "https://example.com"]\n\thelper = "!f() { echo username=u; echo password=LEAKED-URL; }; f"\n' +
      '[credential]\n\thelper = "!f() { echo username=u; echo password=LEAKED-ALL; }; f"\n',
  );
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function fill(env: Record<string, string>): { code: number; out: string } {
  const isolated: Record<string, string> = { ...env, GIT_CONFIG_GLOBAL: join(dir, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1', HOME: dir };
  // 시험을 돌리는 터미널(VS Code 등)의 askpass 가 뜨지 않게
  delete isolated.GIT_ASKPASS;
  delete isolated.SSH_ASKPASS;
  const r = Bun.spawnSync([git!, 'credential', 'fill'], {
    cwd: dir,
    env: isolated,
    stdin: new TextEncoder().encode('protocol=https\nhost=example.com\n\n'),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return { code: r.exitCode ?? -1, out: `${r.stdout.toString()}${r.stderr.toString()}` };
}

test.skipIf(git === null)('시험 장치 확인: 막지 않으면 가짜 도우미가 답한다', () => {
  const r = fill({ ...cleanEnv(process.env), GIT_TERMINAL_PROMPT: '0' });
  expect(r.code).toBe(0);
  expect(r.out).toContain('password=LEAKED');
});

test.skipIf(git === null)('자격 차단 환경에서는 어느 도우미도 부르지 않고 묻지도 않는다', () => {
  const env = sessionEnv(cleanEnv(process.env), { port: 1, teams: true, timeoutMs: 600_000, blockCredentials: join(dir, 'gh') });
  const r = fill(env);
  expect(r.out).not.toContain('LEAKED');
  // 터미널 묻기를 껐으므로 자격을 얻지 못하고 실패로 끝난다
  expect(r.code).not.toBe(0);
});
