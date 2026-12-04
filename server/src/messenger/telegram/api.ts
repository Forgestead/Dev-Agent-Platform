/**
 * Telegram Bot API 호출 경계(Java `TelegramApi`). 시험에서는 가짜로 바꿔 끼운다 — 실제 Telegram 을 부르는 구현은 `http-api.ts`.
 * 성공하면 응답의 `result`(JSON 값 그대로), 실패는 {@link TelegramApiError}(Promise 거부).
 */
export interface TelegramApi {
  /**
   * @param timeoutMs 요청 시작부터 본문을 다 받을 때까지의 상한
   * @param signal 켜지면 호출을 멈춘다(수신 루프 종료 — `getUpdates` 의 기다림을 끊는다)
   */
  call(method: string, params: Readonly<Record<string, unknown>>, timeoutMs: number, signal?: AbortSignal): Promise<unknown>;
}

/**
 * Bot API 호출 실패. 글에는 메서드 이름·HTTP 상태·Telegram description(토큰을 가리고 자름) 또는 원인 오류의 이름만 싣는다.
 * 원인 오류를 `cause` 로 붙이지 않는다 — fetch 의 오류 글에 토큰이 든 주소가 들어갈 수 있다.
 */
export class TelegramApiError extends Error {
  constructor(
    message: string,
    /** HTTP 상태(응답이 없으면 0). */
    readonly status: number,
    /** 429 의 `parameters.retry_after`(초, 없으면 0). */
    readonly retryAfterSeconds: number,
  ) {
    super(message);
    this.name = 'TelegramApiError';
  }
}
