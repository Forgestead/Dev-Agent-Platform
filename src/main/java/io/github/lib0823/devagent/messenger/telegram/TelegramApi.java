package io.github.lib0823.devagent.messenger.telegram;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.Duration;
import java.util.Map;

/** Telegram Bot API 호출 경계(시험에서 가짜로 바꾼다). 성공 시 응답의 {@code result}, 실패는 {@link TelegramApiException}. */
interface TelegramApi {

    JsonNode call(String method, Map<String, Object> params, Duration timeout);
}
