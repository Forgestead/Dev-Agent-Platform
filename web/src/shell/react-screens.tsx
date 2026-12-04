import type { ComponentType } from 'react';

import { Home } from '../screens/home/Home.tsx';
import { Messenger } from '../screens/Messenger.tsx';
import { Platform } from '../screens/platform/Platform.tsx';

/** React 로 옮긴 화면의 내용(화면 id → 컴포넌트). `server/src/api/screens.ts` 에서 `legacy: false` 인 화면이 여기에 있어야 한다. */
export interface ScreenProps {
  /** 주소의 `#…`(없으면 '') */
  readonly hash: string;
}

export const REACT_SCREENS: Readonly<Record<string, ComponentType<ScreenProps>>> = {
  home: Home,
  messenger: Messenger,
  platform: Platform,
};

/** 상단바 브랜드 아래 작은 글(옛 화면의 `UI.topbar(…, 부제)` 와 같은 값) */
export const SUBTITLES: Readonly<Record<string, string>> = {
  home: '홈',
  messenger: '메신저',
  platform: '플랫폼',
};
