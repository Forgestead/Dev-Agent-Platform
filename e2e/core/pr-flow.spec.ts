import { test, expect, type Page, type Route } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, reloadScreen } from '../support/screen.ts';

// PR flow (3.5.0): the agent screen's long stepper, 「PR」 tab and merge-wait card on a page-level fake API
// (the real GitHub is never called, the app's sessions never change), and the settings for the PR flow (real API).
// PR review (3.6.0): the review step, the 「리뷰」 section of the PR tab (model-written text is drawn as text only)
// and the review settings.

const ID = 901;
const SHA = 'abc1234' + '0'.repeat(33);
const NEXT_SHA = 'ddddddd' + '1'.repeat(33);
const PREV_SHA = 'bbbbbbb' + '2'.repeat(33);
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

// State events: every step has a time under it. The CI step (CI_WAIT + PR_FIXING) carries the automatic PR fix rounds
// (one CI fix + one review fix = 「2회차」), the review step (PR_REVIEWING) the review rounds (「3회차」).
const STARTED = Date.now() - 26 * 3_600_000;
const STATE_EVENTS = (
  [
    ['ANALYZING', 0],
    ['DESIGN_WAIT', 14],
    ['FIXING', 75],
    ['VERIFYING', 200],
    ['REVIEW_WAIT', 260],
    ['PUSHING', 990],
    ['CI_WAIT', 992],
    ['PR_FIXING', 1010], // CI fix
    ['CI_WAIT', 1050],
    ['PR_REVIEWING', 1058], // review 1: did not run completely
    ['MERGE_WAIT', 1060],
    ['PR_FIXING', 1061], // feedback
    ['CI_WAIT', 1063],
    ['PR_REVIEWING', 1066], // review 2: findings
    ['PR_FIXING', 1068], // review fix
    ['CI_WAIT', 1070],
    ['PR_REVIEWING', 1073], // review 3: passed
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
// Run names (the screen's contract with the activity log): 「PR 리뷰 n회차」 belongs to the review step,
// 「리뷰 지적 반영 n회차」 to the CI step — neither to 검증 (which the word 「리뷰」 alone would pick).
const RUN_EVENTS = [
  ['리뷰 지적 반영 1회차', 'opus/high', 1068],
  ['PR 리뷰 3회차', 'sonnet/medium', 1073],
].map(([label, model, minute], i) => ({
  id: STATE_EVENTS.length + i + 1,
  sessionId: ID,
  kind: 'CLAUDE',
  message: `▶ ${label} 시작 (${model})`,
  detail: null,
  hasDetail: false,
  createdAt: new Date(STARTED + Number(minute) * 60_000 + 1000).toISOString(),
}));
const EVENTS = [...STATE_EVENTS, ...RUN_EVENTS];

// Review rows (PrReviewView, most recent first). Summary, scenario, reason, rebuttal, raw text and file names are written
// by a model: the screen must draw them as text. A path and a word with no place to break (the 390px check must still fit).
const XSS = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>';
const LONG_PATH = 'packages/checkout_service_with_a_very_long_module_name/src/main/java/com/example/checkout/OrderTotalCalculatorImplementation.java';
const REVIEWS = [
  {
    id: 3,
    round: 3,
    headSha: SHA,
    engine: 'code-review',
    level: 'low',
    ranOk: true,
    why: '범위 밖 지적 1건은 세지 않았습니다',
    verdict: 'pass',
    findings: [
      { source: 'code-review', file: 'src/Median.java', line: 3, severity: 'important', summary: '정렬하지 않고 가운데 값을 고른다', scenario: null, inRange: false, disposition: null },
      { source: 'code-review', file: 'src/A.java', line: 2, severity: 'nit', summary: '상수 이름이 뜻을 말하지 않는다', scenario: null, inRange: true, disposition: null },
    ],
    rebuttal: null,
    raw: 'src/Median.java:3 — important — 정렬하지 않고 가운데 값을 고른다\nsrc/A.java:2 — nit — 상수 이름이 뜻을 말하지 않는다',
    denials: 0,
    createdAt: new Date(STARTED + 1075 * 60_000).toISOString(),
  },
  {
    id: 2,
    round: 2,
    headSha: PREV_SHA,
    engine: 'code-review',
    level: 'medium',
    ranOk: true,
    why: null,
    verdict: 'fail',
    findings: [
      { source: 'rules', file: 'docs/guide.md', line: null, severity: 'pre_existing', summary: '규칙 3: 공개 API 를 바꾸면 문서도', scenario: null, inRange: true, disposition: null },
      { source: 'code-review', file: LONG_PATH, line: 128, severity: 'important', summary: `합계가 음수가 된다 ${XSS}`, scenario: `쿠폰이 금액보다 크면 ${XSS} ${'x'.repeat(90)}`, inRange: true, disposition: 'fix' },
      { source: 'code-review', file: '"><svg onload="window.__pwned=1">.java', line: 7, severity: 'important', summary: 'null 을 확인하지 않는다', scenario: '주문이 비면 NPE', inRange: true, disposition: 'rebutted' },
    ],
    rebuttal: `## 반박\n- null 은 호출하는 쪽이 거른다 ${XSS}`,
    raw: `\`\`\`json\n[{"file":"A.java","summary":"${XSS.replaceAll('"', '\\"')}"}]\n\`\`\``,
    denials: 0,
    createdAt: new Date(STARTED + 1068 * 60_000).toISOString(),
  },
  {
    id: 1,
    round: 1,
    headSha: PREV_SHA,
    engine: 'builtin',
    level: 'low',
    ranOk: false,
    why: `리뷰가 이 PR 범위의 diff 를 읽지 않았습니다 ${XSS}`,
    verdict: 'none',
    findings: [],
    rebuttal: null,
    raw: null,
    denials: 0,
    createdAt: new Date(STARTED + 1060 * 60_000).toISOString(),
  },
];

interface FakeState {
  mergeState: string;
  /** The session's head (the stored CI detail stays on SHA — another head means the checks are someone else's). */
  head: string;
  mergeReply: { ok: boolean; result: string };
  /** The third review is still running (PR_REVIEWING): no merge-wait event yet, the first two review rows only. */
  reviewing?: boolean;
}

// One issue session in MERGE_WAIT — or in PR_REVIEWING — (every IssueSessionView field — the screen reads them).
function session(state: FakeState): Record<string, unknown> {
  const reviewing = state.reviewing === true;
  return {
    id: ID,
    projectPath: PROJECT,
    issueNumber: 12,
    issueTitle: '로그인 오류',
    issueUrl: `https://github.com/${PROJECT}/issues/12`,
    defaultBranch: 'main',
    state: reviewing ? 'PR_REVIEWING' : 'MERGE_WAIT',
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
    waiting: !reviewing,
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
    reviewFixRounds: 1,
    mergeManual: true,
    waitReason: reviewing ? null : state.head === SHA ? 'CI·리뷰 통과 — 자동 병합 미구현, 사람 확인' : `다른 커밋이 들어옴(${state.head.slice(0, 7)})`,
    mergedAt: null,
    mergeSha: null,
    mergeKind: null,
    mergeAttemptSha: null,
    mergeAttemptAt: null,
    mergeWaitSince: NOW,
    mergeGate: null,
    mergeAttemptKind: null,
    prOpenedAt: new Date(STARTED + 1000 * 60_000).toISOString(),
  };
}

const MERGE_WAIT_GUIDE = '병합 대기에서는 「병합」 버튼 또는 피드백만 받습니다 — 고치게 하려면 내용을 적어 주세요.';

const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/** Serves the session on the overview and detail APIs; `state` can be changed between reloads. Returns the captured POST forms. */
async function fakeAgent(page: Page, state: FakeState) {
  const merges: Record<string, string>[] = [];
  const replies: Record<string, string>[] = [];
  // The review run as the overview reports it while PR_REVIEWING (stage REVIEW — the avatar stands on the review step).
  const running = () => (state.reviewing ? { model: 'sonnet', effort: 'medium', stage: 'REVIEW', startedAt: Date.now() - 20_000 } : null);
  await page.route(/\/api\/agent\/overview(\?|$)/, (route) => {
    const s = session(state);
    const run = running();
    return json(route, {
      enabled: true,
      busy: run !== null,
      busyIds: run !== null ? [ID] : [],
      concurrency: 2,
      slotIds: run !== null ? [ID] : [], // a review holds a slot
      prIds: run !== null ? [] : [ID], // like the server: only PR stages that hold no slot (CI_WAIT·MERGE_WAIT)
      prAutomation: true,
      activeIds: [ID],
      activeRefs: [`${PROJECT}#12`],
      running: run !== null ? { [ID]: run } : {},
      limit: { active: false, until: null, untilText: null, lastHitAt: null, message: null },
      activeId: ID,
      activeState: s.state,
      activeRef: `${PROJECT}#12`,
      nextRef: null,
      subscribers: 0,
      sessions: [{ ...s, ciDetail: null }], // the list carries no ci_detail (like the server)
    });
  });
  await page.route(new RegExp(`/api/agent/sessions/${ID}(\\?|$)`), (route) => {
    const after = Number(new URL(route.request().url()).searchParams.get('afterId') ?? '0');
    // While the third review runs its row does not exist yet and the session has not reached the last MERGE_WAIT.
    const events = state.reviewing ? EVENTS.filter((e) => e.id !== STATE_EVENTS.length) : EVENTS;
    return json(route, {
      session: session(state),
      events: events.filter((e) => e.id > after),
      busy: state.reviewing === true,
      running: running(),
      reviews: state.reviewing ? REVIEWS.slice(1) : REVIEWS,
    });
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

test('TC-047 병합 대기: 긴 스테퍼·PR 탭(CI·리뷰 기록), 「병합」은 보여 준 head SHA 를 보낸다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const { merges } = await fakeAgent(page, { mergeState: 'UNSTABLE', head: SHA, mergeReply: { ok: true, result: `${PROJECT}#12 병합을 시작합니다(abc1234 → develop).` } });
  const ui = await openScreen(page, `/agent#s=${ID}`);

  // Ten steps: … 푸시 · PR → CI → 리뷰 → 병합 확인 → 완료.
  const steps = ui.locator('#steps .stp');
  await expect(steps).toHaveCount(10);
  await expect(steps.nth(7).locator('.nm')).toHaveText('리뷰');
  await expect(steps.nth(7)).toHaveClass(/done/);
  await expect(steps.nth(8)).toHaveClass(/cur wait/);
  await expect(steps.nth(6).locator('.rnd')).toHaveText('2회차'); // one CI fix + one review fix
  await expect(steps.nth(7).locator('.rnd')).toHaveText('3회차'); // three reviews
  await expect(steps.nth(4).locator('.du')).toHaveText('12h 10m'); // REVIEW_WAIT 260 → 990 min
  await expect(steps.nth(6).locator('.du')).toHaveText('1h 16m'); // CI_WAIT 18 + 8 + 3 + 3, PR_FIXING 40 + 2 + 2 min
  await expect(steps.nth(7).locator('.du')).toHaveText('6m 00s'); // PR_REVIEWING 2 + 2 + 2 min
  // The runs' models sit on the step their name belongs to — not on 검증.
  await expect(steps.nth(7)).toHaveAttribute('title', /sonnet \/ medium/);
  await expect(steps.nth(6)).toHaveAttribute('title', /opus \/ high/);
  expect(await steps.nth(3).getAttribute('title')).toBeNull();
  await expect(ui.locator('#aQ')).toContainText('CI·리뷰 통과 — 자동 병합 미구현, 사람 확인');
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
  await expect(ui.locator('#prReason')).toContainText('CI·리뷰 통과');
  await expect(ui.locator('#prStale')).toHaveCount(0);
  await shot(page, testInfo, 'pr-tab');

  // The 「리뷰」 section: one block per round, the most recent first and open.
  const rounds = ui.locator('#prReviews .rvround');
  await expect(rounds).toHaveCount(3);
  const [r3, r2, r1] = [rounds.nth(0), rounds.nth(1), rounds.nth(2)];
  await expect(r3.locator('summary').first()).toContainText('리뷰 3회차');
  await expect(r3.locator('summary .badge')).toHaveText('통과');
  await expect(r3.locator('summary').first()).toContainText('/code-review · low');
  await expect(r3.locator('summary code')).toHaveText('abc1234');
  await expect(r3.locator('summary').first()).not.toContainText('앞 커밋'); // the review of the head shown on the merge button
  await expect(r3.locator('summary').first()).toContainText('지적 2건 · 병합을 막는 지적 0건 · 범위 밖 1건');
  await expect(r3.locator('.rvwhy')).toHaveText('범위 밖 지적 1건은 세지 않았습니다');
  await expect(r3.locator('.rvwhy')).not.toHaveClass(/callout/); // a note, not 「온전히 돌지 못함」
  // A finding outside the PR's files is not counted: last, dimmed, 「세지 않음」.
  const rows3 = r3.locator('.rvfindings tbody tr');
  await expect(rows3).toHaveCount(2);
  await expect(rows3.nth(0)).toContainText('src/A.java:2');
  await expect(rows3.nth(0).locator('.badge').first()).toHaveText('사소');
  await expect(rows3.nth(1)).toHaveClass(/out/);
  await expect(rows3.nth(1)).toContainText('src/Median.java:3');
  await expect(rows3.nth(1).locator('td').last()).toHaveText('세지 않음');
  await expect(r3.locator('.rvraw pre')).toBeHidden(); // the raw output is folded
  await shot(page, testInfo, 'review-pass');

  // The round with findings: blocking ones first, how each was handled, the fix session's rebuttal, the raw output.
  await r2.locator('summary').first().click();
  await expect(r2.locator('summary .badge')).toHaveText('지적 있음');
  await expect(r2.locator('summary').first()).toContainText('/code-review · medium');
  await expect(r2.locator('summary').first()).toContainText('앞 커밋');
  const rows2 = r2.locator('.rvfindings tbody tr');
  await expect(rows2).toHaveCount(3);
  await expect(rows2.nth(0).locator('.badge').first()).toHaveText('중요');
  await expect(rows2.nth(0).locator('.rvwhere')).toHaveText(`${LONG_PATH}:128`);
  await expect(rows2.nth(0).locator('td').last()).toHaveText('고침');
  await expect(rows2.nth(1).locator('td').last()).toHaveText('반박');
  await expect(rows2.nth(2).locator('.badge').first()).toHaveText('기존 버그');
  await expect(rows2.nth(2).locator('.rvwhere')).toHaveText('docs/guide.md'); // no line
  await expect(rows2.nth(2).locator('.rvsrc')).toHaveText('맞춤 규칙');
  // Model-written text is shown as text: the markup stays visible as characters and nothing of it becomes an element.
  await expect(rows2.nth(0).locator('.rvsum')).toHaveText(`합계가 음수가 된다 ${XSS}`);
  await expect(rows2.nth(0).locator('.rvscn')).toContainText('<script>window.__pwned=1</script>');
  await expect(rows2.nth(1).locator('.rvwhere')).toHaveText('"><svg onload="window.__pwned=1">.java:7');
  await expect(r2.locator('.rvrebut pre')).toContainText(`null 은 호출하는 쪽이 거른다 ${XSS}`);
  await r2.locator('.rvraw summary').click();
  await expect(r2.locator('.rvraw pre')).toContainText('<img src=x onerror=');
  await shot(page, testInfo, 'review-findings');

  // A round that did not run completely: no verdict, the reason as a warning.
  await r1.locator('summary').first().click();
  await expect(r1.locator('summary .badge')).toHaveText('판정 없음');
  await expect(r1.locator('summary').first()).toContainText('내장 리뷰어 · low');
  await expect(r1.locator('.rvwhy')).toHaveClass(/callout warn/);
  await expect(r1.locator('.rvwhy')).toContainText('온전히 돌지 못함 — 리뷰가 이 PR 범위의 diff 를 읽지 않았습니다');
  await expect(r1.locator('.rvfindings')).toHaveCount(0);
  await expect(ui.locator('#prReviews').locator('img, script, svg, a, iframe')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: unknown }).__pwned)).toBeUndefined();
  await shot(page, testInfo, 'review-incomplete');

  // The Diff tab says which commit the diff is for — the same SHA as the 「병합」 button.
  await ui.locator('.tab[data-p="diff"]').click();
  await expect(ui.locator('#diffHead')).toContainText('head abc1234 기준');
  await expect(ui.locator('#diffHead')).toHaveAttribute('title', SHA);
  await expect(ui.locator('#diff details.df')).toHaveCount(1);
  await expect(ui.locator('#diffMissing')).toHaveCount(0);
  await shot(page, testInfo, 'diff-head');

  // Ten steps (with step times and 「n회차」 twice) and the PR tab — a long unbreakable check name, every review round
  // open with a long path and a 90-character word — at 390px: no horizontal page scroll.
  await ui.locator('.tab[data-p="pr"]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(ui.locator('#prChecks')).toBeVisible();
  await expect(rows2.nth(0).locator('.rvwhere')).toBeVisible(); // the rounds opened above stay open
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
  await expect(ui.locator('#prCi')).toHaveText('이 커밋의 CI 결과 없음 · CI 수정 1회');
  await expect(ui.locator('#prStale')).toContainText('앞 커밋(abc1234)');
  await expect(ui.locator('#prChecks')).toHaveCount(0);
  await expect(ui.locator('#prMergeState')).toHaveCount(0); // the merge state was read for the previous commit too
  await expect(ui.locator('#dCommit')).toHaveText('커밋 ddddddd');
  // No review is of the new head either: every round says so (the passed one was for abc1234, not for what 「병합」 would merge).
  await expect(ui.locator('#prReviews .rvround').first().locator('summary').first()).toContainText('앞 커밋');
  await expect(ui.locator('#prReviews .rvround summary', { hasText: '앞 커밋' })).toHaveCount(3);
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

test('TC-051 PR 리뷰 중: 리뷰 칸이 지금 칸(도는 회차·아바타), 「PR」 탭은 앞 회차 기록과 도는 중 안내', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await fakeAgent(page, { mergeState: 'UNSTABLE', head: SHA, mergeReply: { ok: false, result: '' }, reviewing: true });
  const ui = await openScreen(page, `/agent#s=${ID}`);

  await expect(ui.locator('#dState')).toHaveText('PR 리뷰 중');
  const steps = ui.locator('#steps .stp');
  await expect(steps).toHaveCount(10);
  await expect(steps.nth(7)).toHaveClass(/cur/);
  await expect(steps.nth(7)).not.toHaveClass(/wait/);
  await expect(steps.nth(6)).toHaveClass(/done/);
  // Two rows exist; the third round is read from the run's name in the activity log.
  await expect(steps.nth(7).locator('.rnd')).toHaveText('3회차');
  // The avatar runs on the review step with the review model (stage REVIEW), not on 검증.
  await expect(ui.locator('#rider')).toHaveClass(/run/);
  await expect(ui.locator('#rider')).toHaveClass(/m-sonnet/);
  await expect(ui.locator('#rider')).toHaveAttribute('title', /sonnet \/ medium — 리뷰 · PR 리뷰 실행 중/);
  const [rider, node, verify] = await Promise.all([ui.locator('#rider').boundingBox(), steps.nth(7).boundingBox(), steps.nth(3).boundingBox()]);
  const center = rider!.x + rider!.width / 2;
  expect(center).toBeGreaterThan(node!.x);
  expect(center).toBeLessThan(node!.x + node!.width * 1.5); // between the review node and the next one
  expect(center).toBeGreaterThan(verify!.x + verify!.width);
  // Working, not waiting: no merge button, no feedback box; 「중단」 stays.
  await expect(ui.locator('#aQ')).toContainText('PR 리뷰 중');
  await expect(ui.locator('#btnMerge')).toHaveCount(0);
  await expect(ui.locator('#fbIn')).toHaveCount(0);
  await expect(ui.locator('#btnAbort')).toBeEnabled();
  await shot(page, testInfo, 'reviewing');

  await ui.locator('.tab[data-p="pr"]').click();
  await expect(ui.locator('#prReviewRunning')).toContainText('새 회차를 리뷰하는 중');
  await expect(ui.locator('#prReviews .rvround')).toHaveCount(2);
  await expect(ui.locator('#prReviews .rvround').first().locator('summary').first()).toContainText('리뷰 2회차');
  await expect(ui.locator('#prReason')).toHaveCount(0); // the reason belongs to merge wait
  await expect(ui.locator('#cntPr')).toHaveText('2회'); // automatic PR fixes: one CI fix + one review fix — the same number as the CI step
  await shot(page, testInfo, 'reviewing-pr-tab');

  // 「중단」 during a review says what stays (PR and branch) — the same wording as the other PR-stage states.
  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.dismiss();
  });
  await ui.locator('#btnAbort').click();
  await expect.poll(() => asked).toContain('PR 과 브랜치는 그대로 남고');
  expect(errors).toEqual([]);
});

test('TC-049 이슈 자동화: PR 뒤 자동화·숫자 칸(범위 밖은 거부)·리뷰 수준과 수정 상한, 프로젝트 병합 방식', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  let ui = await openScreen(page, '/settings#s=automation');
  try {
    const pr = ui.locator('#autoPrChk');
    await expect(pr).toBeEnabled();
    await expect(pr).not.toBeChecked();
    await expect(ui.locator('#autoCiTimeout')).toHaveValue('60');
    await expect(ui.locator('#autoCiFixMax')).toHaveValue('2');
    await expect(ui.locator('#autoDeleteBranchChk')).toBeChecked();
    // The review defaults (3.6.0): level low, two fix rounds.
    await expect(ui.locator('#autoReviewLevel')).toHaveValue('low');
    await expect(ui.locator('#autoReviewFixMax')).toHaveValue('2');
    await expect(ui.locator('#autoReviewLevelNote')).toContainText('바뀐 줄의 버그만');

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

  // Review level and review fix limit (3.6.0) on a page-level fake API: what the screen sends and how it shows the answer.
  const auto = {
    autoDesign: false,
    autoReview: false,
    verifyEnabled: true,
    reviewerEnabled: true,
    prAutomation: true,
    createPr: true,
    ciTimeoutMin: 60,
    ciFixMax: 2,
    deleteBranch: true,
    reviewLevel: 'low',
    reviewFixMax: 2,
    autoMerge: 'observe',
    mergeDailyCap: 10,
    maxDiffLines: 500,
    maxDiffFiles: 30,
    riskPaths: '',
    riskPathsBuiltin: [],
    mergePaused: [],
    autoMergeNote: null,
  };
  const saved: Record<string, string>[] = [];
  await page.route(/\/api\/issue-automation(\?|$)/, (route) => {
    if (route.request().method() !== 'POST') return json(route, auto);
    const form = Object.fromEntries(new URLSearchParams(route.request().postData() ?? ''));
    saved.push(form);
    if (form.which === 'reviewLevel') auto.reviewLevel = form.value ?? '';
    if (form.which === 'reviewFixMax') auto.reviewFixMax = Number(form.value);
    return json(route, { ok: true, result: form.which === 'reviewLevel' ? `리뷰 수준 ${form.value}` : `리뷰 수정 반복 상한 ${form.value}회` });
  });
  ui = await reloadScreen(page);
  const level = ui.locator('#autoReviewLevel');
  await expect(level).toBeEnabled();
  await expect(level).toHaveValue('low');
  await expect(level.locator('option')).toHaveText(['끔', 'low', 'medium']);
  // A typed but unsaved number survives choosing a level (the level is saved at once, like the toggles).
  await ui.locator('#autoReviewFixMax').fill('6');
  await level.selectOption('medium');
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toEqual({ which: 'reviewLevel', value: 'medium' });
  await expect(page.locator('.toast.ok', { hasText: '리뷰 수준 medium' })).toBeVisible();
  await expect(level).toHaveValue('medium');
  await expect(ui.locator('#autoReviewLevelNote')).toContainText('CLAUDE.md 규칙');
  await expect(ui.locator('#autoReviewFixMax')).toHaveValue('6');
  // Out of range (0–5): not sent, the value stays to be corrected.
  await ui.locator('#autoNumSave').click();
  await expect(page.locator('.toast.err', { hasText: '0~5회' })).toBeVisible();
  expect(saved).toHaveLength(1);
  await expect(ui.locator('#autoReviewFixMax')).toHaveValue('6');
  // Only the changed number is sent; Enter in the number field saves.
  await ui.locator('#autoReviewFixMax').fill('0');
  await ui.locator('#autoReviewFixMax').press('Enter');
  await expect.poll(() => saved.length).toBe(2);
  expect(saved[1]).toEqual({ which: 'reviewFixMax', value: '0' });
  await expect(page.locator('.toast.ok', { hasText: '리뷰 수정 반복 상한 0회' })).toBeVisible();
  await expect(ui.locator('#autoReviewFixMax')).toHaveValue('0');
  await level.selectOption('off');
  await expect.poll(() => saved.length).toBe(3);
  expect(saved[2]).toEqual({ which: 'reviewLevel', value: 'off' });
  await expect(ui.locator('#autoReviewLevelNote')).toContainText('리뷰 없이 병합 대기');
  await shot(page, testInfo, 'review-settings');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(level).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, testInfo, 'review-settings-narrow');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.unroute(/\/api\/issue-automation(\?|$)/);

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
      autoMergeDeploy: false,
      devBranchSaved: false,
      deployGuessed: true,
    });
  });
  ui = await openScreen(page, '/settings#s=projects');
  await ui.locator('#projList .chip', { hasText: PROJECT }).locator('a.gear').click(); // like TC-046
  const panel = ui.locator('#projSettings');
  await expect(panel).toBeVisible();
  // Wait for the loaded settings (「지금 main」): the select shows 'auto' before the answer too, and an answer that
  // arrives after selectOption would put it back to 'auto'.
  await expect(panel).toContainText('지금 main');
  await expect(panel.locator('#psMerge')).toHaveValue('auto');
  await panel.locator('#psMerge').selectOption('squash');
  await panel.locator('#psSave').click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toMatchObject({ path: PROJECT, mergeMethod: 'squash' });
  await expect(panel.locator('#psMerge')).toHaveValue('squash');
  await shot(page, testInfo, 'merge-method');
  expect(errors).toEqual([]);
});

test('TC-050 설정: 에이전트의 「리뷰」 모델 줄, 스킬의 「PR 리뷰 규칙」 단계는 고른 스킬만', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  // Page-level fake APIs: what the screen shows and sends (the app's settings and skills never change).
  const models = { designModel: 'opus', designEffort: 'high', devModel: 'sonnet', devEffort: 'high', verifyModel: 'sonnet', verifyEffort: 'medium', reviewModel: 'sonnet', reviewEffort: 'medium' };
  const modelPosts: Record<string, string>[] = [];
  let modelReads = 0;
  await page.route(/\/api\/agent-models(\?|$)/, (route) => {
    if (route.request().method() === 'POST') {
      const form = Object.fromEntries(new URLSearchParams(route.request().postData() ?? ''));
      modelPosts.push(form);
      Object.assign(models, form);
      return json(route, { result: '모델 설정을 저장했습니다.' });
    }
    modelReads += 1;
    return json(route, { ...models, models: ['fable', 'opus', 'sonnet', 'haiku'], efforts: ['low', 'medium', 'high'], fallback: 'opus', subagents: true, teams: true });
  });
  let ui = await openScreen(page, '/settings#s=agent');
  await expect(ui.locator('#modelHint')).toContainText('리뷰 sonnet/medium');
  const row = ui.locator('.models .mrow', { hasText: 'PR 리뷰' });
  await expect(row.locator('#reviewModel')).toHaveValue('sonnet');
  await expect(row.locator('#reviewEffort')).toHaveValue('medium');
  // Saving without touching the review row must not send the review fields: the value shown is the server's
  // derived one (it follows the test model until set), and sending it back would pin it.
  await ui.locator('#modelSaveBtn').click();
  await expect.poll(() => modelPosts.length).toBe(1);
  expect(Object.keys(modelPosts[0] ?? {}).filter((k) => k.startsWith('review'))).toEqual([]);
  // The card reads the settings again after a save and that read replaces the edit state: pick only once it is back
  // (the button is enabled again and the re-read has been answered).
  await expect.poll(() => modelReads).toBeGreaterThanOrEqual(2);
  await expect(ui.locator('#modelSaveBtn')).toBeEnabled();
  await expect(row.locator('#reviewModel')).toHaveValue('sonnet');
  await row.locator('#reviewModel').selectOption('haiku');
  await row.locator('#reviewEffort').selectOption('low');
  await ui.locator('#modelSaveBtn').click();
  await expect.poll(() => modelPosts.length).toBe(2);
  expect(modelPosts[1]).toMatchObject({ verifyModel: 'sonnet', verifyEffort: 'medium', reviewModel: 'haiku', reviewEffort: 'low' });
  await expect(ui.locator('#modelHint')).toContainText('리뷰 haiku/low');
  await expect(ui.locator('#modelHint')).toContainText('테스트 sonnet/medium'); // the review model is its own setting
  await shot(page, testInfo, 'review-model');

  // Skills: 「전 단계」 is every stage but review; the review stage is a badge of its own and is never implied.
  const GENERAL = ['analyze', 'fix', 'verify', 'research', 'maintain', 'workspace'];
  const skill = (name: string, stages: string[]) => ({ name, description: `${name} 설명`, body: '- 지침', stages, enabled: true, chars: 4, updatedAt: new Date().toISOString() });
  const skillPosts: Record<string, string>[] = [];
  await page.route(/\/api\/skills(\?|$)/, (route) => {
    if (route.request().method() === 'POST') {
      skillPosts.push(Object.fromEntries(new URLSearchParams(route.request().postData() ?? '')));
      return json(route, { ok: true, result: '스킬을 저장했습니다.' });
    }
    return json(route, {
      stages: [...GENERAL, 'review'],
      skills: [skill('everywhere', GENERAL), skill('everywhere-and-review', [...GENERAL, 'review']), skill('review-rules', ['review']), skill('fix-only', ['fix'])],
    });
  });
  ui = await openScreen(page, '/settings#s=skills');
  const item = (name: string) => ui.locator('#skillList .it', { has: ui.locator('b', { hasText: new RegExp(`^${name}$`) }) });
  await expect(item('everywhere').locator('.badge')).toHaveText(['전 단계']);
  await expect(item('everywhere-and-review').locator('.badge')).toHaveText(['전 단계', 'PR 리뷰 규칙']);
  await expect(item('review-rules').locator('.badge')).toHaveText(['PR 리뷰 규칙']);
  await expect(item('fix-only').locator('.badge')).toHaveText(['코드 수정']);
  const stage = (key: string) => ui.locator(`#sfStages input[value="${key}"]`);
  // 「전 단계」 opens with the six general boxes on and review off. Turning review on and saving must keep the six
  // (opening it all-off made 「review only」 out of 「add review」 — the skill silently left every other stage).
  await item('everywhere').getByRole('button', { name: '수정' }).click();
  await expect(ui.locator('#sfStages label')).toHaveCount(7);
  await expect(ui.locator('#sfStages label').last()).toContainText('PR 리뷰 규칙');
  await expect(ui.locator('#sfStages input:checked')).toHaveCount(6);
  await expect(stage('review')).not.toBeChecked();
  await expect(ui.locator('#skillForm')).toContainText('켠 스킬만 PR 리뷰의 맞춤 규칙이 됩니다');
  await stage('review').check();
  await ui.locator('#skillForm').getByRole('button', { name: '저장' }).click();
  await expect.poll(() => skillPosts.length).toBe(1);
  expect(skillPosts[0]?.stages.split(',').sort()).toEqual([...GENERAL, 'review'].sort());
  // 「전 단계」 + review opens with every box on: saving it unchanged must not drop either part.
  await item('everywhere-and-review').getByRole('button', { name: '수정' }).click();
  await expect(ui.locator('#sfStages input:checked')).toHaveCount(7);
  await ui.locator('#skillForm').getByRole('button', { name: '저장' }).click();
  await expect.poll(() => skillPosts.length).toBe(2);
  expect(skillPosts[1]?.stages.split(',').sort()).toEqual([...GENERAL, 'review'].sort());
  // A review-only skill: only the review box.
  await item('review-rules').getByRole('button', { name: '수정' }).click();
  await expect(stage('review')).toBeChecked();
  await expect(ui.locator('#sfStages input:checked')).toHaveCount(1);
  await shot(page, testInfo, 'review-stage');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(ui.locator('#sfStages')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, testInfo, 'review-stage-narrow');
  expect(errors).toEqual([]);
});
