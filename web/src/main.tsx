import '../../server/static/ui.css';
import '../../server/static/admin.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { Shell } from './shell/Shell.tsx';
import { type HostApi, installHost, shell } from './shell/shell.ts';

/**
 * 화면 앱 진입점. 공통 디자인 시스템(`ui.css`·`admin.css`)은 옛 화면과 같은 파일을 그대로 묶는다 — 옛 화면을 다 옮기면 이쪽으로 옮긴다.
 *
 * 다른 Dev Agent 창의 틀 안에 이 앱이 열렸으면(옛 화면 안에서 새 주소로 이동한 경우) 바깥 셸에 그 탭을 열게 하고 그리지 않는다 —
 * 셸 안에 셸이 겹치지 않게.
 */
function outerShell(): HostApi | null {
  try {
    if (window.top === null || window.top === window) {
      return null;
    }
    const ui = (window.top as Window & { UI?: Partial<HostApi> }).UI;
    return ui?.spa === true ? (ui as HostApi) : null;
  } catch {
    return null;
  }
}

const outer = outerShell();
if (outer !== null) {
  outer.go(location.pathname + location.hash);
} else {
  installHost();
  const root = document.getElementById('root');
  if (root !== null) {
    createRoot(root).render(
      <StrictMode>
        <Shell />
      </StrictMode>,
    );
  }
  shell.start();
}
