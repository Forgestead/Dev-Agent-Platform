import { useEffect } from 'react';

import { Shown } from '../lib/awake.tsx';
import { notices } from '../lib/notices.ts';
import { toggleTheme } from '../lib/theme.ts';
import { maintainDialog } from '../ui/maintain-store.ts';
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

export function Shell() {
  const st = useShell();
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
          <TopBar active={current?.legacy === false ? current.id : ''} />
          {st.visited.map((id) => {
            const Screen = REACT_SCREENS[id];
            return Screen === undefined ? null : (
              <Shown key={id} when={st.current === id}>
                <div className="screen" hidden={st.current !== id}>
                  <Screen hash={st.hashes[id] ?? ''} />
                </div>
              </Shown>
            );
          })}
        </div>
        <Toasts />
      </Shown>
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
