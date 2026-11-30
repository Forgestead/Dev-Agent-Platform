package io.github.lib0823.devagent.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Telegram 메신저 어댑터 설정 (prefix: telegram). {@code platform.messenger=telegram} 일 때만 쓰인다.
 * 토큰·대화 id 는 서버 .env 의 TELEGRAM_BOT_TOKEN · TELEGRAM_CHAT_ID 에만 둔다. 둘 다 비어도 기동된다(설치 점검이 알려 준다).
 */
@ConfigurationProperties(prefix = "telegram")
public record TelegramProperties(
        String botToken,   // BotFather 가 준 토큰 — 비밀값(ChildEnv.SECRET_KEYS)
        String chatId,     // 허용할 1:1 대화 id(정수). 비었거나 숫자가 아니면 어떤 글도 명령이 되지 않는다
        String apiUrl      // Bot API 기준 주소(기본 공개 API). https 만 허용(시험용 localhost http 예외), userinfo·쿼리·프래그먼트 금지
) {

    public static final String DEFAULT_API_URL = "https://api.telegram.org";

    public boolean hasToken() {
        return botToken != null && !botToken.isBlank();
    }

    /** 허용 대화 id. 비었거나 정수가 아니면 null. */
    public Long allowedChatId() {
        if (chatId == null || chatId.isBlank()) {
            return null;
        }
        try {
            return Long.parseLong(chatId.strip());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** 토큰은 가린다(로그·예외에 이 record 가 찍혀도 비밀값이 새지 않게). */
    @Override
    public String toString() {
        return "TelegramProperties[botToken=" + (hasToken() ? "***" : "") + ", chatId=" + chatId + ", apiUrl=" + apiUrl + "]";
    }

    public String apiBase() {
        return apiUrl == null || apiUrl.isBlank() ? DEFAULT_API_URL : apiUrl.strip().replaceAll("/+$", "");
    }
}
