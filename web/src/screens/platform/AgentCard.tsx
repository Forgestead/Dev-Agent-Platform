import type { AgentModels, AgentModelsInfo, ProjectListItem } from '@api/settings.ts';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../../lib/api.ts';
import { changed, useRefresh } from '../../lib/changes.ts';
import { Agent, Arrow, Plus, X } from '../../ui/icons.tsx';
import { toast } from '../../ui/toast.tsx';
import { RepoDialog } from './RepoDialog.tsx';

/**
 * 에이전트 설정 카드: 단계별 모델·노력(저장 버튼), 서브·팀 에이전트 허용(바로 저장), 대상 프로젝트(칩·추가·빼기·「GitHub에서 고르기」).
 * 대상 프로젝트는 다른 화면(에이전트 「이슈 목록」 시작·구성 묶음)에서도 바뀌므로 다시 보일 때·변경 신호(`projects`)에 칩 목록만 다시 읽는다.
 */
const STAGES: readonly { readonly key: 'design' | 'dev' | 'verify'; readonly label: string; readonly sub: string }[] = [
  { key: 'design', label: '기획', sub: '분석·설계' },
  { key: 'dev', label: '개발', sub: '코드 수정' },
  { key: 'verify', label: '테스트', sub: '독립 리뷰어' },
];

const pick = (d: AgentModelsInfo): AgentModels => ({
  designModel: d.designModel,
  designEffort: d.designEffort,
  devModel: d.devModel,
  devEffort: d.devEffort,
  verifyModel: d.verifyModel,
  verifyEffort: d.verifyEffort,
});

export function AgentCard({ reload }: { readonly reload: number }) {
  return (
    <section className="card">
      <h2>
        <span className="ic">
          <Agent />
        </span>
        에이전트 설정<span className="sp" />
        <a className="more" href="/agent">
          대시보드 열기 <Arrow />
        </a>
      </h2>
      <Models reload={reload} />
      <Projects reload={reload} />
    </section>
  );
}

function Models({ reload }: { readonly reload: number }) {
  const [info, setInfo] = useState<AgentModelsInfo | null>(null);
  const [edit, setEdit] = useState<AgentModels | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    let d: AgentModelsInfo;
    try {
      d = await api.agentModels();
    } catch {
      return;
    }
    setInfo(d);
    setEdit(pick(d));
  }, []);
  useEffect(() => {
    void load();
  }, [load, reload]);

  const save = async () => {
    if (edit === null) {
      return;
    }
    setSaving(true);
    try {
      const r = await api.saveAgentModels(edit);
      toast(r.result, /저장했습니다/.test(r.result) ? 'ok' : 'err');
    } catch {
      toast('저장 실패', 'err');
    }
    setSaving(false);
    void load();
  };
  const toggle = async (which: 'subagents' | 'teams', on: boolean) => {
    try {
      const r = which === 'subagents' ? await api.setSubagents(on) : await api.setTeams(on);
      toast(r.result, on ? 'warn' : 'ok');
    } catch {
      toast('저장 실패', 'err');
    }
    // 편집 중인 모델 선택은 두고 켜짐 상태만 다시 읽는다
    try {
      const d = await api.agentModels();
      setInfo(d);
    } catch {
      // 다음 조회에서
    }
  };

  const hint =
    info === null
      ? ''
      : `기획 ${info.designModel}/${info.designEffort} · 개발 ${info.devModel}/${info.devEffort} · 테스트 ${info.verifyModel}/${info.verifyEffort} · 사용 불가 시 ${info.fallback || 'opus'} 대체`;
  return (
    <>
      <div className="sec" style={{ margin: '2px 0 6px' }}>
        <span>모델</span>
        <span className="hint" id="modelHint">
          {hint}
        </span>
      </div>
      <div className="models">
        {STAGES.map((s) => {
          const mk = `${s.key}Model` as const;
          const ek = `${s.key}Effort` as const;
          return (
            <div key={s.key} className="mrow">
              <span className="ml">
                {s.label} <small>{s.sub}</small>
              </span>
              <select className="in sel" id={mk} value={edit?.[mk] ?? ''} onChange={(e) => edit !== null && setEdit({ ...edit, [mk]: e.target.value })}>
                {(info?.models ?? []).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <select className="in sel" id={ek} value={edit?.[ek] ?? ''} onChange={(e) => edit !== null && setEdit({ ...edit, [ek]: e.target.value })}>
                {(info?.efforts ?? []).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <label
            className="hint"
            style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
            title="켜면 Claude 가 서브 에이전트(Agent/Task)를 병렬로 띄울 수 있습니다. 빠르지만 토큰을 몇 배로 씁니다. 끄면 도구를 금지."
          >
            <input type="checkbox" id="subagentsChk" checked={info?.subagents ?? false} onChange={(e) => void toggle('subagents', e.target.checked)} /> 서브 에이전트 허용{' '}
            <small>(토큰 多)</small>
          </label>
          <label
            className="hint"
            style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
            title="Claude Code 실험 기능(CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS). 켜면 팀원 세션을 만들어 메시지로 협업할 수 있습니다(토큰 급증). 끄면 자식 프로세스에서 플래그를 0 으로 덮고 팀 메시지 도구를 금지. 서브 에이전트와 별개."
          >
            <input type="checkbox" id="teamsChk" checked={info?.teams ?? false} onChange={(e) => void toggle('teams', e.target.checked)} /> 팀 에이전트 허용 <small>(토큰 多)</small>
          </label>
          <button type="button" className="btn" id="modelSaveBtn" disabled={saving || edit === null} onClick={() => void save()}>
            저장
          </button>
        </div>
      </div>
    </>
  );
}

function Projects({ reload }: { readonly reload: number }) {
  const [list, setList] = useState<readonly ProjectListItem[] | null>(null);
  const [input, setInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const seq = useRef(0);
  // 마지막 요청의 응답만 반영한다(늦게 온 이전 응답 버림). 오류·형식이 다르면 이전 칩을 그대로 둔다
  const load = useCallback(async () => {
    const my = ++seq.current;
    let d;
    try {
      d = await api.projects.list();
    } catch {
      return;
    }
    if (my !== seq.current || !Array.isArray(d.projects)) {
      return;
    }
    setList(d.projects);
  }, []);
  useEffect(() => {
    void load();
  }, [load, reload]);
  useRefresh(['projects'], load);

  const add = async () => {
    const t = input.trim();
    if (t === '' || adding) {
      return;
    }
    setAdding(true);
    try {
      const r = await api.projects.add(t);
      const ok = /추가했습니다/.test(r.result);
      toast(r.result, ok ? 'ok' : 'err');
      if (ok) {
        setInput('');
        changed('projects'); // 이 화면도 이 신호로 다시 읽는다
      } else {
        void load();
      }
    } catch {
      toast('추가 실패', 'err');
      void load(); // 서버는 넣었는데 응답만 잃었을 수 있다
    }
    setAdding(false);
  };
  const remove = async (path: string) => {
    if (!confirm(`${path} 를 대상 프로젝트에서 뺄까요? (진행 중인 세션은 유지됩니다)`)) {
      return;
    }
    try {
      const r = await api.projects.remove(path);
      const ok = /뺐습니다/.test(r.result);
      toast(r.result, ok ? 'ok' : 'err');
      if (ok) {
        changed('projects');
        return;
      }
    } catch {
      toast('삭제 실패', 'err');
    }
    void load();
  };

  return (
    <>
      <div className="sec proj-sec" style={{ margin: '14px 0 6px' }}>
        <span>대상 프로젝트</span>
        <span className="n" id="projCount">
          {list?.length ?? 0}
        </span>
        <span className="sp" />
        <button type="button" className="btn sm" id="repoOpenBtn" title="토큰이 접근할 수 있는 내 GitHub 저장소 목록에서 체크로 고릅니다" onClick={() => setPicking(true)}>
          GitHub에서 고르기
        </button>
      </div>
      <div id="projList" className="chips" style={{ marginBottom: 8 }}>
        {list === null ? null : list.length === 0 ? (
          <div className="md-empty">대상 프로젝트가 없습니다. 아래에서 추가하세요.</div>
        ) : (
          list.map((p) => {
            const err = 'error' in p;
            return (
              <span key={p.path} className={`chip ${err ? 'err' : 'ok'}`} title={err ? p.error : `id ${p.id} · ${p.defaultBranch || ''}`}>
                <span className="dot" />
                {!err && p.webUrl ? (
                  <a href={p.webUrl} target="_blank" rel="noopener" style={{ color: 'inherit', textDecoration: 'none' }}>
                    {p.path}
                  </a>
                ) : (
                  p.path
                )}
                <button type="button" className="x" title="목록에서 빼기" onClick={() => void remove(p.path)}>
                  <X />
                </button>
              </span>
            );
          })
        )}
      </div>
      <div className="toolbar">
        <div className="field has-ico">
          <span className="ico">
            <Plus />
          </span>
          <input
            id="projIn"
            placeholder="추가: owner/repo"
            autoComplete="off"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                void add();
              }
            }}
          />
        </div>
        <button type="button" className="btn" id="projAddBtn" disabled={adding} onClick={() => void add()}>
          추가
        </button>
      </div>
      <div className="hint">
        라벨 <code>ai-fix</code> 스캔과 수동 시작은 이 목록의 프로젝트에서만 됩니다. 변경은 저장 즉시 반영되며 재시작이 필요 없습니다. 빼도 진행 중인 세션은 끝까지 갑니다.
      </div>
      <RepoDialog open={picking} onClose={() => setPicking(false)} />
    </>
  );
}
