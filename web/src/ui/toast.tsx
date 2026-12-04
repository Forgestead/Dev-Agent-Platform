import { useSyncExternalStore } from 'react';

import { notices } from '../lib/notices.ts';

/**
 * 토스트: 화면 오른쪽 아래에 잠깐 떴다 사라지는 한 줄. 알림함에도 남는다(옛 `UI.toast` 와 같다).
 * 종류: '' · ok · err · warn · info(테두리 색).
 */
interface Item {
  readonly id: number;
  readonly msg: string;
  readonly kind: string;
  readonly fading: boolean;
}

const SHOW_MS = 4200;
const FADE_MS = 320;
const listeners = new Set<() => void>();
let items: readonly Item[] = [];
let seq = 0;

function set(next: readonly Item[]): void {
  items = next;
  listeners.forEach((fn) => fn());
}

export function toast(msg: string, kind = ''): void {
  if (msg === '') {
    return;
  }
  const id = ++seq;
  set([...items, { id, msg, kind, fading: false }]);
  setTimeout(() => {
    set(items.map((t) => (t.id === id ? { ...t, fading: true } : t)));
    setTimeout(() => set(items.filter((t) => t.id !== id)), FADE_MS);
  }, SHOW_MS);
  notices.add(msg, kind);
}

export function Toasts() {
  const list = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => items,
    () => items,
  );
  return (
    <div className="toasts" id="toasts">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} style={t.fading ? { transition: 'opacity .3s', opacity: 0 } : undefined}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}
