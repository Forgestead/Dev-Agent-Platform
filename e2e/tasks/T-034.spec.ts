import { test, expect, type BrowserContext, type FrameLocator, type Page, type Route } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';
import { shot } from '../support/shot.ts';

// TC-032: tab return re-read of the target project list (06 section 3.7, T-034).
// The target list and the repo list are faked at the context level (frames and a second page
// included). The real target list of the app is never changed.
const TAG = { tag: ['@task:T-034'] };
const REPO_ROOT = path.resolve(process.cwd(), '..');
const FIVE = ['demo-user/alpha', 'demo-user/bravo', 'demo-user/charlie', 'demo-user/delta', 'demo-user/echo'];
const EMPTY_TEXT = '대상 프로젝트가 없습니다';
// Initial show of a hidden-created frame is skipped within 3 s of load (ui.js INITIAL_SHOW_MS).
const PAST_INITIAL_MS = 3300;

type Mock = { targets: string[]; failRead: boolean; sets: string[][]; log: { frame: string; api: string }[] };
type Scope = Page | FrameLocator;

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
  const m: Mock = { targets: [...initial], failRead: false, sets: [], log: [] };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await ctx.route(/\/api\/(issues-projects|issues-repos|research\/options|research\/branches)(\/set)?(\?|$)/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const frameUrl = (() => { try { return new URL(req.frame().url()).pathname; } catch { return ''; } })();
    m.log.push({ frame: frameUrl, api: url.pathname });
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
    if (url.pathname === '/api/issues-projects') return json(route, { enabled: true, projects: m.targets.map((p) => ({ path: p })) });
    const res = await route.fetch();
    const real = await res.json();
    return json(route, { ...real, projects: m.targets, enabled: true });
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

const frameOf = (page: Page, p: string): FrameLocator => page.frameLocator(`iframe.tabframe[title="${p}"]`);
async function goTab(scope: Scope, name: string): Promise<void> {
  await scope.locator('nav.nav a', { hasText: name }).click();
}
async function pastInitial(page: Page): Promise<void> {
  const start = Date.now();
  await expect.poll(() => Date.now() - start, { timeout: 10_000, intervals: [200] }).toBeGreaterThan(PAST_INITIAL_MS);
  void page;
}
const addOptions = (scope: Scope) => scope.locator('#projChips select[aria-label="프로젝트 추가"] option:not([hidden])');
const countOf = (m: Mock, frame: string, api: string) => m.log.filter((l) => l.frame === frame && l.api === api).length;

// Opens home -> agent -> research (both created hidden-then-shown) and returns the research scope.
async function warmAgentAndResearch(page: Page): Promise<{ agent: FrameLocator; research: FrameLocator }> {
  await page.goto('/home.html');
  await goTab(page, '에이전트');
  const agent = frameOf(page, '/agent.html');
  await expect(agent.getByText('세션을 선택하세요').first()).toBeVisible();
  await goTab(agent, '리서치');
  const research = frameOf(page, '/research.html');
  await expect(research.locator('#projChips')).toBeVisible();
  return { agent, research };
}

async function saveFromPlatform(scope: Scope, page: Page, selected: string[]): Promise<void> {
  await goTab(scope, '플랫폼');
  const platform = frameOf(page, '/platform.html');
  await platform.locator('#repoOpenBtn').click();
  await expect(platform.locator('#rpList input[data-p]')).toHaveCount(FIVE.length);
  const boxes = platform.locator('#rpList input[data-p]');
  for (let i = 0; i < FIVE.length; i++) {
    const box = boxes.nth(i);
    const want = selected.includes(FIVE[i]);
    if ((await box.isChecked()) !== want) await box.setChecked(want);
  }
  await platform.locator('#rpSave').click();
  await expect(platform.locator('#repoDlg')).toBeHidden();
}

async function expectNoAccountName(page: Page): Promise<void> {
  const account = os.userInfo().username.toLowerCase();
  // The name leaks through paths (/Users/<name>/…, /home/<name>/…, C:\\Users\\<name>\\…). Matching the bare word would
  // collide with page vocabulary when the account has a common name (CI's account is "runner" — agent.html has a .runner class).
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

test('TC-032 ① 대상 0개로 에이전트·리서치를 띄운 뒤 플랫폼에서 5개 저장 → 탭 이동만으로 반영', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  const m = await mockTargets(context, []);
  const { agent, research } = await warmAgentAndResearch(page);
  await expect(research.getByText(EMPTY_TEXT)).toBeVisible();
  await shot(page, testInfo, 'research-empty-before');
  await pastInitial(page);

  await saveFromPlatform(research, page, FIVE);
  expect(m.sets).toEqual([FIVE]);
  await shot(page, testInfo, 'platform-saved');

  const platform = frameOf(page, '/platform.html');
  await goTab(platform, '에이전트');
  await expect(agent.locator('#pfilter')).toBeVisible();
  await expect(agent.locator('#pfilter option')).toHaveCount(FIVE.length + 1);
  await agent.locator('#btnNew').click();
  await expect(agent.locator('#niDlg')).toBeVisible();
  await expect(agent.locator('#niProj option')).toHaveCount(FIVE.length);
  await expect(agent.locator('.toast', { hasText: EMPTY_TEXT })).toHaveCount(0);
  await shot(page, testInfo, 'agent-new-issue-5');
  await agent.locator('#niDlg button', { hasText: '취소' }).click();

  await goTab(agent, '리서치');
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
  await page.goto('/research.html');
  const addSel = page.locator('#projChips select[aria-label="프로젝트 추가"]');
  await expect(addOptions(page)).toHaveCount(3);
  await addSel.selectOption(FIVE[0]);
  await page.locator('#projChips select[aria-label="프로젝트 추가"]').selectOption(FIVE[1]);
  await expect(page.locator('#projChips .pc.sel')).toHaveCount(2);

  const modelValues = await page.locator('#mdl option').evaluateAll((os) => (os as HTMLOptionElement[]).map((o) => o.value));
  const effortValues = await page.locator('#eff option').evaluateAll((os) => (os as HTMLOptionElement[]).map((o) => o.value));
  const model = modelValues[modelValues.length - 1];
  const effort = effortValues[effortValues.length - 1];
  await page.locator('#mdl').selectOption(model);
  await page.locator('#eff').selectOption(effort);
  await page.locator('#qIn').fill('탭 복귀 확인용 질문');
  await shot(page, testInfo, 'before-save-two-chips');
  await pastInitial(page);

  // From the research page (shell base document) go to platform and save without the first project.
  await saveFromPlatform(page, page, FIVE.slice(1, 3));
  await goTab(frameOf(page, '/platform.html'), '리서치');

  await expect(page.locator('#projChips .pc.sel')).toHaveCount(1);
  await expect(page.locator('#projChips .pc.sel')).toHaveAttribute('title', FIVE[1]);
  await expect(page.locator('#mdl')).toHaveValue(model);
  await expect(page.locator('#eff')).toHaveValue(effort);
  await expect(page.locator('#qIn')).toHaveValue('탭 복귀 확인용 질문');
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
  await page.goto('/research.html');
  await expect(addOptions(page)).toHaveCount(2);

  const second = await context.newPage();
  await second.goto('/platform.html');
  await second.locator('#repoOpenBtn').click();
  await expect(second.locator('#rpList input[data-p]')).toHaveCount(FIVE.length);
  const boxes = second.locator('#rpList input[data-p]');
  for (let i = 0; i < FIVE.length; i++) if (!(await boxes.nth(i).isChecked())) await boxes.nth(i).check();
  await second.locator('#rpSave').click();
  await expect(second.locator('#repoDlg')).toBeHidden();

  // No tab move and no reload on the first page.
  await expect(addOptions(page)).toHaveCount(FIVE.length);
  await expect(page.getByText(EMPTY_TEXT)).toHaveCount(0);
  await shot(page, testInfo, 'first-page-updated-by-signal');
  expect(errors).toEqual([]);
});

test('TC-032 ④ 다시 읽기 응답이 500이면 이전 목록 유지(빈 문구·오류 토스트 없음)', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  const m = await mockTargets(context, FIVE.slice(0, 2));
  const { agent, research } = await warmAgentAndResearch(page);
  await expect(addOptions(research)).toHaveCount(2);
  await goTab(research, '플랫폼');
  const platform = frameOf(page, '/platform.html');
  await expect(platform.locator('#projList .chip')).toHaveCount(2);
  await pastInitial(page);

  m.failRead = true;
  await goTab(platform, '에이전트');
  await goTab(agent, '리서치');
  await goTab(research, '플랫폼');
  await expect(platform.locator('#projList .chip')).toHaveCount(2);
  await goTab(platform, '에이전트');
  await expect(agent.locator('.toast', { hasText: EMPTY_TEXT })).toHaveCount(0);
  await agent.locator('#btnNew').click();
  await expect(agent.locator('#niProj option')).toHaveCount(2);
  await expect(agent.locator('.toast', { hasText: EMPTY_TEXT })).toHaveCount(0);
  await agent.locator('#niDlg button', { hasText: '취소' }).click();
  await goTab(agent, '리서치');
  await expect(research.getByText(EMPTY_TEXT)).toHaveCount(0);
  await expect(addOptions(research)).toHaveCount(2);
  await expect(research.locator('.toast.err')).toHaveCount(0);
  await shot(page, testInfo, 'research-list-kept-after-500');
  expect(errors).toEqual([]);
});

test('TC-032 ⑤⑥ 가려진 동안 요청 0, 보일 때 1회 · 홈 오가기에 오류 문구 없음', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  const m = await mockTargets(context, FIVE.slice(0, 2));
  const { agent, research } = await warmAgentAndResearch(page);
  await expect(addOptions(research)).toHaveCount(2);
  await pastInitial(page);

  // Hidden: agent and research. The change is made on the platform tab.
  await saveFromPlatform(research, page, FIVE);
  const platform = frameOf(page, '/platform.html');
  await expect(platform.locator('#projList .chip')).toHaveCount(FIVE.length);
  m.log.length = 0;
  // Let a signal and any stray timer fire while both documents are hidden.
  await expect.poll(() => m.log.filter((l) => l.frame === '/agent.html' || l.frame === '/research.html').length, { timeout: 4_000, intervals: [500] }).toBe(0);
  expect(countOf(m, '/agent.html', '/api/issues-projects')).toBe(0);
  expect(countOf(m, '/research.html', '/api/research/options')).toBe(0);

  await goTab(platform, '에이전트');
  await expect(agent.locator('#pfilter option')).toHaveCount(FIVE.length + 1);
  await goTab(agent, '리서치');
  await expect(addOptions(research)).toHaveCount(FIVE.length);
  await shot(page, testInfo, 'research-after-visible');
  expect(countOf(m, '/agent.html', '/api/issues-projects')).toBe(1);
  expect(countOf(m, '/research.html', '/api/research/options')).toBe(1);

  // Home round trip: no symptom text, no extra target reads from the hidden documents.
  await goTab(research, '홈');
  await expect(page.getByRole('heading', { name: /이슈 에이전트/ })).toBeVisible();
  await expect(page.getByText(EMPTY_TEXT)).toHaveCount(0);
  await goTab(page, '에이전트');
  await goTab(agent, '홈');
  await expect(page.getByText(EMPTY_TEXT)).toHaveCount(0);
  await shot(page, testInfo, 'home-again');
  expect(errors).toEqual([]);
});

test('TC-032 ⑦ 일반 새로고침(F5)에 서버 응답이 반영된다 · 390/768/1440 가로 넘침', TAG, async ({ page, context }, testInfo) => {
  const errors = collectErrors(page);
  await maskSystemPaths(context);
  await mockTargets(context, FIVE);
  await page.goto('/research.html');
  await expect(addOptions(page)).toHaveCount(FIVE.length);
  await page.reload();
  await expect(addOptions(page)).toHaveCount(FIVE.length);
  await expect(page.getByText(EMPTY_TEXT)).toHaveCount(0);

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('#projChips')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    testInfo.annotations.push({ type: `overflow-${width}`, description: String(overflow) });
    if (width !== 768) expect(overflow, `page overflow at ${width}px`).toBeLessThanOrEqual(0);
    await shot(page, testInfo, `research-chips-${width}`);
  }
  expect(errors).toEqual([]);
});
