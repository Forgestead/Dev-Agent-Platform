package io.github.lib0823.devagent.config;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 설정 record 가 문자열로 찍혀도 봇 토큰이 새지 않는다(가짜 토큰으로 단언). */
class TelegramPropertiesTest {

    private static final String TOKEN = "333333:FAKE-token-for-tests";   // 시험용 가짜 값

    @Test
    void toStringMasksTokenButKeepsOtherFields() {
        String s = new TelegramProperties(TOKEN, "42", "https://api.telegram.org").toString();
        assertFalse(s.contains("FAKE-token") || s.contains("333333"), s);
        assertTrue(s.contains("botToken=***") && s.contains("chatId=42"), s);
    }

    @Test
    void toStringShowsEmptyTokenAsEmpty() {
        assertTrue(new TelegramProperties("", "", null).toString().contains("botToken=,"));
        assertTrue(new TelegramProperties(null, "", null).toString().contains("botToken=,"));
        assertEquals("https://api.telegram.org", new TelegramProperties(TOKEN, "", null).apiBase());
    }
}
