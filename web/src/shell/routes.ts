import { SCREENS, type Screen, screenOf } from '@api/screens.ts';

/** 탭 이동의 목적지: 화면 + 주소의 `#…`. */
export interface Target {
  readonly screen: Screen;
  /** `#` 를 포함한다(없으면 ''). */
  readonly hash: string;
}

/**
 * 주소(`/agent#ref=…`, 옛 문서 `/agent.html#…`, 상대 주소, 같은 출처의 절대 주소)를 목적지로. 화면이 아니면 null —
 * 부르는 쪽이 평소처럼 이동한다(다른 출처, API 파일 받기 등).
 */
export function targetOf(url: string, origin: string): Target | null {
  let u: URL;
  try {
    u = new URL(url, origin);
  } catch {
    return null;
  }
  if (u.origin !== origin) {
    return null;
  }
  const screen = screenOf(u.pathname);
  return screen === null ? null : { screen, hash: u.hash === '#' ? '' : u.hash };
}

/** Alt+숫자 → 화면 */
export function screenByKey(key: string): Screen | null {
  return SCREENS.find((s) => s.key === key) ?? null;
}

export function screenById(id: string): Screen | null {
  return SCREENS.find((s) => s.id === id) ?? null;
}

/** React 로 옮긴 화면의 문서 제목 */
export function titleOf(screen: Screen): string {
  return `${screen.label} · Dev Agent`;
}
