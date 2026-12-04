import { capture } from '../../platform/capture.ts';
import type { TestResult } from '../../platform/port-health.ts';

const VERSION_TIMEOUT_MS = 20_000;

/** 토큰을 쓰지 않는 확인: `<실행 파일> --version` 이 답하는지. 설치 점검의 「코딩 에이전트」 항목이 쓴다. */
export async function probeVersion(executable: string, timeoutMs: number = VERSION_TIMEOUT_MS): Promise<TestResult> {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  // 상한이 지나면 출력을 기다리지 않는다(자손이 파이프를 붙잡고 있어도 — `platform/capture.ts`)
  const r = await capture([executable, '--version'], timeoutMs);
  if (r.kind === 'failed') {
    return { ok: false, message: `실행 실패: ${r.error.message}`, elapsedMs: elapsed() };
  }
  if (r.kind === 'timeout') {
    return { ok: false, message: `claude --version 이 ${Math.round(timeoutMs / 1000)}초 안에 끝나지 않음`, elapsedMs: elapsed() };
  }
  const output = `${r.out}${r.err}`.trim();
  return r.code === 0 && output !== ''
    ? { ok: true, message: `Claude Code CLI ${output}`, elapsedMs: elapsed() }
    : { ok: false, message: `실행 실패(exit ${r.code}): ${output}`, elapsedMs: elapsed() };
}

/** `2.1.336 (Claude Code)` 같은 출력에서 버전만. */
export function parseVersion(output: string): string | null {
  return /\d+\.\d+\.\d+/.exec(output)?.[0] ?? null;
}
