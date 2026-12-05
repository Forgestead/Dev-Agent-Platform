import { cleanEnv } from '../../platform/child-env.ts';
import type { TestResult } from '../../platform/port-health.ts';

const VERSION_TIMEOUT_MS = 20_000;

/** 토큰을 쓰지 않는 확인: `<실행 파일> --version` 이 답하는지. 설치 점검의 「코딩 에이전트」 항목이 쓴다. */
export async function probeVersion(executable: string, timeoutMs: number = VERSION_TIMEOUT_MS): Promise<TestResult> {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  try {
    const child = Bun.spawn([executable, '--version'], { env: cleanEnv(), stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    clearTimeout(timer);
    if (timedOut) {
      return { ok: false, message: `claude --version 이 ${Math.round(timeoutMs / 1000)}초 안에 끝나지 않음`, elapsedMs: elapsed() };
    }
    const output = `${out}${err}`.trim();
    return code === 0 && output !== ''
      ? { ok: true, message: `Claude Code CLI ${output}`, elapsedMs: elapsed() }
      : { ok: false, message: `실행 실패(exit ${code}): ${output}`, elapsedMs: elapsed() };
  } catch (e) {
    return { ok: false, message: `실행 실패: ${(e as Error).message}`, elapsedMs: elapsed() };
  }
}

/** `2.1.336 (Claude Code)` 같은 출력에서 버전만. */
export function parseVersion(output: string): string | null {
  return /\d+\.\d+\.\d+/.exec(output)?.[0] ?? null;
}
