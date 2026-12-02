package io.github.lib0823.devagent.messenger.telegram;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.lib0823.devagent.config.TelegramProperties;
import io.github.lib0823.devagent.messenger.Choice;
import io.github.lib0823.devagent.messenger.IncomingMessage;
import io.github.lib0823.devagent.messenger.SelfInbox;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** TC-036 ①~⑧: 가짜 Bot API(실제 Telegram 호출 없음)로 인라인 키보드·답장 입력·callback_query 수신을 확인한다. */
class TelegramChoicesTest {

    private static final String TOKEN = "111111:FAKE-token-for-tests";   // 시험용 가짜 값
    private static final long CHAT = 4242L;
    private static final String ID_A = "AAAAAAAAAAAAAAAA";
    private static final String ID_B = "bbbbbbbb_-bbbbbb";
    private static final ObjectMapper JSON = new ObjectMapper();

    static class FakeApi implements TelegramApi {
        record Call(String method, Map<String, Object> params) {
        }

        final List<Call> calls = new ArrayList<>();
        final Deque<Object> updates = new ArrayDeque<>();
        final Deque<Object> sendReplies = new ArrayDeque<>();
        final Deque<Object> answerReplies = new ArrayDeque<>();
        final Deque<Object> editReplies = new ArrayDeque<>();
        int nextMessageId = 900;

        @Override
        public JsonNode call(String method, Map<String, Object> params, Duration timeout) {
            calls.add(new Call(method, params));
            Object r = switch (method) {
                case "getMe" -> json("{\"id\":777,\"is_bot\":true,\"first_name\":\"Dev\",\"username\":\"dev_bot\"}");
                case "getUpdates" -> updates.isEmpty() ? json("[]") : updates.poll();
                case "setMyCommands" -> json("true");
                case "sendMessage" -> sendReplies.isEmpty() ? json("{\"message_id\":" + (nextMessageId++) + "}") : sendReplies.poll();
                case "answerCallbackQuery" -> answerReplies.isEmpty() ? json("true") : answerReplies.poll();
                case "editMessageReplyMarkup" -> editReplies.isEmpty() ? json("true") : editReplies.poll();
                default -> throw new IllegalStateException(method);
            };
            if (r instanceof RuntimeException e) {
                throw e;
            }
            return (JsonNode) r;
        }

        List<Call> of(String method) {
            return calls.stream().filter(c -> c.method().equals(method)).toList();
        }
    }

    static JsonNode json(String s) {
        try {
            return JSON.readTree(s);
        } catch (Exception e) {
            throw new IllegalArgumentException(e);
        }
    }

    private static TelegramMessengerAdapter connected(FakeApi api, String chatId) {
        return connected(api, chatId, () -> 1_000_000L);
    }

    private static TelegramMessengerAdapter connected(FakeApi api, String chatId, java.util.function.LongSupplier clock) {
        TelegramMessengerAdapter a = new TelegramMessengerAdapter(new TelegramProperties(TOKEN, chatId, null), api, x -> { }, clock);
        a.connect();
        return a;
    }

    private static String callback(long updateId, long chatId, long fromId, boolean withMessage, String data) {
        return "{\"update_id\":" + updateId + ",\"callback_query\":{\"id\":\"cbq" + updateId + "\",\"from\":{\"id\":" + fromId
                + ",\"is_bot\":false,\"first_name\":\"Kim\"}"
                + (withMessage ? ",\"message\":{\"message_id\":321,\"date\":1700000000,\"chat\":{\"id\":" + chatId + ",\"type\":\"private\"}}" : "")
                + (data == null ? "" : ",\"data\":\"" + data + "\"") + "}}";
    }

    private static String reply(long updateId, long replyTo, String text) {
        return "{\"update_id\":" + updateId + ",\"message\":{\"message_id\":" + (updateId * 10) + ",\"date\":1700000000,"
                + "\"from\":{\"id\":55,\"is_bot\":false,\"first_name\":\"Kim\"},\"chat\":{\"id\":" + CHAT + ",\"type\":\"private\"},"
                + "\"reply_to_message\":{\"message_id\":" + replyTo + "},\"text\":\"" + text + "\"}}";
    }

    private static List<List<Choice>> rows() {
        return List.of(List.of(new Choice(ID_A, "진행"), new Choice(ID_B, "중단")));
    }

    private static SelfInbox receive(TelegramMessengerAdapter a, FakeApi api, String... updates) {
        api.updates.add(json("[" + String.join(",", updates) + "]"));
        return a.receiveSelf("777:10", Duration.ofSeconds(1));
    }

    // ---------------------------------------------------------------- 전송

    @Test
    void TC036_supportsChoicesOnlyWithAllowedChat() {
        assertTrue(connected(new FakeApi(), String.valueOf(CHAT)).supportsChoices());
        assertFalse(connected(new FakeApi(), "").supportsChoices());
        assertFalse(connected(new FakeApi(), "not-a-number").supportsChoices());
    }

    @Test
    void TC036_sendSelfWithRowsAttachesInlineKeyboardWithIdAsCallbackData() {
        FakeApi api = new FakeApi();
        connected(api, String.valueOf(CHAT)).sendSelf("확인해 주세요", rows());

        Map<String, Object> p = api.of("sendMessage").get(0).params();
        assertEquals("확인해 주세요", p.get("text"));
        assertEquals(Map.of("inline_keyboard", List.of(List.of(
                Map.of("text", "진행", "callback_data", ID_A), Map.of("text", "중단", "callback_data", ID_B)))), p.get("reply_markup"));
    }

    @Test
    void TC036_longTextPutsKeyboardOnlyOnLastChunk() {
        FakeApi api = new FakeApi();
        String text = ("가".repeat(1000) + "\n").repeat(9);   // 4000자 기준으로 3조각
        connected(api, String.valueOf(CHAT)).sendSelf(text, rows());

        List<FakeApi.Call> sent = api.of("sendMessage");
        assertTrue(sent.size() >= 3, "조각 수 " + sent.size());
        for (int i = 0; i < sent.size() - 1; i++) {
            assertFalse(sent.get(i).params().containsKey("reply_markup"), "조각 " + i);
        }
        assertTrue(sent.get(sent.size() - 1).params().containsKey("reply_markup"));
    }

    @Test
    void TC036_invalidIdButtonsAreDroppedWithWarnWithoutValues() {
        var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(TelegramChoices.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            FakeApi api = new FakeApi();
            String bad = "short";
            String tooLong = "A".repeat(65);
            connected(api, String.valueOf(CHAT)).sendSelf("글", List.of(List.of(
                    new Choice(bad, "나쁜버튼"), new Choice(ID_A, "좋은"), new Choice(tooLong, "긴버튼"))));

            @SuppressWarnings("unchecked")
            var kb = (List<List<Map<String, Object>>>) ((Map<String, Object>) api.of("sendMessage").get(0).params().get("reply_markup")).get("inline_keyboard");
            assertEquals(1, kb.get(0).size());
            assertEquals(ID_A, kb.get(0).get(0).get("callback_data"));
            String logs = appender.list.stream().map(ILoggingEvent::getFormattedMessage).reduce("", String::concat);
            assertEquals(1, appender.list.stream().filter(e -> e.getLevel() == Level.WARN).count());
            assertFalse(logs.contains(bad) || logs.contains("나쁜버튼") || logs.contains(tooLong));
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void TC036_allInvalidOrEmptyRowsSendPlainText() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        a.sendSelf("하나", List.of(List.of(new Choice("x", "나쁨"))));
        a.sendSelf("둘", List.of());

        assertEquals(2, api.of("sendMessage").size());
        assertTrue(api.of("sendMessage").stream().noneMatch(c -> c.params().containsKey("reply_markup")));
    }

    @Test
    void TC036_withoutAllowedChatSendsNothingWithChoicesAndThrowsLikePlainSend() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, "");

        assertThrows(IllegalStateException.class, () -> a.sendSelf("글", rows()));
        assertThrows(IllegalStateException.class, () -> a.promptSelf("글", ID_A));
        a.clearChoices("123");   // 아무 일도 하지 않음
        assertTrue(api.of("sendMessage").isEmpty());
        assertTrue(api.of("editMessageReplyMarkup").isEmpty());
    }

    @Test
    void TC036_sendFailureWithChoicesIsReportedToCaller() {
        FakeApi api = new FakeApi();
        api.sendReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 500)", 500, 0));
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        assertThrows(TelegramApiException.class, () -> a.sendSelf("글", rows()));
    }

    // ---------------------------------------------------------------- clearChoices

    @Test
    void TC036_clearChoicesCallsEditMessageReplyMarkupWithEmptyKeyboard() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        a.clearChoices("321");
        a.clearChoices("abc");   // 숫자 아님 — 호출 없음
        a.clearChoices(null);

        assertEquals(1, api.of("editMessageReplyMarkup").size());
        Map<String, Object> p = api.of("editMessageReplyMarkup").get(0).params();
        assertEquals(CHAT, p.get("chat_id"));
        assertEquals(321L, p.get("message_id"));
        assertEquals(Map.of("inline_keyboard", List.of()), p.get("reply_markup"));
    }

    @Test
    void TC036_clearChoicesFailureDoesNotThrowAndWarnsWithoutLeaks() {
        var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(TelegramMessengerAdapter.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            FakeApi api = new FakeApi();
            api.editReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 400)", 400, 0));
            connected(api, String.valueOf(CHAT)).clearChoices("321");

            String logs = appender.list.stream().map(ILoggingEvent::getFormattedMessage).reduce("", String::concat);
            assertTrue(logs.contains("TelegramApiException") && logs.contains("400"), logs);
            assertFalse(logs.contains(TOKEN) || logs.contains(String.valueOf(CHAT)));
        } finally {
            logger.detachAppender(appender);
        }
    }

    // ---------------------------------------------------------------- callback_query

    @Test
    void TC036_allowedCallbackAnswersOnceAndPassesChoiceIdWithButtonMessageId() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        SelfInbox in = receive(a, api, callback(10, CHAT, CHAT, true, ID_A));

        assertEquals(1, in.messages().size());
        IncomingMessage m = in.messages().get(0).message();
        assertEquals(ID_A, m.choiceId());
        assertEquals("321", m.id());
        assertEquals("", m.body());
        assertEquals(String.valueOf(CHAT), m.senderId());
        assertNull(m.rawJson());
        assertEquals("777:11", in.nextCursor());
        assertEquals(1, api.of("answerCallbackQuery").size());
        assertEquals(Map.of("callback_query_id", "cbq10"), api.of("answerCallbackQuery").get(0).params());
        assertEquals(List.of("message", "callback_query"), api.of("getUpdates").get(0).params().get("allowed_updates"));
    }

    @Test
    void TC036_rejectedCallbacksAreNeitherPassedNorAnsweredButCursorAdvances() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        SelfInbox in = receive(a, api,
                callback(10, 9999, CHAT, true, ID_A),    // 다른 대화
                callback(11, CHAT, 9999, true, ID_A),    // 다른 사용자
                callback(12, CHAT, CHAT, false, ID_A),   // message 없음(오래된 글)
                callback(13, CHAT, CHAT, true, "bad"),   // 형식이 다른 data
                callback(14, CHAT, CHAT, true, null),    // data 없음(게임 버튼 등)
                callback(15, CHAT, 777, true, ID_A));    // 봇 자신

        assertTrue(in.messages().isEmpty());
        assertTrue(api.of("answerCallbackQuery").isEmpty());
        assertEquals("777:16", in.nextCursor());
    }

    @Test
    void TC036_callbackWithoutAllowedChatIsIgnoredAndNeverPairingCandidate() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, "");

        SelfInbox in = receive(a, api, callback(10, CHAT, CHAT, true, ID_A));

        assertTrue(in.messages().isEmpty());
        assertTrue(api.of("answerCallbackQuery").isEmpty());
        assertEquals("777:11", in.nextCursor());
        assertFalse(a.health().details().get("fix").toString().contains("id " + CHAT));
    }

    @Test
    void TC036_answerCallbackFailureStillPassesTheChoice() {
        FakeApi api = new FakeApi();
        api.answerReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 400)", 400, 0));
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        SelfInbox in = receive(a, api, callback(10, CHAT, CHAT, true, ID_A));

        assertEquals(1, in.messages().size());
        assertEquals(ID_A, in.messages().get(0).message().choiceId());
    }

    // ---------------------------------------------------------------- 답장 입력

    @Test
    void TC036_promptSelfSendsForceReplyAndLinksReplyToInputId() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        a.promptSelf("질문을 답장으로 보내 주세요", ID_A);
        assertEquals(Map.of("force_reply", true), api.of("sendMessage").get(0).params().get("reply_markup"));
        SelfInbox in = receive(a, api, reply(10, 900, "서비스 구조 알려줘"));

        IncomingMessage m = in.messages().get(0).message();
        assertEquals(ID_A, m.choiceId());
        assertEquals("서비스 구조 알려줘", m.body());
        assertEquals("100", m.id());

        // 연결은 한 번 쓰면 빠진다 — 같은 글에 다시 답장하면 일반 글
        api.updates.add(json("[" + reply(11, 900, "또") + "]"));
        IncomingMessage again = a.receiveSelf("777:11", Duration.ofSeconds(1)).messages().get(0).message();
        assertNull(again.choiceId());
    }

    @Test
    void TC036_replyToUnknownMessageOrPlainTextHasNoChoiceId() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        a.promptSelf("입력", ID_A);

        SelfInbox in = receive(a, api, reply(10, 12345, "모르는 글에 답장"), reply(11, 900, "x").replace("\"reply_to_message\":{\"message_id\":900},", ""));

        assertEquals(2, in.messages().size());
        assertNull(in.messages().get(0).message().choiceId());
        assertNull(in.messages().get(1).message().choiceId());
    }

    @Test
    void TC036_slashReplyIsTranslatedAsCommandWithoutChoiceIdAndKeepsLink() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        a.promptSelf("입력", ID_A);

        SelfInbox in = receive(a, api, reply(10, 900, "/ask shop: 구조"), reply(11, 900, "진짜 입력"));

        IncomingMessage cmd = in.messages().get(0).message();
        assertNull(cmd.choiceId());
        assertEquals("질문 shop: 구조", cmd.body());   // T-035 변환 그대로
        assertEquals(ID_A, in.messages().get(1).message().choiceId());   // 연결이 남아 있었다
    }

    @Test
    void TC036_replyAfterTenMinutesIsStillPassedAndOldLinksArePrunedAfterOneDay() {
        FakeApi api = new FakeApi();
        long[] now = {1_000_000L};
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT), () -> now[0]);
        a.promptSelf("입력", ID_A);
        now[0] += 11 * 60 * 1000L;   // 10분 넘음 — 만료 판정은 코어 몫

        assertEquals(ID_A, receive(a, api, reply(10, 900, "늦은 답")).messages().get(0).message().choiceId());

        a.promptSelf("입력", ID_B);
        now[0] += TelegramChoices.INPUT_KEEP_MS + 1;
        api.updates.add(json("[" + reply(11, 901, "하루 뒤") + "]"));
        assertNull(a.receiveSelf("777:11", Duration.ofSeconds(1)).messages().get(0).message().choiceId());
    }

    @Test
    void TC036_promptSelfTruncatesOver4096AndSendsOneMessage() {
        FakeApi api = new FakeApi();
        connected(api, String.valueOf(CHAT)).promptSelf("가".repeat(5000), ID_A);

        assertEquals(1, api.of("sendMessage").size());
        assertEquals(TelegramChoices.MAX_MESSAGE, api.of("sendMessage").get(0).params().get("text").toString().length());
    }

    @Test
    void TC036_linkTableKeepsOnlyNewest100() {
        TelegramChoices t = TelegramChoices.create();
        for (int i = 0; i < 150; i++) {
            t.link("m" + i, "id" + i, 1000L);
        }
        assertEquals(TelegramChoices.MAX_INPUTS, t.size());
        assertNull(t.take("m0", 1000L));
        assertEquals("id149", t.take("m149", 1000L));
        assertNull(t.take("m149", 1000L));   // 꺼내면서 지워진다
    }

    // ---------------------------------------------------------------- 로그·health

    @Test
    void TC036_logsAndHealthNeverContainCallbackDataLabelsReplyTextChatIdOrToken() {
        var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger("io.github.lib0823.devagent.messenger.telegram");
        Level before = logger.getLevel();
        logger.setLevel(Level.DEBUG);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            FakeApi api = new FakeApi();
            api.answerReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 400)", 400, 0));
            api.editReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 400)", 400, 0));
            TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
            a.sendSelf("글", List.of(List.of(new Choice("bad", "비밀라벨"), new Choice(ID_A, "비밀라벨2"))));
            a.promptSelf("입력", ID_B);
            receive(a, api, callback(10, CHAT, CHAT, true, ID_A), callback(11, 1, CHAT, true, ID_A), reply(12, 900, "비밀답장글"));
            a.clearChoices("321");

            String all = appender.list.stream().map(ILoggingEvent::getFormattedMessage).reduce("", String::concat)
                    + a.health().details() + a.health().summary();
            for (String secret : List.of(ID_A, ID_B, "비밀라벨", "비밀답장글", String.valueOf(CHAT), TOKEN)) {
                assertFalse(all.contains(secret), secret);
            }
            assertTrue(appender.list.stream().anyMatch(e -> e.getFormattedMessage().contains("callback accepted")));
            assertTrue(appender.list.stream().anyMatch(e -> e.getFormattedMessage().contains("callback rejected")));
        } finally {
            logger.detachAppender(appender);
            logger.setLevel(before);
        }
    }

    @Test
    void TC036_healthMakesNoHttpCall() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        int before = api.calls.size();
        a.health();
        assertEquals(before, api.calls.size());
    }
}
