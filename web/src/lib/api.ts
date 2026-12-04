import type { AgentOverview } from '@api/agent.ts';
import type { ActionResult, MessengerNotify, NotificationList, SystemStatus } from '@api/common.ts';
import type { MaintainOverview, MaintainStatus, MaintainSubmit, MaintainThread } from '@api/maintain.ts';
import type { PlatformInfo } from '@api/platform.ts';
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

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new ApiError(res.status, `${url} — HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

type FormValue = string | number | boolean | null | undefined;

/**
 * POST. 서버는 거부(400·403)도 `{ok:false, result}` JSON 으로 답하므로 JSON 이면 상태와 무관하게 그대로 돌려준다.
 * JSON 이 아니면(서버가 내려가 있음 등) 오류.
 */
export async function postForm<T>(url: string, body: Readonly<Record<string, FormValue>> = {}): Promise<T> {
  const form = new URLSearchParams();
  for (const [k, v] of Object.entries(body)) {
    if (v !== null && v !== undefined) {
      form.set(k, String(v));
    }
  }
  const res = await fetch(url, { method: 'POST', body: form });
  if (!(res.headers.get('content-type') ?? '').includes('json')) {
    throw new ApiError(res.status, `${url} — HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

/** 화면이 부르는 API(경로 한 곳). */
export const api = {
  status: () => getJson<SystemStatus>('/api/system/status'),
  restart: () => postForm<ActionResult>('/api/system/restart'),
  notifications: () => getJson<NotificationList>('/api/notifications'),
  usage: () => getJson<UsageSummary>('/api/usage'),
  agentOverview: () => getJson<AgentOverview>('/api/agent/overview?limit=1'),
  platform: () => getJson<PlatformInfo>('/api/platform'),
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
