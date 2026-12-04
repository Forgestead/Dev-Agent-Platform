import type { IssueConfig } from '../config/issue.ts';
import { log } from '../log.ts';
import type { Settings } from '../setting/settings.ts';
import { type GitHubClient, GitHubError, type Project, type RepoList, ownerRepo } from './github-client.ts';
import type { IssueSessionStore } from './session-store.ts';
import { sessionRef } from './session.ts';

/**
 * 이슈 에이전트 대상 프로젝트: 목록(`bot_setting.projects`)·추가·삭제, 경로 해석(마지막 세그먼트 허용),
 * GitHub 저장소 조회 캐시, 화면 「GitHub에서 고르기」의 내 저장소 목록·일괄 저장. Java `IssueProjects` 와 같은 뜻이다.
 *
 * 목록을 고치는 메서드(`addProjectChecked`·`removeProject`·`setProjects`·`mergeProjects`)는 GitHub 확인(`await`)을 사이에 둔
 * 읽기-고치기-쓰기라 한 줄로 세워 차례로 돌린다(Java 의 `synchronized` 자리). 그래서 넷 다 Promise 를 돌려준다.
 */

/** 대상 프로젝트 상한. */
export const MAX_PROJECTS = 50;
/** 내 저장소 목록 캐시 유지 시간(밀리초). */
export const REPO_CACHE_MS = 60_000;
/** 일괄 저장 요청의 path 원소 수 상한(대상 상한의 두 배). 넘으면 표기 검사 전에 거부한다. */
export const MAX_REQUEST_PATHS = MAX_PROJECTS * 2;
/** 목록 조회 시도 사이 최소 간격(밀리초) — `refresh=true` 로 GitHub 호출 한도를 소진하지 못하게. */
export const REPO_REFRESH_MIN_MS = 10_000;
/** 목록 조회 실패 결과 유지 시간(밀리초). */
export const REPO_FAILURE_CACHE_MS = 30_000;
export const ORG_REJECTED = '조직 저장소는 대상으로 할 수 없습니다.';

// ---------------------------------------------------------------- 설정 저장소(bot_setting)

/** `bot_setting` 키. 이름과 저장 형식(쉼표로 이은 `owner/repo`)은 Java `SettingService` 와 같다. */
const KEY_PROJECTS = 'projects';
/** 옛 이름 — 기존 DB 에 남은 값을 새 키로 이어받는 데만 쓴다. */
const LEGACY_KEY_PROJECTS = 'gitlab_projects';

/**
 * 대상 프로젝트(`owner/repo`) 목록. 저장된 값이 있으면 그것을(빈 글이면 빈 목록), 없으면 `ISSUE_PROJECTS` 를 쓴다.
 * 새 키가 없고 옛 키(`gitlab_projects`) 값이 있으면 새 키로 옮겨 저장한다(한 번뿐, 옛 행은 지우지 않는다).
 * 돌려주는 배열은 부른 쪽이 고쳐도 된다(매번 새로 만든다).
 */
export function readIssueProjects(settings: Pick<Settings, 'get' | 'set'>, fallback: readonly string[]): string[] {
  let value = settings.get(KEY_PROJECTS);
  if (value === null) {
    const legacy = settings.get(LEGACY_KEY_PROJECTS);
    if (legacy !== null) {
      settings.set(KEY_PROJECTS, legacy);
      value = legacy;
    }
  }
  return distinctTrimmed(value === null ? fallback : value.split(','));
}

/** 대상 프로젝트 목록 저장(앞뒤 공백·빈 항목·중복을 빼고 쉼표로 잇는다). 빈 목록은 빈 글로 남아 `ISSUE_PROJECTS` 로 돌아가지 않는다. */
export function writeIssueProjects(settings: Pick<Settings, 'set'>, paths: readonly string[]): void {
  settings.set(KEY_PROJECTS, distinctTrimmed(paths).join(','));
}

function distinctTrimmed(items: readonly string[]): string[] {
  const out = new Set<string>();
  for (const item of items) {
    const t = item.trim();
    if (t !== '') {
      out.add(t);
    }
  }
  return [...out];
}

// ---------------------------------------------------------------- 결과 모양

/** `IssueProjects` 가 쓰는 GitHub 호출. */
export type ProjectsGitHub = Pick<GitHubClient, 'hasToken' | 'project' | 'ownRepos'>;

/** 대상 프로젝트 현황 한 건(관리 화면). 조회에 성공하면 id·webUrl·defaultBranch, 실패하면 error. */
export type ProjectListItem =
  | { readonly path: string; readonly id: number; readonly webUrl: string; readonly defaultBranch: string }
  | { readonly path: string; readonly error: string };

/**
 * `addProjectChecked` 의 결과. `added` = 이번 호출로 목록에 넣었음, `present` = 호출 뒤 목록에 있음(이미 있었던 경우 포함).
 * 부르는 쪽이 문구를 뜯어 보지 않고 성공을 구조로 판정하게 한다.
 */
export interface AddResult {
  readonly added: boolean;
  readonly present: boolean;
  readonly message: string;
}

/**
 * 내 저장소 목록 조회 결과: 찾았으면 `path`(정규 경로)·`archived`, 못 찾았거나 목록을 못 읽었으면 `failure`(사람이 읽는 문구).
 * Java 의 `found()` 메서드는 `found` 필드로 뒀다(필드를 보고 형식이 좁혀진다).
 */
export type OwnRepo =
  | { readonly found: true; readonly path: string; readonly archived: boolean; readonly failure: null }
  | { readonly found: false; readonly path: null; readonly archived: false; readonly failure: string };

/** 「GitHub에서 고르기」 목록의 저장소 한 건. `selected` 는 지금 대상인지. */
export interface RepoListItem {
  readonly path: string;
  readonly defaultBranch: string;
  readonly private: boolean;
  readonly archived: boolean;
  readonly fork: boolean;
  readonly updatedAt: string;
  readonly webUrl: string;
  readonly selected: boolean;
}

/** `repoList` 의 응답(화면이 그대로 읽는다). 실패면 `reason`(토큰·헤더 값 없음)이 있고 목록은 비어 있다. */
export type RepoListResult =
  | { readonly max: number; readonly ok: true; readonly repos: RepoListItem[]; readonly truncated: boolean }
  | { readonly max: number; readonly ok: false; readonly reason: string; readonly repos: RepoListItem[]; readonly truncated: false };

export interface RejectedPath {
  readonly path: string;
  readonly reason: string;
}

/** `setProjects` 의 응답(화면이 그대로 읽는다). */
export interface SetProjectsResult {
  readonly ok: boolean;
  /** 한 줄 요약. */
  readonly result: string;
  readonly added: string[];
  readonly removed: string[];
  readonly rejected: RejectedPath[];
}

/** 새로고침 간격 제한에 걸렸고 돌려줄 캐시도 없을 때. */
class RefreshTooSoon extends Error {
  constructor() {
    super('too soon');
    this.name = 'RefreshTooSoon';
  }
}

// ---------------------------------------------------------------- 본체

export class IssueProjects {
  readonly #config: Pick<IssueConfig, 'projects' | 'label'>;
  readonly #github: ProjectsGitHub;
  readonly #settings: Pick<Settings, 'get' | 'set'>;
  readonly #sessions: Pick<IssueSessionStore, 'findActiveAll'>;
  readonly #now: () => number;

  /** 프로젝트가 추가됐을 때 부를 동작(이슈 에이전트가 즉시 스캔을 건다). */
  #onAdded: () => void = () => {};
  readonly #projectCache = new Map<string, Project>();
  /** 진행 중인 저장소 조회. 같은 경로를 동시에 물으면 호출 하나를 함께 기다린다. */
  readonly #projectLookups = new Map<string, Promise<Project>>();

  #repoCache: { readonly at: number; readonly list: RepoList } | null = null;
  #repoFailure: { readonly at: number; readonly error: unknown } | null = null;
  #lastAttemptAt = 0;

  /** 목록을 고치는 호출의 줄. */
  readonly #changes = serializer();
  /**
   * 내 저장소 목록 조회의 줄. 동시에 온 조회가 GitHub 를 한 번만 부르고 뒤의 것은 그 캐시를 쓴다.
   * Java 는 목록 고치기와 같은 잠금이지만 둘이 함께 보는 상태가 없어 줄을 따로 뒀다(일괄 저장 중에도 목록 창이 뜬다).
   */
  readonly #repoFetches = serializer();

  constructor(
    config: Pick<IssueConfig, 'projects' | 'label'>,
    github: ProjectsGitHub,
    settings: Pick<Settings, 'get' | 'set'>,
    sessions: Pick<IssueSessionStore, 'findActiveAll'>,
    now: () => number = Date.now,
  ) {
    this.#config = config;
    this.#github = github;
    this.#settings = settings;
    this.#sessions = sessions;
    this.#now = now;
  }

  setOnAdded(onAdded: () => void): void {
    this.#onAdded = onAdded;
  }

  /**
   * 입력 경로를 대상 프로젝트의 정규 경로로 푼다(대소문자 무시, `repo` 처럼 마지막 세그먼트만 줘도 된다).
   * 비어 있으면 대상이 하나일 때 그것. 못 찾으면 null.
   */
  resolveProject(path: string | null | undefined): string | null {
    const targets = this.projects();
    if (path == null || path.trim() === '') {
      return targets.length === 1 ? targets[0]!.trim() : null;
    }
    const p = trimSlashes(path).toLowerCase();
    for (const target of targets) {
      const c = target.trim();
      if (c.toLowerCase() === p || c.toLowerCase().endsWith(`/${p}`)) {
        return c;
      }
    }
    return null;
  }

  /** 저장소 정보(성공한 조회만 기억한다 — 삭제하거나 재시작할 때까지). */
  project(path: string): Promise<Project> {
    const cached = this.#projectCache.get(path);
    if (cached !== undefined) {
      return Promise.resolve(cached);
    }
    let lookup = this.#projectLookups.get(path);
    if (lookup === undefined) {
      lookup = this.#github
        .project(path)
        .then((p) => {
          this.#projectCache.set(path, p);
          return p;
        })
        .finally(() => this.#projectLookups.delete(path));
      this.#projectLookups.set(path, lookup);
    }
    return lookup;
  }

  /** 대상 프로젝트 목록(저장된 값 우선, 없으면 `ISSUE_PROJECTS`). 화면·메신저 명령으로 추가·삭제되며 다음 스캔부터 반영된다. */
  projects(): string[] {
    return readIssueProjects(this.#settings, this.#config.projects);
  }

  /** 대상 프로젝트 현황(관리 화면). 항목: path, id·webUrl·defaultBranch(조회 성공 시) 또는 error. */
  async projectList(): Promise<ProjectListItem[]> {
    const out: ProjectListItem[] = [];
    // 차례로 묻는다(Java 와 같다) — 캐시가 빈 첫 조회에서 대상 수만큼의 호출이 한꺼번에 나가지 않게
    for (const path of this.projects()) {
      try {
        const p = await this.project(path);
        out.push({ path, id: p.id, webUrl: p.webUrl, defaultBranch: p.defaultBranch });
      } catch (e) {
        out.push({ path, error: messageOf(e) });
      }
    }
    return out;
  }

  /** 대상 프로젝트 추가: GitHub 에서 조회해 실제 경로(full_name)로 맞춰 저장한다. 돌려주는 값: 결과 문구. */
  async addProject(path: string | null | undefined): Promise<string> {
    return (await this.addProjectChecked(path, true)).message;
  }

  /**
   * 대상 프로젝트 추가(존재·개인 소유·상한 검사 한 곳). `scan=false` 면 추가 뒤 스캔을 걸지 않는다 —
   * 부르는 쪽이 직접 시작한 뒤 스캔을 걸어 두 경로가 같은 이슈를 두고 겹치지 않게 할 때 쓴다.
   */
  addProjectChecked(path: string | null | undefined, scan: boolean): Promise<AddResult> {
    return this.#changes(async () => {
      const p = trimSlashes(path);
      if (p === '' || !p.includes('/')) {
        return { added: false, present: false, message: '프로젝트 경로는 owner/repo 형식이어야 합니다.' };
      }
      let gp: Project;
      try {
        gp = await this.#github.project(p);
      } catch (e) {
        return { added: false, present: false, message: `GitHub 에서 '${p}' 를 찾지 못했습니다: ${messageOf(e)}` };
      }
      const cur = this.projects();
      if (cur.some((c) => same(c, gp.path))) {
        return { added: false, present: true, message: `${gp.path} 는 이미 대상 프로젝트입니다.` };
      }
      if (!isUserOwned(gp)) {
        return { added: false, present: false, message: `${gp.path}: ${ORG_REJECTED}` };
      }
      if (cur.length >= MAX_PROJECTS) {
        return { added: false, present: false, message: `대상 프로젝트는 최대 ${MAX_PROJECTS}개입니다. 먼저 일부를 빼세요.` };
      }
      cur.push(gp.path);
      writeIssueProjects(this.#settings, cur);
      this.#projectCache.set(gp.path, gp);
      log.info(`이슈 에이전트 대상 프로젝트 추가: ${gp.path} (id=${gp.id})`);
      if (scan) {
        this.#onAdded();
      }
      return {
        added: true,
        present: true,
        message: `${gp.path} 를 대상 프로젝트에 추가했습니다. 라벨 '${this.#config.label}' 이슈를 바로 스캔합니다. (현재 ${cur.length}개)`,
      };
    });
  }

  /**
   * 내 저장소 목록(`repoList(false)` — 60초 캐시를 함께 쓴다, 새 GitHub 호출 경로 없음)에서 `path` 를 대소문자 무시로 찾는다.
   * 목록에 없으면 다른 사람·조직 저장소로 보고, GitHub 이슈 조회까지 가지 않게 `failure` 를 돌려준다.
   */
  async findOwnRepo(path: string): Promise<OwnRepo> {
    const list = await this.repoList(false);
    if (!list.ok) {
      return { found: false, path: null, archived: false, failure: list.reason };
    }
    const hit = list.repos.find((r) => same(path, r.path));
    if (hit !== undefined) {
      return { found: true, path: hit.path, archived: hit.archived, failure: null };
    }
    return { found: false, path: null, archived: false, failure: `'${path}' 는 대상 프로젝트도, 내 GitHub 저장소 목록에도 없습니다.` };
  }

  /**
   * 대상 프로젝트 삭제. 진행 중·대기 중 세션은 건드리지 않는다(끝까지 진행). 새 이슈 스캔·수동 시작만 막힌다.
   * 안에서 기다리는 것은 없지만, 진행 중인 추가·일괄 저장 뒤에 차례를 지키려고 같은 줄에 선다(그래서 Promise).
   */
  removeProject(path: string | null | undefined): Promise<string> {
    return this.#changes(async () => {
      const p = trimSlashes(path);
      const cur = this.projects();
      const hit = cur.find((c) => same(c, p));
      if (hit === undefined) {
        return `'${p}' 는 대상 프로젝트가 아닙니다: [${cur.join(', ')}]`;
      }
      const rest = cur.filter((c) => c !== hit);
      writeIssueProjects(this.#settings, rest);
      this.#projectCache.delete(hit);
      log.info(`이슈 에이전트 대상 프로젝트 삭제: ${hit}`);
      const refs = this.#sessions
        .findActiveAll()
        .filter((a) => same(hit, a.projectPath))
        .map(sessionRef);
      const note = refs.length === 0 ? '' : ` 진행 중인 ${refs.join(', ')} 는 끝까지 진행됩니다(필요하면 중단).`;
      return `${hit} 를 대상 프로젝트에서 뺐습니다. (현재 ${rest.length}개)${note}`;
    });
  }

  // ---------------------------------------------------------------- 내 저장소 고르기

  /**
   * 내 GitHub 저장소 목록(화면 「GitHub에서 고르기」). 성공: `ok=true`, `repos`(`selected` 는 지금 대상인지), `truncated`, `max`.
   * 실패: `ok=false` + 사람이 읽는 `reason`(토큰·헤더 값 없음). 성공 결과는 60초 캐시(`refresh=true` 면 무시), `selected` 는 매번 계산한다.
   */
  async repoList(refresh: boolean): Promise<RepoListResult> {
    if (!this.#github.hasToken()) {
      return repoFailure('GitHub 토큰이 설정되지 않았습니다. 서버 .env 의 GITHUB_TOKEN 을 확인하세요.');
    }
    let list: RepoList;
    try {
      list = await this.#repoFetches(() => this.#cachedRepos(refresh));
    } catch (e) {
      if (e instanceof RefreshTooSoon) {
        return repoFailure('잠시 뒤 다시 시도하세요.');
      }
      if (e instanceof GitHubError) {
        log.warn(`GitHub 저장소 목록 조회 실패: kind=${e.kind} status=${e.status}`);
        return repoFailure(repoReason(e));
      }
      // 종류만 남긴다(오류 글에 주소·헤더가 섞여 있을 수 있다)
      log.warn(`GitHub 저장소 목록 조회 실패: ${e instanceof Error ? e.name : typeof e}`);
      return repoFailure('GitHub 저장소 목록을 가져오지 못했습니다.');
    }
    // 기다린 뒤에 읽는다 — 캐시에서 온 목록이어도 selected 는 지금의 대상 기준
    const selected = this.projects();
    const repos: RepoListItem[] = list.repos.map((r) => ({
      path: r.path,
      defaultBranch: r.defaultBranch,
      private: r.isPrivate,
      archived: r.archived,
      fork: r.fork,
      updatedAt: r.updatedAt,
      webUrl: r.webUrl,
      selected: selected.some((c) => same(c, r.path)),
    }));
    return { max: MAX_PROJECTS, ok: true, repos, truncated: list.truncated };
  }

  /** `#repoFetches` 줄 안에서만 부른다. */
  async #cachedRepos(refresh: boolean): Promise<RepoList> {
    const cache = this.#repoCache;
    const now = this.#now();
    if (!refresh && cache !== null && now - cache.at < REPO_CACHE_MS) {
      return cache.list;
    }
    if (refresh && this.#lastAttemptAt !== 0 && now - this.#lastAttemptAt < REPO_REFRESH_MIN_MS) {
      if (cache !== null) {
        return cache.list;
      }
      throw new RefreshTooSoon();
    }
    const failure = this.#repoFailure;
    if (!refresh && failure !== null && now - failure.at < REPO_FAILURE_CACHE_MS) {
      throw failure.error; // 실패도 잠시 기억한다 — 화면의 목록 조회가 GitHub 호출 한도를 두드리지 않게
    }
    this.#lastAttemptAt = now;
    try {
      const fresh = await this.#github.ownRepos();
      this.#repoCache = { at: now, list: fresh };
      this.#repoFailure = null;
      return fresh;
    } catch (e) {
      this.#repoFailure = { at: now, error: e };
      throw e;
    }
  }

  /**
   * 대상 프로젝트를 보낸 묶음으로 한 번에 바꾼다. 새로 들어오는 저장소만 GitHub 에서 확인해 정규 경로로 맞추고, 실패한 것은 `rejected` 로
   * 돌려주며 나머지는 저장한다. 빠진 기존 대상은 `removed`(진행 중 세션은 `removeProject` 처럼 끝까지 진행). 상한 초과면 아무것도 저장하지 않는다.
   * 추가가 있으면 스캔은 한 번만 건다.
   */
  setProjects(wanted: readonly (string | null | undefined)[] | null | undefined): Promise<SetProjectsResult> {
    return this.#changes(async () => {
      if (wanted != null && wanted.length > MAX_REQUEST_PATHS) {
        return setResult(false, `한 번에 보낼 수 있는 저장소는 최대 ${MAX_REQUEST_PATHS}개입니다(${wanted.length}개 받음). 저장하지 않았습니다.`, [], [], []);
      }
      const rejected: RejectedPath[] = [];
      const valid: string[] = [];
      for (const p of distinctRequested(wanted)) {
        if (validPath(p)) {
          valid.push(p);
        } else {
          rejected.push({ path: p, reason: 'owner/repo 형식이 아닙니다.' });
        }
      }
      if (valid.length > MAX_PROJECTS) {
        return setResult(false, `대상 프로젝트는 최대 ${MAX_PROJECTS}개입니다(${valid.length}개 선택). 저장하지 않았습니다.`, [], [], rejected);
      }
      const before = this.projects();
      const after: string[] = [];
      const added: string[] = [];
      for (const p of valid) {
        const known = before.find((c) => same(c, p));
        if (known !== undefined) {
          addIfAbsent(after, known);
        } else {
          await this.#resolveNew(p, after, added, rejected);
        }
      }
      const removed = before.filter((c) => !after.some((a) => same(a, c)));
      if (added.length > 0 || removed.length > 0) {
        writeIssueProjects(this.#settings, after);
        for (const r of removed) {
          this.#projectCache.delete(r);
        }
        log.info(`이슈 에이전트 대상 프로젝트 일괄 저장: 추가 ${added.length}개, 삭제 ${removed.length}개, 거부 ${rejected.length}개 (현재 ${after.length}개)`);
      }
      if (added.length > 0) {
        this.#onAdded();
      }
      const result =
        `대상 프로젝트 ${after.length}개: 추가 ${added.length} · 삭제 ${removed.length} · 거부 ${rejected.length}` +
        (removed.length === 0 ? '' : ' (진행 중인 세션은 끝까지 진행됩니다)');
      return setResult(true, result, added, removed, rejected);
    });
  }

  /**
   * 구성 묶음 가져오기용: 기존 대상 ∪ 들어온 대상. 기존 대상은 지우지 않고, 새로 들어오는 것만 `setProjects` 와 같은 규칙으로
   * 확인한다(표기·GitHub 확인·개인 저장소). 합계가 상한을 넘으면 목록을 바꾸지 않는다. 추가가 있으면 스캔은 한 번.
   * 돌려주는 값: 가져오기 응답에 실을 한 줄(추가·거부 수, 상한 초과 사실).
   */
  mergeProjects(incoming: readonly (string | null | undefined)[] | null | undefined): Promise<string> {
    return this.#changes(async () => {
      if (incoming != null && incoming.length > MAX_REQUEST_PATHS) {
        return `대상 프로젝트 ${incoming.length}개가 한 번에 받을 수 있는 ${MAX_REQUEST_PATHS}개를 넘어 합치지 않았습니다`;
      }
      const rejected: RejectedPath[] = [];
      const before = this.projects();
      const after = [...before];
      const added: string[] = [];
      for (const p of distinctRequested(incoming)) {
        if (before.some((c) => same(c, p))) {
          continue;
        }
        if (validPath(p)) {
          await this.#resolveNew(p, after, added, rejected);
        } else {
          rejected.push({ path: p, reason: 'owner/repo 형식이 아닙니다.' });
        }
      }
      if (after.length > MAX_PROJECTS) {
        return `대상 프로젝트가 합쳐 ${after.length}개가 되어 최대 ${MAX_PROJECTS}개를 넘으므로 합치지 않았습니다(거부 ${rejected.length})`;
      }
      if (added.length > 0) {
        writeIssueProjects(this.#settings, after);
        log.info(`구성 묶음 가져오기: 대상 프로젝트 추가 ${added.length}개, 거부 ${rejected.length}개 (현재 ${after.length}개)`);
        this.#onAdded();
      }
      const why = rejected.length === 0 ? '' : ` — ${rejected[0]!.reason}`;
      return `대상 프로젝트 추가 ${added.length} · 거부 ${rejected.length}${why}`;
    });
  }

  /** 새로 들어오는 저장소 하나를 GitHub 에서 확인해 `after`·`added` 에 넣거나 `rejected` 에 사유를 남긴다. */
  async #resolveNew(p: string, after: string[], added: string[], rejected: RejectedPath[]): Promise<void> {
    try {
      const gp = await this.#github.project(p);
      if (!isUserOwned(gp)) {
        rejected.push({ path: p, reason: ORG_REJECTED });
        return;
      }
      if (addIfAbsent(after, gp.path)) {
        this.#projectCache.set(gp.path, gp);
        added.push(gp.path);
      }
    } catch (e) {
      // GitHub 가 준 실패만 문구를 싣는다(그 글에는 토큰이 없다). 그 밖의 오류는 종류를 알 수 없어 고정 문구
      rejected.push({ path: p, reason: e instanceof GitHubError ? e.message : 'GitHub 에서 찾지 못했습니다.' });
    }
  }
}

// ---------------------------------------------------------------- 내부

/**
 * 비동기 작업을 한 줄로 세운다: 앞의 것이 끝난(성공이든 실패든) 뒤에 다음 것을 시작한다.
 * 줄 안의 작업이 같은 줄에 다시 서면 끝나지 않으니(다시 들어갈 수 없다) 줄 안에서는 줄에 서는 메서드를 부르지 않는다.
 */
function serializer(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return (task) => {
    const run = tail.then(task);
    tail = run.catch(() => undefined);
    return run;
  };
}

/** 새 대상 프로젝트는 개인(User) 소유 저장소만 받는다. */
function isUserOwned(project: Project): boolean {
  return project.ownerType === 'User';
}

function repoFailure(reason: string): RepoListResult {
  return { max: MAX_PROJECTS, ok: false, reason, repos: [], truncated: false };
}

function repoReason(e: GitHubError): string {
  switch (e.kind) {
    case 'UNAUTHORIZED':
      return 'GitHub 토큰이 유효하지 않거나 만료됐습니다.';
    case 'NOT_ACCESSIBLE':
    case 'RATE_LIMITED':
      return `권한이 부족하거나 호출 한도를 넘었습니다: ${e.message}`;
    default:
      return `GitHub 저장소 목록을 가져오지 못했습니다: ${e.message}`;
  }
}

function setResult(ok: boolean, result: string, added: string[], removed: string[], rejected: RejectedPath[]): SetProjectsResult {
  return { ok, result, added, removed, rejected };
}

/** 대소문자를 무시하고 없을 때만 넣는다. 넣었으면 true. */
function addIfAbsent(list: string[], path: string): boolean {
  if (list.some((c) => same(c, path))) {
    return false;
  }
  list.push(path);
  return true;
}

/** 요청으로 들어온 경로를 다듬어(공백·앞뒤 `/`) 빈 것과 중복(대소문자 무시)을 뺀다. 순서는 들어온 대로. */
function distinctRequested(wanted: readonly (string | null | undefined)[] | null | undefined): string[] {
  const out: string[] = [];
  for (const w of wanted ?? []) {
    const p = trimSlashes(w);
    if (p !== '') {
      addIfAbsent(out, p);
    }
  }
  return out;
}

function validPath(p: string): boolean {
  try {
    ownerRepo(p);
    return true;
  } catch {
    return false;
  }
}

/** 앞뒤 공백을 떼고, 그다음 앞뒤의 `/` 를 뗀다. */
function trimSlashes(path: string | null | undefined): string {
  return (path ?? '').trim().replace(/^\/+|\/+$/g, '');
}

function same(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
