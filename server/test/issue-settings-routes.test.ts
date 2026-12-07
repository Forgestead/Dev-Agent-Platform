import { afterEach, describe, expect, test } from 'bun:test';
import { tmpdir } from 'node:os';

import { loadConfig } from '../src/config/config.ts';
import { type AppDatabase, openMemoryDatabase } from '../src/db/database.ts';
import { createHandler } from '../src/http/app.ts';
import { issueSettingsRoutes } from '../src/http/issue-settings-routes.ts';
import { issueAutomation } from '../src/issue/automation.ts';
import { RISK_PATHS_BUILTIN } from '../src/issue/merge-gate.ts';
import { IssueProjects } from '../src/issue/projects.ts';
import { IssueSessionStore } from '../src/issue/session-store.ts';
import { VerifyService } from '../src/issue/verify.ts';
import { Settings } from '../src/setting/settings.ts';
import { FakeGitHub } from './support/issue-harness.ts';

/** 설정 → 대상 프로젝트의 프로젝트 설정 칸과 「이슈 자동화」 구획이 부르는 API. GitHub 는 가짜. */
const config = loadConfig({ ISSUE_VERIFY_COMMANDS: 'acme/shop=npm run lint' }, new Map(), tmpdir());
const BASE = `http://127.0.0.1:${config.port}`;
let database: AppDatabase;
afterEach(() => database?.close());

function setup() {
  database = openMemoryDatabase();
  const settings = new Settings(database.db);
  const github = new FakeGitHub();
  github.add('acme/shop', [], { defaultBranch: 'main' });
  github.branchNames.set('acme/shop', ['main', 'develop', 'release']);
  const projects = new IssueProjects({ projects: ['acme/shop'], label: 'ai-fix' }, github, settings, new IssueSessionStore(database.db));
  const automation = issueAutomation(settings);
  const verify = new VerifyService(config.issue.verify, { projectCommand: (p) => projects.verifyCommand(p) });
  const handler = createHandler(config, { routes: [issueSettingsRoutes({ projects, automation, verify, createPr: true })] });
  const call = async (method: string, path: string, form?: Record<string, string>) => {
    const init: RequestInit = { method };
    if (form !== undefined) {
      init.body = new URLSearchParams(form).toString();
      init.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    }
    const res = await handler(new Request(BASE + path, init));
    return { status: res.status, body: (await res.json()) as any };
  };
  return { projects, automation, call };
}

describe('프로젝트 설정 API', () => {
  test('조회: 저장값·지금 쓰는 값·제안·.env 의 검사 명령, 대상이 아니면 error', async () => {
    const { call } = setup();
    expect((await call('GET', '/api/project-settings?path=acme/shop')).body).toEqual({
      path: 'acme/shop',
      saved: {},
      defaultBranch: 'main',
      devBranch: 'main',
      deployBranch: 'main',
      suggestDev: 'develop',
      envVerifyCommand: 'npm run lint',
      error: null,
      mergeMethod: null,
      autoMergeDeploy: false,
      devBranchSaved: false,
      deployGuessed: true, // 배포 브랜치를 저장하지 않았다 — 찾아낸 값
    });
    expect((await call('GET', '/api/project-settings?path=other/x')).body.error).toBe('대상 프로젝트가 아닙니다.');
    expect((await call('GET', '/api/project-settings')).status).toBe(400);
  });

  test('저장: 있는 브랜치만, 보내지 않은 값은 그대로, 빈 값은 지움', async () => {
    const { call, projects } = setup();
    expect((await call('POST', '/api/project-settings', { path: 'acme/shop', devBranch: 'nope' })).body).toEqual({
      ok: false,
      result: "acme/shop 에 'nope' 브랜치가 없습니다.",
    });
    const saved = await call('POST', '/api/project-settings', {
      path: 'acme/shop',
      devBranch: 'develop',
      deployBranch: 'release',
      verifyCommand: './gradlew test',
    });
    expect(saved.body.ok).toBe(true);
    expect((await call('GET', '/api/project-settings?path=acme/shop')).body).toMatchObject({
      saved: { devBranch: 'develop', deployBranch: 'release', verifyCommand: './gradlew test' },
      devBranch: 'develop',
      deployBranch: 'release',
      suggestDev: null,
    });
    await call('POST', '/api/project-settings', { path: 'acme/shop', deployBranch: '' });
    expect(await projects.deployBranch('acme/shop')).toBe('main');
    expect(projects.verifyCommand('acme/shop')).toBe('./gradlew test');
  });
});

describe('이슈 자동화 API', () => {
  test('조회·켜고 끄기, 모르는 대상·빠진 값은 400', async () => {
    const { call, automation } = setup();
    expect((await call('GET', '/api/issue-automation')).body).toEqual({
      autoDesign: false,
      autoReview: false,
      verifyEnabled: true,
      reviewerEnabled: true,
      prAutomation: false,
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
      riskPathsBuiltin: [...RISK_PATHS_BUILTIN],
      mergePaused: [],
      autoMergeNote: null,
    });
    expect((await call('POST', '/api/issue-automation', { which: 'design', on: 'true' })).body.result).toStartWith('설계 확인 자동 켬');
    expect(automation.autoDesign()).toBe(true);
    expect((await call('POST', '/api/issue-automation', { which: 'review', on: 'true' })).body.result).toStartWith('리뷰 확인 자동 켬');
    expect(automation.autoReview()).toBe(true);
    expect((await call('POST', '/api/issue-automation', { which: 'review', on: 'false' })).body.result).toStartWith('리뷰 확인 자동 끔');
    expect(automation.autoReview()).toBe(false);
    expect((await call('POST', '/api/issue-automation', { which: 'merge', on: 'true' })).status).toBe(400);
    expect((await call('POST', '/api/issue-automation', { which: 'design' })).status).toBe(400);
  });

  test('PR 뒤 자동화·CI 항목·브랜치 지우기(§6-3)', async () => {
    const { call, automation } = setup();
    const pr = await call('POST', '/api/issue-automation', { which: 'pr', on: 'true' });
    expect(pr.body.ok).toBe(true);
    expect(pr.body.result).toStartWith('PR 뒤 자동화 켬 — 다음에 PR 을 올리는 세션부터');
    expect(automation.prAutomation()).toBe(true);
    expect((await call('POST', '/api/issue-automation', { which: 'pr', on: 'false' })).body.result).toStartWith('PR 뒤 자동화 끔');
    await call('POST', '/api/issue-automation', { which: 'pr', on: 'true' });
    expect((await call('POST', '/api/issue-automation', { which: 'deleteBranch', on: 'false' })).body.result).toStartWith('병합 뒤 브랜치 지우기 끔');
    expect((await call('POST', '/api/issue-automation', { which: 'ciTimeoutMin', value: '90' })).body).toEqual({ ok: true, result: 'CI 대기 상한 90분' });
    expect((await call('POST', '/api/issue-automation', { which: 'ciFixMax', value: '0' })).body).toEqual({
      ok: true,
      result: 'CI 수정 반복 상한 0회(CI 가 실패하면 늘 사람에게)',
    });
    expect((await call('POST', '/api/issue-automation', { which: 'ciFixMax', value: '3' })).body).toEqual({ ok: true, result: 'CI 수정 반복 상한 3회' });
    expect((await call('POST', '/api/issue-automation', { which: 'ciFixMax', value: '0' })).body.ok).toBe(true);
    expect((await call('POST', '/api/issue-automation', { which: 'ciFixMax', value: '11' })).body).toEqual({ ok: false, result: 'CI 수정 반복 상한은 0~10회입니다.' });
    expect((await call('POST', '/api/issue-automation', { which: 'ciTimeoutMin', value: '4' })).body).toEqual({ ok: false, result: 'CI 대기 상한은 5~1440분입니다.' });
    expect((await call('POST', '/api/issue-automation', { which: 'ciTimeoutMin', value: 'x' })).status).toBe(400);
    expect((await call('POST', '/api/issue-automation', { which: 'ciTimeoutMin' })).status).toBe(400);
    expect((await call('POST', '/api/issue-automation', { which: 'deleteBranch' })).status).toBe(400);
    // 켜고 끄기 응답에도 ok 가 붙는다
    expect((await call('POST', '/api/issue-automation', { which: 'design', on: 'true' })).body.ok).toBe(true);
    const after = (await call('GET', '/api/issue-automation')).body;
    expect([after.prAutomation, after.deleteBranch, after.ciTimeoutMin, after.ciFixMax]).toEqual([true, false, 90, 0]);
  });

  test('PR 리뷰 수준·리뷰 지적 수정 반복 상한(3.6.0)', async () => {
    const { call, automation } = setup();
    expect((await call('POST', '/api/issue-automation', { which: 'reviewLevel', value: 'medium' })).body).toEqual({
      ok: true,
      result: 'PR 리뷰 수준 medium — CI 가 통과하면 버그와 CLAUDE.md 규칙을 봅니다(더 오래 걸림, 다음 리뷰부터)',
    });
    expect(automation.reviewLevel()).toBe('medium');
    expect((await call('POST', '/api/issue-automation', { which: 'reviewLevel', value: 'off' })).body.result).toStartWith('PR 리뷰 끔');
    expect((await call('POST', '/api/issue-automation', { which: 'reviewLevel', value: 'low' })).body.result).toStartWith('PR 리뷰 수준 low');
    // 내지 않는 수준(high)·모르는 글·빠진 값은 400 — 저장하지 않는다
    expect((await call('POST', '/api/issue-automation', { which: 'reviewLevel', value: 'high' })).status).toBe(400);
    expect((await call('POST', '/api/issue-automation', { which: 'reviewLevel', value: 'true' })).status).toBe(400);
    expect((await call('POST', '/api/issue-automation', { which: 'reviewLevel' })).status).toBe(400);
    expect(automation.reviewLevel()).toBe('low');
    expect((await call('POST', '/api/issue-automation', { which: 'reviewFixMax', value: '5' })).body).toEqual({ ok: true, result: '리뷰 수정 반복 상한 5회' });
    expect((await call('POST', '/api/issue-automation', { which: 'reviewFixMax', value: '0' })).body).toEqual({
      ok: true,
      result: '리뷰 수정 반복 상한 0회(리뷰가 지적하면 늘 사람에게)',
    });
    expect((await call('POST', '/api/issue-automation', { which: 'reviewFixMax', value: '6' })).body).toEqual({ ok: false, result: '리뷰 수정 반복 상한은 0~5회입니다.' });
    expect((await call('POST', '/api/issue-automation', { which: 'reviewFixMax', value: '-1' })).body.ok).toBe(false);
    expect((await call('POST', '/api/issue-automation', { which: 'reviewFixMax', value: 'x' })).status).toBe(400);
    expect((await call('POST', '/api/issue-automation', { which: 'reviewFixMax' })).status).toBe(400);
    const after = (await call('GET', '/api/issue-automation')).body;
    expect([after.reviewLevel, after.reviewFixMax]).toEqual(['low', 0]);
  });

  test('ISSUE_CREATE_PR=false 면 켜도 적용되지 않는다고 알린다', async () => {
    database = openMemoryDatabase();
    const settings = new Settings(database.db);
    const github = new FakeGitHub();
    const projects = new IssueProjects({ projects: [], label: 'ai-fix' }, github, settings, new IssueSessionStore(database.db));
    const verify = new VerifyService(config.issue.verify);
    const handler = createHandler(config, { routes: [issueSettingsRoutes({ projects, automation: issueAutomation(settings), verify, createPr: false })] });
    const post = await handler(
      new Request(`${BASE}/api/issue-automation`, {
        method: 'POST',
        body: new URLSearchParams({ which: 'pr', on: 'true' }).toString(),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }),
    );
    expect(((await post.json()) as { result: string }).result).toBe('PR 뒤 자동화 켬 — 단, ISSUE_CREATE_PR=false 라 PR 을 만들지 않아 적용되지 않습니다');
    const view = (await (await handler(new Request(`${BASE}/api/issue-automation`))).json()) as { prAutomation: boolean; createPr: boolean };
    expect([view.prAutomation, view.createPr]).toEqual([true, false]);
  });
});

describe('프로젝트 설정 API — 병합 방식(§6-4)', () => {
  test('저장·비우기(auto)·틀린 값 거부, 다른 칸은 그대로', async () => {
    const { call } = setup();
    expect((await call('POST', '/api/project-settings', { path: 'acme/shop', mergeMethod: 'squash' })).body.ok).toBe(true);
    const saved = (await call('GET', '/api/project-settings?path=acme/shop')).body;
    expect([saved.mergeMethod, saved.saved.mergeMethod]).toEqual(['squash', 'squash']);
    expect((await call('POST', '/api/project-settings', { path: 'acme/shop', mergeMethod: 'fast-forward' })).body).toEqual({
      ok: false,
      result: '병합 방식은 auto·merge·squash·rebase 중 하나입니다.',
    });
    expect((await call('GET', '/api/project-settings?path=acme/shop')).body.mergeMethod).toBe('squash');
    // 화면은 칸을 모두 보낸다 — 대소문자·공백은 고쳐 읽는다
    expect((await call('POST', '/api/project-settings', { path: 'acme/shop', devBranch: 'develop', verifyCommand: 'make', mergeMethod: ' Rebase ' })).body.ok).toBe(true);
    expect((await call('GET', '/api/project-settings?path=acme/shop')).body).toMatchObject({
      saved: { devBranch: 'develop', verifyCommand: 'make', mergeMethod: 'rebase' },
      mergeMethod: 'rebase',
    });
    expect((await call('POST', '/api/project-settings', { path: 'acme/shop', mergeMethod: 'auto' })).body.ok).toBe(true);
    const auto = (await call('GET', '/api/project-settings?path=acme/shop')).body;
    expect(auto.mergeMethod).toBeNull();
    expect(auto.saved).toEqual({ devBranch: 'develop', verifyCommand: 'make' });
    await call('POST', '/api/project-settings', { path: 'acme/shop', mergeMethod: 'merge' });
    expect((await call('POST', '/api/project-settings', { path: 'acme/shop', mergeMethod: '' })).body.ok).toBe(true);
    expect((await call('GET', '/api/project-settings?path=acme/shop')).body.mergeMethod).toBeNull();
    expect((await call('GET', '/api/project-settings?path=other/x')).body.mergeMethod).toBeNull();
  });
});
