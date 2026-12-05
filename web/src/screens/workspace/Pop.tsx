import { useEffect, useRef, useState } from 'react';

import { api } from '../../lib/api.ts';
import { KEYS, writeJson } from '../../lib/storage.ts';
import { toast } from '../../ui/toast.tsx';
import { FilePanel, useFilePanel } from './FilePanel.tsx';
import { Finder } from './Finder.tsx';
import { SelAsk } from './SelAsk.tsx';
import { type ChangeKind, parseHash, readPopOpen } from './view.ts';
import './workspace.css';

const NO_CHANGES: ReadonlyMap<string, ChangeKind> = new Map();

/**
 * 파일 보기만 띄운 별도 창(`/workspace#w=<id>&pop=1` — 대화 창의 「별도 창으로 떼기」). 상단바·탭·다른 화면의 주기 조회 없이
 * 파일 패널만 창 가득 그린다(`main.tsx` 가 셸 대신 이것을 띄운다). 다른 모니터에 두고 대화와 나란히 보는 용도다.
 * - 대화 창이 연 파일(localStorage `ws.popopen` 의 `storage` 이벤트)을 따라 연다.
 * - 여기서 긁은 인용·파일 찾기의 「경로 넣기」는 `ws.quote` 로 대화 창 입력칸에 보낸다(두 창은 다른 문서라 `storage` 이벤트가 간다).
 */
export function WorkspacePop({ hash }: { readonly hash: string }) {
  const ws = parseHash(hash).w;
  const panel = useFilePanel(ws, true, false);
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const rootRef = useRef<HTMLDivElement>(null);
  const [finder, setFinder] = useState(false);
  const [hideSel, setHideSel] = useState(0);

  // 창 제목: 작업 공간 이름
  useEffect(() => {
    if (ws === null) {
      document.title = '파일 · Dev Agent';
      return;
    }
    void api
      .workspaces()
      .then((d) => {
        const w = d.enabled ? d.workspaces.find((x) => x.id === ws) : undefined;
        document.title = `${w?.name ?? `작업 공간 #${ws}`} — 파일`;
      })
      .catch(() => {});
  }, [ws]);

  // 대화 창에서 연 파일
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEYS.wsPopOpen || e.newValue === null) {
        return;
      }
      let raw: unknown = null;
      try {
        raw = JSON.parse(e.newValue);
      } catch {
        return;
      }
      const d = readPopOpen(raw);
      if (d !== null && d.ws === ws) {
        panelRef.current.openFile(d.path, d.mode, d.turn);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [ws]);

  const sendQuote = (text: string, inline: boolean) => {
    if (ws === null) {
      return;
    }
    writeJson(KEYS.wsQuote, { ws, text, inline, at: Date.now() });
    toast('대화 창의 입력칸에 넣었습니다.', 'ok');
  };

  // 단축키: Ctrl+P 파일 찾기 · Esc 겹쳐 뜬 트리 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyP' || e.key.toLowerCase() === 'p') && ws !== null) {
        e.preventDefault();
        setFinder((f) => !f);
      } else if (e.key === 'Escape') {
        const s = panelRef.current.now();
        if (s.treeOpen && !s.treePin && s.file !== null) {
          panelRef.current.toggleTree(false);
        }
        setHideSel((n) => n + 1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [ws]);

  return (
    <div className="scr-workspace pop" ref={rootRef}>
      <main className="panel-card wmain files">
        {ws === null ? (
          <div className="fempty">
            <div>주소에 작업 공간이 없습니다(#w=번호&amp;pop=1).</div>
          </div>
        ) : (
          <FilePanel ws={ws} panel={panel} changed={NO_CHANGES} pop fmax={false} onMax={() => {}} onPop={() => {}} onClose={() => {}} onFind={() => setFinder(true)} />
        )}
      </main>
      {finder && ws !== null ? (
        <Finder
          ws={ws}
          mention={false}
          changed={NO_CHANGES}
          onClose={() => setFinder(false)}
          onPick={(path, insert) => {
            setFinder(false);
            if (insert) {
              sendQuote(`\`${path}\` `, true);
            } else {
              panel.openFile(path);
            }
          }}
        />
      ) : null}
      <SelAsk root={rootRef} enabled file={() => panel.now().file} onQuote={(q) => sendQuote(q, false)} hideSignal={hideSel} />
    </div>
  );
}
