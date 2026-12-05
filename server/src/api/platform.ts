/** 연동(포트 구현체) 상태 API 의 모양 — 서버(`platform/port-health.ts`·`http/platform-routes.ts`)와 화면이 함께 쓴다. */

/** ok(정상) / warn(동작하지만 주의) / down(최근 호출 실패·연결 없음) */
export type HealthStatus = 'ok' | 'warn' | 'down';

export interface PortHealth {
  readonly provider: string;
  readonly status: HealthStatus;
  /** 한 줄 상태 설명 */
  readonly summary: string;
  /** 화면에 그대로 나열할 부가 정보(비밀값 금지). 넣은 순서대로 보인다. */
  readonly details: Record<string, unknown>;
}

/** 연결 테스트 결과(`POST /api/platform/test`). */
export interface TestResult {
  readonly ok: boolean;
  readonly message: string;
  readonly elapsedMs: number;
}

/** 연동 카드의 한 줄. */
export interface PortEntry extends PortHealth {
  /** messenger · agent */
  readonly port: string;
  readonly label: string;
  readonly role: string;
  /** 구현체를 고르는 설정 키(고를 구현체가 하나뿐이면 null — 코딩 에이전트는 Agent SDK 어댑터 하나) */
  readonly envKey: string | null;
  readonly testHint: string;
}

/** `GET /api/platform` */
export interface PlatformInfo {
  readonly ports: readonly PortEntry[];
  /** 예전 형식(구현체 이름만) */
  readonly messenger: string;
  readonly codingAgent: string;
}
