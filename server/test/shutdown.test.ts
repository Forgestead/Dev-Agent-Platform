import { describe, expect, test } from 'bun:test';

import { makeShutdown } from '../src/boot/shutdown.ts';

describe('끄기(makeShutdown)', () => {
  test('단계를 차례로 돌린 뒤 요청한 코드로 끝낸다', async () => {
    const order: string[] = [];
    const exits: number[] = [];
    const shutdown = makeShutdown(
      [
        { name: 'a', run: async () => void order.push('a') },
        { name: 'b', run: () => void order.push('b') },
      ],
      (code) => exits.push(code),
    );
    await shutdown(10);
    expect(order).toEqual(['a', 'b']);
    expect(exits).toEqual([10]);
  });

  test('단계가 실패해도 다음 단계를 돌리고 요청한 코드(0)로 끝낸다 — 1 로 끝나면 감시자가 다시 띄운다', async () => {
    const order: string[] = [];
    const exits: number[] = [];
    const shutdown = makeShutdown(
      [
        {
          name: '수신 루프',
          run: async () => {
            throw new Error('끊김');
          },
        },
        {
          name: '서버',
          run: () => {
            throw new Error('이미 닫힘');
          },
        },
        { name: 'DB', run: () => void order.push('db') },
      ],
      (code) => exits.push(code),
    );
    await shutdown(0);
    expect(order).toEqual(['db']);
    expect(exits).toEqual([0]);
  });

  test('단계가 멈추면 상한 뒤에 요청한 코드로 끝낸다', async () => {
    const exits: number[] = [];
    const shutdown = makeShutdown([{ name: '멈춤', run: () => new Promise<void>(() => {}) }], (code) => exits.push(code), 100);
    void shutdown(0);
    await Bun.sleep(300);
    expect(exits).toEqual([0]);
  });

  test('여러 번 불려도 한 번만 돌고 처음 코드로 끝낸다', async () => {
    let runs = 0;
    const exits: number[] = [];
    const shutdown = makeShutdown(
      [
        {
          name: 'a',
          run: async () => {
            runs++;
            await Bun.sleep(20);
          },
        },
      ],
      (code) => exits.push(code),
    );
    const first = shutdown(10);
    const second = shutdown(0); // 재시작 중에 SIGTERM
    await Promise.all([first, second]);
    expect(runs).toBe(1);
    expect(exits).toEqual([10]);
  });
});
