package io.github.lib0823.devagent.messenger.telegram;

/**
 * Bot API 호출 실패. 메시지에는 메서드 이름·HTTP 상태·Telegram description(잘라서) 또는 원인 클래스 이름만 싣는다.
 * 원인 예외를 cause 로 붙이지 않는다(JDK 예외 메시지에 토큰이 든 URI 가 들어갈 수 있다).
 */
public class TelegramApiException extends RuntimeException {

    private final int status;
    private final int retryAfterSeconds;

    public TelegramApiException(String message, int status, int retryAfterSeconds) {
        super(message, null, false, false);   // cause 없음, 스택 없음(스택에 URL 이 실릴 여지 차단)
        this.status = status;
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public int status() {
        return status;
    }

    /** 429 의 {@code parameters.retry_after}(없으면 0). */
    public int retryAfterSeconds() {
        return retryAfterSeconds;
    }
}
