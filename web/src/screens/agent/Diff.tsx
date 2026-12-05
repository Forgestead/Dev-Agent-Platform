import { memo, type SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react';

import { api } from '../../lib/api.ts';
import {
  AUTO_OPEN_MAX_LINES,
  type DiffFile,
  diffTotals,
  diffTree,
  dirHasVisible,
  fileBodyHtml,
  fileMatches,
  FILTER_MIN_FILES,
  type Highlighter,
  hlPrepare,
  type ParsedDiff,
  parseDiff,
  TREE_MIN_FILES,
  type TreeDir,
} from './diff.ts';
import { loadHighlighter } from './highlight.ts';

/**
 * Diff 탭: 세션의 변경 내용(수정 중·리뷰 대기면 작업트리, 푸시 뒤면 커밋)을 파일마다 접히는 묶음으로.
 * 탭이 보일 때만, 세션·고친 시각이 바뀌었을 때만 읽는다(겹친 조회는 마지막 것만 — 순번). 문법 강조 라이브러리도 처음 열 때 함께 읽는다.
 *
 * **줄은 펼칠 때 그린다**: 파일 목록은 React 가 그리고, 펼친 파일의 줄(`.dfb` 안)은 처음 펼칠 때 한 번 HTML 로 넣는다(`fileBodyHtml`) —
 * 70개 파일·수천 줄 diff 도 처음엔 파일 목록만 DOM 에 있다. 전체 400줄 이하면 처음부터 모두 펼친다. `.dfb` 에는 React 자식이 없으므로
 * 다시 그려도(거르기·트리 고르기) 넣은 줄이 그대로 남고, 같은 diff 가 다시 오면 목록을 새로 만든다(`key`).
 */
type DiffState =
  | { readonly key: string; readonly status: 'loading' }
  | { readonly key: string; readonly status: 'error' }
  | { readonly key: string; readonly status: 'empty' }
  | { readonly key: string; readonly status: 'ok'; readonly parsed: ParsedDiff; readonly hl: Highlighter | null };

export function DiffPane({ sessionId, version, shown }: { readonly sessionId: number; readonly version: string; readonly shown: boolean }) {
  const [st, setSt] = useState<DiffState | null>(null);
  const loaded = useRef<string | null>(null);
  const seq = useRef(0);
  const key = `${sessionId}:${version}`;

  useEffect(() => {
    if (!shown || loaded.current === key) {
      return;
    }
    loaded.current = key;
    const my = ++seq.current;
    setSt({ key, status: 'loading' });
    void Promise.all([api.agent.diff(sessionId).catch(() => null), loadHighlighter()]).then(([d, hl]) => {
      if (my !== seq.current) {
        return; // 그 사이 다른 세션·다른 회차를 읽기 시작했다
      }
      if (d === null) {
        loaded.current = null; // 다음에 탭을 열 때 다시
        setSt({ key, status: 'error' });
      } else if (!d.available || d.diff.trim() === '') {
        setSt({ key, status: 'empty' });
      } else {
        setSt({ key, status: 'ok', parsed: parseDiff(d.diff), hl });
      }
    });
  }, [shown, key, sessionId]);

  // 다른 세션의 것이 남아 있으면 그리지 않는다(탭이 가려진 동안 세션을 바꿨다 — 다시 보이면 새로 읽는다)
  if (st === null || !st.key.startsWith(`${sessionId}:`)) {
    return <div id="diff" />;
  }
  return (
    <div id="diff">
      {st.status === 'loading' ? (
        <div className="md-empty">불러오는 중…</div>
      ) : st.status === 'error' ? (
        <div className="md-empty">diff 를 불러오지 못했습니다. 탭을 다시 열면 다시 시도합니다.</div>
      ) : st.status === 'empty' ? (
        <div className="md-empty">
          표시할 diff 가 없습니다.
          <br />
          코드 수정 단계 이후엔 작업트리 diff, 푸시 후엔 커밋 diff 를 보여줍니다.
        </div>
      ) : (
        <DiffView key={st.key} parsed={st.parsed} hl={st.hl} />
      )}
    </div>
  );
}

/** 강조를 포기한 경고는 화면당 한 번만(「모두 펼치기」 때 파일마다 쌓이지 않게) */
let warned = false;

const DiffView = memo(function DiffView({ parsed, hl }: { readonly parsed: ParsedDiff; readonly hl: Highlighter | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  const [cur, setCur] = useState<number | null>(null);
  const files = parsed.files;
  const totals = useMemo(() => diffTotals(files), [files]);
  const tree = useMemo(() => (files.length >= TREE_MIN_FILES ? diffTree(files) : null), [files]);
  const autoOpen = totals.lines <= AUTO_OPEN_MAX_LINES;

  /** 펼친 파일의 줄을 처음 한 번 그린다 */
  const fill = (el: HTMLDetailsElement) => {
    if (!el.open || el.dataset.done) {
      return;
    }
    const f = files[Number(el.dataset.i)];
    const body = el.querySelector('.dfb');
    if (f === undefined || body === null) {
      return;
    }
    el.dataset.done = '1';
    const r = hlPrepare(f, hl);
    if (r.fail !== null && !warned) {
      warned = true;
      console.warn(`diff highlight skipped: ${r.fail}`);
    }
    body.innerHTML = fileBodyHtml(f, r.rows, r.big);
  };
  const fillRef = useRef(fill);
  fillRef.current = fill;

  // 작은 diff 는 처음부터 펼쳐 둔다(펼침 이벤트를 기다리지 않고 바로 그린다)
  useEffect(() => {
    if (autoOpen) {
      box.current?.querySelectorAll<HTMLDetailsElement>('details.df').forEach((el) => fillRef.current(el));
    }
  }, [autoOpen]);

  const all = (open: boolean) => {
    box.current?.querySelectorAll<HTMLDetailsElement>('details.df').forEach((el) => {
      if (el.style.display !== 'none') {
        el.open = open;
        fillRef.current(el);
      }
    });
  };
  const go = (i: number) => {
    const el = box.current?.querySelector<HTMLDetailsElement>(`details.df[data-i="${i}"]`);
    if (el === null || el === undefined) {
      return;
    }
    el.open = true;
    fillRef.current(el);
    el.scrollIntoView({ block: 'start' });
    setCur(i);
  };

  if (files.length === 0) {
    // 파일 머리가 없는 출력(커밋 메시지만 등): 그대로
    return (
      <div className="diff">
        <div className="df">
          <div className="dfb">
            <div className="w">
              {parsed.head.map((l, k) => (
                <div key={k} className="l meta">
                  {l || ' '}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }
  const visible = (i: number) => fileMatches(files[i] ?? { path: '' }, q);
  const title = parsed.head.find((l) => l.startsWith('commit '));
  const list = <FileList files={files} autoOpen={autoOpen} q={q} onToggle={fillRef} />;
  return (
    <div ref={box}>
      <div className="dbar">
        {title !== undefined ? (
          <div className="ttl" title={title}>
            {title}
          </div>
        ) : null}
        <b>파일 {files.length}개</b>
        <span className="a">+{totals.add}</span>
        <span className="d">−{totals.del}</span>
        <span className="sp" />
        {files.length >= FILTER_MIN_FILES ? <input className="in" placeholder="파일 이름으로 거르기" value={q} onChange={(e) => setQ(e.target.value)} /> : null}
        <button type="button" className="btn sm" onClick={() => all(true)}>
          모두 펼치기
        </button>
        <button type="button" className="btn sm" onClick={() => all(false)}>
          모두 접기
        </button>
      </div>
      {tree !== null ? (
        <div className="dwrap">
          <nav className="dtree">
            <TreeBody d={tree} visible={visible} cur={cur} onGo={go} />
          </nav>
          {list}
        </div>
      ) : (
        list
      )}
    </div>
  );
});

/**
 * 파일 묶음 목록. `.dfb` 는 비워 두고(React 자식 없음) 펼칠 때 `fill` 이 줄을 넣는다. `open` 은 처음 값으로만 쓰고(같은 값이면 다시
 * 쓰지 않는다) 그 뒤는 사용자가 펼치고 접는다.
 */
const FileList = memo(function FileList({
  files,
  autoOpen,
  q,
  onToggle,
}: {
  readonly files: readonly DiffFile[];
  readonly autoOpen: boolean;
  readonly q: string;
  readonly onToggle: { readonly current: (el: HTMLDetailsElement) => void };
}) {
  const toggle = (e: SyntheticEvent<HTMLDetailsElement>) => onToggle.current(e.currentTarget);
  return (
    <div className="diff">
      {files.map((f, i) => {
        const cut = f.path.lastIndexOf('/') + 1;
        return (
          <details key={i} className="df" data-i={i} open={autoOpen} onToggle={toggle} style={fileMatches(f, q) ? undefined : { display: 'none' }}>
            <summary>
              <span className="p" title={f.path}>
                <b>{f.path.slice(cut)}</b>
                <span className="dir">{f.path.slice(0, cut)}</span>
              </span>
              {f.tag ? <span className="tg">{f.tag}</span> : null}
              <span className="cnt">
                {f.add ? <span className="a">+{f.add}</span> : null}
                {f.del ? <span className="d">−{f.del}</span> : null}
              </span>
            </summary>
            <div className="dfb" />
          </details>
        );
      })}
    </div>
  );
});

/** 변경 파일 트리(파일 4개 이상일 때 왼쪽에): 누르면 그 파일을 펼치고 그 자리로 간다 */
function TreeBody({ d, visible, cur, onGo }: { readonly d: TreeDir; readonly visible: (i: number) => boolean; readonly cur: number | null; readonly onGo: (i: number) => void }) {
  return (
    <>
      {d.dirs.map((c) => (
        <details key={c.name} className="dtd" open style={dirHasVisible(c, visible) ? undefined : { display: 'none' }}>
          <summary title={c.name}>{c.name}</summary>
          <div className="dtc">
            <TreeBody d={c} visible={visible} cur={cur} onGo={onGo} />
          </div>
        </details>
      ))}
      {d.files.map((x) => (
        <div
          key={x.i}
          className={`dtf${x.f.tag === '신규' ? ' new' : x.f.tag === '삭제' ? ' gone' : ''}${cur === x.i ? ' cur' : ''}`}
          data-i={x.i}
          hidden={!visible(x.i)}
          title={`${x.f.path}${x.f.tag ? ` (${x.f.tag})` : ''}`}
          onClick={() => onGo(x.i)}
        >
          <span className="nm">{x.name}</span>
          {x.f.add ? <span className="a">+{x.f.add}</span> : null}
          {x.f.del ? <span className="d">−{x.f.del}</span> : null}
        </div>
      ))}
    </>
  );
}
