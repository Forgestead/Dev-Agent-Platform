import { test, expect, type Route } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, reloadScreen } from '../support/screen.ts';

// Settings → issue automation (the real API — the empty DB starts with both off) and the per-project settings panel
// of the target projects section (page-level fake API — the real GitHub is never called, the app's targets never change).

const PROJECT = 'demo-user/alpha';
const NARROW = 390;

test('TC-045 이슈 자동화: 기본은 꺼짐, 켜면 다시 열어도 켜져 있다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  let ui = await openScreen(page, '/settings#s=automation');
  try {
    const design = ui.locator('#autoDesignChk');
    await expect(design).toBeEnabled();
    await expect(design).not.toBeChecked();
    await expect(ui.locator('#autoReviewChk')).not.toBeChecked();
    await shot(page, testInfo, 'default-off');

    await design.click(); // a controlled checkbox: click, then wait for the state the server returned
    await expect(design).toBeChecked();
    ui = await reloadScreen(page);
    await expect(ui.locator('#autoDesignChk')).toBeChecked();
    await expect(ui.locator('#autoReviewChk')).not.toBeChecked();
    await shot(page, testInfo, 'design-on');
  } finally {
    // Leave the shared QA instance as it was (later specs expect both off).
    await page.request.post('/api/issue-automation?which=design&on=false');
  }
  expect(errors).toEqual([]);
});

test('TC-046 프로젝트 설정: 제안으로 개발 브랜치를 정하고 검사 명령을 저장한다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const scrollWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const posts: Record<string, string>[] = [];
  const saved: Record<string, string> = {};
  await page.route(/\/api\/issues-projects(\?|$)/, (route) =>
    json(route, { enabled: true, projects: [{ path: PROJECT, id: 1, webUrl: `https://github.com/${PROJECT}`, defaultBranch: 'main' }] }),
  );
  await page.route(/\/api\/project-settings(\?|$)/, (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      const form = Object.fromEntries(new URLSearchParams(req.postData() ?? ''));
      posts.push(form);
      // Like the server: keys not sent stay, an empty value clears.
      for (const k of ['devBranch', 'deployBranch', 'verifyCommand']) {
        if (k in form) {
          if (form[k] === '') {
            delete saved[k];
          } else {
            saved[k] = form[k]!;
          }
        }
      }
      return json(route, { ok: true, result: `${PROJECT} 설정을 저장했습니다.` });
    }
    return json(route, {
      path: PROJECT,
      saved: { ...saved },
      defaultBranch: 'main',
      devBranch: saved.devBranch ?? 'main',
      deployBranch: saved.deployBranch ?? 'main',
      suggestDev: saved.devBranch === undefined ? 'develop' : null,
      envVerifyCommand: null,
      error: null,
      mergeMethod: null, // like the server: null is auto
      autoMergeDeploy: false,
      devBranchSaved: saved.devBranch !== undefined,
      deployGuessed: saved.deployBranch === undefined,
    });
  });

  const ui = await openScreen(page, '/settings#s=projects');
  await ui.locator('#projList .chip', { hasText: PROJECT }).locator('a.gear').click();
  const panel = ui.locator('#projSettings');
  await expect(panel).toBeVisible();
  await expect(page).toHaveURL(/#s=projects&p=demo-user%2Falpha$/);
  await expect(panel.locator('#psSuggest')).toContainText('develop 이 있습니다');
  await shot(page, testInfo, 'suggest');

  // The rest runs at 390px: labels, inputs, hints and the suggestion wrap inside the width (no horizontal scroll).
  await page.setViewportSize({ width: NARROW, height: 844 });
  await expect(panel.locator('#psUseDev')).toBeVisible();
  expect(await scrollWidth()).toBeLessThanOrEqual(NARROW);
  await shot(page, testInfo, 'suggest-narrow');

  await panel.getByRole('button', { name: '개발 브랜치로 쓰기' }).click();
  await expect(panel.locator('#psSuggest')).toHaveCount(0);
  await expect(panel.locator('#psDev')).toHaveValue('develop');
  await panel.locator('#psVerify').fill('./gradlew test');
  await panel.locator('#psSave').click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[0]).toEqual({ path: PROJECT, devBranch: 'develop' });
  expect(posts[1]).toEqual({ path: PROJECT, devBranch: 'develop', deployBranch: '', verifyCommand: './gradlew test', mergeMethod: 'auto' });
  await expect(panel.locator('#psVerify')).toHaveValue('./gradlew test');
  expect(await scrollWidth()).toBeLessThanOrEqual(NARROW);
  await shot(page, testInfo, 'saved');

  // 「닫기」 goes back to the section without the panel.
  await panel.getByRole('link', { name: '닫기' }).click();
  await expect(page).toHaveURL(/#s=projects$/);
  await expect(ui.locator('#projSettings')).toHaveCount(0);
  expect(errors).toEqual([]);
});
