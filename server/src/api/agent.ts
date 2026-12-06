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
  /** NEW · PREPARING · READY · ANALYZING · DESIGN_WAIT · FIXING · VERIFYING · REVIEW_WAIT · PUSHING · CI_WAIT · PR_FIXING · MERGE_WAIT · MERGING · DONE · ABORTED · FAILED */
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
  // ---- PR 뒤 자동화(3.5.0)
  readonly prNumber: number | null;
  /** 전체 40자 — 화면이 7자로 자른다 */
  readonly headSha: string | null;
  /** JSON 배열 글 */
  readonly pushedShas: string;
  readonly prAutomation: boolean;
  /** none · pending · success · failure · local_success · local_failure · timeout · no_run */
  readonly ciState: string | null;
  readonly ciSince: string | null;
  /** JSON(`CiDetail`) 글. 목록(overview)에서는 null */
  readonly ciDetail: string | null;
  readonly ciFixRounds: number;
  readonly mergeManual: boolean;
  /** MERGE_WAIT 의 까닭 */
  readonly waitReason: string | null;
  readonly mergedAt: string | null;
  readonly mergeSha: string | null;
  /** auto · human_button · human_github · unexpected */
  readonly mergeKind: string | null;
  /** 사람 병합 버튼이 병합을 요청한 head(응답을 모른 채 남은 것 — 다음 확인이 맞춘다) */
  readonly mergeAttemptSha: string | null;
  readonly mergeAttemptAt: string | null;
  /** 병합 대기에 들어간 시각 */
  readonly mergeWaitSince: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** 사람의 확인을 기다린다(DESIGN_WAIT·REVIEW_WAIT·MERGE_WAIT) */
  readonly waiting: boolean;
  /** 끝나지 않았다 */
  readonly active: boolean;
  /** 아직 시작 전(NEW·PREPARING·READY) */
  readonly pending: boolean;
}

/** CI 체크 한 줄(화면용). */
export interface CiCheckView {
  readonly name: string;
  /** pass · pending · fail */
  readonly outcome: 'pass' | 'pending' | 'fail';
  /** GitHub 의 결론·상태 글(SUCCESS·IN_PROGRESS·FAILURE …) */
  readonly status: string;
  readonly required: boolean;
  readonly url: string | null;
}

/** 「CI 가 있는지」(§2-1): 필수 체크 · 맞는 워크플로 · 다른 CI 설정 파일 · 없음. `names` 는 그 이름·경로. */
export interface CiPresence {
  readonly kind: 'required' | 'workflow' | 'other' | 'none';
  readonly names: readonly string[];
}

/** `issue_session.ci_detail`(JSON). head 가 바뀌면 처음부터 다시 채운다. */
export interface CiDetail {
  readonly headSha: string;
  /** GitHub `mergeStateStatus`(CLEAN · BLOCKED · DIRTY · BEHIND · UNSTABLE · HAS_HOOKS · UNKNOWN), 모르면 null */
  readonly mergeState: string | null;
  readonly presence: CiPresence | null;
  readonly checks: readonly CiCheckView[];
  /** CI 가 없을 때 돌린 명시 검사 명령(§2-3) */
  readonly local: { readonly command: string; readonly ok: boolean; readonly output: string; readonly elapsedMs: number } | null;
  /** 실패한 체크와 로그 끝(앞 세 개) */
  readonly failure: { readonly names: readonly string[]; readonly logs: readonly { readonly name: string; readonly tail: string | null; readonly url: string | null }[] } | null;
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
  /** 동시 처리 칸을 차지하는 세션(CI_WAIT·MERGE_WAIT 제외) — 「작업 중 N/동시」 */
  readonly slotIds: readonly number[];
  /** PR 단계 세션 — 「PR 진행 M」 */
  readonly prIds: readonly number[];
  /** PR 뒤 자동화가 적용되는가(설정 + ISSUE_CREATE_PR) */
  readonly prAutomation: boolean;
  /** 끝나지 않은 활성 세션 전부(칸을 차지하지 않는 PR 단계도) */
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

/**
 * `GET /api/agent/sessions/:id/diff` — 수정 중·리뷰 대기면 작업트리 diff, PR 단계면 지금 head 의 범위 diff(`origin/<base>...<head>`, `head` 에 그 SHA),
 * 자동화를 끈 푸시 뒤면 커밋 diff(`git show`). 없으면 `available` false.
 */
export interface AgentDiff {
  readonly available: boolean;
  readonly diff: string;
  /** PR 단계의 범위 diff(`origin/<base>...<head>`)면 그 head 의 전체 SHA — 화면이 「병합」 버튼의 SHA 와 나란히 보여 준다. 그 밖에는 null. */
  readonly head: string | null;
  /** PR 단계인데 지금 head 의 변경을 이 PC 에 받지 못했다 — 다른 커밋의 diff 로 대신하지 않는다(`available` false, `head` 는 그 SHA). */
  readonly missing: boolean;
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
