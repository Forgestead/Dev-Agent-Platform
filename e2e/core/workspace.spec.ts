import { test, expect, type Page, type Request } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shot } from '../support/shot.ts';
import { openScreen } from '../support/screen.ts';

// TC-044: the workspace screen (React). A temp folder is registered through the API (the QA instance keeps workspaces on;
// the folder is outside the QA home, which checkPath would refuse). Real Claude turns are out of scope: conversations are
// faked with page.route, the folder tree and file views are the real server.

// Document preview payloads. The old screen re-escaped nothing after joinPath turned %22 back into a quote.
const EVIL_MD = `# 악성 문서

[x](a%22%20onmouseover%3D%22window.__pwned%3D1)

![x](b%22%20onerror%3D%22window.__pwned%3D1.png)

[y](javascript:window.__pwned=1)

[d](data:text/html,<script>window.__pwned=1</script>)

<img src=x onerror=window.__pwned=1>

<script>window.__pwned=1</script>

| 칸 | 링크 |
|---|---|
| <img src=x onerror=window.__pwned=1> | [t](c%22%20onclick%3D%22window.__pwned%3D1) |

> 인용 [q](javascript:window.__pwned=1)
> ![qq](d%22%20onerror%3D%22window.__pwned%3D1.gif)

- 목록 [l](e%22%20onmouseover%3D%22window.__pwned%3D1)
  - 안쪽 <svg onload=window.__pwned=1>
  - ![s](logo.svg)

[다음 문서](sub/next.md)
`;

let dir = '';
let wsId = 0;

test.beforeAll(async ({ request }) => {
  dir = mkdtempSync(join(tmpdir(), 'qa-ws-'));
  mkdirSync(join(dir, 'docs', 'sub'), { recursive: true });
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'docs', 'evil.md'), EVIL_MD);
  writeFileSync(join(dir, 'docs', 'sub', 'next.md'), '# 다음 문서\n\n본문 **굵게**\n');
  writeFileSync(join(dir, 'docs', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__pwned=1"></svg>');
  writeFileSync(join(dir, 'src', 'app.ts'), 'line1\nline2\nline3\n');
  writeFileSync(join(dir, 'README.md'), '# Readme\n\nhello\n');
  const r = await request.post('/api/workspaces', { form: { path: dir, name: 'qa-folder', mode: 'ask' } });
  const body = await r.json();
  expect(body.ok, body.result).toBe(true);
  wsId = body.id;
});

test.afterAll(async ({ request }) => {
  if (wsId) await request.post(`/api/workspaces/${wsId}/delete`);
  if (dir) rmSync(dir, { recursive: true, force: true });
});

// Failed image/file loads of the hostile document (missing files, paths outside the folder) are expected —
// everything else in the console is an error.
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const url = msg.location().url ?? '';
    if (url.includes('favicon') || (/Failed to load resource/.test(msg.text()) && /\/api\/workspaces\/(\d+\/(raw|file)|turns\/\d+\/diff)\?/.test(url))) return;
    errors.push(`console: ${msg.text()} @ ${url}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

test('TC-044 작업 공간: 트리·문서 미리보기(스크립트 끼워 넣기 차단)·원문 전환·파일 찾기·목록 접기', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  const ui = await openScreen(page, `/workspace#w=${wsId}`);
  const root = ui.locator('.scr-workspace');
  await expect(root.locator('.whead .wname')).toHaveText('qa-folder');
  await expect(root.locator('.whead .badge')).toHaveText('확인 후 실행');
  await expect(page).toHaveURL(new RegExp(`/workspace#w=${wsId}$`));

  // 1280px: the list starts folded (sideoff), Alt+B unfolds and folds it again
  await expect(root).toHaveClass(/sideoff/);
  await page.keyboard.press('Alt+B');
  await expect(root).not.toHaveClass(/sideoff/);
  await expect(root.locator('.wside .wsp.sel')).toContainText('qa-folder');
  await page.keyboard.press('Alt+B');
  await expect(root).toHaveClass(/sideoff/);

  // File panel (closed at 1280px) → tree
  await root.locator('.whead button[title^="파일 패널"]').click();
  await expect(root.locator('.wmain')).toHaveClass(/files/);
  await expect(root.locator('.ftree .fr[data-dir="docs"]')).toBeVisible();
  await expect(root.locator('.ftree .fr[data-file="README.md"]')).toBeVisible();
  await root.locator('.ftree .fr[data-dir="docs"]').click();
  await root.locator('.ftree .fr[data-file="docs/evil.md"]').click();
  const doc = root.locator('.fview .doc');
  await expect(doc.locator('h1')).toHaveText('악성 문서');
  await shot(page, testInfo, 'evil-preview');

  // Nothing in the preview can run script: no on* attributes, no javascript:/data: links, images only through /raw
  const report = await doc.evaluate((el) => {
    const attrs: string[] = [];
    el.querySelectorAll('*').forEach((n) => {
      for (const a of Array.from(n.attributes)) attrs.push(`${n.tagName.toLowerCase()} ${a.name}=${a.value}`);
    });
    return { attrs, tags: Array.from(new Set(Array.from(el.querySelectorAll('*')).map((n) => n.tagName.toLowerCase()))) };
  });
  for (const a of report.attrs) {
    expect(a, a).not.toMatch(/^\S+ on/i);
    expect(a, a).not.toMatch(/(href|src)=\s*(javascript|data|vbscript):/i);
  }
  expect(report.tags).not.toContain('script');
  expect(report.tags).not.toContain('svg');
  expect(report.tags).not.toContain('iframe');
  for (const a of report.attrs.filter((x) => /^img src=/.test(x))) expect(a).toMatch(new RegExp(`^img src=/api/workspaces/${wsId}/raw\\?path=`));
  for (const a of report.attrs.filter((x) => /^a href=/.test(x))) expect(a).toMatch(/^a href=(#|https?:\/\/)/);
  // The payload text is shown as text
  await expect(doc).toContainText('<img src=x onerror=window.__pwned=1>');
  // Hover and click every link and image (file links open other files — they must not run anything either)
  for (const el of await doc.locator('a, img').all()) await el.hover().catch(() => undefined);
  const links = await doc.locator('a[data-open]').evaluateAll((as) => as.map((a) => a.getAttribute('data-open')));
  expect(links).toContain('docs/sub/next.md');
  const openEvil = async () => {
    await root.locator('.fbar button[title^="폴더 트리"]').click();
    await root.locator('.ftree .fr[data-file="docs/evil.md"]').click();
    await expect(doc.locator('h1')).toHaveText('악성 문서');
  };
  for (let i = 0; i < links.length; i++) {
    if (links[i] === 'docs/sub/next.md') continue;
    await doc.locator('a[data-open]').nth(i).click();
    await expect(root.locator('.fbar .fp')).toHaveText(links[i]!);
    await openEvil();
  }
  for (const a of await doc.locator('a[href^="http"]').all()) await a.hover();
  expect(await page.evaluate(() => (window as unknown as { __pwned?: unknown }).__pwned)).toBeUndefined();
  // The address did not move (href="#" links are handled, not followed)
  await expect(page).toHaveURL(new RegExp(`/workspace#w=${wsId}$`));

  // A file link in the document opens that file
  await doc.locator('a[data-open="docs/sub/next.md"]').click();
  await expect(root.locator('.fbar .fp')).toHaveText('docs/sub/next.md');
  await expect(doc.locator('h1')).toHaveText('다음 문서');
  await expect(doc.locator('b')).toHaveText('굵게');

  // Preview ↔ source
  await root.locator('.fbar .seg .tab', { hasText: '원문' }).click();
  await expect(root.locator('.fview pre.cd')).toContainText('본문 **굵게**');
  await expect(root.locator('.fview .doc')).toHaveCount(0);
  await root.locator('.fbar .seg .tab', { hasText: '미리보기' }).click();
  await expect(doc.locator('h1')).toHaveText('다음 문서');

  // Ctrl+P finder (must not open the print dialog): find app.ts and open it
  await root.locator('.wchat').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+P');
  const qo = root.locator('.qo');
  await expect(qo).toBeVisible();
  await qo.locator('input').fill('app');
  await expect(qo.locator('.qr.sel b')).toHaveText('app.ts');
  await shot(page, testInfo, 'finder');
  await page.keyboard.press('Enter');
  await expect(qo).toHaveCount(0);
  await expect(root.locator('.fbar .fp')).toHaveText('src/app.ts');
  await expect(root.locator('.fview pre.cd')).toContainText('line2');
  // Esc closes the finder without opening anything
  await page.keyboard.press('Control+P');
  await expect(qo).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(qo).toHaveCount(0);
  await shot(page, testInfo, 'source');
  expect(errors).toEqual([]);
});

// A faked conversation: a finished turn with changed files and a revert point, a reverted turn, and a running turn
// with two approvals waiting.
function conversation(live: boolean) {
  const at = new Date().toISOString();
  const turn = (id: number, over: Record<string, unknown>) => ({
    id,
    workspaceId: wsId,
    threadId: 9001,
    question: `요청 ${id}`,
    answerMd: null,
    state: 'DONE',
    claudeSessionId: 's',
    model: 'sonnet',
    lastError: null,
    turns: 3,
    inputTokens: 0,
    outputTokens: 0,
    elapsedMs: 4000,
    changed: null,
    origin: null,
    revertedAt: null,
    checkpoint: false,
    createdAt: at,
    startedAt: at,
    finishedAt: at,
    updatedAt: at,
    active: false,
    ...over,
  });
  return {
    threadId: 9001,
    workspaceId: wsId,
    liveId: 9003,
    events: live ? [{ id: 1, sessionId: 3_000_009_003, kind: 'TOOL', message: 'Bash ls -la', detail: null, hasDetail: false, createdAt: at }] : [],
    pending: live
      ? [
          { id: 4_000_001, turnId: 9003, tool: 'Bash', summary: 'rm -rf build', detail: 'rm -rf build\n(작업 폴더에서)', createdAt: Date.now() },
          { id: 4_000_002, turnId: 9003, tool: 'Edit', summary: 'README.md', detail: 'README.md', createdAt: Date.now() },
        ]
      : [],
    turns: [
      turn(9001, { answerMd: '## 결과\n- **정리함** `docs`\n<script>window.__pwned=1</script>', changed: 'M README.md\nA src/new.ts', checkpoint: true }),
      turn(9002, { answerMd: '두 번째 답', changed: 'M README.md', revertedAt: at }),
      live ? turn(9003, { state: 'RUNNING', active: true, finishedAt: null, answerMd: null }) : turn(9003, { answerMd: '세 번째 답' }),
    ],
    ...(live ? { running: { model: 'sonnet', effort: 'high', startedAt: Date.now() } } : {}),
  };
}

test('TC-044 작업 공간: 대화 카드·확인 후 실행 허용/거부·바뀐 파일·되돌리기', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  let live = true;
  const posts: { url: string; body: string }[] = [];
  const keep = (r: Request) => posts.push({ url: new URL(r.url()).pathname, body: r.postData() ?? '' });
  await page.route('**/api/workspaces/threads/9001**', (route) => route.fulfill({ json: conversation(live) }));
  await page.route(`**/api/workspaces/${wsId}/threads**`, (route) =>
    route.fulfill({ json: [{ workspaceId: wsId, workspace: 'qa-folder', id: 9001, turns: 3, title: '요청 9001', state: live ? 'RUNNING' : 'DONE', updatedAt: new Date().toISOString() }] }),
  );
  // The first answer is refused (as a request without Origin would be) — the card must come back. The refusal is held until
  // the test has seen the card leave: the screen reads the thread again right after the answer, so the gap is otherwise a
  // few milliseconds (CI missed it).
  let refuseNext = true;
  let releaseRefusal = () => {};
  const refusalHeld = new Promise<void>((res) => (releaseRefusal = res));
  await page.route('**/api/workspaces/approvals/*', async (route) => {
    if (refuseNext) {
      refuseNext = false;
      await refusalHeld;
      return route.fulfill({ json: { ok: false, result: '화면에서 보낸 요청이 아닙니다.' } });
    }
    keep(route.request());
    return route.fulfill({ json: { ok: true, result: '처리했습니다.' } });
  });
  await page.route('**/api/workspaces/turns/*/revert', (route) => {
    keep(route.request());
    return route.fulfill({ json: { ok: true, result: '되돌렸습니다: 2개' } });
  });
  await page.route('**/api/workspaces/turns/9001/diff**', (route) =>
    route.fulfill({ json: { git: true, diff: '@@ -0,0 +1 @@\n+export const x = 1;\n', path: 'src/new.ts', turn: 9001, kind: 'A' } }),
  );

  const ui = await openScreen(page, `/workspace#w=${wsId}&t=9001`);
  const root = ui.locator('.scr-workspace');
  // Turns: question bubbles, the answer (md-lite, escaped), changed files, the reverted badge, the running turn
  await expect(root.locator('.wq .bub')).toHaveText(['요청 9001', '요청 9002', '요청 9003']);
  const first = root.locator('.wa').first();
  await expect(first.locator('.md b')).toHaveText('정리함');
  await expect(first.locator('.md')).toContainText('<script>window.__pwned=1</script>');
  await expect(first.locator('.wchg .cf')).toHaveCount(2);
  await expect(first.locator('[data-revert="9001"]')).toBeVisible();
  await expect(root.locator('.wa').nth(1).locator('.badge', { hasText: '되돌림' })).toBeVisible();
  await expect(root.locator('.wa.live')).toContainText('작업 중');
  await expect(root.locator('.wa.live .wlog')).toContainText('Bash ls -la');

  // Approval cards
  const cards = root.locator('.wask');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('rm -rf build');
  await shot(page, testInfo, 'approvals');
  // A refused answer: the card leaves (polls while the answer is on its way keep it out), then comes back since the session
  // still waits
  await cards.first().locator('[data-act="allow"]').click();
  await expect(cards).toHaveCount(1);
  await page.waitForTimeout(2500); // one 2 s poll (live) passes while the answer is held
  await expect(cards).toHaveCount(1);
  releaseRefusal();
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('rm -rf build');
  await cards.first().locator('[data-act="allow"]').click();
  await expect(cards).toHaveCount(1);
  await cards.first().locator('input').fill('그 파일은 건드리지 마');
  await cards.first().locator('[data-act="deny"]').click();
  await expect(cards).toHaveCount(0);
  expect(posts.map((p) => p.url)).toEqual(['/api/workspaces/approvals/4000001', '/api/workspaces/approvals/4000002']);
  expect(new URLSearchParams(posts[0]!.body).get('allow')).toBe('true');
  expect(new URLSearchParams(posts[0]!.body).get('remember')).toBe('false');
  expect(new URLSearchParams(posts[1]!.body).get('allow')).toBe('false');
  expect(new URLSearchParams(posts[1]!.body).get('message')).toBe('그 파일은 건드리지 마');

  // Changed file chip with a revert point: opens "이 요청의 변경" for that turn
  await first.locator('.cf[data-open="src/new.ts"]').click();
  await expect(root.locator('.fbar .fp')).toHaveText('src/new.ts');
  await expect(root.locator('.fbar .seg .tab.sel')).toHaveText('이 요청의 변경');
  await expect(root.locator('.fview .fdiff .a')).toHaveText('+export const x = 1;');
  await expect(root.locator('.fview')).toContainText('이 요청에서 새로 만든 파일입니다.');

  // Revert is refused while a turn runs; once it has finished (next 2 s poll), it asks and posts
  live = false;
  await expect(root.locator('.wa.live')).toHaveCount(0, { timeout: 10_000 });
  await expect(root.locator('.wa').nth(2)).toContainText('세 번째 답');
  page.once('dialog', (d) => d.accept());
  await first.locator('[data-revert="9001"]').click();
  await expect.poll(() => posts.length).toBe(3);
  expect(posts[2]!.url).toBe('/api/workspaces/turns/9001/revert');
  expect(await page.evaluate(() => (window as unknown as { __pwned?: unknown }).__pwned)).toBeUndefined();
  await shot(page, testInfo, 'reverted');
  expect(errors).toEqual([]);
});

test('TC-044 작업 공간: 다른 화면이 넘겨준 글(ws.draft)을 같은 창에서 받는다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  const draft = (text: string, from: string) =>
    page.evaluate(([t, f]) => localStorage.setItem('ws.draft', JSON.stringify({ text: t, from: f, at: Date.now() })), [text, from] as const);
  // Research (same document) writes the draft, then the workspace tab is opened for the first time
  await openScreen(page, '/research');
  await draft('앞 글\n\n(여기에 할 일을 적으세요)\n\n---\n뒤 글', '리서치 #7');
  await page.keyboard.press('Alt+4');
  const input = page.locator('.scr-workspace #wsIn');
  await expect(input).toHaveValue(/\(여기에 할 일을 적으세요\)/);
  expect(await input.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe('(여기에 할 일을 적으세요)');
  await expect(page.locator('.toast', { hasText: '리서치 #7' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('ws.draft'))).toBeNull();
  // Second time: the workspace screen is already drawn (hidden) — no storage event in the same document, it reads on show
  await page.keyboard.press('Alt+2');
  await draft('에이전트 기록\n\n(여기에 할 일을 적으세요)', '이슈 qa#1');
  await page.keyboard.press('Alt+4');
  await expect(input).toHaveValue(/^에이전트 기록/);
  // A stale draft (over 10 minutes) is ignored; the user still sends, nothing was posted
  await page.keyboard.press('Alt+3');
  await page.evaluate(() => localStorage.setItem('ws.draft', JSON.stringify({ text: '오래된 글', from: 'x', at: Date.now() - 11 * 60_000 })));
  await page.keyboard.press('Alt+4');
  await expect(input).toHaveValue(/^에이전트 기록/);
  await shot(page, testInfo, 'draft');
  expect(errors).toEqual([]);
});

test('TC-044 작업 공간: 파일 보기를 별도 창으로 떼고 창 사이에 파일·인용을 주고받는다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  const ui = await openScreen(page, `/workspace#w=${wsId}`);
  const root = ui.locator('.scr-workspace');
  await expect(root.locator('.whead .wname')).toHaveText('qa-folder');
  await expect(root.locator('.wmain')).toHaveClass(/files/);
  const [pop] = await Promise.all([page.waitForEvent('popup'), root.locator('.fbar button[title^="파일 보기를 별도 창"]').click()]);
  const popErrors = collectErrors(pop);
  await expect(pop).toHaveURL(new RegExp(`/workspace#w=${wsId}&pop=1$`));
  await expect(pop.locator('.scr-workspace.pop .wfiles')).toBeVisible();
  // File panel only: no top bar, no tabs, no list, no chat
  await expect(pop.locator('.top')).toHaveCount(0);
  await expect(pop.locator('nav.nav')).toHaveCount(0);
  await expect(pop.locator('.wside, .wcol')).toHaveCount(0);
  await expect(root.locator('.wmain')).not.toHaveClass(/files/);
  // A file opened in the chat window opens in the pop-out (ws.popopen)
  await page.keyboard.press('Control+P');
  await root.locator('.qo input').fill('app.ts');
  await expect(root.locator('.qo .qr.sel b')).toHaveText('app.ts');
  await page.keyboard.press('Enter');
  await expect(pop.locator('.fbar .fp')).toHaveText('src/app.ts');
  await expect(pop.locator('.fview pre.cd')).toContainText('line3');
  await expect(root.locator('.wmain')).not.toHaveClass(/files/);
  // Select lines 2–3 in the pop-out and quote them into the chat window's input (ws.quote)
  const quoteFromPop = async () => {
    await pop.locator('.fview pre.cd').evaluate((cd) => {
      const t = cd.firstChild!;
      const r = document.createRange();
      r.setStart(t, 6);
      r.setEnd(t, 17);
      const s = getSelection()!;
      s.removeAllRanges();
      s.addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await pop.locator('.selask').click();
  };
  await quoteFromPop();
  await expect(root.locator('#wsIn')).toHaveValue('`src/app.ts` 2–3줄 의 이 부분:\n> line2\n> line3\n\n');
  // The chat window in "files only" (Alt+Shift+P): a quote from the pop-out brings the chat back so the input shows
  await page.bringToFront();
  await page.keyboard.press('Alt+Shift+P');
  await expect(root.locator('.wmain')).toHaveClass(/fmax/);
  await expect(root.locator('#wsIn')).toBeHidden();
  await quoteFromPop();
  await expect(root.locator('.wmain')).not.toHaveClass(/fmax/);
  await expect(root.locator('#wsIn')).toBeVisible();
  await expect(root.locator('#wsIn')).toHaveValue(/line3\n\n`src\/app\.ts` 2–3줄 의 이 부분:\n> line2\n> line3\n\n$/);
  await shot(pop, testInfo, 'pop-out');
  await pop.close();
  expect(popErrors).toEqual([]);
  expect(errors).toEqual([]);
});

test('TC-044 작업 공간: 한 번 실패한 대화·파일 읽기는 다음 주기에 다시 읽는다', { tag: ['@core'] }, async ({ page }) => {
  const errors = collectErrors(page);
  let threadFails = 1;
  let fileFails = 1;
  await page.route('**/api/workspaces/threads/9001**', (route) => {
    if (threadFails-- > 0) return route.fulfill({ status: 503, body: 'busy' });
    return route.fulfill({ json: conversation(false) });
  });
  await page.route(`**/api/workspaces/${wsId}/file?path=README.md**`, (route) => {
    if (fileFails-- > 0) return route.fulfill({ status: 503, body: 'busy' });
    return route.fallback();
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  const ui = await openScreen(page, `/workspace#w=${wsId}&t=9001`);
  const root = ui.locator('.scr-workspace');
  // The finished conversation is not polled, yet the failed first read is retried (2 s tick)
  await expect(root.locator('.wq .bub')).toHaveText(['요청 9001', '요청 9002', '요청 9003'], { timeout: 6000 });
  // The opened file's failed read is retried (3 s tick) instead of staying on 「불러오는 중…」
  await root.locator('.ftree [data-file="README.md"]').click();
  await expect(root.locator('.fbar .fp')).toHaveText('README.md');
  await expect(root.locator('.fview')).toContainText('hello', { timeout: 7000 });
  expect(threadFails).toBeLessThan(0);
  expect(fileFails).toBeLessThan(0);
  // the two 503s are the point of this test
  expect(errors.filter((e) => !/status of 503/.test(e))).toEqual([]);
});

test('TC-044 작업 공간: 처음 읽는 동안 바뀐 주소(알림 링크)는 처음 읽기가 끝난 뒤 그것으로 옮긴다', { tag: ['@core'] }, async ({ page, request }) => {
  const errors = collectErrors(page);
  const dirT = mkdtempSync(join(tmpdir(), 'qa-ws-t-'));
  const r = await request.post('/api/workspaces', { form: { path: dirT, name: 'qa-two', mode: 'ask' } });
  const id: number = (await r.json()).id;
  try {
    // Hold the first load (the thread list of the workspace in the address) until the address has changed
    let release = () => {};
    const held = new Promise<void>((res) => (release = res));
    let first = true;
    await page.route(`**/api/workspaces/${wsId}/threads**`, async (route) => {
      if (first) {
        first = false;
        await held;
      }
      await route.fallback();
    });
    const ui = await openScreen(page, `/workspace#w=${wsId}`);
    const root = ui.locator('.scr-workspace');
    await expect.poll(() => first).toBe(false);
    await page.evaluate((h) => (location.hash = h), `#w=${id}`);
    release();
    await expect(root.locator('.whead .wname')).toHaveText('qa-two');
    await expect(page).toHaveURL(new RegExp(`/workspace#w=${id}(&|$)`));
    expect(errors).toEqual([]);
  } finally {
    await request.post(`/api/workspaces/${id}/delete`);
    rmSync(dirT, { recursive: true, force: true });
  }
});

test('TC-044 작업 공간: 고른 작업 공간을 다른 창에서 해제하면 다른 것으로 옮기고 오류를 띄우지 않는다', { tag: ['@core'] }, async ({ page, request }) => {
  const errors = collectErrors(page);
  const dirX = mkdtempSync(join(tmpdir(), 'qa-ws-x-'));
  const r = await request.post('/api/workspaces', { form: { path: dirX, name: 'qa-gone', mode: 'ask' } });
  const id: number = (await r.json()).id;
  try {
    await page.clock.install(); // the list is re-read every 15 s — move the clock instead of waiting
    const ui = await openScreen(page, `/workspace#w=${id}`);
    const root = ui.locator('.scr-workspace');
    await expect(root.locator('.whead .wname')).toHaveText('qa-gone');
    await request.post(`/api/workspaces/${id}/delete`);
    await page.clock.fastForward(16_000);
    await expect(root.locator('.whead .wname')).toHaveText('qa-folder');
    // counted once (a retrying toHaveCount(0) would just wait for a wrong toast to fade); the toast would come before the switch
    expect(await page.locator('.toast.err').count()).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    await request.post(`/api/workspaces/${id}/delete`);
    rmSync(dirX, { recursive: true, force: true });
  }
});

test('TC-044 작업 공간: 등록 창에서 폴더를 바꾸면 파일 패널이 새 폴더를 처음부터 읽는다', { tag: ['@core'] }, async ({ page, request }) => {
  const errors = collectErrors(page);
  const dirA = mkdtempSync(join(tmpdir(), 'qa-ws-a-'));
  const dirB = mkdtempSync(join(tmpdir(), 'qa-ws-b-'));
  writeFileSync(join(dirA, 'only-in-a.md'), '# A\n');
  writeFileSync(join(dirB, 'only-in-b.md'), '# B\n');
  const r = await request.post('/api/workspaces', { form: { path: dirA, name: 'qa-move', mode: 'ask' } });
  const id: number = (await r.json()).id;
  try {
    await page.setViewportSize({ width: 1600, height: 900 });
    const ui = await openScreen(page, `/workspace#w=${id}`);
    const root = ui.locator('.scr-workspace');
    await expect(root.locator('.whead .wname')).toHaveText('qa-move');
    const tree = root.locator('.ftree');
    await tree.locator('[data-file="only-in-a.md"]').click();
    await expect(root.locator('.fbar .fp')).toHaveText('only-in-a.md');
    // Change the folder in the settings dialog
    await root.locator('.wsp.sel .wgear').click();
    await root.locator('#wsDlgPath').fill(dirB);
    await root.locator('#wsDlg .btn.primary', { hasText: '저장' }).click();
    await expect(root.locator('#wsDlg')).not.toBeVisible();
    // The panel starts over in the new folder: the old file is closed, the tree lists the new folder
    await expect(tree.locator('[data-file="only-in-b.md"]')).toBeVisible();
    await expect(tree.locator('[data-file="only-in-a.md"]')).toHaveCount(0);
    await expect(root.locator('.fbar .fp')).not.toHaveText('only-in-a.md');
    expect(await page.evaluate((k) => localStorage.getItem(k), `ws.file.${id}`)).toBeNull();
    expect(errors).toEqual([]);
  } finally {
    await request.post(`/api/workspaces/${id}/delete`);
    rmSync(dirA, { recursive: true, force: true });
    rmSync(dirB, { recursive: true, force: true });
  }
});

test('TC-044 작업 공간: 별도 파일 창이 작업 중인 대화를 따라간다(바뀐 파일 표시·끝나면 새로 읽기)', { tag: ['@core'] }, async ({ page }) => {
  // The pop-out polls by itself (no chat window here): the overview says conversation 9001 is running,
  // its turns carry the changed files. Routes are set on the context so the pop-out page gets them too.
  let live = true;
  const ctx = page.context();
  await ctx.route(/\/api\/workspaces$/, async (route) => {
    const res = await route.fetch();
    const d = await res.json();
    for (const w of d.workspaces ?? []) if (w.id === wsId) w.runningThread = live ? 9001 : null;
    await route.fulfill({ response: res, json: d });
  });
  await ctx.route('**/api/workspaces/threads/9001**', (route) => route.fulfill({ json: { ...conversation(live), pending: [] } }));
  const made = join(dir, 'made-by-turn.md');
  try {
    const pop = await ctx.newPage();
    const popErrors = collectErrors(pop);
    await pop.goto(`/workspace#w=${wsId}&pop=1`);
    // the chat window would have remembered the conversation it ran (ws.thread.<id>) — after the turn the pop-out keeps it
    await pop.evaluate((id) => localStorage.setItem(`ws.thread.${id}`, '9001'), wsId);
    const tree = pop.locator('.scr-workspace.pop .ftree');
    await expect(tree.locator('[data-file="README.md"] .chd.M')).toBeVisible();
    // A file the turn wrote shows up once the turn ends (the pop-out re-reads the tree), the change dots stay
    writeFileSync(made, '# made\n');
    live = false;
    await expect(tree.locator('[data-file="made-by-turn.md"]')).toBeVisible({ timeout: 8000 });
    await expect(tree.locator('[data-file="README.md"] .chd.M')).toBeVisible();
    await pop.close();
    expect(popErrors).toEqual([]);
  } finally {
    rmSync(made, { force: true });
    await ctx.unrouteAll({ behavior: 'ignoreErrors' });
  }
});
