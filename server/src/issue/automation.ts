import type { Settings } from '../setting/settings.ts';

/**
 * 이슈 자동화(설정 → 이슈 자동화). `bot_setting` 에만 둔다 — `.env` 키는 없고 기본값은 이 파일에 있다(§6-3).
 * 판정할 때마다 읽는다(저장하면 다음 판정부터).
 *
 * - PR 전 두 확인의 자동 통과: 값이 'true' 일 때만 켜짐이다. 없거나 다른 글이면 꺼짐이라, 업그레이드한 설치는 지금처럼 매번 확인을 기다린다.
 * - PR 뒤 자동화(3.5.0): 켜면 PR 을 올린 뒤 끝내지 않고 CI 를 지켜본다(실패하면 고쳐 푸시, 통과하면 병합 대기). 기본 꺼짐이라
 *   업그레이드한 설치는 지금처럼 Draft PR 을 올리고 끝낸다. CI 대기 상한·CI 수정 반복 상한·병합 뒤 브랜치 지우기가 함께 있다.
 */
export const KEY_AUTO_DESIGN = 'issue_auto_design';
export const KEY_AUTO_REVIEW = 'issue_auto_review';
export const KEY_PR_AUTOMATION = 'issue_pr_automation';
export const KEY_CI_TIMEOUT_MIN = 'issue_ci_timeout_min';
export const KEY_CI_FIX_MAX = 'issue_ci_fix_max';
export const KEY_DELETE_BRANCH = 'issue_delete_branch';

/** CI 대기 상한(분): 기본·최소·최대(정한 것 (ab)). */
export const CI_TIMEOUT_MIN = { def: 60, min: 5, max: 1440 } as const;
/** CI 수정 반복 상한(회): 0 이면 CI 실패는 늘 사람에게 간다. */
export const CI_FIX_MAX = { def: 2, min: 0, max: 10 } as const;

interface Range {
  readonly def: number;
  readonly min: number;
  readonly max: number;
}

export interface IssueAutomation {
  /** 설계 확인 자동: `## 확인 필요` 가 비었거나 「없음」인 설계안은 묻지 않고 수정한다(hotfix·재설계 제외). */
  autoDesign(): boolean;
  /** 리뷰 확인 자동: 봇 검사 OK + 독립 리뷰어 PASS 면 묻지 않고 커밋·푸시·Draft PR. */
  autoReview(): boolean;
  setAutoDesign(on: boolean): void;
  setAutoReview(on: boolean): void;
  /** PR 뒤 자동화(기본 꺼짐): PR 을 올린 뒤 CI 를 지켜보고, 실패하면 고쳐 푸시하고, 통과하면 병합 대기로 간다. */
  prAutomation(): boolean;
  setPrAutomation(on: boolean): void;
  /** CI 대기 상한(분, 5~1440, 기본 60). 넘으면 병합 대기로 사람에게 간다. */
  ciTimeoutMin(): number;
  /** 범위 밖·정수가 아니면 저장하지 않고 false. */
  setCiTimeoutMin(n: number): boolean;
  /** CI 수정 반복 상한(회, 0~10, 기본 2). */
  ciFixMax(): number;
  /** 범위 밖·정수가 아니면 저장하지 않고 false. */
  setCiFixMax(n: number): boolean;
  /** 병합 뒤 PR 브랜치 지우기(기본 켬). */
  deleteBranch(): boolean;
  setDeleteBranch(on: boolean): void;
}

export function issueAutomation(settings: Pick<Settings, 'get' | 'set'>): IssueAutomation {
  const raw = (key: string): string => (settings.get(key) ?? '').trim();
  const on = (key: string) => raw(key).toLowerCase() === 'true';
  /** 비었으면 기본값, 아니면 'true' 일 때만 켬. */
  const flag = (key: string, def: boolean): boolean => {
    const v = raw(key).toLowerCase();
    return v === '' ? def : v === 'true';
  };
  /** 범위 안의 정수만, 아니면(없음·손으로 고친 이상한 값) 기본값. */
  const num = (key: string, r: Range): number => {
    const v = raw(key);
    const n = Number(v);
    return v !== '' && Number.isInteger(n) && n >= r.min && n <= r.max ? n : r.def;
  };
  const setNum = (key: string, r: Range, n: number): boolean => {
    if (!Number.isInteger(n) || n < r.min || n > r.max) {
      return false;
    }
    settings.set(key, String(n));
    return true;
  };
  const setFlag = (key: string, v: boolean): void => settings.set(key, v ? 'true' : 'false');
  return {
    autoDesign: () => on(KEY_AUTO_DESIGN),
    autoReview: () => on(KEY_AUTO_REVIEW),
    setAutoDesign: (v) => settings.set(KEY_AUTO_DESIGN, String(v)),
    setAutoReview: (v) => settings.set(KEY_AUTO_REVIEW, String(v)),
    prAutomation: () => flag(KEY_PR_AUTOMATION, false),
    setPrAutomation: (v) => setFlag(KEY_PR_AUTOMATION, v),
    ciTimeoutMin: () => num(KEY_CI_TIMEOUT_MIN, CI_TIMEOUT_MIN),
    setCiTimeoutMin: (n) => setNum(KEY_CI_TIMEOUT_MIN, CI_TIMEOUT_MIN, n),
    ciFixMax: () => num(KEY_CI_FIX_MAX, CI_FIX_MAX),
    setCiFixMax: (n) => setNum(KEY_CI_FIX_MAX, CI_FIX_MAX, n),
    deleteBranch: () => flag(KEY_DELETE_BRANCH, true),
    setDeleteBranch: (v) => setFlag(KEY_DELETE_BRANCH, v),
  };
}
