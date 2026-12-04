/**
 * 토큰 사용량 API(`GET /api/usage`)의 응답 모양 — 서버(`usage/usage-service.ts`)와 화면(상단바 배터리)이 함께 쓴다.
 * 키와 값 형식은 Java `UsageService.summary()` 와 같다.
 */

/** 화면에 내려 주는 한도 상태. */
export interface LimitInfo {
  readonly active: boolean;
  readonly until: string | null;
  readonly untilText: string | null;
  readonly lastHitAt: string | null;
  readonly message: string | null;
}

/** 구독 사용률 창 하나(5시간·7일). */
export interface PlanWindow {
  /** 쓴 비율(%). */
  readonly percent: number;
  /** 리셋 시각(ISO). 모르면 null. */
  readonly resetsAt: string | null;
  /** 리셋 시각을 이 PC 의 시간대로 `MM/dd HH:mm`(Java 는 Asia/Seoul 고정). */
  readonly resetsAtText: string | null;
}

/** 구독 API 의 사용량 행(`limits[]`). 지금 화면은 쓰지 않는다 — Java 와 같은 모양으로 내려 준다. */
export interface PlanLimit {
  readonly kind: string;
  readonly percent: number;
  readonly severity: string;
  readonly resetsAt: string | null;
  readonly active: boolean;
}

/** 구독 사용률. 화면(상단바 배터리, 홈의 사용량 카드)이 `fiveHour`·`sevenDay`·`stale` 을 본다. */
export interface PlanUsage {
  readonly fiveHour: PlanWindow;
  /** SDK 의 한도 이벤트로 만든 값에는 없다. */
  readonly sevenDay: PlanWindow | null;
  readonly limits: readonly PlanLimit[];
  /** 값을 받은 시각(ISO). */
  readonly fetchedAt: string;
  /** api = 구독 사용률 API, sdk = 실행 중 받은 한도 이벤트(`rate_limit_event`). Java 에는 없는 키다. */
  readonly source: 'api' | 'sdk';
  /** 지금 값이 아닐 수 있다: 재시작 전에 받아 둔 값, 다시 읽기에 실패해 남은 앞 값, 실행이 끝난 뒤의 SDK 값. 화면이 「이전 값」으로 보인다. */
  readonly stale?: boolean;
}

/** 호출 수와 토큰(입력은 캐시 읽기·쓰기 포함). */
export interface TokenTotals {
  readonly calls: number;
  readonly in: number;
  readonly out: number;
}

/** 배터리 게이지: 구독 사용률이 있으면 그것, 없으면 토큰 집계 ÷ 용량(학습값 또는 설정 예산) 추정. */
export interface UsageBudget {
  readonly source: 'plan' | 'estimate';
  readonly capacity: number;
  /** 최근 5시간 토큰(입력+출력). */
  readonly used: number;
  readonly usedPct: number;
  readonly remainingPct: number;
  /** 용량이 한도에 걸린 시점의 사용량에서 배운 값인지(아니면 설정 예산). */
  readonly learned: boolean;
}

/** `GET /api/usage` 의 응답. */
export interface UsageSummary {
  readonly windows: { readonly '5h': TokenTotals; readonly '24h': TokenTotals; readonly '7d': TokenTotals };
  /** 최근 24시간 모델별(토큰이 많은 순). */
  readonly byModel24h: readonly (TokenTotals & { readonly model: string })[];
  /** 최근 24시간 출처별(agent·research·maintain·workspace — 처음 나온 순). */
  readonly bySource24h: readonly (TokenTotals & { readonly source: string })[];
  /** 최근 24시간 시간대별 토큰(오래된 → 최근, 마지막 칸이 지금 시간). */
  readonly hourly24h: readonly number[];
  readonly limitHits24h: number;
  readonly limit: LimitInfo;
  readonly budget: UsageBudget;
  readonly plan: PlanUsage | null;
  /** 구독 사용률이 없을 때만: 구독 API 를 왜 못 읽었는지(경로·토큰 없음). */
  readonly planError: string | null;
}
