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
export const DONE = 'DONE';
export const ABORTED = 'ABORTED';
export const FAILED = 'FAILED';

/** 끝난 상태. */
export const FINISHED: readonly string[] = [DONE, ABORTED, FAILED];
/** 사용자와 주고받는 중이 아닌 상태(대기열·선분석·끝남). */
export const NOT_ACTIVE: readonly string[] = [NEW, PREPARING, READY, ...FINISHED];
export const WAITING: readonly string[] = [DESIGN_WAIT, REVIEW_WAIT];

type StateOnly = Pick<IssueSession, 'state'>;

/** 사용자 확인을 기다리는 중인가. */
export function isWaiting(s: StateOnly): boolean {
  return WAITING.includes(s.state);
}

/** 끝나지 않았는가. */
export function isActive(s: StateOnly): boolean {
  return !FINISHED.includes(s.state);
}

/** 선분석 중·완료(아직 사용자에게 보여 주기 전). */
export function isPending(s: StateOnly): boolean {
  return s.state === PREPARING || s.state === READY;
}

/** `group/repo#12` 표기. */
export function sessionRef(s: Pick<IssueSession, 'projectPath' | 'issueNumber'>): string {
  return `${s.projectPath}#${s.issueNumber}`;
}
