import { type ReactNode, useEffect, useRef } from 'react';

import { Shown } from '../lib/awake.tsx';
import { notices } from '../lib/notices.ts';
import { toggleTheme } from '../lib/theme.ts';
import { Guard } from '../ui/Guard.tsx';
import { Maintain } from '../ui/Maintain.tsx';
import { maintainDialog } from '../ui/maintain-store.ts';
import { closeSelectPopup } from '../ui/select-popup.ts';
import { Toasts } from '../ui/toast.tsx';
import { TopBar } from '../ui/TopBar.tsx';
import { REACT_SCREENS } from './react-screens.tsx';
import { linkTarget, screenById, screenByKey } from './routes.ts';
import { shell, useShell } from './shell.ts';

/** 같은 출처의 화면 링크를 누르면 탭 이동으로 바꾼다(문서를 새로 읽지 않게). */
function onDocumentClick(e: MouseEvent): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (a === null || a.getAttribute('target') === '_blank' || a.hasAttribute('download')) {
    return;
  }
  const t = linkTarget(a.getAttribute('href') ?? '', location.href, location.origin);
  if (t !== null) {
    e.preventDefault();
    shell.open(t);
  }
}

function onDocumentOver(e: MouseEvent): void {
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  const t = a === null ? null : linkTarget(a.getAttribute('href') ?? '', location.href, location.origin);
  if (t !== null) {
    shell.warm(t.screen.path);
  }
}

/** 단축키: Alt+1~6 탭, Alt+T 테마, Alt+N 알림함, Alt+M 플랫폼 관리. 틀 안의 옛 문서는 자기 단축키를 따로 처리한다. */
function onKeyDown(e: KeyboardEvent): void {
  if (!e.altKey || e.ctrlKey || e.metaKey) {
    return;
  }
  const s = screenByKey(e.key);
  const k = e.key.toLowerCase();
  if (s !== null) {
    e.preventDefault();
    shell.open({ screen: s, hash: '' });
  } else if (k === 't') {
    toggleTheme();
  } else if (k === 'n') {
    e.preventDefault();
    notices.setOpen(!notices.snapshot().open);
  } else if (k === 'm') {
    e.preventDefault();
    void maintainDialog.open();
  }
}

/**
 * React 화면 하나를 담는 칸. 가려질 때 그 안에 열린 창(모달 dialog)을 닫는다 — 모달은 문서 전체를 막으므로,
 * 화면만 숨기면 보이지 않는 창이 다른 탭(틀 안의 옛 화면 포함)의 입력까지 막는다(뒤로 가기·Alt+숫자로 옮길 때).
 */
function ScreenBox({ shown, children }: { readonly shown: boolean; readonly children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shown) {
      box.current?.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
    }
  }, [shown]);
  return (
    <div className="screen" hidden={!shown} ref={box}>
      {children}
    </div>
  );
}

export function Shell() {
  const st = useShell();
  // 화면을 옮기면 떠 있는 선택 상자 목록을 닫는다(목록은 문서 끝에 붙어 있어 화면과 함께 숨지 않는다)
  useEffect(() => closeSelectPopup(), [st.current]);
  useEffect(() => {
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('mouseover', onDocumentOver);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('mouseover', onDocumentOver);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const current = st.current === null ? null : screenById(st.current);
  // 옛 화면의 틀이 덮고 있으면 이 문서(상단바·React 화면)는 쉰다
  const covered = current?.legacy ?? false;
  return (
    <>
      <Shown when={!covered}>
        <div className="app">
          <Guard name="상단바">
            <TopBar active={current?.legacy === false ? current.id : ''} />
          </Guard>
          {st.visited.map((id) => {
            const Screen = REACT_SCREENS[id];
            return Screen === undefined ? null : (
              <Shown key={id} when={st.current === id}>
                <ScreenBox shown={st.current === id}>
                  <Guard name={`${screenById(id)?.label ?? id} 화면`}>
                    <Screen hash={st.hashes[id] ?? ''} />
                  </Guard>
                </ScreenBox>
              </Shown>
            );
          })}
        </div>
        <Toasts />
      </Shown>
      {/* 플랫폼 관리 창은 옛 화면 틀이 덮고 있어도 위에 뜬다(모달) — 덮였다고 조회를 쉬면 안 되므로 위 울타리 밖에 둔다
          (「재시작 적용」 뒤 옛 화면 탭에서 다시 열린 창이 갱신을 멈췄다) */}
      <Guard name="플랫폼 관리 창">
        <Maintain />
      </Guard>
      {st.visited.map((id) => {
        const src = st.srcs[id];
        const s = screenById(id);
        return src === undefined || s === null ? null : (
          <iframe
            key={id}
            className="tabframe"
            title={s.page}
            src={src}
            data-on={st.current === id ? '1' : '0'}
            ref={shell.refFor(id)}
            onLoad={() => shell.loaded(id)}
          />
        );
      })}
    </>
  );
}
