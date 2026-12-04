import { type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';

import { KEYS, readText, writeText } from '../lib/storage.ts';

/**
 * 왼쪽 목록 + 본문 두 칸(옛 `UI.splitter`): 사이 틈을 끌어 목록 폭(`--side-w`)을 바꾼다. 더블클릭하면 기본 폭.
 * 폭은 화면마다 localStorage(`da-side-<key>`, 옛 화면과 같은 키)에 기억한다. 좁은 화면(1단 배치)에서는 손잡이를 숨긴다(`ui.css`).
 * 끄는 동안은 React 를 다시 그리지 않고 CSS 변수만 바꾼다(본문 — 긴 로그·문서 — 을 매번 다시 그리지 않게).
 * 손잡이 위치(`ui.css .splitter`)는 `.body` 의 padding(18/22/48)·gap(18)을 전제로 한다.
 */
const MIN = 260;
const MAX = 760;

export function SplitBody({
  storageKey,
  def,
  className,
  children,
}: {
  readonly storageKey: string;
  readonly def: number;
  readonly className: string;
  readonly children: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const key = KEYS.sidePrefix + storageKey;
  const cur = useRef(Number(readText(key)) || def);

  const max = () => {
    // 가려진 화면(display:none)은 폭이 0 이다 — 그때 줄이면 다시 보일 때 가장 좁은 폭에 머문다
    const width = body.current?.clientWidth ?? 0;
    return width > 0 ? Math.max(MIN, Math.min(MAX, width - 520)) : MAX;
  };
  const apply = (w: number) => {
    cur.current = Math.round(Math.min(max(), Math.max(MIN, w)));
    body.current?.style.setProperty('--side-w', `${cur.current}px`);
  };
  const save = () => writeText(key, String(cur.current));

  useLayoutEffect(() => {
    apply(cur.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번
  }, []);
  useEffect(() => {
    // 창이 줄면 본문이 눌리지 않게 상한을 다시 적용
    const onResize = () => apply(cur.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번
  }, []);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const h = handle.current;
    if (e.button !== 0 || h === null) {
      return;
    }
    e.preventDefault();
    h.setPointerCapture(e.pointerId);
    h.classList.add('drag');
    document.body.classList.add('resizing');
    const x0 = e.clientX;
    const w0 = cur.current;
    const move = (ev: PointerEvent) => apply(w0 + ev.clientX - x0);
    const up = () => {
      h.removeEventListener('pointermove', move);
      h.removeEventListener('pointerup', up);
      h.removeEventListener('pointercancel', up);
      h.classList.remove('drag');
      document.body.classList.remove('resizing');
      save();
    };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', up);
  };

  return (
    <div className={`body split ${className}`} ref={body} style={{ '--side-w': `${cur.current}px` } as CSSProperties}>
      {children}
      <div
        className="splitter"
        ref={handle}
        title="끌어서 폭 조절 · 더블클릭하면 기본 폭"
        onPointerDown={onPointerDown}
        onDoubleClick={() => {
          apply(def);
          save();
        }}
      />
    </div>
  );
}
