import type { AgentOverview, IssueSessionView, OpenIssueItem, OpenIssueList, RunningInfo } from '@api/agent.ts';
import type { IssueEventView } from '@api/common.ts';
import { RESEARCH_EVENT_BASE } from '@api/research.ts';
import type { RepoListItem } from '@api/settings.ts';

import { dur, kfmt, STATE_NAMES } from '../../lib/format.ts';

/**
 * 에이전트 화면의 계산(순수 함수 — 시험한다). 옛 `agent.html` 의 같은 이름 함수와 같은 규칙.
 */

/** 스테퍼의 단계(CSS `.steps` 의 칸 수와 맞출 것) */
export const STEPS: readonly { readonly k: string; readonly n: string; readonly wait?: true }[] = [
  { k: 'ANALYZING', n: '분석' },
  { k: 'DESIGN_WAIT', n: '설계 확인', wait: true },
  { k: 'FIXING', n: '코드 수정' },
  { k: 'VERIFYING', n: '검증' },
  { k: 'REVIEW_WAIT', n: '리뷰 확인', wait: true },
  { k: 'PUSHING', n: '푸시 · PR' },
  { k: 'DONE', n: '완료' },
];
export const ORDER: Readonly<Record<string, number>> = { NEW: 0, PREPARING: 1, ANALYZING: 1, READY: 2, DESIGN_WAIT: 2, FIXING: 3, VERIFYING: 4, REVIEW_WAIT: 5, PUSHING: 6, DONE: 7 };
/** 활동 로그 줄 머리의 기호 */
export const ICON: Readonly<Record<string, string>> = { STATE: '⇢', INFO: 'ℹ', REPLY: '💬', CLAUDE: '✦', TOOL: '›', TOOL_RESULT: '↳', TEXT: '…', GIT: '⎇', REMOTE: '⬡', ERROR: '✖' };
/** 타임라인에서 빼는 종류(활동 로그에만) */
export const HIDDEN_TL: ReadonlySet<string> = new Set(['TOOL', 'TOOL_RESULT', 'TEXT']);
/** 이슈 세션 이벤트의 세션 id 는 이보다 작다(리서치·플랫폼 관리·작업 공간은 10억 이상) */
export const ISSUE_EVENT_MAX = RESEARCH_EVENT_BASE;

export const isActive = (st: string | null | undefined): boolean => !(st === 'DONE' || st === 'FAILED' || st === 'ABORTED');
export const isWaiting = (st: string | null | undefined): boolean => st === 'DESIGN_WAIT' || st === 'REVIEW_WAIT' || st === 'MERGE_WAIT';
export const repoName = (path: string): string => path.split('/').pop() ?? path;
export const stateName = (st: string): string => STATE_NAMES[st] ?? st;

// ---------------------------------------------------------------- 주소

/** 주소의 세션: `#s=<세션 id>` 또는 `#ref=<owner/repo#번호>`(알림함의 이슈 알림 — 그 이슈의 가장 최근 세션). */
export type HashTarget = { readonly kind: 'id'; readonly id: number } | { readonly kind: 'ref'; readonly ref: string } | null;

export function parseHash(hash: string): HashTarget {
  const m = /#s=(\d+)/.exec(hash);
  if (m !== null) {
    return { kind: 'id', id: Number(m[1]) };
  }
  const r = /#ref=([^&]+)/.exec(hash);
  if (r === null) {
    return null;
  }
  let ref = r[1] ?? '';
  try {
    ref = decodeURIComponent(ref);
  } catch {
    // 잘못된 % 표기 — 글자 그대로
  }
  return { kind: 'ref', ref };
}

/** 주소가 가리키는 세션 id. `#ref=` 는 목록에서 찾는다(없으면 null). `#s=` 는 목록에 없어도 그 id. */
export function hashSession(hash: string, sessions: readonly Pick<IssueSessionView, 'id' | 'projectPath' | 'issueNumber'>[]): number | null {
  const t = parseHash(hash);
  if (t === null) {
    return null;
  }
  if (t.kind === 'id') {
    return t.id;
  }
  return refSession(t.ref, sessions);
}

/** `owner/repo#번호` 이슈의 세션 id(목록에 없으면 null) */
export function refSession(ref: string, sessions: readonly Pick<IssueSessionView, 'id' | 'projectPath' | 'issueNumber'>[]): number | null {
  return sessions.find((s) => `${s.projectPath}#${s.issueNumber}` === ref)?.id ?? null;
}

/**
 * 처음 고를 세션: 주소의 세션(목록에 있을 때) → 대표 세션(확인 대기 먼저) → 맨 위. 목록이 비었으면 null.
 * `exclude` 는 열어 보니 없던 세션(주소가 가리킨 지워진 세션 — 다시 고르지 않는다).
 */
export function initialSession(hash: string, ov: Pick<AgentOverview, 'sessions' | 'activeId'>, exclude: number | null = null): number | null {
  const sessions = ov.sessions.filter((s) => s.id !== exclude);
  const h = hashSession(hash, sessions);
  if (h !== null && sessions.some((s) => s.id === h)) {
    return h;
  }
  if (ov.activeId !== null && ov.activeId !== exclude) {
    return ov.activeId;
  }
  return sessions[0]?.id ?? null;
}

// ---------------------------------------------------------------- 세션 목록 · 프로젝트 거르기

export interface FilterChoices {
  /** 거르기 상자를 보일지(프로젝트가 둘 이상일 때) */
  readonly show: boolean;
  /** 지금 적용되는 값('' = 전체) — 고른 값이 목록에 없으면 '' */
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

/** 거르기 선택지: 대상 프로젝트 + 세션에 남아 있는 프로젝트(이름 옆에 세션 수). */
export function filterChoices(projects: readonly string[], sessions: readonly Pick<IssueSessionView, 'projectPath'>[], chosen: string): FilterChoices {
  const counts = new Map<string, number>();
  sessions.forEach((s) => counts.set(s.projectPath, (counts.get(s.projectPath) ?? 0) + 1));
  const all = [...new Set([...projects, ...counts.keys()])];
  if (all.length < 2) {
    return { show: false, value: '', options: [] };
  }
  return {
    show: true,
    value: all.includes(chosen) ? chosen : '',
    options: [{ value: '', label: `전체 프로젝트 (${sessions.length})` }, ...all.map((p) => ({ value: p, label: `${repoName(p)} (${counts.get(p) ?? 0})` }))],
  };
}

// ---------------------------------------------------------------- 세션 상세 · 이벤트 합치기

/** 화면이 들고 있는 세션(조회 결과 + 실시간으로 더한 이벤트). */
export interface SessionData {
  readonly id: number;
  readonly session: IssueSessionView;
  /** id 순(실시간 이벤트와 조회 결과를 섞어도) */
  readonly events: readonly IssueEventView[];
  /**
   * 조회 커서: 서버에서 받아 온 이벤트의 가장 큰 id. 다음 증분 조회(`afterId`)가 여기서부터 읽는다.
   * 실시간 이벤트는 커서를 옮기지 않는다 — 조회 중에 놓친 이벤트가 있어도 다음 조회가 메운다.
   */
  readonly lastEventId: number;
}

/**
 * id 로 겹침을 빼고 id 순으로. id 가 없는 이벤트(기록 실패 — 실시간으로만 받는다)는 받은 자리에 둔다: 앞에 있던 이벤트 바로 뒤
 * (끝에 모아 두면 뒤에 온 이벤트들이 그 위로 쌓여 오래된 오류가 가장 새 일처럼 보인다).
 */
export function byId(events: readonly IssueEventView[]): IssueEventView[] {
  const seen = new Set<number>();
  const out: { e: IssueEventView; key: number }[] = [];
  let before = 0;
  for (const e of events) {
    if (e.id > 0) {
      if (seen.has(e.id)) {
        continue;
      }
      seen.add(e.id);
      before = e.id;
    }
    out.push({ e, key: e.id > 0 ? e.id : before + 0.5 });
  }
  return out.sort((a, b) => a.key - b.key).map((x) => x.e); // 안정 정렬 — 같은 자리의 기록 실패 이벤트는 받은 순서대로
}

/**
 * 조회 결과를 합친다. 같은 세션이면 가지고 있던 이벤트(실시간으로 받은 것 포함)와 섞어 id 순으로 — 다시 연결된 뒤 밀린 이벤트를
 * 읽어 와도 그 사이 실시간으로 먼저 온 것보다 앞에 놓인다. `full` 이면 조회 결과가 기준이고, 가지고 있던 것 중 조회 범위 밖
 * (받은 가장 큰 id 보다 새 것)만 남긴다. 다른 세션이면 새로 시작한다.
 */
export function mergeSession(prev: SessionData | null, id: number, session: IssueSessionView, events: readonly IssueEventView[], full: boolean): SessionData {
  const same = prev !== null && prev.id === id;
  const fetchedMax = events.reduce((a, e) => Math.max(a, e.id), 0);
  let merged: IssueEventView[];
  if (!same) {
    merged = byId(events);
  } else if (full) {
    merged = byId([...events, ...prev.events.filter((e) => e.id > fetchedMax)]);
  } else {
    merged = byId([...prev.events, ...events]);
  }
  const lastEventId = Math.max(fetchedMax, same && !full ? prev.lastEventId : 0);
  return { id, session, events: merged, lastEventId };
}

/** 실시간 이벤트를 더한다(이 세션의 것이 아니거나 이미 있으면 그대로 돌려준다). 조회 커서는 옮기지 않는다. */
export function addLiveEvent(prev: SessionData, e: IssueEventView): SessionData {
  if (e.sessionId !== prev.id || (e.id > 0 && prev.events.some((x) => x.id === e.id))) {
    return prev;
  }
  return { ...prev, events: byId([...prev.events, e]) };
}

/**
 * 목록 조회로 본 세션이 화면의 것과 다를 때 어떻게 다시 읽을지: 같으면 none, 바뀌었으면 증분(inc),
 * 끝난 세션이 다시 시작됐으면 처음부터(full — 다시 시작하면 서버가 앞 회차의 이벤트를 지운다).
 */
export function reloadNeed(shown: Pick<IssueSessionView, 'state' | 'updatedAt'>, row: Pick<IssueSessionView, 'state' | 'updatedAt'>): 'none' | 'inc' | 'full' {
  if (shown.state === row.state && shown.updatedAt === row.updatedAt) {
    return 'none';
  }
  return !isActive(shown.state) && isActive(row.state) ? 'full' : 'inc';
}

/**
 * 증분 조회(`afterId`) 응답을 어떻게 다룰지.
 * - drop: 같은 세션을 처음부터 읽는 중이다 — 그 조회가 이 응답보다 새 것을 가져오고 스스로 메운다(먼저 온 증분이 반영되면
 *   순번 확인에 걸려 처음부터 읽은 결과가 버려진다).
 * - full: 화면의 세션은 끝났는데 응답은 진행 중이다 — 다시 시작됐다. 서버가 앞 회차의 이벤트를 지웠으니 합치지 말고 처음부터
 *   (합치면 앞 회차의 로그가 남고, 그 뒤 목록 조회는 이미 진행 중인 상태를 보고 다시 읽지 않는다).
 * - apply: 합친다.
 */
export function incrementalVerdict(shown: Pick<IssueSessionView, 'state'>, fetched: Pick<IssueSessionView, 'state'>, fullInFlight: boolean): 'apply' | 'drop' | 'full' {
  if (fullInFlight) {
    return 'drop';
  }
  return !isActive(shown.state) && isActive(fetched.state) ? 'full' : 'apply';
}

// ---------------------------------------------------------------- 단계 · 모델 아바타

export interface StepModel {
  readonly model: string;
  readonly effort: string;
  readonly runs: number;
}

/** 「▶ <작업> 시작 (model/effort, …)」 의 작업 이름으로 단계를 정한다(분석·선분석·재설계 → 분석, 수정 → 코드 수정, 리뷰 → 검증). */
export function stepOfLabel(label: string): string | null {
  if (/리뷰/.test(label)) {
    return 'VERIFYING';
  }
  if (/수정/.test(label)) {
    return 'FIXING';
  }
  return /분석|설계/.test(label) ? 'ANALYZING' : null;
}

/**
 * 단계별로 쓴 모델. 뒤이어 「→ 'opus' 로 대체 실행」 경고가 오면 그 단계의 모델을 대체 모델로 바꾼다.
 * 돌려주는 순서는 단계를 마지막으로 돌린 순서다(마지막 것이 「마지막으로 돌린 단계」 — 피드백으로 수정을 다시 돌리면 수정이 뒤로).
 */
export function stepModels(events: readonly Pick<IssueEventView, 'kind' | 'message'>[]): Map<string, StepModel> {
  const out = new Map<string, StepModel>();
  let lastStep: string | null = null;
  for (const e of events) {
    const msg = e.message ?? '';
    if (e.kind === 'CLAUDE') {
      const m = /^▶\s*(.+?)\s*시작\s*\(([a-z0-9.-]+)\/([a-z]+)/.exec(msg);
      const k = m === null ? null : stepOfLabel(m[1] ?? '');
      if (m === null || k === null) {
        continue;
      }
      lastStep = k;
      const runs = (out.get(k)?.runs ?? 0) + 1;
      out.delete(k); // 다시 돌린 단계를 맨 뒤로(Map 은 처음 넣은 자리를 지킨다)
      out.set(k, { model: m[2] ?? '', effort: m[3] ?? '', runs });
    } else if (e.kind === 'ERROR' && lastStep !== null) {
      const f = /→\s*'([a-z0-9.-]+)'\s*로 대체 실행/.exec(msg);
      const cur = out.get(lastStep);
      if (f !== null && cur !== undefined) {
        out.set(lastStep, { ...cur, model: f[1] ?? cur.model });
      }
    }
  }
  return out;
}

export interface StepView {
  readonly k: string;
  readonly n: string;
  /** stp 다음에 붙는 클래스(done · cur · cur wait · fail) */
  readonly cls: string;
  readonly mark: string;
  /** 그 단계에 머문 시간 */
  readonly du: string;
  /** 단계에서 쓴 모델(노드 툴팁) */
  readonly title: string | null;
}

/**
 * 스테퍼: 단계마다 상태·머문 시간·쓴 모델, 진행선 비율(0~1). 머문 시간은 상태 이벤트(STATE — `detail` 이 상태, 없으면 글의 → 뒤)
 * 사이의 간격이고, 진행 중인 마지막 단계는 지금까지. 실패·중단이면 실패한 단계에 ! 를 단다.
 */
export function stepsView(s: Pick<IssueSessionView, 'state'>, events: readonly Pick<IssueEventView, 'kind' | 'message' | 'detail' | 'createdAt'>[], now: number): { readonly steps: StepView[]; readonly progress: number } {
  const cur = ORDER[s.state] ?? 0;
  const terminal = s.state === 'FAILED' || s.state === 'ABORTED';
  const stateEv = events
    .filter((e) => e.kind === 'STATE')
    .map((e) => ({ st: e.detail || (e.message ?? '').split('→').pop()?.trim() || '', t: new Date(e.createdAt).getTime() }));
  const spent = new Map<string, number>();
  stateEv.forEach((x, i) => {
    const next = stateEv[i + 1];
    const end = next !== undefined ? next.t : !terminal && s.state !== 'DONE' ? now : x.t;
    // 지금 시각이 막 온 상태 이벤트보다 앞설 수 있다(몇 초마다 고치는 시계·서버와 브라우저의 시계 차) — 빼지 않게 0 아래로 내리지 않는다
    spent.set(x.st, (spent.get(x.st) ?? 0) + Math.max(0, end - x.t));
  });
  let failAt: string | null = null;
  if (terminal) {
    for (let i = stateEv.length - 1; i >= 0; i--) {
      const st = stateEv[i]?.st ?? '';
      if (ORDER[st] !== undefined && st !== 'NEW') {
        failAt = st;
        break;
      }
    }
  }
  const failOrder = failAt === null ? null : (ORDER[failAt] ?? null);
  const models = stepModels(events);
  const steps = STEPS.map((x, i): StepView => {
    const o = ORDER[x.k] ?? 0;
    let cls = '';
    let mark = String(i + 1);
    if (terminal) {
      if (x.k === failAt) {
        cls = 'fail';
        mark = '!';
      } else if (failOrder !== null && o < failOrder) {
        cls = 'done';
        mark = '✓';
      }
    } else if (s.state === 'DONE' || o < cur) {
      cls = 'done';
      mark = '✓';
    } else if (o === cur) {
      cls = x.wait && s.state !== 'READY' ? 'cur wait' : 'cur';
    }
    const m = models.get(x.k);
    const ms = spent.get(x.k);
    return { k: x.k, n: x.n, cls, mark, du: ms ? dur(ms) : '', title: m === undefined ? null : `${m.model} / ${m.effort} · ${m.runs}회 실행` };
  });
  const segs = STEPS.length - 1;
  const prog = s.state === 'DONE' ? segs : Math.max(0, Math.min(segs, terminal ? (failOrder !== null ? failOrder - 1 : 0) : cur - 1));
  return { steps, progress: prog / segs };
}

export const STAGE_KO: Readonly<Record<string, string>> = { ANALYZE: '기획 · 분석/설계', FIX: '개발 · 코드 수정', VERIFY: '테스트 · 독립 리뷰' };
const STAGE_STEP: Readonly<Record<string, string>> = { ANALYZE: 'ANALYZING', FIX: 'FIXING', VERIFY: 'VERIFYING' };
/** 단계별 통상 소요(분석 6분·개발 40분·검증 8분) — 지나면 85% 근처에서 멈춘다 */
const STAGE_TAU: Readonly<Record<string, number>> = { ANALYZE: 6 * 60e3, FIX: 40 * 60e3, VERIFY: 8 * 60e3 };

export interface RiderView {
  /** run(실행 중 — 통통 튄다) · idle(확인 대기 — 조는 모습) */
  readonly mode: 'run' | 'idle';
  readonly model: string;
  /** 꼬리표 글 */
  readonly info: string;
  readonly title: string;
  /** .flow 안의 가로 위치(CSS) */
  readonly left: string;
  /** 걸린 시간 · 진행률 추정(실행 중일 때만) */
  readonly elapsed: string;
}

/**
 * 스테퍼 위의 아바타: 실행 중이면 그 단계 위에서 다음 노드 쪽으로 천천히(1-e^(-경과/τ), 최대 85% — 도착은 상태 전이 때만),
 * 확인 대기면 그 단계 위에 서 있다. 끝난 세션은 null. 모델은 실행 중 모델 > 마지막으로 돌린 단계의 모델 > opus.
 */
export function riderView(s: Pick<IssueSessionView, 'state'>, ri: RunningInfo | null, events: readonly Pick<IssueEventView, 'kind' | 'message'>[], now: number): RiderView | null {
  if (!isActive(s.state)) {
    return null;
  }
  const stepKey = ri === null ? undefined : STAGE_STEP[ri.stage];
  let idx = stepKey !== undefined ? STEPS.findIndex((x) => x.k === stepKey) : (ORDER[s.state] || 1) - 1;
  idx = Math.max(0, Math.min(STEPS.length - 1, idx));
  const used = [...stepModels(events).values()];
  const model = ri !== null ? ri.model : (used[used.length - 1]?.model ?? 'opus');
  const elapsed = ri !== null ? now - ri.startedAt : 0;
  const frac = ri !== null ? Math.min(0.85, 1 - Math.exp(-elapsed / (STAGE_TAU[ri.stage] ?? 600e3))) : 0;
  const stage = ri === null ? '' : (STAGE_KO[ri.stage] ?? ri.stage);
  return {
    mode: ri !== null ? 'run' : 'idle',
    model,
    info: ri !== null ? `${model} · ${ri.effort} · ${stage}` : `${model} · ${stateName(s.state)}`,
    title: ri !== null ? `${model} / ${ri.effort} — ${stage} 실행 중` : `${model} — ${stateName(s.state)}`,
    left: `calc(10px + (100% - 20px) * ${(idx + 0.5 + frac) / STEPS.length})`,
    elapsed: ri !== null ? `${dur(elapsed)} · ${Math.round((frac / 0.85) * 100)}%` : '',
  };
}

// ---------------------------------------------------------------- 머리 · 확인 카드

export interface Stats {
  readonly elapsed: string;
  readonly claudeRuns: number;
  readonly tools: number;
  /** 토큰(입력 ↑ · 출력 ↓) 또는 — */
  readonly tokens: string;
}

/** 구독제라 비용 대신 토큰: Claude 실행 완료 이벤트(「■ …」)의 「토큰 in=N out=M」 합. 걸린 시간은 첫 이벤트부터(진행 중이면 지금까지). */
export function statsOf(s: Pick<IssueSessionView, 'state' | 'createdAt' | 'updatedAt'>, events: readonly Pick<IssueEventView, 'kind' | 'message' | 'createdAt'>[], now: number): Stats {
  const claude = events.filter((e) => e.kind === 'CLAUDE' && (e.message ?? '').startsWith('■'));
  let tin = 0;
  let tout = 0;
  for (const e of claude) {
    const m = /토큰 in=(\d+) out=(\d+)/.exec(e.message ?? '');
    if (m !== null) {
      tin += Number(m[1]);
      tout += Number(m[2]);
    }
  }
  const first = new Date(events[0]?.createdAt ?? s.createdAt).getTime();
  const last = isActive(s.state) ? now : new Date(s.updatedAt).getTime();
  return {
    elapsed: dur(last - first),
    claudeRuns: claude.length,
    tools: events.filter((e) => e.kind === 'TOOL').length,
    tokens: tin || tout ? `↑${kfmt(tin)} ↓${kfmt(tout)}` : '—',
  };
}

export interface ActionView {
  /** 카드를 보일지(끝나지 않은 세션) */
  readonly show: boolean;
  readonly waiting: boolean;
  /** 진행·피드백을 막는다(대표 세션이 아니거나 앞 답변을 처리하는 중) */
  readonly blocked: boolean;
  readonly note: string;
}

export function actionView(s: Pick<IssueSessionView, 'id' | 'state'>, ov: Pick<AgentOverview, 'activeIds' | 'busyIds'> | null): ActionView {
  const waiting = isWaiting(s.state);
  const mine = ov !== null && ov.activeIds.includes(s.id);
  const busyMine = ov !== null && ov.busyIds.includes(s.id);
  const multi = (ov?.activeIds.length ?? 0) > 1;
  return {
    show: isActive(s.state),
    waiting,
    blocked: !mine || busyMine,
    note:
      waiting && busyMine
        ? '이전 답변을 처리하는 중입니다…'
        : waiting
          ? multi
            ? '동시 진행 중: 자기방에서는 「repo#1 진행」처럼 대상을 앞에 붙여 답합니다'
            : '메신저 자기방에서는 「진행」「중단」「diff」「피드백: …」 만 인정됩니다'
          : '',
  };
}

/** 브랜치 주소: 이슈 주소(`…/issues/12`)의 저장소 + `/tree/<브랜치>`. http(s) 가 아니면 null. */
export function branchUrl(issueUrl: string | null, branch: string | null): string | null {
  if (!issueUrl || !branch || !/^https?:\/\//.test(issueUrl)) {
    return null;
  }
  return `${issueUrl.replace(/\/issues\/\d+.*$/, '')}/tree/${branch}`;
}

/** 밖으로 여는 링크로 쓸 수 있는 주소(http·https 만) */
export const httpUrl = (u: string | null | undefined): string | null => (u && /^https?:\/\//.test(u) ? u : null);

// ---------------------------------------------------------------- 서브 에이전트

export interface SubAgent {
  /** 시작 이벤트 id */
  readonly id: number;
  readonly desc: string;
  readonly at: number;
  /** run(실행 중) · done · err · lost(세션이 끝났는데 결과 기록이 없다) */
  readonly status: 'run' | 'done' | 'err' | 'lost';
  readonly sec: number;
  /** 펼쳐 볼 본문의 이벤트(결과가 있으면 결과, 없으면 시작 프롬프트) */
  readonly detailId: number;
  /** 결과 본문의 앞부분(실시간으로 받아 본문이 있을 때만) */
  readonly summary: string;
}

/**
 * 서브 에이전트(Agent/Task 도구) 현황. 시작: TOOL 「Agent <설명>」 / 완료: TOOL_RESULT 「↳ Agent 완료 (<설명>) · Ns」 —
 * 설명으로 짝짓는다(병렬이라 순서로는 못 맞춘다). `alive` 는 세션이 지금 작업 중인지.
 */
export function subagentList(events: readonly IssueEventView[], alive: boolean, now: number): SubAgent[] {
  const starts: { id: number; desc: string; at: number }[] = [];
  const done: { desc: string; sec: number; err: boolean; at: number; ev: IssueEventView }[] = [];
  for (const e of events) {
    const m = e.message ?? '';
    if (e.kind === 'TOOL' && /^(Agent|Task)\s/.test(m)) {
      starts.push({ id: e.id, desc: m.replace(/^(Agent|Task)\s+/, '').trim(), at: new Date(e.createdAt).getTime() });
    } else if (e.kind === 'TOOL_RESULT' && /^(↳|⚠) (Agent|Task) 완료/.test(m)) {
      const mm = /완료 \((.*)\) · (\d+)s( · 오류)?/.exec(m);
      done.push({ desc: mm ? (mm[1] ?? '').trim() : '', sec: mm ? Number(mm[2]) : 0, err: !!mm?.[3], at: new Date(e.createdAt).getTime(), ev: e });
    }
  }
  return starts.map((s) => {
    const i = done.findIndex((d) => d.desc === s.desc || (!d.desc && d.at > s.at));
    const d = i >= 0 ? done.splice(i, 1)[0] : undefined;
    const status = d !== undefined ? (d.err ? 'err' : 'done') : alive ? 'run' : 'lost';
    return {
      id: s.id,
      desc: s.desc,
      at: s.at,
      status,
      sec: d !== undefined ? d.sec : Math.round((now - s.at) / 1000),
      detailId: d !== undefined ? d.ev.id : s.id,
      summary: d?.ev.detail ? String(d.ev.detail).replace(/\s+/g, ' ').slice(0, 140) : '',
    };
  });
}

// ---------------------------------------------------------------- 작업 공간으로

const clip = (h: string, t: string | null, max: number): string => {
  const s = (t ?? '').replace(/\r/g, '').trim();
  return s ? `\n\n## ${h}\n${s.length > max ? `${s.slice(0, max)}\n…(이하 생략)` : s}` : '';
};

/** 이슈 세션의 기록(설계·변경 요약·검증)을 작업 공간 입력칸에 넘겨줄 글(localStorage `ws.draft`). */
export function workspaceDraft(s: IssueSessionView): { readonly text: string; readonly from: string } {
  const text =
    `아래는 이슈 ${s.projectPath}#${s.issueNumber} 「${s.issueTitle ?? ''}」 의 에이전트 작업 기록입니다. 이것을 근거로 다음 일을 해 주세요:\n\n(여기에 할 일을 적으세요)\n\n---\n` +
    (s.issueUrl ? `이슈: ${s.issueUrl}\n` : '') +
    `상태: ${stateName(s.state)}` +
    (s.branchName ? `\n브랜치: ${s.branchName}` : '') +
    (s.prUrl ? `\nPR: ${s.prUrl}` : '') +
    clip('설계안', s.designText, 7000) +
    clip('변경 요약', s.changeSummary, 5000) +
    clip('검증 결과', s.verifyResult, 4000);
  return { text, from: `이슈 ${repoName(s.projectPath)}#${s.issueNumber} 기록` };
}

// ---------------------------------------------------------------- 이슈 목록 창

/** 왼쪽 저장소 한 줄: 대상 프로젝트(★) 먼저, 그다음 대상이 아닌 내 저장소. */
export interface RepoEntry {
  readonly path: string;
  readonly target: boolean;
  /** 토큰의 내 저장소 목록에 있다 */
  readonly mine: boolean;
  readonly isPrivate: boolean;
  readonly archived: boolean;
}

export function repoEntries(targets: readonly string[], repos: readonly Pick<RepoListItem, 'path' | 'private' | 'archived'>[]): RepoEntry[] {
  const tset = new Set(targets.map((p) => p.toLowerCase()));
  const mine = new Map(repos.map((r) => [r.path.toLowerCase(), r]));
  const out: RepoEntry[] = targets.map((p) => {
    const r = mine.get(p.toLowerCase());
    return { path: p, target: true, mine: r !== undefined, isPrivate: !!r?.private, archived: !!r?.archived };
  });
  repos.forEach((r) => {
    if (!tset.has(r.path.toLowerCase())) {
      out.push({ path: r.path, target: false, mine: true, isPrivate: !!r.private, archived: !!r.archived });
    }
  });
  return out;
}

/** 저장소 이름: 내 저장소면 소유자를 뗀다. */
export const repoEntryName = (e: Pick<RepoEntry, 'path' | 'mine'>): string => (e.mine ? e.path.split('/').slice(1).join('/') || e.path : e.path);

const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** 창을 열 때 고를 저장소: 마지막으로 본 것 → 목록 거르기의 프로젝트 → 첫 대상 → 맨 위. */
export function initialRepo(list: readonly RepoEntry[], last: string, projFilter: string): string {
  const has = (p: string) => (p ? list.find((e) => samePath(e.path, p)) : undefined);
  return (has(last) ?? has(projFilter) ?? list.find((e) => e.target) ?? list[0])?.path ?? '';
}

export const findRepo = (list: readonly RepoEntry[], path: string): RepoEntry | undefined => list.find((e) => samePath(e.path, path));

type IssueListOk = Extract<OpenIssueList, { ok: true }>;

/** 고른 저장소의 상태 줄 */
export function repoStatus(d: Pick<IssueListOk, 'archived' | 'target' | 'label'>, e: RepoEntry): { readonly kind: 'archived' | 'target' | 'other'; readonly text: string } {
  const archived = d.archived || e.archived;
  const target = d.target ?? e.target;
  if (archived && !target) {
    return { kind: 'archived', text: '보관된 저장소는 시작할 수 없습니다' };
  }
  if (target) {
    return { kind: 'target', text: ` 대상 — '${d.label}' 라벨 이슈 자동 처리 중${archived ? ' · 보관된 저장소는 시작할 수 없습니다' : ''}` };
  }
  return { kind: 'other', text: '대상 아님 — 시작하면 대상에 추가됩니다' };
}

/**
 * 이슈 한 줄의 버튼: 진행 중·완료면 보기(완료는 다시 시작을 두지 않는다 — 올라간 브랜치·PR 과 겹치는 두 번째 PR 이 생긴다),
 * 처리하지 않는 이슈는 없음, 보관 저장소면 비활성, 그 밖에는 시작(세션이 있었으면 다시 시작).
 */
export function issueAction(it: Pick<OpenIssueItem, 'active' | 'state' | 'blocked'>, archived: boolean): { readonly kind: 'go' | 'start' | 'none'; readonly label: string; readonly disabled: boolean; readonly primary: boolean } {
  if (it.active || it.state === 'DONE') {
    return { kind: 'go', label: '보기', disabled: false, primary: false };
  }
  if (it.blocked) {
    return { kind: 'none', label: '', disabled: true, primary: false };
  }
  const label = it.state ? '다시 시작' : '시작';
  return { kind: 'start', label, disabled: archived, primary: !archived && !it.state };
}

/** 시작 전 확인 문구(없으면 묻지 않는다): 다시 시작이면 기록이 지워진다는 것, 대상이 아니면 대상에 추가된다는 것. */
export function startConfirm(
  it: Pick<OpenIssueItem, 'iid' | 'state'>,
  d: Pick<IssueListOk, 'project' | 'target' | 'label'> & { readonly issues: readonly Pick<OpenIssueItem, 'labels'>[] },
): string {
  const ref = `${d.project}#${it.iid}`;
  const parts: string[] = [];
  if (it.state) {
    parts.push(`${ref} 를 처음부터 다시 시작할까요?\n이전 세션의 설계·활동 기록은 지워집니다.`);
  }
  if (!d.target) {
    const n = d.issues.filter((x) => x.labels.includes(d.label)).length;
    parts.push(`${d.project} 를 대상 프로젝트에 추가하고 #${it.iid} 을 시작합니다. 대상이 되면 '${d.label}' 라벨 이슈(지금 목록에 ${n}건)도 자동으로 처리됩니다.`);
  }
  return parts.join('\n\n');
}

// ---------------------------------------------------------------- 보기 설정

/** 글자 크기 단계(탭 본문 전체를 확대 — `--pz`) */
export const FONT_SCALES: readonly number[] = [1, 1.1, 1.22, 1.35];

/** 저장된 글자 크기 단계(옛 값 s·m·l 도 읽는다). 모르는 값이면 0. */
export function fontIndex(raw: string | null): number {
  const legacy: Readonly<Record<string, number>> = { s: 0, m: 1, l: 2 };
  const n = raw === null ? 0 : (legacy[raw] ?? Number(raw));
  return Number.isInteger(n) ? Math.max(0, Math.min(FONT_SCALES.length - 1, n)) : 0;
}
