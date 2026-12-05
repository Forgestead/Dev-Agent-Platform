import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { CodingAgent, RunInfo, RunRequest, RunResult } from '../../src/agent/coding-agent.ts';
import { issueConfig, type IssueConfig } from '../../src/config/issue.ts';
import { type AppDatabase, openMemoryDatabase } from '../../src/db/database.ts';
import { IssueAgentService } from '../../src/issue/agent-service.ts';
import { type IssueAutomation, issueAutomation } from '../../src/issue/automation.ts';
import { IssueEventBus, type IssueEventView } from '../../src/issue/event-bus.ts';
import { GitHubError, type Issue, type Project, type RepoList } from '../../src/issue/github-client.ts';
import { IssueNotifier, type WaitTarget } from '../../src/issue/notifier.ts';
import { IssueProjects } from '../../src/issue/projects.ts';
import { IssuePrompts } from '../../src/issue/prompts.ts';
import { IssueReferences } from '../../src/issue/references.ts';
import { IssueSessionStore } from '../../src/issue/session-store.ts';
import type { IssueSession } from '../../src/issue/session.ts';
import type { Check } from '../../src/issue/verify.ts';
import { Notifications } from '../../src/notify/notifications.ts';
import { Settings } from '../../src/setting/settings.ts';

/**
 * 이슈 에이전트 상태 기계를 가짜 GitHub·git·에이전트 위에서 돌리는 시험 틀.
 * 세션 저장소·이벤트 버스·알림함·대상 프로젝트·참고 저장소·프롬프트는 진짜(메모리 DB)다.
 */

export const DESIGN = '## 작업 유형\nfix 로그인 오류 수정\n## 원인\nA.java:10\n## 수정 설계\n1. 고친다\n## 영향/위험\n없음\n## 검증 방법\n테스트\n## 확인 필요\n없음';
export const SUMMARY = '## 변경 요약\n- A.java: 널 확인 추가\n## 검증 결과\n- gradlew test 통과\n## 커밋 메시지\nfix: 로그인 오류 수정\n\n널 확인을 추가했다.\n\nResolves #1';

export function result(text: string, overrides: Partial<RunResult> = {}): RunResult {
  return {
    text,
    sessionId: 'sess',
    error: false,
    costUsd: 0,
    turns: 3,
    toolCalls: 5,
    elapsedMs: 12_345,
    inputTokens: 100,
    outputTokens: 20,
    cacheReadTokens: 0,
    cacheCreateTokens: 0,
    ...overrides,
  };
}

export function project(path: string, overrides: Partial<Project> = {}): Project {
  return {
    id: 1,
    path,
    defaultBranch: 'develop',
    httpUrl: `https://github.com/${path}.git`,
    webUrl: `https://github.com/${path}`,
    ownerType: 'User',
    ...overrides,
  };
}

export function issue(iid: number, overrides: Partial<Issue> = {}): Issue {
  return {
    iid,
    title: `이슈 ${iid}`,
    description: '본문',
    webUrl: `https://github.com/acme/shop/issues/${iid}`,
    labels: ['ai-fix'],
    author: 'me',
    authorAssociation: 'OWNER',
    createdAt: '2026-11-16T00:00:00Z',
    state: 'open',
    ...overrides,
  };
}

/** 가짜 GitHub. 저장소·이슈를 넣어 두고, 부른 것을 `calls` 에 남긴다. */
export class FakeGitHub {
  readonly projects = new Map<string, Project>();
  /** `owner/repo` → 이슈들 */
  readonly issues = new Map<string, Issue[]>();
  readonly calls: string[] = [];
  readonly comments: { repo: string; number: number; body: string }[] = [];
  readonly pulls: { repo: string; head: string; base: string; title: string; description: string }[] = [];
  readonly created: { repo: string; title: string; description: string | null | undefined; labels: string | null | undefined }[] = [];
  ownRepoList: RepoList = { repos: [], truncated: false };
  trustedOnly = true;
  /** 이름이 든 호출을 실패시킨다(예: `createPullRequest`). */
  readonly failing = new Map<string, Error>();
  notes: string[] = [];

  add(path: string, issues: Issue[] = [], overrides: Partial<Project> = {}): Project {
    const p = project(path, overrides);
    this.projects.set(path.toLowerCase(), p);
    this.issues.set(p.path, issues);
    return p;
  }

  #enter(name: string, detail: string): void {
    this.calls.push(`${name} ${detail}`);
    const error = this.failing.get(name);
    if (error !== undefined) {
      throw error;
    }
  }

  requiresTrustedAuthor(): boolean {
    return this.trustedOnly;
  }

  hasToken(): boolean {
    return true;
  }

  async project(repo: string): Promise<Project> {
    this.#enter('project', repo);
    const p = this.projects.get(repo.toLowerCase());
    if (p === undefined) {
      throw new GitHubError('NOT_ACCESSIBLE', 404, `GitHub API 404: ${repo}`);
    }
    return p;
  }

  async ownRepos(): Promise<RepoList> {
    this.#enter('ownRepos', '');
    return this.ownRepoList;
  }

  async openIssues(repo: string, label: string | null | undefined): Promise<Issue[]> {
    this.#enter('openIssues', `${repo} ${label}`);
    return (this.issues.get(repo) ?? []).filter((i) => i.state === 'open' && (label == null || i.labels.includes(label)));
  }

  async recentOpenIssues(repo: string, limit: number): Promise<Issue[]> {
    this.#enter('recentOpenIssues', `${repo} ${limit}`);
    return (this.issues.get(repo) ?? []).filter((i) => i.state === 'open').slice(0, limit);
  }

  async issue(repo: string, number: number): Promise<Issue> {
    this.#enter('issue', `${repo}#${number}`);
    const found = (this.issues.get(repo) ?? []).find((i) => i.iid === number);
    if (found === undefined) {
      throw new GitHubError('NOT_ACCESSIBLE', 404, `GitHub API 404: ${repo}#${number}`);
    }
    return found;
  }

  async createIssue(repo: string, title: string, description: string | null | undefined, labels: string | null | undefined): Promise<Issue> {
    this.#enter('createIssue', `${repo} ${title}`);
    this.created.push({ repo, title, description, labels });
    const list = this.issues.get(repo) ?? [];
    const made = issue(100 + list.length, { title, description: description ?? '', labels: labels == null ? [] : [labels], webUrl: `https://github.com/${repo}/issues/${100 + list.length}` });
    list.push(made);
    this.issues.set(repo, list);
    return made;
  }

  async issueNotes(repo: string, number: number, _limit: number): Promise<string[]> {
    this.#enter('issueNotes', `${repo}#${number}`);
    return this.notes;
  }

  async comment(repo: string, number: number, body: string): Promise<void> {
    this.#enter('comment', `${repo}#${number}`);
    this.comments.push({ repo, number, body });
  }

  /** `owner/repo` → 브랜치 이름들(최근 갱신 순). 넣지 않은 저장소는 기본 브랜치 하나. */
  readonly branchNames = new Map<string, string[]>();

  async branches(repo: string, search: string | null | undefined): Promise<string[]> {
    this.#enter('branches', `${repo} ${search ?? ''}`.trim());
    const p = await this.project(repo);
    const names = this.branchNames.get(p.path) ?? [p.defaultBranch];
    const q = (search ?? '').trim().toLowerCase();
    return q === '' ? [...names] : names.filter((n) => n.toLowerCase().includes(q));
  }

  async branchExists(repo: string, branch: string | null | undefined): Promise<boolean> {
    this.#enter('branchExists', `${repo}@${branch}`);
    const p = await this.project(repo);
    return (this.branchNames.get(p.path) ?? [p.defaultBranch]).includes(branch ?? '');
  }

  async createPullRequest(repo: string, head: string, base: string, title: string, description: string): Promise<string> {
    this.#enter('createPullRequest', `${repo} ${head}→${base}`);
    this.pulls.push({ repo, head, base, title, description });
    return `https://github.com/${repo}/pull/${this.pulls.length}`;
  }
}

/** 가짜 git. 작업트리는 임시 폴더에 `.git` 폴더만 만든다. */
export class FakeGit {
  readonly root: string;
  readonly calls: string[] = [];
  stat = ' A.java | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)';
  diffText = 'diff --git a/A.java b/A.java\n@@ -1 +1 @@\n-a\n+b';
  changed = ['A.java'];
  remoteBranches = new Set<string>();
  readonly failing = new Map<string, Error>();
  /** 어떤 호출 직전에 끼워 넣을 일(겹침 시험용). */
  readonly before = new Map<string, () => void | Promise<void>>();

  constructor(root: string) {
    this.root = root;
  }

  async #enter(name: string, detail: string): Promise<void> {
    this.calls.push(`${name} ${detail}`.trim());
    await this.before.get(name)?.();
    const error = this.failing.get(name);
    if (error !== undefined) {
      throw error;
    }
  }

  repoDir(projectPath: string): string {
    return join(this.root, projectPath.replaceAll('/', '__'));
  }

  sessionDir(projectPath: string, iid: number): string {
    return join(this.root, `${projectPath.replaceAll('/', '__')}__wt`, `issue-${iid}`);
  }

  async prepare(projectPath: string, _httpUrl: string, defaultBranch: string, iid: number): Promise<string> {
    await this.#enter('prepare', `${projectPath}#${iid} ${defaultBranch}`);
    const dir = this.sessionDir(projectPath, iid);
    mkdirSync(join(dir, '.git'), { recursive: true });
    mkdirSync(join(this.repoDir(projectPath), '.git'), { recursive: true });
    return dir;
  }

  async prepareReference(projectPath: string, _httpUrl: string, branch: string): Promise<string> {
    await this.#enter('prepareReference', `${projectPath}@${branch}`);
    return join(this.root, `${projectPath.replaceAll('/', '__')}__ref`, branch);
  }

  /** 참고 작업트리 → 그 안에 생긴 변경(`git status` 글). 되돌리면 지워진다. */
  readonly refChanges = new Map<string, string>();
  readonly refResets: string[] = [];

  async referenceChanges(dir: string): Promise<string> {
    return this.refChanges.get(dir) ?? '';
  }

  async resetReference(dir: string): Promise<void> {
    this.refResets.push(dir);
    this.refChanges.delete(dir);
  }

  async cleanup(projectPath: string, iid: number): Promise<void> {
    await this.#enter('cleanup', `${projectPath}#${iid}`);
    rmSync(this.sessionDir(projectPath, iid), { recursive: true, force: true });
  }

  async remoteBranchExists(_dir: string, branch: string): Promise<boolean> {
    await this.#enter('remoteBranchExists', branch);
    return this.remoteBranches.has(branch);
  }

  async diffStat(_dir: string): Promise<string> {
    await this.#enter('diffStat', '');
    return this.stat;
  }

  async diff(_dir: string, maxChars: number): Promise<string> {
    await this.#enter('diff', String(maxChars));
    return this.diffText;
  }

  async show(_dir: string, sha: string, _maxChars: number): Promise<string> {
    await this.#enter('show', sha);
    return `commit ${sha}\n${this.diffText}`;
  }

  async hasChanges(_dir: string): Promise<boolean> {
    await this.#enter('hasChanges', '');
    return this.stat.trim() !== '';
  }

  async changedFiles(_dir: string): Promise<string[]> {
    await this.#enter('changedFiles', '');
    return this.changed;
  }

  async commitAndPush(_dir: string, branch: string, message: string): Promise<string> {
    await this.#enter('commitAndPush', branch);
    this.pushed.push({ branch, message });
    return 'abc1234';
  }

  readonly pushed: { branch: string; message: string }[] = [];

  branchName(workType: string | null | undefined, issueNumber: number): string {
    return `${workType ?? 'fix'}/${issueNumber}`;
  }
}

export type AgentStep = RunResult | Error | ((request: RunRequest) => RunResult | Promise<RunResult>);

/** 가짜 코딩 에이전트. `script` 에 넣은 순서대로 답한다(함수면 불러서, Error 면 던진다). */
export class FakeAgent implements CodingAgent {
  readonly provider = 'fake';
  readonly requests: RunRequest[] = [];
  readonly script: AgentStep[] = [];
  readonly killed: string[] = [];
  /** 지금 「실행 중」으로 보일 세션 id → 정보. */
  readonly running = new Map<string, RunInfo>();
  /** kill 이 true 를 돌려줄 세션 id. */
  readonly killable = new Set<string>();

  health() {
    return { provider: 'fake', status: 'ok' as const, summary: '', details: {} };
  }

  async selfTest() {
    return { ok: true, message: '', elapsedMs: 0 };
  }

  async run(request: RunRequest): Promise<RunResult> {
    this.requests.push(request);
    const step = this.script.shift();
    if (step === undefined) {
      throw new Error(`가짜 에이전트: 준비된 답이 없다 (${request.stage} ${request.prompt.slice(0, 40)})`);
    }
    if (step instanceof Error) {
      throw step;
    }
    return typeof step === 'function' ? step(request) : step;
  }

  kill(sessionId: string): boolean {
    this.killed.push(sessionId);
    return this.killable.has(sessionId);
  }

  runInfo(sessionId: string | null): RunInfo | null {
    return sessionId === null ? null : (this.running.get(sessionId) ?? null);
  }
}

/** 가짜 검증. `checks` 를 그대로 돌려준다. */
export class FakeVerifier {
  on = true;
  checks: Check[] = [{ name: 'JS 문법', ok: true, skipped: false, output: '', elapsedMs: 1200 }];
  readonly runs: { worktree: string; projectPath: string | null | undefined; changed: readonly string[] }[] = [];
  /** runChecks 안에서 끼워 넣을 일. */
  during: (() => void | Promise<void>) | null = null;

  enabled(): boolean {
    return this.on;
  }

  async runChecks(worktree: string, projectPath: string | null | undefined, changedFiles: readonly string[], _aborted: () => boolean): Promise<Check[]> {
    this.runs.push({ worktree, projectPath, changed: changedFiles });
    await this.during?.();
    return this.checks;
  }

  reviewerPrompt(s: { issueNumber: number }, _desc: string | null | undefined, _diff: string | null | undefined, _checks: readonly Check[], round: number): string {
    return `리뷰 요청 #${s.issueNumber} ${round}회차`;
  }
}

export interface Sent {
  text: string;
  wait: WaitTarget | null;
}

export interface HarnessOptions {
  /** `ISSUE_*` 환경 값을 덮어쓴다. */
  env?: Record<string, string>;
  /** 처음 대상 프로젝트(기본 `acme/shop`). */
  projects?: string[];
  limited?: () => boolean;
}

export interface Harness {
  service: IssueAgentService;
  config: IssueConfig;
  github: FakeGitHub;
  git: FakeGit;
  agent: FakeAgent;
  verifier: FakeVerifier;
  sessions: IssueSessionStore;
  events: IssueEventBus;
  notifications: Notifications;
  projects: IssueProjects;
  settings: Settings;
  /** 설정 → 이슈 자동화(진짜 — bot_setting). */
  automation: IssueAutomation;
  /** 메신저로 나간 글. */
  sent: Sent[];
  alerts: string[];
  usage: { limited: boolean; untilText: string | null };
  clock: { now: number };
  /** 세션의 이벤트 글(`종류 글`). */
  log(sessionId: number): string[];
  eventsOf(sessionId: number): IssueEventView[];
  session(id: number): IssueSession;
  /** 넣어 둔 작업이 다 끝나기를 기다린다. */
  settle(): Promise<void>;
  close(): void;
}

export function harness(options: HarnessOptions = {}): Harness {
  const env: Record<string, string> = {
    ISSUE_ENABLED: 'true',
    ISSUE_PROJECTS: (options.projects ?? ['acme/shop']).join(','),
    ISSUE_PREFETCH: 'false',
    ISSUE_CONCURRENCY: '1',
    ...options.env,
  };
  const config = issueConfig((key) => env[key]);
  const database: AppDatabase = openMemoryDatabase();
  const root = mkdtempSync(join(tmpdir(), 'issue-harness-'));
  const clock = { now: Date.UTC(2026, 10, 16, 0, 0, 0) };
  const now = () => (clock.now += 1000);

  const github = new FakeGitHub();
  const git = new FakeGit(root);
  const agent = new FakeAgent();
  const verifier = new FakeVerifier();
  const settings = new Settings(database.db);
  const sessions = new IssueSessionStore(database.db, now);
  const events = new IssueEventBus(database.db, now);
  const notifications = new Notifications(database.db, now);
  const projects = new IssueProjects(config, github, settings, sessions, now);
  const automation = issueAutomation(settings);
  const refs = new IssueReferences({ github, git, events, projects });
  const prompts = new IssuePrompts(config, (id) => refs.referenceNote(id));
  const sent: Sent[] = [];
  const alerts: string[] = [];
  const usage = { limited: false, untilText: null as string | null };
  const usagePort = { isLimited: () => options.limited?.() ?? usage.limited, limitUntilText: () => usage.untilText };
  const alertPort = { alert: (context: string) => void alerts.push(context) };
  const notifier = new IssueNotifier({
    issue: config,
    notifications,
    alerts: alertPort,
    usage: usagePort,
    channel: { enabled: () => true, send: (text, wait) => void sent.push({ text, wait }) },
  });
  let ids = 0;
  const service = new IssueAgentService({
    config,
    port: 8777,
    github,
    git,
    agent,
    sessions,
    events,
    verifier,
    refs,
    projects,
    notifier,
    prompts,
    usage: usagePort,
    models: () => ({ designModel: 'opus', designEffort: 'high', devModel: 'sonnet', devEffort: 'medium', verifyModel: 'haiku', verifyEffort: 'low' }),
    alerts: alertPort,
    automation,
    now,
    newId: () => `agent-session-${++ids}`,
  });

  return {
    service,
    config,
    github,
    git,
    agent,
    verifier,
    sessions,
    events,
    notifications,
    projects,
    settings,
    automation,
    sent,
    alerts,
    usage,
    clock,
    log: (sessionId) => events.events(sessionId, 0, 2000).map((e) => `${e.kind} ${e.message}`),
    eventsOf: (sessionId) => events.events(sessionId, 0, 2000),
    session: (id) => {
      const s = sessions.find(id);
      if (s === null) {
        throw new Error(`세션 ${id} 없음`);
      }
      return s;
    },
    settle: () => service.idle(),
    close: () => {
      database.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
