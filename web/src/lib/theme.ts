import { useSyncExternalStore } from 'react';

import { KEYS, writeText } from './storage.ts';

/**
 * 테마(어두움·밝음). `<html data-theme>` 와 localStorage `mb-theme` 하나로 정한다 — 첫 그리기 전 값은 `index.html` 의 짧은 스크립트가 넣는다.
 * 한 창 안의 옛 문서(틀)가 바꿔도 `storage` 이벤트로 따라간다(옛 화면도 이 앱의 변경을 같은 방법으로 따라간다).
 */
export type Theme = 'dark' | 'light';

const listeners = new Set<() => void>();
const current = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

function apply(t: Theme): void {
  document.documentElement.dataset.theme = t;
  listeners.forEach((fn) => fn());
}

export function setTheme(t: Theme): void {
  apply(t);
  writeText(KEYS.theme, t);
}

export function toggleTheme(): void {
  setTheme(current() === 'dark' ? 'light' : 'dark');
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.theme && (e.newValue === 'dark' || e.newValue === 'light')) {
      apply(e.newValue);
    }
  });
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    current,
    () => 'dark',
  );
}
