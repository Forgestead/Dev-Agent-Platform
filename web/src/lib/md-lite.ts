/**
 * 답변용 작은 마크다운 → HTML(제목·목록·코드·표·굵게·`코드`·http(s) 주소 링크). 옛 `UI.mdLite`(플랫폼 관리 답변)와 같은 결과.
 * **모든 글은 먼저 이스케이프한다** — 넣는 태그는 이 함수가 만든 것뿐이고, 링크는 `http://`·`https://` 로 시작하는 주소만이다.
 * 결과는 `dangerouslySetInnerHTML` 로 넣는다.
 */
const ESC: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

export function esc(s: string | null | undefined): string {
  return (s ?? '').replace(/[&<>"]/g, (c) => ESC[c] ?? c);
}

function inline(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
}

const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

export function mdLite(src: string): string {
  const lines = String(src).replace(/\r/g, '').split('\n');
  let out = '';
  let code = false;
  let list: 'ul' | 'ol' | null = null;
  let tbl = false;
  const closeList = () => {
    if (list !== null) {
      out += `</${list}>`;
      list = null;
    }
  };
  const closeTbl = () => {
    if (tbl) {
      out += '</tbody></table>';
      tbl = false;
    }
  };
  for (const raw of lines) {
    if (raw.trimStart().startsWith('```')) {
      closeList();
      closeTbl();
      code = !code;
      out += code ? '<pre><code>' : '</code></pre>';
      continue;
    }
    if (code) {
      out += `${esc(raw)}\n`;
      continue;
    }
    const l = raw.trimEnd();
    let m: RegExpExecArray | null;
    if (/^\s*\|.*\|\s*$/.test(l)) {
      closeList();
      if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) {
        continue; // 머리글 아래 구분선
      }
      if (!tbl) {
        tbl = true;
        out += `<table><thead><tr>${cells(l)
          .map((c) => `<th>${inline(c)}</th>`)
          .join('')}</tr></thead><tbody>`;
      } else {
        out += `<tr>${cells(l)
          .map((c) => `<td>${inline(c)}</td>`)
          .join('')}</tr>`;
      }
      continue;
    }
    closeTbl();
    if ((m = /^(#{1,4})\s+(.*)$/.exec(l)) !== null) {
      closeList();
      const lv = Math.min(3, (m[1]?.length ?? 1) + 1);
      out += `<h${lv}>${inline(m[2] ?? '')}</h${lv}>`;
    } else if ((m = /^\s*[-*•]\s+(.*)$/.exec(l)) !== null) {
      if (list !== 'ul') {
        closeList();
        out += '<ul>';
        list = 'ul';
      }
      out += `<li>${inline(m[1] ?? '')}</li>`;
    } else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(l)) !== null) {
      if (list !== 'ol') {
        closeList();
        out += '<ol>';
        list = 'ol';
      }
      out += `<li>${inline(m[1] ?? '')}</li>`;
    } else if (l.trim() === '') {
      closeList();
    } else {
      closeList();
      out += `<p>${inline(l)}</p>`;
    }
  }
  closeList();
  closeTbl();
  if (code) {
    out += '</code></pre>';
  }
  return out;
}
