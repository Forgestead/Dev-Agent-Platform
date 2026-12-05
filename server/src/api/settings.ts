/**
 * 플랫폼 탭이 부르는 API 의 응답 모양 — 서버와 화면이 함께 쓴다. 설치 점검·대상 프로젝트·에이전트 설정·스킬·MCP·구성 묶음.
 */

/** 화면에 결과 글만 돌려주는 요청(성공 여부를 따로 싣지 않는 옛 API — 화면은 글로 판단한다). */
export interface ResultText {
  readonly result: string;
}

// ---------------------------------------------------------------- 설치 점검

/** ok(정상) / warn(동작하지만 일부 기능 제한) / fail(핵심 기능 불가) / off(끔). */
export type CheckStatus = 'ok' | 'warn' | 'fail' | 'off';

/** 설치 점검 항목 하나. */
export interface Check {
  readonly key: string;
  readonly name: string;
  readonly status: CheckStatus;
  readonly detail: string;
  /** 고치는 방법 한 줄. 손볼 것이 없으면 키가 없다 — 화면은 hint 가 없는 항목을 한 줄로 접는다. */
  readonly hint?: string;
}

/** 응답의 요약 부분(가장 나쁜 상태와 개수). */
export interface DoctorSummary {
  readonly status: 'ok' | 'warn' | 'fail';
  readonly fail: number;
  readonly warn: number;
  readonly total: number;
}

/** `GET /api/system/doctor` */
export interface DoctorReport extends DoctorSummary {
  readonly checks: readonly Check[];
  /** 고칠 설정 파일의 절대 경로(화면이 「설정 파일: …」로 보여 준다). */
  readonly envFile: string;
}

// ---------------------------------------------------------------- 대상 프로젝트

/** 대상 프로젝트 현황 한 건. 조회에 성공하면 id·webUrl·defaultBranch, 실패하면 error. */
export type ProjectListItem =
  | { readonly path: string; readonly id: number; readonly webUrl: string; readonly defaultBranch: string }
  | { readonly path: string; readonly error: string };

/** `GET /api/issues-projects` */
export interface ProjectList {
  readonly enabled: boolean;
  readonly projects: readonly ProjectListItem[];
}

/** 「GitHub에서 고르기」 목록의 저장소 한 건. `selected` 는 지금 대상인지. */
export interface RepoListItem {
  readonly path: string;
  readonly defaultBranch: string;
  readonly private: boolean;
  readonly archived: boolean;
  readonly fork: boolean;
  readonly updatedAt: string;
  readonly webUrl: string;
  readonly selected: boolean;
}

/** `GET /api/issues-repos`. 실패면 `reason`(토큰·헤더 값 없음)이 있고 목록은 비어 있다. */
export type RepoListResult =
  | { readonly max: number; readonly ok: true; readonly repos: RepoListItem[]; readonly truncated: boolean }
  | { readonly max: number; readonly ok: false; readonly reason: string; readonly repos: RepoListItem[]; readonly truncated: false };

export interface RejectedPath {
  readonly path: string;
  readonly reason: string;
}

/** `POST /api/issues-projects/set` */
export interface SetProjectsResult {
  readonly ok: boolean;
  /** 한 줄 요약. */
  readonly result: string;
  readonly added: string[];
  readonly removed: string[];
  readonly rejected: RejectedPath[];
}

// ---------------------------------------------------------------- 에이전트 설정

/** 단계별 모델·노력. */
export interface AgentModels {
  /** 기획(분석) */
  readonly designModel: string;
  readonly designEffort: string;
  /** 개발(수정) */
  readonly devModel: string;
  readonly devEffort: string;
  /** 테스트(검증) */
  readonly verifyModel: string;
  readonly verifyEffort: string;
}

/** `GET /api/agent-models` — 지금 값과 선택지. */
export interface AgentModelsInfo extends AgentModels {
  readonly models: readonly string[];
  readonly efforts: readonly string[];
  /** 고른 모델을 쓸 수 없을 때 대신 쓰는 모델 */
  readonly fallback: string;
  readonly subagents: boolean;
  readonly teams: boolean;
}

// ---------------------------------------------------------------- 스킬 · MCP · 구성 묶음

/** 스킬 한 건(화면용). */
export interface SkillView {
  readonly name: string;
  readonly description: string;
  readonly body: string;
  /** 적용 단계 키(analyze·fix·verify·research·maintain·workspace) */
  readonly stages: readonly string[];
  readonly enabled: boolean;
  /** 본문 글자 수 */
  readonly chars: number;
  readonly updatedAt: string;
}

/** `GET /api/skills` */
export interface SkillList {
  /** 단계 키 전부(순서대로) */
  readonly stages: readonly string[];
  readonly skills: readonly SkillView[];
}

/** 사용자 정의 MCP 서버 한 건(화면용 — 헤더의 비밀값은 `${ENV}` 자리표시자만 저장된다). */
export interface McpServerView {
  readonly name: string;
  /** http · sse · stdio */
  readonly type: string;
  readonly url: string | null;
  readonly command: string | null;
  /** 줄마다 인자 하나 */
  readonly args: string | null;
  /** 줄마다 `이름: 값` */
  readonly headers: string | null;
  /** 허용 도구(쉼표·줄바꿈) — 입력 그대로 */
  readonly tools: string | null;
  readonly description: string | null;
  readonly enabled: boolean;
  /** 세션에 넘길 허용 도구 이름(`mcp__이름__도구`) */
  readonly allowedTools: readonly string[];
  /** `.env` 에 값이 없는 자리표시자 이름 */
  readonly missingEnv: readonly string[];
  readonly updatedAt: string;
}

/** `GET /api/mcp-servers` */
export interface McpServerList {
  readonly servers: readonly McpServerView[];
}

/** `POST /api/bundle/import` */
export interface BundleImportResult {
  readonly ok: boolean;
  readonly result: string;
  readonly errors: string[];
}
