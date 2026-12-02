package io.github.lib0823.devagent.ops;

import io.github.lib0823.devagent.platform.PortHealth;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Doctor 메신저 항목: 어댑터가 details 에 준 fix 를 고치는 방법으로 쓰고, none 안내는 telegram 기준이다. */
class DoctorMessengerCheckTest {

    @Test
    void adapterFixBecomesHint() {
        PortHealth h = PortHealth.of("telegram", PortHealth.WARN, "허용 대화 미설정").with("fix", "id 123 (Kim) — .env 에 넣으세요");
        Map<String, Object> c = Doctor.messengerCheck(h);
        assertEquals("warn", c.get("status"));
        assertEquals("id 123 (Kim) — .env 에 넣으세요", c.get("hint"));
    }

    @Test
    void downWithoutFixUsesGenericHint() {
        Map<String, Object> c = Doctor.messengerCheck(PortHealth.of("telegram", PortHealth.DOWN, "TELEGRAM_BOT_TOKEN 없음"));
        assertEquals("fail", c.get("status"));
        assertTrue(String.valueOf(c.get("hint")).contains("네트워크"));
    }

    @Test
    void okHasNoHint() {
        Map<String, Object> c = Doctor.messengerCheck(PortHealth.of("telegram", PortHealth.OK, "정상"));
        assertEquals("ok", c.get("status"));
        assertFalse(c.containsKey("hint"));
    }

    @Test
    void noneHintMentionsTelegramSettings() {
        Map<String, Object> c = Doctor.messengerCheck(PortHealth.of("none", PortHealth.WARN, "x"));
        String hint = String.valueOf(c.get("hint"));
        assertTrue(hint.contains("PLATFORM_MESSENGER=telegram") && hint.contains("TELEGRAM_BOT_TOKEN") && hint.contains("TELEGRAM_CHAT_ID"));
    }
}
