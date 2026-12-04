import { createContext, type ReactNode, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * 주기 갱신이 쉬어야 하는가. 브라우저 탭이 가려졌거나(document.hidden) 이 영역이 보이지 않을 때(다른 탭 화면이 덮었다) 쉰다 —
 * 화면을 띄워 둔 채 다른 일을 할 때 서버를 쓸데없이 부르지 않게(옛 `UI.every`·`UI.asleep` 과 같은 규칙).
 */
const ShownContext = createContext(true);

/** 이 아래의 화면이 보이는지(셸이 정한다). 중첩되면 바깥이 가려져 있어도 가려진 것으로 본다. */
export function Shown({ when, children }: { readonly when: boolean; readonly children: ReactNode }) {
  const outer = useContext(ShownContext);
  return <ShownContext.Provider value={outer && when}>{children}</ShownContext.Provider>;
}

const subscribeVisibility = (fn: () => void) => {
  document.addEventListener('visibilitychange', fn);
  return () => document.removeEventListener('visibilitychange', fn);
};

/** 브라우저 탭이 보이는가 */
export function useDocumentVisible(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => !document.hidden,
    () => true,
  );
}

/** 쉬어야 하는가(가려진 브라우저 탭 또는 가려진 화면) */
export function useAsleep(): boolean {
  const shown = useContext(ShownContext);
  return !useDocumentVisible() || !shown;
}

/**
 * 주기 실행: 처음 깨어 있을 때 한 번, 그 뒤 `ms` 마다. 쉬는 동안은 건너뛰고, 다시 깨어났을 때 밀렸으면 바로 한 번.
 * `enabled` 가 false 면 멈춘다. `fn` 은 바뀌어도 타이머를 다시 걸지 않는다(마지막 것을 부른다).
 */
export function useEvery(fn: () => unknown, ms: number, enabled = true): void {
  const asleep = useAsleep();
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const asleepRef = useRef(asleep);
  asleepRef.current = asleep;
  const last = useRef(0);

  const run = () => {
    last.current = Date.now();
    // 비동기 함수의 거부는 삼킨다(처리되지 않은 거부가 콘솔을 어지럽히지 않게 — 실패 표시는 각 함수가 한다)
    Promise.resolve()
      .then(() => fnRef.current())
      .catch(() => {});
  };

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const id = setInterval(() => {
      if (!asleepRef.current) {
        run();
      }
    }, ms);
    return () => clearInterval(id);
  }, [ms, enabled]);

  // 깨어났을 때(처음 포함): 밀렸으면 바로
  useEffect(() => {
    if (enabled && !asleep && Date.now() - last.current >= ms) {
      run();
    }
  }, [asleep, enabled, ms]);
}

/** 1초마다 바뀌는 지금 시각(걸린 시간 표시용). 쉬는 동안은 멈춘다. */
export function useNow(ms = 1000, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEvery(() => setNow(Date.now()), ms, enabled);
  return now;
}
