import { HOME_PATH, screenOf } from '@api/screens.ts';
import { useSyncExternalStore } from 'react';

import { notices } from '../lib/notices.ts';
import { screenById, type Target, targetOf, titleOf } from './routes.ts';

/**
 * 탭 전환 셸. 이 앱이 한 창의 바탕 문서다:
 * - React 로 옮긴 화면은 이 문서 안에 그린다(한 번 연 화면은 가려 둘 뿐 지우지 않는다 — 입력·스크롤이 남는다).
 * - 아직 옮기지 않은 화면(`legacy`)은 옛 문서를 화면 전체를 덮는 틀(`iframe.tabframe`)로 한 번 띄운 뒤 보이기/숨기기만 한다
 *   (지금은 모든 화면을 옮겨 남은 것이 없다 — 틀 장치는 따로 지운다).
 *   옛 문서는 자기 상단바를 그대로 그리고, 탭 이동·주소 `#` 변경을 `window.top.UI`(아래 `HostApi`)로 알린다(옛 `ui.js` 의 끼워진 모드).
 * 주소는 보이는 탭에 맞춘다(`/agent#ref=…`) — 새로고침·주소 복사·뒤로 가기가 그대로 된다. 가려진 틀은 `UI._active(false)` 로 주기 갱신을 쉰다.
 */

export interface ShellState {
  /** 보이는 화면 id(처음 그리기 전에는 null) */
  readonly current: string | null;
  /** 한 번이라도 연 화면(연 순서) */
  readonly visited: readonly string[];
  /** 옛 문서 틀의 처음 주소(틀을 만들 때 한 번 — 바꾸면 틀이 다시 읽힌다) */
  readonly srcs: Readonly<Record<string, string>>;
  /** 다 읽은 틀 */
  readonly ready: Readonly<Record<string, boolean>>;
  /** React 화면의 주소 `#…`(화면이 고른 것 — `shell.setHash`) */
  readonly hashes: Readonly<Record<string, string>>;
}

/** 틀 안의 옛 문서가 부르는 바탕 문서 쪽 함수(옛 `ui.js` 의 `window.top.UI.go/_sync/_warm`). */
export interface HostApi {
  readonly spa: true;
  go(url: string): void;
  _sync(path: string, hash: string): void;
  _warm(path: string): void;
}

/** 틀 안 옛 문서의 `UI`(가려졌는지 알린다) */
interface LegacyUi {
  _active?(on: boolean): void;
}

declare global {
  interface Window {
    UI?: HostApi | LegacyUi;
  }
}

/** 읽는 중인 틀을 기다리는 최대 시간 — 넘으면 다 읽지 않았어도 보인다 */
const READY_WAIT_MS = 1500;

const listeners = new Set<() => void>();
let state: ShellState = { current: null, visited: [], srcs: {}, ready: {}, hashes: {} };
const frames = new Map<string, HTMLIFrameElement>();
const refs = new Map<string, (el: HTMLIFrameElement | null) => void>();
/** 틀마다 마지막으로 알린 보임 상태 */
const told = new Map<string, boolean>();
let pending: { readonly target: Target; readonly pop: boolean; readonly timer: ReturnType<typeof setTimeout> } | null = null;

function set(next: Partial<ShellState>): void {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
}

function frameWindow(id: string): (Window & { UI?: LegacyUi }) | null {
  return (frames.get(id)?.contentWindow as (Window & { UI?: LegacyUi }) | null | undefined) ?? null;
}

/** 처음 여는 화면이면 목록에 넣는다(옛 화면은 틀을 만든다). 넣었으면 true. */
function ensure(t: Target): boolean {
  const id = t.screen.id;
  if (state.visited.includes(id)) {
    return false;
  }
  set({
    visited: [...state.visited, id],
    srcs: t.screen.legacy ? { ...state.srcs, [id]: t.screen.page + t.hash } : state.srcs,
  });
  return true;
}

function cancelPending(): void {
  if (pending !== null) {
    clearTimeout(pending.timer);
    pending = null;
  }
}

function open(t: Target, pop: boolean): void {
  const id = t.screen.id;
  const created = ensure(t);
  if (t.screen.legacy && !created && t.hash !== '') {
    // 이미 띄운 틀: # 만 바꾼다(문서를 다시 읽지 않는다 — 틀 안에서 hashchange)
    try {
      const w = frameWindow(id);
      if (w !== null && w.location.hash !== t.hash) {
        w.location.replace(t.screen.page + t.hash);
      }
    } catch {
      // 다른 출처로 넘어간 틀 — 손대지 않는다
    }
  }
  if (!t.screen.legacy && t.hash !== '') {
    // # 없는 주소(탭 링크·단축키)로 오면 그 화면이 고른 # 를 그대로 둔다(옛 화면의 틀이 자기 # 를 지키는 것과 같다)
    set({ hashes: { ...state.hashes, [id]: t.hash } });
  }
  if (id === state.current) {
    cancelPending();
    if (!t.screen.legacy) {
      history.replaceState(null, '', t.screen.path + (state.hashes[id] ?? ''));
    }
    return;
  }
  if (t.screen.legacy && state.ready[id] !== true) {
    // 아직 읽는 중이면 지금 화면을 그대로 두었다가 준비되면 바꾼다(빈 화면이 끼지 않게). 너무 늦으면 그냥 보인다
    cancelPending();
    const timer = setTimeout(() => {
      if (pending?.target.screen.id === id) {
        show(pending.target, pending.pop);
      }
    }, READY_WAIT_MS);
    pending = { target: t, pop, timer };
    return;
  }
  show(t, pop);
}

function show(t: Target, pop: boolean): void {
  cancelPending();
  const id = t.screen.id;
  const prev = state.current;
  set({ current: id });
  // 옛 문서에 보임 상태를 알린다(가려진 문서는 주기 갱신을 쉬고, 다시 보이면 밀린 것을 한 번 읽는다)
  for (const fid of frames.keys()) {
    const on = fid === id;
    if (told.get(fid) !== on) {
      told.set(fid, on);
      try {
        frameWindow(fid)?.UI?._active?.(on);
      } catch {
        // 아직 읽는 중 — 틀이 다 읽힐 때 data-on 을 보고 스스로 정한다
      }
    }
  }
  document.documentElement.classList.toggle('covered', t.screen.legacy);
  let url = t.screen.path + (t.screen.legacy ? t.hash : (state.hashes[id] ?? ''));
  let title = titleOf(t.screen);
  if (t.screen.legacy) {
    try {
      const w = frameWindow(id);
      if (w !== null) {
        url = t.screen.path + w.location.hash;
        title = w.document.title || title;
      }
    } catch {
      // 다른 출처 — 목적지 주소 그대로
    }
  }
  document.title = title;
  if (pop || prev === null) {
    history.replaceState(null, '', url);
  } else {
    history.pushState(null, '', url);
  }
  notices.setPage(id);
  try {
    if (t.screen.legacy) {
      frameWindow(id)?.focus();
    } else {
      // React 화면: 초점을 바탕 문서로 되돌린다 — 가려진 틀에 남아 있으면 단축키(Alt+N·Alt+M)가 보이지 않는 옛 문서로 간다
      const active = document.activeElement;
      if (active instanceof HTMLIFrameElement) {
        active.blur();
      }
      window.focus();
    }
  } catch {
    // 무시
  }
}

export const shell = {
  /** 처음 그리기: 지금 주소의 화면(화면 주소가 아니면 첫 화면 — 주소도 그것으로 바꾼다). */
  start(): void {
    const home = screenOf(HOME_PATH);
    const t = targetOf(location.pathname + location.hash, location.origin) ?? (home === null ? null : { screen: home, hash: '' });
    if (t !== null) {
      open(t, true);
    }
  },
  /** 탭 이동. 화면이 아닌 주소면 평소처럼 이동한다. */
  go(url: string, opts: { readonly pop?: boolean } = {}): void {
    const t = targetOf(url, location.origin);
    if (t === null) {
      location.href = url;
      return;
    }
    open(t, opts.pop === true);
  },
  /** 화면 주소로 바로(목적지를 이미 안다). */
  open(t: Target): void {
    open(t, false);
  },
  /**
   * React 화면이 자기 주소의 # 를 바꿨다(리서치의 스레드 선택 `#r=12`). 기억해 두었다가 그 탭으로 돌아올 때 쓰고,
   * 보이는 탭이면 주소에도 바로(기록을 남기지 않는다). 화면은 바뀐 값을 `hash` 로 다시 받는다.
   */
  setHash(id: string, hash: string): void {
    if (state.hashes[id] !== hash) {
      set({ hashes: { ...state.hashes, [id]: hash } });
    }
    const s = screenById(id);
    if (s !== null && !s.legacy && state.current === id) {
      history.replaceState(null, '', s.path + hash);
    }
  },
  /** 틀 안의 옛 문서가 주소의 # 를 바꿨다 — 보이는 탭이면 바깥 주소에도. */
  sync(page: string, hash: string): void {
    const cur = state.current;
    const t = targetOf(page, location.origin);
    if (t !== null && t.screen.id === cur && t.screen.legacy) {
      history.replaceState(null, '', t.screen.path + hash);
    }
  },
  /** 탭 링크에 마우스를 올리면 그 틀을 미리 띄워 둔다(첫 이동도 바로 되게). */
  warm(url: string): void {
    const t = targetOf(url, location.origin);
    if (t !== null && t.screen.legacy) {
      ensure({ screen: t.screen, hash: '' });
    }
  },
  /** 틀 요소를 등록하는 ref 콜백(화면마다 같은 함수 — 다시 그릴 때마다 풀었다 묶지 않게). */
  refFor(id: string): (el: HTMLIFrameElement | null) => void {
    let fn = refs.get(id);
    if (fn === undefined) {
      fn = (el) => {
        if (el === null) {
          frames.delete(id);
          told.delete(id);
        } else {
          frames.set(id, el);
        }
      };
      refs.set(id, fn);
    }
    return fn;
  },
  /** 틀이 다 읽혔다. 기다리던 이동이면 이제 보인다. */
  loaded(id: string): void {
    if (state.ready[id] !== true) {
      set({ ready: { ...state.ready, [id]: true } });
    }
    // 다 읽힌 문서는 data-on 으로 처음 상태를 정했다 — 그 값을 기억한다
    told.set(id, state.current === id);
    if (pending?.target.screen.id === id) {
      show(pending.target, pending.pop);
    } else if (state.current === id) {
      // 기다리다 먼저 보인 틀: 제목·주소를 문서 것으로
      try {
        const w = frameWindow(id);
        if (w !== null) {
          document.title = w.document.title || document.title;
        }
      } catch {
        // 무시
      }
    }
  },
  snapshot: (): ShellState => state,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export function useShell(): ShellState {
  return useSyncExternalStore(shell.subscribe, shell.snapshot, shell.snapshot);
}

/** 틀 안 옛 문서가 부를 수 있게 바탕 문서에 `UI` 를 둔다. */
export function installHost(): void {
  const host: HostApi = {
    spa: true,
    go: (url) => shell.go(url),
    _sync: (path, hash) => shell.sync(path, hash),
    _warm: (path) => shell.warm(path),
  };
  window.UI = host;
  window.addEventListener('popstate', () => shell.go(location.pathname + location.hash, { pop: true }));
}

/** 시험용: 처음 상태로 */
export function resetShellForTest(): void {
  cancelPending();
  frames.clear();
  told.clear();
  state = { current: null, visited: [], srcs: {}, ready: {}, hashes: {} };
}
