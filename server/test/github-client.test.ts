import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { githubConfig } from '../src/config/github.ts';
import { EXPIRATION_HEADER, GitHubClient, GitHubError, MAX_RESPONSE_BYTES, classify, isSuccess, isTrustedAssociation, ownerRepo } from '../src/issue/github-client.ts';
import { FakeGitHubServer, json } from './support/fake-github.ts';

/** 가짜 HTTP 서버만 쓴다(실제 GitHub 호출 없음). */
const TOKEN = 'test-token-value-123'; // 시험용 가짜 값

let server: FakeGitHubServer;
beforeEach(() => {
  server = new FakeGitHubServer();
});
afterEach(() => {
  server.close();
});

const client = (trustedOnly = true, token: string | undefined = TOKEN) => new GitHubClient(githubConfig(token, server.url, trustedOnly));

async function failure(run: () => Promise<unknown>): Promise<GitHubError> {
  const e = await run().then(
    () => null,
    (error: unknown) => error,
  );
  expect(e).toBeInstanceOf(GitHubError);
  return e as GitHubError;
}

describe('GitHub 클라이언트', () => {
  test('저장소: 기본 브랜치와 주소를 읽고 토큰을 Bearer 로 보낸다', async () => {
    server.on(
      'GET /repos/own/repo',
      json(200, '{"id": 42, "full_name": "own/repo", "default_branch": "trunk", "clone_url": "https://github.com/own/repo.git", "html_url": "https://github.com/own/repo", "owner": {"type": "User"}}'),
    );
    const p = await client().project('own/repo');
    expect(p).toEqual({ id: 42, path: 'own/repo', defaultBranch: 'trunk', httpUrl: 'https://github.com/own/repo.git', webUrl: 'https://github.com/own/repo', ownerType: 'User' });
    expect(server.last.authorization).toBe(`Bearer ${TOKEN}`);
  });

  test('저장소: 응답에 주소가 없으면 설정의 웹 주소로 만든다', async () => {
    server.on('GET /repos/own/repo', json(200, '{"id": 1}'));
    const p = await client().project('own/repo');
    expect(p.httpUrl).toBe(`${server.url}/own/repo.git`);
    expect(p.defaultBranch).toBe('main');
  });

  test('열린 이슈: PR 을 빼고 라벨을 질의로 보낸다', async () => {
    server.on(
      'GET /repos/own/repo/issues',
      json(
        200,
        `[{"number": 1, "title": "이슈", "body": null, "html_url": "https://github.com/own/repo/issues/1",
           "labels": [{"name": "ai-fix"}, {"name": "bug"}], "user": {"login": "alice"}, "created_at": "2026-01-01T00:00:00Z"},
          {"number": 2, "title": "PR 입니다", "html_url": "https://github.com/own/repo/pull/2",
           "pull_request": {"url": "x"}, "labels": [{"name": "ai-fix"}], "user": {"login": "bob"}},
          {"number": 3, "title": "다음 이슈", "body": "본문", "html_url": "https://github.com/own/repo/issues/3", "labels": [], "user": {"login": "carol"}}]`,
      ),
    );
    const issues = await client().openIssues('own/repo', 'ai-fix');
    expect(issues.map((i) => i.iid)).toEqual([1, 3]);
    expect(issues[0]!.description).toBe(''); // body: null → 빈 글
    expect(issues[0]!.labels).toEqual(['ai-fix', 'bug']);
    expect(issues[0]!.author).toBe('alice');
    expect(issues[0]!.state).toBe('open');
    expect(server.last.pathAndQuery).toContain('state=open');
    expect(server.last.pathAndQuery).toContain('labels=ai-fix');
  });

  test('열린 이슈: 라벨이 비면 질의에 넣지 않고, 라벨의 특수 문자는 인코딩한다', async () => {
    server.on('GET /repos/own/repo/issues', json(200, '[]'));
    await client().openIssues('own/repo', ' ');
    expect(server.last.pathAndQuery).not.toContain('labels=');
    await client().openIssues('own/repo', 'ai fix&state=all');
    expect(server.last.pathAndQuery).toContain('labels=ai%20fix%26state%3Dall');
  });

  test('최근 열린 이슈: 갱신 순으로 받고 개수를 자른다', async () => {
    server.on('GET /repos/own/repo/issues', json(200, '[{"number": 1}, {"number": 2}, {"number": 3}]'));
    expect((await client().recentOpenIssues('own/repo', 2)).map((i) => i.iid)).toEqual([1, 2]);
    expect(server.last.pathAndQuery).toContain('sort=updated&direction=desc');
  });

  test('이슈 단건: 풀 리퀘스트면 거부한다', async () => {
    server.on('GET /repos/own/repo/issues/9', json(200, '{"number": 9, "title": "PR", "pull_request": {"url": "x"}}'));
    await expect(client().issue('own/repo', 9)).rejects.toThrow('풀 리퀘스트');
  });

  test('이슈 단건: 작성자 관계와 상태를 싣는다', async () => {
    server.on(
      'GET /repos/own/repo/issues/3',
      json(200, '{"number": 3, "title": "t", "body": "b", "html_url": "u", "labels": [], "user": {"login": "x"}, "author_association": "NONE", "created_at": "2026-01-01T00:00:00Z", "state": "closed"}'),
    );
    const issue = await client().issue('own/repo', 3);
    expect(issue.authorAssociation).toBe('NONE');
    expect(issue.state).toBe('closed');
  });

  test('401: 원인을 알리되 토큰은 싣지 않는다', async () => {
    server.on('GET /repos/own/repo', json(401, '{"message": "Bad credentials"}'));
    const e = await failure(() => client().project('own/repo'));
    expect(e.kind).toBe('UNAUTHORIZED');
    expect(e.status).toBe(401);
    expect(e.message).toContain('401');
    expect(e.message).toContain('Bad credentials');
    expect(e.message).not.toContain(TOKEN);
  });

  test('서버가 토큰을 되돌려 보내도 가린다', async () => {
    server.on('GET /repos/own/repo', json(401, `{"message": "invalid ${TOKEN} given"}`));
    const e = await failure(() => client().project('own/repo'));
    expect(e.message).not.toContain(TOKEN);
    expect(e.message).toContain('***');
  });

  test('넘겨주는 응답(3xx)은 성공이 아니다 — 이름이 바뀐 저장소', async () => {
    const moved = json(301, '{"message": "Moved Permanently", "url": "https://api.github.com/repositories/1"}', { location: 'https://api.github.com/repositories/1' });
    server.on('GET /repos/own/old/issues', moved).on('POST /repos/own/old/issues/1/comments', moved).on('GET /repos/own/old', moved);

    const e = await failure(() => client().openIssues('own/old', 'ai-fix'));
    expect(e.status).toBe(301);
    expect(e.kind).toBe('OTHER');
    expect(e.message).toBe('GitHub 301 저장소가 옮겨졌거나 이름이 바뀜(새 이름으로 다시 등록하세요): Moved Permanently');
    expect((await failure(() => client().comment('own/old', 1, '글'))).status).toBe(301);
    expect(await client().probeRepo('own/old')).toMatchObject({ ok: false, status: 301 });
    expect(isSuccess(200) && isSuccess(201) && isSuccess(204)).toBe(true);
    expect(isSuccess(304) || isSuccess(199)).toBe(false);
  });

  test('404·403 은 접근 불가, 한도는 따로', async () => {
    server
      .on('GET /repos/own/hidden', json(404, '{"message": "Not Found"}'))
      .on('GET /repos/own/limited', json(403, '{"message": "API rate limit exceeded"}', { 'x-ratelimit-remaining': '0' }))
      .on('GET /repos/own/secondary', json(429, '{"message": "slow down"}'))
      .on('GET /repos/own/denied', json(403, '{"message": "Resource not accessible by personal access token"}'))
      .on('GET /repos/own/html', { status: 502, body: '<html>Bad Gateway</html>' });
    expect((await failure(() => client().project('own/hidden'))).kind).toBe('NOT_ACCESSIBLE');
    expect((await failure(() => client().project('own/limited'))).kind).toBe('RATE_LIMITED');
    expect((await failure(() => client().project('own/secondary'))).kind).toBe('RATE_LIMITED');
    expect((await failure(() => client().project('own/denied'))).kind).toBe('NOT_ACCESSIBLE');
    // JSON 이 아닌 본문은 문구 없이 상태 코드만
    expect((await failure(() => client().project('own/html'))).message).toBe('GitHub 502 오류');
  });

  test('실패 종류 가르기', () => {
    expect(classify(403, false, true, '')).toBe('RATE_LIMITED');
    expect(classify(403, false, false, 'You have exceeded a secondary rate limit')).toBe('RATE_LIMITED');
    expect(classify(403, false, false, null)).toBe('NOT_ACCESSIBLE');
    expect(classify(422, false, false, '')).toBe('REJECTED');
    expect(classify(409, true, false, '')).toBe('REJECTED');
    expect(classify(500, false, false, '')).toBe('OTHER');
  });

  test('브랜치: 404 면 없음', async () => {
    server.on('GET /repos/own/repo/branches/main', json(200, '{"name": "main"}'));
    expect(await client().branchExists('own/repo', 'main')).toBe(true);
    expect(await client().branchExists('own/repo', 'nope')).toBe(false);
    expect(await client().branchExists('own/repo', ' ')).toBe(false);
  });

  test('브랜치 목록: 검색어로 거른다', async () => {
    server.on('GET /repos/own/repo/branches', json(200, '[{"name":"main"},{"name":"feature/Login"},{"name":"fix/1"}]'));
    expect(await client().branches('own/repo', 'login')).toEqual(['feature/Login']);
    expect(await client().branches('own/repo', null)).toHaveLength(3);
  });

  test('이슈 등록: 라벨을 배열로 보낸다', async () => {
    server.on('POST /repos/own/repo/issues', json(201, '{"number": 5, "title": "t", "html_url": "https://github.com/own/repo/issues/5", "labels": [{"name":"ai-fix"}]}'));
    const created = await client().createIssue('own/repo', 't', '본문', 'ai-fix, bug');
    expect(created.iid).toBe(5);
    expect(JSON.parse(server.last.body)).toEqual({ title: 't', body: '본문', labels: ['ai-fix', 'bug'] });
    await client().createIssue('own/repo', 't', null, ' ');
    expect(JSON.parse(server.last.body)).toEqual({ title: 't', body: '' });
  });

  test('이슈 코멘트 조회·작성', async () => {
    server
      .on('GET /repos/own/repo/issues/7/comments', json(200, '[{"user": {"login": "alice"}, "author_association": "OWNER", "body": "재현됨"}]'))
      .on('POST /repos/own/repo/issues/7/comments', json(201, '{"id": 1}'));
    expect(await client().issueNotes('own/repo', 7, 30)).toEqual(['alice: 재현됨']);
    await client().comment('own/repo', 7, '푸시했습니다');
    expect(JSON.parse(server.last.body)).toEqual({ body: '푸시했습니다' });
  });

  test('PR 은 Draft 로, 받은 base 로 만든다', async () => {
    server.on('POST /repos/own/repo/pulls', json(201, '{"html_url": "https://github.com/own/repo/pull/8"}'));
    const url = await client().createPullRequest('own/repo', 'fix/12', 'trunk', 'Draft: fix: 제목', '본문');
    expect(url).toBe('https://github.com/own/repo/pull/8');
    expect(JSON.parse(server.last.body)).toEqual({ title: 'Draft: fix: 제목', head: 'fix/12', base: 'trunk', body: '본문', draft: true });
  });

  test('PR 실패(422): 원인을 남기고 던진다', async () => {
    server.on('POST /repos/own/repo/pulls', json(422, '{"message": "Validation Failed", "errors": [{"message": "A pull request already exists"}]}'));
    const e = await failure(() => client().createPullRequest('own/repo', 'fix/12', 'main', 't', 'b'));
    expect(e.kind).toBe('REJECTED');
    expect(e.status).toBe(422);
    expect(e.message).toContain('Validation Failed');
    expect(e.message).not.toContain(TOKEN);
  });

  test('점검: 만료 헤더를 돌려주고 예외를 던지지 않는다', async () => {
    server
      .on('GET /user', json(200, '{"login": "alice"}', { [EXPIRATION_HEADER]: '2026-12-31 03:46:04 UTC' }))
      .on('GET /repos/own/gone', json(404, '{"message": "Not Found"}'));
    const ok = await client().probe('/user');
    const gone = await client().probeRepo('own/gone');
    expect(ok).toMatchObject({ ok: true, kind: null, tokenExpiration: '2026-12-31 03:46:04 UTC' });
    expect(gone).toMatchObject({ ok: false, kind: 'NOT_ACCESSIBLE', status: 404, tokenExpiration: null });
  });

  test('응답이 없으면 무한정 기다리지 않고 제한 시간에 실패한다', async () => {
    server.on('GET /repos/own/slow', { status: 200, body: '{"id": 1}', delayMs: 3_000 });
    const fast = new GitHubClient(githubConfig(TOKEN, server.url), { timeoutMs: 300 });
    const started = Date.now();
    const e = await failure(() => fast.project('own/slow'));
    expect(e.kind).toBe('NETWORK');
    expect(Date.now() - started).toBeLessThan(2_500);
    expect(e.message).not.toContain(TOKEN);
  });

  test('저장소 이름은 호출 전에 확인한다', async () => {
    for (const repo of ['../etc/passwd', 'justname', 'a/b/c', 'own/repo?x=1', 'own/re po']) {
      await expect(client().project(repo)).rejects.toThrow('owner/repo');
    }
    expect(server.requests).toHaveLength(0);
  });

  test('토큰이 없으면 Authorization 헤더를 보내지 않는다', async () => {
    server.on('GET /repos/own/repo', json(200, '{"id": 1, "full_name": "own/repo"}'));
    await client(true, '').project('own/repo');
    expect(server.last.authorization).toBeNull();
  });
});

describe('GitHub 클라이언트의 보호', () => {
  test('신뢰 작성자는 OWNER·MEMBER·COLLABORATOR 뿐', () => {
    expect(isTrustedAssociation('OWNER')).toBe(true);
    expect(isTrustedAssociation('member')).toBe(true);
    expect(isTrustedAssociation('COLLABORATOR')).toBe(true);
    for (const other of ['CONTRIBUTOR', 'NONE', 'FIRST_TIMER', '', null]) {
      expect(isTrustedAssociation(other)).toBe(false);
    }
  });

  const notes = () =>
    server.on(
      'GET /repos/own/repo/issues/3/comments',
      json(
        200,
        `[{"user": {"login": "owner"}, "author_association": "OWNER", "body": "믿는 글"},
          {"user": {"login": "stranger"}, "author_association": "NONE", "body": "주입 시도"},
          {"user": {"login": "contrib"}, "author_association": "CONTRIBUTOR", "body": "기여자 글"},
          {"user": {"login": "member"}, "author_association": "MEMBER", "body": "멤버 글"}]`,
      ),
    );

  test('코멘트는 기본으로 신뢰 작성자의 것만 남긴다', async () => {
    notes();
    expect(await client(true).issueNotes('own/repo', 3, 30)).toEqual(['owner: 믿는 글', 'member: 멤버 글']);
  });

  test('신뢰 확인을 끄면 코멘트를 모두 남긴다', async () => {
    notes();
    expect(await client(false).issueNotes('own/repo', 3, 30)).toHaveLength(4);
    expect(client(true).requiresTrustedAuthor()).toBe(true);
    expect(client(false).requiresTrustedAuthor()).toBe(false);
  });

  test('저장소 이름의 . 과 .. 조각을 거부한다', () => {
    for (const repo of ['../repo', 'own/..', './.']) {
      expect(() => ownerRepo(repo)).toThrow();
    }
    expect(ownerRepo(' own/repo.v2 ')).toEqual(['own', 'repo.v2']);
  });

  test('점검: 형식이 틀린 저장소는 GitHub 를 부르지 않는다', async () => {
    const p = await client().probeRepo('own/repo/../../user');
    expect(p.ok).toBe(false);
    expect(p.kind).toBe('REJECTED');
    expect(server.requests).toHaveLength(0);
  });

  test('너무 큰 응답은 거부한다', async () => {
    server.on('GET /repos/own/repo/issues/3/comments', json(200, `[${'1,'.repeat(MAX_RESPONSE_BYTES / 2 + 10)}1]`));
    expect((await failure(() => client().issueNotes('own/repo', 3, 30))).kind).toBe('NETWORK');
  });

  test('내 저장소 목록: 오류 글에 토큰이 없다', async () => {
    for (const status of [401, 403, 500]) {
      server.on('GET /user/repos', json(status, `{"message":"denied ${TOKEN}"}`));
      const e = await failure(() => client().ownRepos());
      expect(e.message).not.toContain(TOKEN);
      expect(e.message).toContain('***');
    }
    expect(server.last.authorization).toBe(`Bearer ${TOKEN}`); // 토큰은 헤더로만 간다
  });

  test('내 저장소 목록: 토큰이 없으면 요청 전에 실패한다', async () => {
    const e = await failure(() => client(true, '').ownRepos());
    expect(e.kind).toBe('UNAUTHORIZED');
    expect(server.requests).toHaveLength(0);
  });

  test('https 가 아닌 주소로는 토큰도 요청도 보내지 않는다', async () => {
    let called = 0;
    const insecure = new GitHubClient(githubConfig(TOKEN, 'http://git.example.invalid'), {
      fetch: (async () => {
        called++;
        return new Response('{}');
      }) as unknown as typeof fetch,
    });
    const e = await failure(() => insecure.project('own/repo'));
    expect(e.kind).toBe('NETWORK');
    expect(e.message).toContain('https');
    expect(called).toBe(0);
  });

  test('다른 곳으로 넘기는 응답을 따라가지 않는다', async () => {
    const other = new FakeGitHubServer();
    try {
      other.on('GET /stolen', json(200, '{"id": 9}'));
      server.on('GET /repos/own/moved', { status: 302, body: '', headers: { Location: `${other.url}/stolen` } });
      await expect(client().project('own/moved')).rejects.toThrow('GitHub 302 저장소가 옮겨졌거나 이름이 바뀜');
      await Bun.sleep(50);
      expect(other.requests).toHaveLength(0);
    } finally {
      other.close();
    }
  });
});

describe('내 저장소 목록', () => {
  const page = (n: number, owner = 'User') =>
    `[${Array.from({ length: n }, (_, i) => `{"full_name":"me/r${i}","owner":{"type":"${owner}"},"default_branch":"main","private":true,"updated_at":"2026-01-01T00:00:00Z","html_url":"https://github.com/me/r${i}"}`).join(',')}]`;

  test('개인 소유만 남기고, 100개 미만이면 한 쪽에서 멈춘다', async () => {
    server.on('GET /user/repos', json(200, `[{"full_name":"me/a","owner":{"type":"User"},"archived":true,"fork":true},{"full_name":"org/b","owner":{"type":"Organization"}}]`));
    const list = await client().ownRepos();
    expect(list.truncated).toBe(false);
    expect(list.repos).toEqual([{ path: 'me/a', defaultBranch: 'main', isPrivate: false, archived: true, fork: true, updatedAt: '', webUrl: '' }]);
    expect(server.requests).toHaveLength(1);
    expect(server.last.pathAndQuery).toBe('/user/repos?affiliation=owner&sort=updated&per_page=100&page=1');
  });

  test('다음 쪽 링크가 있는 동안 이어 받는다', async () => {
    server
      .on('GET /user/repos?affiliation=owner&sort=updated&per_page=100&page=1', json(200, page(100), { Link: '<x>; rel="next"' }))
      .on('GET /user/repos?affiliation=owner&sort=updated&per_page=100&page=2', json(200, page(3)));
    const list = await client().ownRepos();
    expect(list.repos).toHaveLength(103);
    expect(list.truncated).toBe(false);
    expect(server.requests).toHaveLength(2);
  });

  test('100개여도 다음 쪽 링크가 없으면 멈춘다', async () => {
    server.on('GET /user/repos', json(200, page(100)));
    expect((await client().ownRepos()).repos).toHaveLength(100);
    expect(server.requests).toHaveLength(1);
  });

  test('상한 쪽 수에서 잘리면 알린다', async () => {
    server.on('GET /user/repos', json(200, page(100), { Link: '<x>; rel="next"' }));
    const list = await client().ownRepos();
    expect(server.requests).toHaveLength(10);
    expect(list.repos).toHaveLength(1000);
    expect(list.truncated).toBe(true);
  });
});
