import type { NotificationItem } from '@api/common.ts';
import { SCREENS } from '@api/screens.ts';
import { useSyncExternalStore } from 'react';

import { KEYS, readJson, writeJson } from './storage.ts';

/**
 * 알림함(상단 종 버튼). 두 가지를 시간순으로 합쳐 보인다(메신저와 무관한 플랫폼 자체 알림):
 *  ① 화면 알림 — 잠깐 떴다 사라지는 토스트(저장·실패 등). localStorage `da-notices` 에 최근 100건(다른 브라우저 탭·창과 함께 쓴다).
 *  ② 플랫폼 알림 — 이슈 에이전트·질의·시스템이 서버에 남긴 것(`GET /api/notifications`, 1분마다).
 * 읽음·비우기 시각도 브라우저가 기억한다(서버는 모른다). 저장소를 못 쓰면 이 화면의 메모리에만 남는다.
 */

/** 화면 알림 한 건(저장 형식 — 옛 화면과 같은 키 이름) */
export interface LocalNotice {
  /** 시각(밀리초) */
  readonly t: number;
  /** 글 */
  readonly m: string;
  /** 종류(ok·err·warn …, 없으면 '') */
  readonly k: string;
  /** 알린 화면(home·agent … — 「○○ 화면」 표기) */
  readonly p: string;
}

export interface NoticeStore {
  /** 이때까지 나온 것은 읽었다 */
  readonly seen: number;
  /** 이때까지 나온 것은 지웠다(플랫폼 알림은 서버에 남으니 이 시각으로 가린다) */
  readonly cleared: number;
  readonly items: readonly LocalNotice[];
}

/** 알림함 한 줄 */
export interface NoticeView {
  readonly t: number;
  readonly m: string;
  readonly b: string | null;
  readonly k: string;
  readonly link: string | null;
  readonly src: string;
}

export const NOTICE_MAX = 100;
const MESSAGE_MAX = 500;
// platform: 3.3.0 전에 남긴 토스트 기록(화면 id 가 settings 로 바뀌었다)
const PAGE_NAMES: Readonly<Record<string, string>> = { platform: '설정', ...Object.fromEntries(SCREENS.map((s) => [s.id, s.label])) };
const KIND_NAMES: Readonly<Record<string, string>> = {
  issue: '이슈 에이전트',
  research: '리서치',
  system: '시스템',
  maintain: '플랫폼 관리',
  workspace: '작업 공간',
};

const EMPTY: NoticeStore = { seen: 0, cleared: 0, items: [] };

/** 저장된 값의 모양인가 */
export function isStore(v: unknown): boolean {
  return v !== null && typeof v === 'object' && Array.isArray((v as { items?: unknown }).items);
}

/** 저장된 값을 읽는다(모양이 다르면 빈 값). */
export function parseStore(v: unknown): NoticeStore {
  if (!isStore(v)) {
    return EMPTY;
  }
  const d = v as { seen?: unknown; cleared?: unknown; items: unknown[] };
  return {
    seen: typeof d.seen === 'number' ? d.seen : 0,
    cleared: typeof d.cleared === 'number' ? d.cleared : 0,
    items: d.items.filter((n): n is LocalNotice => n !== null && typeof n === 'object' && typeof (n as LocalNotice).t === 'number'),
  };
}

/** 화면 알림 + 플랫폼 알림을 최신순으로(비운 시각 이전의 플랫폼 알림은 뺀다). */
export function mergeNotices(d: NoticeStore, srv: readonly NotificationItem[]): NoticeView[] {
  const fromServer = srv
    .filter((n) => n.at > d.cleared)
    .map((n) => ({ t: n.at, m: n.title, b: n.body, k: n.level, link: n.link, src: KIND_NAMES[n.kind] ?? n.kind }));
  const local = d.items.map((n) => ({
    t: n.t,
    m: String(n.m ?? ''),
    b: null,
    k: n.k ?? '',
    link: null,
    src: n.p ? `${PAGE_NAMES[n.p] ?? n.p} 화면` : '',
  }));
  return [...fromServer, ...local].sort((a, b) => b.t - a.t);
}

/** 종 버튼의 배지: 새 알림 수와 색(오류가 있으면 err, 경고·대기면 warn). */
export function badgeOf(all: readonly NoticeView[], seen: number): { readonly count: number; readonly hot: '' | 'err' | 'warn' } {
  const fresh = all.filter((n) => n.t > seen);
  const hot = fresh.some((n) => n.k === 'err') ? 'err' : fresh.some((n) => n.k === 'wait' || n.k === 'warn') ? 'warn' : '';
  return { count: fresh.length, hot };
}

/** 한 건 더하기(최신이 앞, 최대 100건). */
export function addTo(d: NoticeStore, msg: string, kind: string, page: string, now: number, open: boolean): NoticeStore {
  const items = [{ t: now, m: msg.slice(0, MESSAGE_MAX), k: kind, p: page }, ...d.items].slice(0, NOTICE_MAX);
  return { ...d, items, seen: open ? now : d.seen };
}

// ---------------------------------------------------------------- 저장소(이 문서에 하나)

interface State {
  readonly local: NoticeStore;
  readonly server: readonly NotificationItem[];
  readonly open: boolean;
  /** 열기 직전까지 읽은 시각 — 그 뒤의 것을 강조한다 */
  readonly seenAtOpen: number;
  /** 서버 목록을 한 번이라도 받았는가 */
  readonly loaded: boolean;
}

const listeners = new Set<() => void>();
let state: State = { local: EMPTY, server: [], open: false, seenAtOpen: 0, loaded: false };
let page = '';

/**
 * 저장된 값(다른 문서가 쓴 것 포함). 저장소를 못 쓰거나 아직 값이 없으면 이 문서가 마지막으로 쓴 값(메모리) —
 * 저장소가 막힌 브라우저에서도 읽음 시각·화면 알림이 매번 빈 값으로 돌아가지 않게.
 */
let mem: NoticeStore = EMPTY;
function readLocal(): NoticeStore {
  const v = readJson(KEYS.notices);
  if (isStore(v)) {
    mem = parseStore(v);
  }
  return mem;
}

function set(next: Partial<State>, persist = false): void {
  state = { ...state, ...next };
  if (persist) {
    mem = state.local;
    writeJson(KEYS.notices, state.local);
  }
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  state = { ...state, local: readLocal() };
  // 다른 문서(다른 브라우저 탭·작업 공간의 별도 창)에서 쌓인 알림
  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.notices) {
      set({ local: readLocal() });
    }
  });
}

export const notices = {
  /** 지금 보이는 화면(토스트를 「○○ 화면」으로 적는다) */
  setPage(id: string): void {
    page = id;
  },
  add(msg: string, kind = ''): void {
    if (msg === '') {
      return;
    }
    set({ local: addTo(readLocal(), msg, kind, page, Date.now(), state.open) }, true);
  },
  setOpen(open: boolean): void {
    if (open === state.open) {
      return;
    }
    if (!open) {
      set({ open });
      return;
    }
    const local = readLocal();
    set({ open, seenAtOpen: local.seen, local: { ...local, seen: Date.now() } }, true);
  },
  clear(): void {
    const now = Date.now();
    set({ local: { seen: now, cleared: now, items: [] } }, true);
  },
  setServer(items: readonly NotificationItem[]): void {
    const local = readLocal();
    // 처음 쓰는 브라우저: 지난 알림을 새 알림으로 세지 않는다. 열려 있으면 읽은 것으로
    const markSeen = (!state.loaded && local.seen === 0) || state.open;
    set({ server: items, loaded: true, local: markSeen ? { ...local, seen: Date.now() } : local }, markSeen);
  },
  snapshot: (): State => state,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/** 시험용: 처음 상태로 */
export function resetNoticesForTest(): void {
  mem = EMPTY;
  state = { local: EMPTY, server: [], open: false, seenAtOpen: 0, loaded: false };
}

export function useNotices(): State {
  return useSyncExternalStore(notices.subscribe, notices.snapshot, notices.snapshot);
}
