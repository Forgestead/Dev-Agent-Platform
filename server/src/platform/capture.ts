import { cleanEnv } from './child-env.ts';
import { killTree } from './process-tree.ts';

/** 명령 하나를 돌린 결과. */
export type Captured =
  | { readonly kind: 'done'; readonly out: string; readonly err: string; readonly code: number }
  | { readonly kind: 'timeout' }
  /** 띄우지 못했다(실행 파일이 없다 등) */
  | { readonly kind: 'failed'; readonly error: Error };

/**
 * 짧은 명령(도구 버전 확인 등)을 돌려 표준 출력·오류를 모은다. 환경은 비밀 변수를 뺀 것(`cleanEnv`). 예외를 던지지 않는다.
 *
 * **상한이 지나면 출력이 끝나기를 기다리지 않고 바로 돌아온다.** 자식만 죽이고 파이프가 닫히기를 기다리면, 자식이 띄운
 * 프로세스(래퍼가 띄운 진짜 실행 파일 — Windows 의 `Git\cmd\git.exe`, Volta 심, 셸 스크립트)가 파이프를 물려받아 붙잡고
 * 있는 동안 끝나지 않는다(실측: `sh -c 'sleep 4 & sleep 20'` 에 300ms 상한을 걸었는데 20초 뒤에 돌아왔다).
 * 상한이 지나면 자손까지 죽인다(`killTree`).
 *
 * 상한은 보통 타이머로 건다(`AbortSignal.timeout` 이나 unref 한 타이머는 Windows 에서 기다림을 풀지 않았다).
 */
export async function capture(cmd: readonly string[], timeoutMs: number): Promise<Captured> {
  let child: Bun.Subprocess<'ignore', 'pipe', 'pipe'>;
  try {
    child = Bun.spawn([...cmd], { env: cleanEnv(), stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
  } catch (e) {
    return { kind: 'failed', error: e instanceof Error ? e : new Error(String(e)) };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<Captured>((resolve) => {
    timer = setTimeout(() => {
      void killTree(child.pid);
      resolve({ kind: 'timeout' });
    }, timeoutMs);
  });
  const finished = Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]).then(
    ([out, err, code]): Captured => ({ kind: 'done', out, err, code }),
    (e: unknown): Captured => ({ kind: 'failed', error: e instanceof Error ? e : new Error(String(e)) }),
  );
  try {
    return await Promise.race([finished, expired]);
  } finally {
    clearTimeout(timer);
  }
}
