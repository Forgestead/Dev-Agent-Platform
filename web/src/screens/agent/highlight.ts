import type { Highlighter } from './diff.ts';

/**
 * highlight.js 를 처음 쓸 때 한 번 읽는다(Diff 탭을 처음 열 때). 공식 배포본을 서버의 `static/vendor/highlight/` 에 고정해 두었고
 * (라이선스·버전은 그 폴더의 LICENSE·VERSION.md — 실행 파일 옆 THIRD_PARTY_NOTICES 에 실린다) 화면 앱에 따로 묶지 않는다.
 * 본체가 전역 `hljs` 를 만들고, 기본 묶음에 없는 groovy(`.gradle`)·properties 는 그 위에 언어를 더한다.
 * 읽지 못하면 null — Diff 는 평문으로 그린다(다음에 열 때 다시 시도한다).
 */
const BASE = '/vendor/highlight/';

declare global {
  interface Window {
    hljs?: Highlighter;
  }
}

let loading: Promise<Highlighter | null> | null = null;

function script(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = false;
    el.onload = () => resolve();
    el.onerror = () => {
      el.remove();
      reject(new Error(`${src} 를 읽지 못했습니다`));
    };
    document.head.appendChild(el);
  });
}

export function loadHighlighter(): Promise<Highlighter | null> {
  if (loading !== null) {
    return loading;
  }
  const p = (async (): Promise<Highlighter | null> => {
    if (window.hljs === undefined) {
      try {
        await script(`${BASE}highlight.min.js`);
      } catch {
        loading = null; // 다음에 다시
        return null;
      }
    }
    // 더하는 언어는 없어도 된다(그 확장자만 평문)
    await Promise.allSettled([script(`${BASE}groovy.min.js`), script(`${BASE}properties.min.js`)]);
    return window.hljs ?? null;
  })();
  loading = p;
  return p;
}
