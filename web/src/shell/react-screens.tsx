import type { ComponentType } from 'react';

import { Agent } from '../screens/agent/Agent.tsx';
import { Home } from '../screens/home/Home.tsx';
import { Messenger } from '../screens/Messenger.tsx';
import { Platform } from '../screens/platform/Platform.tsx';
import { Research } from '../screens/research/Research.tsx';
import { Workspace } from '../screens/workspace/Workspace.tsx';

/** React 로 옮긴 화면의 내용(화면 id → 컴포넌트). `server/src/api/screens.ts` 에서 `legacy: false` 인 화면이 여기에 있어야 한다. */
export interface ScreenProps {
  /** 주소의 `#…`(없으면 '') */
  readonly hash: string;
}

export const REACT_SCREENS: Readonly<Record<string, ComponentType<ScreenProps>>> = {
  home: Home,
  agent: Agent,
  research: Research,
  workspace: Workspace,
  messenger: Messenger,
  platform: Platform,
};

/** 상단바 브랜드 아래 작은 글(옛 화면의 `UI.topbar(…, 부제)` 와 같은 값) */
export const SUBTITLES: Readonly<Record<string, string>> = {
  home: '홈',
  agent: '에이전트 대시보드',
  research: '리서치 · 소스 조사 문서',
  workspace: '작업 공간',
  messenger: '메신저',
  platform: '플랫폼',
};
