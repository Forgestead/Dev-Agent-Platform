import { test, expect, type Route } from '@playwright/test';
import { shot } from '../support/shot.ts';
import { collectConsoleErrors } from '../support/console.ts';
import { openScreen, reloadScreen } from '../support/screen.ts';

// Auto merge (3.7.0) settings on page-level fake APIs (the app's settings never change): the 「자동 병합」 section of
// 「설정 → 이슈 자동화」 (mode, numbers, risk paths, paused repositories, statistics) and the project setting
// 「배포 브랜치로도 자동 병합」. The merge gate in the agent screen's PR tab is TC-054 (pr-flow.spec.ts).

const PROJECT = 'demo-user/alpha';
const NOW = new Date().toISOString();
const XSS = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>';
// A reason with no place to break (the 390px check must still fit).
const LONG_WORD = 'unexpected_merge_detected_on_branch_develop_by_someone_outside_the_bot_while_waiting_for_ci';
const RISK_REFUSED = '위험 경로 2번째 줄 「!secret」: ! 는 쓸 수 없습니다 — 저장하지 않았습니다.';

const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const formOf = (route: Route) => Object.fromEntries(new URLSearchParams(route.request().postData() ?? ''));

test('TC-052 이슈 자동화의 자동 병합 절: 모드(켬은 확인)·숫자·위험 경로(거부 답 보임)·멈춘 저장소 다시 켜기·통계는 펼칠 때만', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const auto = {
    autoDesign: false,
    autoReview: false,
    verifyEnabled: true,
    reviewerEnabled: true,
    prAutomation: true,
    createPr: true,
    ciTimeoutMin: 60,
    ciFixMax: 2,
    deleteBranch: true,
    reviewLevel: 'low',
    reviewFixMax: 2,
    autoMerge: 'observe',
    mergeDailyCap: 10,
    maxDiffLines: 500,
    maxDiffFiles: 30,
    riskPaths: '',
    riskPathsBuiltin: ['/.github/', '/.claude/', 'CLAUDE.md', '*.lock', 'migrations/', '/Dockerfile'],
    mergePaused: [{ project: PROJECT, at: NOW, reason: `예상하지 못한 병합 (#34, abc1234) ${XSS} ${LONG_WORD}` }],
    autoMergeNote: '리뷰 수준이 「끔」이라 자동 병합하지 않습니다(관문의 리뷰 항목이 늘 걸립니다).' as string | null,
  };
  const saved: Record<string, string>[] = [];
  await page.route(/\/api\/issue-automation(\?|$)/, (route) => {
    if (route.request().method() !== 'POST') return json(route, auto);
    const form = formOf(route);
    saved.push(form);
    switch (form.which) {
      case 'autoMerge':
        auto.autoMerge = form.value ?? '';
        return json(route, { ok: true, result: `자동 병합 ${form.value}` });
      case 'mergeDailyCap':
      case 'maxDiffLines':
      case 'maxDiffFiles':
      case 'reviewFixMax':
        auto[form.which] = Number(form.value);
        return json(route, { ok: true, result: `${form.which} ${form.value}` });
      case 'riskPaths':
        if ((form.value ?? '').includes('!')) return json(route, { ok: false, result: RISK_REFUSED });
        auto.riskPaths = form.value ?? '';
        return json(route, { ok: true, result: '위험 경로를 저장했습니다.' });
      case 'mergeResume':
        auto.mergePaused = auto.mergePaused.filter((p) => p.project !== form.project);
        return json(route, { ok: true, result: `${form.project} 의 자동 병합을 다시 켰습니다.` });
      default:
        return json(route, { ok: false, result: `모르는 항목 ${form.which}` });
    }
  });
  const statsUrls: string[] = [];
  await page.route(/\/api\/issue-automation\/stats(\?|$)/, (route) => {
    statsUrls.push(route.request().url());
    return json(route, {
      days: 30,
      prs: 12,
      merged: { auto: 3, humanButton: 2, humanGithub: 1, unexpected: 1 },
      waiting: [
        { reason: 'CI 실패 — 사람 확인', count: 2 },
        { reason: `${XSS} ${LONG_WORD}`, count: 1 },
      ],
      reviews: { rounds: 9, important: 4, other: 7, fixed: 3, rebutted: 1 },
      observe: { wouldMerge: 5, humanMerged: 4, wouldHold: 6, held: [{ key: 'risk', count: 1 }, { key: 'ci', count: 4 }] },
    });
  });

  let ui = await openScreen(page, '/settings#s=automation');
  const sec = ui.locator('#autoMergeSec');
  const mode = sec.locator('#amMode');
  await expect(mode).toBeEnabled();
  await expect(mode).toHaveValue('observe');
  await expect(mode.locator('option')).toHaveText(['끔', '관찰', '켬']);
  await expect(sec.locator('#autoMergeNote')).toHaveText(auto.autoMergeNote ?? '');
  await expect(sec.locator('#amModeNote')).toContainText('관찰 — 관문을 평가해');
  await expect(sec.locator('#amDailyCap')).toHaveValue('10');
  await expect(sec.locator('#amMaxLines')).toHaveValue('500');
  await expect(sec.locator('#amMaxFiles')).toHaveValue('30');
  // The statistics are read only when the section is opened.
  expect(statsUrls).toEqual([]);

  // 「켬」 asks first (with the paused repositories); cancelling sends nothing and the choice goes back.
  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.dismiss();
  });
  await mode.selectOption('on');
  await expect.poll(() => asked).toContain('조건을 모두 통과한 PR 을 봇이 사람 확인 없이 병합합니다');
  expect(asked).toContain(`자동 병합을 멈춘 저장소 1개`);
  expect(asked).toContain(`- ${PROJECT}: 예상하지 못한 병합 (#34, abc1234)`);
  await expect(mode).toHaveValue('observe');
  expect(saved).toEqual([]);
  page.once('dialog', (d) => void d.accept());
  await mode.selectOption('on');
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toEqual({ which: 'autoMerge', value: 'on' });
  await expect(page.locator('.toast.warn', { hasText: '자동 병합 on' })).toBeVisible();
  await expect(mode).toHaveValue('on');
  await expect(sec.locator('#amModeNote')).toContainText('사람 확인 없이 병합');
  // Other choices save at once, without asking.
  await mode.selectOption('off');
  await expect.poll(() => saved.length).toBe(2);
  expect(saved[1]).toEqual({ which: 'autoMerge', value: 'off' });
  await expect(mode).toHaveValue('off');

  // Numbers: out of range is not sent (the value stays to be corrected); only the changed ones are sent, Enter saves.
  await sec.locator('#amDailyCap').fill('101');
  await sec.locator('#amNumSave').click();
  await expect(page.locator('.toast.err', { hasText: '0~100건' })).toBeVisible();
  await expect(sec.locator('#amDailyCap')).toHaveValue('101');
  expect(saved).toHaveLength(2);
  await sec.locator('#amDailyCap').fill(' 5 ');
  await sec.locator('#amMaxLines').fill('800');
  await sec.locator('#amMaxLines').press('Enter');
  await expect.poll(() => saved.length).toBe(4);
  expect(saved.slice(2)).toEqual([
    { which: 'mergeDailyCap', value: '5' },
    { which: 'maxDiffLines', value: '800' },
  ]);
  // After the save the fields show the server's values (' 5 ' → '5' — also tells the read after the save has arrived).
  await expect(sec.locator('#amDailyCap')).toHaveValue('5');
  await expect(sec.locator('#amMaxLines')).toHaveValue('800');
  await expect(sec.locator('#amMaxFiles')).toHaveValue('30');
  // The PR numbers above are another save button: a typed but unsaved auto-merge number survives it.
  await sec.locator('#amMaxFiles').fill('40');
  await ui.locator('#autoReviewFixMax').fill(' 3');
  await ui.locator('#autoNumSave').click();
  await expect.poll(() => saved.length).toBe(5);
  expect(saved[4]).toEqual({ which: 'reviewFixMax', value: '3' });
  await expect(ui.locator('#autoReviewFixMax')).toHaveValue('3'); // the read after that save has arrived
  await expect(sec.locator('#amMaxFiles')).toHaveValue('40');
  await sec.locator('#amMaxFiles').fill('30'); // back to the saved value (nothing to send for it later)

  // Risk paths: the fixed list is folded and read-only; a refused text stays with the server's answer (line number) under it.
  await expect(sec.locator('#amRisk')).toContainText('?·+·[]·{}·\\ 는 쓸 수 없음');
  const builtin = sec.locator('#amRiskBuiltin');
  await expect(builtin.locator('summary')).toHaveText('고정 목록 6줄 — 지울 수 없음');
  await expect(builtin.locator('pre')).toBeHidden();
  await builtin.locator('summary').click();
  await expect(builtin.locator('pre')).toContainText('/.github/');
  const risk = sec.locator('#amRiskPaths');
  await risk.fill('deploy/\n!secret');
  await sec.locator('#amRiskSave').click();
  await expect.poll(() => saved.length).toBe(6);
  expect(saved[5]).toEqual({ which: 'riskPaths', value: 'deploy/\n!secret' });
  await expect(sec.locator('#amRiskErr')).toHaveText(RISK_REFUSED);
  await expect(risk).toHaveValue('deploy/\n!secret');
  await shot(page, testInfo, 'risk-refused');
  await risk.fill('deploy/\nsecrets/');
  await sec.locator('#amRiskSave').click();
  await expect.poll(() => saved.length).toBe(7);
  expect(saved[6]).toEqual({ which: 'riskPaths', value: 'deploy/\nsecrets/' });
  await expect(page.locator('.toast.ok', { hasText: '위험 경로를 저장했습니다.' })).toBeVisible();
  await expect(sec.locator('#amRiskErr')).toHaveCount(0);
  await expect(risk).toHaveValue('deploy/\nsecrets/');

  // Paused repositories: the reason is server text (shown as text); 「다시 켜기」 asks with the reason, then sends the project.
  const paused = sec.locator(`#amPaused .amPz[data-project="${PROJECT}"]`);
  await expect(paused.locator('.amWhy')).toHaveText(`예상하지 못한 병합 (#34, abc1234) ${XSS} ${LONG_WORD}`);
  await expect(sec.locator('#amPaused').locator('img, script, svg, a, iframe')).toHaveCount(0);
  asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.accept();
  });
  await paused.getByRole('button', { name: '다시 켜기' }).click();
  await expect.poll(() => saved.length).toBe(8);
  expect(saved[7]).toEqual({ which: 'mergeResume', project: PROJECT });
  expect(asked).toContain(`${PROJECT} 의 자동 병합을 다시 켤까요?`);
  expect(asked).toContain('멈춘 까닭: 예상하지 못한 병합');
  await expect(sec.locator('#amPausedNone')).toBeVisible();
  await expect(paused).toHaveCount(0);

  // Statistics: read when opened (30 days), drawn as text.
  await sec.locator('#amStats > summary').click();
  await expect.poll(() => statsUrls.length).toBe(1);
  expect(new URL(statsUrls[0] ?? '').searchParams.get('days')).toBe('30');
  const stats = sec.locator('#amStatsBody');
  await expect(stats.locator('#amStatsTitle')).toHaveText('최근 30일 · PR 12개');
  await expect(stats.locator('tr[data-key="merged"] td')).toHaveText('자동 3 · 사람(병합 버튼) 2 · 사람(GitHub) 1 · 예상하지 못한 병합 1');
  await expect(stats.locator('tr[data-key="observe"] td')).toHaveText('자동이었다면 병합 5(그중 사람이 병합 4) · 자동이었다면 보류 6');
  await expect(stats.locator('tr[data-key="held"] td')).toHaveText('CI 통과 4 · 위험 규칙 1');
  await expect(stats.locator('tr[data-key="waiting"] li')).toHaveCount(2);
  await expect(stats.locator('tr[data-key="waiting"] li').nth(1)).toContainText(XSS);
  await expect(stats.locator('img, script, svg, a, iframe')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: unknown }).__pwned)).toBeUndefined();
  await shot(page, testInfo, 'auto-merge');

  // Every block open (fixed list, statistics) at 390px: no horizontal page scroll.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sec.locator('#amRiskSave')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // …and nothing sticks out of the section (a long hint spanning the number grid once pushed the inputs past the card).
  const outside = await sec.evaluate((el) => {
    const right = el.getBoundingClientRect().right;
    return [...el.querySelectorAll('input, select, textarea, button, td')].filter((e) => e.getBoundingClientRect().right > right + 0.5).map((e) => e.id || e.tagName);
  });
  expect(outside).toEqual([]);
  await shot(page, testInfo, 'auto-merge-narrow');
  await page.setViewportSize({ width: 1280, height: 800 });

  // Opening again reads again; a server without the statistics route says so in the section (no page error).
  await sec.locator('#amStats > summary').click(); // close
  await page.unroute(/\/api\/issue-automation\/stats(\?|$)/);
  await page.route(/\/api\/issue-automation\/stats(\?|$)/, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"없음"}' }));
  ui = await reloadScreen(page);
  await ui.locator('#amStats > summary').click();
  await expect(ui.locator('#amStatsErr')).toContainText('통계를 읽지 못했습니다');
  // The 404 above is the only console error expected (the browser logs failed requests).
  expect(errors.filter((e) => !e.includes('404'))).toEqual([]);
});

test('TC-053 대상 프로젝트 설정의 「배포 브랜치로도 자동 병합」: 안내, 바꿨을 때만 보낸다', { tag: ['@core'] }, async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  const posts: Record<string, string>[] = [];
  let amDeploy = false;
  let reads = 0;
  await page.route(/\/api\/issues-projects(\?|$)/, (route) =>
    json(route, { enabled: true, projects: [{ path: PROJECT, id: 1, webUrl: `https://github.com/${PROJECT}`, defaultBranch: 'main' }] }),
  );
  await page.route(/\/api\/project-settings(\?|$)/, (route) => {
    if (route.request().method() === 'POST') {
      const form = formOf(route);
      posts.push(form);
      if (form.autoMergeDeploy !== undefined) amDeploy = form.autoMergeDeploy === 'true';
      return json(route, { ok: true, result: `${PROJECT} 설정을 저장했습니다.` });
    }
    // No development branch saved (PRs go to the default branch), the deploy branch is a guess. The read count shows in
    // the check command's placeholder — the test waits for the read after each save before it touches the form again.
    reads += 1;
    return json(route, {
      path: PROJECT,
      saved: amDeploy ? { autoMergeDeploy: true } : {},
      defaultBranch: 'main',
      devBranch: 'main',
      deployBranch: 'main',
      suggestDev: null,
      envVerifyCommand: `make check-${reads}`,
      error: null,
      mergeMethod: null,
      autoMergeDeploy: amDeploy,
      devBranchSaved: false,
      deployGuessed: true,
    });
  });
  const ui = await openScreen(page, `/settings#s=projects&p=${encodeURIComponent(PROJECT)}`);
  const panel = ui.locator('#projSettings');
  await expect(panel).toContainText('지금 main'); // the loaded settings
  /** The save toasts sit over the bottom-right 「저장」 button for a few seconds (a person waits for them too). */
  const noToasts = () => expect(page.locator('#toasts .toast')).toHaveCount(0, { timeout: 10_000 });
  /** Waits until the read after a save (`before` = reads before it) is on screen — it fills the form again. */
  const readBack = async (before: number) => {
    await expect.poll(() => reads).toBe(before + 1);
    await expect(panel.locator('#psVerify')).toHaveAttribute('placeholder', `비우면 .env: make check-${before + 1}`);
  };
  const box = panel.locator('#psAutoMergeDeploy');
  await expect(box).not.toBeChecked();
  const notes = panel.locator('#psAmNotes .hint');
  await expect(notes).toHaveCount(2);
  await expect(notes.nth(0)).toContainText('자동 병합하려면 개발 브랜치를 정하세요');
  await expect(notes.nth(1)).toHaveText('배포 브랜치는 추측한 값입니다(main) — 다르면 위의 「배포 브랜치」 칸에 정해 두세요.');

  // Unchanged: the box is not sent (turning it on is a policy change the server records — only when it changes).
  let n = reads;
  await panel.locator('#psSave').click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).not.toHaveProperty('autoMergeDeploy');
  await readBack(n);

  await box.check();
  await expect(notes.nth(0)).toContainText('기본 브랜치(main)로 올린 PR 도 자동 병합합니다');
  await noToasts();
  n = reads;
  await panel.locator('#psSave').click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1]).toMatchObject({ path: PROJECT, autoMergeDeploy: 'true' });
  await readBack(n);
  await expect(box).toBeChecked(); // read back from the server after the save
  await noToasts();
  n = reads;
  await panel.locator('#psSave').click();
  await expect.poll(() => posts.length).toBe(3);
  expect(posts[2]).not.toHaveProperty('autoMergeDeploy');
  await readBack(n);
  await shot(page, testInfo, 'auto-merge-deploy');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(box).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, testInfo, 'auto-merge-deploy-narrow');
  await page.setViewportSize({ width: 1280, height: 800 });

  await box.uncheck();
  await noToasts();
  n = reads;
  await panel.locator('#psSave').click();
  await expect.poll(() => posts.length).toBe(4);
  expect(posts[3]).toMatchObject({ autoMergeDeploy: 'false' });
  await readBack(n);
  await expect(box).not.toBeChecked();
  expect(errors).toEqual([]);
});
