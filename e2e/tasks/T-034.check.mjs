// T-034 화면 확인·스크린샷 스크립트 (탭 복귀 때 다시 읽기 · 변경 신호 `projects`). Playwright 테스트 묶음(*.spec.ts)이 아니라 단독 실행용이다.
// 전제: 앱이 8778 에서 떠 있다(e2e/scripts/start-app.sh, 끝나면 stop-app.sh — 8777 은 건드리지 않는다). QA 환경에 토큰이 없어
//       /api/issues-projects·/api/research/options·대상 추가 요청은 가로채 목 응답을 쓴다(나머지 API 는 실제 앱으로 통과).
// 실행: node e2e/tasks/T-034.check.mjs <스크린샷 출력 폴더>   예) node e2e/tasks/T-034.check.mjs docs/tasks/results/T-034
// 구성: A 셸 탭(플랫폼에서 추가 → 가려진 에이전트·리서치는 요청 0, 탭 이동 때 1회, 모델·effort·칩 유지)
//       B 다른 창(같은 컨텍스트의 두 번째 페이지)은 신호로 반영 / C 다시 읽기 실패 시 이전 목록 유지 / D 3크기 스크린샷·가로 넘침.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright-core');

const BASE = 'http://127.0.0.1:8778';
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const st = { projects: ['demo-group/alpha'], failProjects: false, failOptions: false, delays: [] };   // delays: 다음 /api/issues-projects 응답 지연(ms) 대기열
const hits = {};   // "<frame 문서 경로> <api>" → 횟수
const hitKey = (req, api) => { const fr = req.frame(); let f = ''; try { f = fr === fr.page().mainFrame() ? 'main:' + (fr.page().__tag || '') : new URL(fr.url()).pathname; } catch (e) {} return f + ' ' + api; };
const count = (doc, api) => hits[doc + ' ' + api] || 0;

async function mock(ctx) {
  await ctx.route('**/api/**', async route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    if (p === '/api/issues-projects') {
      hits[hitKey(req, p)] = count(hitKey(req, p).split(' ')[0], p) + 1;
      if (st.failProjects) return json({ error: 'x' }, 500);
      const delay = st.delays.length ? st.delays.shift() : 0;
      const body = { enabled: true, projects: st.projects.map((path, i) => ({ id: i + 1, path, defaultBranch: 'main', webUrl: 'https://github.com/' + path })) };   // 응답 내용은 요청 시점 스냅샷
      if (delay) await sleep(delay);
      return json(body);
    }
    if (p === '/api/research/options') {
      hits[hitKey(req, p)] = count(hitKey(req, p).split(' ')[0], p) + 1;
      if (st.failOptions) return json({ error: 'x' }, 500);
      return json({ enabled: true, projects: st.projects, models: ['opus', 'sonnet'], efforts: ['medium', 'high'], defaultModel: 'opus', defaultEffort: 'medium', defaultVerify: true, timeoutMin: 30, maxTurns: 60 });
    }
    if (p === '/api/issues-projects/add') {
      const path = new URLSearchParams(req.postData() || '').get('path');
      if (!st.projects.includes(path)) st.projects.push(path);
      return json({ result: path + ' 를 대상 프로젝트에 추가했습니다.' });
    }
    if (p === '/api/research/branches') return json({ defaultBranch: 'main', branches: ['main'] });
    return route.continue();
  });
}
const go = (page, path) => page.evaluate(p => window.UI.go(p), path);
const frameOf = (page, doc) => page.frames().find(f => f !== page.mainFrame() && new URL(f.url()).pathname === doc);
const reset = () => Object.keys(hits).forEach(k => delete hits[k]);

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await mock(ctx);
const page = await ctx.newPage();
await page.goto(BASE + '/platform.html');
await page.waitForSelector('#projList');

// ---- A. 셸 탭 ----
await go(page, '/agent.html'); await sleep(1500);
await go(page, '/research.html'); await sleep(1500);
const rf = frameOf(page, '/research.html');
await rf.waitForSelector('#projChips .pc');
// 리서치에서 프로젝트·모델·effort 고르고 질문 입력
await rf.selectOption('#projChips select[aria-label="프로젝트 추가"]', "demo-group/alpha", { timeout: 1000 }).catch(() => {});
await rf.selectOption('#mdl', 'sonnet'); await rf.selectOption('#eff', 'high');
const chipsBefore = await rf.locator('#projChips .pc.sel').count();
await go(page, '/platform.html'); await sleep(500);
reset();
await page.fill('#projIn', 'demo-group/beta'); await page.click('#projAddBtn');
await page.waitForFunction(() => document.querySelector('#projList').textContent.includes('beta'));
await sleep(800);
check(count('/agent.html', '/api/issues-projects') === 0, 'A1 가려진 에이전트: 대상 요청 0 (실제 ' + count('/agent.html', '/api/issues-projects') + ')');
check(count('/research.html', '/api/research/options') === 0, 'A2 가려진 리서치: options 요청 0 (실제 ' + count('/research.html', '/api/research/options') + ')');
await go(page, '/agent.html'); await sleep(1000);
check(count('/agent.html', '/api/issues-projects') === 1, 'A3 에이전트가 보일 때 대상 1회 (실제 ' + count('/agent.html', '/api/issues-projects') + ')');
const af = frameOf(page, '/agent.html');
check((await af.evaluate(() => projects.join(','))) === 'demo-group/alpha,demo-group/beta', 'A4 에이전트 projects 갱신');
check((await af.locator('#pfilter option').allTextContents()).some(t => t.includes('beta')), 'A5 사이드바 프로젝트 필터에 beta');
await go(page, '/research.html'); await sleep(1000);
check(count('/research.html', '/api/research/options') === 1, 'A6 리서치가 보일 때 options 1회 (실제 ' + count('/research.html', '/api/research/options') + ')');
check((await rf.evaluate(() => options.projects.join(','))) === 'demo-group/alpha,demo-group/beta', 'A7 리서치 projects 갱신');
check((await rf.inputValue('#mdl')) === 'sonnet' && (await rf.inputValue('#eff')) === 'high', 'A8 모델·effort 선택 유지');
check((await rf.locator('#projChips .pc.sel').count()) === chipsBefore, 'A9 고른 칩 유지');
check((await rf.locator('#projChips .pc.add option').allTextContents()).some(t => t.includes('beta')), 'A10 「프로젝트 추가」 목록에 beta');
// 가려진 동안 반복 이동해도 폴링 없음
reset(); await sleep(3000);
check(Object.keys(hits).length === 0, 'A11 가만히 두면 추가 요청 없음 (새 폴링 없음)');

// ---- B. 다른 창 ----
const page2 = await ctx.newPage(); page2.__tag = 'p2';
await page2.goto(BASE + '/agent.html'); await page2.waitForSelector('#pfilter', { state: 'attached' }); await sleep(800);
await page.bringToFront(); await go(page, '/platform.html'); await sleep(300);
reset();
await page.fill('#projIn', 'demo-group/gamma'); await page.click('#projAddBtn');
await page2.waitForFunction(() => projects.includes('demo-group/gamma'), null, { timeout: 5000 }).then(() => check(true, 'B1 두 번째 창이 신호로 반영'), () => check(false, 'B1 두 번째 창이 신호로 반영'));
check(count('main:p2', '/api/issues-projects') === 1, 'B2 두 번째 창 요청 1회 (실제 ' + count('main:p2', '/api/issues-projects') + ')');
await page2.close();
await go(page, '/agent.html'); await sleep(800);   // 가려져 있던 에이전트 프레임이 gamma 를 읽는다

// ---- C. 실패 시 이전 목록 유지 ----
st.failProjects = true; st.failOptions = true;
await go(page, '/platform.html'); await sleep(300); reset();
await go(page, '/research.html'); await sleep(300); await go(page, '/platform.html'); await sleep(800);
check(count('main:', '/api/issues-projects') >= 1, 'C0a 플랫폼이 보일 때 다시 읽기를 시도했다(실패 응답)');
check((await page.locator('#projList .chip').count()) === 3 && (await page.locator('#projList .md-empty').count()) === 0 && (await page.textContent('#projCount')) === '3', 'C0 플랫폼: 다시 읽기 실패해도 칩 3개 유지(빈 문구 없음)');
await go(page, '/agent.html'); await sleep(800);
check((await af.evaluate(() => projects.length)) === 3, 'C1 에이전트: 다시 읽기 실패해도 이전 목록 유지');
await go(page, '/research.html'); await sleep(800);
check((await rf.evaluate(() => options.projects.length)) === 2 && (await rf.locator('#projChips .md-empty').count()) === 0, 'C2 리서치: 실패해도 이전 목록 유지(빈 문구 없음)');
st.failProjects = false; st.failOptions = false;

// ---- R2. 늦게 온 이전 응답은 버린다 ----
st.delays = [1500, 0];
await af.evaluate(() => { loadProjects(); });          // 느린 요청(이전 목록 스냅샷)
st.projects.push('demo-group/late');
await af.evaluate(() => { loadProjects(); });          // 빠른 요청(late 포함)
await sleep(2200);
check((await af.evaluate(() => projects.includes('demo-group/late'))), 'R2 에이전트: 늦게 온 이전 응답이 최신 목록을 덮지 않음');
st.delays = [];

// ---- R3. 가려진 동안 받은 신호는 3초 규칙과 무관하게 다음 표시 때 다시 읽는다 ----
{
  const c3 = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await mock(c3);
  const p3 = await c3.newPage();
  await p3.goto(BASE + '/platform.html'); await p3.waitForSelector('#projList');
  await p3.evaluate(() => window.UI._warm('/agent.html'));   // 가려진 채 미리 띄운다
  await sleep(1200);
  reset();
  await p3.fill('#projIn', 'demo-group/zeta'); await p3.click('#projAddBtn');   // 가려진 에이전트가 신호를 받는다
  await p3.waitForFunction(() => document.querySelector('#projList').textContent.includes('zeta'));
  check(count('/agent.html', '/api/issues-projects') === 0, 'R3a 가려진 동안 요청 0');
  await go(p3, '/agent.html'); await sleep(1000);
  check(count('/agent.html', '/api/issues-projects') === 1, 'R3b 막 띄운 탭도 신호가 있었으면 보일 때 1회 (실제 ' + count('/agent.html', '/api/issues-projects') + ')');
  const f3 = frameOf(p3, '/agent.html');
  check(await f3.evaluate(() => projects.includes('demo-group/zeta')), 'R3c 에이전트 projects 에 zeta 반영');
  await c3.close();
}

// ---- D. 3크기 스크린샷(저장 뒤 리서치 탭의 프로젝트 칩 부분)·넘침 ----
const profiles = [
  ['390', { ...devices['iPhone 13'], defaultBrowserType: undefined }],
  ['768', { ...devices['iPad Mini'], defaultBrowserType: undefined }],
  ['1440', { viewport: { width: 1440, height: 900 } }],
];
for (const [name, opts] of profiles) {
  const c = await browser.newContext(opts); await mock(c);
  const pg = await c.newPage();
  await pg.goto(BASE + '/platform.html'); await pg.waitForSelector('#projList');
  await go(pg, '/research.html'); await sleep(1500);
  const f = frameOf(pg, '/research.html'); await f.waitForSelector('#projChips .pc');
  await go(pg, '/platform.html'); await sleep(300);
  st.projects = ['demo-group/alpha']; await pg.fill('#projIn', 'demo-group/delta'); await pg.click('#projAddBtn');
  await sleep(500); await go(pg, '/research.html'); await sleep(1200);
  await f.selectOption('#projChips select[aria-label="프로젝트 추가"]', 'demo-group/delta', { timeout: 2000 }).catch(() => {});
  await sleep(300);
  const over = await f.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 0 || name === '768', `D 가로 넘침(${name}): ${over}px` + (name === '768' && over > 0 ? ' — 기존 결함 OI-40' : ''));
  const box = await f.locator('#projChips').boundingBox();
  await pg.screenshot({ path: `${OUT}/${name}.png`, clip: box ? { x: 0, y: Math.max(0, box.y - 70), width: opts.viewport.width, height: Math.min(opts.viewport.height - Math.max(0, box.y - 70), 260) } : undefined });
  await c.close();
}
await browser.close();
console.log(fails.length ? `\n실패 ${fails.length}건` : '\n전부 통과');
process.exit(fails.length ? 1 : 0);
