import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fileId, isCompiled, newestMtime, SOURCE_EXTENSIONS, thisProgram } from '../src/platform/running-build.ts';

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
  // 소스 실행은 글로 불러오는 파일(마이그레이션 SQL·설정 틀)도 본다
  at('deep/0001_x.sql', 5_000);
  expect(newestMtime(join(root, 'src'), SOURCE_EXTENSIONS)).toBe(5_000_000);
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

test('실행 파일이 바뀌었는지는 시각이 아니라 파일로 본다 — 옛 시각으로 바꿔 넣은 새 파일도 알아본다', () => {
  const exe = join(root, 'app');
  writeFileSync(exe, 'v1');
  utimesSync(exe, 1_000, 1_000);
  const before = fileId(exe);
  // 받은 새 파일을 mv 로 넣었다: 내용·번호가 다르고 시각은 띄운 때보다 앞선다
  writeFileSync(join(root, 'app.new'), 'v2-longer');
  utimesSync(join(root, 'app.new'), 900, 900);
  renameSync(join(root, 'app.new'), exe);
  expect(fileId(exe)).not.toBe(before);
  expect(fileId(join(root, 'nope'))).toBeNull();
});
