import { afterEach, describe, expect, test } from 'bun:test';

import { type RunRequest, UsageLimitError } from '../src/agent/coding-agent.ts';
import { openMemoryDatabase } from '../src/db/database.ts';
import { KEY_AUTO_DESIGN, KEY_AUTO_REVIEW, issueAutomation } from '../src/issue/automation.ts';
import { Settings } from '../src/setting/settings.ts';
import { DESIGN, type Harness, type HarnessOptions, harness, issue, result, SUMMARY } from './support/issue-harness.ts';

/** PR 전 두 확인의 자동 통과(설계서 1-1): 설정과 상태 기계에서의 동작. */
const PASS = result('## 판정\nPASS\n## 근거\n- 요구 사항을 충족한다');
const FAIL = result('## 판정\nFAIL\n## 근거\n- 널 처리가 빠졌다\n## 수정 요청\n- A.java 의 널 확인');
const ASK = DESIGN.replace('## 확인 필요\n없음', '## 확인 필요\n- 기존 API 를 바꿔도 되는지');
const HOTFIX = DESIGN.replace('fix 로그인 오류 수정', 'hotfix 운영 장애');

let open: Harness[] = [];
afterEach(() => {
  for (const h of open) {
    h.close();
  }
  open = [];
});

function setup(options: HarnessOptions = {}, issues = [issue(1)]): Harness {
  const h = harness(options);
  h.github.add('acme/shop', issues);
  open.push(h);
  return h;
}

function states(h: Harness, sessionId = 1): string[] {
  return h
    .eventsOf(sessionId)
    .filter((e) => e.kind === 'STATE')
    .map((e) => e.message ?? '');
}

async function scanAndSettle(h: Harness): Promise<void> {
  await h.service.scan();
  await h.settle();
}

async function reply(h: Harness, text: string): Promise<void> {
  expect(h.service.deliverReply(text)).toBe('DELIVERED');
  await h.settle();
}

describe('이슈 자동화 설정', () => {
  test('기본은 둘 다 꺼짐, "true" 로 저장한 것만 켜짐', () => {
    const database = openMemoryDatabase();
    try {
      const settings = new Settings(database.db);
      const a = issueAutomation(settings);
      expect([a.autoDesign(), a.autoReview()]).toEqual([false, false]);
      a.setAutoDesign(true);
      expect([a.autoDesign(), a.autoReview()]).toEqual([true, false]);
      expect(settings.get(KEY_AUTO_DESIGN)).toBe('true');
      // 다른 글은 꺼짐
      settings.set(KEY_AUTO_REVIEW, 'yes');
      expect(a.autoReview()).toBe(false);
      a.setAutoDesign(false);
      expect(a.autoDesign()).toBe(false);
    } finally {
      database.close();
    }
  });
});

describe('설계 확인 자동', () => {
  test('끄면(기본) 지금처럼 설계 확인을 기다린다', async () => {
    const h = setup();
    h.agent.script.push(result(DESIGN));
    await scanAndSettle(h);
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    expect(h.sent.at(-1)!.text).toStartWith('[이슈] 설계안 acme/shop#1 — 이슈 1');
  });

  test('켜면 확인할 점이 없는 설계안은 묻지 않고 수정·검증까지 간다', async () => {
    const h = setup();
    h.automation.setAutoDesign(true);
    h.agent.script.push(result(DESIGN), result(SUMMARY), PASS);
    await scanAndSettle(h);

    // 리뷰 확인 자동은 꺼져 있다
    expect(h.session(1).state).toBe('REVIEW_WAIT');
    expect(states(h)).toEqual(['NEW → ANALYZING', 'ANALYZING → FIXING', 'FIXING → VERIFYING', 'VERIFYING → REVIEW_WAIT']);
    const design = h.sent.find((m) => m.text.startsWith('[이슈] 설계안(자동 진행) acme/shop#1 — 이슈 1'))!;
    // 답변 버튼 없음 — 기다리지 않는다
    expect(design.wait).toBeNull();
    expect(design.text).toContain('## 브랜치 계획\nfix/1 ← develop 기준, PR → develop');
    expect(design.text).not.toContain("'작업 유형: refactor'");
    expect(design.text).toContain('확인할 점이 없어 바로 수정을 시작합니다(설정 → 이슈 자동화). 멈추려면 http://localhost:8777/agent#s=1 에서 「중단」.');
    expect(h.sent.some((m) => m.text === '[이슈] 설계 확인 자동 — 코드 수정을 시작합니다. (수 분 소요)')).toBe(true);
    expect(h.log(1)).toContain('REPLY 자동 진행: 설계 확인 — 확인 필요 없음(설정 → 이슈 자동화)');
    expect(h.notifications.recent().find((n) => n.title.startsWith('설계안(자동 진행)'))!.level).toBe('info');
  });

  test('확인할 점이 있으면 켜도 묻는다', async () => {
    const h = setup();
    h.automation.setAutoDesign(true);
    h.agent.script.push(result(ASK));
    await scanAndSettle(h);
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    expect(h.sent.at(-1)!.text).toStartWith('[이슈] 설계안 acme/shop#1');
  });

  test('hotfix 는 켜도 묻는다', async () => {
    const h = setup();
    h.automation.setAutoDesign(true);
    h.agent.script.push(result(HOTFIX));
    await scanAndSettle(h);
    expect(h.session(1).state).toBe('DESIGN_WAIT');
  });

  test('피드백으로 고친 설계는 확인할 점이 없어도 다시 보여 준다', async () => {
    const h = setup();
    h.automation.setAutoDesign(true);
    h.agent.script.push(result(ASK), result(DESIGN));
    await scanAndSettle(h);
    await reply(h, '피드백: API 는 그대로 두세요');
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    expect(h.sent.at(-1)!.text).toStartWith('[이슈] 설계안(수정 1) acme/shop#1');
  });

  test('선분석한 설계안도 자리가 나면 묻지 않고 수정한다', async () => {
    const h = setup({ env: { ISSUE_PREFETCH: 'true' } }, [issue(1), issue(2)]);
    h.automation.setAutoDesign(true);
    const byIssue = (request: RunRequest) => result(request.prompt.includes('--- 이슈 #2 ---') ? DESIGN : ASK);
    h.agent.script.push(byIssue, byIssue);
    await scanAndSettle(h);
    // 확인할 점이 있어 기다린다
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    expect(h.session(2).state).toBe('READY');

    h.agent.script.push(result(SUMMARY), PASS);
    // 1번이 끝나 자리가 난다
    await reply(h, '중단');

    expect(states(h, 2)).toEqual(['NEW → PREPARING', 'PREPARING → READY', 'READY → FIXING', 'FIXING → VERIFYING', 'VERIFYING → REVIEW_WAIT']);
    expect(h.sent.some((m) => m.text.startsWith('[이슈] 설계안(자동 진행) acme/shop#2'))).toBe(true);
    expect(h.log(2)).toContain('INFO 선분석 결과 — 확인할 점이 없어 바로 수정합니다');
  });

  test('분석이 끝난 뒤 자동 진행 전에 온 중단은 수정을 띄우지 않는다', async () => {
    const h = setup();
    h.automation.setAutoDesign(true);
    h.agent.script.push(async () => {
      // 분석 중(ANALYZING)에 누른 중단
      await h.service.abortSession(1);
      return result(DESIGN);
    });
    await scanAndSettle(h);
    expect(h.session(1).state).toBe('ABORTED');
    expect(h.agent.requests).toHaveLength(1);
  });

  test('자동으로 시작한 수정이 한도로 아무것도 못 고치면 설계 확인 대기로 돌아가고, 「진행」은 그 새 대기에 적용된다', async () => {
    const h = setup();
    h.automation.setAutoDesign(true);
    h.git.stat = '';
    h.agent.script.push(result(DESIGN), new UsageLimitError("You've hit your session limit", new Date(Date.UTC(2026, 10, 16, 5)), 0));
    await scanAndSettle(h);
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    expect(states(h)).toEqual(['NEW → ANALYZING', 'ANALYZING → FIXING', 'FIXING → DESIGN_WAIT']);
    // 기다리는 알림에는 답변 버튼(대기 대상)이 붙는다
    expect(h.sent.at(-1)!.wait).toMatchObject({ sessionId: 1, state: 'DESIGN_WAIT' });

    h.git.stat = ' A.java | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)';
    h.agent.script.push(result(SUMMARY), PASS);
    await reply(h, '진행');
    expect(h.session(1).state).toBe('REVIEW_WAIT');
    expect(h.sent.some((m) => m.text === '[이슈] 설계 승인 — 코드 수정을 시작합니다. (수 분 소요)')).toBe(true);
  });
});
