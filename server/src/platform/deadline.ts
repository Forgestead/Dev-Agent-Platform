/**
 * 상한이 지나면 끊기는 신호. `AbortSignal.timeout()` 대신 쓴다 — 그 타이머는 프로세스를 붙잡지 않아(unref) **Windows 의 Bun 은 그
 * 타이머만 남은 기다림을 풀지 않았다**(CI 실측: 응답이 늦은 시험이 15분 상한까지 멈춤). 이것은 보통 타이머로 끊고, 일이 끝나면
 * `clear()` 로 지운다(지우지 않으면 상한까지 프로세스를 붙잡는다).
 */
export interface Deadline {
  readonly signal: AbortSignal;
  clear(): void;
}

export function deadline(ms: number): Deadline {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('시간 초과', 'TimeoutError')), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

/** 상한 안에서 일을 하고 타이머를 지운다. */
export async function withDeadline<T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const d = deadline(ms);
  try {
    return await work(d.signal);
  } finally {
    d.clear();
  }
}
