import { test, expect, type Page, type Route } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, reloadScreen } from '../support/screen.ts';

// PR flow (3.5.0): the agent screen's long stepper, 「PR」 tab and merge-wait card on a page-level fake API
// (the real GitHub is never called, the app's sessions never change), and the settings for the PR flow (real API).

const ID = 901;
const SHA = 'abc1234' + '0'.repeat(33);
const NEXT_SHA = 'ddddddd' + '1'.repeat(33);
const PROJECT = 'demo-user/alpha';
const PR_URL = `https://github.com/${PROJECT}/pull/34`;
const NOW = new Date().toISOString();
// A job id used as the check name: 67 characters with no place to break (the 390px check must still fit).
const LONG_CHECK = 'build_and_test_linux_amd64_release_candidate_with_integration_suite';
const DIFF = [
  'diff --git a/src/A.java b/src/A.java',
  'index 1111111..2222222 100644',
  '--- a/src/A.java',
  '+++ b/src/A.java',
  '@@ -1,2 +1,2 @@',
  ' class A {',
  '-  int a = 1;',
  '+  int a = 2;',
].join('\n');

// The required check passes (the server's verdict looks at required checks only → ci_state success); an optional one failed.
const detail = (mergeState: string) => ({
  headSha: SHA,
  mergeState,
  presence: { kind: 'workflow', names: ['.github/workflows/ci.yml'] },
  checks: [
    { name: 'test', outcome: 'pass', status: 'SUCCESS', required: true, url: `https://github.com/${PROJECT}/actions/runs/1/job/4` },
    { name: 'lint', outcome: 'pass', status: 'SUCCESS', required: false, url: null },
    { name: LONG_CHECK, outcome: 'fail', status: 'ACTION_REQUIRED', required: false, url: null },
  ],
  local: null,
  failure: null,
});

// State events: every step has a time under it, the CI step (CI_WAIT + PR_FIXING) carries 「1회차」.
const STARTED = Date.now() - 26 * 3_600_000;
const EVENTS = (
  [
    ['ANALYZING', 0],
    ['DESIGN_WAIT', 14],
    ['FIXING', 75],
    ['VERIFYING', 200],
    ['REVIEW_WAIT', 260],
    ['PUSHING', 990],
    ['CI_WAIT', 992],
    ['PR_FIXING', 1010],
    ['CI_WAIT', 1050],
    ['MERGE_WAIT', 1075],
  ] as const
).map(([state, minute], i) => ({
  id: i + 1,
  sessionId: ID,
  kind: 'STATE',
  message: `→ ${state}`,
  detail: state,
  hasDetail: false,
  createdAt: new Date(STARTED + minute * 60_000).toISOString(),
}));

interface FakeState {
  mergeState: string;
  /** The session's head (the stored CI detail stays on SHA — another head means the checks are someone else's). */
  head: string;
  mergeReply: { ok: boolean; result: string };
}

// One issue session in MERGE_WAIT (every IssueSessionView field — the screen reads them).
function session(state: FakeState): Record<string, unknown> {
  return {
    id: ID,
    projectPath: PROJECT,
    issueNumber: 12,
    issueTitle: '로그인 오류',
    issueUrl: `https://github.com/${PROJECT}/issues/12`,
    defaultBranch: 'main',
    state: 'MERGE_WAIT',
    claudeSessionId: 's-901',
    branchName: 'fix/12',
    designText: '## 수정 설계\n1. 고친다',
    changeSummary: '## 변경 요약\n- A.java: 고침',
    commitSha: SHA,
    prUrl: PR_URL,
    lastError: null,
    feedbackRounds: 0,
    verifyRounds: 1,
    verifyResult: '✅ 검증 통과',
    workType: 'fix',
    baseBranch: 'develop',
    createdAt: new Date(STARTED).toISOString(),
    updatedAt: NOW,
    waiting: true,
    active: true,
    pending: false,
    prNumber: 34,
    headSha: state.head,
    pushedShas: JSON.stringify([SHA]),
    prAutomation: true,
    ciState: state.head === SHA ? 'success' : null,
    ciSince: NOW,
    ciDetail: JSON.stringify(detail(state.mergeState)),
    ciFixRounds: 1,
    reviewFixRounds: 0,
    mergeManual: true,
    waitReason: state.head === SHA ? 'CI 통과 — 리뷰 미구현, 사람 확인' : `다른 커밋이 들어옴(${state.head.slice(0, 7)})`,
    mergedAt: null,
    mergeSha: null,
    mergeKind: null,
    mergeAttemptSha: null,
    mergeAttemptAt: null,
    mergeWaitSince: NOW,
  };
}

const MERGE_WAIT_GUIDE = '병합 대기에서는 「병합」 버튼 또는 피드백만 받습니다 — 고치게 하려면 내용을 적어 주세요.';

const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/** Serves the session on the overview and detail APIs; `state` can be changed between reloads. Returns the captured POST forms. */
async function fakeAgent(page: Page, state: FakeState) {
  const merges: Record<string, string>[] = [];
  const replies: Record<string, string>[] = [];
  await page.route(/\/api\/agent\/overview(\?|$)/, (route) => {
    const s = session(state);
    return json(route, {
      enabled: true,
      busy: false,
      busyIds: [],
      concurrency: 2,
      slotIds: [],
      prIds: [ID],
      prAutomation: true,
      activeIds: [ID],
      activeRefs: [`${PROJECT}#12`],
      running: {},
      limit: { active: false, until: null, untilText: null, lastHitAt: null, message: null },
      activeId: ID,
      activeState: 'MERGE_WAIT',
      activeRef: `${PROJECT}#12`,
      nextRef: null,
      subscribers: 0,
      sessions: [{ ...s, ciDetail: null }], // the list carries no ci_detail (like the server)
    });
  });
  await page.route(new RegExp(`/api/agent/sessions/${ID}(\\?|$)`), (route) => {
    const after = Number(new URL(route.request().url()).searchParams.get('afterId') ?? '0');
    return json(route, { session: session(state), events: EVENTS.filter((e) => e.id > after), busy: false, running: null });
  });
  // The PR-stage diff is the range diff of the head: this PC has SHA's changes, not the ones of a commit someone else pushed.
  await page.route(new RegExp(`/api/agent/sessions/${ID}/diff(\\?|$)`), (route) =>
    json(route, state.head === SHA ? { available: true, diff: DIFF, head: SHA, missing: false } : { available: false, diff: '', head: state.head, missing: true }),
  );
  await page.route(/\/api\/issues-merge(\?|$)/, (route) => {
    merges.push(Object.fromEntries(new URLSearchParams(route.request().postData() ?? '')));
    return json(route, state.mergeReply);
  });
  await page.route(/\/api\/issues-reply(\?|$)/, (route) => {
    const form = Object.fromEntries(new URLSearchParams(route.request().postData() ?? ''));
    replies.push(form);
    // Like the server: 「진행」 in merge wait is not applied — guidance without 「전달했습니다」.
    return json(route, { result: form.text === '진행' ? MERGE_WAIT_GUIDE : `${PROJECT}#12 에 답변을 전달했습니다: ${form.text}` });
  });
  return { merges, replies };
}

test('TC-047 병합 대기: 긴 스테퍼·PR 탭, 「병합」은 보여 준 head SHA 를 보낸다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const { merges } = await fakeAgent(page, { mergeState: 'UNSTABLE', head: SHA, mergeReply: { ok: true, result: `${PROJECT}#12 병합을 시작합니다(abc1234 → develop).` } });
  const ui = await openScreen(page, `/agent#s=${ID}`);

  const steps = ui.locator('#steps .stp');
  await expect(steps).toHaveCount(9);
  await expect(steps.nth(7)).toHaveClass(/cur wait/);
  await expect(steps.nth(6).locator('.rnd')).toHaveText('1회차');
  await expect(steps.nth(4).locator('.du')).toHaveText('12h 10m'); // REVIEW_WAIT 260 → 990 min
  await expect(steps.nth(6).locator('.du')).toHaveText('1h 23m'); // CI_WAIT 18 + PR_FIXING 40 + CI_WAIT 25 min
  await expect(ui.locator('#aQ')).toContainText('CI 통과 — 리뷰 미구현, 사람 확인');
  await expect(ui.locator('#aCi')).toHaveText(`CI 통과 · 체크 2/3 통과 · 실패: ${LONG_CHECK}`); // an optional failure carries no 「필수」
  await expect(ui.locator('#dCommit')).toHaveText('커밋 abc1234'); // the head, 7 characters
  await expect(ui.locator('#dCommit')).toHaveAttribute('title', SHA);
  await expect(ui.locator('#btnApprove')).toHaveCount(0); // 「진행」 is not a merge
  await expect(ui.locator('#btnMerge')).toContainText('abc1234');
  await shot(page, testInfo, 'merge-wait');

  await ui.locator('.tab[data-p="pr"]').click();
  await expect(ui.locator('#prLink')).toHaveAttribute('href', PR_URL);
  await expect(ui.locator('#prHead')).toContainText('abc1234');
  await expect(ui.locator('#prPresence')).toContainText('.github/workflows/ci.yml');
  await expect(ui.locator('#prChecks tbody tr').nth(0)).toContainText('필수');
  await expect(ui.locator('#prChecks tbody tr', { hasText: LONG_CHECK })).toContainText('ACTION_REQUIRED');
  await expect(ui.locator('#prMergeState')).toContainText('UNSTABLE');
  await expect(ui.locator('#prReason')).toContainText('리뷰 미구현');
  await expect(ui.locator('#prStale')).toHaveCount(0);
  await shot(page, testInfo, 'pr-tab');

  // The Diff tab says which commit the diff is for — the same SHA as the 「병합」 button.
  await ui.locator('.tab[data-p="diff"]').click();
  await expect(ui.locator('#diffHead')).toContainText('head abc1234 기준');
  await expect(ui.locator('#diffHead')).toHaveAttribute('title', SHA);
  await expect(ui.locator('#diff details.df')).toHaveCount(1);
  await expect(ui.locator('#diffMissing')).toHaveCount(0);
  await shot(page, testInfo, 'diff-head');

  // Nine steps (with step times and 「1회차」) and the PR tab with a long unbreakable check name at 390px: no horizontal page scroll.
  await ui.locator('.tab[data-p="pr"]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(ui.locator('#prChecks')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, testInfo, 'pr-tab-narrow');
  await page.setViewportSize({ width: 1280, height: 800 });

  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.accept();
  });
  await ui.locator('#btnMerge').click();
  await expect.poll(() => merges.length).toBe(1);
  expect(merges[0]).toEqual({ sessionId: String(ID), sha: SHA });
  expect(asked).toContain('develop 에 병합할까요?');
  expect(asked).toContain('head abc1234');
  await expect(page.locator('.toast', { hasText: '병합을 시작합니다' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('TC-048 병합 대기: 보호 규칙에 막히면 GitHub 링크, head 가 바뀌었으면 거부 안내·앞 커밋의 CI 는 숨김, 피드백은 답변으로', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const state: FakeState = {
    mergeState: 'BLOCKED',
    head: SHA,
    mergeReply: { ok: false, result: 'PR head 가 바뀌었습니다(보신 것 abc1234 → 지금 ddddddd). 화면을 새로고침해 바뀐 내용을 확인해 주세요.' },
  };
  const { merges, replies } = await fakeAgent(page, state);
  let ui = await openScreen(page, `/agent#s=${ID}`);
  await expect(ui.locator('#btnMergeGh')).toHaveAttribute('href', PR_URL);
  await expect(ui.locator('#btnMerge')).toHaveCount(0);
  await expect(ui.locator('#aQ')).toContainText('보호 규칙');
  await shot(page, testInfo, 'blocked');

  state.mergeState = 'UNSTABLE';
  ui = await reloadScreen(page);
  page.once('dialog', (d) => void d.accept());
  await ui.locator('#btnMerge').click();
  await expect.poll(() => merges.length).toBe(1);
  await expect(page.locator('.toast.err', { hasText: 'PR head 가 바뀌었습니다' })).toBeVisible();

  // After the reload the session shows the new head; the stored checks belong to the previous commit and are not shown.
  state.head = NEXT_SHA;
  ui = await reloadScreen(page);
  await expect(ui.locator('#btnMerge')).toContainText('ddddddd');
  await expect(ui.locator('#aCi')).toHaveText('이 커밋(ddddddd)의 CI 결과 없음');
  await ui.locator('.tab[data-p="pr"]').click();
  await expect(ui.locator('#prCi')).toHaveText('이 커밋의 CI 결과 없음 · 자동 수정 1회');
  await expect(ui.locator('#prStale')).toContainText('앞 커밋(abc1234)');
  await expect(ui.locator('#prChecks')).toHaveCount(0);
  await expect(ui.locator('#prMergeState')).toHaveCount(0); // the merge state was read for the previous commit too
  await expect(ui.locator('#dCommit')).toHaveText('커밋 ddddddd');
  await shot(page, testInfo, 'new-head');

  // This PC does not have the new head's changes: no other commit's diff in its place, a notice with the PR link instead.
  await ui.locator('.tab[data-p="diff"]').click();
  await expect(ui.locator('#diffMissing')).toContainText('head ddddddd 의 변경이 없어');
  await expect(ui.locator('#diffMissing a')).toHaveAttribute('href', PR_URL);
  await expect(ui.locator('#diff details.df')).toHaveCount(0);
  await expect(ui.locator('#diff .md-empty')).toHaveCount(0);
  await shot(page, testInfo, 'diff-missing');

  // The previous commit was BLOCKED; the new head's state is unknown — the 「병합」 button stays (the server refuses if it cannot merge).
  state.mergeState = 'BLOCKED';
  ui = await reloadScreen(page);
  await expect(ui.locator('#btnMerge')).toContainText('ddddddd');
  await expect(ui.locator('#btnMergeGh')).toHaveCount(0);

  // 「진행」 typed in merge wait is not applied: the guidance is an error toast and the input stays.
  await ui.locator('#fbIn').fill('진행');
  await ui.locator('#fbIn').press('Enter');
  await expect.poll(() => replies.length).toBe(1);
  await expect(page.locator('.toast.err', { hasText: '병합 대기에서는' })).toBeVisible();
  await expect(ui.locator('#fbIn')).toHaveValue('진행');
  await expect(ui.locator('#btnFb')).toBeEnabled(); // the card is unlocked again after the list reload

  await ui.locator('#fbIn').fill('로그 메시지를 한국어로');
  await ui.locator('#fbIn').press('Enter');
  await expect.poll(() => replies.length).toBe(2);
  expect(replies[1]).toMatchObject({ text: '로그 메시지를 한국어로', sessionId: String(ID) });
  await expect(ui.locator('#fbIn')).toHaveValue('');
  await shot(page, testInfo, 'feedback');
  expect(errors).toEqual([]);
});

test('TC-049 이슈 자동화: PR 뒤 자동화·숫자 두 칸(범위 밖은 거부), 프로젝트 병합 방식', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  let ui = await openScreen(page, '/settings#s=automation');
  try {
    const pr = ui.locator('#autoPrChk');
    await expect(pr).toBeEnabled();
    await expect(pr).not.toBeChecked();
    await expect(ui.locator('#autoCiTimeout')).toHaveValue('60');
    await expect(ui.locator('#autoCiFixMax')).toHaveValue('2');
    await expect(ui.locator('#autoDeleteBranchChk')).toBeChecked();

    await pr.click(); // a controlled checkbox: click, then wait for the state the server returned
    await expect(pr).toBeChecked();
    await expect(page.locator('.toast.warn', { hasText: 'PR 뒤 자동화 켬' })).toBeVisible();
    await ui.locator('#autoCiFixMax').fill('11');
    await ui.locator('#autoNumSave').click();
    await expect(page.locator('.toast.err', { hasText: '0~10회' })).toBeVisible();
    await expect(ui.locator('#autoCiFixMax')).toHaveValue('11'); // a refused value stays to be corrected
    await ui.locator('#autoCiFixMax').fill('0');
    await ui.locator('#autoNumSave').click();
    await expect(page.locator('.toast.ok', { hasText: 'CI 수정 반복 상한 0회' })).toBeVisible();
    // A typed but unsaved number survives a toggle's reload.
    await ui.locator('#autoCiTimeout').fill('90');
    await ui.locator('#autoDeleteBranchChk').click();
    await expect(ui.locator('#autoDeleteBranchChk')).not.toBeChecked();
    await expect(ui.locator('#autoCiTimeout')).toHaveValue('90');
    ui = await reloadScreen(page);
    await expect(ui.locator('#autoPrChk')).toBeChecked();
    await expect(ui.locator('#autoCiFixMax')).toHaveValue('0');
    await expect(ui.locator('#autoCiTimeout')).toHaveValue('60');
    await expect(ui.locator('#autoDeleteBranchChk')).not.toBeChecked();
    await shot(page, testInfo, 'pr-on');
    // At 390px the number rows wrap their hints inside the width (no horizontal scroll).
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(ui.locator('#autoNumSave')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await shot(page, testInfo, 'pr-on-narrow');
    await page.setViewportSize({ width: 1280, height: 800 });
  } finally {
    // Leave the shared QA instance as it was (later specs expect the defaults).
    await page.request.post('/api/issue-automation?which=pr&on=false');
    await page.request.post('/api/issue-automation?which=ciFixMax&value=2');
    await page.request.post('/api/issue-automation?which=ciTimeoutMin&value=60');
    await page.request.post('/api/issue-automation?which=deleteBranch&on=true');
  }

  // Project merge method: page-level fake API like TC-046.
  const posts: Record<string, string>[] = [];
  await page.route(/\/api\/issues-projects(\?|$)/, (route) =>
    json(route, { enabled: true, projects: [{ path: PROJECT, id: 1, webUrl: `https://github.com/${PROJECT}`, defaultBranch: 'main' }] }),
  );
  await page.route(/\/api\/project-settings(\?|$)/, (route) => {
    if (route.request().method() === 'POST') {
      posts.push(Object.fromEntries(new URLSearchParams(route.request().postData() ?? '')));
      return json(route, { ok: true, result: `${PROJECT} 설정을 저장했습니다.` });
    }
    const method = posts.at(-1)?.mergeMethod;
    return json(route, {
      path: PROJECT,
      saved: {},
      defaultBranch: 'main',
      devBranch: 'main',
      deployBranch: 'main',
      suggestDev: null,
      envVerifyCommand: null,
      error: null,
      mergeMethod: method && method !== 'auto' ? method : null,
    });
  });
  ui = await openScreen(page, '/settings#s=projects');
  await ui.locator('#projList .chip', { hasText: PROJECT }).locator('a.gear').click(); // like TC-046
  const panel = ui.locator('#projSettings');
  await expect(panel).toBeVisible();
  await expect(panel.locator('#psMerge')).toHaveValue('auto');
  await panel.locator('#psMerge').selectOption('squash');
  await panel.locator('#psSave').click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toMatchObject({ path: PROJECT, mergeMethod: 'squash' });
  await expect(panel.locator('#psMerge')).toHaveValue('squash');
  await shot(page, testInfo, 'merge-method');
  expect(errors).toEqual([]);
});
