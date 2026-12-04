/**
 * 브라우저 저장소. 쓸 수 없는 환경(사생활 보호 모드·막힌 저장소)에서도 예외 없이 동작한다 — 읽으면 null, 쓰기는 버린다.
 * 키 이름은 옛 화면(`ui.js`)과 같다: 한 창 안의 옛 문서(틀)와 이 앱이 같은 값을 본다.
 */
type Area = 'local' | 'session';

const store = (area: Area): Storage | null => {
  try {
    return area === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
};

export function readText(key: string, area: Area = 'local'): string | null {
  try {
    return store(area)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** null 이면 지운다. */
export function writeText(key: string, value: string | null, area: Area = 'local'): void {
  try {
    const s = store(area);
    if (value === null) {
      s?.removeItem(key);
    } else {
      s?.setItem(key, value);
    }
  } catch {
    // 저장소가 가득 찼거나 막혀 있다 — 이 화면의 메모리 값만 쓴다
  }
}

export function readJson<T>(key: string, area: Area = 'local'): T | null {
  const text = readText(key, area);
  if (text === null) {
    return null;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown, area: Area = 'local'): void {
  writeText(key, JSON.stringify(value), area);
}

/** 키 이름(옛 화면과 같은 값) */
export const KEYS = {
  theme: 'mb-theme',
  notices: 'da-notices',
  chip: 'da-chip',
  version: 'da-version',
  usage: 'da-usage',
  maintEnabled: 'da-maint',
  maintReopen: 'da-maint-reopen',
  maintThread: 'da-maint-thread',
  maintModel: 'da-maint-model',
  /** 왼쪽 목록 폭(뒤에 화면 이름 — `da-side-research`) */
  sidePrefix: 'da-side-',
  /** 리서치: 고른 프로젝트·브랜치(`[{p, b}]`) · 이슈로 등록한 초안(질의 id → 이슈 주소) · 접기(뒤에 ask·routines, 값 1/0) */
  researchEntries: 'research.entries',
  researchIssued: 'research.issued',
  researchFoldPrefix: 'research.fold.',
  /** 에이전트: 세션 목록의 프로젝트 거르기 · 「이슈 목록」에서 마지막으로 고른 저장소 · 글자 크기(0~3) · 집중 보기('1' 이면 켬) */
  agentProjFilter: 'agent.projFilter',
  agentIssueRepo: 'agent.ilRepo',
  agentFontSize: 'agent.fz',
  agentFocus: 'agent.focus',
  /** 다른 화면이 작업 공간 입력칸에 넘겨줄 글(`{text, from, at}`) */
  wsDraft: 'ws.draft',
} as const;
