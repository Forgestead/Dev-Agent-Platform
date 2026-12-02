package io.github.lib0823.devagent.messenger.telegram;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.lib0823.devagent.config.TelegramProperties;
import io.github.lib0823.devagent.messenger.SelfInbox;
import io.github.lib0823.devagent.platform.PortHealth;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** TC-018~020·TC-033: 가짜 Bot API(실제 Telegram 호출 없음)로 수신 해석·거르기·분할 전송·허용 대화 미설정을 확인한다. */
class TelegramMessengerAdapterTest {

    private static final String TOKEN = "111111:FAKE-token-for-tests";   // 시험용 가짜 값
    private static final long CHAT = 4242L;
    private static final ObjectMapper JSON = new ObjectMapper();

    /** 메서드별 대기열에서 응답(JsonNode 또는 RuntimeException)을 꺼내 주고 호출을 기록한다. */
    static class FakeApi implements TelegramApi {
        record Call(String method, Map<String, Object> params, Duration timeout) {
        }

        final List<Call> calls = new ArrayList<>();
        final Deque<Object> updatesReplies = new ArrayDeque<>();
        final Deque<Object> sendReplies = new ArrayDeque<>();
        final Deque<Object> menuReplies = new ArrayDeque<>();

        @Override
        public JsonNode call(String method, Map<String, Object> params, Duration timeout) {
            calls.add(new Call(method, params, timeout));
            Object r = switch (method) {
                case "getMe" -> json("{\"id\":777,\"is_bot\":true,\"first_name\":\"Dev\",\"username\":\"dev_bot\"}");
                case "getUpdates" -> updatesReplies.isEmpty() ? json("[]") : updatesReplies.poll();
                case "setMyCommands" -> menuReplies.isEmpty() ? json("true") : menuReplies.poll();
                case "sendMessage" -> sendReplies.isEmpty() ? json("{}") : sendReplies.poll();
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

    private static String update(long id, long chatId, String type, long fromId, boolean bot, String text) {
        return "{\"update_id\":" + id + ",\"message\":{\"message_id\":" + (id * 10) + ",\"date\":1700000000,"
                + "\"from\":{\"id\":" + fromId + ",\"is_bot\":" + bot + ",\"first_name\":\"Kim\",\"username\":\"kim\"},"
                + "\"chat\":{\"id\":" + chatId + ",\"type\":\"" + type + "\"}"
                + (text == null ? "" : ",\"text\":\"" + text + "\"") + "}}";
    }

    private static TelegramMessengerAdapter adapter(FakeApi api, String chatId, List<Long> sleeps) {
        return new TelegramMessengerAdapter(new TelegramProperties(TOKEN, chatId, null), api, sleeps::add);
    }

    /** connect() 까지 마친 어댑터(봇 id 777 — 커서는 "777:<offset>"). */
    private static TelegramMessengerAdapter connected(FakeApi api, String chatId) {
        TelegramMessengerAdapter a = adapter(api, chatId, new ArrayList<>());
        a.connect();
        return a;
    }

    /** 허용 대화 설정과 무관하게 message 를 만들되 추가 필드(전달 등)를 끼울 수 있는 update. */
    private static String updateWith(long id, long chatId, String text, String extraField) {
        return "{\"update_id\":" + id + ",\"message\":{\"message_id\":" + (id * 10) + ",\"date\":1700000000,"
                + "\"from\":{\"id\":55,\"is_bot\":false,\"first_name\":\"Kim\",\"username\":\"kim\"},"
                + "\"chat\":{\"id\":" + chatId + ",\"type\":\"private\"},\"text\":\"" + text + "\"" + extraField + "}}";
    }

    // ---------------------------------------------------------------- TC-018

    @Test
    void TC018_receivesAllowedUserTextsInOrderWithCursorAfterEachUpdate() {
        FakeApi api = new FakeApi();
        api.updatesReplies.add(json("[" + update(10, CHAT, "private", 55, false, "이슈 스캔") + "," + update(11, CHAT, "private", 55, false, "진행") + "]"));
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        SelfInbox in = a.receiveSelf("777:10", Duration.ofSeconds(25));

        assertEquals(List.of("이슈 스캔", "진행"), in.messages().stream().map(m -> m.message().body()).toList());
        assertEquals(List.of("777:11", "777:12"), in.messages().stream().map(m -> m.cursorAfter()).toList());
        assertEquals("777:12", in.nextCursor());
        var first = in.messages().get(0).message();
        assertEquals("100", first.id());
        assertEquals("55", first.senderId());
        assertEquals("Kim", first.senderName());
        assertNull(first.rawJson());
        Map<String, Object> p = api.of("getUpdates").get(0).params();
        assertEquals(10L, p.get("offset"));   // 커서의 offset 부분만 넘긴다
        assertEquals(25L, p.get("timeout"));
        assertEquals(List.of("message", "callback_query"), p.get("allowed_updates"));
        assertEquals(Duration.ofSeconds(35), api.of("getUpdates").get(0).timeout());   // HTTP 제한은 timeout + 10초
    }

    @Test
    void TC018_emptyResultKeepsCursor() {
        TelegramMessengerAdapter a = connected(new FakeApi(), String.valueOf(CHAT));
        SelfInbox in = a.receiveSelf("777:10", Duration.ofSeconds(1));
        assertTrue(in.messages().isEmpty());
        assertEquals("777:10", in.nextCursor());
    }

    @Test
    void TC018_healthMakesNoHttpCallAndShowsBotAndLastReceive() {
        FakeApi api = new FakeApi();
        api.updatesReplies.add(json("[" + update(10, CHAT, "private", 55, false, "hi") + "]"));
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        a.receiveSelf("777:10", Duration.ofSeconds(1));
        int before = api.calls.size();

        PortHealth h = a.health();

        assertEquals(before, api.calls.size());
        assertEquals(PortHealth.OK, h.status());
        assertTrue(h.summary().contains("@dev_bot") && h.summary().contains("허용 대화 설정됨") && h.summary().contains("마지막 수신"), h.summary());
        assertEquals("@dev_bot", h.details().get("bot"));
        assertEquals("set", h.details().get("chat"));
        assertFalse(h.details().containsKey("fix"));
        assertEquals("default", h.details().get("apiUrl"));
        assertFalse(h.details().toString().contains(String.valueOf(CHAT)));
        assertFalse(h.summary().contains(TOKEN) || h.details().toString().contains(TOKEN));
    }

    @Test
    void connectCallsGetMeOnlyOnceUntilReset() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = adapter(api, String.valueOf(CHAT), new ArrayList<>());
        assertEquals("0", a.selfId());
        a.connect();
        a.connect();
        assertEquals(1, api.of("getMe").size());
        assertEquals("777", a.selfId());
        a.reset();
        a.connect();
        assertEquals(2, api.of("getMe").size());
    }

    @Test
    void noTokenIsDownAndConnectFailsWithoutTokenText() {
        TelegramMessengerAdapter a = new TelegramMessengerAdapter(new TelegramProperties("", String.valueOf(CHAT), null), new FakeApi(), x -> { });
        assertEquals(PortHealth.DOWN, a.health().status());
        assertTrue(a.health().summary().contains("TELEGRAM_BOT_TOKEN 없음"));
        assertThrows(IllegalStateException.class, a::connect);
        assertThrows(IllegalStateException.class, () -> a.receiveSelf("1", Duration.ZERO));
    }

    @Test
    void receiveBeforeConnectFailsWithoutCallingApi() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = adapter(api, String.valueOf(CHAT), new ArrayList<>());
        assertThrows(IllegalStateException.class, () -> a.receiveSelf("777:1", Duration.ZERO));
        assertTrue(api.of("getUpdates").isEmpty());
    }

    // ---------------------------------------------------------------- TC-019 거르기

    @Test
    void TC019_dropsOtherChatsGroupsNonTextAndBotsButAdvancesCursor() {
        FakeApi api = new FakeApi();
        api.updatesReplies.add(json("[" + String.join(",",
                update(20, 999, "private", 5, false, "다른 대화"),
                update(21, CHAT, "group", 5, false, "그룹"),
                update(22, CHAT, "private", 5, false, null),
                update(23, CHAT, "private", 6, true, "봇 글"),
                update(24, CHAT, "private", 777, false, "봇 자신 id"),
                "{\"update_id\":25,\"edited_message\":{\"message_id\":1,\"chat\":{\"id\":" + CHAT + ",\"type\":\"private\"},\"text\":\"편집\"}}",
                update(26, CHAT, "private", 5, false, "정상")) + "]"));
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        SelfInbox in = a.receiveSelf("777:20", Duration.ofSeconds(1));

        assertEquals(List.of("정상"), in.messages().stream().map(m -> m.message().body()).toList());
        assertEquals("777:27", in.nextCursor());
        assertTrue(api.of("sendMessage").isEmpty(), "걸러진 글에는 답하지 않는다");
    }

    @Test
    void TC019_onlyDroppedUpdatesStillAdvanceCursor() {
        FakeApi api = new FakeApi();
        api.updatesReplies.add(json("[" + update(30, 999, "private", 5, false, "x") + "]"));
        SelfInbox in = connected(api, String.valueOf(CHAT)).receiveSelf("777:30", Duration.ofSeconds(1));
        assertTrue(in.messages().isEmpty());
        assertEquals("777:31", in.nextCursor());
    }

    @Test
    void forwardedAndViaBotMessagesFromAllowedChatAreNotPassedButCursorAdvances() {
        FakeApi api = new FakeApi();
        api.updatesReplies.add(json("[" + String.join(",",
                updateWith(80, CHAT, "전달1", ",\"forward_origin\":{\"type\":\"user\"}"),
                updateWith(81, CHAT, "전달2", ",\"forward_from\":{\"id\":9}"),
                updateWith(82, CHAT, "전달3", ",\"forward_from_chat\":{\"id\":-9}"),
                updateWith(83, CHAT, "전달4", ",\"forward_sender_name\":\"hidden\""),
                updateWith(84, CHAT, "전달5", ",\"forward_date\":1700000000"),
                updateWith(85, CHAT, "봇경유", ",\"via_bot\":{\"id\":9}"),
                updateWith(86, CHAT, "직접", "")) + "]"));
        SelfInbox in = connected(api, String.valueOf(CHAT)).receiveSelf("777:80", Duration.ofSeconds(1));
        assertEquals(List.of("직접"), in.messages().stream().map(m -> m.message().body()).toList());
        assertEquals("777:87", in.nextCursor());
    }

    // ---------------------------------------------------------------- 처음 시작 정책

    @Test
    void firstStartSkipsBacklogAndReturnsCursorAfterLast() {
        FakeApi api = new FakeApi();
        api.updatesReplies.add(json("[" + update(40, CHAT, "private", 5, false, "옛 명령") + "," + update(41, CHAT, "private", 5, false, "옛 명령2") + "]"));
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        SelfInbox in = a.receiveSelf(null, Duration.ofSeconds(25));

        assertTrue(in.messages().isEmpty());
        assertEquals("777:42", in.nextCursor());
        assertEquals(0L, api.of("getUpdates").get(0).params().get("timeout"));   // 기다리지 않는다
    }

    @Test
    void firstStartWithEmptyBacklogReturnsBotIdZeroCursorNotNull() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        assertEquals("777:0", a.receiveSelf(null, Duration.ofSeconds(25)).nextCursor());
        api.updatesReplies.add(json("[" + update(50, CHAT, "private", 5, false, "x") + "]"));
        assertEquals("777:51", a.receiveSelf("abc", Duration.ofSeconds(25)).nextCursor());
    }

    @Test
    void otherBotIdOrLegacyNumericCursorIsTreatedAsFirstStart() {
        for (String cursor : new String[] {"999:10", "10", "777:abc", "777:-5", "777"}) {
            FakeApi api = new FakeApi();
            api.updatesReplies.add(json("[" + update(60, CHAT, "private", 5, false, "옛 명령") + "]"));
            SelfInbox in = connected(api, String.valueOf(CHAT)).receiveSelf(cursor, Duration.ofSeconds(25));
            assertTrue(in.messages().isEmpty(), cursor);
            assertEquals("777:61", in.nextCursor(), cursor);
            assertEquals(0L, api.of("getUpdates").get(0).params().get("timeout"), cursor);
        }
    }

    @Test
    void firstStartDrainsMoreThanOnePage() {
        FakeApi api = new FakeApi();
        StringBuilder page = new StringBuilder("[");
        for (int i = 0; i < TelegramMessengerAdapter.UPDATE_LIMIT; i++) {
            page.append(i == 0 ? "" : ",").append(update(100 + i, CHAT, "private", 5, false, "x"));
        }
        api.updatesReplies.add(json(page.append("]").toString()));
        api.updatesReplies.add(json("[" + update(300, CHAT, "private", 5, false, "끝") + "]"));
        SelfInbox in = connected(api, String.valueOf(CHAT)).receiveSelf(null, Duration.ofSeconds(25));
        assertTrue(in.messages().isEmpty());
        assertEquals("777:301", in.nextCursor());
        assertEquals(200L, api.of("getUpdates").get(1).params().get("offset"));
    }

    // ---------------------------------------------------------------- TC-033 허용 대화 미설정·숫자 아님

    @Test
    void TC033_unsetOrNonNumericChatPassesNothingButAdvancesCursorAndShowsPairingCode() {
        for (String chat : new String[] {"", null, "my_bot_name"}) {
            FakeApi api = new FakeApi();
            api.updatesReplies.add(json("[" + update(60, CHAT, "private", 5, false, "이슈 스캔") + "," + update(61, 321, "private", 9, false, "나중 글") + "]"));
            TelegramMessengerAdapter a = connected(api, chat);

            PortHealth before = a.health();
            assertEquals(PortHealth.WARN, before.status());
            assertEquals(chat == null || chat.isEmpty() ? "unset" : "invalid", before.details().get("chat"));
            String code = a.pairingCode();
            assertEquals(TelegramMessengerAdapter.CODE_LENGTH, code.length());
            assertTrue(code.chars().allMatch(c -> TelegramMessengerAdapter.CODE_ALPHABET.indexOf(c) >= 0), code);
            assertTrue(String.valueOf(before.details().get("fix")).contains("코드 " + code), "받기 전 fix 에 코드");
            assertFalse(before.details().toString().contains("my_bot_name"));

            SelfInbox in = a.receiveSelf("777:60", Duration.ofSeconds(1));

            assertTrue(in.messages().isEmpty());
            assertEquals("777:62", in.nextCursor());
            String fix = String.valueOf(a.health().details().get("fix"));
            assertTrue(fix.contains("코드 " + code) && !fix.contains("id 321"), "코드 없는 글은 후보가 아니다: " + fix);
            assertFalse(fix.contains(TOKEN));
        }
    }

    @Test
    void pairingCodeAlphabetExcludesConfusingCharsAndCodesDiffer() {
        assertTrue("0O1IL".chars().noneMatch(c -> TelegramMessengerAdapter.CODE_ALPHABET.indexOf(c) >= 0));
        TelegramMessengerAdapter a = adapter(new FakeApi(), "", new ArrayList<>());
        TelegramMessengerAdapter b = adapter(new FakeApi(), "", new ArrayList<>());
        assertNotEquals(a.pairingCode(), b.pairingCode());
        assertNull(adapter(new FakeApi(), String.valueOf(CHAT), new ArrayList<>()).pairingCode(), "허용 대화가 있으면 코드 없음");
    }

    @Test
    void pairingOnlyMessageEqualToCodeBecomesCandidateIgnoringCaseAndSpaces() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, "");
        String code = a.pairingCode();
        api.updatesReplies.add(json("[" + String.join(",",
                update(70, 555, "group", 5, false, code),                       // 그룹
                update(71, 556, "private", 6, true, code),                      // 봇
                update(72, 557, "private", 7, false, "아무 글"),                 // 코드 아님
                update(73, 321, "private", 9, false, "  " + code.toLowerCase() + " ")) + "]"));   // 공백·소문자
        SelfInbox in = a.receiveSelf("777:70", Duration.ofSeconds(1));
        assertTrue(in.messages().isEmpty(), "코드 글도 명령으로는 넘기지 않는다");
        String fix = String.valueOf(a.health().details().get("fix"));
        assertTrue(fix.contains("id 321") && fix.contains("Kim, @kim") && fix.contains("TELEGRAM_CHAT_ID"), fix);
        assertFalse(fix.contains(code) || fix.contains(TOKEN));
    }

    @Test
    void pairingLastMatchingCodeWinsAndForwardedCodeIsNotCandidate() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, "");
        String code = a.pairingCode();
        api.updatesReplies.add(json("[" + String.join(",",
                updateWith(80, 111, code, ""),
                updateWith(81, 222, code, ""),
                updateWith(82, 333, code, ",\"forward_origin\":{\"type\":\"user\"}"),
                updateWith(83, 444, code, ",\"via_bot\":{\"id\":9}")) + "]"));
        a.receiveSelf("777:80", Duration.ofSeconds(1));
        String fix = String.valueOf(a.health().details().get("fix"));
        assertTrue(fix.contains("id 222") && !fix.contains("id 333") && !fix.contains("id 444"), fix);
    }

    @Test
    void pairingCandidateFoundDuringFirstStartDrainToo() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, "");
        api.updatesReplies.add(json("[" + update(90, 321, "private", 9, false, a.pairingCode()) + "]"));
        SelfInbox in = a.receiveSelf(null, Duration.ofSeconds(25));
        assertTrue(in.messages().isEmpty());
        assertTrue(String.valueOf(a.health().details().get("fix")).contains("id 321"));
    }

    @Test
    void candidateNameStripsControlAndFormatCharsAndCapsAt64() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, "");
        String evil = "A\u202EB\u200BC\\n\\u0007" + "x".repeat(100);   // RLO·ZWSP·제어문자
        api.updatesReplies.add(json("[{\"update_id\":95,\"message\":{\"message_id\":1,\"date\":1700000000,"
                + "\"from\":{\"id\":5,\"is_bot\":false,\"first_name\":\"" + evil + "\"},"
                + "\"chat\":{\"id\":321,\"type\":\"private\"},\"text\":\"" + a.pairingCode() + "\"}}]"));
        a.receiveSelf("777:95", Duration.ofSeconds(1));
        String fix = String.valueOf(a.health().details().get("fix"));
        String name = fix.substring(fix.indexOf('(') + 1, fix.indexOf(", 20"));
        assertTrue(name.startsWith("ABCxxx"), name);
        assertTrue(name.length() <= TelegramMessengerAdapter.MAX_NAME_CHARS, name);
        assertTrue(name.chars().noneMatch(c -> Character.getType(c) == Character.CONTROL || Character.getType(c) == Character.FORMAT), name);
    }

    @Test
    void sanitizeFallsBackWhenNothingLeft() {
        assertEquals("이름 없음", TelegramMessengerAdapter.sanitize("\u200B\u202E"));
        assertEquals(64, TelegramMessengerAdapter.sanitize("y".repeat(200)).length());
    }

    @Test
    void apiUrlDetailsAndWarnForNonDefaultAddress() {
        FakeApi api = new FakeApi();
        for (String[] c : new String[][] {{"https://proxy.example.invalid", "custom"}, {"http://127.0.0.1:9", "insecure-loopback"}}) {
            TelegramMessengerAdapter a = new TelegramMessengerAdapter(new TelegramProperties(TOKEN, String.valueOf(CHAT), c[0]), api, x -> { });
            PortHealth h = a.health();
            assertEquals(PortHealth.WARN, h.status(), c[1]);
            assertEquals(c[1], h.details().get("apiUrl"));
            assertTrue(String.valueOf(h.details().get("fix")).contains("TELEGRAM_API_URL"));
            assertFalse(h.details().toString().contains("example.invalid") || h.details().toString().contains("127.0.0.1"), "주소 원문 없음");
        }
        // 미설정 fix 가 API 주소 안내보다 우선
        PortHealth unset = new TelegramMessengerAdapter(new TelegramProperties(TOKEN, "", "http://127.0.0.1:9"), api, x -> { }).health();
        assertTrue(String.valueOf(unset.details().get("fix")).contains("코드 "));
        assertEquals("insecure-loopback", unset.details().get("apiUrl"));
    }

    @Test
    void TC033_sendSelfWithoutChatThrowsMessageWithoutTokenOrUrl() {
        TelegramMessengerAdapter a = adapter(new FakeApi(), "bot_name", new ArrayList<>());
        IllegalStateException e = assertThrows(IllegalStateException.class, () -> a.sendSelf("알림"));
        assertTrue(e.getMessage().contains("TELEGRAM_CHAT_ID 미설정"));
        assertFalse(e.getMessage().contains(TOKEN) || e.getMessage().contains("http"));
    }

    // ---------------------------------------------------------------- TC-020 전송

    @Test
    void TC020_longTextIsSplitInOrderEachWithinLimit() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = adapter(api, String.valueOf(CHAT), new ArrayList<>());
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 9; i++) {
            sb.append(String.valueOf(i).repeat(1000)).append('\n');
        }

        a.sendSelf(sb.toString());

        List<FakeApi.Call> sends = api.of("sendMessage");
        assertTrue(sends.size() >= 3, "여러 건으로 나뉘어야 한다: " + sends.size());
        StringBuilder joined = new StringBuilder();
        for (FakeApi.Call c : sends) {
            String t = (String) c.params().get("text");
            assertTrue(t.length() <= TelegramMessengerAdapter.MAX_CHUNK && t.length() < 4096);
            assertEquals(CHAT, c.params().get("chat_id"));
            assertFalse(c.params().containsKey("parse_mode"), "평문 전송");
            assertEquals(Map.of("is_disabled", true), c.params().get("link_preview_options"));
            joined.append(t).append('\n');
        }
        assertEquals(sb.toString().strip(), joined.toString().strip());   // 순서·내용 보존
        assertTrue(((String) sends.get(0).params().get("text")).startsWith("0"));
    }

    @Test
    void TC020_splitNeverCutsSurrogatePairAndHandlesNoNewline() {
        String emoji = "😀";   // UTF-16 2단위
        String text = emoji.repeat(2001);   // 4002 단위, 줄바꿈 없음
        List<String> parts = TelegramMessengerAdapter.split(text, TelegramMessengerAdapter.MAX_CHUNK);
        assertEquals(text, String.join("", parts));
        for (String p : parts) {
            assertTrue(p.length() <= TelegramMessengerAdapter.MAX_CHUNK);
            assertFalse(Character.isHighSurrogate(p.charAt(p.length() - 1)));
            assertFalse(Character.isLowSurrogate(p.charAt(0)));
        }
    }

    @Test
    void shortTextIsSentOnceAndBlankIsSkipped() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = adapter(api, String.valueOf(CHAT), new ArrayList<>());
        a.sendSelf("  ");
        a.sendSelf(null);
        a.sendSelf("*bold* _x_ [link]");
        assertEquals(1, api.of("sendMessage").size());
        assertEquals("*bold* _x_ [link]", api.of("sendMessage").get(0).params().get("text"));
    }

    @Test
    void rateLimited429WaitsRetryAfterOnceThenSucceeds() {
        FakeApi api = new FakeApi();
        api.sendReplies.add(new TelegramApiException("Telegram sendMessage 실패: HTTP 429", 429, 3));
        List<Long> sleeps = new ArrayList<>();
        adapter(api, String.valueOf(CHAT), sleeps).sendSelf("hi");
        assertEquals(List.of(3000L), sleeps);
        assertEquals(2, api.of("sendMessage").size());
    }

    @Test
    void rateLimited429CapsWaitAndGivesUpAfterOneRetry() {
        FakeApi api = new FakeApi();
        api.sendReplies.add(new TelegramApiException("x", 429, 999));
        api.sendReplies.add(new TelegramApiException("y", 429, 1));
        List<Long> sleeps = new ArrayList<>();
        TelegramMessengerAdapter a = adapter(api, String.valueOf(CHAT), sleeps);
        assertThrows(TelegramApiException.class, () -> a.sendSelf("hi"));
        assertEquals(List.of(10_000L), sleeps);
        assertEquals(2, api.of("sendMessage").size());
    }

    @Test
    void otherFailuresAreNotRetried() {
        FakeApi api = new FakeApi();
        api.sendReplies.add(new TelegramApiException("x", 400, 0));
        TelegramMessengerAdapter a = adapter(api, String.valueOf(CHAT), new ArrayList<>());
        assertThrows(TelegramApiException.class, () -> a.sendSelf("hi"));
        assertEquals(1, api.of("sendMessage").size());
    }

    // ---------------------------------------------------------------- TC-034 (T-035)

    private static final String FAKE_API_URL = "http://127.0.0.1:1";

    /** 허용 대화에서 온 글 하나(update_id 20)를 받는다. 본문에 큰따옴표·역슬래시가 없는 글만. */
    private static SelfInbox feed(FakeApi api, TelegramMessengerAdapter a, long chat, String text) {
        api.updatesReplies.add(json("[" + updateWith(20, chat, text, "") + "]"));
        return a.receiveSelf("777:20", Duration.ofSeconds(1));
    }

    private static List<String> bodies(SelfInbox in) {
        return in.messages().stream().map(m -> m.message().body()).toList();
    }

    @Test
    void TC034_connectRegistersMenuOnceWithChatScopeAndStaysRegisteredAcrossReset() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));

        var calls = api.of("setMyCommands");
        assertEquals(1, calls.size());
        assertEquals(Map.of("type", "chat", "chat_id", CHAT), calls.get(0).params().get("scope"));
        @SuppressWarnings("unchecked")
        List<Map<String, String>> cmds = (List<Map<String, String>>) calls.get(0).params().get("commands");
        assertEquals(TelegramCommands.TABLE.size(), cmds.size());
        assertTrue(cmds.size() <= 100);
        for (Map<String, String> c : cmds) {
            assertTrue(c.get("command").matches("^[a-z0-9_]{1,32}$"), c.get("command"));
            int len = c.get("description").length();
            assertTrue(len >= 1 && len <= 256);
            assertTrue(c.get("description").codePoints().anyMatch(cp -> cp >= 0xAC00 && cp <= 0xD7A3), "한글 설명");
        }
        assertEquals("registered", a.health().details().get("commands"));

        a.reset();
        a.connect();
        assertEquals(1, api.of("setMyCommands").size());
        assertEquals(2, api.of("getMe").size());
    }

    @Test
    void TC034_registrationFailureDoesNotBreakConnectAndRetriesOnNextConnectWithoutLeaks() {
        var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(TelegramMessengerAdapter.class);
        var appender = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            FakeApi api = new FakeApi();
            api.menuReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 500)", 500, 0));
            long[] now = {1_000_000L};
            TelegramMessengerAdapter a = new TelegramMessengerAdapter(
                    new TelegramProperties(TOKEN, String.valueOf(CHAT), null), api, x -> { }, () -> now[0]);
            a.connect();   // 예외 없음

            PortHealth h = a.health();
            assertEquals("failed", h.details().get("commands"));
            a.connect();   // 10분 안: 이미 연결된 상태여도 재시도하지 않음
            a.reset();
            a.connect();   // 재연결 경로도 마찬가지
            assertEquals(1, api.of("setMyCommands").size());
            now[0] += TelegramMessengerAdapter.COMMANDS_RETRY_MS;
            a.connect();   // 10분 뒤: 재시도 성공
            assertEquals(2, api.of("setMyCommands").size());
            assertEquals("registered", a.health().details().get("commands"));

            String logs = appender.list.stream().map(e -> e.getFormattedMessage()).reduce("", String::concat);
            String all = logs + h.details() + h.summary();
            assertFalse(all.contains(TOKEN));
            assertFalse(all.contains(String.valueOf(CHAT)));
            assertFalse(all.contains(FAKE_API_URL));
            assertTrue(logs.contains("TelegramApiException"));
            long warns = appender.list.stream().filter(e -> e.getLevel() == ch.qos.logback.classic.Level.WARN
                    && e.getFormattedMessage().contains("등록 실패")).count();
            assertEquals(1, warns);
            assertTrue(appender.list.stream().anyMatch(e -> e.getLevel() == ch.qos.logback.classic.Level.INFO
                    && e.getFormattedMessage().contains("등록 성공")));
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void TC034_repeatedFailuresWarnOnlyOnceAndLaterOnesAreDebug() {
        var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(TelegramMessengerAdapter.class);
        var appender = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            FakeApi api = new FakeApi();
            api.menuReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 400)", 400, 0));
            api.menuReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 400)", 400, 0));
            long[] now = {5L};
            TelegramMessengerAdapter a = new TelegramMessengerAdapter(
                    new TelegramProperties(TOKEN, String.valueOf(CHAT), null), api, x -> { }, () -> now[0]);
            a.connect();
            now[0] += TelegramMessengerAdapter.COMMANDS_RETRY_MS;
            a.connect();   // 두 번째 실패
            assertEquals(2, api.of("setMyCommands").size());
            assertEquals("failed", a.health().details().get("commands"));
            assertEquals(1, appender.list.stream().filter(e -> e.getLevel() == ch.qos.logback.classic.Level.WARN).count());
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void TC034_refArgumentMisuseGetsUsageReplyNotForwarded() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        api.updatesReplies.add(json("[" + updateWith(20, CHAT, "/go shop", "") + ","
                + updateWith(21, CHAT, "/stop shop#1 지금", "") + ","
                + updateWith(22, CHAT, "/go shop#1 좋습니다", "") + "]"));
        SelfInbox in = a.receiveSelf("777:20", Duration.ofSeconds(1));
        assertTrue(in.messages().isEmpty());
        var sent = api.of("sendMessage");
        assertEquals(3, sent.size());
        assertEquals("사용법: /go [repo#n]", sent.get(0).params().get("text"));
        assertEquals("사용법: /stop [repo#n]", sent.get(1).params().get("text"));
        assertEquals("사용법: /go [repo#n]", sent.get(2).params().get("text"));
    }

    @Test
    void TC034_noRegistrationAndNoConversionWhenChatNotConfigured() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, null);
        assertTrue(api.of("setMyCommands").isEmpty());
        assertEquals("skipped", a.health().details().get("commands"));
        api.updatesReplies.add(json("[" + update(20, CHAT, "private", 55, false, "/scan") + "]"));
        SelfInbox in = a.receiveSelf("777:20", Duration.ofSeconds(1));
        assertTrue(in.messages().isEmpty());
        assertEquals("777:21", in.nextCursor());
        assertTrue(api.of("sendMessage").isEmpty());
    }

    @Test
    void TC034_translatesSlashCommandKeepingIdAndSender() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        SelfInbox in = feed(api, a, CHAT, "/scan");
        var m = in.messages().get(0).message();
        assertEquals("이슈 스캔", m.body());
        assertEquals("200", m.id());
        assertEquals("55", m.senderId());
        assertEquals("777:21", in.messages().get(0).cursorAfter());
    }

    @Test
    void TC034_slashTextFromOtherChatOrForwardedIsDroppedSilently() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        api.updatesReplies.add(json("[" + updateWith(20, CHAT + 1, "/scan", "") + ","
                + updateWith(21, CHAT, "/scan", ",\"forward_origin\":{\"type\":\"user\"}") + "]"));
        SelfInbox in = a.receiveSelf("777:20", Duration.ofSeconds(1));
        assertTrue(in.messages().isEmpty());
        assertEquals("777:22", in.nextCursor());
        assertTrue(api.of("sendMessage").isEmpty());
    }

    @Test
    void TC034_unknownHelpAndEmptyFeedbackAreAnsweredByAdapterNotForwarded() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        api.updatesReplies.add(json("[" + updateWith(20, CHAT, "/nope", "") + "," + updateWith(21, CHAT, "/help", "") + ","
                + updateWith(22, CHAT, "/feedback", "") + "," + updateWith(23, CHAT, "/scan@other_bot", "") + "]"));
        SelfInbox in = a.receiveSelf("777:20", Duration.ofSeconds(1));
        assertTrue(in.messages().isEmpty());
        assertEquals("777:24", in.nextCursor());
        var sent = api.of("sendMessage");
        assertEquals(4, sent.size());
        assertEquals(TelegramCommands.UNKNOWN_REPLY, sent.get(0).params().get("text"));
        assertEquals(TelegramCommands.helpText(), sent.get(1).params().get("text"));
        assertEquals(TelegramCommands.FEEDBACK_USAGE, sent.get(2).params().get("text"));
        assertEquals(TelegramCommands.UNKNOWN_REPLY, sent.get(3).params().get("text"));
    }

    @Test
    void TC034_ownBotSuffixIsAcceptedCaseInsensitively() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        assertEquals(List.of("이슈 스캔"), bodies(feed(api, a, CHAT, "/SCAN@Dev_Bot")));
    }

    @Test
    void TC034_replyFailureDoesNotStopReceiving() {
        FakeApi api = new FakeApi();
        api.sendReplies.add(new TelegramApiException("Bot API 호출 실패(HTTP 500)", 500, 0));
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        api.updatesReplies.add(json("[" + updateWith(20, CHAT, "/nope", "") + "," + updateWith(21, CHAT, "/scan", "") + "]"));
        SelfInbox in = a.receiveSelf("777:20", Duration.ofSeconds(1));
        assertEquals(List.of("이슈 스캔"), bodies(in));
        assertEquals("777:22", in.nextCursor());
    }

    @Test
    void TC034_plainTextPassesThroughUnchanged() {
        FakeApi api = new FakeApi();
        TelegramMessengerAdapter a = connected(api, String.valueOf(CHAT));
        assertEquals(List.of("진행"), bodies(feed(api, a, CHAT, "진행")));
    }
}
