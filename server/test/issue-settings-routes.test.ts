import { afterEach, describe, expect, test } from 'bun:test';
import { tmpdir } from 'node:os';

import { loadConfig } from '../src/config/config.ts';
import { type AppDatabase, openMemoryDatabase } from '../src/db/database.ts';
import { createHandler } from '../src/http/app.ts';
import { issueSettingsRoutes } from '../src/http/issue-settings-routes.ts';
import { issueAutomation } from '../src/issue/automation.ts';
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
  const handler = createHandler(config, { routes: [issueSettingsRoutes({ projects, automation, verify })] });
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
    expect((await call('GET', '/api/issue-automation')).body).toEqual({ autoDesign: false, autoReview: false, verifyEnabled: true, reviewerEnabled: true });
    expect((await call('POST', '/api/issue-automation', { which: 'design', on: 'true' })).body.result).toStartWith('설계 확인 자동 켬');
    expect(automation.autoDesign()).toBe(true);
    expect((await call('POST', '/api/issue-automation', { which: 'review', on: 'true' })).body.result).toStartWith('리뷰 확인 자동 켬');
    expect(automation.autoReview()).toBe(true);
    expect((await call('POST', '/api/issue-automation', { which: 'review', on: 'false' })).body.result).toStartWith('리뷰 확인 자동 끔');
    expect(automation.autoReview()).toBe(false);
    expect((await call('POST', '/api/issue-automation', { which: 'merge', on: 'true' })).status).toBe(400);
    expect((await call('POST', '/api/issue-automation', { which: 'design' })).status).toBe(400);
  });
});
