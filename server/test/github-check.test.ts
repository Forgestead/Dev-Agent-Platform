import { describe, expect, test } from 'bun:test';

import { githubConfig } from '../src/config/github.ts';
import { EXPIRATION_HEADER, GitHubClient } from '../src/issue/github-client.ts';
import type { Check } from '../src/ops/check.ts';
import { TOKEN_EXPIRY_WARN_DAYS, githubCheck, parseExpiry } from '../src/ops/github-check.ts';

/**
 * 설치 점검의 GitHub 항목(Java `GitHubCheckTest` 를 옮김): 토큰 없음·401·저장소 404·한도·만료 임박/없음/해석 불가.
 * 가짜 fetch 만 쓴다(서버도 네트워크도 없음). 주소는 기본 https 라 Java 판에 있던 「로컬 http 경고」가 섞이지 않는다 — 그 경고는 따로 본다.
 */
const TOKEN = 'test-token-value-123'; // 시험용 가짜 값
const NOW = new Date('2026-11-25T00:00:00Z');
const DAY_MS = 86_400_000;

interface Reply {
  readonly status: number;
  readonly body: string;
  readonly headers?: Record<string, string>;
}

/** 경로(`METHOD /path`)별 응답을 주고 받은 요청을 기록하는 가짜 fetch. 등록하지 않은 경로는 404. */
class FakeFetch {
  readonly #replies = new Map<string, Reply>();
  readonly requests: { method: string; path: string; authorization: string | null }[] = [];

  on(key: string, status: number, body: string, headers: Record<string, string> = {}): this {
    this.#replies.set(key, { status, body, headers });
    return this;
  }

  readonly fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    this.requests.push({ method, path: url.pathname, authorization: new Headers(init?.headers).get('authorization') });
    const r = this.#replies.get(`${method} ${url.pathname}`) ?? { status: 404, body: '{"message":"Not Found"}' };
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json', ...r.headers } });
  }) as unknown as typeof fetch;
}

interface RunOptions {
  readonly enabled?: boolean;
  readonly label?: string;
  readonly token?: string;
  readonly apiUrl?: string;
}

async function run(gh: FakeFetch, projects: readonly string[], o: RunOptions = {}): Promise<Check> {
  const config = githubConfig(o.token ?? TOKEN, o.apiUrl);
  const client = new GitHubClient(config, { fetch: gh.fetch });
  return githubCheck({ enabled: o.enabled ?? true, label: o.label ?? 'ai-fix' }, config, client, projects, NOW);
}

/** 응답 헤더 형식 `yyyy-MM-dd HH:mm:ss UTC`(지금 + days 일 + 1시간). */
function header(days: number): string {
  return `${new Date(NOW.getTime() + days * DAY_MS + 3_600_000).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

const text = (c: Check) => `${c.detail} | ${c.hint}`;
const healthyUser = (gh: FakeFetch, expiry?: string) => gh.on('GET /user', 200, '{"login": "alice"}', expiry === undefined ? {} : { [EXPIRATION_HEADER]: expiry });
const healthyRepo = (gh: FakeFetch, repo = 'own/repo') => gh.on(`GET /repos/${repo}`, 200, '{"id": 1}');

describe('설치 점검 — GitHub', () => {
  test('라벨이 비면 fail + 고치는 방법, GitHub 를 부르지 않는다', async () => {
    const gh = new FakeFetch();
    const c = await run(gh, ['own/repo'], { label: '  ' });
    expect(c.status).toBe('fail');
    expect(text(c)).toContain('ISSUE_LABEL');
    expect(text(c)).toContain('재시작');
    expect(gh.requests).toEqual([]);
  });

  test('로컬 http 주소는 warn 이고 https 를 안내한다', async () => {
    const gh = new FakeFetch();
    healthyUser(gh);
    healthyRepo(gh);
    const c = await run(gh, ['own/repo'], { apiUrl: 'http://127.0.0.1:9' });
    expect(c.status).toBe('warn');
    expect(text(c)).toContain('https');
    expect(c.detail).toContain('로컬 http');
  });

  test('로컬이 아닌 http 주소는 아무것도 부르지 않고 fail', async () => {
    const gh = new FakeFetch();
    const c = await run(gh, ['own/repo'], { apiUrl: 'http://git.example.invalid' });
    expect(c.status).toBe('fail');
    expect(text(c)).toContain('GITHUB_API_URL');
    expect(text(c)).toContain('https');
    expect(text(c)).not.toContain(TOKEN);
    expect(gh.requests).toEqual([]);
  });

  test('꺼져 있으면 warn 이고 GitHub 를 부르지 않는다', async () => {
    const gh = new FakeFetch();
    const c = await run(gh, ['own/repo'], { enabled: false });
    expect(c.status).toBe('warn');
    expect(text(c)).toContain('ISSUE_ENABLED=true');
    expect(gh.requests).toEqual([]);
  });

  test('토큰이 없으면 fail + 발급 방법(권한·재시작), GitHub 를 부르지 않는다', async () => {
    const gh = new FakeFetch();
    const c = await run(gh, ['own/repo'], { token: '' });
    expect(c.status).toBe('fail');
    for (const word of ['GITHUB_TOKEN', 'Contents', 'Pull requests', '재시작']) {
      expect(text(c)).toContain(word);
    }
    expect(gh.requests).toEqual([]);
  });

  test('401 이면 fail + 다시 발급하라는 안내, 토큰은 싣지 않는다', async () => {
    const gh = new FakeFetch().on('GET /user', 401, '{"message": "Bad credentials"}');
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('fail');
    expect(text(c)).toMatch(/무효|만료/);
    expect(text(c)).toContain('다시 발급');
    expect(text(c)).toContain('재시작');
    expect(text(c)).not.toContain(TOKEN);
  });

  test('저장소 404 는 fail 이고 그 저장소 이름과 조직 안내를 싣는다', async () => {
    const gh = new FakeFetch().on('GET /repos/own/hidden', 404, '{"message": "Not Found"}');
    healthyUser(gh, header(60));
    healthyRepo(gh);
    const c = await run(gh, ['own/repo', 'own/hidden']);
    expect(c.status).toBe('fail');
    expect(c.detail).toContain('own/hidden');
    expect(c.detail).not.toContain('접근 불가 저장소: own/repo');
    expect(c.detail).toContain('대상 저장소 1/2개 읽기 가능');
    expect(c.hint).toContain('저장소 선택');
    expect(c.hint).toContain('조직');
  });

  test('저장소 조회가 한도에 걸리면 fail 이 아니라 warn', async () => {
    const gh = new FakeFetch().on('GET /repos/own/repo', 403, '{"message": "API rate limit exceeded"}', { 'x-ratelimit-remaining': '0' });
    healthyUser(gh, header(60));
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('warn');
    expect(c.detail).toContain('한도');
  });

  test('한도에 걸리면 남은 저장소를 부르지 않는다', async () => {
    const gh = new FakeFetch().on('GET /repos/own/a', 429, '{"message": "slow down"}');
    healthyUser(gh, header(60));
    healthyRepo(gh, 'own/b');
    await run(gh, ['own/a', 'own/b']);
    expect(gh.requests.map((r) => r.path)).toEqual(['/user', '/repos/own/a']);
  });

  test('/user 가 한도(429)면 warn', async () => {
    const gh = new FakeFetch().on('GET /user', 429, '{"message": "slow down"}');
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('warn');
    expect(c.hint).toContain('잠시 뒤');
  });

  test('만료까지 14일 이하면 warn + 남은 날 수와 재발급 안내', async () => {
    const gh = new FakeFetch();
    healthyUser(gh, header(14));
    healthyRepo(gh);
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('warn');
    expect(c.detail).toContain('남은 14일');
    expect(c.hint).toContain('재발급');
    expect(c.hint).toContain('재시작');
  });

  test('만료까지 15일이면 ok 이고 날짜와 읽기 확인을 보인다(고칠 것이 없으면 hint 키가 없다)', async () => {
    const gh = new FakeFetch();
    healthyUser(gh, header(15));
    healthyRepo(gh);
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('ok');
    expect(c.detail).toContain('남은 15일');
    expect(c.detail).toContain('2026-12-10');
    expect(c.detail).toContain('읽기');
    expect('hint' in c).toBe(false);
  });

  test('만료 헤더가 없으면 「만료일 없음」이고 ok', async () => {
    const gh = new FakeFetch();
    healthyUser(gh);
    healthyRepo(gh);
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('ok');
    expect(c.detail).toContain('만료일 없음');
  });

  test('/user 에 만료 헤더가 없으면 저장소 응답의 헤더를 쓴다', async () => {
    const gh = new FakeFetch().on('GET /repos/own/repo', 200, '{"id": 1}', { [EXPIRATION_HEADER]: header(3) });
    healthyUser(gh);
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('warn');
    expect(c.detail).toContain('남은 3일');
  });

  test('만료 헤더를 읽지 못하면 예외 없이 warn', async () => {
    const gh = new FakeFetch();
    healthyUser(gh, 'someday-soon');
    healthyRepo(gh);
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('warn');
    expect(c.detail).toContain('읽지 못했습니다');
  });

  test('이미 지난 만료일은 fail', async () => {
    const gh = new FakeFetch();
    healthyUser(gh, header(-3));
    healthyRepo(gh);
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('fail');
    expect(c.detail).toContain('지났습니다');
  });

  test('대상 저장소가 없으면 warn + owner/repo 추가 안내', async () => {
    const gh = new FakeFetch();
    healthyUser(gh, header(60));
    const c = await run(gh, []);
    expect(c.status).toBe('warn');
    expect(text(c)).toContain('owner/repo');
  });

  test('결과에 토큰·Authorization 헤더가 없다(GitHub 오류 문구에 토큰이 섞여 와도)', async () => {
    const gh = new FakeFetch().on('GET /user', 401, `{"message": "bad ${TOKEN}"}`);
    const c = await run(gh, ['own/repo']);
    const all = JSON.stringify(c);
    expect(all).not.toContain(TOKEN);
    expect(all.toLowerCase()).not.toContain('bearer');
    // 토큰은 요청에만 실린다
    expect(gh.requests[0]!.authorization).toBe(`Bearer ${TOKEN}`);
  });

  test('연결 실패는 fail + 네트워크 안내', async () => {
    const config = githubConfig(TOKEN, undefined);
    const failing = (() => Promise.reject(new TypeError('connect ECONNREFUSED'))) as unknown as typeof fetch;
    const c = await githubCheck({ enabled: true, label: 'ai-fix' }, config, new GitHubClient(config, { fetch: failing }), ['own/repo'], NOW);
    expect(c.status).toBe('fail');
    expect(c.detail).toContain('GitHub 접속 실패');
    expect(c.hint).toContain('네트워크');
  });

  test('/user 가 접근 불가(403·404)여도 저장소 확인으로 넘어간다', async () => {
    const gh = new FakeFetch().on('GET /user', 403, '{"message": "Resource not accessible by personal access token"}');
    healthyRepo(gh);
    const c = await run(gh, ['own/repo']);
    expect(c.status).toBe('ok');
    expect(c.detail).toContain('대상 저장소 1/1개 읽기 가능');
  });

  test('저장소가 401 이면 조회 실패로 싣고, 재발급 안내는 여러 저장소여도 한 번만', async () => {
    const gh = new FakeFetch().on('GET /repos/own/a', 401, '{"message": "Bad credentials"}').on('GET /repos/own/b', 401, '{"message": "Bad credentials"}');
    healthyUser(gh);
    const c = await run(gh, ['own/a', 'own/b']);
    expect(c.status).toBe('fail');
    expect(c.detail).toContain('조회 실패: own/a');
    expect(c.hint!.split('토큰을 다시 발급해').length - 1).toBe(1);
  });

  test('형식이 틀린 저장소 이름은 부르지 않고 조회 실패로', async () => {
    const gh = new FakeFetch();
    healthyUser(gh);
    const c = await run(gh, ['../etc']);
    expect(c.status).toBe('fail');
    expect(c.detail).toContain('저장소 형식 오류');
    expect(gh.requests.map((r) => r.path)).toEqual(['/user']);
  });

  test('만료일 헤더: 응답 헤더 형식과 ISO 형식을 읽고 엉뚱한 글은 null', () => {
    const at = new Date('2026-12-31T03:46:04Z').getTime();
    expect(parseExpiry('2026-12-31 03:46:04 UTC')?.getTime()).toBe(at);
    expect(parseExpiry(' 2026-12-31 03:46:04 GMT ')?.getTime()).toBe(at);
    expect(parseExpiry('2026-12-31 12:46:04 +0900')?.getTime()).toBe(at);
    expect(parseExpiry('2026-12-31T03:46:04Z')?.getTime()).toBe(at);
    expect(parseExpiry('2026-12-31T12:46:04+09:00')?.getTime()).toBe(at);
    expect(parseExpiry('2026-12-31T03:46Z')?.getTime()).toBe(new Date('2026-12-31T03:46:00Z').getTime());
    expect(parseExpiry('2026-12-31T03:46:04.250Z')?.getTime()).toBe(at + 250);
    expect(parseExpiry('2026-12-31 05:16:04 +01:30')?.getTime()).toBe(at);
    // 없는 날짜·시각, 범위 밖의 시간대는 다른 날짜로 넘기지 않고 null(Java OffsetDateTime 처럼)
    const impossible = ['2026-02-30T00:00:00Z', '2026-12-31T24:00:00Z', '2026-12-31T03:60Z', '2026-12-31 03:46:04 +9999', '2026-12-31 03:46:04 +0960', '2026-12-31T03:46:04+19:00'];
    for (const bad of ['몰라', '1', '2026-02-30 00:00:00 UTC', '2026-12-31 25:00:00 UTC', '2026-12-31 03:46:04 KST', '2026-12-31', ...impossible]) {
      expect(parseExpiry(bad), bad).toBeNull();
    }
    expect(TOKEN_EXPIRY_WARN_DAYS).toBe(14);
  });
});
