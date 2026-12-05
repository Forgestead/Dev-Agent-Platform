import { test, expect } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, reloadScreen } from '../support/screen.ts';

test('TC-007 플랫폼에서 스킬을 등록하고 삭제한다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const name = `qa-skill-${testInfo.workerIndex}-${Date.now().toString(36)}`;
  page.on('dialog', (dialog) => dialog.accept());

  let ui = await openScreen(page, '/platform');
  const itemIn = (f: typeof ui) => f.locator('#skillList .it', { has: f.locator('b', { hasText: new RegExp(`^${name}$`) }) });
  let item = itemIn(ui);
  try {
    await expect(ui.locator('#skillList')).not.toContainText('불러오는 중');
    await ui.getByRole('button', { name: '+ 스킬 추가' }).click();
    await ui.locator('#sfName').fill(name);
    await ui.locator('#sfDesc').fill('QA 확인용 스킬');
    await ui.locator('#sfBody').fill('- QA 확인용 지침');
    await shot(page, testInfo, 'form-filled');
    await ui.locator('#skillForm').getByRole('button', { name: '저장' }).click();
    await expect(item).toBeVisible();
    await expect(item).toContainText('QA 확인용 스킬');
    await shot(page, testInfo, 'registered');

    await item.getByRole('button', { name: '삭제' }).click();
    await expect(item).toHaveCount(0);
    await shot(page, testInfo, 'deleted');
    // A reload shows the server state, not only the client state.
    ui = await reloadScreen(page, '/platform');
    item = itemIn(ui);
    await expect(ui.locator('#skillList')).not.toContainText('불러오는 중');
    await expect(item).toHaveCount(0);
    await shot(page, testInfo, 'after-reload');
  } finally {
    await page.request.post(`/api/skills/delete?name=${encodeURIComponent(name)}`);
  }
  expect(errors).toEqual([]);
});
