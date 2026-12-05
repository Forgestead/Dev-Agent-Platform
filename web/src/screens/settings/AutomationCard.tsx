import type { IssueAutomationView } from '@api/settings.ts';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../../lib/api.ts';
import { useOnShow } from '../../lib/changes.ts';
import { Gear } from '../../ui/icons.tsx';
import { toast } from '../../ui/toast.tsx';

/**
 * 리뷰 확인 자동이 돌지 않는 설치의 안내(PASS 판정이 생기지 않는다). 둘 다 켜져 있으면 null.
 * 검증 단계가 꺼져 있으면 리뷰어도 돌지 않으므로 검증 쪽만 알린다.
 */
export function reviewNote(info: IssueAutomationView): string | null {
  if (!info.verifyEnabled) {
    return '검증 단계가 꺼져 있어(ISSUE_VERIFY_ENABLED) PASS 판정이 생기지 않습니다 — 리뷰 확인 자동은 돌지 않습니다.';
  }
  if (!info.reviewerEnabled) {
    return '독립 리뷰어가 꺼져 있어(ISSUE_VERIFY_REVIEWER) PASS 판정이 생기지 않습니다 — 리뷰 확인 자동은 돌지 않습니다.';
  }
  return null;
}

/**
 * 「이슈 자동화」 구획: Draft PR 을 올리기 전의 두 확인(설계·리뷰)을 조건이 맞을 때 묻지 않고 넘긴다(바로 저장, 기본 꺼짐).
 * 검증이나 독립 리뷰어가 꺼진 설치는 PASS 판정이 생기지 않아 리뷰 확인 자동이 돌지 않는다고 알린다.
 * 다른 브라우저 탭에서 바꿨을 수 있으니 다시 보일 때 다시 읽는다.
 */
export function AutomationCard({ reload }: { readonly reload: number }) {
  const [info, setInfo] = useState<IssueAutomationView | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  // 마지막 요청의 응답만 반영한다 — 다시 보일 때의 조회와 바꾼 뒤의 조회가 겹쳐도 늦게 온 옛 응답이 방금 바꾼 상태를 덮지 않게
  const load = useCallback(async () => {
    const my = ++seq.current;
    let v: IssueAutomationView;
    try {
      v = await api.issueAutomation();
    } catch {
      return; // 다시 보일 때·다음 저장 뒤에 다시 읽는다
    }
    if (my === seq.current) {
      setInfo(v);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, reload]);
  useOnShow(load);

  const toggle = async (which: 'design' | 'review', on: boolean) => {
    if (busy) {
      return;
    }
    setBusy(true);
    seq.current += 1; // 바꾸기 전에 나간 조회의 응답은 버린다
    try {
      const r = await api.setIssueAutomation(which, on);
      toast(r.result, on ? 'warn' : 'ok');
    } catch {
      toast('저장 실패', 'err');
    }
    setBusy(false);
    void load();
  };

  const note = info === null ? null : reviewNote(info);
  return (
    <section className="card" id="autoCard">
      <h2>
        <span className="ic">
          <Gear />
        </span>
        이슈 자동화<span className="sp" />
      </h2>
      <div className="hint">
        Draft PR 을 올리기 전의 두 확인을 조건이 맞을 때 묻지 않고 넘깁니다. 기본은 둘 다 꺼짐 — 꺼 두면 지금처럼 매번 확인을 기다립니다. 저장하면 다음 판정부터 적용됩니다.
      </div>
      <label className="autoRow">
        <input
          type="checkbox"
          id="autoDesignChk"
          checked={info?.autoDesign ?? false}
          disabled={info === null || busy}
          onChange={(e) => void toggle('design', e.target.checked)}
        />
        설계 확인 자동
        <small className="hint">설계안의 「## 확인 필요」가 「없음」일 때만 · hotfix 와 피드백으로 고친 설계는 늘 확인</small>
      </label>
      <label className="autoRow">
        <input
          type="checkbox"
          id="autoReviewChk"
          checked={info?.autoReview ?? false}
          disabled={info === null || busy}
          onChange={(e) => void toggle('review', e.target.checked)}
        />
        리뷰 확인 자동
        <small className="hint">
          봇 검사가 하나라도 실제로 돌아 통과 + 독립 리뷰어 PASS 일 때만 커밋·푸시·Draft PR · 검사를 모두 건너뛰면 확인 — 빌드를 찾지 못하는 프로젝트는 대상 프로젝트의 「검사 명령」을 정해 두세요
        </small>
      </label>
      {note === null ? null : (
        <div className="hint autoNote" id="autoReviewNote">
          {note}
        </div>
      )}
    </section>
  );
}
