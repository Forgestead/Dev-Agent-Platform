import { afterEach, describe, expect, test } from 'bun:test';
import { existsSync, rmSync } from 'node:fs';

import { reasonCheckError, reasonHeadBehind } from '../src/issue/texts.ts';
import { type AgentStep, ciRun, DESIGN, fakeSha, type Harness, harness, type HarnessOptions, issue, result, SHA1, SUMMARY } from './support/issue-harness.ts';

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

/** 한 번 확인하고 다 끝나기를 기다린다. */
async function check(h: Harness): Promise<void> {
  h.service.checkPrs();
  await h.settle();
}

/** 조건이 맞을 때까지 잠깐씩 기다린다(작업 줄을 다 기다리지 않는 시험 — 붙잡아 둔 작업이 있을 때). */
async function until(cond: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (cond()) {
      return;
    }
    await new Promise((r) => setTimeout(r, 2));
  }
  throw new Error(`기다림 초과: ${what}`);
}

describe('PR 확인(S9)', () => {
  test('CI 통과 → 병합 대기(리뷰 미구현, 사람 확인) — 대기 세대·SHA·기준 브랜치가 알림에 실린다', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    const s = h.session(1);
    expect(s).toMatchObject({ state: 'MERGE_WAIT', ciState: 'success', waitReason: 'CI 통과 — 리뷰 미구현, 사람 확인', mergeManual: true });
    const sent = h.sent.at(-1)!;
    expect(sent.text.split('\n')[0]).toBe('[이슈] 병합 대기 acme/shop#1: CI 통과 — 리뷰 미구현, 사람 확인');
    expect(sent.text).toContain('CI: 통과 1');
    expect(sent.wait).toMatchObject({ sessionId: 1, state: 'MERGE_WAIT', sha: SHA1, base: 'develop', blocked: false });
    expect(sent.wait!.generation).toBeGreaterThan(2); // 설계·리뷰 대기 다음 세대
    expect(h.notifications.recent()[0]!.level).toBe('wait');
    const detail = JSON.parse(s.ciDetail!);
    expect(detail).toMatchObject({ headSha: SHA1, mergeState: 'CLEAN' });
    // 가짜 git 에 워크플로가 없어 「CI 없음」으로 읽혀도, 생긴 체크가 통과면 success 다
    expect(detail.presence).toEqual({ kind: 'none', names: [] });
    expect(detail.checks).toEqual([{ name: 'test', outcome: 'pass', status: 'SUCCESS', required: false, url: 'https://github.com/acme/shop/actions/runs/1/job/4' }]);
  });

  test('진행 중이면 머문다 — 같은 결과로는 다시 쓰지 않는다(updated_at 그대로)', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', null)] });
    await check(h);
    const first = h.session(1);
    expect(first).toMatchObject({ state: 'CI_WAIT', ciState: 'pending' });
    await check(h);
    expect(h.session(1).updatedAt.getTime()).toBe(first.updatedAt.getTime());
  });

  test('CI 시간 상한: 진행 중인 채 상한을 넘으면 병합 대기', async () => {
    const h = setup();
    h.automation.setCiTimeoutMin(30);
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', null)] });
    h.clock.now += 31 * 60_000;
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', ciState: 'timeout', waitReason: 'CI 시간 초과(30분)' });
  });

  test('필수 체크가 있으면 그것만 기다리고, 「CI 있음」 판정은 head 마다 한 번', async () => {
    const h = setup();
    h.github.required = ['build'];
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('lint', 'FAILURE')] }); // 필수가 아니다
    await check(h);
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'CI_WAIT', ciState: 'pending' });
    expect(JSON.parse(h.session(1).ciDetail!).presence).toEqual({ kind: 'required', names: ['build'] });
    expect(h.github.calls.filter((c) => c.startsWith('requiredChecks'))).toHaveLength(1);
    h.github.setPr(1, { checks: [ciRun('lint', 'FAILURE'), ciRun('build', 'SUCCESS')] });
    await check(h);
    expect(h.session(1).state).toBe('MERGE_WAIT');
  });

  test('CI 가 있는데(워크플로) 체크가 10분 안에 안 생기면 사람에게', async () => {
    const h = setup();
    h.git.workflowFiles = [{ path: '.github/workflows/ci.yml', text: 'on: pull_request\njobs: {}' }];
    await toCiWait(h);
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'CI_WAIT', ciState: 'pending' });
    expect(JSON.parse(h.session(1).ciDetail!).presence).toEqual({ kind: 'workflow', names: ['.github/workflows/ci.yml'] });
    h.clock.now += 11 * 60_000;
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', ciState: 'no_run', waitReason: 'CI 가 돌지 않음(10분 안에 체크가 생기지 않음)' });
  });

  test('CI 가 없고 검사 명령도 없으면 2분 유예 뒤 「기계로 확인할 수 없음」', async () => {
    const h = setup();
    await toCiWait(h);
    await check(h);
    expect(h.session(1).state).toBe('CI_WAIT'); // 2분 유예
    h.clock.now += 3 * 60_000;
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', ciState: 'none', waitReason: '기계로 확인할 수 없음(CI 도 검사 명령도 없음)' });
  });

  test('CI 실패: 로그 끝을 모아 두고 수정 차례를 기다린다, 상한이 0 이면 바로 사람에게', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.logs.set(4, 'Error: expected 1 got 2');
    h.github.setPr(1, { checks: [ciRun('test', 'FAILURE')] });
    // 한도 동안에는 칸이 있어도 수정을 시작하지 않는다 — CI_WAIT(failure)에 머문다(S11 뒤에도 이 시험이 그대로 맞게)
    h.usage.limited = true;
    await check(h);
    const s = h.session(1);
    expect(s).toMatchObject({ state: 'CI_WAIT', ciState: 'failure' });
    expect(JSON.parse(s.ciDetail!).failure).toEqual({ names: ['test'], logs: [{ name: 'test', tail: 'Error: expected 1 got 2', url: 'https://github.com/acme/shop/actions/runs/1/job/4' }] });
    // 칸을 기다리는 동안의 1분 확인은 같은 head·같은 실패면 로그를 다시 받지 않는다
    await check(h);
    expect(h.github.calls.filter((c) => c.startsWith('jobLogTail'))).toHaveLength(1);
    expect(h.session(1).updatedAt.getTime()).toBe(s.updatedAt.getTime());

    const h2 = setup();
    h2.automation.setCiFixMax(0);
    await toCiWait(h2);
    h2.github.setPr(1, { checks: [ciRun('test', 'FAILURE')] });
    await check(h2);
    expect(h2.session(1)).toMatchObject({ state: 'MERGE_WAIT', waitReason: 'CI 실패 — 자동 수정 0회를 다 씀' });
  });

  test('충돌(DIRTY)은 CI 보다 먼저 사람에게, 규칙이 막으면(BLOCKED) 병합 버튼 없음', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { mergeStateStatus: 'DIRTY', checks: [ciRun('test', null)] });
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', waitReason: '충돌 — 기준 브랜치와 겹칩니다. GitHub 에서 풀어 주세요(봇의 충돌 해결은 다음 판)' });
    expect(lastSent(h)).toContain('봇이 기준 브랜치를 합쳐 주지 않습니다');

    const h2 = setup();
    await toCiWait(h2);
    h2.github.setPr(1, { mergeStateStatus: 'BLOCKED', checks: [ciRun('test', 'SUCCESS')] });
    await check(h2);
    expect(h2.sent.at(-1)!.wait).toMatchObject({ blocked: true });
    expect(lastSent(h2)).toContain('GitHub 에서 직접 병합하세요');
  });

  test('다른 사람의 커밋: head 를 그 SHA 로 바꾸고 병합 대기, 푸시 목록에는 넣지 않는다 — CI 기록은 새 head 의 것(I2)', async () => {
    const h = setup();
    await toCiWait(h);
    const other = 'b'.repeat(40);
    h.github.setPr(1, { headRefOid: other, checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    const s = h.session(1);
    expect(s).toMatchObject({ state: 'MERGE_WAIT', headSha: other, ciState: null, waitReason: '다른 커밋이 들어옴(bbbbbbb) — 받아들일지 정해 주세요' });
    expect(JSON.parse(s.pushedShas)).toEqual([SHA1]);
    expect(h.sent.at(-1)!.wait).toMatchObject({ sha: other });
    const d = JSON.parse(s.ciDetail!);
    expect(d).toMatchObject({ headSha: other, presence: null, local: null, failure: null });
    expect(d.checks.map((c: { name: string; outcome: string }) => `${c.name}:${c.outcome}`)).toEqual(['test:pass']);
    expect(lastSent(h)).toContain('CI: 통과 1');
    // 병합 대기에서 같은 head 를 다시 봐도 다시 들어가지 않는다
    const gen = h.sent.at(-1)!.wait!.generation;
    h.clock.now += 11 * 60_000;
    await check(h);
    expect(h.sent.filter((x) => x.wait?.state === 'MERGE_WAIT').at(-1)!.wait!.generation).toBe(gen);
  });

  test('병합 대기에 다른 커밋이 또 들어오면 같은 상태로 다시 들어가 세대를 올린다 — 앞 head 의 체크를 보이지 않는다(I2)', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    const gen = h.sent.at(-1)!.wait!.generation;
    const other = 'e'.repeat(40);
    h.github.setPr(1, { headRefOid: other, checks: [ciRun('test', null)] });
    h.clock.now += 11 * 60_000;
    await check(h);
    const s = h.session(1);
    expect(s).toMatchObject({ state: 'MERGE_WAIT', headSha: other, waitReason: '다른 커밋이 들어옴(eeeeeee) — 받아들일지 정해 주세요' });
    expect(states(h).at(-1)).toBe('MERGE_WAIT → MERGE_WAIT');
    expect(h.sent.at(-1)!.wait).toMatchObject({ sha: other });
    expect(h.sent.at(-1)!.wait!.generation).toBe(gen + 1);
    expect(JSON.parse(s.ciDetail!)).toMatchObject({ headSha: other, presence: null });
    expect(lastSent(h)).toContain('CI: 진행 중 1');
  });

  test('병합 대기의 10분 확인은 같은 head 의 체크를 새로 쓴다 — mergeState 가 UNKNOWN 이면 앞 값을 둔다(I2·N9)', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    const before = h.session(1);
    expect(before.state).toBe('MERGE_WAIT');
    h.clock.now += 11 * 60_000;
    await check(h); // 바뀐 것이 없으면 쓰지 않는다
    expect(h.session(1).updatedAt.getTime()).toBe(before.updatedAt.getTime());
    // 기준 브랜치에 푸시가 있으면 GitHub 이 잠깐 UNKNOWN 을 준다 — 앞 값(CLEAN)을 두고 쓰지 않는다
    h.github.setPr(1, { mergeStateStatus: 'UNKNOWN' });
    h.clock.now += 11 * 60_000;
    await check(h);
    expect(JSON.parse(h.session(1).ciDetail!).mergeState).toBe('CLEAN');
    expect(h.session(1).updatedAt.getTime()).toBe(before.updatedAt.getTime());
    // 같은 head 에 늦게 끝난 실패가 생기면 그것으로 바꿔 쓴다 — 상태·까닭은 그대로
    h.github.setPr(1, { mergeStateStatus: 'CLEAN', checks: [ciRun('test', 'SUCCESS'), ciRun('lint', 'FAILURE')] });
    h.clock.now += 11 * 60_000;
    await check(h);
    const s = h.session(1);
    expect(s).toMatchObject({ state: 'MERGE_WAIT', waitReason: 'CI 통과 — 리뷰 미구현, 사람 확인' });
    const d = JSON.parse(s.ciDetail!);
    expect(d.checks.map((c: { name: string; outcome: string }) => `${c.name}:${c.outcome}`)).toEqual(['test:pass', 'lint:fail']);
    expect(d.presence).toEqual({ kind: 'none', names: [] }); // 같은 head — 앞 판정을 둔다
  });

  test('병합 대기는 10분마다만 GitHub 을 읽는다', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    const n = () => h.github.calls.filter((c) => c.startsWith('pullStatus')).length;
    const before = n();
    await check(h);
    expect(n()).toBe(before);
    h.clock.now += 11 * 60_000;
    await check(h);
    expect(n()).toBe(before + 1);
  });

  test('확인이 겹치지 않는다 — 앞 확인이 안 끝났으면 건너뛴다', async () => {
    const h = setup();
    await toCiWait(h);
    let release!: () => void;
    h.github.beforeStatus = () => new Promise<void>((r) => (release = r));
    h.service.checkPrs();
    h.service.checkPrs();
    await new Promise((r) => setTimeout(r, 5));
    expect(h.github.calls.filter((c) => c.startsWith('pullStatus'))).toHaveLength(1);
    h.github.beforeStatus = null;
    release();
    await h.settle();
  });

  test('확인 중에 상태가 바뀌면 결과를 버린다(다시 읽기 + 상태·head 비교)', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    h.github.beforeStatus = async () => {
      const s = h.session(1);
      s.headSha = 'c'.repeat(40); // 그 사이 봇이 새로 푸시했다고 치자
      h.sessions.update(s);
    };
    await check(h);
    expect(h.session(1).state).toBe('CI_WAIT');
    expect(h.log(1).some((l) => l.includes('확인 결과 버림'))).toBe(true);
  });

  test('자동화를 끄면: 진행 중이면 기다리고, 결과가 나면 「자동화 꺼짐」으로 사람에게', async () => {
    const h = setup();
    await toCiWait(h);
    h.automation.setPrAutomation(false);
    h.github.setPr(1, { checks: [ciRun('test', null)] });
    await check(h);
    expect(h.session(1).state).toBe('CI_WAIT');
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', waitReason: 'PR 뒤 자동화 꺼짐' });
  });

  test('GitHub 이 아직 봇의 앞 head 를 돌려주면 판정하지 않는다 — 앞 커밋의 결과가 새 head 에 붙지 않는다(I1)', async () => {
    const h = setup();
    await toCiWait(h);
    // 봇이 뒤따르는 커밋을 올렸다고 치자(CI 수정 푸시) — GitHub 은 아직 앞 head(SHA1)와 그 체크를 돌려준다
    const next = fakeSha(2);
    const s = h.session(1);
    s.headSha = next;
    s.pushedShas = JSON.stringify([SHA1, next]);
    h.sessions.update(s);
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'CI_WAIT', ciState: 'pending', ciDetail: null });
    // 앞 커밋의 실패로 수정 차례를 잡지 않는다(헛 수정 회차 없음)
    h.github.setPr(1, { checks: [ciRun('test', 'FAILURE')] });
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'CI_WAIT', ciState: 'pending', ciFixRounds: 0, ciDetail: null });
    expect(h.github.calls.filter((c) => c.startsWith('jobLogTail'))).toEqual([]);
    // 빈 head 도 판정하지 않는다
    h.github.setPr(1, { headRefOid: '' });
    await check(h);
    expect(h.session(1).state).toBe('CI_WAIT');
    // 10분 넘게 그대로면 사람에게
    h.github.setPr(1, { headRefOid: SHA1 });
    h.clock.now += 11 * 60_000;
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', headSha: next, waitReason: reasonHeadBehind(SHA1) });
    expect(JSON.parse(h.session(1).pushedShas)).toEqual([SHA1, next]);

    // GitHub 이 새 head 를 반영하면 평소대로 판정한다
    const h2 = setup();
    await toCiWait(h2);
    const s2 = h2.session(1);
    s2.headSha = next;
    s2.pushedShas = JSON.stringify([SHA1, next]);
    h2.sessions.update(s2);
    h2.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h2);
    expect(h2.session(1).state).toBe('CI_WAIT');
    h2.github.setPr(1, { headRefOid: next, checks: [ciRun('test', 'SUCCESS')] });
    await check(h2);
    expect(h2.session(1)).toMatchObject({ state: 'MERGE_WAIT', ciState: 'success' });
    expect(JSON.parse(h2.session(1).ciDetail!).headSha).toBe(next);
  });

  test('판정 중 오류는 한 번 남기고 병합 대기로 — CI_WAIT 에 머물지 않는다(I4)', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.failing.set('jobLogTail', new Error('GitHub 502 Bad Gateway'));
    h.github.setPr(1, { checks: [ciRun('test', 'FAILURE')] });
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', waitReason: reasonCheckError('GitHub 502 Bad Gateway') });
    expect(h.log(1).filter((l) => l.startsWith('ERROR PR 확인 중 오류'))).toHaveLength(1);
    expect(lastSent(h)).toStartWith('[이슈] 병합 대기 acme/shop#1: 확인 중 오류: GitHub 502 Bad Gateway');
    h.clock.now += 11 * 60_000;
    await check(h);
    expect(h.log(1).filter((l) => l.startsWith('ERROR PR 확인 중 오류'))).toHaveLength(1);
  });

  test('CI 유무를 보기 전에 기준 브랜치를 받는다, 받지 못하면 그 판정을 건너뛰고 다음에 다시(N6)', async () => {
    const h = setup();
    await toCiWait(h);
    await check(h);
    const fetchAt = h.git.calls.indexOf('fetchBase develop');
    expect(fetchAt).toBeGreaterThanOrEqual(0);
    expect(fetchAt).toBeLessThan(h.git.calls.indexOf('filesAt origin/develop'));

    const h2 = setup();
    h2.automation.setCiTimeoutMin(30);
    await toCiWait(h2);
    h2.git.failing.set('fetchBase', new Error('연결 끊김'));
    h2.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h2);
    await check(h2);
    expect(h2.session(1)).toMatchObject({ state: 'CI_WAIT', ciState: 'pending', ciDetail: null });
    expect(h2.log(1).filter((l) => l.startsWith('ERROR 기준 브랜치를 받지 못해'))).toHaveLength(1);
    h2.git.failing.delete('fetchBase');
    await check(h2);
    expect(h2.session(1)).toMatchObject({ state: 'MERGE_WAIT', ciState: 'success' });

    // CI 상한 넘게 받지 못하면 사람에게(영원히 CI_WAIT 에 남지 않게)
    const h3 = setup();
    h3.automation.setCiTimeoutMin(30);
    await toCiWait(h3);
    h3.git.failing.set('fetchBase', new Error('연결 끊김'));
    await check(h3);
    expect(h3.session(1).state).toBe('CI_WAIT');
    h3.clock.now += 31 * 60_000;
    await check(h3);
    expect(h3.session(1).state).toBe('MERGE_WAIT');
    expect(h3.session(1).waitReason).toStartWith('확인 중 오류: 기준 브랜치 develop 받기 실패: 연결 끊김');
  });

  test('CI 유무: PR 이 처음 더한 워크플로·push 워크플로도 「있음」, 꺼진 것만 뺀다, 필수 체크를 못 읽으면 「있음」(N10)', async () => {
    const h = setup();
    h.git.workflowFiles = [
      { path: '.github/workflows/new.yml', text: 'on: pull_request\njobs: {}' },
      { path: '.github/workflows/push.yml', text: 'on: push\njobs: {}' },
    ];
    h.github.workflowsOff = new Set(); // 새 워크플로는 아직 등록 전이라 목록에 없다
    await toCiWait(h);
    await check(h);
    expect(JSON.parse(h.session(1).ciDetail!).presence).toEqual({ kind: 'workflow', names: ['.github/workflows/new.yml', '.github/workflows/push.yml'] });

    const h2 = setup();
    h2.git.workflowFiles = [{ path: '.github/workflows/old.yml', text: 'on: pull_request\njobs: {}' }];
    h2.github.workflowsOff = new Set(['.github/workflows/old.yml']);
    await toCiWait(h2);
    await check(h2);
    expect(JSON.parse(h2.session(1).ciDetail!).presence).toEqual({ kind: 'none', names: [] });

    const h3 = setup();
    h3.github.failing.set('requiredChecks', new Error('GitHub API 403'));
    await toCiWait(h3);
    await check(h3);
    expect(JSON.parse(h3.session(1).ciDetail!).presence).toEqual({ kind: 'other', names: ['(확인 실패)'] });
    expect(h3.log(1).some((l) => l.startsWith('ERROR CI 설정 확인 실패 — CI 가 있다고 봅니다: GitHub API 403'))).toBe(true);
    // CI 가 있다고 보므로 2분 유예가 지나도 「기계로 확인할 수 없음」으로 가지 않는다
    h3.clock.now += 3 * 60_000;
    await check(h3);
    expect(h3.session(1)).toMatchObject({ state: 'CI_WAIT', ciState: 'pending' });
  });

  test('확인하는 사이 끝난 세션의 작업트리를 다시 만들지 않는다(N11)', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.beforeStatus = () => {
      // 그 사이 중단돼 작업트리가 지워졌다
      const s = h.session(1);
      s.state = 'ABORTED';
      h.sessions.update(s);
      rmSync(h.git.sessionDir('acme/shop', 1), { recursive: true, force: true });
    };
    await check(h);
    expect(h.git.calls.filter((c) => c.startsWith('prepareFromBranch'))).toEqual([]);
    expect(existsSync(h.git.sessionDir('acme/shop', 1))).toBe(false);
    expect(h.session(1).state).toBe('ABORTED');

    // 다시 만드는 사이 끝나면 만든 것을 치운다
    const h2 = setup();
    await toCiWait(h2);
    rmSync(h2.git.sessionDir('acme/shop', 1), { recursive: true, force: true });
    h2.git.before.set('prepareFromBranch', () => {
      const s = h2.session(1);
      s.state = 'ABORTED';
      h2.sessions.update(s);
    });
    await check(h2);
    expect(h2.git.calls.filter((c) => c.startsWith('prepareFromBranch'))).toHaveLength(1);
    expect(existsSync(h2.git.sessionDir('acme/shop', 1))).toBe(false);

    // PR 단계면 작업트리가 없을 때 PR 브랜치에서 다시 만든다
    const h3 = setup();
    await toCiWait(h3);
    rmSync(h3.git.sessionDir('acme/shop', 1), { recursive: true, force: true });
    await check(h3);
    expect(h3.git.calls).toContain('prepareFromBranch acme/shop#1 fix/1');
    expect(existsSync(h3.git.sessionDir('acme/shop', 1))).toBe(true);
    expect(h3.log(1)).toContain('GIT 작업트리가 없어 PR 브랜치 fix/1 에서 다시 만듭니다');
  });
});

describe('GitHub 에서 처리된 PR(S9)', () => {
  test('병합 대기 중 GitHub 에서 병합 → human_github, 이슈 닫기·브랜치·작업트리 정리, DONE', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    h.github.setPr(1, { state: 'MERGED', merged: true, mergeCommitSha: 'd'.repeat(40) });
    h.clock.now += 11 * 60_000;
    await check(h);
    const s = h.session(1);
    expect(s).toMatchObject({ state: 'DONE', mergeKind: 'human_github', mergeSha: 'd'.repeat(40) });
    expect(s.mergedAt).not.toBeNull();
    expect(states(h).slice(-2)).toEqual(['MERGE_WAIT → MERGING', 'MERGING → DONE']);
    expect(h.github.closed).toEqual([{ repo: 'acme/shop', number: 1 }]);
    expect(h.github.comments.at(-1)!.body).toContain('`develop` 에 병합됨 (#1, ddddddd)');
    expect(h.github.deletedBranches).toEqual(['fix/1']);
    expect(existsSync(h.git.sessionDir('acme/shop', 1))).toBe(false);
    expect(lastSent(h)).toStartWith('[이슈] 완료 acme/shop#1 병합 → develop (ddddddd)');
    expect(h.notifications.recent()[0]!.level).toBe('ok');
  });

  test('CI_WAIT 중 봇이 부르지 않은 병합 → unexpected, 경고', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { state: 'MERGED', merged: true, mergeCommitSha: 'd'.repeat(40) });
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'DONE', mergeKind: 'unexpected' });
    expect(lastSent(h)).toStartWith('[이슈] 예상하지 못한 병합 acme/shop#1');
    expect(h.notifications.recent()[0]!.level).toBe('warn');
  });

  test('저장소가 병합 뒤 브랜치를 지우거나 설정을 끄면 지우지 않는다, 지우기 실패도 DONE', async () => {
    const h = setup();
    h.github.mergeOpts = { merge: true, squash: false, rebase: false, deleteBranchOnMerge: true };
    await toCiWait(h);
    h.github.setPr(1, { state: 'MERGED', merged: true, mergeCommitSha: 'd'.repeat(40) });
    await check(h);
    expect(h.github.deletedBranches).toEqual([]);

    const h2 = setup();
    h2.automation.setDeleteBranch(false);
    await toCiWait(h2);
    h2.github.failing.set('closeIssue', new Error('403'));
    h2.github.setPr(1, { state: 'MERGED', merged: true, mergeCommitSha: 'd'.repeat(40) });
    await check(h2);
    expect(h2.session(1).state).toBe('DONE');
    expect(h2.github.deletedBranches).toEqual([]);
    expect(h2.log(1).some((l) => l.startsWith('ERROR 이슈 닫기 실패'))).toBe(true);
  });

  test('병합 없이 닫힘 → ABORTED, 작업트리만 지운다(브랜치는 남긴다)', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.setPr(1, { state: 'CLOSED' });
    await check(h);
    expect(h.session(1)).toMatchObject({ state: 'ABORTED', lastError: 'PR 이 병합 없이 닫힘' });
    expect(h.github.deletedBranches).toEqual([]);
    expect(h.github.closed).toEqual([]);
    expect(existsSync(h.git.sessionDir('acme/shop', 1))).toBe(false);
  });

  test('PR 상태 읽기가 실패해도 세션은 그대로, 같은 오류는 한 번만 남긴다', async () => {
    const h = setup();
    await toCiWait(h);
    h.github.failing.set('pullStatus', new Error('GitHub 502'));
    await check(h);
    await check(h);
    expect(h.session(1).state).toBe('CI_WAIT');
    expect(h.log(1).filter((l) => l.includes('PR 상태 읽기 실패'))).toHaveLength(1);
  });

  test('끝맺음은 칸을 기다리는 그 세션의 답변 뒤에 줄 서지 않는다(N4)', async () => {
    const h = setup({}, [issue(1), issue(2)]);
    await toCiWait(h, 1, [result(DESIGN)]); // #1 이 CI_WAIT 로 칸을 비우면 #2 가 바로 분석 → 설계 확인
    expect(h.session(2).state).toBe('DESIGN_WAIT');
    h.github.setPr(1, { checks: [ciRun('test', 'SUCCESS')] });
    await check(h);
    expect(h.session(1).state).toBe('MERGE_WAIT');
    // #2 의 재설계가 칸(동시 1)을 쥔 채 붙잡혀 있다
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    h.agent.script.push(async () => {
      await gate;
      return result(DESIGN);
    });
    h.service.injectReply('설계를 다시 해 주세요', 2);
    await until(() => h.service.busySessionIds().includes(2), '#2 재설계 시작');
    // #1 에 답이 들어와 칸을 기다린다(바쁨이 아니다)
    h.service.injectReply('피드백: 고쳐 주세요', 1);
    // 그 사이 GitHub 에서 병합됐다
    h.github.setPr(1, { state: 'MERGED', merged: true, mergeCommitSha: 'd'.repeat(40) });
    h.clock.now += 11 * 60_000;
    h.service.checkPrs();
    await until(() => h.session(1).state === 'DONE', '#1 끝맺음');
    expect(h.github.closed).toEqual([{ repo: 'acme/shop', number: 1 }]);
    expect(h.session(2).state).toBe('ANALYZING'); // #2 는 아직 붙잡혀 있다
    release();
    await h.settle();
    expect(h.session(1).state).toBe('DONE'); // 줄 서 있던 답변은 끝난 세션에 적용되지 않는다
  });
});

describe('CI 가 없을 때 로컬 검사(S10)', () => {
  /** 첫 확인(2분 유예) → 3분 뒤 확인. */
  async function noCiCheck(h: Harness): Promise<void> {
    await check(h);
    h.clock.now += 3 * 60_000; // 2분 유예 지남
    await check(h);
  }

  test('명시한 검사 명령이 통과하면 병합 대기, 기준 브랜치를 받아 합친 임시 작업트리에서 돌리고 지운다', async () => {
    const h = setup();
    h.verifier.command = 'npm test';
    await toCiWait(h);
    await noCiCheck(h);
    const s = h.session(1);
    expect(s).toMatchObject({ state: 'MERGE_WAIT', ciState: 'local_success', waitReason: '검사 명령 통과(CI 없음) — 리뷰 미구현, 사람 확인' });
    expect(h.verifier.commandRuns).toHaveLength(1);
    expect(h.verifier.commandRuns[0]!.worktree).toBe(`${h.git.sessionDir('acme/shop', 1)}__check`);
    expect(h.git.calls).toEqual(expect.arrayContaining(['mergeTreeConflicts develop', 'checkTree develop', 'disposeCheck']));
    // 합치기 바로 앞에서 기준 브랜치를 받는다(N6 — 유예 동안 앞서간 base 와 합치게)
    expect(h.git.calls[h.git.calls.indexOf('mergeTreeConflicts develop') - 1]).toBe('fetchBase develop');
    expect(JSON.parse(s.ciDetail!).local).toMatchObject({ command: 'npm test', ok: true });
    expect(lastSent(h)).toContain('CI 없음 — 검사 명령 통과: npm test');
  });

  test('검사 명령이 실패하면 수정 차례, 같은 head 로는 다시 돌리지 않는다', async () => {
    const h = setup();
    h.verifier.command = 'npm test';
    h.verifier.local = { name: '검사 명령: npm test', ok: false, skipped: false, output: 'FAIL a.test.js', elapsedMs: 900 };
    await toCiWait(h);
    h.usage.limited = true; // 수정 차례를 기다리게 둔다(S11 뒤에도 이 시험이 그대로 맞게 — 한도 동안에는 집지 않는다)
    await noCiCheck(h);
    expect(h.session(1)).toMatchObject({ state: 'CI_WAIT', ciState: 'local_failure' });
    expect(JSON.parse(h.session(1).ciDetail!).local).toMatchObject({ command: 'npm test', ok: false, output: 'FAIL a.test.js' });
    await check(h);
    expect(h.verifier.commandRuns).toHaveLength(1);
  });

  test('검사 결과는 그 head 에만 — 새 head 면 다시 돌리고, GitHub 이 아직 앞 head 를 주면 돌리지 않는다(I1)', async () => {
    const h = setup();
    h.verifier.command = 'npm test';
    h.verifier.local = { name: '검사 명령: npm test', ok: false, skipped: false, output: 'FAIL', elapsedMs: 900 };
    await toCiWait(h);
    h.usage.limited = true;
    await noCiCheck(h);
    expect(h.session(1).ciState).toBe('local_failure');
    // 봇이 뒤따르는 커밋을 올렸다고 치자 — GitHub 은 아직 앞 head 를 준다
    const next = fakeSha(2);
    const s = h.session(1);
    s.headSha = next;
    s.pushedShas = JSON.stringify([SHA1, next]);
    s.ciState = 'pending';
    s.ciSince = new Date(h.clock.now - 3 * 60_000);
    h.sessions.update(s);
    await check(h);
    expect(h.verifier.commandRuns).toHaveLength(1);
    expect(h.session(1).ciState).toBe('pending');
    // GitHub 이 새 head 를 반영하면 앞 head 의 결과를 쓰지 않고 다시 돌린다
    h.github.setPr(1, { headRefOid: next });
    h.verifier.local = { name: '검사 명령: npm test', ok: true, skipped: false, output: 'ok', elapsedMs: 900 };
    await check(h);
    expect(h.verifier.commandRuns).toHaveLength(2);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', ciState: 'local_success' });
    expect(JSON.parse(h.session(1).ciDetail!)).toMatchObject({ headSha: next, local: { ok: true } });
  });

  test('기준 브랜치와 충돌하면 명령을 돌리지 않고 사람에게', async () => {
    const h = setup();
    h.verifier.command = 'npm test';
    h.git.conflicts = true;
    await toCiWait(h);
    await noCiCheck(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', waitReason: '충돌 — 기준 브랜치와 겹칩니다. GitHub 에서 풀어 주세요(봇의 충돌 해결은 다음 판)' });
    expect(h.verifier.commandRuns).toHaveLength(0);

    // 옛 git(merge-tree 판정 불가)이면 임시 작업트리의 합치기로 본다
    const h2 = setup();
    h2.verifier.command = 'npm test';
    h2.git.conflicts = null;
    h2.git.checkConflicted = true;
    await toCiWait(h2);
    await noCiCheck(h2);
    expect(h2.session(1)).toMatchObject({ state: 'MERGE_WAIT', waitReason: '충돌 — 기준 브랜치와 겹칩니다. GitHub 에서 풀어 주세요(봇의 충돌 해결은 다음 판)' });
    expect(h2.verifier.commandRuns).toHaveLength(0);
    expect(h2.git.calls).toContain('disposeCheck');
  });

  test('다른 CI 설정 파일(Jenkinsfile)이 있으면 로컬 검사를 하지 않는다', async () => {
    const h = setup();
    h.verifier.command = 'npm test';
    h.git.otherCi = ['Jenkinsfile'];
    await toCiWait(h);
    await noCiCheck(h);
    expect(h.session(1).state).toBe('CI_WAIT');
    expect(h.verifier.commandRuns).toHaveLength(0);
    expect(JSON.parse(h.session(1).ciDetail!).presence).toEqual({ kind: 'other', names: ['Jenkinsfile'] });
  });

  test('검사 중에 상태가 바뀌면 검사를 멈추게 한다(aborted 가 DB 를 본다)', async () => {
    const h = setup();
    h.verifier.command = 'npm test';
    await toCiWait(h);
    h.verifier.during = () => {
      const s = h.session(1);
      s.state = 'ABORTED'; // 중단이 들어왔다고 치자
      h.sessions.update(s);
    };
    await noCiCheck(h);
    expect(h.verifier.commandRuns[0]!.aborted()).toBe(true);
    expect(h.git.calls).toContain('disposeCheck');
    expect(h.session(1).state).toBe('ABORTED');
    expect(h.log(1).some((l) => l.startsWith('INFO 검사 명령'))).toBe(false); // 죽인 명령의 결과를 남기지 않는다
  });

  test('임시 작업트리를 만들지 못하면 한 번 남기고 사람에게 — 1분마다 되풀이하지 않는다(I4)', async () => {
    const h = setup();
    h.verifier.command = 'npm test';
    h.git.failing.set('checkTree', new Error('disk full'));
    await toCiWait(h);
    await noCiCheck(h);
    expect(h.session(1)).toMatchObject({ state: 'MERGE_WAIT', waitReason: reasonCheckError('disk full') });
    expect(h.log(1).filter((l) => l.startsWith('ERROR PR 확인 중 오류'))).toHaveLength(1);
    expect(h.verifier.commandRuns).toHaveLength(0);
    h.clock.now += 11 * 60_000;
    await check(h);
    expect(h.log(1).filter((l) => l.startsWith('ERROR PR 확인 중 오류'))).toHaveLength(1);
    expect(h.git.calls.filter((c) => c.startsWith('checkTree'))).toHaveLength(1);
  });

  test('검사 명령은 한 번에 하나 — 여러 세션이 함께 CI 없음이어도 차례로 돈다(N7)', async () => {
    const h = setup({}, [issue(1), issue(2)]);
    await toCiWait(h, 1, [result(DESIGN)]);
    h.agent.script.push(result(SUMMARY), PASS);
    h.service.injectReply('진행', 2);
    await h.settle();
    h.service.injectReply('진행', 2);
    await h.settle();
    expect(h.session(2).state).toBe('CI_WAIT');
    h.verifier.command = 'npm test';
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    h.verifier.during = () => gate;
    await check(h); // 2분 유예
    h.clock.now += 3 * 60_000;
    h.service.checkPrs();
    await until(() => h.verifier.commandRuns.length === 1, '첫 검사 명령');
    await new Promise((r) => setTimeout(r, 20));
    expect(h.verifier.commandRuns).toHaveLength(1); // 둘째는 첫째가 끝나기를 기다린다
    h.service.checkPrs(); // 기다리는 동안의 다음 확인은 겹치지 않는다
    await new Promise((r) => setTimeout(r, 5));
    expect(h.verifier.commandRuns).toHaveLength(1);
    release();
    await h.settle();
    expect(h.verifier.commandRuns).toHaveLength(2);
    expect(h.session(1).state).toBe('MERGE_WAIT');
    expect(h.session(2).state).toBe('MERGE_WAIT');
  });
});
