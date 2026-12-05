import { test, expect, type Frame } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, REACT_SCREENS, screenFrame } from '../support/screen.ts';

// The one screen still drawn by an old document (a frame of the web app).
const WORKSPACE_MARKER = /폴더를 등록하면|작업 공간이 꺼져/;
// Tab -> a text that only that screen shows once it is loaded.
const TABS = [
  { name: '에이전트', path: '/agent', marker: '세션을 선택하세요' },
  { name: '리서치', path: '/research', marker: '아직 스레드가 없습니다' },
  { name: '작업 공간', path: '/workspace', marker: WORKSPACE_MARKER },
  { name: '메신저', path: '/messenger', marker: '메신저 알림' },
  { name: '플랫폼', path: '/platform', marker: '스킬' },
] as const;

// The web app is the window's document; each screen draws its own top bar, so the next tab link is
// clicked inside the screen that is currently shown (its frame, or the main document for React screens).
test('TC-006 홈에서 여섯 탭을 차례로 이동한다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  let ui: Frame = await openScreen(page, '/home');
  await expect(ui.locator('#verTag')).toHaveText(/^v\d+\.\d+\.\d+/);
  await expect(ui.getByRole('heading', { name: /이슈 에이전트/ })).toBeVisible();
  await expect(page).toHaveURL(/\/home$/);
  await shot(page, testInfo, 'home');

  for (const tab of TABS) {
    await ui.locator('nav.nav a', { hasText: tab.name }).click();
    ui = await screenFrame(page, tab.path);
    await expect(ui.getByText(tab.marker).first()).toBeVisible();
    // The address follows the shown tab; the tab is marked in its own top bar.
    await expect(page).toHaveURL(new RegExp(`${tab.path}(#.*)?$`));
    await expect(ui.locator('nav.nav a.on')).toHaveText(new RegExp(tab.name));
    // Only the shown frame is visible; a React screen uncovers the main document.
    const on = await page.locator('iframe.tabframe[data-on="1"]').count();
    expect(on, tab.path).toBe(REACT_SCREENS.has(tab.path) ? 0 : 1);
    await shot(page, testInfo, `tab-${tab.path.replace(/\W/g, '')}`);
  }

  await ui.locator('nav.nav a', { hasText: '홈' }).click();
  ui = await screenFrame(page, '/home');
  await expect(ui.getByRole('heading', { name: /이슈 에이전트/ })).toBeVisible();
  await expect(ui.locator('#verTag')).toHaveText(/^v\d+\.\d+\.\d+/);
  await shot(page, testInfo, 'home-again');

  // Back goes to the previous tab without reloading it (an old screen's frame is reused, a React screen stays drawn).
  await page.goBack();
  await expect(page).toHaveURL(/\/platform$/);
  ui = await screenFrame(page, '/platform');
  await expect(ui.getByText('스킬').first()).toBeVisible();
  expect(await page.locator('iframe.tabframe[title="/platform.html"]').count()).toBe(REACT_SCREENS.has('/platform') ? 0 : 1);
  await page.goBack();
  await expect(page).toHaveURL(/\/messenger$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/workspace$/);
  expect(await page.locator('iframe.tabframe[title="/workspace.html"]').count()).toBe(1);
  expect(errors).toEqual([]);
});

test('TC-006 옛 화면 주소는 화면 앱의 같은 화면으로 열린다(# 유지)', { tag: ['@core'] }, async ({ page }) => {
  const errors = collectConsoleErrors(page);
  // Old documents opened outside the app (bookmarks, notification links) move into the app.
  await page.goto('/research.html#r=1');
  await expect(page).toHaveURL(/\/research#r=1$/);
  const ui = await screenFrame(page, '/research');
  await expect(ui.getByText('아직 스레드가 없습니다').first()).toBeVisible();
  expect(new URL(ui.url()).hash).toBe('#r=1');
  // A screen already moved to React: the server sends the old address to the new one (notification links: /agent.html#ref=…).
  await page.goto('/agent.html#ref=qa-group%2Fqa-sample%231');
  await expect(page).toHaveURL(/\/agent(#.*)?$/);
  await expect(page.getByText('세션을 선택하세요').first()).toBeVisible();
  expect(await page.locator('iframe.tabframe').count()).toBe(0);
  await page.goto('/messenger.html');
  await expect(page).toHaveURL(/\/messenger$/);
  await expect(page.getByText('메신저 알림').first()).toBeVisible();
  // The first screen.
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  expect(errors).toEqual([]);
});

test('TC-006 옛 화면에서 단축키로 React 화면에 오면 단축키가 그 화면의 상단바로 간다', { tag: ['@core'] }, async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const ws = await openScreen(page, '/workspace');
  await expect(ws.getByText(WORKSPACE_MARKER).first()).toBeVisible();
  // Focus sits inside the workspace frame; Alt+5 is handled by the old document and moves the app to the messenger tab.
  await ws.locator('body').click({ position: { x: 5, y: 200 } });
  await page.keyboard.press('Alt+5');
  await expect(page).toHaveURL(/\/messenger$/);
  await expect(page.getByText('메신저 알림').first()).toBeVisible();
  // The next shortcut reaches the app's top bar, not the hidden workspace document.
  await page.keyboard.press('Alt+N');
  await expect(page.locator('#noticePanel')).toBeVisible();
  await expect(ws.locator('#noticePanel')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#noticePanel')).toBeHidden();
  expect(errors).toEqual([]);
});

test('TC-006 옛 화면의 틀이 화면 앱 주소로 이동해도 셸이 겹치지 않고 그 탭이 살아 있다', { tag: ['@core'] }, async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const ws = await openScreen(page, '/workspace');
  await expect(ws.getByText(WORKSPACE_MARKER).first()).toBeVisible();
  // A link inside an old document to a new-style address: the app opens that tab, the frame goes back to its own document.
  await ws.evaluate(() => {
    const a = document.createElement('a');
    a.href = '/research#r=1';
    a.textContent = 'go';
    document.body.appendChild(a);
    a.click();
  });
  await expect(page).toHaveURL(/\/research#r=1$/);
  const research = await screenFrame(page, '/research');
  await expect(research.getByText('아직 스레드가 없습니다').first()).toBeVisible();
  // Direct navigation of an old screen's frame (not a caught link) to an app address: no shell inside the shell —
  // the app opens that tab and the frame goes back to its own document (the workspace frame is hidden behind research now).
  await ws.evaluate(() => location.assign('/agent'));
  await expect(page).toHaveURL(/\/agent$/);
  const agent = await screenFrame(page, '/agent');
  await expect(agent.getByText('세션을 선택하세요').first()).toBeVisible();
  const framePaths = () => page.locator('iframe.tabframe').evaluateAll((fs) => fs.map((f) => new URL((f as HTMLIFrameElement).contentWindow!.location.href).pathname));
  await expect.poll(framePaths).toContain('/workspace.html');
  expect(await framePaths()).not.toContain('/agent');
  expect(errors).toEqual([]);
});
