import type { IssueEventView } from '@api/common.ts';
import { memo, useState } from 'react';

import { api } from '../../lib/api.ts';
import { useNow } from '../../lib/awake.tsx';
import { dur, fmt, hhmm } from '../../lib/format.ts';
import { hasDetail } from '../research/view.ts';
import { HIDDEN_TL, subagentList } from './view.ts';

/**
 * 「타임라인」(상태·Claude 실행·git·오류 같은 굵직한 이벤트 — 도구 호출·결과·중간 글은 활동 로그에만)과
 * 「서브 에이전트」(Agent/Task 도구로 띄운 하위 세션의 현황) 탭. 줄을 누르면 본문을 펼친다 — 목록에는 본문이 없으므로
 * 처음 펼칠 때 `GET /api/agent/events/:id` 로 읽는다(실시간으로 온 이벤트는 본문이 함께 온다).
 */

/** 펼친 줄과 따로 읽은 본문(null = 읽는 중) */
function useEventDetails() {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const [details, setDetails] = useState<ReadonlyMap<number, string | null>>(new Map());
  const toggle = (id: number, known: string | null) => {
    const next = new Set(open);
    if (next.delete(id)) {
      setOpen(next);
      return;
    }
    next.add(id);
    setOpen(next);
    if (details.has(id) || (known !== null && known !== '')) {
      return;
    }
    setDetails((m) => new Map(m).set(id, null));
    api
      .agentEvent(id)
      .then((full) => setDetails((m) => new Map(m).set(id, full?.detail || '(본문 없음)')))
      .catch(() => setDetails((m) => new Map(m).set(id, '(조회 실패)')));
  };
  /** 보일 본문: 이벤트에 실린 것 → 따로 읽은 것 → 읽는 중 */
  const body = (id: number, known: string | null) => (known !== null && known !== '' ? known : (details.get(id) ?? '불러오는 중…'));
  return { open, toggle, body };
}

export const Timeline = memo(function Timeline({ events }: { readonly events: readonly IssueEventView[] }) {
  const d = useEventDetails();
  const list = events.filter((e) => !HIDDEN_TL.has(e.kind));
  return (
    <div className="tl" id="tl">
      {list.length === 0 ? (
        <div className="md-empty">이벤트가 없습니다.</div>
      ) : (
        list.map((e) => {
          const has = hasDetail(e);
          return (
            <div
              key={e.id || `${e.createdAt}:${e.message}`}
              className={`ev k-${e.kind} ${has ? 'has' : ''}`}
              data-id={e.id}
              onClick={(ev) => {
                // 펼친 본문 안을 누르면(글 고르기) 접지 않는다
                if (has && !(ev.target instanceof Element && ev.target.closest('.det2'))) {
                  d.toggle(e.id, e.detail);
                }
              }}
            >
              <span className="t">{fmt(e.createdAt)}</span>
              <span className="m">
                <span className="kd">{e.kind}</span>
                {e.message ?? ''}
              </span>
              {has ? <div className={`det2 ${d.open.has(e.id) ? 'open' : ''}`}>{d.open.has(e.id) ? d.body(e.id, e.detail) : ''}</div> : null}
            </div>
          );
        })
      )}
    </div>
  );
});

const SUB_KO: Readonly<Record<string, string>> = { run: '실행 중', done: '완료', err: '오류', lost: '종료(결과 미기록)' };

export const Subagents = memo(function Subagents({ events, alive }: { readonly events: readonly IssueEventView[]; readonly alive: boolean }) {
  const d = useEventDetails();
  const now = useNow(5000, alive);
  const list = subagentList(events, alive, now);
  if (list.length === 0) {
    return (
      <div className="subs" id="subs">
        <div className="md-empty">이 세션은 서브 에이전트를 띄우지 않았습니다.</div>
      </div>
    );
  }
  const msgs = events.filter((e) => e.kind === 'TOOL' && /^SendMessage\s/.test(e.message ?? '')).length;
  const known = (id: number) => events.find((e) => e.id === id)?.detail ?? null;
  return (
    <div className="subs" id="subs">
      {list.map((x) => (
        <div key={x.id || `${x.at}:${x.desc}`} className="sub">
          <div className={`si ${x.status}`} onClick={() => d.toggle(x.detailId, known(x.detailId))} title="클릭: 결과/프롬프트 보기">
            <span className="st" />
            <div className="d">
              {x.desc || '(설명 없음)'}
              <small>
                {SUB_KO[x.status]}
                {x.summary ? ` · ${x.summary}` : ''}
              </small>
            </div>
            <span className="t">{hhmm(x.at)}</span>
            <span className="el">{x.status === 'lost' ? '—' : dur(x.sec * 1000)}</span>
          </div>
          {d.open.has(x.detailId) ? <pre className="sd">{d.body(x.detailId, known(x.detailId))}</pre> : null}
        </div>
      ))}
      <div className="note">
        서브 에이전트 {list.length}개{msgs ? ` · 팀 메시지 ${msgs}회` : ''}. 각 서브 에이전트는 자기 맥락으로 돌아 토큰을 병렬로 쓰며, 그 안의 도구 호출은 이 로그에 나오지 않습니다(부모가 받은
        결과만 기록). 플랫폼 탭 「에이전트 설정」의 「서브 에이전트 허용」을 끄면 다음 실행부터 Agent/Task 도구가 금지됩니다.
      </div>
    </div>
  );
});
