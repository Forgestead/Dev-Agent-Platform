import type { issueSession } from '../db/schema.ts';

/**
 * 이슈 한 건의 처리 세션(`issue_session` 행).
 *
 * ```
 * NEW → ANALYZING → DESIGN_WAIT → FIXING → VERIFYING → REVIEW_WAIT → PUSHING → DONE
 *                                    ↑ (검증 실패 때 자동 재수정, 상한 있음) ┘
 *        (어느 단계든 ABORTED / FAILED 로 끝날 수 있다)
 * 선분석: NEW → PREPARING → READY → (앞 건이 끝난 뒤) DESIGN_WAIT …
 *   PREPARING·READY 는 「활성」 세션으로 치지 않는다 — 아직 사용자에게 보여 주기 전이다.
 * PR 뒤 자동화(`pr_automation`, 3.5.0~): PUSHING → CI_WAIT ─(실패)→ PR_FIXING → (푸시) → CI_WAIT
 *                                              ├(통과, 3.6.0~)→ PR_REVIEWING ─(지적)→ PR_FIXING → (푸시) → CI_WAIT
 *                                              │                     └(통과·판정 없음)→ MERGE_WAIT
 *                                              └(사람 판단)→ MERGE_WAIT ─(병합)→ MERGING → DONE
 *   CI_WAIT·MERGE_WAIT 는 동시 처리 칸을 차지하지 않는다(`holdsSlot`).
 * ```
 */
export type IssueSession = typeof issueSession.$inferSelect;

export const NEW = 'NEW';
export const ANALYZING = 'ANALYZING';
/** 선분석 진행 중(백그라운드). */
export const PREPARING = 'PREPARING';
/** 선분석 완료, 제시 대기. */
export const READY = 'READY';
export const DESIGN_WAIT = 'DESIGN_WAIT';
export const FIXING = 'FIXING';
/** 플랫폼 검사 + 독립 리뷰어(실패하면 FIXING 으로 자동 복귀). */
export const VERIFYING = 'VERIFYING';
export const REVIEW_WAIT = 'REVIEW_WAIT';
export const PUSHING = 'PUSHING';
/** PR 을 올린 뒤 CI 를 지켜본다(1분 확인). 칸을 차지하지 않는다. */
export const CI_WAIT = 'CI_WAIT';
/** CI 가 통과한 PR 을 리뷰한다(3.6.0 — 읽기 전용 리뷰 세션). 칸을 차지한다. */
export const PR_REVIEWING = 'PR_REVIEWING';
/** PR 에 커밋을 더하는 수정(CI 실패·리뷰 지적·사람 피드백). */
export const PR_FIXING = 'PR_FIXING';
/** 사람의 판단(병합·피드백·중단)을 기다린다. 칸을 차지하지 않는다. */
export const MERGE_WAIT = 'MERGE_WAIT';
/** 병합 API 호출 중(사람 병합·GitHub 에서 병합된 것의 정리). */
export const MERGING = 'MERGING';
export const DONE = 'DONE';
export const ABORTED = 'ABORTED';
export const FAILED = 'FAILED';

/** 끝난 상태. */
export const FINISHED: readonly string[] = [DONE, ABORTED, FAILED];
/** 사용자와 주고받는 중이 아닌 상태(대기열·선분석·끝남). */
export const NOT_ACTIVE: readonly string[] = [NEW, PREPARING, READY, ...FINISHED];
/** 사람의 확인을 기다리는 상태(병합 대기 포함). */
export const WAITING: readonly string[] = [DESIGN_WAIT, REVIEW_WAIT, MERGE_WAIT];
/** PR 을 올린 뒤의 단계. */
export const PR_STATES: readonly string[] = [CI_WAIT, PR_REVIEWING, PR_FIXING, MERGE_WAIT, MERGING];
/** 1분 확인이 GitHub 를 읽는 상태(MERGE_WAIT 는 10분마다). PR 작업트리를 쓰는 상태이기도 하다(`#prWorktree`). */
export const PR_POLL_STATES: readonly string[] = [CI_WAIT, PR_REVIEWING, PR_FIXING, MERGE_WAIT];

type StateOnly = Pick<IssueSession, 'state'>;

/** 사용자 확인을 기다리는 중인가. */
export function isWaiting(s: StateOnly): boolean {
  return WAITING.includes(s.state);
}

/** 끝나지 않았는가. */
export function isActive(s: StateOnly): boolean {
  return !FINISHED.includes(s.state);
}

/** 동시 처리 칸을 차지하는가: 활성 상태 전부에서 CI_WAIT·MERGE_WAIT 를 뺀 것(§1-2). */
export function holdsSlot(s: StateOnly): boolean {
  return !NOT_ACTIVE.includes(s.state) && s.state !== CI_WAIT && s.state !== MERGE_WAIT;
}

/** PR 을 올린 뒤의 단계인가. */
export function isPrStage(s: StateOnly): boolean {
  return PR_STATES.includes(s.state);
}

/**
 * 칸을 쥐지 않고 기다리는 PR 단계인가(CI 확인·병합 대기) — 화면·상태 글의 「PR 진행 M」이 이것을 센다.
 * 칸을 쥔 PR 단계(리뷰·수정·병합 중)는 「진행 중 N」에 이미 들어 있다 — 여기서 또 세면 같은 세션이 두 번 보인다.
 */
export function waitsOnPr(s: StateOnly): boolean {
  return isPrStage(s) && !holdsSlot(s);
}

/** 선분석 중·완료(아직 사용자에게 보여 주기 전). */
export function isPending(s: StateOnly): boolean {
  return s.state === PREPARING || s.state === READY;
}

/** `group/repo#12` 표기. */
export function sessionRef(s: Pick<IssueSession, 'projectPath' | 'issueNumber'>): string {
  return `${s.projectPath}#${s.issueNumber}`;
}
