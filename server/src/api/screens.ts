/**
 * 화면(탭) 목록 — 서버와 화면(`web/`)이 함께 쓴다. 이 폴더(`src/api`)의 파일은 아무것도 가져오지 않는다(화면 빌드가 그대로 묶는다).
 *
 * 화면 주소는 `/home`·`/agent` 처럼 확장자가 없다. 서버는 이 주소에 화면 앱(`static/app/index.html`)을 내주고, 화면 앱이 탭을 고른다.
 * React 로 옮기지 않은 화면은 옛 문서(`legacy`)를 화면 앱 안의 틀(iframe)로 띄운다 — 지금은 모든 화면을 옮겨 남은 것이 없다
 * (틀 장치는 아직 셸에 남아 있다).
 * 옮기면 `legacy` 를 지우고 옛 문서도 지운다 — 옛 주소(`/agent.html#…` — 알림 링크·즐겨찾기)는 서버가 새 주소로 넘긴다.
 */
export interface Screen {
  /** 탭 이름(영문 — 알림함의 「○○ 화면」 표기와 저장 키에 쓴다) */
  readonly id: string;
  /** 화면 주소 */
  readonly path: string;
  /** 옛 문서 주소 */
  readonly page: string;
  /** 아직 옛 문서를 띄우는가 */
  readonly legacy: boolean;
  /** 탭에 보이는 이름 */
  readonly label: string;
  /** 단축키 Alt+숫자 */
  readonly key: string;
}

export const SCREENS: readonly Screen[] = [
  { id: 'home', path: '/home', page: '/home.html', legacy: false, label: '홈', key: '1' },
  { id: 'agent', path: '/agent', page: '/agent.html', legacy: false, label: '에이전트', key: '2' },
  { id: 'research', path: '/research', page: '/research.html', legacy: false, label: '리서치', key: '3' },
  { id: 'workspace', path: '/workspace', page: '/workspace.html', legacy: false, label: '작업 공간', key: '4' },
  { id: 'messenger', path: '/messenger', page: '/messenger.html', legacy: false, label: '메신저', key: '5' },
  { id: 'platform', path: '/platform', page: '/platform.html', legacy: false, label: '플랫폼', key: '6' },
];

/** 첫 화면 */
export const HOME_PATH = '/home';

/** 화면 앱의 빌드 결과가 놓이는 곳(정적 파일 폴더 기준)과 그 주소 앞부분 */
export const APP_DIR = 'app';
export const APP_BASE = `/${APP_DIR}/`;

/**
 * 주소의 경로를 화면으로. 화면 주소(`/agent`)와 옛 문서 주소(`/agent.html`) 둘 다 받는다. 화면이 아니면 null.
 * `/` 는 첫 화면이다.
 */
export function screenOf(pathname: string): Screen | null {
  if (pathname === '/' || pathname === '') {
    return SCREENS.find((s) => s.path === HOME_PATH) ?? null;
  }
  return SCREENS.find((s) => s.path === pathname || s.page === pathname) ?? null;
}
