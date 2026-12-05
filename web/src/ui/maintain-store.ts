import type { MaintainOverview } from '@api/maintain.ts';
import { useSyncExternalStore } from 'react';

import { api } from '../lib/api.ts';
import { KEYS, readText, writeText } from '../lib/storage.ts';
import { toast } from './toast.tsx';

/**
 * 플랫폼 관리(상단 렌치 버튼 → 채팅 창)의 열림 상태와 기본 정보. 쓸 수 없는 설치(소스 저장소 없음)면 버튼을 숨긴다.
 * 버튼 표시는 직전 값(sessionStorage `da-maint`)으로 먼저 그린다(화면을 옮길 때 깜빡이지 않게).
 */
interface State {
  readonly info: MaintainOverview | null;
  readonly open: boolean;
  /** 직전에 본 활성 여부(정보를 받기 전) */
  readonly lastEnabled: boolean;
}

const listeners = new Set<() => void>();
let state: State = { info: null, open: false, lastEnabled: false };

function set(next: Partial<State>): void {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  state = { ...state, lastEnabled: readText(KEYS.maintEnabled, 'session') === '1' };
}

export const maintainDialog = {
  /** 버튼·대화 목록(가벼운 조회). 실패하면 앞 값 그대로. */
  async refresh(): Promise<MaintainOverview | null> {
    try {
      const info = await api.maintain.info(30);
      writeText(KEYS.maintEnabled, info.enabled ? '1' : '0', 'session');
      set({ info, lastEnabled: info.enabled });
      return info;
    } catch {
      return state.info;
    }
  },
  async open(): Promise<void> {
    const info = state.info?.enabled === true ? state.info : await maintainDialog.refresh();
    if (info === null || !info.enabled) {
      toast(info !== null && !info.enabled && info.reason ? `플랫폼 관리: ${info.reason}` : '플랫폼 관리를 쓸 수 없습니다.', 'warn');
      return;
    }
    set({ open: true });
  },
  close(): void {
    if (state.open) {
      set({ open: false });
      void maintainDialog.refresh();
    }
  },
  snapshot: (): State => state,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export function useMaintain(): State {
  return useSyncExternalStore(maintainDialog.subscribe, maintainDialog.snapshot, maintainDialog.snapshot);
}
