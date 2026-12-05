/** 이슈 에이전트 API 의 모양 — 서버(`http/issue-routes.ts`)와 화면이 함께 쓴다. */
import type { LimitInfo } from './usage.ts';

/** 실행 중인 에이전트 세션 정보. */
export interface RunningInfo {
  readonly model: string;
  readonly effort: string;
  /** ANALYZE · FIX · VERIFY … */
  readonly stage: string;
  /** 밀리초 */
  readonly startedAt: number;
}

/**
 * `GET /api/agent/overview` — 상단바 상태 칩과 에이전트 화면이 부른다.
 * `sessions`(세션 목록)의 형식은 에이전트 화면을 옮길 때 붙인다.
 */
export interface AgentOverview {
  readonly enabled: boolean;
  readonly busy: boolean;
  /** 작업 중인 세션(답변 버튼 잠금) */
  readonly busyIds: readonly number[];
  readonly concurrency: number;
  readonly activeIds: readonly number[];
  readonly activeRefs: readonly string[];
  /** 세션 id → 실행 정보 */
  readonly running: Readonly<Record<string, RunningInfo>>;
  readonly limit: LimitInfo;
  /** 대표 세션(확인 대기 먼저) */
  readonly activeId: number | null;
  readonly activeState: string | null;
  readonly activeRef: string | null;
  readonly nextRef: string | null;
  readonly subscribers: number;
  readonly sessions: readonly unknown[];
}
