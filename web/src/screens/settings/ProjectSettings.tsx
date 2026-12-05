import type { ProjectSettingsView } from '@api/settings.ts';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../../lib/api.ts';
import { Gear } from '../../ui/icons.tsx';
import { toast } from '../../ui/toast.tsx';
import { sectionHash } from './sections.ts';

type Values = { readonly devBranch?: string; readonly deployBranch?: string; readonly verifyCommand?: string; readonly mergeMethod?: string };

/**
 * 대상 프로젝트 한 개의 설정(주소 `#s=projects&p=<경로>`): 개발 브랜치 · 배포 브랜치 · 검사 명령 · 병합 방식.
 * 빈 칸으로 저장하면 그 값을 지운다(개발 = 기본 브랜치, 배포 = 자동, 검사 = .env·자동 감지). 병합 방식 auto 도 저장값을 지운다.
 * 개발 브랜치를 정하지 않았는데 develop·dev 가 있으면 「개발 브랜치로 쓰기」를 제안한다(업그레이드한 설치의 기존 프로젝트).
 * 진행 중인 세션은 시작할 때의 기준 브랜치를 그대로 쓴다.
 * 저장이 거부되면(없는 브랜치 등) 입력칸은 그대로 두고 지금 값만 다시 읽는다 — 고쳐서 다시 저장할 수 있게.
 */
export function ProjectSettings({ path, reload }: { readonly path: string; readonly reload: number }) {
  const [view, setView] = useState<ProjectSettingsView | null>(null);
  const [dev, setDev] = useState('');
  const [deploy, setDeploy] = useState('');
  const [cmd, setCmd] = useState('');
  /** 병합 방식(auto · merge · squash · rebase) */
  const [merge, setMerge] = useState('auto');
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const box = useRef<HTMLElement>(null);
  // 마지막 요청의 응답만 반영한다(늦게 온 이전 응답 버림). fill = 저장값으로 입력칸을 채움
  const load = useCallback(
    async (fill = true) => {
      const my = ++seq.current;
      let v: ProjectSettingsView;
      try {
        v = await api.projectSettings.get(path);
      } catch {
        return;
      }
      if (my !== seq.current) {
        return;
      }
      setView(v);
      if (fill) {
        setDev(v.saved.devBranch ?? '');
        setDeploy(v.saved.deployBranch ?? '');
        setCmd(v.saved.verifyCommand ?? '');
        setMerge(v.mergeMethod ?? 'auto'); // null 이 auto — 옛 서버·가짜 응답에 칸이 없어도 auto
      }
    },
    [path],
  );
  useEffect(() => {
    void load();
  }, [load, reload]);
  // 칩의 톱니로 열면 카드 아래에 생기므로 보이게 당긴다(좁은 화면에서 화면 밖에 열리지 않게)
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const save = async (values: Values) => {
    if (saving) {
      return;
    }
    setSaving(true);
    let ok = false;
    try {
      const r = await api.projectSettings.save(path, values);
      ok = r.ok;
      toast(r.result, r.ok ? 'ok' : 'err');
    } catch {
      toast('저장 실패', 'err');
    }
    setSaving(false);
    void load(ok);
  };

  const suggest = view?.suggestDev ?? null;
  return (
    <section className="card" id="projSettings" data-path={path} ref={box}>
      <h2>
        <span className="ic">
          <Gear />
        </span>
        <span className="pst">{path} 설정</span>
        <span className="sp" />
        <a className="more" href={`/settings${sectionHash('projects')}`}>
          닫기
        </a>
      </h2>
      {view?.error ? (
        <div className="hint pserr" id="psError">
          {view.error}
        </div>
      ) : null}
      <div className="psform">
        <label htmlFor="psDev">개발 브랜치</label>
        <input
          id="psDev"
          className="in"
          autoComplete="off"
          spellCheck={false}
          value={dev}
          placeholder={`비우면 기본 브랜치${view?.defaultBranch ? `(${view.defaultBranch})` : ''}`}
          onChange={(e) => setDev(e.target.value)}
        />
        <span className="hint">보통 작업이 갈라지고 Draft PR 을 올리는 곳 · 지금 {view?.devBranch ?? '—'}</span>
        <label htmlFor="psDeploy">배포 브랜치</label>
        <input
          id="psDeploy"
          className="in"
          autoComplete="off"
          spellCheck={false}
          value={deploy}
          placeholder="비우면 자동(기본 브랜치가 main·master 면 그것, 아니면 main → master → 기본 브랜치)"
          onChange={(e) => setDeploy(e.target.value)}
        />
        <span className="hint">hotfix 가 갈라지고 PR 을 올리는 곳 · 지금 {view?.deployBranch ?? '—'}</span>
        <label htmlFor="psVerify">검사 명령</label>
        <input
          id="psVerify"
          className="in mono"
          autoComplete="off"
          spellCheck={false}
          value={cmd}
          placeholder={view?.envVerifyCommand ? `비우면 .env: ${view.envVerifyCommand}` : '비우면 .env 의 ISSUE_VERIFY_COMMANDS 또는 빌드 도구 자동 감지'}
          onChange={(e) => setCmd(e.target.value)}
        />
        <span className="hint">검증 단계의 빌드 명령(예: ./gradlew test) · 한 줄 · 구성 묶음에는 싣지 않습니다</span>
        <label htmlFor="psMerge">병합 방식</label>
        <select id="psMerge" className="in" value={merge} onChange={(e) => setMerge(e.target.value)}>
          <option value="auto">자동(저장소가 허용하는 것 중 merge → squash → rebase)</option>
          <option value="merge">merge 커밋</option>
          <option value="squash">squash</option>
          <option value="rebase">rebase</option>
        </select>
        <span className="hint">PR 뒤 자동화에서 「병합」할 때 · 저장소가 막아 둔 방식이면 병합이 거부됩니다(405) · 구성 묶음에 실립니다</span>
      </div>
      {suggest !== null ? (
        <div className="hint" id="psSuggest">
          {suggest} 이 있습니다{' '}
          <button type="button" className="btn sm" id="psUseDev" disabled={saving} onClick={() => void save({ devBranch: suggest })}>
            개발 브랜치로 쓰기
          </button>
        </div>
      ) : null}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn"
          id="psSave"
          disabled={saving || view === null}
          onClick={() => void save({ devBranch: dev, deployBranch: deploy, verifyCommand: cmd, mergeMethod: merge })}
        >
          저장
        </button>
      </div>
    </section>
  );
}
