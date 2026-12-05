import { afterEach, describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';

import { type AgentStep, DESIGN, type Harness, harness, type HarnessOptions, issue, result, SHA1, SUMMARY } from './support/issue-harness.ts';

/**
 * PR 뒤 자동화(3.5.0) 상태 기계 시험: PR 올리기 → CI_WAIT → CI 판정 → PR_FIXING / MERGE_WAIT → 병합 → DONE.
 * 가짜 GitHub 의 PR 상태는 가짜 git 의 푸시가 head 를 옮기고, 시험이 `setPr` 로 체크·병합 상태를 바꾼다.
 */

const PASS = result('## 판정\nPASS\n## 근거\n- 요구 사항을 충족한다');

let open: Harness[] = [];

function setup(options: HarnessOptions = {}, issues = [issue(1)]): Harness {
  const h = harness(options);
  h.github.add('acme/shop', issues);
  h.automation.setPrAutomation(true);
  open.push(h);
  return h;
}

afterEach(() => {
  for (const h of open) {
    h.close();
  }
  open = [];
});

function states(h: Harness, sessionId = 1): string[] {
  return h.eventsOf(sessionId)
    .filter((e) => e.kind === 'STATE')
    .map((e) => e.message ?? '');
}

function lastSent(h: Harness): string {
  return h.sent.at(-1)?.text ?? '';
}

/** 설계 → 수정 → 검증 → 리뷰 확인(REVIEW_WAIT)까지. */
async function toReviewWait(h: Harness, id = 1): Promise<void> {
  h.agent.script.push(result(DESIGN));
  await h.service.scan();
  await h.settle();
  h.agent.script.push(result(SUMMARY), PASS);
  h.service.injectReply('진행', id);
  await h.settle();
  expect(h.session(id).state).toBe('REVIEW_WAIT');
}

/**
 * 설계 → 수정 → 검증 → 리뷰 확인 「진행」 → 푸시 → PR → CI_WAIT.
 * `next`: CI_WAIT 로 칸이 비면 바로 시작되는 다음 이슈가 쓸 에이전트 답(보통 다음 이슈의 설계안) — 없으면 다음 이슈가 없어야 한다.
 */
async function toCiWait(h: Harness, id = 1, next: readonly AgentStep[] = []): Promise<void> {
  await toReviewWait(h, id);
  h.agent.script.push(...next);
  h.service.injectReply('진행', id);
  await h.settle();
  expect(h.session(id).state).toBe('CI_WAIT');
}

describe('PR 뒤 자동화: PR 올리기(S8)', () => {
  test('켜면 일반 PR 을 올리고 작업트리를 남긴 채 CI_WAIT 로 간다', async () => {
    const h = setup();
    await toCiWait(h);
    const s = h.session(1);
    expect(s).toMatchObject({
      prAutomation: true,
      prNumber: 1,
      prUrl: 'https://github.com/acme/shop/pull/1',
      headSha: SHA1,
      commitSha: SHA1,
      ciState: 'pending',
      ciFixRounds: 0,
      mergeManual: false,
    });
    expect(JSON.parse(s.pushedShas)).toEqual([SHA1]);
    expect(s.ciSince).not.toBeNull();
    expect(h.github.pulls[0]).toMatchObject({ head: 'fix/1', base: 'develop', title: 'fix: 로그인 오류 수정', draft: false });
    expect(h.github.pulls[0]!.description).toContain('CI 를 확인한 뒤 병합 대기로 알립니다');
    expect(existsSync(h.git.sessionDir('acme/shop', 1))).toBe(true); // 작업트리를 DONE 까지 둔다
    expect(states(h).slice(-2)).toEqual(['REVIEW_WAIT → PUSHING', 'PUSHING → CI_WAIT']);
    expect(lastSent(h)).toStartWith('[이슈] PR 올림 acme/shop#1 — 이슈 1\nPR: https://github.com/acme/shop/pull/1 (head abc1234 → develop)');
    expect(h.notifications.recent()[0]!.level).toBe('info');
    // 푸시 기록·코멘트는 짧은 SHA
    expect(h.log(1)).toContain('GIT 푸시 완료 abc1234 → origin/fix/1');
    expect(h.github.comments[0]!.body).toContain('`fix/1` (abc1234)');
  });

  test('CI_WAIT 는 칸을 차지하지 않는다 — 동시 1건이어도 다음 이슈를 바로 시작한다', async () => {
    const h = setup({}, [issue(1), issue(2)]);
    h.agent.script.push(result(DESIGN));
    await h.service.scan();
    await h.settle();
    expect(h.session(2).state).toBe('NEW');
    h.agent.script.push(result(SUMMARY), PASS);
    h.service.injectReply('진행', 1);
    await h.settle();
    h.agent.script.push(result(DESIGN)); // #2 의 분석
    h.service.injectReply('진행', 1);
    await h.settle();
    expect(h.session(1).state).toBe('CI_WAIT');
    expect(h.session(2).state).toBe('DESIGN_WAIT');
    expect(h.service.slotIds()).toEqual([2]);
    expect(h.service.prIds()).toEqual([1]);
    const status = h.service.statusText();
    expect(status).toStartWith('진행 중 1/1건 · PR 진행 1건\n');
    expect(status).toContain('상태: CI_WAIT · 피드백 0회 · 브랜치 fix/1 · PR #1');
  });

  test('끄면(기본) 지금처럼 Draft PR → DONE, PR 번호는 남긴다', async () => {
    const h = setup();
    h.automation.setPrAutomation(false);
    await toReviewWait(h);
    h.service.injectReply('진행', 1);
    await h.settle();
    expect(h.session(1)).toMatchObject({ state: 'DONE', prAutomation: false, prNumber: 1, headSha: null });
    expect(h.github.pulls[0]).toMatchObject({ title: 'Draft: fix: 로그인 오류 수정', draft: true });
    expect(existsSync(h.git.sessionDir('acme/shop', 1))).toBe(false);
    expect(h.service.statusText()).toStartWith('진행 중인 이슈: 없음');
  });

  test('ISSUE_CREATE_PR=false 면 설정이 켜져 있어도 적용하지 않는다', async () => {
    const h = setup({ env: { ISSUE_CREATE_PR: 'false' } });
    await toReviewWait(h);
    h.service.injectReply('진행', 1);
    await h.settle();
    expect(h.session(1)).toMatchObject({ state: 'DONE', prAutomation: false });
    expect(h.service.prAutomationOn()).toBe(false);
    expect(h.github.pulls).toEqual([]);
  });

  test('자동화 세션의 PR 만들기가 실패하면 지금처럼 DONE, 자동화는 끈다', async () => {
    const h = setup();
    h.github.failing.set('openPullRequest', new Error('422 A pull request already exists'));
    await toReviewWait(h);
    h.service.injectReply('진행', 1);
    await h.settle();
    expect(h.session(1)).toMatchObject({ state: 'DONE', prAutomation: false, prNumber: null });
    expect(lastSent(h)).toContain('⚠️ PR 생성 실패: 422 A pull request already exists');
  });

  test('Diff: head 가 있으면 범위 diff, 없으면 커밋 하나', async () => {
    const h = setup();
    await toCiWait(h);
    expect(await h.service.diffFor(1, 1000)).toBe(`range develop...abc1234\n${h.git.diffText}`);
    h.git.failing.set('rangeDiff', new Error('bad object'));
    expect(await h.service.diffFor(1, 1000)).toBe(`commit ${SHA1}\n${h.git.diffText}`);
  });
});

describe('PR 전 대기의 「병합」(S8 — 병합 대기 처리가 생기기 전에도 피드백으로 읽지 않는다)', () => {
  test('리뷰 확인에서 「병합」은 피드백(추가 수정)이 아니다 — 안내만 하고 그대로 기다린다', async () => {
    const h = setup();
    await toReviewWait(h);
    const runs = h.agent.requests.length;
    h.service.injectReply('병합', 1);
    await h.settle();
    expect(h.agent.requests).toHaveLength(runs);
    expect(h.session(1)).toMatchObject({ state: 'REVIEW_WAIT', feedbackRounds: 0 });
    expect(lastSent(h)).toContain('acme/shop#1 는 아직 PR 전(REVIEW_WAIT)이라 병합할 수 없습니다');
  });

  test('메신저의 「merge」도 설계 확인에서 재설계로 읽지 않는다. 「피드백: 병합」은 피드백이다', async () => {
    const h = setup();
    h.agent.script.push(result(DESIGN));
    await h.service.scan();
    await h.settle();
    const runs = h.agent.requests.length;
    expect(h.service.deliverReply('merge')).toBe('DELIVERED');
    await h.settle();
    expect(h.agent.requests).toHaveLength(runs);
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    h.agent.script.push(result(DESIGN));
    expect(h.service.deliverReply('피드백: 병합')).toBe('DELIVERED');
    await h.settle();
    expect(h.agent.requests).toHaveLength(runs + 1);
    expect(h.session(1)).toMatchObject({ state: 'DESIGN_WAIT', feedbackRounds: 1 });
  });
});
