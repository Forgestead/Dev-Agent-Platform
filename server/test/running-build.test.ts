import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isCompiled, newestMtime, thisProgram } from '../src/platform/running-build.ts';

const root = mkdtempSync(join(tmpdir(), 'dev-agent-build-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

test('소스 폴더에서 가장 늦게 고친 .ts 의 시각(하위 폴더 포함, 다른 확장자는 보지 않는다)', () => {
  mkdirSync(join(root, 'src', 'deep'), { recursive: true });
  const at = (name: string, sec: number) => {
    writeFileSync(join(root, 'src', name), '');
    utimesSync(join(root, 'src', name), sec, sec);
  };
  at('a.ts', 1_000);
  at('deep/b.ts', 3_000);
  at('notes.md', 9_000);
  expect(newestMtime(join(root, 'src'), '.ts')).toBe(3_000_000);
  expect(newestMtime(join(root, 'nope'), '.ts')).toBeNull();
});

test('실행 파일 안의 가상 폴더를 알아보고, 이 프로세스(소스 실행)는 시작 시각과 소스 시각을 준다', () => {
  expect(isCompiled('/$bunfs/root')).toBe(true);
  expect(isCompiled('B:\\~BUN\\root')).toBe(true);
  expect(isCompiled('/Users/me/server/src/platform')).toBe(false);
  const p = thisProgram();
  expect(p.startedAt).toBeLessThanOrEqual(Date.now());
  expect(p.startedAt).toBeGreaterThan(Date.now() - 3_600_000);
  expect(p.builtAt()).toBeGreaterThan(0);
});
