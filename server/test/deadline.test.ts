import { describe, expect, test } from 'bun:test';

import { deadline, withDeadline } from '../src/platform/deadline.ts';

describe('상한 신호', () => {
  test('상한이 지나면 TimeoutError 로 끊긴다(그 신호만 기다려도 풀린다 — Windows 에서 AbortSignal.timeout 은 멈췄다)', async () => {
    const d = deadline(20);
    const reason = await new Promise<unknown>((resolve) => d.signal.addEventListener('abort', () => resolve(d.signal.reason), { once: true }));
    expect((reason as DOMException).name).toBe('TimeoutError');
  });

  test('일이 먼저 끝나면 타이머를 지운다(끊기지 않는다)', async () => {
    let seen: AbortSignal | null = null;
    expect(await withDeadline(30, async (signal) => ((seen = signal), 'ok'))).toBe('ok');
    await Bun.sleep(60);
    expect(seen!.aborted).toBe(false);
  });

  test('상한을 넘기는 일은 신호로 끊긴다', async () => {
    const work = withDeadline(20, (signal) => new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })));
    await expect(work).rejects.toThrow('시간 초과');
  });
});
