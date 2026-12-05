import { test, expect } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen } from '../support/screen.ts';

test('TC-010 세션·스레드가 없을 때 에이전트·리서치 탭이 빈 상태 안내를 보인다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  let ui = await openScreen(page, '/agent');
  await expect(ui.getByText(/세션이 없습니다/).first()).toBeVisible();
  await expect(ui.getByText('세션을 선택하세요')).toBeVisible();
  await shot(page, testInfo, 'agent-empty');

  ui = await openScreen(page, '/research');
  await expect(ui.getByText('아직 스레드가 없습니다')).toBeVisible();
  await expect(ui.locator('#projChips')).toContainText('qa-sample');
  await shot(page, testInfo, 'research-empty');
  expect(errors).toEqual([]);
});
