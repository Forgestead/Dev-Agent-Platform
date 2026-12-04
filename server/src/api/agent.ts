/** 이슈 에이전트 API 의 모양 — 서버(`http/issue-routes.ts`)와 화면이 함께 쓴다. */
import type { IssueEventView } from './common.ts';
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

/** `GET /api/agent/sessions/:id?afterId=&limit=` — 세션 상세 + 이벤트(`afterId` 다음부터, id 순, 본문 없이). 없는 세션이면 `session` 이 null. */
export interface AgentSessionDetail {
  readonly session: IssueSessionView | null;
  readonly events: readonly IssueEventView[];
  readonly busy: boolean;
  /** 이 세션이 지금 돌고 있으면 그 실행 정보 */
  readonly running: RunningInfo | null;
}

/** `GET /api/agent/sessions/:id/diff` — 수정 중·리뷰 대기면 작업트리 diff, 푸시 뒤면 커밋 diff(`git show`). 없으면 `available` false. */
export interface AgentDiff {
  readonly available: boolean;
  readonly diff: string;
}

/** 「이슈 목록」 창의 이슈 한 줄. 세션이 있으면 그 id·상태. */
export interface OpenIssueItem {
  readonly iid: number;
  readonly title: string;
  readonly labels: readonly string[];
  readonly author: string;
  readonly webUrl: string;
  /** 처리하지 않는 이유(신뢰할 수 없는 작성자) */
  readonly blocked?: string;
  readonly sessionId?: number;
  readonly state?: string;
  /** 그 세션이 끝나지 않았다 */
  readonly active?: boolean;
}

/** `GET /api/issues-list?project=` — 대상 프로젝트 또는 내 저장소의 열린 이슈(최근 갱신 순 50건). 못 읽으면 이유. */
export type OpenIssueList =
  | { readonly ok: false; readonly result: string }
  | {
      readonly ok: true;
      /** 정규 경로(`owner/repo`) */
      readonly project: string;
      /** 대상 프로젝트인가 */
      readonly target: boolean;
      readonly archived: boolean;
      /** 스캔 라벨(`ai-fix`) */
      readonly label: string;
      readonly issues: readonly OpenIssueItem[];
    };

/** `POST /api/issues-start` — 이슈 목록의 시작·다시 시작. `added` 면 이번에 대상 프로젝트에 추가했다. */
export interface StartIssueResult {
  readonly ok: boolean;
  readonly added: boolean;
  readonly result: string;
  readonly ref?: string;
}

/** `POST /api/issues-create` — 화면에서 이슈 등록(리서치의 「이슈로 등록」). 받지 않거나 GitHub 등록이 실패하면 이유. */
export type CreateIssueResult =
  | { readonly ok: true; readonly ref: string; readonly url: string; readonly result: string }
  | { readonly ok: false; readonly result: string };
