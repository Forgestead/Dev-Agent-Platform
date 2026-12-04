import { describe, expect, test } from 'bun:test';

import { capture } from '../src/platform/capture.ts';

const BUN = process.execPath;

describe('짧은 명령 실행(capture)', () => {
  test('출력과 종료 코드를 모은다', async () => {
    const r = await capture([BUN, '--no-env-file', '-e', 'console.log("out"); console.error("err"); process.exit(3)'], 10_000);
    expect(r).toMatchObject({ kind: 'done', code: 3 });
    if (r.kind === 'done') {
      expect(r.out.trim()).toBe('out');
      expect(r.err.trim()).toBe('err');
    }
  });

  test('없는 실행 파일은 failed', async () => {
    expect((await capture(['dev-agent-no-such-command-xyz'], 1_000)).kind).toBe('failed');
  });

  test('자식이 띄운 프로세스가 출력 파이프를 붙잡고 있어도 상한에서 돌아온다', async () => {
    // 래퍼(자식)가 진짜 실행 파일(손자)을 띄우고 둘 다 멈춘 모양. 손자는 표준 출력·오류를 물려받는다.
    const wrapper =
      "Bun.spawn([process.execPath, '--no-env-file', '-e', 'await Bun.sleep(20000)'], { stdout: 'inherit', stderr: 'inherit' }); await Bun.sleep(20000);";
    const t0 = Date.now();
    const r = await capture([BUN, '--no-env-file', '-e', wrapper], 500);
    expect(r.kind).toBe('timeout');
    expect(Date.now() - t0).toBeLessThan(5_000);
  }, 30_000);
});
