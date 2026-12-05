import { esc } from '../../lib/md-lite.ts';

/**
 * 작업 공간 파일 패널의 문서 미리보기(마크다운 → HTML, 옛 `workspace.html` 의 `mdDoc` 를 옮긴 것):
 * 제목(#~######)·문단(줄 이어 붙임)·중첩 목록(체크 상자)·인용(중첩)·코드 블록·수식 블록($$ — 글자 그대로)·표·가로줄과,
 * 글 안의 `코드`·**굵게**·*기울임*·~~지움~~·[글](주소)·![그림](주소)·맨 주소.
 *
 * **보안이 이 함수의 핵심이다** — 문서는 작업 공간의 파일(받아 온 저장소·세션이 쓴 파일)이라 믿을 수 없고, 이 화면에서 스크립트가
 * 돌면 곧 그 PC 에서 임의 명령을 돌릴 수 있다(작업 공간 API). 그래서:
 * - 모든 글은 이스케이프한다. 넣는 태그는 이 함수가 만든 것뿐이고, 속성은 아래 넷뿐이다:
 *   `<a href="https?://…" target="_blank" rel="noopener noreferrer">` · `<a href="#" data-open="작업 공간 안 경로">` ·
 *   `<img src="/api/workspaces/…/raw?path=…" alt="…">` · `<ol start="숫자">`.
 * - 주소는 **원래 글자(이스케이프 전)에서** 판단하고, 속성에 넣기 직전에 한 번 이스케이프한다. 옛 화면은 이스케이프한 글에서 주소를 뽑아
 *   `joinPath` 로 풀었는데, `%22` 가 따옴표로 되돌아와 속성을 끼워 넣을 수 있었다(다시 이스케이프를 빠뜨리면 곧 스크립트 실행).
 * - 바깥 링크는 `http://`·`https://` 로 시작하는 것만. 다른 스킴(`javascript:`·`data:`·`vbscript:`·`file:` …)과 `#…` 는 글자만 남긴다.
 * - 그림은 작업 공간 안의 png·jpg·gif·webp 만 `/raw` 로 보인다(서버도 이 형식만 낸다). svg 등 다른 형식은 그 파일을 여는 링크로,
 *   바깥 주소의 그림은 그림으로 읽지 않고 링크로 둔다(문서를 여는 것만으로 바깥에 요청이 나가지 않게).
 * - 글 안 꾸밈은 코드·그림·링크·맨 주소를 자리표시로 빼 두었다가 마지막에 넣는다 — 만든 태그를 다시 훑어 속성이 깨지지 않게.
 *   속성 값(그림 설명·주소)에는 자리표시 대신 원래 글자를 넣는다(만든 태그가 속성 안에 들어가지 않게).
 *
 * 결과는 `dangerouslySetInnerHTML` 로 넣는다. 링크(`data-open`)는 화면의 위임 클릭이 받아 파일을 연다.
 */

export interface DocOptions {
  /** 문서가 있는 폴더(작업 공간 루트 기준 상대 경로, 루트면 '') — 상대 주소를 푼다 */
  readonly base: string;
  /** 작업 공간 안 그림 파일의 주소(`/api/workspaces/<id>/raw?path=…`) */
  readonly raw: (path: string) => string;
}

/** 자리표시 앞뒤 글자(입력에서는 미리 지운다 — 입력이 자리표시를 흉내 내지 못하게) */
const MARK = '\u0000';
const MARK_RE = /\u0000/g;
const SLOT_RE = /\u0000(\d+)\u0000/g;
/** 인용을 몇 겹까지 안으로 들어가 그리는가(넘으면 글자로 — 끝없는 `>>>>…` 가 스택을 넘기지 않게) */
const MAX_QUOTE_DEPTH = 8;
/** 그림으로 보여 주는 형식(서버의 `/raw` 와 같다 — svg 는 스크립트를 담을 수 있어 넣지 않는다) */
const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;
const EXTERNAL = /^https?:\/\//i;
/** 스킴이 있는 주소(`javascript:`·`data:`·`mailto:` …) */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** 마크다운 파일인가(미리보기를 기본으로 연다). */
export function isMarkdown(path: string | null | undefined): boolean {
  return /\.(md|markdown|mdx)$/i.test(path ?? '');
}

/**
 * 문서 안의 상대 주소(`../fig/a.png`)를 작업 공간 루트 기준 경로로. `#…`·`?…` 는 뗀다, `%xx` 는 푼다(풀 수 없으면 그대로),
 * `/` 로 시작하면 루트 기준. 루트 밖으로 나가는 `..` 는 루트에서 멈춘다(서버도 루트 밖을 거부한다).
 */
export function joinPath(base: string, url: string): string {
  let s = (url.split('#')[0] ?? '').split('?')[0] ?? '';
  try {
    s = decodeURI(s);
  } catch {
    // 잘못된 %xx — 글자 그대로
  }
  // 제어 문자는 지운다(%00 처럼 풀린 것 포함 — 경로에 쓸 일이 없고, 자리표시 글자와 섞이지 않게)
  s = s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\\/g, '/');
  const out = s.startsWith('/') || base === '' ? [] : base.split('/');
  for (const p of s.split('/')) {
    if (p === '' || p === '.') {
      continue;
    }
    if (p === '..') {
      out.pop();
    } else {
      out.push(p);
    }
  }
  return out.join('/');
}

/** 글 안 꾸밈(이스케이프한 글에만 쓴다 — 넣는 것은 속성 없는 태그뿐). */
function emphasis(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');
}

/** 속성 값: 이스케이프하고 자리표시 글자를 지운다(마지막 되돌리기가 속성 안에 태그를 넣지 못하게). */
const attr = (s: string) => esc(s).replace(MARK_RE, '');
const externalLink = (href: string, inner: string) => `<a href="${attr(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
const fileLink = (path: string, inner: string) => `<a href="#" data-open="${attr(path)}">${inner}</a>`;

/** 한 줄(또는 문단·칸·목록 항목) 안의 꾸밈. */
function inline(raw: string, o: DocOptions): string {
  /** 만든 HTML 과 그 자리의 원래 글자 */
  const html: string[] = [];
  const text: string[] = [];
  const hold = (h: string, original: string) => {
    html.push(h);
    text.push(original);
    return `${MARK}${html.length - 1}${MARK}`;
  };
  /** 자리표시를 원래 글자로 되돌린다(속성 값·주소 판단용) */
  const plain = (s: string): string => s.replace(SLOT_RE, (_m, i: string) => plain(text[Number(i)] ?? ''));
  /** 자리표시가 섞인 글 → HTML(이스케이프 + 꾸밈). 자리표시는 마지막에 되돌린다 */
  const rich = (s: string) => emphasis(esc(s));

  let s = raw.replace(MARK_RE, '');
  // 1) 코드: 안은 꾸미지 않는다
  s = s.replace(/`([^`]+)`/g, (m, code: string) => hold(`<code>${esc(code)}</code>`, m));
  // 2) 그림: 작업 공간 안의 그림 파일만 그림으로
  // 설명·글 칸에 [ 를 받지 않는다 — `[[[[…` 처럼 닫히지 않는 긴 줄에서 시작점마다 끝까지 훑지 않게(문서가 탭을 멈추지 못하게)
  s = s.replace(/!\[([^[\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (m, alt: string, src: string) => {
    const a = plain(alt);
    const u = plain(src);
    if (EXTERNAL.test(u)) {
      return hold(externalLink(u, esc(a || u)), m);
    }
    if (u.startsWith('#') || SCHEME.test(u)) {
      return hold(esc(a), m);
    }
    const p = joinPath(o.base, u);
    if (!IMAGE_EXT.test(p)) {
      return hold(fileLink(p, esc(a || p)), m); // svg 등: 그림으로 넣지 않고 그 파일을 여는 링크로
    }
    return hold(`<img src="${attr(o.raw(p))}" alt="${attr(a)}">`, m);
  });
  // 3) 링크: http(s) 는 새 창, 스킴이 있거나 #… 면 글만, 나머지는 작업 공간 안의 파일
  s = s.replace(/\[([^[\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (m, label: string, url: string) => {
    const u = plain(url);
    if (EXTERNAL.test(u)) {
      return hold(externalLink(u, rich(label)), m);
    }
    if (u.startsWith('#') || SCHEME.test(u)) {
      return hold(rich(label), m);
    }
    return hold(fileLink(joinPath(o.base, u), rich(label)), m);
  });
  // 4) 맨 주소(따옴표·꺾쇠·괄호·역따옴표 앞에서 끝, 끝의 문장 부호는 뺀다)
  s = s.replace(/(^|[^\w/])(https?:\/\/[^\s<>"'`)\]\u0000]+)/g, (_m, pre: string, url: string) => {
    // 끝의 문장 부호는 뒤에서부터 센다(정규식 `[.,;:!?]+$` 는 `…...b` 같은 긴 줄에서 되짚기가 제곱으로 는다)
    let end = url.length;
    while (end > 0 && '.,;:!?'.includes(url.charAt(end - 1))) {
      end--;
    }
    const u = url.slice(0, end);
    return pre + hold(externalLink(u, esc(u)), u) + url.slice(end);
  });
  const restore = (t: string): string => t.replace(SLOT_RE, (_m, i: string) => restore(html[Number(i)] ?? ''));
  return restore(rich(s));
}

const TABLE_ROW = /^\s*\|.*\|\s*$/;
/** 표 머리 아래 구분선(`|---|:-:|`). 정규식 하나로 쓰면 `||||…x` 같은 긴 줄에서 되짚기가 제곱으로 늘어 글자 확인으로 나눴다 */
const TABLE_SEP = { test: (l: string) => /^[\s:|-]+$/.test(l) && l.includes('|') && l.includes('-') };
const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

/**
 * 제목 줄의 글(`# 제목 ##` → `제목`): 끝의 공백과 닫는 `#` 를 뒤에서부터 뺀다. `(.*?)\s*#*$` 한 줄로 쓰면
 * 공백이 길게 이어진 제목에서 되짚기가 제곱으로 는다(4만 칸에 2초).
 */
function headingText(t: string): string {
  let end = t.length;
  while (end > 0 && /\s/.test(t.charAt(end - 1))) {
    end--;
  }
  let hashes = end;
  while (hashes > 0 && t.charAt(hashes - 1) === '#') {
    hashes--;
  }
  // 닫는 # 는 앞이 공백이거나 줄 전체가 # 일 때만(`C#` 은 그대로)
  if (hashes < end && (hashes === 0 || /\s/.test(t.charAt(hashes - 1)))) {
    end = hashes;
    while (end > 0 && /\s/.test(t.charAt(end - 1))) {
      end--;
    }
  }
  return t.slice(0, end);
}
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
/** 문단·목록 항목을 끝내는 줄 */
const special = (l: string) => /^(#{1,6}\s|```|~~~|>|\$\$)/.test(l) || RULE.test(l) || LIST.test(l);

const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

function render(src: string, o: DocOptions, depth: number): string {
  const lines = src.replace(/\r/g, '').split('\n');
  let out = '';
  let i = 0;
  const at = (k: number) => lines[k] ?? '';
  while (i < lines.length) {
    const l = at(i);
    let m: RegExpExecArray | null;
    if (l.trim() === '') {
      i++;
      continue;
    }
    if ((m = /^(```|~~~)/.exec(l.trimStart())) !== null) {
      const fence = m[1] ?? '```';
      const buf: string[] = [];
      i++;
      while (i < lines.length && !at(i).trimStart().startsWith(fence)) {
        buf.push(at(i));
        i++;
      }
      i++;
      out += `<pre><code>${esc(buf.join('\n'))}</code></pre>`;
      continue;
    }
    if (l.trim().startsWith('$$')) {
      const buf = [l];
      const t = l.trim();
      if (!(t.length > 4 && t.endsWith('$$'))) {
        i++;
        while (i < lines.length) {
          buf.push(at(i));
          if (at(i).trim().endsWith('$$')) {
            break;
          }
          i++;
        }
      }
      i++;
      out += `<pre class="math">${esc(buf.join('\n'))}</pre>`;
      continue;
    }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l)) !== null) {
      const n = (m[1] ?? '#').length;
      out += `<h${n}>${inline(headingText(m[2] ?? ''), o)}</h${n}>`;
      i++;
      continue;
    }
    if (RULE.test(l)) {
      out += '<hr>';
      i++;
      continue;
    }
    if (l.startsWith('>')) {
      const buf: string[] = [];
      while (i < lines.length && at(i).startsWith('>')) {
        buf.push(at(i).replace(/^>\s?/, ''));
        i++;
      }
      // 너무 깊으면 안쪽은 글자로(재귀가 끝없이 들어가지 않게)
      out += `<blockquote>${depth < MAX_QUOTE_DEPTH ? render(buf.join('\n'), o, depth + 1) : `<p>${buf.map((x) => inline(x, o)).join(' ')}</p>`}</blockquote>`;
      continue;
    }
    if (TABLE_ROW.test(l) && i + 1 < lines.length && TABLE_SEP.test(at(i + 1))) {
      out += `<table><thead><tr>${cells(l)
        .map((c) => `<th>${inline(c, o)}</th>`)
        .join('')}</tr></thead><tbody>`;
      i += 2;
      while (i < lines.length && TABLE_ROW.test(at(i))) {
        out += `<tr>${cells(at(i))
          .map((c) => `<td>${inline(c, o)}</td>`)
          .join('')}</tr>`;
        i++;
      }
      out += '</tbody></table>';
      continue;
    }
    if (LIST.test(l)) {
      const stack: { readonly t: 'ul' | 'ol'; readonly i: number }[] = [];
      while (i < lines.length) {
        const x = at(i);
        const k = LIST.exec(x);
        if (k !== null) {
          const ind = (k[1] ?? '').replace(/\t/g, '    ').length;
          const marker = k[2] ?? '-';
          const tag = /\d/.test(marker) ? 'ol' : 'ul';
          while (stack.length > 0 && ind < (stack[stack.length - 1]?.i ?? 0)) {
            out += `</li></${stack.pop()?.t}>`;
          }
          const top = stack[stack.length - 1];
          if (top !== undefined && top.i === ind) {
            out += '</li>';
          } else {
            const n = parseInt(marker, 10);
            out += tag === 'ol' ? `<ol start="${Number.isNaN(n) ? 1 : Math.min(n, 1_000_000_000)}">` : '<ul>';
            stack.push({ t: tag, i: ind });
          }
          const body = k[3] ?? '';
          const box = /^\[( |x|X)\]\s+(.*)$/.exec(body);
          out += `<li>${box !== null ? `${box[1] === ' ' ? '☐' : '☑'} ${inline(box[2] ?? '', o)}` : inline(body, o)}`;
          i++;
          continue;
        }
        if (x.trim() === '') {
          if (i + 1 < lines.length && (LIST.test(at(i + 1)) || /^\s{2,}\S/.test(at(i + 1)))) {
            i++;
            continue;
          }
          break;
        }
        if (/^\s{2,}\S/.test(x) || !special(x)) {
          out += ` ${inline(x.trim(), o)}`; // 항목에 이어지는 줄
          i++;
          continue;
        }
        break;
      }
      while (stack.length > 0) {
        out += `</li></${stack.pop()?.t}>`;
      }
      continue;
    }
    const buf = [l.trim()];
    i++;
    while (i < lines.length && at(i).trim() !== '' && !special(at(i)) && !TABLE_ROW.test(at(i))) {
      buf.push(at(i).trim());
      i++;
    }
    out += `<p>${buf.map((x) => inline(x, o)).join(' ')}</p>`;
  }
  return out;
}

export function mdDoc(src: string, o: DocOptions): string {
  return render(String(src), o, 0);
}

/** 같은 문서를 주기 갱신 때마다 다시 바꾸지 않는다(최근 것 몇 개만 기억 — 옛 `UI.memo(…, 6)`). */
const cache = new Map<string, string>();
const CACHE_MAX = 6;

export function mdDocCached(src: string, base: string, ws: number, raw: (path: string) => string): string {
  const key = `${ws}\u0001${base}\u0001${src}`;
  let v = cache.get(key);
  if (v === undefined) {
    if (cache.size >= CACHE_MAX) {
      const first = cache.keys().next().value;
      if (first !== undefined) {
        cache.delete(first);
      }
    }
    v = mdDoc(src, { base, raw });
    cache.set(key, v);
  }
  return v;
}
