import type { AgentOverview } from '@api/agent.ts';
import type { ActionResult, MessengerNotify, NotificationList, SystemStatus } from '@api/common.ts';
import type { ResearchOverview, RoutineList, WorkspaceOverview, WorkspaceThreadRow } from '@api/lists.ts';
import type { MaintainOverview, MaintainStatus, MaintainSubmit, MaintainThread } from '@api/maintain.ts';
import type { PlatformInfo, TestResult } from '@api/platform.ts';
import type {
  AgentModels,
  AgentModelsInfo,
  BundleImportResult,
  DoctorReport,
  McpServerList,
  ProjectList,
  RepoListResult,
  ResultText,
  SetProjectsResult,
  SkillList,
} from '@api/settings.ts';
import type { UsageSummary } from '@api/usage.ts';

/**
 * 서버 API 호출. 응답 모양은 서버와 함께 쓰는 `server/src/api` 의 타입이다 — 서버 라우트가 같은 타입을 `satisfies` 로 따른다.
 * 상태를 바꾸는 요청은 폼 본문(`application/x-www-form-urlencoded`)으로 보낸다(서버의 `Params` 가 읽는 형식).
 */

/** 2xx 가 아닌 응답(본문이 결과 JSON 이 아닌 것) 또는 연결 실패. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', signal });
  if (!res.ok) {
    throw new ApiError(res.status, `${url} — HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

type FormValue = string | number | boolean | null | undefined | readonly string[];

/**
 * POST. 서버는 거부(400·403)도 `{ok:false, result}` JSON 으로 답하므로 JSON 이면 상태와 무관하게 그대로 돌려준다.
 * JSON 이 아니면(서버가 내려가 있음 등) 오류.
 */
export async function postForm<T>(url: string, body: Readonly<Record<string, FormValue>> = {}): Promise<T> {
  const form = new URLSearchParams();
  for (const [k, v] of Object.entries(body)) {
    if (Array.isArray(v)) {
      v.forEach((x) => form.append(k, x)); // 같은 이름 여러 개(path=a&path=b)
    } else if (v !== null && v !== undefined) {
      form.set(k, String(v));
    }
  }
  return readResult<T>(url, await fetch(url, { method: 'POST', body: form }));
}

/** POST(JSON 본문) — 구성 묶음 가져오기. */
export async function postJson<T>(url: string, body: unknown): Promise<T> {
  return readResult<T>(url, await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
}

async function readResult<T>(url: string, res: Response): Promise<T> {
  if (!(res.headers.get('content-type') ?? '').includes('json')) {
    throw new ApiError(res.status, `${url} — HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

/** 화면이 부르는 API(경로 한 곳). */
export const api = {
  status: () => getJson<SystemStatus>('/api/system/status'),
  restart: (force = false) => postForm<ActionResult>('/api/system/restart', { force }),
  doctor: (refresh: boolean) => getJson<DoctorReport>(`/api/system/doctor?refresh=${refresh}`),
  notifications: () => getJson<NotificationList>('/api/notifications'),
  usage: () => getJson<UsageSummary>('/api/usage'),
  agentOverview: (limit = 1) => getJson<AgentOverview>(`/api/agent/overview?limit=${limit}`),
  issues: {
    /** 확인 대기 세션에 답한다(진행·피드백 — 자기방 답과 같은 길) */
    reply: (text: string, sessionId: number) => postForm<ResultText>('/api/issues-reply', { text, sessionId }),
    abort: (sessionId: number) => postForm<ResultText>(`/api/agent/sessions/${sessionId}/abort`),
    /** 수동 시작·스캔 등 메신저 `이슈 …` 명령과 같은 글 */
    command: (cmd: string) => postForm<ResultText>('/api/issues-command', { cmd }),
  },
  research: (limit: number) => getJson<ResearchOverview>(`/api/research?limit=${limit}`),
  routines: () => getJson<RoutineList>('/api/routines'),
  workspaces: () => getJson<WorkspaceOverview>('/api/workspaces'),
  workspacesRecent: (limit: number) => getJson<WorkspaceThreadRow[]>(`/api/workspaces/recent?limit=${limit}`),
  platform: () => getJson<PlatformInfo>('/api/platform'),
  platformTest: (port: string) => postForm<TestResult>('/api/platform/test', { port }),
  agentModels: () => getJson<AgentModelsInfo>('/api/agent-models'),
  saveAgentModels: (m: AgentModels) => postForm<ResultText>('/api/agent-models', { ...m }),
  setSubagents: (on: boolean) => postForm<ResultText>('/api/agent-subagents', { on }),
  setTeams: (on: boolean) => postForm<ResultText>('/api/agent-teams', { on }),
  projects: {
    list: () => getJson<ProjectList>('/api/issues-projects'),
    add: (path: string) => postForm<ResultText>('/api/issues-projects/add', { path }),
    remove: (path: string) => postForm<ResultText>('/api/issues-projects/remove', { path }),
    set: (paths: readonly string[]) => postForm<SetProjectsResult>('/api/issues-projects/set', { path: paths }),
    repos: (refresh: boolean, signal?: AbortSignal) => getJson<RepoListResult>(`/api/issues-repos${refresh ? '?refresh=true' : ''}`, signal),
  },
  skills: {
    list: () => getJson<SkillList>('/api/skills'),
    save: (s: { name: string; description: string; body: string; stages: string; enabled: boolean }) => postForm<ActionResult>('/api/skills', s),
    defaults: () => postForm<ActionResult>('/api/skills/defaults'),
    remove: (name: string) => postForm<ActionResult>('/api/skills/delete', { name }),
  },
  mcp: {
    list: () => getJson<McpServerList>('/api/mcp-servers'),
    save: (m: Readonly<Record<string, string | boolean>>) => postForm<ActionResult>('/api/mcp-servers', m),
    remove: (name: string) => postForm<ActionResult>('/api/mcp-servers/delete', { name }),
  },
  importBundle: (json: unknown) => postJson<BundleImportResult>('/api/bundle/import', json),
  messengerNotify: () => getJson<MessengerNotify>('/api/messenger-notify'),
  setMessengerNotify: (key: string, on: boolean) => postForm<ActionResult>('/api/messenger-notify', { key, on }),
  maintain: {
    info: (limit = 30) => getJson<MaintainOverview>(`/api/maintain?limit=${limit}`),
    status: () => getJson<MaintainStatus>('/api/maintain/status'),
    /** 없는 대화면 null(404) */
    thread: async (id: number, afterId: number): Promise<MaintainThread | null> => {
      try {
        return await getJson<MaintainThread>(`/api/maintain/threads/${id}?afterId=${afterId}`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          return null;
        }
        throw e;
      }
    },
    submit: (question: string, threadId: number | null, model: string) =>
      postForm<MaintainSubmit>('/api/maintain', { question, threadId, model }),
    abort: (id: number) => postForm<ActionResult>(`/api/maintain/${id}/abort`),
    push: () => postForm<ActionResult>('/api/maintain/push'),
  },
};

/** 오류를 사람이 읽을 글로. */
export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
