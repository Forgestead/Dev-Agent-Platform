import { test, expect, type BrowserContext, type Frame, type Locator, type Page, type Route } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';
import { shot } from '../support/shot.ts';
import { openScreen, screenFrame } from '../support/screen.ts';

// TC-032: tab return re-read of the target project list (06 section 3.7, T-034).
// The target list and the repo list are faked at the context level (a second page included). The real target list
// of the app is never changed.
const TAG = { tag: ['@task:T-034'] };
const REPO_ROOT = path.resolve(process.cwd(), '..');
const FIVE = ['demo-user/alpha', 'demo-user/bravo', 'demo-user/charlie', 'demo-user/delta', 'demo-user/echo'];
const EMPTY_TEXT = '대상 프로젝트가 없습니다';
// Every screen is drawn in the page itself (agent: .scr-agent, research: .scr-research). The page's address follows
// the shown tab, so requests are counted by API.
// The wait below gives a stray timer time to fire before the hidden-screen counts are taken.
const PAST_INITIAL_MS = 3300;

// hold: while set, a read answers with the targets as they were when it was sent, only once hold settles (a late response)
type Mock = { targets: string[]; failRead: boolean; hold: Promise<void> | null; sets: string[][]; log: { api: string }[] };
type Scope = Page | Frame | Locator;

async function maskSystemPaths(ctx: BrowserContext): Promise<void> {
  const variants = [REPO_ROOT, REPO_ROOT.replace(/\\/g, '\\\\'), REPO_ROOT.replace(/\\/g, '/')];
  const generic = /[A-Za-z]:(?:\\\\|\\|\/)+Users(?:\\\\|\\|\/)+[^\\/"\s]+/g;
  await ctx.route(/\/api\/(system\/|usage)/, async (route: Route) => {
    const res = await route.fetch();
    let text = await res.text();
    for (const v of variants) text = text.split(v).join('<repo>');
    text = text.replace(generic, '<repo>');
    await route.fulfill({ response: res, body: text });
  });
}

async function mockTargets(ctx: BrowserContext, initial: string[]): Promise<Mock> {
  const m: Mock = { targets: [...initial], failRead: false, hold: null, sets: [], log: [] };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await ctx.route(/\/api\/(issues-projects|issues-repos|research\/options|research\/branches)(\/set)?(\?|$)/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    m.log.push({ api: url.pathname });
    if (url.pathname === '/api/issues-projects/set') {
      const paths = new URLSearchParams(req.postData() ?? '').getAll('path');
      m.sets.push(paths); m.targets = paths;
      return json(route, { ok: true, result: `${paths.length}개 저장했습니다.`, rejected: [] });
    }
    if (url.pathname === '/api/issues-repos') {
      return json(route, { ok: true, max: 50, truncated: false, repos: FIVE.map((p) => ({ path: p, defaultBranch: 'main', private: false, archived: false, fork: false, updatedAt: null, webUrl: '' })) });
    }
    if (url.pathname === '/api/research/branches') return json(route, { defaultBranch: 'main', branches: ['main'] });
    if (m.failRead) return json(route, { error: 'forced' }, 500);
    const targets = [...m.targets];
    if (m.hold !== null) await m.hold;
    if (url.pathname === '/api/issues-projects') return json(route, { enabled: true, projects: targets.map((p) => ({ path: p })) });
    const res = await route.fetch();
    const real = await res.json();
    return json(route, { ...real, projects: targets, enabled: true });
  });
  return m;
}

// Page errors and console errors except the browser's own "Failed to load resource" line,
// which Chromium logs for every forced 500 response.
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error' || /Failed to load resource/.test(msg.text())) return;
    errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

async function goTab(scope: Scope, name: string): Promise<void> {
  await scope.locator('nav.nav a', { hasText: name }).click();
}
async function pastInitial(page: Page): Promise<void> {
  const start = Date.now();
  await expect.poll(() => Date.now() - start, { timeout: 10_000, intervals: [200] }).toBeGreaterThan(PAST_INITIAL_MS);
  void page;
}
const addOptions = (scope: Scope) => scope.locator('#projChips select[aria-label="프로젝트 추가"] option:not([hidden])');
// Only the research screen reads its options; screens share the page, whose address follows the shown tab, so count by API.
const LIST_READS = ['/api/issues-projects', '/api/research/options'];
const optionsReads = (m: Mock) => m.log.filter((l) => l.api === '/api/research/options').length;
// The agent screen reads the target list (the settings screen's projects section too, but it stays hidden or idle while these are counted).
const targetReads = (m: Mock) => m.log.filter((l) => l.api === '/api/issues-projects').length;
// A screen's content (React screens share the page — scope text lookups to it). Toasts sit outside the screens.
const researchOf = (page: Page): Locator => page.locator('.scr-research');
const agentOf = (page: Page): Locator => page.locator('.scr-agent');
const toastOf = (page: Page, text: string): Locator => page.locator('#toasts .toast', { hasText: text });

// Opens home -> agent -> research (all drawn in the page) and returns both scopes.
async function warmAgentAndResearch(page: Page): Promise<{ agent: Locator; research: Locator }> {
  await goTab(await openScreen(page, '/home'), '에이전트');
  const agent = agentOf(page);
  await expect(agent.getByText('세션을 선택하세요').first()).toBeVisible();
  await goTab(page, '리서치');
  const research = researchOf(page);
  await expect(research.locator('#projChips')).toBeVisible();
  return { agent, research };
}

async function saveFromSettings(scope: Scope, page: Page, selected: string[]): Promise<void> {
  await goTab(scope, '설정');
  const settings = page;
  await settings.locator('.snav a[data-sec="projects"]').click();
  await settings.locator('#repoOpenBtn').click();
  await expect(settings.locator('#rpList input[data-p]')).toHaveCount(FIVE.length);
  const boxes = settings.locator('#rpList input[data-p]');
  for (let i = 0; i < FIVE.length; i++) {
    const box = boxes.nth(i);
    const want = selected.includes(FIVE[i]);
    if ((await box.isChecked()) !== want) await box.setChecked(want);
  }
  await settings.locator('#rpSave').click();
  await expect(settings.locator('#repoDlg')).toBeHidden();
}

async function expectNoAccountName(page: Page): Promise<void> {
  const account = os.userInfo().username.toLowerCase();
  // The name leaks through paths (/Users/<name>/…, /home/<name>/…, C:\\Users\\<name>\\…). Matching the bare word would
  // collide with page vocabulary when the account has a common name (CI's account is "runner" — the screens have a .runner class).
  const escaped = account.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inPath = new RegExp(`[\\\\/]${escaped}(?:[\\\\/"'<\\s]|$)`);
  for (const frame of page.frames()) {
    const text = await frame.evaluate(() => document.documentElement.innerHTML);
    expect(text.toLowerCase()).not.toMatch(inPath);
  }
}

// A route callback still waiting on the server when the test ends would fail the test with "Test ended".
test.afterEach(async ({ context }) => {
  await context.unrouteAll({ behavior: 'ignoreErrors' });
});

test('TC-032 ① 대상 0개로 에이전트·리서치를 띄운 뒤 설정에서 5개 저장 → 탭 이동만으로 반영', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  const m = await mockTargets(context, []);
  const { agent, research } = await warmAgentAndResearch(page);
  await expect(research.getByText(EMPTY_TEXT)).toBeVisible();
  await shot(page, testInfo, 'research-empty-before');
  await pastInitial(page);

  await saveFromSettings(page, page, FIVE);
  expect(m.sets).toEqual([FIVE]);
  await shot(page, testInfo, 'settings-saved');

  const settings = page;
  await goTab(settings, '에이전트');
  await expect(agent.locator('#pfilter')).toBeVisible();
  await expect(agent.locator('#pfilter option')).toHaveCount(FIVE.length + 1);
  await agent.locator('#btnNew').click();
  await expect(agent.locator('#niDlg')).toBeVisible();
  await expect(agent.locator('#niProj option')).toHaveCount(FIVE.length);
  await expect(toastOf(page, EMPTY_TEXT)).toHaveCount(0);
  await shot(page, testInfo, 'agent-new-issue-5');
  await agent.locator('#niDlg button', { hasText: '취소' }).click();

  await goTab(page, '리서치');
  await expect(research.getByText(EMPTY_TEXT)).toHaveCount(0);
  await expect(addOptions(research)).toHaveCount(FIVE.length);
  await shot(page, testInfo, 'research-five');
  await expectNoAccountName(page);
  expect(errors).toEqual([]);
});

test('TC-032 ② 모델·effort·질문·고른 칩은 유지하고 빠진 프로젝트의 칩만 뺀다', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  await mockTargets(context, FIVE.slice(0, 3));
  const ui = await openScreen(page, '/research');
  const addSel = ui.locator('#projChips select[aria-label="프로젝트 추가"]');
  await expect(addOptions(ui)).toHaveCount(3);
  await addSel.selectOption(FIVE[0]);
  await ui.locator('#projChips select[aria-label="프로젝트 추가"]').selectOption(FIVE[1]);
  await expect(ui.locator('#projChips .pc.sel')).toHaveCount(2);

  const modelValues = await ui.locator('#mdl option').evaluateAll((os) => (os as HTMLOptionElement[]).map((o) => o.value));
  const effortValues = await ui.locator('#eff option').evaluateAll((os) => (os as HTMLOptionElement[]).map((o) => o.value));
  const model = modelValues[modelValues.length - 1];
  const effort = effortValues[effortValues.length - 1];
  await ui.locator('#mdl').selectOption(model);
  await ui.locator('#eff').selectOption(effort);
  await ui.locator('#qIn').fill('탭 복귀 확인용 질문');
  await shot(page, testInfo, 'before-save-two-chips');
  await pastInitial(page);

  // From the research page (the first screen opened) go to settings and save without the first project.
  await saveFromSettings(ui, page, FIVE.slice(1, 3));
  await goTab(page, '리서치');

  await expect(ui.locator('#projChips .pc.sel')).toHaveCount(1);
  await expect(ui.locator('#projChips .pc.sel')).toHaveAttribute('title', FIVE[1]);
  await expect(ui.locator('#mdl')).toHaveValue(model);
  await expect(ui.locator('#eff')).toHaveValue(effort);
  await expect(ui.locator('#qIn')).toHaveValue('탭 복귀 확인용 질문');
  const stored = await page.evaluate(() => localStorage.getItem('research.entries') ?? '');
  expect(stored).toContain(FIVE[1]);
  expect(stored).not.toContain(FIVE[0]);
  await shot(page, testInfo, 'after-save-one-chip');
  expect(errors).toEqual([]);
});

test('TC-032 ③ 같은 컨텍스트의 두 번째 페이지가 신호로 반영', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  await mockTargets(context, FIVE.slice(0, 2));
  const ui = await openScreen(page, '/research');
  await expect(addOptions(ui)).toHaveCount(2);

  const second = await context.newPage();
  const plat = await openScreen(second, '/settings#s=projects');
  await plat.locator('#repoOpenBtn').click();
  await expect(plat.locator('#rpList input[data-p]')).toHaveCount(FIVE.length);
  const boxes = plat.locator('#rpList input[data-p]');
  for (let i = 0; i < FIVE.length; i++) if (!(await boxes.nth(i).isChecked())) await boxes.nth(i).check();
  await plat.locator('#rpSave').click();
  await expect(plat.locator('#repoDlg')).toBeHidden();

  // No tab move and no reload on the first page.
  await expect(addOptions(ui)).toHaveCount(FIVE.length);
  await expect(ui.getByText(EMPTY_TEXT)).toHaveCount(0);
  await shot(page, testInfo, 'first-page-updated-by-signal');
  expect(errors).toEqual([]);
});

test('TC-032 ④ 다시 읽기 응답이 500이면 이전 목록 유지(빈 문구·오류 토스트 없음)', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  const m = await mockTargets(context, FIVE.slice(0, 2));
  const { agent, research } = await warmAgentAndResearch(page);
  await expect(addOptions(research)).toHaveCount(2);
  await goTab(page, '설정');
  const settings = page;
  await settings.locator('.snav a[data-sec="projects"]').click();
  await expect(settings.locator('#projList .chip')).toHaveCount(2);
  await pastInitial(page);

  m.failRead = true;
  await goTab(settings, '에이전트');
  await goTab(page, '리서치');
  // The settings tab remembers the chosen section (#s=projects): the tab move alone re-reads the list (and it fails).
  await goTab(page, '설정');
  await expect(page).toHaveURL(/\/settings#s=projects$/);
  await expect(settings.locator('#projList .chip')).toHaveCount(2);
  await goTab(settings, '에이전트');
  await expect(toastOf(page, EMPTY_TEXT)).toHaveCount(0);
  await agent.locator('#btnNew').click();
  await expect(agent.locator('#niProj option')).toHaveCount(2);
  await expect(toastOf(page, EMPTY_TEXT)).toHaveCount(0);
  await agent.locator('#niDlg button', { hasText: '취소' }).click();
  await goTab(page, '리서치');
  await expect(research.getByText(EMPTY_TEXT)).toHaveCount(0);
  await expect(addOptions(research)).toHaveCount(2);
  await expect(page.locator('#toasts .toast.err')).toHaveCount(0);
  await shot(page, testInfo, 'research-list-kept-after-500');
  expect(errors).toEqual([]);
});

test('TC-032 ⑧ 늦게 온 옛 목록 응답은 버린다(나중에 보낸 다시 읽기가 이긴다)', TAG, async ({ page, context }) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  const m = await mockTargets(context, FIVE.slice(0, 2));
  const { agent, research } = await warmAgentAndResearch(page);
  await expect(addOptions(research)).toHaveCount(2);
  await pastInitial(page);
  // Another same-origin page sends the change signal (a storage event reaches this page). A plain JSON document — no screens
  // of its own reading the lists.
  const other = await context.newPage();
  await other.goto('/api/system/status');
  const signal = () => other.evaluate(() => localStorage.setItem('da-changed', `projects:${Date.now()}:${Math.random()}`));
  for (const [name, count] of [
    ['리서치', () => addOptions(research)],
    ['에이전트', () => agent.locator('#pfilter option')],
  ] as const) {
    if (name === '에이전트') {
      m.targets = FIVE.slice(0, 2);
      await goTab(page, name);
      await expect(count()).toHaveCount(2 + 1);
      await pastInitial(page);
    }
    // 1st re-read is held and will answer with the 2 targets of its time; the 2nd answers 5 at once
    let release = () => {};
    m.hold = new Promise<void>((res) => (release = res));
    const before = targetReads(m) + optionsReads(m);
    await signal();
    await expect.poll(() => targetReads(m) + optionsReads(m)).toBeGreaterThan(before);
    m.hold = null;
    m.targets = [...FIVE];
    await signal();
    const extra = name === '에이전트' ? 1 : 0; // the agent's filter has an "all" option
    await expect(count()).toHaveCount(FIVE.length + extra);
    // The late old answer: wait until the page has it, give React two frames to apply it, then look once (a fixed wait
    // could look before it arrived and pass with the order check gone)
    const late = page.waitForResponse((r) => LIST_READS.includes(new URL(r.url()).pathname));
    release();
    await late;
    await page.evaluate(() => new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res()))));
    expect(await count().count()).toBe(FIVE.length + extra);
  }
  await other.close();
  expect(errors).toEqual([]);
});

test('TC-032 ⑤⑥ 가려진 동안 요청 0, 보일 때 1회 · 홈 오가기에 오류 문구 없음', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  const m = await mockTargets(context, FIVE.slice(0, 2));
  const { agent, research } = await warmAgentAndResearch(page);
  await expect(addOptions(research)).toHaveCount(2);
  await pastInitial(page);

  // Hidden: agent and research. The change is made on the settings tab (projects section).
  await saveFromSettings(page, page, FIVE);
  const settings = page;
  await expect(settings.locator('#projList .chip')).toHaveCount(FIVE.length);
  m.log.length = 0;
  // Let a signal and any stray timer fire while both screens are hidden.
  await expect.poll(() => targetReads(m) + optionsReads(m), { timeout: 4_000, intervals: [500] }).toBe(0);
  expect(targetReads(m)).toBe(0);
  expect(optionsReads(m)).toBe(0);

  await goTab(settings, '에이전트');
  await expect(agent.locator('#pfilter option')).toHaveCount(FIVE.length + 1);
  await goTab(page, '리서치');
  await expect(addOptions(research)).toHaveCount(FIVE.length);
  await shot(page, testInfo, 'research-after-visible');
  expect(targetReads(m)).toBe(1);
  expect(optionsReads(m)).toBe(1);

  // Home round trip: no symptom text, no extra target reads from the hidden screens.
  const home = page;
  await goTab(page, '홈');
  await expect(home.getByRole('heading', { name: /이슈 에이전트/ })).toBeVisible();
  await expect(home.getByText(EMPTY_TEXT)).toHaveCount(0);
  await goTab(home, '에이전트');
  await expect(agent.locator('#pfilter')).toBeVisible();
  await goTab(page, '홈');
  await expect(home.getByText(EMPTY_TEXT)).toHaveCount(0);
  await shot(page, testInfo, 'home-again');
  expect(errors).toEqual([]);
});

test('TC-032 ⑦ 일반 새로고침(F5)에 서버 응답이 반영된다 · 390/768/1440 가로 넘침', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  await mockTargets(context, FIVE);
  let ui = await openScreen(page, '/research');
  await expect(addOptions(ui)).toHaveCount(FIVE.length);
  await page.reload();
  ui = await screenFrame(page);
  await expect(addOptions(ui)).toHaveCount(FIVE.length);
  await expect(ui.getByText(EMPTY_TEXT)).toHaveCount(0);

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(ui.locator('#projChips')).toBeVisible();
    const overflow = await ui.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    testInfo.annotations.push({ type: `overflow-${width}`, description: String(overflow) });
    if (width !== 768) expect(overflow, `page overflow at ${width}px`).toBeLessThanOrEqual(0);
    await shot(page, testInfo, `research-chips-${width}`);
  }
  expect(errors).toEqual([]);
});
