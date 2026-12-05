import { describe, expect, test } from 'bun:test';

import { WorkQueue } from '../src/issue/work-queue.ts';

const tick = (ms = 1) => new Promise((r) => setTimeout(r, ms));

/** 밖에서 끝낼 수 있는 작업. */
function gate() {
  let open!: () => void;
  const done = new Promise<void>((r) => (open = r));
  return { done, open };
}

describe('작업 줄', () => {
  test('같은 세션의 작업은 넣은 순서대로 하나씩', async () => {
    const q = new WorkQueue(4);
    const log: string[] = [];
    const first = gate();
    q.submitFor(1, async () => {
      log.push('a 시작');
      await first.done;
      log.push('a 끝');
    });
    q.submitFor(1, () => {
      log.push('b');
    });
    await tick();
    expect(log).toEqual(['a 시작']);
    expect(q.isBusy(1)).toBe(true);
    first.open();
    await q.idle();
    expect(log).toEqual(['a 시작', 'a 끝', 'b']);
    expect(q.isBusy(1)).toBe(false);
    expect(q.anyBusy()).toBe(false);
  });

  test('다른 세션끼리는 동시에, 상한까지만', async () => {
    const q = new WorkQueue(2);
    const gates = [gate(), gate(), gate()];
    const started: number[] = [];
    gates.forEach((g, i) =>
      q.submitFor(i + 1, async () => {
        started.push(i + 1);
        await g.done;
      }),
    );
    await tick();
    expect(started).toEqual([1, 2]);
    expect(q.busyIds().sort()).toEqual([1, 2]);
    // 줄 서 있는 세션은 아직 「작업 중」이 아니다
    expect(q.isBusy(3)).toBe(false);
    gates[0]!.open();
    await tick();
    expect(started).toEqual([1, 2, 3]);
    gates[1]!.open();
    gates[2]!.open();
    await q.idle();
    expect(q.busyIds()).toEqual([]);
  });

  test('작업이 던져도 줄은 계속 돈다', async () => {
    const q = new WorkQueue(1);
    const log: string[] = [];
    q.submitFor(1, () => {
      throw new Error('실패');
    });
    q.submitFor(1, () => {
      log.push('다음');
    });
    q.submit(async () => {
      throw new Error('세션 밖 실패');
    });
    q.submitFor(2, () => {
      log.push('다른 세션');
    });
    await q.idle();
    expect(log.sort()).toEqual(['다른 세션', '다음']);
    expect(q.anyBusy()).toBe(false);
  });

  test('이름 붙은 줄은 하나씩 돌고 동시 개수에 들지 않는다', async () => {
    const q = new WorkQueue(1);
    const session = gate();
    const log: string[] = [];
    q.submitFor(1, () => session.done);
    const first = gate();
    q.submitSerial('prefetch', async () => {
      log.push('선분석 1 시작');
      await first.done;
      log.push('선분석 1 끝');
    });
    q.submitSerial('prefetch', () => {
      log.push('선분석 2');
    });
    await tick();
    // 세션 작업이 자리를 다 쓰고 있어도 선분석은 돈다
    expect(log).toEqual(['선분석 1 시작']);
    first.open();
    await tick();
    expect(log).toEqual(['선분석 1 시작', '선분석 1 끝', '선분석 2']);
    session.open();
    await q.idle();
  });

  test('idle 은 작업이 다시 넣은 작업까지 기다린다', async () => {
    const q = new WorkQueue(2);
    const log: string[] = [];
    q.submit(async () => {
      await tick();
      q.submitFor(7, async () => {
        await tick();
        q.submit(() => {
          log.push('손자');
        });
        log.push('자식');
      });
      log.push('부모');
    });
    await q.idle();
    expect(log).toEqual(['부모', '자식', '손자']);
  });

  test('slot:false 는 동시 개수를 기다리지 않는다 — 같은 세션 순서는 지킨다', async () => {
    const q = new WorkQueue(1);
    const long = gate();
    const log: string[] = [];
    q.submitFor(1, async () => {
      log.push('분석 시작');
      await long.done;
    });
    q.submitFor(2, () => void log.push('병합'), { slot: false }); // 자리를 기다리지 않는다
    q.submitFor(3, () => void log.push('다른 분석')); // 자리를 기다린다
    await tick();
    // 순서는 요점이 아니다(자리를 기다리지 않는 쪽이 마이크로태스크 하나 먼저 돈다) — 「다른 분석」은 아직이다
    expect([...log].sort()).toEqual(['병합', '분석 시작'].sort());
    expect(q.isBusy(1)).toBe(true);
    q.submitFor(1, () => void log.push('같은 세션 뒤 것'), { slot: false });
    await tick();
    expect(log).toHaveLength(2); // 같은 세션은 앞 작업을 기다린다
    long.open();
    await q.idle();
    expect(log).toContain('같은 세션 뒤 것');
    expect(log).toContain('다른 분석');
  });
});
