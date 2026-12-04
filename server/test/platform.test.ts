import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cleanEnv } from '../src/platform/child-env.ts';
import { CallStats } from '../src/platform/port-health.ts';
import { descendantsOf, killTree, listProcesses, parseProcessTable } from '../src/platform/process-tree.ts';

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

  test('같은 시각의 실패는 실패로 보고, 긴 오류는 자른다', () => {
    const stats = new CallStats(() => 7);
    stats.ok(1);
    stats.error(new Error('가'.repeat(400)));
    expect(stats.failing()).toBe(true);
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

  test('지금 도는 프로세스 목록에 이 프로세스가 있다', async () => {
    const table = await listProcesses();
    expect(table.some((row) => row.pid === process.pid)).toBe(true);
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
