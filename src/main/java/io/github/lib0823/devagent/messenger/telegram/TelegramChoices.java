package io.github.lib0823.devagent.messenger.telegram;

import io.github.lib0823.devagent.messenger.Choice;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Telegram 선택지(버튼) 보조: {@code inline_keyboard}·{@code force_reply} 본문 조립과 "답장 입력 요청 글 id → 입력 id" 연결표
 * (02 §2.3, 06 §4.2 규칙 1·5). 어댑터가 따로 기억하는 것은 이 연결표 하나이고 메모리에만 둔다(재시작하면 사라짐).
 * 만료(10분) 판정은 하지 않는다 — 코어 등록부 몫. 24시간 지난 항목만 정리한다.
 * 로그에는 버튼 글자·callback_data·답장 글·id 값을 남기지 않는다.
 */
final class TelegramChoices {

    /** 코어 등록부가 만드는 id 형식(16자) — callback_data 한도 64바이트 안쪽이다. */
    static final Pattern ID_FORMAT = Pattern.compile("^[A-Za-z0-9_-]{16}$");
    /** 연결표 상한(넘으면 오래된 것부터 버린다). */
    static final int MAX_INPUTS = 100;
    /** 연결표 항목 보관 상한(밀리초) — 이보다 오래된 것은 정리한다. */
    static final long INPUT_KEEP_MS = 24L * 60 * 60 * 1000;
    /** sendMessage 글자 수 한도(UTF-16 단위). */
    static final int MAX_MESSAGE = 4096;

    private static final Logger log = LoggerFactory.getLogger(TelegramChoices.class);

    private record Linked(String inputId, long at) {
    }

    /** 요청 글 message_id → 입력 id(삽입 순서 유지). */
    private final Map<String, Linked> inputs = new LinkedHashMap<>();

    private TelegramChoices() {
    }

    static TelegramChoices create() {
        return new TelegramChoices();
    }

    // ---------------------------------------------------------------- 조립

    /** Choice 줄 → {@code inline_keyboard}. id 형식이 틀린 버튼은 빼고(WARN 한 줄, 값 없이) 빈 줄은 버린다. 하나도 없으면 빈 목록. */
    static List<List<Map<String, Object>>> keyboard(List<List<Choice>> rows) {
        List<List<Map<String, Object>>> out = new ArrayList<>();
        int skipped = 0;
        for (List<Choice> row : rows == null ? List.<List<Choice>>of() : rows) {
            List<Map<String, Object>> line = new ArrayList<>();
            for (Choice c : row == null ? List.<Choice>of() : row) {
                if (c == null || c.id() == null || !ID_FORMAT.matcher(c.id()).matches()) {
                    skipped++;
                    continue;
                }
                Map<String, Object> b = new LinkedHashMap<>();
                b.put("text", c.label());
                b.put("callback_data", c.id());
                line.add(b);
            }
            if (!line.isEmpty()) {
                out.add(line);
            }
        }
        if (skipped > 0) {
            log.warn("Telegram 선택지: 형식이 맞지 않는 버튼 {}개 제외", skipped);
        }
        return out;
    }

    static Map<String, Object> inlineMarkup(List<List<Map<String, Object>>> keyboard) {
        return Map.of("inline_keyboard", keyboard);
    }

    static Map<String, Object> forceReplyMarkup() {
        return Map.of("force_reply", true);
    }

    /** 4096자를 넘으면 잘라 한 글로 만든다(서로게이트 쌍은 자르지 않는다). */
    static String fitOne(String text) {
        if (text.length() <= MAX_MESSAGE) {
            return text;
        }
        int cut = MAX_MESSAGE;
        if (Character.isHighSurrogate(text.charAt(cut - 1))) {
            cut--;
        }
        return text.substring(0, cut);
    }

    // ---------------------------------------------------------------- 연결표

    /** 요청 글에 입력 id 를 연결한다. 상한(100)을 넘으면 가장 오래된 것부터 버린다. */
    synchronized void link(String messageId, String inputId, long now) {
        prune(now);
        inputs.remove(messageId);
        inputs.put(messageId, new Linked(inputId, now));
        Iterator<String> it = inputs.keySet().iterator();
        while (inputs.size() > MAX_INPUTS && it.hasNext()) {
            it.next();
            it.remove();
        }
    }

    /** 요청 글에 연결된 입력 id(없으면 null). 연결은 남긴다. */
    synchronized String peek(String messageId, long now) {
        prune(now);
        Linked l = inputs.get(messageId);
        return l == null ? null : l.inputId();
    }

    /** 연결을 지운다. */
    synchronized void unlink(String messageId) {
        inputs.remove(messageId);
    }

    private void prune(long now) {
        inputs.values().removeIf(l -> now - l.at() > INPUT_KEEP_MS);
    }

    /** 시험용. */
    synchronized int size() {
        return inputs.size();
    }
}
