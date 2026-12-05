/**
 * 포트 구현체(어댑터)의 연결 상태. 모든 포트가 `health()` 로 보고하고 플랫폼 탭 「연동」 카드가 보여 준다.
 * 네트워크·LLM 호출 없이 즉시 답해야 한다(실제 호출 검증은 `selfTest()`).
 */
export type HealthStatus = 'ok' | 'warn' | 'down';

export interface PortHealth {
  readonly provider: string;
  /** ok(정상) / warn(동작하지만 주의) / down(최근 호출 실패·연결 없음) */
  readonly status: HealthStatus;
  /** 한 줄 상태 설명 */
  readonly summary: string;
  /** 화면에 그대로 나열할 부가 정보(비밀값 금지). 넣은 순서대로 보인다. */
  readonly details: Record<string, unknown>;
}

/** 연결 테스트 결과. */
export interface TestResult {
  readonly ok: boolean;
  readonly message: string;
  readonly elapsedMs: number;
}

const ERROR_MAX = 300;

/** 어댑터 호출의 최근 성공·실패 기록(메모리). `health()` 가 "마지막으로 언제 됐고, 마지막 오류가 무엇인지"를 채운다. */
export class CallStats {
  readonly #now: () => number;
  #lastOkAt = 0;
  #lastErrorAt = 0;
  #lastElapsedMs = -1;
  #lastError: string | null = null;
  /** 마지막 호출이 실패였는가 — 시각이 아니라 순서로 본다(같은 밀리초에 실패 뒤 성공이 와도 성공으로). */
  #lastFailed = false;

  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  ok(elapsedMs: number): void {
    this.#lastOkAt = this.#now();
    this.#lastElapsedMs = elapsedMs;
    this.#lastFailed = false;
  }

  error(e: unknown): void {
    this.#lastErrorAt = this.#now();
    this.#lastFailed = true;
    const text = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    this.#lastError = text.length > ERROR_MAX ? `${text.slice(0, ERROR_MAX)}…` : text;
  }

  /** 마지막 호출이 실패였는지. Java 는 시각으로 비교해 같은 밀리초에 실패 뒤 성공이 오면 실패로 남았다. */
  failing(): boolean {
    return this.#lastFailed;
  }

  everCalled(): boolean {
    return this.#lastOkAt > 0 || this.#lastErrorAt > 0;
  }

  /** 상태 요약을 채운다: 실패 중이면 down, 아니면 주어진 기본 상태. */
  health(provider: string, okStatus: HealthStatus, okSummary: string): PortHealth {
    const details: Record<string, unknown> = {};
    if (this.#lastOkAt > 0) {
      details.lastOkAt = new Date(this.#lastOkAt).toISOString();
      details.lastElapsedMs = this.#lastElapsedMs;
    }
    if (this.#lastErrorAt > 0) {
      details.lastErrorAt = new Date(this.#lastErrorAt).toISOString();
      details.lastError = this.#lastError;
    }
    return this.failing()
      ? { provider, status: 'down', summary: `최근 호출 실패: ${this.#lastError}`, details }
      : { provider, status: okStatus, summary: okSummary, details };
  }
}
