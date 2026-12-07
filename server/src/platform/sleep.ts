/**
 * `ms` 동안 기다린다. 보통 타이머로 재고, 다 기다렸거나 `signal` 로 끊기면 타이머와 듣개를 지운다.
 *
 * - `unref()`·`AbortSignal.timeout()` 을 쓰지 않는다: **Windows 의 Bun 은 unref 한 타이머만 남은 기다림을 풀지 않았다**(CI 실측 —
 *   `platform/deadline.ts` 와 같은 이유). 그래서 기다리는 동안 프로세스를 붙잡는다 — 길게 기다릴 일에는 `signal` 을 넘긴다.
 * - 끊기면 **던지지 않고 조용히 끝난다**(이미 끊긴 신호면 바로). `deadline` 처럼 끊김은 신호로만 알리고, 부르는 쪽은 기다린 뒤
 *   상태를 다시 읽어 갈 길을 정한다(`await` 뒤에는 다시 읽는다는 규칙 — 중단·끝맺음이 그 사이 상태를 가져갔을 수 있다).
 */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    if (signal?.aborted === true) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, Math.max(0, ms));
    signal?.addEventListener('abort', done, { once: true });
  });
}
