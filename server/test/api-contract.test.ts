import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOME_PATH, SCREENS, screenOf } from '../src/api/screens.ts';

const API_DIR = join(import.meta.dir, '../src/api');

describe('화면과 함께 쓰는 API 계약(src/api)', () => {
  // 화면 빌드(web/)가 이 폴더의 파일을 그대로 묶는다 — 서버 모듈(Bun·DB·Hono)을 가져오면 화면 빌드에 딸려 들어간다
  test('같은 폴더의 파일 말고는 아무것도 가져오지 않는다', () => {
    const files = readdirSync(API_DIR).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const f of files) {
      const src = readFileSync(join(API_DIR, f), 'utf8');
      for (const m of src.matchAll(/\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm)) {
        const spec = m[1] ?? m[2] ?? m[3] ?? '';
        if (!/^\.\/[\w-]+\.ts$/.test(spec)) {
          bad.push(`${f}: ${spec}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('화면 목록', () => {
  test('화면 주소·옛 문서 주소·단축키가 겹치지 않는다', () => {
    for (const key of ['id', 'path', 'page', 'key'] as const) {
      expect(new Set(SCREENS.map((s) => s[key])).size).toBe(SCREENS.length);
    }
    expect(SCREENS.some((s) => s.path === HOME_PATH)).toBe(true);
  });

  test('화면 주소·옛 문서 주소·첫 화면을 같은 화면으로 읽는다', () => {
    expect(screenOf('/agent')?.id).toBe('agent');
    expect(screenOf('/agent.html')?.id).toBe('agent');
    expect(screenOf('/')?.id).toBe('home');
    expect(screenOf('/agent/x')).toBeNull();
    expect(screenOf('/api/agent')).toBeNull();
  });

  // 알림함·메신저 글의 링크는 화면 주소(`/agent#…`)로 만든다. 옛 문서 주소(`/agent.html#…`)는 예전 기록을 위해 서버가 넘길 뿐이다
  test('서버 코드는 옛 문서 주소로 링크를 만들지 않는다(넘기는 곳만 안다)', () => {
    const src = join(import.meta.dir, '../src');
    const allowed = new Set(['api/screens.ts', 'http/screens.ts']);
    const old = new RegExp(`/(${SCREENS.map((s) => s.id).join('|')})\\.html`);
    const offenders = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .map((f) => f.replaceAll('\\', '/'))
      .filter((f) => f.endsWith('.ts') && !allowed.has(f))
      .filter((f) => readFileSync(join(src, f), 'utf8').split('\n').some((line) => old.test(line) && !line.includes('옛')));
    expect(offenders).toEqual([]);
  });
});
