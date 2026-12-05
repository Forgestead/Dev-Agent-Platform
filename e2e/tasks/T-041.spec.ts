import { test, expect, type Frame, type Page } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { openScreen } from '../support/screen.ts';

// TC-039: Diff syntax highlighting on the agent screen (06 section 3.3 S-02, T-041).
// Needs one review-wait session seeded by e2e/seed/issue-sessions.ts (QA_SEED=1 start-app.sh — run apart from @core).
// The diff API answer is replaced by a fixed fixture; nothing else is faked.
const TAG = { tag: ['@task:T-041'] };
const SESSION_TITLE = '변경 확인 대기 이슈 PR 있음';
const BIG_LINES = 2000; // 1 hunk header + 2000 added lines = 2001 lines (> 2000 threshold)
const LONG_TAIL = 'x'.repeat(260);

// Builds one file block of a git diff. `body` lines already carry their +/-/space prefix.
function fileBlock(path: string, body: string[], isNew = false): string {
  return [
    `diff --git a/${path} b/${path}`,
    isNew ? 'new file mode 100644' : 'index 1111111..2222222 100644',
    `--- ${isNew ? '/dev/null' : 'a/' + path}`,
    `+++ b/${path}`,
    ...body,
  ].join('\n');
}

function buildFixture(): string {
  const java = fileBlock('src/main/java/demo/Demo.java', [
    '@@ -10,12 +10,14 @@ class Demo',
    ' public class Demo {',
    '     /* block comment starts here',
    '      * middle line one',
    '      * middle line two */',
    '-    int old = 1;',
    '+    String text = "hello";',
    '+    int count = 42;',
    '     // tail comment',
    '+    String block = """',
    '+        multi line text',
    '+        """;',
    `+    String longLine = "${LONG_TAIL}";`,
    '     public static void main(String[] args) {',
    '-        return;',
    '+        System.out.println(true);',
    '     }',
  ]);
  const ts = fileBlock('web/app.ts', [
    '@@ -1,3 +1,4 @@',
    ' import { x } from "./x";',
    '-const a = 1;',
    '+const a: number = 2; // note',
    '+export function run(): string { return `v${a}`; }',
  ]);
  const sql = fileBlock('db/q.sql', [
    '@@ -1,2 +1,2 @@',
    '-SELECT id FROM t WHERE n = 1;',
    "+SELECT id, name FROM t WHERE n = 'a' -- cmt",
  ]);
  const yml = fileBlock('conf/app.yml', ['@@ -1,2 +1,3 @@', ' server:', '-  port: 1', '+  port: 8778', '+  name: "demo" # c']);
  const css = fileBlock('web/s.css', ['@@ -1,2 +1,3 @@', ' .a {', '-  color: red;', '+  color: #fff;', '+  margin: 0 auto;', ' }']);
  const md = fileBlock('docs/readme.md', ['@@ -1,2 +1,3 @@', ' # Title', '-old text', '+**bold** text with `code`', '+- item']);
  const tsx = fileBlock('web/View.tsx', [
    '@@ -1,4 +1,6 @@',
    ' export function View({ n }: { n: number }) {',
    '-  return <div>{n}</div>;',
    '+  const label = "n";',
    '+  return <section className="box"><span id="s">{label}{n}</span></section>;',
    ' }',
  ]);
  const html = fileBlock('web/page.html', [
    '@@ -1,6 +1,9 @@',
    ' <html>',
    '+<style>.k { color: red; }</style>',
    '+<script>const v = 1; function f() { return v; }</script>',
    ' <body class="b">hi</body>',
    ' </html>',
  ]);
  const noExt = fileBlock('Makefile', ['@@ -1,2 +1,2 @@', '-all: build', '+all: build test # plain']);
  const xyz = fileBlock('data/blob.xyz', ['@@ -1,2 +1,2 @@', '-class A { int b = 1; }', '+class A { String b = "x"; }']);
  const big = fileBlock(
    'gen/Big.java',
    ['@@ -0,0 +1,2000 @@', ...Array.from({ length: BIG_LINES }, (_, i) => `+int v${i} = ${i};`)],
    true,
  );
  const evil = fileBlock('web/evil.js', [
    '@@ -1,2 +1,4 @@',
    ' const ok = 1;',
    "+const a = '<img src=x onerror=alert(1)>';",
    "+const b = '</span><script>window.__x=1</script>';",
    '+const c = "\\"><svg onload=window.__y=1>";',
  ]);
  return [java, ts, sql, yml, css, md, tsx, html, noExt, xyz, big, evil].join('\n') + '\n';
}

// Existing page-wide web font stylesheet (all screens, since before T-041). Not a T-041 request.
const PRE_EXISTING_FONT_CDN = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@';

type Watch = { errors: string[]; external: string[]; dialogs: string[] };

function watch(page: Page, origin: string): Watch {
  const w: Watch = { errors: [], external: [], dialogs: [] };
  page.on('pageerror', (e) => w.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') w.errors.push(`console.${m.type()}: ${m.text()}`);
  });
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    if (new URL(u).origin === origin || u.startsWith(PRE_EXISTING_FONT_CDN)) return;
    w.external.push(u);
  });
  page.on('dialog', async (d) => { w.dialogs.push(d.message()); await d.dismiss(); });
  return w;
}

// The agent screen is a React screen drawn in the page (ui = the main frame). highlight.js is loaded from
// /vendor/highlight/ when the Diff tab opens; request routing, init scripts and event watching stay on the page.
async function openDiff(page: Page, theme: 'light' | 'dark'): Promise<Frame> {
  await page.addInitScript((t) => { try { localStorage.setItem('mb-theme', t); } catch { /* ignore */ } }, theme);
  const fixture = buildFixture();
  await page.route(/\/api\/agent\/sessions\/\d+\/diff/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: true, diff: fixture }) }));
  const ui = await openScreen(page, '/agent');
  await ui.locator('.sitem', { hasText: SESSION_TITLE }).first().click();
  await ui.locator('.tabs .tab[data-p="diff"]').click();
  await expect(ui.locator('#diff details.df').first()).toBeVisible();
  return ui;
}

const fileBox = (ui: Frame, name: string) => ui.locator('#diff details.df', { hasText: name }).first();
async function expand(ui: Frame, name: string) {
  const box = fileBox(ui, name);
  await box.locator('summary').click();
  await expect(box.locator('.dfb .l').first()).toBeVisible();
  return box;
}
const colorOf = (loc: ReturnType<Page['locator']>) => loc.first().evaluate((el) => getComputedStyle(el).color);
const bgOf = (loc: ReturnType<Page['locator']>) => loc.first().evaluate((el) => getComputedStyle(el).backgroundColor);

test('TC-039 (1)(2)(3) java: colors, line backgrounds, theme switch on same nodes, comment across lines', TAG, async ({ page }, testInfo) => {
  const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  const ui = await openDiff(page, 'light');
  await shot(page, testInfo, 'diff-collapsed');
  const box = await expand(ui, 'Demo.java');
  await shot(page, testInfo, 'java-light');

  // (1) spans exist, token colors differ, add/del backgrounds and prefix/number cells intact
  expect(await box.locator('.dfb [class*="hljs-"]').count()).toBeGreaterThan(5);
  const kw = await colorOf(box.locator('.hljs-keyword'));
  const str = await colorOf(box.locator('.hljs-string'));
  const cmt = await colorOf(box.locator('.hljs-comment'));
  expect(new Set([kw, str, cmt]).size).toBe(3);
  const addBg = await bgOf(box.locator('.l.add'));
  const delBg = await bgOf(box.locator('.l.del'));
  expect(addBg).not.toBe('rgba(0, 0, 0, 0)');
  expect(delBg).not.toBe('rgba(0, 0, 0, 0)');
  expect(addBg).not.toBe(delBg);
  const firstAdd = (await box.locator('.l.add').first().innerText()).replace(/\s+/g, '');
  expect(firstAdd).toContain('+String');
  expect(await box.locator('.l.add').first().locator('i').count()).toBe(2);
  expect(await box.locator('.l.del').first().locator('i').count()).toBe(2);
  expect((await box.locator('.l.del').first().innerText()).replace(/\s+/g, '')).toContain('-int');

  // (3) block comment spread over three lines: each line is wrapped by its own comment span, nothing leaks
  const lines = box.locator('.dfb .l');
  const texts = await lines.allInnerTexts();
  const idx = texts.findIndex((t) => t.includes('block comment starts'));
  expect(idx).toBeGreaterThan(-1);
  for (let k = idx; k < idx + 3; k++) {
    const cmtSpan = lines.nth(k).locator('.hljs-comment');
    await expect(cmtSpan.first()).toBeVisible();
    expect(await colorOf(cmtSpan)).toBe(cmt);
  }
  expect(await box.locator('.dfb .hljs-comment .l').count()).toBe(0);
  const lineHtml = await lines.evaluateAll((els) => els.map((e) => e.outerHTML));
  for (const h of lineHtml) {
    expect((h.match(/<span/g) ?? []).length).toBe((h.match(/<\/span>/g) ?? []).length);
  }

  // (2) theme switch to dark: same DOM node, different color, no redraw
  await box.locator('.hljs-keyword').first().evaluate((el) => { (window as unknown as { __n: Element }).__n = el; });
  await ui.locator('#themeBtn').click();
  await expect(ui.locator('html')).toHaveAttribute('data-theme', 'dark');
  const same = await box.locator('.hljs-keyword').first().evaluate((el) => (window as unknown as { __n: Element }).__n === el && el.isConnected);
  expect(same).toBe(true);
  const kwDark = await colorOf(box.locator('.hljs-keyword'));
  expect(kwDark).not.toBe(kw);
  const [r, , b] = kwDark.match(/\d+/g)!.map(Number);
  expect(b).toBeGreaterThan(r); // Dark+ keyword is blue
  await shot(page, testInfo, 'java-dark');
  expect(w.errors).toEqual([]);
  expect(w.external).toEqual([]);
});

test('TC-039 (4) ts sql yml css md tsx html are highlighted', TAG, async ({ page }, testInfo) => {
  const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  const ui = await openDiff(page, 'light');
  for (const n of ['app.ts', 'q.sql', 'app.yml', 's.css', 'readme.md', 'View.tsx', 'page.html']) {
    const box = await expand(ui, n);
    expect(await box.locator('.dfb [class*="hljs-"]').count(), `${n} has hljs spans`).toBeGreaterThan(0);
  }
  // JSX tag and script/style code are coloured, not plain
  const tsx = fileBox(ui, 'View.tsx');
  expect(await tsx.locator('.dfb .hljs-tag, .dfb .hljs-name').count()).toBeGreaterThan(0);
  const html = fileBox(ui, 'page.html');
  expect(await html.locator('.dfb .language-javascript .hljs-keyword').count()).toBeGreaterThan(0);
  expect(await html.locator('.dfb .language-css [class*="hljs-"]').count()).toBeGreaterThan(0);
  await html.scrollIntoViewIfNeeded();
  await shot(page, testInfo, 'tsx-html-highlighted');
  expect(w.errors).toEqual([]);
  expect(w.external).toEqual([]);
});

test('TC-039 (5) no extension and unknown extension stay plain', TAG, async ({ page }, testInfo) => {
  const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  const ui = await openDiff(page, 'light');
  for (const n of ['Makefile', 'blob.xyz']) {
    const box = await expand(ui, n);
    expect(await box.locator('.dfb [class*="hljs-"]').count(), `${n} plain`).toBe(0);
    expect(await box.locator('.dfb .l.add').count()).toBeGreaterThan(0);
  }
  await expect(fileBox(ui, 'blob.xyz').locator('.dfb')).toContainText('String b');
  await shot(page, testInfo, 'plain-files');
  expect(w.errors).toEqual([]);
});

test('TC-039 (6)(8) 2001-line file is plain with a notice, collapsed files are not drawn', TAG, async ({ page }, testInfo) => {
  const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  const ui = await openDiff(page, 'light');
  // (8) nothing drawn before opening
  expect(await fileBox(ui, 'Big.java').locator('.dfb').innerHTML()).toBe('');
  expect(await fileBox(ui, 'Demo.java').locator('.dfb').innerHTML()).toBe('');
  expect(await ui.locator('#diff [class*="hljs-"]').count()).toBe(0);
  // (6)
  const big = await expand(ui, 'Big.java');
  expect(await big.locator('.dfb [class*="hljs-"]').count()).toBe(0);
  await expect(big.locator('.dfb')).toContainText('문법 강조 생략');
  expect(await big.locator('.dfb .l.add').count()).toBe(BIG_LINES);
  await shot(page, testInfo, 'big-file-plain');
  expect(w.errors).toEqual([]);
});

test('TC-039 (7) malicious strings stay literal text and never run', TAG, async ({ page }, testInfo) => {
  const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  const ui = await openDiff(page, 'light');
  const box = await expand(ui, 'evil.js');
  await expect(box.locator('.dfb')).toContainText('<img src=x onerror=alert(1)>');
  await expect(box.locator('.dfb')).toContainText('</span><script>window.__x=1</script>');
  await expect(box.locator('.dfb')).toContainText('"><svg onload=window.__y=1>');
  expect(await ui.locator('#diff img, #diff script, #diff svg').count()).toBe(0);
  const flags = await ui.evaluate(() => {
    const g = window as unknown as { __x?: unknown; __y?: unknown };
    return { x: typeof g.__x, y: typeof g.__y };
  });
  expect(flags).toEqual({ x: 'undefined', y: 'undefined' });
  expect(w.dialogs).toEqual([]);
  await box.scrollIntoViewIfNeeded();
  await shot(page, testInfo, 'evil-literal');
  expect(w.errors).toEqual([]);
});

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    test(`TC-039 (9) ${theme} ${width}px no page overflow, code scrolls inside block`, TAG, async ({ page }, testInfo) => {
      const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
      await page.setViewportSize({ width, height: 900 });
      const ui = await openDiff(page, theme);
      const box = await expand(ui, 'Demo.java');
      await box.scrollIntoViewIfNeeded();
      const m = await ui.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      const offenders = await ui.evaluate((iw) => Array.from(document.querySelectorAll('body *')).filter((el) => !el.closest('.dfb') && el.getBoundingClientRect().right > iw + 0.5).slice(0, 6).map((el) => el.tagName + '.' + String((el as HTMLElement).className).slice(0, 40) + (el.closest('#diff') ? ' [in #diff]' : ' [outside #diff]')), m.iw);
      console.log('OVERFLOW-CHECK ' + JSON.stringify({ sw: m.sw, iw: m.iw, offenders }));
      expect(offenders.filter((o) => o.includes('[in #diff]'))).toEqual([]);
      expect.soft(m.sw, 'page scrollWidth').toBeLessThanOrEqual(m.iw);
      const inner = await box.locator('.dfb').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ox: getComputedStyle(el).overflowX }));
      expect(inner.ox).toBe('auto');
      if (width === 390) expect(inner.sw).toBeGreaterThan(inner.cw);
      expect(await box.locator('.dfb [class*="hljs-"]').count()).toBeGreaterThan(5);
      await shot(page, testInfo, `java-${theme}-${width}`);
      expect(w.errors).toEqual([]);
      expect(w.external).toEqual([]);
    });
  }
}
