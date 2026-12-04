import { test, expect, type Frame } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, REACT_SCREENS, screenFrame } from '../support/screen.ts';

// Tab -> a text that only that screen shows once it is loaded.
const TABS = [
  { name: '에이전트', path: '/agent', marker: '세션을 선택하세요' },
  { name: '리서치', path: '/research', marker: '아직 스레드가 없습니다' },
  { name: '작업 공간', path: '/workspace', marker: /폴더를 등록하면|작업 공간이 꺼져/ },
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

  // Back goes to the previous tab without reloading it (the platform frame is reused).
  await page.goBack();
  await expect(page).toHaveURL(/\/platform$/);
  ui = await screenFrame(page, '/platform');
  await expect(ui.getByText('스킬').first()).toBeVisible();
  expect(await page.locator('iframe.tabframe[title="/platform.html"]').count()).toBe(1);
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
  // A screen already moved to React: the server sends the old address to the new one.
  await page.goto('/messenger.html');
  await expect(page).toHaveURL(/\/messenger$/);
  await expect(page.getByText('메신저 알림').first()).toBeVisible();
  // The first screen.
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  expect(errors).toEqual([]);
});
