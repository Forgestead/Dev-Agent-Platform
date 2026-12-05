import '../../server/static/ui.css';
import './styles/screens.css';

import { screenOf } from '@api/screens.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { WorkspacePop } from './screens/workspace/Pop.tsx';
import { isPopHash } from './screens/workspace/view.ts';
import { Shell } from './shell/Shell.tsx';
import { type HostApi, installHost, shell } from './shell/shell.ts';
import { Guard } from './ui/Guard.tsx';
import { installSelectPopup } from './ui/select-popup.ts';
import { Toasts } from './ui/toast.tsx';

/**
 * 화면 앱 진입점. 공통 디자인 시스템 `ui.css` 는 옛 화면과 같은 파일을 그대로 묶는다(옛 화면을 다 옮기면 이쪽으로 옮긴다).
 * 화면 공통 스타일은 `styles/screens.css`.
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

/**
 * 작업 공간의 별도 파일 창(`/workspace#w=<id>&pop=1` — 「별도 창으로 떼기」)인가. 이 창은 셸 없이 파일 패널만 그린다:
 * 상단바·탭·알림함·다른 화면의 주기 조회가 없다(`screens/workspace/Pop.tsx`).
 */
function workspacePop(): boolean {
  return screenOf(location.pathname)?.id === 'workspace' && isPopHash(location.hash);
}

const outer = outerShell();
if (outer === null && workspacePop()) {
  installSelectPopup();
  const root = document.getElementById('root');
  if (root !== null) {
    createRoot(root).render(
      <StrictMode>
        <Guard name="파일 창">
          <WorkspacePop hash={location.hash} />
        </Guard>
        <Toasts />
      </StrictMode>,
    );
  }
} else if (outer !== null) {
  outer.go(location.pathname + location.hash);
  // 이 틀은 원래 띄우던 옛 문서로 되돌린다(틀의 title 이 그 주소다) — 그대로 두면 그 탭이 빈 채로 남는다
  try {
    const own = window.frameElement?.getAttribute('title');
    if (own) {
      const t = screenOf(location.pathname);
      location.replace(own + (t !== null && t.page === own ? location.hash : ''));
    }
  } catch {
    // 바깥 문서에 닿지 못한다 — 그대로 둔다
  }
} else {
  installHost();
  installSelectPopup();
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
