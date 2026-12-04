import type { IssueEventView } from '@api/common.ts';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { useAsleep } from './awake.tsx';

/**
 * 실시간 이벤트(SSE `/api/agent/stream` — 이슈·리서치·작업 공간의 활동 로그가 한 스트림으로 온다. 화면이 `sessionId` 로 거른다).
 * 연결은 그 화면이 보이는 동안만 연다 — 가려진 화면은 쉬고(옛 `UI.every` 와 같은 규칙), 다시 보이면 새로 붙는다.
 * 그동안 놓친 이벤트는 화면이 다시 보일 때 조회로 채운다(`afterId`). 브라우저는 호스트당 연결을 6개까지만 연다.
 *
 * 연결 상태는 상단바의 「실시간」 칩(옛 화면이 상단바에 넣던 `#live`)이 보인다 — 화면 id 마다 하나.
 */
export type LiveState = 'connecting' | 'on' | 'retry';

const listeners = new Set<() => void>();
let live: Readonly<Record<string, LiveState>> = {};

function setLive(screen: string, st: LiveState | null): void {
  if ((live[screen] ?? null) === st) {
    return;
  }
  const next = { ...live };
  if (st === null) {
    delete next[screen];
  } else {
    next[screen] = st;
  }
  live = next;
  listeners.forEach((fn) => fn());
}

/** 화면의 실시간 연결 상태(연결하지 않는 화면·쉬는 동안은 null). */
export function useLive(screen: string): LiveState | null {
  const all = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => live,
    () => live,
  );
  return all[screen] ?? null;
}

/** 칩의 모양(옛 화면과 같은 글) */
export function liveView(st: LiveState): { readonly cls: string; readonly text: string } {
  if (st === 'on') {
    return { cls: 'chip live on', text: '실시간 연결됨' };
  }
  return { cls: 'chip live', text: st === 'retry' ? '재연결 중…' : '연결 중' };
}

/** 받은 글을 이벤트로(모양이 아니면 null) */
export function parseEvent(data: string): IssueEventView | null {
  try {
    const e = JSON.parse(data) as Partial<IssueEventView> | null;
    return e !== null && typeof e === 'object' && typeof e.sessionId === 'number' && typeof e.kind === 'string' ? (e as IssueEventView) : null;
  } catch {
    return null;
  }
}

/**
 * 보이는 동안 실시간 이벤트를 받는다. `onEvent` 는 바뀌어도 다시 붙지 않는다(마지막 것을 부른다).
 * `onOpen` 은 (다시) 연결될 때마다 — 끊긴 동안 놓친 것을 채울 때 쓴다.
 */
export function useAgentStream(screen: string, onEvent: (e: IssueEventView) => void, onOpen?: () => void): void {
  const asleep = useAsleep();
  const fn = useRef(onEvent);
  fn.current = onEvent;
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => {
    if (asleep || typeof EventSource === 'undefined') {
      return;
    }
    const es = new EventSource('/api/agent/stream');
    setLive(screen, 'connecting');
    es.onopen = () => {
      setLive(screen, 'on');
      open.current?.();
    };
    es.onerror = () => setLive(screen, 'retry');
    es.addEventListener('event', (ev) => {
      const e = parseEvent((ev as MessageEvent<string>).data);
      if (e !== null) {
        fn.current(e);
      }
    });
    return () => {
      es.close();
      setLive(screen, null);
    };
  }, [asleep, screen]);
}
