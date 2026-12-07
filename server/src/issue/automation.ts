import type { AutoMergeMode } from '../api/agent.ts';
import type { Settings } from '../setting/settings.ts';

/**
 * 이슈 자동화(설정 → 이슈 자동화). `bot_setting` 에만 둔다 — `.env` 키는 없고 기본값은 이 파일에 있다(§6-3).
 * 판정할 때마다 읽는다(저장하면 다음 판정부터).
 *
 * - PR 전 두 확인의 자동 통과: 값이 'true' 일 때만 켜짐이다. 없거나 다른 글이면 꺼짐이라, 업그레이드한 설치는 지금처럼 매번 확인을 기다린다.
 * - PR 뒤 자동화(3.5.0): 켜면 PR 을 올린 뒤 끝내지 않고 CI 를 지켜본다(실패하면 고쳐 푸시, 통과하면 병합 대기). 기본 꺼짐이라
 *   업그레이드한 설치는 지금처럼 Draft PR 을 올리고 끝낸다. CI 대기 상한·CI 수정 반복 상한·병합 뒤 브랜치 지우기가 함께 있다.
 * - PR 리뷰(3.6.0): PR 뒤 자동화를 켠 세션은 CI 가 통과하면 리뷰를 돌린다. 수준(off·low·medium, 기본 low)과 리뷰 지적 수정 반복 상한.
 *   구성 묶음에는 넣지 않는다.
 * - 자동 병합 관문(3.7.0): 모드(off·observe·on, 기본 observe — 평가만 하고 병합하지 않는다)·하루 상한·변경 크기 상한·위험 경로·멈춘 저장소.
 *   화면에서만 바꾸고(`fromPage`) 구성 묶음에는 넣지 않는다.
 */
export const KEY_AUTO_DESIGN = 'issue_auto_design';
export const KEY_AUTO_REVIEW = 'issue_auto_review';
export const KEY_PR_AUTOMATION = 'issue_pr_automation';
export const KEY_CI_TIMEOUT_MIN = 'issue_ci_timeout_min';
export const KEY_CI_FIX_MAX = 'issue_ci_fix_max';
export const KEY_DELETE_BRANCH = 'issue_delete_branch';
export const KEY_REVIEW_LEVEL = 'issue_review_level';
export const KEY_REVIEW_FIX_MAX = 'issue_review_fix_max';
export const KEY_AUTO_MERGE = 'issue_auto_merge';
export const KEY_MERGE_DAILY_CAP = 'issue_merge_daily_cap';
export const KEY_MAX_DIFF_LINES = 'issue_max_diff_lines';
export const KEY_MAX_DIFF_FILES = 'issue_max_diff_files';
export const KEY_RISK_PATHS = 'issue_risk_paths';
export const KEY_AUTO_MERGE_PAUSED = 'issue_auto_merge_paused';

/** CI 대기 상한(분): 기본·최소·최대(정한 것 (ab)). */
export const CI_TIMEOUT_MIN = { def: 60, min: 5, max: 1440 } as const;
/** CI 수정 반복 상한(회): 0 이면 CI 실패는 늘 사람에게 간다. */
export const CI_FIX_MAX = { def: 2, min: 0, max: 10 } as const;
/** 리뷰 지적 수정 반복 상한(회): 0 이면 리뷰 지적은 늘 사람에게 간다. */
export const REVIEW_FIX_MAX = { def: 2, min: 0, max: 5 } as const;
/** 하루 자동 병합 상한(건): 0 이면 자동 병합 없음. */
export const MERGE_DAILY_CAP = { def: 10, min: 0, max: 100 } as const;
/** 자동 병합할 변경의 줄 수 상한(더한 줄 + 지운 줄). */
export const MAX_DIFF_LINES = { def: 500, min: 1, max: 20000 } as const;
/** 자동 병합할 변경의 파일 수 상한. */
export const MAX_DIFF_FILES = { def: 30, min: 1, max: 500 } as const;

/** 자동 병합 모드(설정값). 기본 observe — 관문을 평가해 「자동이었다면」만 남기고 병합하지 않는다. */
export const AUTO_MERGE_MODES = ['off', 'observe', 'on'] as const satisfies readonly AutoMergeMode[];
export const AUTO_MERGE_DEFAULT: AutoMergeMode = 'observe';

/** 자동 병합 모드로 받는 글인가(off·observe·on, 앞뒤 공백·대소문자 무시). 아니면 null. */
export function parseAutoMergeMode(value: string | null | undefined): AutoMergeMode | null {
  const v = (value ?? '').trim().toLowerCase();
  return AUTO_MERGE_MODES.find((m) => m === v) ?? null;
}

/** 「예상하지 못한 병합」으로 자동 병합을 멈춘 저장소 하나(`issue_auto_merge_paused` 의 항목 — `api/settings.ts` 의 `mergePaused`). */
export interface MergePause {
  readonly project: string;
  /** ISO */
  readonly at: string;
  readonly reason: string;
}

/**
 * `issue_auto_merge_paused`(JSON 배열)를 읽는다. 빈 값이면 빈 목록, 모양이 맞지 않는 항목은 버린다.
 * 깨진 JSON 도 지금은 빈 목록으로 읽는다 — 관문이 깨진 값을 「걸림」으로 보게 하는 처리는 이 함수를 고쳐 넣는다(관문 구현과 함께).
 */
export function parseMergePaused(text: string | null | undefined): MergePause[] {
  const v = (text ?? '').trim();
  if (v === '') {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(v);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  const out: MergePause[] = [];
  for (const item of parsed as unknown[]) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }
    const r = item as Record<string, unknown>;
    if (typeof r.project === 'string' && typeof r.at === 'string' && typeof r.reason === 'string') {
      out.push({ project: r.project, at: r.at, reason: r.reason });
    }
  }
  return out;
}

/** PR 리뷰 수준(설정값). off = CI 통과 뒤 리뷰 없이 병합 대기. `high` 는 내지 않는다(실측 — 범위 diff 를 읽지 않고 끝난 적이 있다). */
export const REVIEW_LEVELS = ['off', 'low', 'medium'] as const;
export type ReviewLevelSetting = (typeof REVIEW_LEVELS)[number];
export const REVIEW_LEVEL_DEFAULT: ReviewLevelSetting = 'low';

/** 리뷰 수준으로 받는 글인가(off·low·medium, 앞뒤 공백·대소문자 무시). 아니면 null. */
export function parseReviewLevel(value: string | null | undefined): ReviewLevelSetting | null {
  const v = (value ?? '').trim().toLowerCase();
  return REVIEW_LEVELS.find((l) => l === v) ?? null;
}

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
  /** PR 리뷰 수준(off·low·medium, 기본 low — 모르는 글은 기본값). off 면 CI 통과 뒤 리뷰 없이 병합 대기. */
  reviewLevel(): ReviewLevelSetting;
  /** off·low·medium 이 아니면 저장하지 않고 false. */
  setReviewLevel(level: string): boolean;
  /** 리뷰 지적 수정 반복 상한(회, 0~5, 기본 2). */
  reviewFixMax(): number;
  /** 범위 밖·정수가 아니면 저장하지 않고 false. */
  setReviewFixMax(n: number): boolean;
  // ---- 자동 병합 관문(3.7.0) — 읽기만. 쓰기는 서버 갈래가 더한다
  /** 자동 병합 모드(off·observe·on, 기본 observe — 모르는 글은 기본값). */
  autoMerge(): AutoMergeMode;
  /** 하루 자동 병합 상한(건, 0~100, 기본 10). */
  mergeDailyCap(): number;
  /** 변경 줄 수 상한(1~20000, 기본 500). */
  maxDiffLines(): number;
  /** 변경 파일 수 상한(1~500, 기본 30). */
  maxDiffFiles(): number;
  /** 사용자가 더한 위험 경로(줄마다 glob 하나, 기본 빈 글) — 저장된 글 그대로. 고정 목록은 `merge-gate.ts` 의 `RISK_PATHS_BUILTIN` */
  riskPaths(): string;
  /** 자동 병합을 멈춘 저장소(기본 빈 목록 — `parseMergePaused`). */
  mergePaused(): MergePause[];
}

/**
 * PR 리뷰가 실제로 도는 설치인가: 이슈 에이전트를 켰고(`ISSUE_ENABLED`) PR 을 만들고(`ISSUE_CREATE_PR`) PR 뒤 자동화를 켰고 리뷰 수준이 off 가 아니다.
 * 설치 점검의 PR 리뷰 항목이 이것이 참일 때만 `/code-review` 를 잰다 — 이슈 에이전트를 끈 설치는 저장된 설정(`bot_setting`)이 켜져 있어도
 * 리뷰가 돌 일이 없으니 Claude Code 를 띄우지 않는다.
 */
export function prReviewWanted(
  config: { readonly enabled: boolean; readonly createPr: boolean },
  automation: Pick<IssueAutomation, 'prAutomation' | 'reviewLevel'>,
): boolean {
  return config.enabled && config.createPr && automation.prAutomation() && automation.reviewLevel() !== 'off';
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
    reviewLevel: () => parseReviewLevel(raw(KEY_REVIEW_LEVEL)) ?? REVIEW_LEVEL_DEFAULT,
    setReviewLevel: (v) => {
      const level = parseReviewLevel(v);
      if (level === null) {
        return false;
      }
      settings.set(KEY_REVIEW_LEVEL, level);
      return true;
    },
    reviewFixMax: () => num(KEY_REVIEW_FIX_MAX, REVIEW_FIX_MAX),
    setReviewFixMax: (n) => setNum(KEY_REVIEW_FIX_MAX, REVIEW_FIX_MAX, n),
    autoMerge: () => parseAutoMergeMode(raw(KEY_AUTO_MERGE)) ?? AUTO_MERGE_DEFAULT,
    mergeDailyCap: () => num(KEY_MERGE_DAILY_CAP, MERGE_DAILY_CAP),
    maxDiffLines: () => num(KEY_MAX_DIFF_LINES, MAX_DIFF_LINES),
    maxDiffFiles: () => num(KEY_MAX_DIFF_FILES, MAX_DIFF_FILES),
    riskPaths: () => settings.get(KEY_RISK_PATHS) ?? '',
    mergePaused: () => parseMergePaused(settings.get(KEY_AUTO_MERGE_PAUSED)),
  };
}
