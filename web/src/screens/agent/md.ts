import { esc } from '../../lib/md-lite.ts';
import { inline } from '../research/md.ts';

/**
 * 에이전트 보고서(설계안·변경 요약·검증 보고)의 마크다운 → HTML(옛 `agent.html` 의 `md()` 를 옮긴 것). 서버가 주는 글은 그대로 두고
 * 화면에서만 구조를 입힌다: 절(`#`·`##`)마다 카드(`.msec` — 「확인 필요」·「수정 요청」·「위험」은 `warn`), 들여쓴 목록은 중첩,
 * `[OK]/[FAIL]…` 항목·`PASS/FAIL` 한 줄·절 밖의 첫 `✅/❌` 줄은 배지, 「커밋 메시지」 절은 줄바꿈 그대로, `[라벨]` 한 줄은 작은 제목.
 * 프롬프트의 출력 틀(절 제목)을 바꾸면 이 강조 규칙도 본다.
 *
 * 글 안의 꾸밈(`코드`·**굵게**·링크)은 리서치 문서와 같은 `inline` — **모든 글을 먼저 이스케이프**하고, 링크는 http(s) 주소만이다.
 * 결과는 `dangerouslySetInnerHTML` 로 넣는다.
 */

const TAG: Readonly<Record<string, string>> = { OK: 'ok', PASS: 'ok', FAIL: 'err', ERROR: 'err', WARN: 'warn', SKIP: 'gray' };

/** 목록 항목: 앞의 `[OK]` 같은 표시는 배지로 */
function item(s: string): string {
  const m = /^\[([A-Z]+)\]\s*(.*)$/.exec(s);
  const t = m === null ? undefined : TAG[m[1] ?? ''];
  return m !== null && t !== undefined ? `<span class="tg ${t}">${m[1]}</span>${inline(m[2] ?? '')}` : inline(s);
}

export function md(src: string): string {
  const lines = src.replace(/\r/g, '').split('\n');
  let out = '';
  let inCode = false;
  let sec = false;
  /** 목록 안의 빈 줄을 지났다(그 뒤의 들여쓴 줄은 항목에 딸린 줄이 아니다) */
  let gap = false;
  /** 「커밋 메시지」 절의 줄(줄바꿈 그대로) */
  let pre: string[] | null = null;
  const st: { t: 'ul' | 'ol'; i: number }[] = [];
  const closeLists = () => {
    while (st.length > 0) {
      out += `</li></${st.pop()?.t}>`;
    }
    gap = false;
  };
  const closePre = () => {
    if (pre !== null) {
      out += `<pre class="commit">${esc(pre.join('\n').trim())}</pre>`;
      pre = null;
    }
  };
  const closeSec = () => {
    closeLists();
    closePre();
    if (sec) {
      out += '</section>';
      sec = false;
    }
  };
  for (const raw of lines) {
    if (raw.startsWith('```')) {
      closeLists();
      inCode = !inCode;
      out += inCode ? '<pre><code>' : '</code></pre>';
      continue;
    }
    if (inCode) {
      out += `${esc(raw)}\n`;
      continue;
    }
    const l = raw.trimEnd();
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(l)) !== null) {
      const title = m[2] ?? '';
      if ((m[1] ?? '').length < 3) {
        closeSec();
        sec = true;
        out += `<section class="msec${/확인 필요|수정 요청|위험/.test(title) ? ' warn' : ''}"><h2>${inline(title)}</h2>`;
        if (/커밋 메시지/.test(title)) {
          pre = [];
        }
      } else {
        closeLists();
        closePre();
        out += `<h3>${inline(title)}</h3>`;
      }
    } else if (pre !== null) {
      pre.push(l);
    } else if ((m = /^(\s*)(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(l)) !== null) {
      const ind = (m[1] ?? '').length;
      const t = m[2] !== undefined ? 'ol' : 'ul';
      while (st.length > 0 && ind < (st[st.length - 1]?.i ?? 0)) {
        out += `</li></${st.pop()?.t}>`;
      }
      const top = st[st.length - 1];
      if (top !== undefined && top.i === ind && top.t === t) {
        out += '</li>';
      } else {
        if (top !== undefined && top.i === ind) {
          out += `</li></${st.pop()?.t}>`;
        }
        out += t === 'ol' ? `<ol start="${Number(m[2])}">` : '<ul>';
        st.push({ t, i: ind });
      }
      out += `<li>${item(m[3] ?? '')}`;
      gap = false;
    } else if (l.trim() === '') {
      gap = st.length > 0; // 빈 줄만으로는 목록을 닫지 않는다(번호가 1 로 되돌아가지 않게)
    } else if (st.length > 0 && !gap && /^\s/.test(l)) {
      out += `<div class="sub">${inline(l.trim())}</div>`; // 항목에 딸린 들여쓴 줄
    } else {
      closeLists();
      const v = l.trim();
      if (/^(✅|❌)/.test(l) && !sec) {
        out += `<div class="vb ${l.startsWith('✅') ? 'ok' : 'err'}">${inline(l)}</div>`;
      } else if (v === 'PASS' || v === 'FAIL') {
        out += `<p><span class="vd ${v === 'PASS' ? 'ok' : 'err'}">${v}</span></p>`;
      } else if ((m = /^\[([^\]]{1,12})\]$/.exec(v)) !== null) {
        out += `<div class="lbl">${esc(m[1])}</div>`;
      } else {
        out += `<p>${inline(l)}</p>`;
      }
    }
  }
  if (inCode) {
    out += '</code></pre>';
  }
  closeSec();
  return out;
}

/** 검증 보고: 리뷰어가 쓴 절(## 판정/근거/수정 요청)은 「독립 리뷰」 카드 안의 소제목으로 내린다. */
export function verifyMd(t: string): string {
  const i = t.indexOf('\n## 독립 리뷰');
  const j = i < 0 ? -1 : t.indexOf('\n', i + 1);
  return md(j < 0 ? t : t.slice(0, j) + t.slice(j).replace(/^##\s/gm, '### '));
}

/** 같은 문서를 갱신 때마다 다시 바꾸지 않는다(옛 `UI.memo` — 최근 것 조금만 기억). */
const cache = new Map<string, string>();
const CACHE_MAX = 30;

function cached(key: string, make: () => string): string {
  let v = cache.get(key);
  if (v === undefined) {
    if (cache.size >= CACHE_MAX) {
      cache.clear();
    }
    v = make();
    cache.set(key, v);
  }
  return v;
}

export const mdCached = (src: string): string => cached(`d:${src}`, () => md(src));
export const verifyMdCached = (src: string): string => cached(`v:${src}`, () => verifyMd(src));
