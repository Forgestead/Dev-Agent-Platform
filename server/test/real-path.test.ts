import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { realPath, realPathOr, sameFile } from '../src/platform/real-path.ts';

/**
 * 실제 경로와 「같은 파일인가」. Windows 의 CI 는 임시 폴더가 짧은 이름(`RUNNER~1`)이라,
 * 글자로만 비교하던 worktree 확인이 멀쩡한 worktree 를 거부했다 — 아래 「글자가 달라도」가 그 경우다.
 */
let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'dev-agent-realpath-'));
});
afterEach(() => {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/** 폴더 링크. Windows 에서는 권한 없이 만들 수 있는 junction 으로 만든다. */
function linkDir(target: string, link: string): void {
  symlinkSync(target, link, 'junction');
}

describe('실제 경로', () => {
  test('링크를 푼다', () => {
    const real = join(tmp, 'real');
    mkdirSync(real);
    linkDir(real, join(tmp, 'link'));
    expect(realPath(join(tmp, 'link'))).toBe(realPath(real));
  });

  test('없는 경로: realPath 는 예외, realPathOr 는 받은 것을 그대로', () => {
    const missing = join(tmp, 'none');
    expect(() => realPath(missing)).toThrow();
    expect(realPathOr(missing)).toBe(missing);
  });

  test.skipIf(process.platform !== 'win32')('Windows: 짧은 이름을 긴 이름으로 편다', () => {
    const long = join(tmp, 'a long folder name');
    mkdirSync(long);
    // 짧은 이름 만들기가 꺼진 볼륨도 있으므로, 짧은 이름이 있을 때만 본다
    const short = join(tmp, 'ALONGF~1');
    if (realPathOr(short) === short) {
      return;
    }
    expect(realPath(short).toLowerCase()).toBe(realPath(long).toLowerCase());
    expect(realPath(short)).not.toContain('~');
  });
});

describe('같은 파일인가', () => {
  test('같은 폴더는 글자가 달라도 같다(링크·상대 표기)', () => {
    const real = join(tmp, 'real');
    mkdirSync(join(real, 'sub'), { recursive: true });
    linkDir(real, join(tmp, 'link'));
    expect(sameFile(real, real)).toBe(true);
    expect(sameFile(join(tmp, 'link'), real)).toBe(true);
    expect(sameFile(join(real, 'sub', '..'), real)).toBe(true);
  });

  test('다른 폴더·파일은 다르다', () => {
    mkdirSync(join(tmp, 'a'));
    mkdirSync(join(tmp, 'b'));
    writeFileSync(join(tmp, 'a', 'f'), 'x');
    writeFileSync(join(tmp, 'b', 'f'), 'x');
    expect(sameFile(join(tmp, 'a'), join(tmp, 'b'))).toBe(false);
    expect(sameFile(join(tmp, 'a', 'f'), join(tmp, 'b', 'f'))).toBe(false);
    expect(sameFile(join(tmp, 'a'), tmp)).toBe(false);
  });

  test('한쪽이 없으면 예외', () => {
    mkdirSync(join(tmp, 'a'));
    expect(() => sameFile(join(tmp, 'a'), join(tmp, 'none'))).toThrow();
  });

  test.skipIf(process.platform !== 'win32')('Windows: 대소문자만 다른 경로는 같다', () => {
    mkdirSync(join(tmp, 'Folder'));
    expect(sameFile(join(tmp, 'Folder'), join(tmp, 'FOLDER'))).toBe(true);
  });
});
