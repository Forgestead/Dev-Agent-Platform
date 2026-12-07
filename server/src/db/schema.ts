import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * DB 스키마(SQLite). 테이블과 컬럼 이름은 Java 판(PostgreSQL)과 같다 — 기존 설치의 데이터를 그대로 옮기기 위해서다.
 *
 * 이 파일을 고쳤으면 `bun run db:generate` 로 마이그레이션을 만든다(손으로 SQL 을 쓰지 않는다).
 *
 * 형식 규칙
 * - 시각: 밀리초 정수(UTC). 코드에서는 `Date`, API 응답에서는 ISO 문자열이 된다.
 * - 참·거짓: 0/1 정수.
 * - 글: 길이 제한을 DB 에 두지 않는다(요청을 받을 때 확인한다).
 * - id: AUTOINCREMENT — 지운 행의 번호를 다시 쓰지 않는다(이벤트·화면이 번호로 가리킨다).
 */

/**
 * 지금 시각(밀리초). 넣을 때 값을 주지 않으면 DB 가 채운다.
 * `unixepoch('subsec')` 를 쓰지 않는 이유: macOS 에서는 Bun 이 OS 의 SQLite 를 쓰는데(실측), 그 함수는 3.42 부터 있다
 * (macOS 13 은 3.39). `julianday` 는 어느 버전에나 있다.
 */
const NOW_MS = sql`(cast(round((julianday('now') - 2440587.5) * 86400000) as integer))`;

const id = () => integer('id').primaryKey({ autoIncrement: true });
const time = (name: string) => integer(name, { mode: 'timestamp_ms' });
const bool = (name: string) => integer(name, { mode: 'boolean' });
const createdAt = () => time('created_at').notNull().default(NOW_MS);
/** 고친 시각. Drizzle 로 고치면 자동으로 지금 시각이 들어간다. */
const updatedAt = () =>
  time('updated_at')
    .notNull()
    .default(NOW_MS)
    .$onUpdate(() => new Date());

/** 런타임 설정(화면에서 바꾸면 재시작 없이 반영). 예: projects, agent_dev_model */
export const botSetting = sqliteTable('bot_setting', {
  key: text('key').primaryKey(),
  value: text('value'),
  updatedAt: updatedAt(),
});

/**
 * 이슈 에이전트 세션(이슈 1건 = 1행).
 * 상태: NEW → ANALYZING → DESIGN_WAIT → FIXING → VERIFYING → REVIEW_WAIT → PUSHING → DONE (ABORTED/FAILED)
 *   PR 뒤 자동화(3.5.0~): PUSHING → CI_WAIT ⇄ PR_FIXING → MERGE_WAIT → MERGING → DONE
 *   PR 리뷰(3.6.0~): CI_WAIT ─(CI 통과)→ PR_REVIEWING ─(지적)→ PR_FIXING → CI_WAIT / ─(통과·판정 없음)→ MERGE_WAIT
 */
export const issueSession = sqliteTable(
  'issue_session',
  {
    id: id(),
    /** "group/repo" */
    projectPath: text('project_path').notNull(),
    issueNumber: integer('issue_number').notNull(),
    issueTitle: text('issue_title'),
    issueUrl: text('issue_url'),
    defaultBranch: text('default_branch'),
    state: text('state').notNull(),
    /** 이슈당 에이전트 세션 하나를 이어 쓴다 */
    claudeSessionId: text('claude_session_id'),
    branchName: text('branch_name'),
    /** 마지막 설계안 */
    designText: text('design_text'),
    /** 마지막 변경 요약·검증·커밋 메시지 */
    changeSummary: text('change_summary'),
    commitSha: text('commit_sha'),
    prUrl: text('pr_url'),
    lastError: text('last_error'),
    feedbackRounds: integer('feedback_rounds').notNull().default(0),
    /** 검증 실행 횟수(자동 재수정 포함) */
    verifyRounds: integer('verify_rounds').notNull().default(0),
    /** 마지막 검증 보고(봇 검사 + 리뷰어 판정) */
    verifyResult: text('verify_result'),
    /** 컨벤션 작업 유형 = 브랜치 접두어(feature/fix/refactor/doc/hotfix) */
    workType: text('work_type'),
    /** 세션 기준 브랜치: 시작할 때 정한 개발 브랜치(hotfix 는 수정 전에 배포 브랜치로 바꾼다). 작업트리와 PR 대상이 이것이다 */
    baseBranch: text('base_branch'),
    // ---- PR 뒤 자동화(3.5.0). 모두 NULL 이거나 기본값이 있다 — 옛 판 데이터 이전이 멈추지 않게
    /** PR 번호(PR 을 만들었을 때) */
    prNumber: integer('pr_number'),
    /** 봇이 마지막으로 보여 주거나 푸시한 PR head(전체 40자). 병합 API 의 `sha` 로 보낸다 */
    headSha: text('head_sha'),
    /** 봇이 푸시한 SHA 들(JSON 배열). 여기 없는 head 는 「다른 사람의 커밋」이다 */
    pushedShas: text('pushed_shas').notNull().default('[]'),
    /** PUSHING 에 들어갈 때 떠 둔 「PR 뒤 자동화」 설정 */
    prAutomation: bool('pr_automation').notNull().default(false),
    /** none · pending · success · failure · local_success · local_failure · timeout · no_run */
    ciState: text('ci_state'),
    /** 지금 head 로 CI_WAIT 에 들어온 시각(CI 대기 상한·체크 안 생김의 기준) */
    ciSince: time('ci_since'),
    /** CI 판정 자료(JSON — `api/agent.ts` 의 `CiDetail`). 바뀌었을 때만 쓴다 */
    ciDetail: text('ci_detail'),
    /** 자동 CI 수정 회차(사람 피드백 회차는 세지 않는다) */
    ciFixRounds: integer('ci_fix_rounds').notNull().default(0),
    /** 자동 리뷰 지적 수정 회차(사람 피드백 회차는 세지 않는다, 3.6.0) */
    reviewFixRounds: integer('review_fix_rounds').notNull().default(0),
    /** 사람이 한 번 불려 왔다(MERGE_WAIT 를 거침) — 4단계 자동 병합 관문 1 이 읽는다 */
    mergeManual: bool('merge_manual').notNull().default(false),
    /** MERGE_WAIT 의 까닭(화면·재촉) */
    waitReason: text('wait_reason'),
    mergedAt: time('merged_at'),
    /** 병합 커밋 SHA(rebase 면 마지막 커밋) */
    mergeSha: text('merge_sha'),
    /** auto · human_button · human_github · unexpected */
    mergeKind: text('merge_kind'),
    /**
     * 사람 병합(버튼)이 병합을 요청한 head(전체 40자)와 그 시각. 응답을 모른 채 끝났을 때(시간 초과·재시작) 다음 확인이 GitHub 의
     * 병합 head 와 맞춰 `human_button` 으로 적는다 — `unexpected` 경고를 내지 않게. 실패가 확실하면 지운다
     */
    mergeAttemptSha: text('merge_attempt_sha'),
    mergeAttemptAt: time('merge_attempt_at'),
    /** 병합 대기에 들어간 시각(묶음 재촉의 「기다린 시간」 — updated_at 은 10분 확인이 바꾼다) */
    mergeWaitSince: time('merge_wait_since'),
    // ---- 자동 병합 관문(3.7.0)
    /** 마지막 병합 관문 평가(JSON — `api/agent.ts` 의 `MergeGateView`). 끝난 세션을 다시 시작하면 비운다 */
    mergeGate: text('merge_gate'),
    /** 병합 시도를 누가 했나: auto · human(NULL 인 옛 행은 human). `merge_attempt_sha` 와 함께 쓰고 함께 지운다 */
    mergeAttemptKind: text('merge_attempt_kind'),
    /** PR 을 올린 시각(PUSHING 에서 PR 을 만든 뒤 한 번) — 관문의 정책 시각 비교·통계의 기간 기준 */
    prOpenedAt: time('pr_opened_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('uq_issue_session_issue').on(t.projectPath, t.issueNumber)],
);

/**
 * PR 리뷰 기록(3.6.0) — 리뷰 회차마다 한 행. 끝난 세션을 다시 시작하면 그 세션의 행을 지운다.
 * `findings` 는 JSON(`api/agent.ts` 의 `PrReviewFindingView[]`), `raw` 는 리뷰 원문(화면에서만 — PR 코멘트에 싣지 않는다).
 */
export const prReview = sqliteTable(
  'pr_review',
  {
    id: id(),
    sessionId: integer('session_id').notNull(),
    /** 이 세션의 리뷰 회차(1부터) */
    round: integer('round').notNull(),
    /** 리뷰한 PR head(전체 40자) */
    headSha: text('head_sha').notNull(),
    /** 비교 기준(merge-base, 전체 40자) */
    baseSha: text('base_sha').notNull(),
    /** 범위 diff 의 patch-id(4단계의 리뷰 재사용 자리 — 지금은 기록만) */
    patchId: text('patch_id'),
    /** 주 차례의 엔진: code-review · builtin */
    engine: text('engine').notNull(),
    /** 실제로 돈 수준: low · medium */
    level: text('level').notNull(),
    /** 모든 차례가 온전히 돌았다 */
    ranOk: bool('ran_ok').notNull().default(false),
    /** 온전하지 않은 까닭·덧붙임 */
    why: text('why'),
    raw: text('raw'),
    findings: text('findings').notNull().default('[]'),
    /** pass · fail · none */
    verdict: text('verdict').notNull(),
    /** 리뷰 지적 수정 세션의 반박 글 */
    rebuttal: text('rebuttal'),
    /** 그 회차의 권한 거부 수(3.7.0 — 자동 병합 관문이 읽는다. 3.7.1 부터 거부만, 3.7.0 이 적은 행은 도구 오류도 셌다) */
    denials: integer('denials').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('idx_pr_review_session').on(t.sessionId, t.id)],
);

/**
 * 활동 로그. 이슈 세션·질의·플랫폼 관리·작업 공간이 함께 쓴다:
 * session_id = 이슈 세션 id / 10억 + 질의 id / 20억 + 플랫폼 관리 차례 id / 30억 + 작업 공간 차례 id.
 */
export const issueEvent = sqliteTable(
  'issue_event',
  {
    id: id(),
    sessionId: integer('session_id').notNull(),
    /** STATE|INFO|REPLY|CLAUDE|TOOL|TOOL_RESULT|TEXT|GIT|REMOTE|ERROR */
    kind: text('kind').notNull(),
    /** 한 줄 요약 */
    message: text('message'),
    /** 프롬프트·출력·diff 같은 긴 본문 */
    detail: text('detail'),
    createdAt: createdAt(),
  },
  (t) => [index('idx_issue_event_session').on(t.sessionId, t.id)],
);

/** 에이전트 호출별 토큰 사용량. limit_hit: 사용량 한도 안내를 본 호출 */
export const claudeUsage = sqliteTable(
  'claude_usage',
  {
    id: id(),
    at: time('at').notNull().default(NOW_MS),
    source: text('source').notNull(),
    stage: text('stage'),
    model: text('model'),
    ref: text('ref'),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    cacheRead: integer('cache_read').notNull().default(0),
    cacheCreate: integer('cache_create').notNull().default(0),
    limitHit: bool('limit_hit').notNull().default(false),
  },
  (t) => [index('idx_claude_usage_at').on(t.at)],
);

/** 질의(리서치): 질문 1건 = 1행. 루트(parent_id NULL, root_id = id)와 후속 질문(같은 root_id, 루트의 세션을 이어 씀) */
export const researchJob = sqliteTable(
  'research_job',
  {
    id: id(),
    parentId: integer('parent_id'),
    rootId: integer('root_id').notNull().default(0),
    question: text('question').notNull(),
    /** 쉼표 구분 `group/repo` 또는 `group/repo@branch`(첫 항목이 작업 디렉터리) */
    projects: text('projects').notNull(),
    model: text('model'),
    effort: text('effort'),
    /** NEW/RUNNING/DONE/FAILED/ABORTED */
    state: text('state').notNull(),
    claudeSessionId: text('claude_session_id'),
    /** 결과 문서(마크다운) */
    resultMd: text('result_md'),
    lastError: text('last_error'),
    turns: integer('turns').notNull().default(0),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    elapsedMs: integer('elapsed_ms').notNull().default(0),
    /** 끝나면 메신저로 알릴지(메신저 접수) */
    notify: bool('notify').notNull().default(false),
    /** dashboard / messenger / routine */
    requester: text('requester'),
    /** 2차 검증을 하는지 */
    verify: bool('verify').notNull().default(false),
    /** PASS / FIXED / FAIL / SKIPPED */
    verifyState: text('verify_state'),
    /** 검증자 보고서 */
    verifyMd: text('verify_md'),
    /** 결과 형식: doc(조사 문서) / issue(이슈 초안) */
    kind: text('kind').notNull().default('doc'),
    /** 첨부 이미지 이름(쉼표 구분). 파일은 작업 디렉터리(ISSUE_WORK_DIR)의 research-attach/<id>/ */
    attachments: text('attachments'),
    createdAt: createdAt(),
    startedAt: time('started_at'),
    finishedAt: time('finished_at'),
    updatedAt: updatedAt(),
  },
  (t) => [index('idx_research_job_root').on(t.rootId, t.id)],
);

/** 플랫폼 관리 대화: 요청 1건 = 1행. 같은 대화(thread_id = 첫 행의 id)는 세션 하나를 이어 쓴다 */
export const maintainTurn = sqliteTable(
  'maintain_turn',
  {
    id: id(),
    threadId: integer('thread_id').notNull().default(0),
    question: text('question').notNull(),
    /** 답변(마크다운) */
    answerMd: text('answer_md'),
    /** NEW/RUNNING/DONE/FAILED/ABORTED */
    state: text('state').notNull(),
    claudeSessionId: text('claude_session_id'),
    /** NULL 이면 에이전트 설정의 「개발」 모델 */
    model: text('model'),
    lastError: text('last_error'),
    turns: integer('turns').notNull().default(0),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    elapsedMs: integer('elapsed_ms').notNull().default(0),
    createdAt: createdAt(),
    startedAt: time('started_at'),
    finishedAt: time('finished_at'),
    updatedAt: updatedAt(),
  },
  (t) => [index('idx_maintain_turn_thread').on(t.threadId, t.id)],
);

/** 작업 공간: 사용자가 등록한 로컬 폴더 */
export const workspace = sqliteTable('workspace', {
  id: id(),
  name: text('name').notNull(),
  /** 실제 경로(절대) */
  path: text('path').notNull(),
  /** bypass(묻지 않고 실행) / ask(파일 수정·명령 실행 전에 화면에서 확인) */
  mode: text('mode').notNull().default('bypass'),
  /** MCP 를 싣는가. mcp_servers 가 NULL 인 옛 행은 true = 등록된 서버 전부 */
  opsMcp: bool('ops_mcp').notNull().default(false),
  /** 이 작업 공간 세션에 실을 MCP 서버 이름(쉼표 구분) */
  mcpServers: text('mcp_servers'),
  /** 이 작업 공간에 실을 플랫폼 스킬 이름(쉼표 구분) */
  skills: text('skills'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** 작업 공간 대화: 요청 1건 = 1행. 같은 대화(thread_id = 첫 행의 id)는 세션 하나를 이어 쓴다 */
export const workspaceTurn = sqliteTable(
  'workspace_turn',
  {
    id: id(),
    workspaceId: integer('workspace_id').notNull(),
    threadId: integer('thread_id').notNull().default(0),
    question: text('question').notNull(),
    /** 답변(마크다운) */
    answerMd: text('answer_md'),
    /** NEW/RUNNING/DONE/FAILED/ABORTED */
    state: text('state').notNull(),
    claudeSessionId: text('claude_session_id'),
    /** NULL 이면 에이전트 설정의 「개발」 모델 */
    model: text('model'),
    lastError: text('last_error'),
    turns: integer('turns').notNull().default(0),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    elapsedMs: integer('elapsed_ms').notNull().default(0),
    /** 이 차례에 바뀐 파일(줄마다 "A|M|D 상대경로", 요청 전후 스냅샷 비교) */
    changed: text('changed'),
    /** 접수 경로: NULL = 화면, messenger = 메신저(끝나면 메신저로 답) */
    origin: text('origin'),
    /** 화면에서 이 차례의 변경을 되돌린 시각 */
    revertedAt: time('reverted_at'),
    createdAt: createdAt(),
    startedAt: time('started_at'),
    finishedAt: time('finished_at'),
    updatedAt: updatedAt(),
  },
  (t) => [index('idx_workspace_turn_thread').on(t.workspaceId, t.threadId, t.id)],
);

/** 사용자가 등록한 MCP 서버. 비밀값은 `${ENV}` 자리표시자만 저장한다 */
export const mcpServer = sqliteTable('mcp_server', {
  /** 도구 접두어 mcp__<name>__ */
  name: text('name').primaryKey(),
  /** http | sse | stdio */
  type: text('type').notNull(),
  url: text('url'),
  command: text('command'),
  /** 한 줄에 하나 */
  args: text('args'),
  /** "Key: Value" 한 줄에 하나 */
  headers: text('headers'),
  /** 허용 도구(비우면 서버 단위) */
  tools: text('tools'),
  description: text('description'),
  enabled: bool('enabled').notNull().default(true),
  updatedAt: updatedAt(),
});

/** 플랫폼 스킬: 에이전트 시스템 프롬프트에 싣는 지침. stages = analyze,fix,verify,research,maintain,workspace */
export const agentSkill = sqliteTable('agent_skill', {
  name: text('name').primaryKey(),
  description: text('description').notNull(),
  body: text('body').notNull(),
  stages: text('stages'),
  enabled: bool('enabled').notNull().default(true),
  updatedAt: updatedAt(),
});

/** 루틴(예약 질의): 요일·시각마다 같은 질문을 질의에 접수한다 */
export const routine = sqliteTable('routine', {
  id: id(),
  name: text('name').notNull(),
  question: text('question').notNull(),
  projects: text('projects').notNull(),
  model: text('model'),
  effort: text('effort'),
  verify: bool('verify'),
  days: text('days'),
  /** "HH:mm" */
  runAt: text('run_at').notNull(),
  notify: bool('notify').notNull().default(false),
  enabled: bool('enabled').notNull().default(true),
  lastRunAt: time('last_run_at'),
  lastJobId: integer('last_job_id'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** 알림함: 이슈·질의·작업 공간·플랫폼 관리·시스템 알림. 읽음 여부는 브라우저가 기억한다 */
export const notification = sqliteTable('notification', {
  id: id(),
  kind: text('kind').notNull(),
  level: text('level').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  link: text('link'),
  createdAt: createdAt(),
});
