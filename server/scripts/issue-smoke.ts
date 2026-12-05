/**
 * 이슈 에이전트를 처음부터 Draft PR 까지 실제로 돌려 본다(토큰을 쓴다 — CI 에서는 돌리지 않는다).
 * 사용: bun run issue:smoke [--serve]   (--serve: 끝난 뒤 서버를 띄워 둔다 — 결과를 에이전트 화면으로 본다)
 *
 * 진짜인 것: 기동 조립(`createServices`)·HTTP API·상태 기계·git(clone·worktree·커밋·푸시)·Claude Code(haiku).
 * 가짜인 것: GitHub API(이 스크립트가 띄우는 작은 서버)와 원격 저장소(임시 폴더의 bare 저장소).
 * 실제 GitHub 저장소에서의 확인은 토큰과 시험 저장소가 있어야 하므로 사람이 한다.
 *
 * 로그인된 Claude Code 가 설치돼 있어야 한다. 임시 폴더에서 돌리고, 끝나면 폴더를 지운다.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createServices } from '../src/boot/services.ts';
import { loadConfig } from '../src/config/config.ts';
import { openDatabase } from '../src/db/database.ts';
import { createHandler } from '../src/http/app.ts';
import { listen } from '../src/http/listen.ts';
import { cleanEnv } from '../src/platform/child-env.ts';

const REPO = 'acme/demo';
const MODEL = 'haiku';
const STEP_TIMEOUT_MS = 8 * 60_000;

const root = mkdtempSync(join(tmpdir(), 'dev-agent-issue-smoke-'));
process.on('exit', () => rmSync(root, { recursive: true, force: true }));

function git(cwd: string, ...args: string[]): string {
  const r = Bun.spawnSync(['git', '-c', 'user.name=smoke', '-c', 'user.email=smoke@example.com', ...args], { cwd, env: cleanEnv() });
  if (r.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} 실패: ${r.stderr.toString()}`);
  }
  return r.stdout.toString();
}

// ── 원격 저장소(bare): 오타가 든 파일 하나
const seed = join(root, 'seed');
const origin = join(root, 'origin.git');
mkdirSync(seed);
writeFileSync(join(seed, 'greet.js'), "function greet(name) {\n  return 'Helo, ' + name + '!';\n}\n\nmodule.exports = { greet };\n");
writeFileSync(join(seed, 'README.md'), '# demo\n\n인사말을 만드는 작은 모듈.\n');
git(seed, 'init', '-q', '-b', 'main');
git(seed, 'add', '.');
git(seed, 'commit', '-q', '-m', 'init');
git(root, 'clone', '-q', '--bare', seed, origin);

// ── 가짜 GitHub API
const ISSUE = {
  number: 1,
  title: '인사말 오타',
  body: "`greet.js` 의 인사말이 'Helo' 로 잘못 적혀 있습니다. 'Hello' 로 고쳐 주세요. 다른 것은 바꾸지 않습니다.",
  html_url: `https://github.example/${REPO}/issues/1`,
  labels: [{ name: 'ai-fix' }],
  user: { login: 'smoke' },
  author_association: 'OWNER',
  created_at: '2026-11-16T00:00:00Z',
  state: 'open',
};
const posted: { path: string; body: Record<string, unknown> }[] = [];
// 가짜 서버도 `listen` 으로 띄운다(Bun 의 기본 유휴 제한 10초가 단계 사이에 조용한 연결을 끊지 않게)
const github = listen(0);
github.serve(async (req) => {
  const path = new URL(req.url).pathname;
  const reply = (body: unknown, status = 200) => Response.json(body, { status });
  if (req.method === 'POST') {
    posted.push({ path, body: (await req.json()) as Record<string, unknown> });
    return path.endsWith('/pulls') ? reply({ html_url: `https://github.example/${REPO}/pull/1` }, 201) : reply({}, 201);
  }
  switch (path) {
    case `/repos/${REPO}`:
      return reply({ id: 1, full_name: REPO, default_branch: 'main', clone_url: origin, html_url: `https://github.example/${REPO}`, owner: { type: 'User' } });
    case `/repos/${REPO}/issues`:
      return reply([ISSUE]);
    case `/repos/${REPO}/issues/1`:
      return reply(ISSUE);
    case `/repos/${REPO}/issues/1/comments`:
      return reply([]);
    default:
      return reply({ message: 'Not Found' }, 404);
  }
});

// ── 앱(임시 홈)
const home = join(root, 'home');
mkdirSync(home);
const env = {
  ...cleanEnv(),
  ISSUE_ENABLED: 'true',
  ISSUE_PROJECTS: REPO,
  ISSUE_PREFETCH: 'false',
  ISSUE_AGENT_MODEL: MODEL,
  ISSUE_AGENT_EFFORT: 'low',
  ISSUE_VERIFY_MODEL: MODEL,
  ISSUE_VERIFY_EFFORT: 'low',
  ISSUE_VERIFY_MAX_RETRIES: '1',
  GITHUB_TOKEN: 'smoke-token',
  GITHUB_API_URL: `http://127.0.0.1:${github.port}`,
};
const database = openDatabase(home);
const listener = listen(0);
const config = { ...loadConfig(env, new Map(), home), port: listener.port };
const services = createServices(config, database);
await services.start();
listener.serve(createHandler(config, { status: services.status, routes: services.routes }));
const BASE = `http://127.0.0.1:${config.port}`;

const failures: string[] = [];
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? '확인' : '실패'}  ${name}${detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(name);
  }
}

async function api(method: string, path: string, form?: Record<string, string>): Promise<any> {
  const res = await fetch(BASE + path, { method, body: form === undefined ? undefined : new URLSearchParams(form) });
  if (!res.ok) {
    throw new Error(`${method} ${path} → ${res.status}`);
  }
  return res.json();
}

interface SessionJson {
  id: number;
  state: string;
  designText: string | null;
  changeSummary: string | null;
  verifyResult: string | null;
  branchName: string | null;
  commitSha: string | null;
  prUrl: string | null;
  lastError: string | null;
  workType: string | null;
}

async function session(): Promise<SessionJson | null> {
  return (await api('GET', '/api/agent/sessions/1?limit=1')).session;
}

/** 세션이 `states` 중 하나가 될 때까지 기다린다. 실패·중단으로 끝나면 바로 돌려준다. */
async function waitFor(states: string[]): Promise<SessionJson> {
  const until = Date.now() + STEP_TIMEOUT_MS;
  let last = '';
  for (;;) {
    const s = await session();
    if (s !== null && s.state !== last) {
      last = s.state;
      console.log(`    … ${s.state}`);
    }
    if (s !== null && (states.includes(s.state) || s.state === 'FAILED' || s.state === 'ABORTED')) {
      return s;
    }
    if (Date.now() > until) {
      throw new Error(`${states.join('·')} 을(를) 기다리다 시간 초과(지금 ${last})`);
    }
    await Bun.sleep(1000);
  }
}

// 실시간 이벤트가 오는지도 함께 본다
let streamed = 0;
const stream = new AbortController();
void (async () => {
  try {
    const res = await fetch(`${BASE}/api/agent/stream`, { signal: stream.signal });
    const decoder = new TextDecoder();
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      streamed += decoder.decode(chunk).split('event: event').length - 1;
    }
  } catch {
    // 끝낼 때 끊는다
  }
})();

try {
  console.log('1) 스캔 → 분석 → 설계 확인');
  const scan = await api('POST', `/api/issues-command?cmd=${encodeURIComponent('스캔')}`);
  check('스캔이 이슈를 큐에 넣는다', scan.result === '이슈 스캔 완료 — 1건 큐 추가.', scan.result);
  let s = await waitFor(['DESIGN_WAIT']);
  check('설계 확인 대기', s.state === 'DESIGN_WAIT', s.lastError ?? '');
  check('설계안이 있다', (s.designText ?? '').trim().length > 50);
  const overview = await api('GET', '/api/agent/overview');
  check('현황: 활성 세션', overview.activeRef === `${REPO}#1` && overview.activeState === 'DESIGN_WAIT');

  if (s.state === 'DESIGN_WAIT') {
    console.log('2) 진행 → 수정 → 검증 → 리뷰 확인');
    const reply = await api('POST', '/api/issues-reply', { text: '진행', sessionId: '1' });
    check('답변 접수', String(reply.result).startsWith(`${REPO}#1 에 답변을 전달했습니다`), reply.result);
    s = await waitFor(['REVIEW_WAIT']);
    check('리뷰 확인 대기', s.state === 'REVIEW_WAIT', s.lastError ?? '');
    check('변경 요약이 있다', (s.changeSummary ?? '').includes('## 변경 요약'));
    check('검증을 돌렸다', /^(✅ 검증 통과|❌ 검증 실패)/.test(s.verifyResult ?? ''), (s.verifyResult ?? '').split('\n')[0]);
    const diff = await api('GET', '/api/agent/sessions/1/diff');
    check('작업트리 diff 에 수정이 있다', diff.available === true && String(diff.diff).includes('Hello'));
  }

  if (s.state === 'REVIEW_WAIT') {
    console.log('3) 진행 → 푸시 → Draft PR');
    await api('POST', '/api/issues-reply', { text: '진행', sessionId: '1' });
    s = await waitFor(['DONE']);
    check('완료', s.state === 'DONE', s.lastError ?? '');
    const branch = s.branchName ?? '';
    check('컨벤션 브랜치', /^(feature|fix|refactor|doc|hotfix)\/1$/.test(branch), branch);
    if (branch !== '' && s.state === 'DONE') {
      check('원격 브랜치에 수정이 올라갔다', git(origin, 'show', `${branch}:greet.js`).includes("'Hello, '"));
      const message = git(origin, 'log', '-1', '--format=%B', branch);
      check('커밋 메시지: 컨벤션 제목 + Resolves', /^(feat|fix|docs|style|refactor|test|chore)(\(.+\))?: /.test(message) && message.includes('Resolves #1'), message.split('\n')[0]);
      check('기본 브랜치는 그대로다', git(origin, 'show', 'main:greet.js').includes("'Helo, '"));
    }
    const pull = posted.find((p) => p.path === `/repos/${REPO}/pulls`);
    check('Draft PR 을 만들었다', pull !== undefined && pull.body.draft === true && pull.body.base === 'main' && pull.body.head === branch);
    check('PR 제목은 Draft: 로 시작한다', String(pull?.body.title ?? '').startsWith('Draft: '), String(pull?.body.title ?? ''));
    check('이슈에 코멘트를 남겼다', posted.some((p) => p.path === `/repos/${REPO}/issues/1/comments`));
    check('세션에 PR 주소가 남았다', s.prUrl === `https://github.example/${REPO}/pull/1`);
    check('작업트리를 치웠다', !existsSync(join(home, 'work', 'acme__demo__wt', 'issue-1')));
    const committed = await api('GET', '/api/agent/sessions/1/diff');
    check('푸시 뒤에는 커밋 diff 를 보여 준다', committed.available === true && String(committed.diff).includes('Hello'));
  }

  check('실시간 이벤트를 받았다', streamed > 10, `${streamed}건`);
  const status = await api('GET', '/api/system/status');
  check('끝난 뒤에는 바쁘지 않다', status.busy === 0);
} catch (e) {
  check('끝까지 돈다', false, (e as Error).message);
  const s = await session().catch(() => null);
  if (s !== null) {
    console.log(`    세션 상태 ${s.state}, 오류: ${s.lastError ?? '(없음)'}`);
  }
}

if (process.argv.includes('--serve')) {
  // 돌린 결과를 화면으로 본다(스테퍼·활동 로그·검증·Diff). Ctrl+C 로 끝낸다
  console.log(`\n화면: ${BASE}/agent.html#s=1  (Ctrl+C 로 끝낸다)`);
  await new Promise<void>((done) => {
    process.on('SIGINT', done);
    process.on('SIGTERM', done);
  });
}

stream.abort();
await services.stop();
await listener.server.stop(true);
await github.server.stop(true);
database.close();
console.log(failures.length === 0 ? '\n모두 확인했습니다.' : `\n실패 ${failures.length}건: ${failures.join(', ')}`);
process.exit(failures.length === 0 ? 0 : 1);
