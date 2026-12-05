import { test, expect, type Page } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, screenFrame } from '../support/screen.ts';

// TC-024: narrow-width (390px) top bar. Screens and a text only that screen shows once loaded (looked up among visible
// elements — React screens share one document, a hidden screen may hold the same word).
const SCREENS = [
  { name: '홈', path: '/home', marker: /이슈 에이전트/ },
  { name: '에이전트', path: '/agent', marker: '세션을 선택하세요' },
  { name: '리서치', path: '/research', marker: '아직 스레드가 없습니다' },
  { name: '작업 공간', path: '/workspace', marker: /폴더를 등록하면|작업 공간이 꺼져/ },
  { name: '메신저', path: '/messenger', marker: '메신저 알림' },
  { name: '설정', path: '/settings', marker: '설치 점검' },
] as const;
const MIN_TOUCH = 44;
const NARROW = 390;

// Width of the window's document (every screen is drawn in it).
async function scrollWidth(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth);
}

test('TC-024 390px: 여섯 화면 가로 넘침 없음, 탭 아이콘 이동, 종 버튼 알림함', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await page.setViewportSize({ width: NARROW, height: 844 });

  // Each screen opened directly: no horizontal overflow, 6 tabs + bell + theme visible and >= 44px.
  for (const s of SCREENS) {
    const ui = await openScreen(page, s.path);
    const marker = ui.getByText(s.marker).filter({ visible: true }).first();
    await expect(marker).toBeVisible();
    expect(await scrollWidth(page), `${s.path} scrollWidth`).toBeLessThanOrEqual(NARROW);
    const tabs = ui.locator('nav.nav a');
    await expect(tabs).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      const tab = tabs.nth(i);
      await expect(tab).toBeVisible();
      await expect(tab).toHaveAttribute('aria-label', /.+/);
      await expect(tab.locator('.nl')).toBeHidden();
      const box = await tab.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(MIN_TOUCH);
      expect(box!.width).toBeGreaterThanOrEqual(MIN_TOUCH);
      expect(box!.x + box!.width).toBeLessThanOrEqual(NARROW + 1);
    }
    for (const id of ['#noticeBtn', '#themeBtn']) {
      const btn = ui.locator(id);
      await expect(btn).toBeVisible();
      const box = await btn.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(MIN_TOUCH);
      expect(box!.height).toBeGreaterThanOrEqual(MIN_TOUCH);
      expect(box!.x + box!.width).toBeLessThanOrEqual(NARROW + 1);
    }
    await shot(page, testInfo, `direct-${s.path.replace(/\W/g, '')}`);
  }

  // Tab shell: move through the six screens with the icon tabs only.
  let scope = await openScreen(page, '/home');
  await expect(scope.getByRole('heading', { name: /이슈 에이전트/ })).toBeVisible();
  for (const s of SCREENS.slice(1)) {
    await scope.locator(`nav.nav a[aria-label="${s.name}"]`).click();
    scope = await screenFrame(page);
    await expect(scope.getByText(s.marker).filter({ visible: true }).first()).toBeVisible();
    expect(await scrollWidth(page), `shell after ${s.name}`).toBeLessThanOrEqual(NARROW);
    await shot(page, testInfo, `tab-${s.path.replace(/\W/g, '')}`);
  }

  // Bell opens the notice panel inside the viewport (on the last screen of the tour, and on a screen opened directly).
  for (const path of ['/settings', '/messenger']) {
    if (path !== '/settings') scope = await openScreen(page, path);
    await scope.locator('#noticeBtn').click();
    const panel = scope.locator('#noticePanel');
    await expect(panel).toBeVisible();
    await expect(panel.getByText('알림').filter({ visible: true }).first()).toBeVisible();
    const pbox = await panel.boundingBox();
    expect(pbox!.x, path).toBeGreaterThanOrEqual(0);
    expect(pbox!.x + pbox!.width, path).toBeLessThanOrEqual(NARROW + 1);
    expect(await scrollWidth(page), `${path} with notice panel`).toBeLessThanOrEqual(NARROW);
    await shot(page, testInfo, `notice-panel-open-${path.slice(1)}`);
  }
  expect(errors).toEqual([]);
});

// Settings sections (#s=…): one is shown at a time, so the direct-open check above only covers the system section.
// Each entry: section id, an element shown once that section has loaded, and an optional add form to open.
const SETTINGS_SECTIONS = [
  { sec: 'system', ready: '#doctorList .doc', form: null },
  { sec: 'agent', ready: '#modelHint', form: null },
  { sec: 'projects', ready: '#projList > *', form: null },
  { sec: 'automation', ready: '#autoDesignChk', form: null },
  { sec: 'skills', ready: '#skillList > *', form: { button: '+ 스킬 추가', field: '#sfName' } },
  { sec: 'mcp', ready: '#mcpCustom > *', form: { button: '+ 서버 추가', field: '#mfName' } },
] as const;

test('TC-024 390px: 설정의 여섯 구획 가로 넘침 없음(추가 폼을 연 상태 포함)', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await page.setViewportSize({ width: NARROW, height: 844 });
  const ui = await openScreen(page, '/settings#s=system');
  for (const s of SETTINGS_SECTIONS) {
    await ui.locator(`.snav a[data-sec="${s.sec}"]`).click();
    const box = ui.locator(`.ssec[data-sec="${s.sec}"]`);
    await expect(box).toBeVisible();
    await expect(box.locator(s.ready).first()).toBeAttached();
    // Loaded: no skeleton rows and no loading text left in the section.
    await expect(box.locator('.skel')).toHaveCount(0, { timeout: 20_000 }); // the setup check can take a while
    await expect(box).not.toContainText('불러오는 중');
    if (s.sec === 'agent') await expect(box.locator('#modelHint')).toContainText('기획');
    expect(await scrollWidth(page), `/settings#s=${s.sec} scrollWidth`).toBeLessThanOrEqual(NARROW);
    await shot(page, testInfo, `settings-${s.sec}`);
    if (s.form) {
      await box.getByRole('button', { name: s.form.button }).click();
      await expect(box.locator(s.form.field)).toBeVisible();
      expect(await scrollWidth(page), `/settings#s=${s.sec} form scrollWidth`).toBeLessThanOrEqual(NARROW);
      await shot(page, testInfo, `settings-${s.sec}-form`);
    }
  }
  expect(errors).toEqual([]);
});

// The top bar keeps one row with tab names at tablet and desktop widths (workspace and agent screens).
for (const width of [768, 1440]) {
  test(`TC-024 ${width}px: 상단바 기존 모양 유지(탭 이름 보임, 한 줄)`, { tag: ['@core'] }, async ({ page }, testInfo) => {
    const errors = collectConsoleErrors(page);
    await page.setViewportSize({ width, height: 900 });
    for (const s of [SCREENS[3], SCREENS[1]]) {
      const ui = await openScreen(page, s.path);
      await expect(ui.getByText(s.marker).filter({ visible: true }).first()).toBeVisible();
      const tabs = ui.locator('nav.nav a');
      await expect(tabs).toHaveCount(6);
      for (let i = 0; i < 6; i++) await expect(tabs.nth(i).locator('.nl')).toBeVisible();
      await expect(ui.locator('#noticeBtn')).toBeVisible();
      await expect(ui.locator('#themeBtn')).toBeVisible();
      // Single row: brand, nav and the right group share the same top band.
      const brand = await ui.locator('.top .brand').boundingBox();
      const nav = await ui.locator('nav.nav').boundingBox();
      const right = await ui.locator('.top .right').boundingBox();
      expect(Math.abs((nav!.y + nav!.height / 2) - (brand!.y + brand!.height / 2)), s.path).toBeLessThan(brand!.height);
      expect(Math.abs((right!.y + right!.height / 2) - (brand!.y + brand!.height / 2)), s.path).toBeLessThan(brand!.height);
      if (width >= 1440) await expect(tabs.first().locator('.k')).toBeVisible();
      await shot(page, testInfo, `${s.path.slice(1)}-${width}`);
    }
    expect(errors).toEqual([]);
  });
}
