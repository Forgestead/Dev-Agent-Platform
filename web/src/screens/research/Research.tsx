import type { IssueEventView } from '@api/common.ts';
import type { ResearchOverview, RoutineView } from '@api/lists.ts';
import { RESEARCH_EVENT_BASE, type ResearchJobView } from '@api/research.ts';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { api } from '../../lib/api.ts';
import { useEvery } from '../../lib/awake.tsx';
import { useRefresh } from '../../lib/changes.ts';
import { KEYS, readJson, writeJson } from '../../lib/storage.ts';
import { useAgentStream } from '../../lib/stream.ts';
import type { ScreenProps } from '../../shell/react-screens.tsx';
import { shell } from '../../shell/shell.ts';
import { Search } from '../../ui/icons.tsx';
import { SplitBody } from '../../ui/SplitBody.tsx';
import { toast } from '../../ui/toast.tsx';
import { useAsk } from './ask-state.ts';
import { AskForm } from './AskForm.tsx';
import { Detail, type DetailActions } from './Detail.tsx';
import { IssueDialog } from './IssueDialog.tsx';
import { RoutineList, ThreadList } from './Lists.tsx';
import './research.css';
import { addEvent, hashId, issuedMap, issueProjects, mergeThread, STATE_KO, type ThreadData, workspaceDraft } from './view.ts';

/**
 * 리서치 화면(옛 `research.html`): 왼쪽 새 질문 폼 · 루틴 · 스레드 목록, 오른쪽 고른 스레드(결과 · 활동 로그).
 * 주소 `#r=<질의 id>` 가 고른 스레드다(어느 항목 id 여도 그 스레드). 처음에는 목록을 받은 뒤 주소의 스레드(목록에 없으면 맨 위)를 고른다.
 *
 * - 목록 15초·루틴 60초마다(가려지면 쉰다). 고른 스레드는 목록의 상태·고친 시각이 바뀌었을 때만 다시 읽는다(이벤트는 `afterId` 증분).
 * - 실시간 이벤트(SSE)는 보이는 동안만 받는다: 고른 스레드의 것은 활동 로그에 붙이고, 상태가 바뀌면 다시 읽고 토스트,
 *   다른 리서치의 상태 변화는 목록만 다시 읽는다. 다시 연결되면(다시 보일 때 포함) 놓친 것을 읽는다.
 * - 대상 프로젝트는 처음 한 번 + 다시 보일 때·변경 신호 때 다시 읽는다(T-034, `ask-state.ts`).
 */
const SCREEN = 'research';
const OVERVIEW_LIMIT = 100;
const THREAD_EVENT_LIMIT = 3000;
/** 상태 이벤트 뒤 다시 읽기까지(서버가 기록을 마칠 틈) */
const RELOAD_DELAY_MS = 400;

const lastOf = (d: ThreadData) => d.items[d.items.length - 1];

/** 결과 문서를 작업 공간 입력칸에 넘겨준다(localStorage `ws.draft` — 작업 공간 화면이 넣고, 보내는 것은 사용자). */
function toWorkspace(j: ResearchJobView): void {
  if (!j.resultMd) {
    return;
  }
  try {
    localStorage.setItem(KEYS.wsDraft, JSON.stringify({ text: workspaceDraft(j), from: `리서치 #${j.id}`, at: Date.now() }));
  } catch {
    toast('넘겨줄 글을 저장하지 못했습니다', 'err');
    return;
  }
  shell.go('/workspace');
}

export function Research({ hash }: ScreenProps) {
  const ask = useAsk();
  const [overview, setOverview] = useState<ResearchOverview | null>(null);
  const ovRef = useRef<ResearchOverview | null>(null);
  const [routines, setRoutines] = useState<readonly RoutineView[]>([]);
  const [selRoot, setSelRoot] = useState<number | null>(null);
  const selRef = useRef<number | null>(null);
  const [data, setData] = useState<ThreadData | null>(null);
  const dataRef = useRef<ThreadData | null>(null);
  const [issued, setIssued] = useState(() => issuedMap(readJson<unknown>(KEYS.researchIssued)));
  const [reg, setReg] = useState<ResearchJobView | null>(null);
  const hashRef = useRef(hash);
  hashRef.current = hash;
  // 스레드 바꿔 끼우기: 옛 내용을 둔 채 흐리게(swap-out), 새 내용이 오면 목록에서 움직인 방향으로 밀어 넣는다(swap-in)
  const detailRef = useRef<HTMLDivElement>(null);
  const swapDir = useRef(0);
  const [swapN, setSwapN] = useState(0);
  const connected = useRef(false);

  const putData = (d: ThreadData) => {
    dataRef.current = d;
    setData(d);
  };

  const loadThread = async (full: boolean) => {
    const id = selRef.current;
    if (id === null) {
      return;
    }
    const prev = dataRef.current;
    const after = full || prev === null || prev.id !== id ? 0 : prev.lastEventId;
    let d;
    try {
      d = await api.research.thread(id, after, THREAD_EVENT_LIMIT);
    } catch {
      d = null;
    }
    if (d === null) {
      detailRef.current?.classList.remove('swap-out');
      return;
    }
    if (id !== selRef.current) {
      return;
    }
    putData(mergeThread(dataRef.current, id, d, after === 0));
    if (swapDir.current !== 0) {
      setSwapN((n) => n + 1);
    }
  };

  const selectThread = (id: number) => {
    if (selRef.current !== id) {
      const threads = ovRef.current?.threads ?? [];
      const from = threads.findIndex((t) => t.id === selRef.current);
      const to = threads.findIndex((t) => t.id === id);
      swapDir.current = from >= 0 && to >= 0 && to < from ? -1 : 1;
      const el = detailRef.current;
      if (selRef.current !== null && el !== null) {
        el.classList.remove('swap-in');
        el.classList.add('swap-out');
      }
      selRef.current = id;
      setSelRoot(id);
      shell.setHash(SCREEN, `#r=${id}`);
    }
    void loadThread(true);
  };

  useLayoutEffect(() => {
    const el = detailRef.current;
    if (swapN === 0 || el === null) {
      return;
    }
    el.classList.remove('swap-out', 'swap-in');
    el.style.setProperty('--dy', swapDir.current < 0 ? '-12px' : '12px');
    void el.offsetWidth; // 같은 애니메이션을 다시 시작시키기 위한 강제 재계산
    el.classList.add('swap-in');
    swapDir.current = 0;
  }, [swapN]);

  const loadOverview = async () => {
    let d: ResearchOverview;
    try {
      d = await api.research.overview(OVERVIEW_LIMIT);
    } catch {
      return;
    }
    ovRef.current = d;
    setOverview(d);
    const threads = d.threads ?? [];
    if (selRef.current === null) {
      const first = threads[0];
      if (first !== undefined) {
        const h = hashId(hashRef.current);
        selectThread(h !== null && threads.some((t) => t.id === h) ? h : first.id);
      }
      return;
    }
    const t = threads.find((x) => x.id === selRef.current);
    const th = dataRef.current;
    const last = th !== null && th.id === selRef.current ? lastOf(th) : undefined;
    if (t !== undefined && last !== undefined && (t.state !== last.state || t.updatedAt !== last.updatedAt)) {
      void loadThread(false);
    }
  };

  const loadRoutines = async () => {
    try {
      setRoutines((await api.routines.list()).routines ?? []);
    } catch {
      // 다음 주기에 다시
    }
  };

  useEffect(() => {
    void ask.loadOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번
  }, []);
  useRefresh(['projects'], ask.refreshProjects);
  useEvery(loadOverview, 15_000);
  useEvery(loadRoutines, 60_000);

  // 주소의 #r= 가 바뀌면(알림 링크·뒤로 가기) 그 스레드로. 처음에는 목록을 받은 뒤 고른다(loadOverview)
  useEffect(() => {
    if (ovRef.current === null) {
      return;
    }
    const h = hashId(hash);
    if (h !== null && h !== selRef.current) {
      selectThread(h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소가 바뀔 때만
  }, [hash]);

  const onEvent = (e: IssueEventView) => {
    if (e.sessionId < RESEARCH_EVENT_BASE) {
      return; // 이슈 세션의 이벤트
    }
    const th = dataRef.current;
    if (th !== null && th.id === selRef.current && th.eventIds.includes(e.sessionId)) {
      const next = addEvent(th, e);
      if (next !== th) {
        putData(next);
      }
      if (e.kind === 'STATE' || e.kind === 'ERROR') {
        setTimeout(() => {
          void loadOverview();
          void loadThread(false);
        }, RELOAD_DELAY_MS);
      }
      if (e.kind === 'STATE') {
        toast(`#${e.sessionId - RESEARCH_EVENT_BASE} · ${STATE_KO[e.detail ?? ''] ?? e.message ?? ''}`, e.detail === 'FAILED' ? 'err' : e.detail === 'DONE' ? 'ok' : '');
      }
    } else if (e.kind === 'STATE' && e.sessionId < 2 * RESEARCH_EVENT_BASE) {
      // 다른 리서치의 변화만(플랫폼 관리·작업 공간은 20억 이상)
      setTimeout(() => void loadOverview(), RELOAD_DELAY_MS);
    }
  };
  // 다시 연결되면(다시 보일 때 포함) 끊긴 동안 놓친 것을 읽는다. 처음 연결은 처음 읽기와 겹치므로 건너뛴다
  const onOpen = () => {
    if (connected.current) {
      void loadOverview();
      void loadThread(false);
    }
    connected.current = true;
  };
  useAgentStream(SCREEN, onEvent, onOpen);

  // 본문의 버튼이 부르는 것: 항목을 다시 그리지 않게 한 번 만든 함수가 지금의 함수를 부른다
  const actionsRef = useRef({ loadOverview, loadThread });
  actionsRef.current = { loadOverview, loadThread };
  const actions: DetailActions = useMemo(
    () => ({
      afterSubmit: async () => {
        await actionsRef.current.loadOverview();
        void actionsRef.current.loadThread(true);
      },
      afterAbort: () =>
        setTimeout(() => {
          void actionsRef.current.loadOverview();
          void actionsRef.current.loadThread(true);
        }, 600),
      onRegister: (j) => setReg(j),
      onWorkspace: toWorkspace,
    }),
    [],
  );

  const onRegistered = (jobId: number, url: string) => {
    const next = { ...issuedMap(readJson<unknown>(KEYS.researchIssued)), [String(jobId)]: url };
    writeJson(KEYS.researchIssued, next);
    setIssued(next);
  };

  const limited = overview?.limited === true;
  return (
    <SplitBody storageKey={SCREEN} def={360} className="scr-research">
      <aside className="panel-card sidebar">
        <AskForm
          ask={ask}
          routines={routines}
          limitText={limited ? `⚠ Claude 사용량 한도 — 리셋(${overview?.limitUntil || '?'}) 뒤 대기열이 자동으로 시작됩니다.` : null}
          onSubmitted={async (rootId) => {
            await loadOverview();
            selectThread(rootId);
          }}
          reloadRoutines={() => void loadRoutines()}
        />
        <RoutineList
          routines={routines}
          onEdit={ask.openRoutine}
          onOpenJob={selectThread}
          reload={() => void loadRoutines()}
          onRan={async (jobId) => {
            await loadOverview();
            selectThread(jobId);
          }}
        />
        <ThreadList overview={overview} selected={selRoot} onSelect={selectThread} />
      </aside>
      <main className="panel-card content" id="main">
        {data === null ? (
          <div className="empty" id="noSel">
            <div className="art" id="icEmpty">
              <Search size={30} />
            </div>
            <h3>스레드를 선택하거나 새 질문을 올리세요</h3>
            <p>왼쪽에서 질문을 쓰고 대상 프로젝트를 고르면, 에이전트가 소스를 훑어 마크다운 문서로 정리합니다. 결과 아래에서 이어서 질문할 수 있습니다(같은 세션 재사용).</p>
          </div>
        ) : (
          <div id="detail" ref={detailRef}>
            <Detail data={data} ready={data.id === selRoot} overview={overview} issued={issued} actions={actions} />
          </div>
        )}
      </main>
      <IssueDialog
        job={reg}
        projects={issueProjects(data?.items[0]?.projects)}
        issuedUrl={reg !== null ? issued[String(reg.id)] : undefined}
        onClose={() => setReg(null)}
        onRegistered={onRegistered}
      />
    </SplitBody>
  );
}
