import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cleanEnv } from '../src/platform/child-env.ts';
import { CallStats } from '../src/platform/port-health.ts';
import { descendantsOf, killOrphansOf, killTree, listProcesses, orphansOf, parseProcessTable } from '../src/platform/process-tree.ts';

describe('연동 상태 기록', () => {
  test('성공·실패에 따라 요약과 부가 정보를 채운다', () => {
    let now = 1_800_000_000_000;
    const stats = new CallStats(() => now);
    expect(stats.everCalled()).toBe(false);
    expect(stats.health('p', 'ok', '대기')).toEqual({ provider: 'p', status: 'ok', summary: '대기', details: {} });

    stats.ok(1200);
    expect(stats.failing()).toBe(false);
    expect(stats.health('p', 'ok', '대기').details).toEqual({ lastOkAt: new Date(now).toISOString(), lastElapsedMs: 1200 });

    now += 1000;
    stats.error(new TypeError('연결 실패'));
    expect(stats.failing()).toBe(true);
    const down = stats.health('p', 'ok', '대기');
    expect(down).toMatchObject({ status: 'down', summary: '최근 호출 실패: TypeError: 연결 실패' });
    expect(Object.keys(down.details)).toEqual(['lastOkAt', 'lastElapsedMs', 'lastErrorAt', 'lastError']);

    now += 1000;
    stats.ok(5);
    expect(stats.health('p', 'warn', '주의')).toMatchObject({ status: 'warn', summary: '주의' });
  });

  test('마지막 호출의 결과로 본다(같은 밀리초여도 순서대로), 긴 오류는 자른다', () => {
    const stats = new CallStats(() => 7);
    stats.ok(1);
    stats.error(new Error('가'.repeat(400)));
    expect(stats.failing()).toBe(true);
    // 같은 밀리초에 실패 뒤 성공: 성공으로 본다(시각으로 비교하면 실패로 남았다)
    stats.ok(1);
    expect(stats.failing()).toBe(false);
    stats.error(new Error('가'.repeat(400)));
    const text = stats.health('p', 'ok', '').details.lastError as string;
    expect(text).toHaveLength(301);
    expect(text.endsWith('…')).toBe(true);
    stats.error('문자열 오류');
    expect(stats.health('p', 'ok', '').details.lastError).toBe('문자열 오류');
  });
});

describe('프로세스 트리', () => {
  test('자손을 가까운 것부터 찾는다', () => {
    const table = parseProcessTable('  PID  PPID\n    1     0\n  100     1\n  200   100\n  201   100\n  300   200\n  400     1\n\n잘못된 줄\n');
    expect(table).toHaveLength(6);
    expect(descendantsOf(100, table)).toEqual([200, 201, 300]);
    expect(descendantsOf(300, table)).toEqual([]);
    expect(descendantsOf(999, table)).toEqual([]);
  });

  test('부모 번호가 서로를 가리켜도 멈춘다', () => {
    expect(descendantsOf(1, [{ pid: 2, ppid: 1 }, { pid: 1, ppid: 2 }])).toEqual([2]);
  });

  test('부모보다 먼저 만들어진 프로세스는 자손이 아니다(Windows 의 pid 재사용)', () => {
    // 4321 은 새로 뜬 세션. 500 은 예전에 4321 번을 쓰던 프로세스가 띄운 것(부모 번호만 남았다)
    const table = [
      { pid: 4321, ppid: 1, startedAt: 10_000 },
      { pid: 500, ppid: 4321, startedAt: 2_000 },
      { pid: 501, ppid: 500, startedAt: 3_000 },
      { pid: 600, ppid: 4321, startedAt: 11_000 },
      { pid: 601, ppid: 600, startedAt: 12_000 },
    ];
    expect(descendantsOf(4321, table)).toEqual([600, 601]);
    // 만들어진 시각을 모르는 목록(유닉스)은 부모 번호만 본다
    expect(descendantsOf(4321, table.map(({ pid, ppid }) => ({ pid, ppid })))).toEqual([500, 600, 501, 601]);
  });

  test('만들어진 시각이 붙은 목록을 읽는다(0 은 모름)', () => {
    expect(parseProcessTable('4 0 0\r\n100 4 1764800000000\r\n')).toEqual([{ pid: 4, ppid: 0 }, { pid: 100, ppid: 4, startedAt: 1_764_800_000_000 }]);
  });

  test('끝난 세션이 남긴 자손: 세션을 띄운 뒤에 만들어진 것만 고른다', () => {
    const table = [
      { pid: 500, ppid: 4321, startedAt: 2_000 }, // 옛 4321 의 자식 — 건드리지 않는다
      { pid: 600, ppid: 4321, startedAt: 100_500 },
      { pid: 601, ppid: 600, startedAt: 101_000 },
      { pid: 700, ppid: 4321 }, // 만들어진 시각을 모른다 — 건드리지 않는다
    ];
    expect(orphansOf(4321, 100_000, table)).toEqual([600, 601]);
    // 띄운 시각과 OS 가 적은 시각이 조금 어긋나도 받는다
    expect(orphansOf(4321, 100_000, [{ pid: 600, ppid: 4321, startedAt: 99_000 }])).toEqual([600]);
    // 그 번호가 목록에 있으면(살아 있거나 다른 프로세스가 다시 쓰는 중) 아무것도 고르지 않는다
    expect(orphansOf(4321, 100_000, [...table, { pid: 4321, ppid: 1, startedAt: 200_000 }])).toEqual([]);
  });

  test('유닉스에서는 끝난 세션의 자손을 찾지 않는다', async () => {
    await killOrphansOf(process.pid, Date.now(), false);
  });

  test('목록 조회가 멈추면 상한에서 그만두고 빈 목록을 돌려준다', async () => {
    const started = Date.now();
    const rows = await listProcesses(200, [process.execPath, '--no-env-file', '-e', 'setInterval(() => {}, 1000)']);
    expect(rows).toEqual([]);
    expect(Date.now() - started).toBeLessThan(5_000);
  }, 20_000);

  test('지금 도는 프로세스 목록에 이 프로세스가 있다', async () => {
    const table = await listProcesses();
    const own = table.find((row) => row.pid === process.pid);
    expect(own).toBeDefined();
    if (process.platform === 'win32') {
      // Windows 에서는 만들어진 시각을 읽어야 한다(없으면 끝난 세션의 남은 자손을 고르지 못한다)
      expect(own!.startedAt).toBeGreaterThan(Date.now() - 3_600_000);
      expect(own!.startedAt).toBeLessThanOrEqual(Date.now() + 2_000);
      expect(table.filter((row) => row.startedAt !== undefined).length).toBeGreaterThan(table.length / 2);
    }
  }, 20_000);

  test('프로세스와 그것이 띄운 프로세스를 함께 죽인다', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dev-agent-tree-'));
    try {
      // 부모가 자식을 띄우고 둘 다 오래 산다
      const childScript = join(dir, 'child.js');
      const parentScript = join(dir, 'parent.js');
      writeFileSync(childScript, 'setInterval(() => {}, 1000);');
      writeFileSync(
        parentScript,
        `const c = Bun.spawn([process.execPath, '--no-env-file', ${JSON.stringify(childScript)}], { stdout: 'ignore' }); console.log(c.pid); setInterval(() => {}, 1000);`,
      );
      const parent = Bun.spawn([process.execPath, '--no-env-file', parentScript], { env: cleanEnv(), stdout: 'pipe', stderr: 'ignore' });
      const reader = parent.stdout.getReader();
      const grandchild = Number(new TextDecoder().decode((await reader.read()).value).trim());
      expect(grandchild).toBeGreaterThan(0);
      expect(descendantsOf(parent.pid, await listProcesses())).toContain(grandchild);

      await killTree(parent.pid);
      await parent.exited;
      // 자식도 사라질 때까지 잠깐 기다린다
      let alive = true;
      for (let i = 0; i < 50 && alive; i++) {
        await Bun.sleep(100);
        alive = (await listProcesses()).some((row) => row.pid === grandchild);
      }
      expect(alive).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
