/**
 * 시험용 가짜 GitHub API 서버(127.0.0.1, 임의 포트). 실제 GitHub 를 부르지 않는다.
 * 경로(`METHOD /path`)별로 응답을 등록하고, 받은 요청(메서드·경로+질의·Authorization·본문)을 기록한다.
 */
export interface Reply {
  readonly status: number;
  readonly body: string;
  readonly headers?: Record<string, string>;
  readonly delayMs?: number;
}

export interface RecordedRequest {
  readonly method: string;
  readonly pathAndQuery: string;
  readonly authorization: string | null;
  readonly body: string;
}

export const json = (status: number, body: string, headers: Record<string, string> = {}): Reply => ({ status, body, headers });

export class FakeGitHubServer {
  readonly #server: ReturnType<typeof Bun.serve>;
  readonly #replies = new Map<string, Reply>();
  readonly requests: RecordedRequest[] = [];

  constructor() {
    this.#server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      fetch: async (req) => {
        const url = new URL(req.url);
        const pathAndQuery = url.pathname + url.search;
        this.requests.push({ method: req.method, pathAndQuery, authorization: req.headers.get('authorization'), body: await req.text() });
        // 질의 문자열까지 넣은 키가 먼저, 없으면 경로만으로
        const reply = this.#replies.get(`${req.method} ${pathAndQuery}`) ??
          this.#replies.get(`${req.method} ${url.pathname}`) ?? { status: 404, body: '{"message":"Not Found"}' };
        if ((reply.delayMs ?? 0) > 0) {
          await Bun.sleep(reply.delayMs!);
        }
        return new Response(reply.body === '' ? null : reply.body, {
          status: reply.status,
          headers: { 'Content-Type': 'application/json', ...reply.headers },
        });
      },
    });
  }

  get url(): string {
    return `http://127.0.0.1:${this.#server.port}`;
  }

  /** 키 예: `GET /repos/own/repo`(질의 제외) 또는 `GET /user/repos?page=2`(질의를 넣은 키가 먼저). */
  on(key: string, reply: Reply): this {
    this.#replies.set(key, reply);
    return this;
  }

  get last(): RecordedRequest {
    return this.requests[this.requests.length - 1]!;
  }

  close(): void {
    void this.#server.stop(true);
  }
}
