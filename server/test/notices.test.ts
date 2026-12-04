import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { bundledPackages, noticesText, packageNotice, vendorNotices } from '../scripts/notices.ts';

const root = mkdtempSync(join(tmpdir(), 'dev-agent-notices-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function pkg(dir: string, json: object, files: Record<string, string> = {}): string {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify(json));
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

describe('서드파티 목록', () => {
  test('빌드 입력에서 묶인 패키지만: 범위 이름·중첩(가장 안쪽)·Windows 경로, 앱 소스는 뺀다', () => {
    const got = bundledPackages(
      [
        'src/main.ts',
        'node_modules/hono/dist/index.js',
        'node_modules/hono/dist/router.js',
        'node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs',
        'node_modules/a/node_modules/b/index.js',
        'C:\\work\\server\\node_modules\\drizzle-orm\\index.js',
      ],
      '/work/server',
    );
    expect([...got.keys()]).toEqual(['@anthropic-ai/claude-agent-sdk', 'b', 'drizzle-orm', 'hono']);
    // 폴더는 실행한 OS 의 절대 경로(/ 구분 — Windows 면 드라이브 글자가 붙는다)
    const abs = (rel: string) => resolve('/work/server', rel).split('\\').join('/');
    expect(got.get('b')).toBe(abs('node_modules/a/node_modules/b'));
    expect(got.get('hono')).toBe(abs('node_modules/hono'));
  });

  test('패키지 알림: 라이선스(글·객체), 저장소 주소, 라이선스 파일(없으면 null)', () => {
    const a = packageNotice(pkg(join(root, 'a'), { name: 'a', version: '1.0.0', license: 'MIT', repository: { url: 'git+https://github.com/x/a.git' } }, { 'LICENSE.md': 'MIT 글' }));
    expect(a).toEqual({ name: 'a', version: '1.0.0', license: 'MIT', homepage: 'https://github.com/x/a', text: 'MIT 글' });
    const b = packageNotice(pkg(join(root, 'b'), { name: 'b', version: '2.0.0', license: { type: 'Apache-2.0' }, homepage: 'https://b.dev' }));
    expect(b).toEqual({ name: 'b', version: '2.0.0', license: 'Apache-2.0', homepage: 'https://b.dev', text: null });
  });

  test('화면에 넣은 외부 파일: VERSION.md 의 이름·버전과 라이선스', () => {
    const dir = join(root, 'static', 'vendor', 'highlight');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'VERSION.md'), '# highlight.js (vendored)\n\n- version **11.12.0** (pinned)\n');
    writeFileSync(join(dir, 'LICENSE'), 'BSD 3-Clause');
    expect(vendorNotices(join(root, 'static'))).toEqual([{ name: 'highlight.js', version: '11.12.0', text: 'BSD 3-Clause' }]);
    expect(vendorNotices(join(root, 'nope'))).toEqual([]);
  });

  test('글: 런타임·패키지·화면 파일 순, 라이선스 글은 코드 블록(글 안에 ``` 가 있으면 더 긴 울타리)', () => {
    const text = noticesText({
      appVersion: '3.0.0',
      bunVersion: '1.3.14',
      packages: [
        { name: 'hono', version: '4.13.23', license: 'MIT', homepage: 'https://hono.dev', text: 'MIT\n```x```' },
        { name: 'drizzle-orm', version: '0.45.4', license: 'Apache-2.0', homepage: null, text: null },
      ],
      vendors: [{ name: 'highlight.js', version: '11.12.0', text: 'BSD' }],
    });
    expect(text).toContain('Dev Agent 3.0.0 실행 파일(모든 OS 용 같음)');
    expect(text).toContain('https://github.com/oven-sh/bun/blob/bun-v1.3.14/LICENSE.md');
    expect(text.match(/^## .*/gm)).toEqual(['## Bun 1.3.14 (런타임)', '## hono 4.13.23 — MIT', '## drizzle-orm 0.45.4 — Apache-2.0', '## highlight.js 11.12.0 (화면에 넣은 파일)']);
    expect(text).toContain('````\nMIT\n```x```\n````');
    expect(text).toContain('(패키지에 라이선스 파일이 없습니다. Apache-2.0 라이선스입니다.)');
  });
});
