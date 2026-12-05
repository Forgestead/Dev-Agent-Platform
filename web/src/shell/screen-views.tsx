import type { ComponentType } from 'react';

import { Agent } from '../screens/agent/Agent.tsx';
import { Home } from '../screens/home/Home.tsx';
import { Messenger } from '../screens/Messenger.tsx';
import { Platform } from '../screens/platform/Platform.tsx';
import { Research } from '../screens/research/Research.tsx';
import { Workspace } from '../screens/workspace/Workspace.tsx';

/**
 * 화면의 내용(화면 id → 컴포넌트). `server/src/api/screens.ts` 의 `SCREENS` 에 있는 화면이 모두 여기와 `SUBTITLES`,
 * 탭 아이콘(`ui/icons.tsx` 의 `TAB_ICONS`)에 있어야 한다(`test/screens.test.ts` 가 확인한다).
 */
export interface ScreenProps {
  /** 주소의 `#…`(없으면 '') */
  readonly hash: string;
}

export const SCREEN_VIEWS: Readonly<Record<string, ComponentType<ScreenProps>>> = {
  home: Home,
  agent: Agent,
  research: Research,
  workspace: Workspace,
  messenger: Messenger,
  platform: Platform,
};

/** 상단바 브랜드 아래 작은 글 */
export const SUBTITLES: Readonly<Record<string, string>> = {
  home: '홈',
  agent: '에이전트 대시보드',
  research: '리서치 · 소스 조사 문서',
  workspace: '작업 공간',
  messenger: '메신저',
  platform: '플랫폼',
};
