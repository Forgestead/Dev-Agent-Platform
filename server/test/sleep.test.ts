import { describe, expect, test } from 'bun:test';

import { sleep } from '../src/platform/sleep.ts';

describe('기다리기', () => {
  test('정한 시간만큼 기다린 뒤 끝난다(그 타이머만 남아도 풀린다 — unref 하지 않는다)', async () => {
    const started = performance.now();
    await sleep(30);
    expect(performance.now() - started).toBeGreaterThanOrEqual(25);
  });

  test('끊기면 던지지 않고 바로 끝난다', async () => {
    const controller = new AbortController();
    const started = performance.now();
    const waiting = sleep(5_000, controller.signal);
    setTimeout(() => controller.abort(), 10);
    await expect(waiting).resolves.toBeUndefined();
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  test('이미 끊긴 신호면 기다리지 않는다', async () => {
    const controller = new AbortController();
    controller.abort();
    const started = performance.now();
    await sleep(5_000, controller.signal);
    expect(performance.now() - started).toBeLessThan(100);
  });

  test('다 기다린 뒤에는 신호에서 듣개를 뗀다(나중의 끊김이 아무것도 부르지 않는다)', async () => {
    const controller = new AbortController();
    let listeners = 0;
    const add = controller.signal.addEventListener.bind(controller.signal);
    const remove = controller.signal.removeEventListener.bind(controller.signal);
    controller.signal.addEventListener = ((...args: Parameters<typeof add>) => {
      listeners++;
      add(...args);
    }) as typeof add;
    controller.signal.removeEventListener = ((...args: Parameters<typeof remove>) => {
      listeners--;
      remove(...args);
    }) as typeof remove;
    await sleep(10, controller.signal);
    expect(listeners).toBe(0);
    controller.abort();
  });
});
