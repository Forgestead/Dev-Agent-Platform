package io.github.lib0823.devagent.messenger.telegram;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.lib0823.devagent.config.TelegramProperties;
import io.github.lib0823.devagent.messenger.Choice;
import io.github.lib0823.devagent.messenger.IncomingMessage;
import io.github.lib0823.devagent.messenger.MessengerPort;
import io.github.lib0823.devagent.messenger.SelfInbox;
import io.github.lib0823.devagent.messenger.SelfMessage;
import io.github.lib0823.devagent.platform.PortHealth;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.LongConsumer;
import java.util.function.LongSupplier;

/**
 * Telegram 메신저 어댑터({@code platform.messenger=telegram}). 봇과의 <b>1:1 대화 하나</b>가 "자기 대화"다.
 * 수신은 Bot API {@code getUpdates} long polling(커서 = offset), 전송은 {@code sendMessage}(평문).
 * <ul>
 *   <li>허용 대화(TELEGRAM_CHAT_ID)가 비었거나 숫자가 아니면 기동·수신은 하되 <b>어떤 글도 넘기지 않는다</b>(커서는 전진).
 *       대신 시작 때 만든 <b>페어링 코드</b>(메모리에만)를 {@code health().details.fix} 로 안내하고, 그 코드를 본문으로 보낸
 *       1:1 대화의 id·이름·시각만 기억해 다시 안내한다(코드가 다른 글은 후보가 되지 않는다).</li>
 *   <li>커서 = {@code <봇 id>:<offset>}. 형식이 아니거나 봇 id 가 다르거나 커서가 없으면(처음 시작·토큰 교체) 쌓여 있던 update 를
 *       명령으로 처리하지 않고 건너뛴다.</li>
 *   <li>전달(forward)·봇 경유(via_bot) 글은 허용 대화에서도 버린다.</li>
 *   <li>토큰·대화 id 는 로그·예외·health 에 싣지 않는다(예외는 {@link TelegramApiException} — cause 없음).</li>
 * </ul>
 */
@Component
@ConditionalOnProperty(prefix = "platform", name = "messenger", havingValue = "telegram")
public class TelegramMessengerAdapter implements MessengerPort {

    public static final String PROVIDER = "telegram";

    /** sendMessage 한 건의 글자 수 한도(4096)보다 작게 잡은 분할 단위(UTF-16 단위). */
    static final int MAX_CHUNK = 4000;
    /** getUpdates 한 번에 받는 최대 update 수(Bot API 한도). */
    static final int UPDATE_LIMIT = 100;
    /** 처음 시작 때 쌓인 update 를 비우는 호출 상한(100건 × 상한). */
    static final int MAX_DRAIN_CALLS = 50;
    static final int HTTP_MARGIN_SECONDS = 10;
    /** 429 의 retry_after 를 기다리는 상한(초). */
    static final int MAX_RETRY_AFTER_SECONDS = 10;
    private static final Duration SHORT_CALL = Duration.ofSeconds(15);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final String NO_CHAT_MESSAGE = "TELEGRAM_CHAT_ID 미설정 — 설치 점검 참고";
    /** 페어링 코드: 헷갈리는 글자(0 O 1 I L)를 뺀 영대문자·숫자 8자. */
    static final String CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    static final int CODE_LENGTH = 8;
    /** 후보 이름(안내 문구에 들어가는 표시)의 최대 글자 수. */
    static final int MAX_NAME_CHARS = 64;
    /** 전달·봇 경유 글임을 나타내는 message 필드(하나라도 있으면 버림). */
    private static final List<String> FORWARD_FIELDS = List.of(
            "forward_origin", "forward_from", "forward_from_chat", "forward_sender_name", "forward_date", "via_bot");
    /** setMyCommands 실패 뒤 다시 부르기까지의 최소 간격(06 §4.2 규칙 2). */
    static final long COMMANDS_RETRY_MS = 10 * 60 * 1000L;
    private static final String COMMANDS_REGISTERED = "registered";
    private static final String COMMANDS_FAILED = "failed";
    private static final java.util.regex.Pattern DIGITS = java.util.regex.Pattern.compile("\\d{1,18}");
    private static final SecureRandom RANDOM = new SecureRandom();

    private static final Logger log = LoggerFactory.getLogger(TelegramMessengerAdapter.class);

    private final TelegramProperties props;
    private final TelegramApi api;
    private final LongConsumer sleeper;
    private final LongSupplier clock;
    private final Long allowedChatId;
    /** 허용 대화가 없을 때만 있는 페어링 코드(메모리에만 — 로그·DB·파일에 쓰지 않는다). */
    private final String pairingCode;

    private volatile boolean connected;
    private volatile String botId = "0";
    private volatile String botLabel;
    /** getMe 의 username(@ 없이) — {@code /명령@이름} 확인용. */
    private volatile String botUsername;
    /** setMyCommands 결과: pending(연결 전) / registered / failed / skipped(허용 대화 없음). */
    private volatile String commandsState = "pending";
    /** 마지막 setMyCommands 실패 시각(밀리초). */
    private volatile long commandsFailedAt;
    private volatile OffsetDateTime lastReceiveAt;
    private volatile Candidate candidate;
    /** 답장 입력 연결표(요청 글 id → 입력 id, 메모리에만). */
    private final TelegramChoices choices = TelegramChoices.create();

    /** 페어링 코드를 보낸 1:1 대화(메모리에만 — 설치 점검 안내용). */
    private record Candidate(long chatId, String name, OffsetDateTime at) {
    }

    @Autowired
    public TelegramMessengerAdapter(TelegramProperties props) {
        this(props, new TelegramHttpApi(props), TelegramMessengerAdapter::sleepMillis, System::currentTimeMillis);
    }

    /** 시험용: 가짜 API·대기 함수를 넣는다(생성자가 둘이라 공개 쪽에 @Autowired). */
    TelegramMessengerAdapter(TelegramProperties props, TelegramApi api, LongConsumer sleeper) {
        this(props, api, sleeper, System::currentTimeMillis);
    }

    /** 시험용: 시각(밀리초)까지 주입한다. */
    TelegramMessengerAdapter(TelegramProperties props, TelegramApi api, LongConsumer sleeper, LongSupplier clock) {
        this.props = props;
        this.api = api;
        this.sleeper = sleeper;
        this.clock = clock;
        this.allowedChatId = props.allowedChatId();
        this.pairingCode = allowedChatId == null ? newPairingCode() : null;
        if (allowedChatId == null) {
            log.warn("TELEGRAM_CHAT_ID 미설정 또는 숫자 아님 — 수신한 글은 명령으로 처리하지 않습니다(설치 점검의 안내 참고)");
        }
    }

    @Override
    public String provider() {
        return PROVIDER;
    }

    // ---------------------------------------------------------------- 상태

    @Override
    public PortHealth health() {
        String chat = props.chatId() == null || props.chatId().isBlank() ? "unset" : allowedChatId == null ? "invalid" : "set";
        String last = lastReceiveAt == null ? null : lastReceiveAt.format(TIME);
        String apiKind = apiUrlKind(props.apiBase());
        PortHealth h;
        if (!props.hasToken()) {
            h = PortHealth.of(PROVIDER, PortHealth.DOWN, "TELEGRAM_BOT_TOKEN 없음");
        } else if (allowedChatId == null) {
            h = PortHealth.of(PROVIDER, PortHealth.WARN, "허용 대화 미설정 — 설치 점검의 안내대로 TELEGRAM_CHAT_ID 를 넣으세요");
            h.with("fix", fixText());   // 미설정 안내가 API 주소 안내보다 먼저
        } else if (!"default".equals(apiKind)) {
            h = PortHealth.of(PROVIDER, PortHealth.WARN, "기본이 아닌 Bot API 주소를 쓰는 중(" + apiKind + ")");
            h.with("fix", "TELEGRAM_API_URL 을 지우면 기본 주소를 씁니다");
        } else {
            h = PortHealth.of(PROVIDER, PortHealth.OK, (botLabel == null ? "봇 확인 전" : botLabel) + " · 허용 대화 설정됨 · 마지막 수신 " + (last == null ? "없음" : last));
        }
        String commands = allowedChatId == null ? "skipped" : commandsState;
        return h.with("bot", botLabel).with("chat", chat).with("lastReceiveAt", last).with("apiUrl", apiKind)
                .with("commands", commands);
    }

    /** 주소 원문은 싣지 않고 종류만: default / insecure-loopback(평문 http) / custom. */
    static String apiUrlKind(String base) {
        if (TelegramProperties.DEFAULT_API_URL.equals(base)) {
            return "default";
        }
        return base.regionMatches(true, 0, "http://", 0, 7) ? "insecure-loopback" : "custom";
    }

    private String fixText() {
        Candidate c = candidate;
        if (c == null) {
            return "Telegram 에서 봇에게 1:1 로 코드 " + pairingCode + " 를 보낸 뒤 설치 점검을 다시 실행하세요";
        }
        return "코드를 보낸 1:1 대화: id " + c.chatId() + " (" + c.name() + ", " + c.at().format(TIME)
                + ") — 이 값을 .env 의 TELEGRAM_CHAT_ID 에 넣고 재시작하세요";
    }

    private static String newPairingCode() {
        StringBuilder sb = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
        }
        return sb.toString();
    }

    /** 시험용: 이 어댑터의 페어링 코드(허용 대화가 있으면 null). */
    String pairingCode() {
        return pairingCode;
    }

    @Override
    public String selfId() {
        return botId;
    }

    @Override
    public void connect() {
        requireToken();
        if (connected) {
            if (COMMANDS_FAILED.equals(commandsState)) {
                registerCommands();   // 실패했으면 다음 connect() 에서 다시 시도
            }
            return;
        }
        JsonNode me = api.call("getMe", Map.of(), SHORT_CALL);
        botId = me.path("id").asText("0");
        String username = me.path("username").asText("");
        botLabel = username.isBlank() ? me.path("first_name").asText("bot") : "@" + username;
        botUsername = username.isBlank() ? null : username;
        connected = true;
        registerCommands();
    }

    /**
     * 허용 대화 하나에만 {@code /} 메뉴를 등록한다(06 §4.2 규칙 2). 같은 프로세스에서 성공했으면 다시 부르지 않는다.
     * 실패는 연결 실패가 아니다: 예외 종류(와 HTTP 상태)만 WARN 으로 남긴다(토큰·주소·chat id·본문 없음).
     */
    private void registerCommands() {
        if (allowedChatId == null || COMMANDS_REGISTERED.equals(commandsState)) {
            return;
        }
        boolean retry = COMMANDS_FAILED.equals(commandsState);
        if (retry && clock.getAsLong() - commandsFailedAt < COMMANDS_RETRY_MS) {
            return;   // connect() 는 수신·전송마다 불리므로 실패 뒤 10분은 다시 부르지 않는다
        }
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("commands", TelegramCommands.menu());
        p.put("scope", Map.of("type", "chat", "chat_id", allowedChatId));
        try {
            api.call("setMyCommands", p, SHORT_CALL);
            commandsState = COMMANDS_REGISTERED;
            if (retry) {
                log.info("Telegram / 명령 메뉴 등록 성공(이전 실패 뒤 재시도)");
            }
        } catch (RuntimeException e) {
            commandsState = COMMANDS_FAILED;
            commandsFailedAt = clock.getAsLong();
            String status = e instanceof TelegramApiException t ? " HTTP " + t.status() : "";
            String name = e.getClass().getSimpleName();
            if (retry) {
                log.debug("Telegram / 명령 메뉴 재등록 실패({}{})", name, status);
            } else {
                log.warn("Telegram / 명령 메뉴 등록 실패({}{}) — 한글 명령은 그대로 동작합니다", name, status);
            }
        }
    }

    @Override
    public void reset() {
        connected = false;
    }

    // ---------------------------------------------------------------- 수신

    @Override
    public SelfInbox receiveSelf(String cursor, Duration timeout) {
        requireToken();
        String bot = requireBotId();
        Long offset = parseCursor(cursor, bot);
        if (offset == null) {
            return skipBacklog(bot);
        }
        long seconds = Math.max(0, timeout == null ? 0 : timeout.toSeconds());
        JsonNode updates = getUpdates(offset, seconds);
        if (updates.isEmpty()) {
            return SelfInbox.empty(cursor);
        }
        List<SelfMessage> out = new ArrayList<>();
        long next = offset;
        for (JsonNode u : updates) {
            long id = u.path("update_id").asLong(-1);
            if (id < 0) {
                continue;
            }
            next = Math.max(next, id + 1);
            IncomingMessage m = accept(u);
            if (m != null) {
                out.add(new SelfMessage(m, cursorOf(bot, id + 1)));
            }
        }
        if (!out.isEmpty()) {
            lastReceiveAt = OffsetDateTime.now();
            log.debug("Telegram 수신 {}건", out.size());
        }
        return new SelfInbox(out, cursorOf(bot, next));
    }

    /**
     * 처음 시작(커서 없음·형식 아님·다른 봇): 쌓인 update 를 글 0건으로 비우고 마지막 update_id+1 만 커서로 돌려준다.
     * 대기 update 가 없으면 offset 0(= 확인하지 않은 update 부터)을 돌려줘 이후 long polling 으로 넘어가게 한다.
     */
    private SelfInbox skipBacklog(String bot) {
        long next = 0;
        Long offset = null;
        for (int i = 0; i < MAX_DRAIN_CALLS; i++) {
            JsonNode updates = getUpdates(offset, 0);
            long last = -1;
            for (JsonNode u : updates) {
                last = Math.max(last, u.path("update_id").asLong(-1));
                remember(u);   // 페어링 후보만 갱신, 명령으로는 넘기지 않는다
            }
            if (last >= 0) {
                next = last + 1;
                offset = next;
            }
            if (updates.size() < UPDATE_LIMIT) {
                break;
            }
        }
        return new SelfInbox(List.of(), cursorOf(bot, next));
    }

    private static String cursorOf(String bot, long offset) {
        return bot + ":" + offset;
    }

    /** 커서가 지금 봇의 {@code <봇 id>:<offset>} 이면 offset, 아니면(없음·형식 아님·다른 봇·예전 숫자 커서) null. */
    private static Long parseCursor(String cursor, String bot) {
        if (cursor == null || cursor.isBlank()) {
            return null;
        }
        String prefix = bot + ":";
        String c = cursor.strip();
        if (!c.startsWith(prefix)) {
            return null;
        }
        try {
            long offset = Long.parseLong(c.substring(prefix.length()));
            return offset < 0 ? null : offset;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String requireBotId() {
        String id = botId;
        if ("0".equals(id)) {
            throw new IllegalStateException("봇 확인 전 — connect() 필요");
        }
        return id;
    }

    private JsonNode getUpdates(Long offset, long timeoutSeconds) {
        Map<String, Object> p = new LinkedHashMap<>();
        if (offset != null) {
            p.put("offset", offset);
        }
        p.put("timeout", timeoutSeconds);
        p.put("limit", UPDATE_LIMIT);
        p.put("allowed_updates", List.of("message", "callback_query"));
        JsonNode result = api.call("getUpdates", p, Duration.ofSeconds(timeoutSeconds + HTTP_MARGIN_SECONDS));
        return result.isArray() ? result : com.fasterxml.jackson.databind.node.MissingNode.getInstance();
    }

    /** update 가 허용 대화의 사람이 직접 보낸 텍스트면 메시지로, 아니면 null(페어링 후보 확인은 항상). */
    private IncomingMessage accept(JsonNode update) {
        if (update.path("callback_query").isObject()) {
            return acceptCallback(update.path("callback_query"));
        }
        JsonNode msg = remember(update);
        if (msg == null || allowedChatId == null || msg.path("chat").path("id").asLong(Long.MIN_VALUE) != allowedChatId
                || isForwarded(msg)) {
            return null;
        }
        String from = msg.path("from").path("id").asText("");
        if (from.isBlank() || from.equals(botId)) {
            return null;   // 봇 자신(getUpdates 는 보통 돌려주지 않지만 방어)
        }
        String name = senderName(msg.path("from"));
        OffsetDateTime at = Instant.ofEpochSecond(msg.path("date").asLong(0)).atZone(ZoneId.systemDefault()).toOffsetDateTime();
        String body = msg.path("text").asText();
        IncomingMessage input = acceptInputReply(msg, from, name, body, at);
        if (input != null) {
            return input;
        }
        TelegramCommands.Result cmd = TelegramCommands.translate(body, botUsername);
        if (cmd != null) {
            if (cmd.reply() != null) {
                replyToSelf(cmd.reply());
                return null;
            }
            body = cmd.forward();
        }
        return new IncomingMessage(msg.path("message_id").asText(), from, name, body, at, null);
    }

    /** 사용자가 친 / 명령의 답(알림이 아니므로 유형 끄기 대상 아님). 전송 실패는 수신을 막지 않는다 — 본문 없이 WARN. */
    private void replyToSelf(String text) {
        try {
            sendSelf(text);
        } catch (RuntimeException e) {
            log.warn("Telegram / 명령 답 전송 실패({})", e.getClass().getSimpleName());
        }
    }

    private static boolean isForwarded(JsonNode msg) {
        return FORWARD_FIELDS.stream().anyMatch(msg::has);
    }

    /**
     * 사람이 보낸 1:1 텍스트 message 를 돌려준다(그 외 null — edited_message 등 message 가 아닌 update·그룹·사진·봇 발신).
     * 허용 대화가 없고 본문이 페어링 코드와 같으면(공백·대소문자 무시, 전달 글 제외) 그 대화를 후보로 기억한다.
     */
    private JsonNode remember(JsonNode update) {
        JsonNode msg = update.path("message");
        if (!msg.isObject() || !"private".equals(msg.path("chat").path("type").asText())
                || !msg.path("text").isTextual() || msg.path("from").path("is_bot").asBoolean(false)) {
            return null;
        }
        if (pairingCode != null && !isForwarded(msg) && pairingCode.equalsIgnoreCase(msg.path("text").asText().strip())) {
            long chatId = msg.path("chat").path("id").asLong(Long.MIN_VALUE);
            if (chatId != Long.MIN_VALUE) {
                OffsetDateTime at = Instant.ofEpochSecond(msg.path("date").asLong(0)).atZone(ZoneId.systemDefault()).toOffsetDateTime();
                candidate = new Candidate(chatId, label(msg.path("from")), at);
            }
        }
        return msg;
    }

    private static String senderName(JsonNode from) {
        String first = from.path("first_name").asText("");
        return first.isBlank() ? from.path("username").asText("") : first;
    }

    private static String label(JsonNode from) {
        String name = senderName(from);
        String user = from.path("username").asText("");
        String label = name.isBlank() ? (user.isBlank() ? "이름 없음" : "@" + user)
                : user.isBlank() || user.equals(name) ? name : name + ", @" + user;
        return sanitize(label);
    }

    /** 안내 문구에 넣는 표시 이름: 제어·서식(양방향 제어 포함) 문자를 빼고 64자로 자른다. */
    static String sanitize(String raw) {
        StringBuilder sb = new StringBuilder();
        raw.codePoints().filter(cp -> {
            int t = Character.getType(cp);
            return t != Character.CONTROL && t != Character.FORMAT
                    && t != Character.LINE_SEPARATOR && t != Character.PARAGRAPH_SEPARATOR;
        }).limit(MAX_NAME_CHARS).forEach(sb::appendCodePoint);
        String out = sb.toString().strip();
        return out.isEmpty() ? "이름 없음" : out;
    }

    // ---------------------------------------------------------------- 전송

    @Override
    public void sendSelf(String text) {
        requireToken();
        if (allowedChatId == null) {
            throw new IllegalStateException(NO_CHAT_MESSAGE);
        }
        if (text == null || text.isBlank()) {
            return;
        }
        for (String chunk : split(text, MAX_CHUNK)) {
            sendOne(chunk, null);
        }
    }

    // ---------------------------------------------------------------- 선택지(버튼) — 02 §2.3

    @Override
    public boolean supportsChoices() {
        return allowedChatId != null;
    }

    /** 나눠 보내되 {@code inline_keyboard} 는 마지막 조각에만 싣는다. 허용 대화가 없거나 쓸 수 있는 버튼이 없으면 글만. */
    @Override
    public void sendSelf(String text, List<List<Choice>> rows) {
        List<List<Map<String, Object>>> keyboard = allowedChatId == null ? List.of() : TelegramChoices.keyboard(rows);
        if (keyboard.isEmpty()) {
            sendSelf(text);
            return;
        }
        requireToken();
        if (text == null || text.isBlank()) {
            return;
        }
        List<String> chunks = split(text, MAX_CHUNK);
        for (int i = 0; i < chunks.size(); i++) {
            boolean last = i == chunks.size() - 1;
            sendOne(chunks.get(i), last ? TelegramChoices.inlineMarkup(keyboard) : null);
        }
    }

    /** 답장 입력 요청: force_reply 로 한 글을 보내고 그 글 id → 입력 id 를 연결표에 넣는다. */
    @Override
    public void promptSelf(String text, String inputId) {
        if (allowedChatId == null || inputId == null || inputId.isBlank()) {
            sendSelf(text);
            return;
        }
        requireToken();
        if (text == null || text.isBlank()) {
            return;
        }
        JsonNode sent = sendOne(TelegramChoices.fitOne(text), TelegramChoices.forceReplyMarkup());
        String messageId = sent == null ? "" : sent.path("message_id").asText("");
        if (!messageId.isBlank()) {
            choices.link(messageId, inputId, clock.getAsLong());
        }
    }

    /** 버튼 줄 지우기. 실패해도 예외를 던지지 않는다(WARN — 예외 종류·HTTP 상태만). */
    @Override
    public void clearChoices(String messageId) {
        if (allowedChatId == null || messageId == null || !DIGITS.matcher(messageId).matches()) {
            return;
        }
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("chat_id", allowedChatId);
        p.put("message_id", Long.parseLong(messageId));
        p.put("reply_markup", Map.of("inline_keyboard", List.of()));
        try {
            api.call("editMessageReplyMarkup", p, SHORT_CALL);
        } catch (RuntimeException e) {
            log.warn("Telegram 버튼 지우기 실패({})", failure(e));
        }
    }

    private static String failure(RuntimeException e) {
        return e.getClass().getSimpleName() + (e instanceof TelegramApiException t ? " HTTP " + t.status() : "");
    }

    /**
     * 허용 대화·허용 사용자의 버튼 누름만 넘긴다(06 규칙 6·7). 검사에 걸리면 응답도 하지 않는다.
     * 통과하면 즉시 answerCallbackQuery(글자 없음) 한 번 — 실패해도 처리는 계속한다.
     */
    private IncomingMessage acceptCallback(JsonNode cb) {
        JsonNode msg = cb.path("message");
        JsonNode from = cb.path("from");
        String data = cb.path("data").asText("");
        String rejected = callbackRejection(msg, from, data);
        if (rejected != null) {
            log.debug("Telegram callback rejected: {}", rejected);
            return null;
        }
        answerCallback(cb.path("id").asText(""));
        log.debug("Telegram callback accepted");
        return new IncomingMessage(msg.path("message_id").asText(), from.path("id").asText(), senderName(from), "",
                OffsetDateTime.now(), null, data);
    }

    /** 검사에 걸린 이유(종류만), 통과하면 null. */
    private String callbackRejection(JsonNode msg, JsonNode from, String data) {
        if (allowedChatId == null) {
            return "chat";
        }
        if (!msg.isObject()) {
            return "message";
        }
        if (msg.path("chat").path("id").asLong(Long.MIN_VALUE) != allowedChatId
                || from.path("id").asLong(Long.MIN_VALUE) != allowedChatId) {
            return "chat";
        }
        if (from.path("is_bot").asBoolean(false) || from.path("id").asText("").equals(botId)) {
            return "bot";
        }
        return TelegramChoices.ID_FORMAT.matcher(data).matches() ? null : "data";
    }

    private void answerCallback(String callbackId) {
        try {
            api.call("answerCallbackQuery", Map.of("callback_query_id", callbackId), SHORT_CALL);
        } catch (RuntimeException e) {
            log.warn("Telegram 버튼 누름 응답 실패({})", failure(e));
        }
    }

    /**
     * 답장 입력(06 규칙 5): 연결된 요청 글에 대한 답장이면 입력 id 를 choiceId 로 넘기고 연결을 뺀다.
     * {@code /} 로 시작하는 답장은 입력이 아니라 명령이다(연결은 남김). 만료 판정은 코어 몫.
     */
    private IncomingMessage acceptInputReply(JsonNode msg, String from, String name, String body, OffsetDateTime at) {
        String replyTo = msg.path("reply_to_message").path("message_id").asText("");
        if (replyTo.isBlank() || body.stripLeading().startsWith("/")) {
            return null;
        }
        String inputId = choices.peek(replyTo, clock.getAsLong());
        if (inputId == null) {
            return null;
        }
        choices.unlink(replyTo);
        return new IncomingMessage(msg.path("message_id").asText(), from, name, body, at, null, inputId);
    }

    private JsonNode sendOne(String chunk, Map<String, Object> markup) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("chat_id", allowedChatId);
        p.put("text", chunk);   // parse_mode 없음 — 평문
        p.put("link_preview_options", Map.of("is_disabled", true));
        if (markup != null) {
            p.put("reply_markup", markup);
        }
        try {
            return api.call("sendMessage", p, SHORT_CALL);
        } catch (TelegramApiException e) {
            if (e.status() != 429) {
                throw e;
            }
            sleeper.accept(Math.min(Math.max(e.retryAfterSeconds(), 1), MAX_RETRY_AFTER_SECONDS) * 1000L);
            return api.call("sendMessage", p, SHORT_CALL);   // 한 번만 재시도 — 또 실패면 예외
        }
    }

    /** 줄바꿈 경계를 우선해 {@code max} UTF-16 단위 이하로 나눈다(서로게이트 쌍은 자르지 않는다). 빈 조각은 만들지 않는다. */
    static List<String> split(String text, int max) {
        List<String> parts = new ArrayList<>();
        String rest = text;
        while (rest.length() > max) {
            int cut = rest.lastIndexOf('\n', max);
            boolean onNewline = cut > 0;
            if (!onNewline) {
                cut = max;
                if (Character.isHighSurrogate(rest.charAt(cut - 1)) && cut > 1) {
                    cut--;
                }
            }
            parts.add(rest.substring(0, cut));
            rest = rest.substring(onNewline ? cut + 1 : cut);
        }
        if (!rest.isBlank()) {
            parts.add(rest);
        }
        return parts;
    }

    private void requireToken() {
        if (!props.hasToken()) {
            throw new IllegalStateException("TELEGRAM_BOT_TOKEN 없음");
        }
    }

    private static void sleepMillis(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
