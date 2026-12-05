import { HOME_PATH, screenOf } from '@api/screens.ts';
import { useSyncExternalStore } from 'react';

import { notices } from '../lib/notices.ts';
import { screenById, type Target, targetOf, titleOf } from './routes.ts';

/**
 * 탭 전환 셸. 이 앱이 한 창의 문서 하나다: 여섯 화면을 모두 이 문서 안에 그린다(한 번 연 화면은 가려 둘 뿐 지우지 않는다 —
 * 입력·스크롤이 남는다). 주소는 보이는 탭에 맞춘다(`/agent#ref=…`) — 새로고침·주소 복사·뒤로 가기가 그대로 된다.
 */

export interface ShellState {
  /** 보이는 화면 id(처음 그리기 전에는 null) */
  readonly current: string | null;
  /** 한 번이라도 연 화면(연 순서) */
  readonly visited: readonly string[];
  /** 화면의 주소 `#…`(주소로 받은 것 또는 화면이 고른 것 — `shell.setHash`) */
  readonly hashes: Readonly<Record<string, string>>;
}

const listeners = new Set<() => void>();
let state: ShellState = { current: null, visited: [], hashes: {} };
/** `start` 를 이미 불렀는가(두 번 부르면 뒤로 가기 처리가 둘 걸려 한 번 누름에 두 번 옮긴다) */
let started = false;

function set(next: Partial<ShellState>): void {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
}

function open(t: Target, pop: boolean): void {
  const id = t.screen.id;
  if (!state.visited.includes(id)) {
    set({ visited: [...state.visited, id] });
  }
  if (t.hash !== '') {
    // # 없는 주소(탭 링크·단축키)로 오면 그 화면이 고른 # 를 그대로 둔다
    set({ hashes: { ...state.hashes, [id]: t.hash } });
  }
  const url = t.screen.path + (state.hashes[id] ?? '');
  if (id === state.current) {
    history.replaceState(null, '', url);
    return;
  }
  const first = state.current === null;
  set({ current: id });
  document.title = titleOf(t.screen);
  if (pop || first) {
    history.replaceState(null, '', url);
  } else {
    history.pushState(null, '', url);
  }
  notices.setPage(id);
}

export const shell = {
  /**
   * 처음 그리기: 지금 주소의 화면(화면 주소가 아니면 첫 화면 — 주소도 그것으로 바꾼다). 뒤로·앞으로 가기도 듣는다.
   * 두 번째부터는 아무것도 하지 않는다.
   */
  start(): void {
    if (started) {
      return;
    }
    started = true;
    window.addEventListener('popstate', () => shell.go(location.pathname + location.hash, { pop: true }));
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
   * 화면이 자기 주소의 # 를 바꿨다(리서치의 스레드 선택 `#r=12`). 기억해 두었다가 그 탭으로 돌아올 때 쓰고,
   * 보이는 탭이면 주소에도 바로(기록을 남기지 않는다). 화면은 바뀐 값을 `hash` 로 다시 받는다.
   */
  setHash(id: string, hash: string): void {
    if (state.hashes[id] !== hash) {
      set({ hashes: { ...state.hashes, [id]: hash } });
    }
    const s = screenById(id);
    if (s !== null && state.current === id) {
      history.replaceState(null, '', s.path + hash);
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
