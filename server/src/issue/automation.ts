import type { Settings } from '../setting/settings.ts';

/**
 * PR 전 두 확인의 자동 통과(설정 → 이슈 자동화). `bot_setting` 에만 둔다 — `.env` 키는 없다.
 * 값이 'true' 일 때만 켜짐이다. 없거나 다른 글이면 꺼짐이라, 업그레이드한 설치는 지금처럼 매번 확인을 기다린다.
 * 판정할 때마다 읽는다(저장하면 다음 판정부터).
 */
export const KEY_AUTO_DESIGN = 'issue_auto_design';
export const KEY_AUTO_REVIEW = 'issue_auto_review';

export interface IssueAutomation {
  /** 설계 확인 자동: `## 확인 필요` 가 비었거나 「없음」인 설계안은 묻지 않고 수정한다(hotfix·재설계 제외). */
  autoDesign(): boolean;
  /** 리뷰 확인 자동: 봇 검사 OK + 독립 리뷰어 PASS 면 묻지 않고 커밋·푸시·Draft PR. */
  autoReview(): boolean;
  setAutoDesign(on: boolean): void;
  setAutoReview(on: boolean): void;
}

export function issueAutomation(settings: Pick<Settings, 'get' | 'set'>): IssueAutomation {
  const on = (key: string) => (settings.get(key) ?? '').trim().toLowerCase() === 'true';
  return {
    autoDesign: () => on(KEY_AUTO_DESIGN),
    autoReview: () => on(KEY_AUTO_REVIEW),
    setAutoDesign: (v) => settings.set(KEY_AUTO_DESIGN, String(v)),
    setAutoReview: (v) => settings.set(KEY_AUTO_REVIEW, String(v)),
  };
}
