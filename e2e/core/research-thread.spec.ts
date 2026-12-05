import { test, expect, type Page, type Route } from '@playwright/test';
import { collectConsoleErrors } from '../support/console.ts';
import { screenFrame } from '../support/screen.ts';

// TC-043: opening a research thread by address. The thread list and thread API are faked at the page level
// (no research runs in QA). A follow-up item id in #r= resolves to its thread's first question, an unknown id
// falls back to the top thread with one notice, and loading a thread with no events does not loop.

const job = (id: number, rootId: number, question: string) => ({
  id,
  parentId: id === rootId ? null : rootId,
  rootId,
  question,
  projects: 'qa-group/qa-sample',
  model: 'opus',
  effort: 'high',
  state: 'DONE',
  claudeSessionId: null,
  resultMd: `${question} 답`,
  lastError: null,
  turns: 1,
  inputTokens: 0,
  outputTokens: 0,
  elapsedMs: 0,
  notify: false,
  requester: null,
  verify: false,
  verifyState: null,
  verifyMd: null,
  kind: 'doc',
  attachments: null,
  createdAt: '2026-12-05T00:00:00Z',
  startedAt: null,
  finishedAt: null,
  updatedAt: '2026-12-05T00:00:00Z',
});

const row = (id: number, question: string) => ({
  id,
  question,
  projects: ['qa-group/qa-sample'],
  model: 'opus',
  effort: 'high',
  state: 'DONE',
  followups: id === 10 ? 1 : 0,
  verify: false,
  verifyState: null,
  kind: 'doc',
  requester: null,
  createdAt: '2026-12-05T00:00:00Z',
  updatedAt: '2026-12-05T00:00:00Z',
});

async function fakeResearch(page: Page): Promise<string[]> {
  const calls: string[] = [];
  const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/\/api\/research\?/, (route) =>
    json(route, { enabled: true, threads: [row(20, '다른 질문'), row(10, '첫 질문')], runningId: null, limited: false, limitUntil: null }),
  );
  await page.route(/\/api\/research\/\d+\?/, (route) => {
    const id = Number(/\/api\/research\/(\d+)/.exec(route.request().url())?.[1]);
    calls.push(String(id));
    if (id === 10 || id === 12) {
      return json(route, { rootId: 10, items: [job(10, 10, '첫 질문'), job(12, 10, '후속 질문')], eventIds: [1_000_000_010, 1_000_000_012], events: [] });
    }
    if (id === 20) {
      return json(route, { rootId: 20, items: [job(20, 20, '다른 질문')], eventIds: [1_000_000_020], events: [] });
    }
    return json(route, { ok: false, result: '찾을 수 없습니다.' }, 404);
  });
  return calls;
}

test('TC-043 후속 항목 id 로 열면 그 스레드의 첫 질문으로, 이벤트 없는 스레드도 조회가 되풀이되지 않는다', { tag: ['@core'] }, async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const calls = await fakeResearch(page);
  await page.goto('/research#r=12');
  const ui = await screenFrame(page, '/research');
  await expect(ui.getByText('후속 질문 답').first()).toBeVisible();
  await expect(page).toHaveURL(/\/research#r=10$/);
  // The list highlights the thread (its first question), not nothing.
  await expect(ui.locator('.scr-research .titem.sel')).toContainText('첫 질문');
  const settled = calls.length;
  await page.waitForTimeout(2000);
  // A thread with no events used to reload itself forever (thousands of calls in two seconds).
  expect(calls.length - settled, `thread calls after settling: ${calls.join(',')}`).toBeLessThanOrEqual(2);
  expect(settled).toBeLessThanOrEqual(5);
  expect(errors).toEqual([]);
});

test('TC-043 없는 스레드 주소는 알림 한 번 뒤 맨 위 스레드로', { tag: ['@core'] }, async ({ page }) => {
  await fakeResearch(page);
  await page.goto('/research#r=999');
  const ui = await screenFrame(page, '/research');
  await expect(page).toHaveURL(/\/research#r=20$/);
  await expect(ui.getByText('다른 질문 답').first()).toBeVisible();
  await expect(page.locator('.toast', { hasText: '#999' })).toHaveCount(1);
});
