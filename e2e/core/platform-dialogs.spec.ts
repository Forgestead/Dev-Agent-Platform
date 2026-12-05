import { test, expect, type Page, type Route } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen } from '../support/screen.ts';

// The settings screen is drawn in the window's document like every screen, so its dialogs and
// select lists share the document with every other screen. These checks guard what separate documents used to
// isolate: an open dialog or list must not outlive its screen, and the repo picker keeps archived targets editable.
// GitHub is faked at the page level; the app's real target list is never changed.

const ARCHIVED = 'demo-user/old-archive';
const ACTIVE = 'demo-user/alpha';

async function mockRepos(page: Page): Promise<void> {
  const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/\/api\/issues-projects(\?|$)/, (route) => json(route, { enabled: true, projects: [{ path: ARCHIVED, error: 'archived' }] }));
  await page.route(/\/api\/issues-repos(\?|$)/, (route) =>
    json(route, {
      ok: true,
      max: 50,
      truncated: false,
      repos: [
        { path: ACTIVE, defaultBranch: 'main', private: false, archived: false, fork: false, updatedAt: '', webUrl: '', selected: false },
        { path: ARCHIVED, defaultBranch: 'main', private: false, archived: true, fork: false, updatedAt: '', webUrl: '', selected: true },
      ],
    }),
  );
}

test('TC-042 저장소 고르기: 대상인 보관 저장소는 체크를 풀었다 다시 넣을 수 있다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await mockRepos(page);
  const ui = await openScreen(page, '/settings#s=projects');
  await ui.locator('#repoOpenBtn').click();
  const box = ui.locator(`#rpList input[data-p="${ARCHIVED}"]`);
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(box).toBeEnabled();
  await box.check();
  await expect(box).toBeChecked();
  await expect(ui.locator('#rpCount')).toHaveText(/^1개 선택/);
  await shot(page, testInfo, 'archived-rechecked');
  await page.keyboard.press('Escape');
  await expect(ui.locator('#repoDlg')).toBeHidden();
  expect(errors).toEqual([]);
});

test('TC-042 설정 창이 열린 채 탭을 옮기면 창을 닫아 다른 탭이 막히지 않는다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await mockRepos(page);
  const ui = await openScreen(page, '/settings#s=projects');
  await ui.locator('#repoOpenBtn').click();
  await expect(ui.locator('#repoDlg')).toBeVisible();
  // Alt+1 goes home while the modal is open: the dialog must close, and home must take clicks.
  await page.keyboard.press('Alt+1');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.locator('#repoDlg')).toBeHidden();
  await page.locator('#noticeBtn').click();
  await expect(page.locator('#noticePanel')).toBeVisible();
  await page.keyboard.press('Escape');
  // Back to settings (the projects section), then the browser history (Forward) with the dialog open.
  await page.goBack();
  await expect(page).toHaveURL(/\/settings#s=projects$/);
  await ui.locator('#repoOpenBtn').click();
  await expect(ui.locator('#repoDlg')).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.locator('#repoDlg')).toBeHidden();
  await page.locator('#issueCmd').fill('typing works');
  await expect(page.locator('#issueCmd')).toHaveValue('typing works');
  await shot(page, testInfo, 'home-usable-after-dialog');
  expect(errors).toEqual([]);
});

test('TC-042 선택 상자 목록은 탭을 옮기면 닫힌다', { tag: ['@core'] }, async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const ui = await openScreen(page, '/settings#s=agent');
  await ui.locator('#devModel').click();
  await expect(page.locator('.selpop')).toBeVisible();
  await page.keyboard.press('Alt+1');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.locator('.selpop')).toHaveCount(0);
  expect(errors).toEqual([]);
});
