/**
 * 화면(탭) 목록 — 서버와 화면(`web/`)이 함께 쓴다. 이 폴더(`src/api`)의 파일은 아무것도 가져오지 않는다(화면 빌드가 그대로 묶는다).
 *
 * 화면 주소는 `/home`·`/agent` 처럼 확장자가 없다. 서버는 이 주소에 화면 앱(`static/app/index.html`)을 내주고, 화면 앱이 탭을 고른다.
 * 옛 주소(`pages` — 옛 화면 문서 `/agent.html#…` 와 이름이 바뀐 화면의 예전 주소 `/platform`, 알림·메신저 글의 링크와 즐겨찾기에 남아 있다)는
 * 서버가 화면 주소로 넘긴다.
 */
export interface Screen {
  /** 화면 id(영문 — 알림함의 「○○ 화면」 표기와 저장 키에 쓴다) */
  readonly id: string;
  /** 화면 주소 */
  readonly path: string;
  /** 옛 주소들(화면 주소로 넘긴다) — 옛 문서 주소(`/agent.html`)와 이름이 바뀐 화면의 예전 주소(`/platform`) */
  readonly pages: readonly string[];
  /** 탭에 보이는 이름 */
  readonly label: string;
  /** 단축키 Alt+숫자 */
  readonly key: string;
}

export const SCREENS: readonly Screen[] = [
  { id: 'home', path: '/home', pages: ['/home.html'], label: '홈', key: '1' },
  { id: 'agent', path: '/agent', pages: ['/agent.html'], label: '에이전트', key: '2' },
  { id: 'research', path: '/research', pages: ['/research.html'], label: '리서치', key: '3' },
  { id: 'workspace', path: '/workspace', pages: ['/workspace.html'], label: '작업 공간', key: '4' },
  { id: 'messenger', path: '/messenger', pages: ['/messenger.html'], label: '메신저', key: '5' },
  // 3.3.0 에 「플랫폼」(/platform)에서 이름을 바꿨다 — 예전 알림 링크·즐겨찾기를 위해 옛 주소 둘을 받는다
  { id: 'settings', path: '/settings', pages: ['/platform', '/platform.html'], label: '설정', key: '6' },
];

/** 첫 화면 */
export const HOME_PATH = '/home';

/** 화면 앱의 빌드 결과가 놓이는 곳(정적 파일 폴더 기준)과 그 주소 앞부분 */
export const APP_DIR = 'app';
export const APP_BASE = `/${APP_DIR}/`;

/**
 * 주소의 경로를 화면으로. 화면 주소(`/agent`)와 옛 주소(`/agent.html`·`/platform`) 둘 다 받는다. 화면이 아니면 null.
 * `/` 는 첫 화면이다.
 */
export function screenOf(pathname: string): Screen | null {
  if (pathname === '/' || pathname === '') {
    return SCREENS.find((s) => s.path === HOME_PATH) ?? null;
  }
  return SCREENS.find((s) => s.path === pathname || s.pages.includes(pathname)) ?? null;
}
