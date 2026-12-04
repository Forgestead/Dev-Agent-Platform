import { useEffect, useRef } from 'react';

import { useAsleep } from './awake.tsx';

/**
 * 화면 사이의 변경 신호(옛 `UI.changed`·`UI.onChange`·`UI.onShow` 와 같은 규칙 — 옛 화면과 함께 쓴다).
 * 처음 한 번만 읽는 데이터(대상 프로젝트 목록 등)를 다른 화면에서 바꿨을 때 다시 읽게 한다. 새 주기 조회는 없다.
 *
 * - `changed(kind)`: 같은 출처의 다른 문서(틀 안의 옛 화면·다른 브라우저 탭)에는 localStorage `da-changed` 의 `storage` 이벤트로,
 *   같은 문서의 다른 React 화면에는 직접 알린다.
 * - `useOnChange(kind, fn)`: 받은 화면이 지금 보이면 바로, 가려져 있으면 다음에 보일 때 한 번 부른다.
 * - `useOnShow(fn)`: 가려졌던 화면이 다시 보일 때(탭 전환·브라우저 탭 복귀) 한 번. 처음 그릴 때는 부르지 않는다.
 */
const CHANGE_KEY = 'da-changed';
const SHOW_DEDUPE_MS = 500;

type Listener = (kind: string) => void;
const local = new Set<Listener>();

export function changed(kind: string): void {
  try {
    localStorage.setItem(CHANGE_KEY, `${kind}:${Date.now()}:${Math.random().toString(36).slice(2)}`);
  } catch {
    // 저장소를 못 쓰면 다른 문서에는 알리지 못한다 — 그 문서는 다음 표시 때 다시 읽는다
  }
  local.forEach((fn) => fn(kind));
}

/** `storage` 이벤트의 값에서 종류를 읽는다(`kind:시각:난수`). */
export function kindOf(value: string | null): string | null {
  if (value === null || value === '') {
    return null;
  }
  return value.split(':')[0] ?? null;
}

/** 다시 보일 때 한 번(처음 그릴 때는 부르지 않는다, 두 계기가 겹쳐도 0.5초 안에는 한 번). */
export function useOnShow(fn: () => unknown): void {
  const asleep = useAsleep();
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seenAwake = useRef(false);
  const last = useRef(0);
  useEffect(() => {
    if (asleep) {
      return;
    }
    if (!seenAwake.current) {
      seenAwake.current = true;
      return;
    }
    const now = Date.now();
    if (now - last.current < SHOW_DEDUPE_MS) {
      return;
    }
    last.current = now;
    Promise.resolve()
      .then(() => fnRef.current())
      .catch(() => {});
  }, [asleep]);
}

/**
 * 다시 보일 때 한 번 + 보이는 동안 받은 변경 신호마다 다시 읽는다(옛 `UI.onShow` + `UI.onChange` 를 함께 건 것과 같다).
 * 가려진 동안 받은 신호는 따로 세지 않는다 — 다시 보일 때 어차피 한 번 읽으므로 두 번 읽지 않는다.
 */
export function useRefresh(kinds: readonly string[], fn: () => unknown): void {
  const asleep = useAsleep();
  const asleepRef = useRef(asleep);
  asleepRef.current = asleep;
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const key = kinds.join(',');
  useOnShow(() => fnRef.current());
  useEffect(() => {
    const wanted = new Set(key.split(','));
    const hit = (k: string | null) => {
      if (k !== null && wanted.has(k) && !asleepRef.current) {
        Promise.resolve()
          .then(() => fnRef.current())
          .catch(() => {});
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === CHANGE_KEY) {
        hit(kindOf(e.newValue));
      }
    };
    const onLocal: Listener = (k) => hit(k);
    window.addEventListener('storage', onStorage);
    local.add(onLocal);
    return () => {
      window.removeEventListener('storage', onStorage);
      local.delete(onLocal);
    };
  }, [key]);
}

/** 다른 화면이 `changed(kind)` 를 알리면 부른다(가려져 있으면 다음에 보일 때 한 번). */
export function useOnChange(kind: string, fn: () => unknown): void {
  const asleep = useAsleep();
  const asleepRef = useRef(asleep);
  asleepRef.current = asleep;
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const pending = useRef(false);
  const run = () => {
    Promise.resolve()
      .then(() => fnRef.current())
      .catch(() => {});
  };
  useEffect(() => {
    const hit = (k: string | null) => {
      if (k !== kind) {
        return;
      }
      if (asleepRef.current) {
        pending.current = true;
      } else {
        run();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === CHANGE_KEY) {
        hit(kindOf(e.newValue));
      }
    };
    const onLocal: Listener = (k) => hit(k);
    window.addEventListener('storage', onStorage);
    local.add(onLocal);
    return () => {
      window.removeEventListener('storage', onStorage);
      local.delete(onLocal);
    };
  }, [kind]);
  useEffect(() => {
    if (!asleep && pending.current) {
      pending.current = false;
      run();
    }
  }, [asleep]);
}
