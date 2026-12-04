/** 이슈 에이전트 API 의 모양 — 서버(`http/issue-routes.ts`)와 화면이 함께 쓴다. */
import type { LimitInfo } from './usage.ts';

/** 이슈 세션 한 건(화면용 — DB 행 그대로에 시각은 ISO, 상태 판정 셋을 덧붙였다). */
export interface IssueSessionView {
  readonly id: number;
  /** `owner/repo` */
  readonly projectPath: string;
  readonly issueNumber: number;
  readonly issueTitle: string | null;
  readonly issueUrl: string | null;
  readonly defaultBranch: string | null;
  /** NEW · PREPARING · READY · ANALYZING · DESIGN_WAIT · FIXING · VERIFYING · REVIEW_WAIT · PUSHING · DONE · ABORTED · FAILED */
  readonly state: string;
  readonly claudeSessionId: string | null;
  readonly branchName: string | null;
  readonly designText: string | null;
  readonly changeSummary: string | null;
  readonly commitSha: string | null;
  readonly prUrl: string | null;
  readonly lastError: string | null;
  readonly feedbackRounds: number;
  readonly verifyRounds: number;
  readonly verifyResult: string | null;
  readonly workType: string | null;
  readonly baseBranch: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** 사람의 확인을 기다린다(DESIGN_WAIT·REVIEW_WAIT) */
  readonly waiting: boolean;
  /** 끝나지 않았다 */
  readonly active: boolean;
  /** 아직 시작 전(NEW·PREPARING·READY) */
  readonly pending: boolean;
}

/** 실행 중인 에이전트 세션 정보. */
export interface RunningInfo {
  readonly model: string;
  readonly effort: string;
  /** ANALYZE · FIX · VERIFY … */
  readonly stage: string;
  /** 밀리초 */
  readonly startedAt: number;
}

/** `GET /api/agent/overview` — 상단바 상태 칩·홈·에이전트 화면이 부른다. */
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
  /** 최근 세션(`limit` 개) */
  readonly sessions: readonly IssueSessionView[];
}

/** `POST /api/issues-create` — 화면에서 이슈 등록(리서치의 「이슈로 등록」). 받지 않거나 GitHub 등록이 실패하면 이유. */
export type CreateIssueResult =
  | { readonly ok: true; readonly ref: string; readonly url: string; readonly result: string }
  | { readonly ok: false; readonly result: string };
