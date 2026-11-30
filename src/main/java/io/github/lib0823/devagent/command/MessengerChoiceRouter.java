package io.github.lib0823.devagent.command;

import io.github.lib0823.devagent.issue.GitHubClient;
import io.github.lib0823.devagent.issue.IssueAgentService;
import io.github.lib0823.devagent.messenger.Choice;
import io.github.lib0823.devagent.messenger.ChoiceRegistry;
import io.github.lib0823.devagent.messenger.ChoiceRegistry.Entry;
import io.github.lib0823.devagent.messenger.ChoiceRegistry.Lookup;
import io.github.lib0823.devagent.messenger.IncomingMessage;
import io.github.lib0823.devagent.messenger.MessengerService;
import io.github.lib0823.devagent.research.ResearchService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 버튼 눌림·답장 입력 처리(06 §4.2). 수신 루프가 {@code choiceId} 가 있는 글을 여기로 넘긴다.
 * {@link ChoiceRegistry} 에서 id 의 뜻을 찾아(모름·만료·이미 씀이면 안내) 동작 종류별로 실행한다.
 * 확인 대기 답변은 {@link IssueAgentService#replyFromChoice}(기존 {@code handleReply} 경로)로만 보낸다 — 새 처리 경로가 아니다.
 * <p>
 * 로그에는 동작 종류만 남긴다(버튼 id·글자·답장 글·이슈 제목 금지, 규칙 9). 사용자가 누른 것에 대한 답이므로
 * 알림 유형 끄기 대상이 아니다(항상 전송).
 */
@Component
public class MessengerChoiceRouter {

    private static final Logger log = LoggerFactory.getLogger(MessengerChoiceRouter.class);

    static final String EXPIRED = "이 버튼은 만료됐습니다(재시작했거나 시간이 지남). 명령으로 다시 해 주세요 — /help";
    static final String ALREADY = "이미 처리한 버튼입니다";
    static final String INPUT_EXPIRED = "입력 시간이 지났습니다 — 다시 골라 주세요";
    static final String CANCELED = "취소했습니다.";
    static final int ISSUE_PICK_LIMIT = 10;
    static final int LABEL_MAX = 32;

    private final MessengerService messenger;
    private final ChoiceRegistry registry;
    private final IssueAgentService issues;
    private final ResearchService research;
    private final MessengerCommandRouter commandRouter;

    public MessengerChoiceRouter(MessengerService messenger, ChoiceRegistry registry, IssueAgentService issues,
                                 ResearchService research, MessengerCommandRouter commandRouter) {
        this.messenger = messenger;
        this.registry = registry;
        this.issues = issues;
        this.research = research;
        this.commandRouter = commandRouter;
    }

    /** 선택지 글 하나를 처리한다. 실패는 예외로 새지 않고 일반 오류 안내로 답한다. */
    public void handle(IncomingMessage m) {
        boolean reply = m.body() != null && !m.body().isBlank();
        String kind = "?";
        try {
            if (reply) {
                kind = "input";
                handleInput(m);
            } else {
                kind = handlePress(m);
            }
        } catch (RuntimeException e) {
            log.warn("선택지 처리 실패(choice={}): {}", kind, MessengerReceiver.describe(e));
            quietly(() -> say(MessengerCommandRouter.FAILURE));
        }
    }

    // ---------------------------------------------------------------- 답장 입력

    private void handleInput(IncomingMessage m) {
        String body = m.body().strip();
        if (body.startsWith("/")) {
            // 어댑터가 변환하지 않은 원문 — 명령 라우터로 넘기지 않고 입력도 소모하지 않는다(규칙 5)
            log.debug("choice=input.slash-ignored");
            return;
        }
        Lookup found = registry.claim(m.choiceId());
        switch (found.status()) {
            case UNKNOWN, EXPIRED -> {
                log.info("choice=input.expired");
                say(INPUT_EXPIRED);
            }
            case USED -> say(ALREADY);
            case VALID -> runInput(found.entry(), body);
        }
    }

    private void runInput(Entry e, String body) {
        log.info("choice={}", e.kind());
        switch (e.kind()) {
            case ChoiceRegistry.INPUT_ASK -> submitQuestion(e.arg(ChoiceRegistry.ARG_PROJECT), body);
            case ChoiceRegistry.INPUT_FEEDBACK -> sendReply(e, "피드백: " + body, null, false);
            default -> say(EXPIRED);
        }
    }

    private void submitQuestion(String project, String body) {
        String result;
        try {
            result = research.submitFromMessenger(project + ": " + body);
        } catch (IllegalArgumentException ex) {
            result = ex.getMessage();   // 사용법 오류는 사용자에게 보여 주는 문장이다
        }
        say(MessengerCommandRouter.RESEARCH_PREFIX + result);
    }

    // ---------------------------------------------------------------- 버튼 눌림

    /** @return 로그용 동작 종류 */
    private String handlePress(IncomingMessage m) {
        Lookup found = registry.claim(m.choiceId());
        switch (found.status()) {
            case UNKNOWN, EXPIRED -> {
                log.info("choice=expired");
                say(EXPIRED);
                clear(m.id());
                return "expired";
            }
            case USED -> {
                log.info("choice=used");
                say(ALREADY);
                return "used";
            }
            default -> {
                Entry e = found.entry();
                log.info("choice={}", e.kind());
                runPress(e, m.id());
                return e.kind();
            }
        }
    }

    private void runPress(Entry e, String msgId) {
        String kind = e.kind();
        if (kind.startsWith("wait.")) {
            runWaitPress(e, msgId);
            return;
        }
        switch (kind) {
            case ChoiceRegistry.ASK_PROJECT -> askQuestionInput(e, msgId);
            case ChoiceRegistry.ISSUE_REPO -> listIssues(e, msgId);
            case ChoiceRegistry.ISSUE_PICK -> startIssue(e, msgId);
            case ChoiceRegistry.REMOVE_PICK -> confirmRemove(e, msgId);
            case ChoiceRegistry.REMOVE_CONFIRM -> {
                clear(msgId);
                say(MessengerCommandRouter.ISSUE_PREFIX + issues.command("프로젝트 삭제 " + e.arg(ChoiceRegistry.ARG_PROJECT)));
            }
            case ChoiceRegistry.REMOVE_CANCEL -> cancel(msgId);
            default -> {
                say(EXPIRED);
                clear(msgId);
            }
        }
    }

    // ---- ① 질문

    private void askQuestionInput(Entry e, String msgId) {
        String project = e.arg(ChoiceRegistry.ARG_PROJECT);
        clear(msgId);
        String inputId = registry.register(ChoiceRegistry.INPUT_ASK, Map.of(ChoiceRegistry.ARG_PROJECT, project),
                ChoiceRegistry.INPUT_TTL_MS, true);
        messenger.promptSelf("「" + project + "」 질문을 입력하세요 — 이 글에 답장으로, 10분 안에", inputId);
    }

    // ---- ② 이슈

    private void listIssues(Entry e, String msgId) {
        String project = e.arg(ChoiceRegistry.ARG_PROJECT);
        clear(msgId);
        List<GitHubClient.Issue> open;
        try {
            open = issues.openIssuesForPick(project, ISSUE_PICK_LIMIT);
        } catch (RuntimeException ex) {
            log.warn("열린 이슈 조회 실패: {}", MessengerReceiver.describe(ex));
            say(MessengerCommandRouter.ISSUE_PREFIX + "「" + project + "」 열린 이슈를 가져오지 못했습니다.");
            return;
        }
        if (open.isEmpty()) {
            say(MessengerCommandRouter.ISSUE_PREFIX + "「" + project + "」 열린 이슈가 없습니다.");
            return;
        }
        List<List<Choice>> rows = new ArrayList<>();
        for (GitHubClient.Issue is : open) {
            String id = registry.register(ChoiceRegistry.ISSUE_PICK,
                    Map.of(ChoiceRegistry.ARG_PROJECT, project, ChoiceRegistry.ARG_NUMBER, String.valueOf(is.iid())),
                    ChoiceRegistry.MENU_TTL_MS, true);
            rows.add(List.of(new Choice(id, issueLabel(is))));
        }
        messenger.sendToSelf(MessengerCommandRouter.ISSUE_PREFIX + project + " 열린 이슈 — 시작할 이슈를 고르세요. (직접: 이슈 "
                + project + "#번호)", rows);
    }

    /** {@code #12 제목} — 제목의 제어·서식 문자를 빼고, 32자(코드 포인트)를 넘으면 줄인다. */
    static String issueLabel(GitHubClient.Issue is) {
        String title = is.title() == null ? "" : stripInvisible(is.title()).strip();
        String label = title.isEmpty() ? "#" + is.iid() : "#" + is.iid() + " " + title;
        if (label.codePointCount(0, label.length()) <= LABEL_MAX) {
            return label;
        }
        int end = label.offsetByCodePoints(0, LABEL_MAX - 1);
        return label.substring(0, end) + "…";
    }

    /** 제어·서식·줄/문단 구분 문자를 뺀다(코드 포인트 단위 — 짝 없는 서로게이트도 버린다). */
    private static String stripInvisible(String s) {
        StringBuilder sb = new StringBuilder(s.length());
        s.codePoints().filter(cp -> {
            int t = Character.getType(cp);
            return t != Character.CONTROL && t != Character.FORMAT && t != Character.LINE_SEPARATOR
                    && t != Character.PARAGRAPH_SEPARATOR && t != Character.SURROGATE;
        }).forEach(sb::appendCodePoint);
        return sb.toString();
    }

    private void startIssue(Entry e, String msgId) {
        clear(msgId);
        String spec = e.arg(ChoiceRegistry.ARG_PROJECT) + "#" + e.arg(ChoiceRegistry.ARG_NUMBER);
        say(MessengerCommandRouter.ISSUE_PREFIX + issues.command(spec));
    }

    // ---- ③ 프로젝트 빼기

    private void confirmRemove(Entry e, String msgId) {
        String project = e.arg(ChoiceRegistry.ARG_PROJECT);
        clear(msgId);
        Map<String, String> args = Map.of(ChoiceRegistry.ARG_PROJECT, project);
        String group = registry.newGroup();   // [빼기]/[취소] 중 먼저 누른 쪽만 처리
        String yes = registry.register(ChoiceRegistry.REMOVE_CONFIRM, args, ChoiceRegistry.MENU_TTL_MS, true, group);
        String no = registry.register(ChoiceRegistry.REMOVE_CANCEL, args, ChoiceRegistry.MENU_TTL_MS, true, group);
        messenger.sendToSelf(MessengerCommandRouter.ISSUE_PREFIX + "「" + project + "」를 대상에서 뺄까요?",
                List.of(List.of(new Choice(yes, "빼기"), new Choice(no, "취소"))));
    }

    private void cancel(String msgId) {
        clear(msgId);
        say(CANCELED);
    }

    // ---------------------------------------------------------------- ④ 확인 대기 답변

    private void runWaitPress(Entry e, String msgId) {
        switch (e.kind()) {
            case ChoiceRegistry.WAIT_APPROVE -> sendReply(e, "진행", msgId, true);   // 처리하면 그 알림의 버튼 줄을 지운다
            case ChoiceRegistry.WAIT_DIFF -> sendReply(e, "diff", msgId, false);
            case ChoiceRegistry.WAIT_VERIFY -> sendReply(e, "검증", msgId, false);
            case ChoiceRegistry.WAIT_FEEDBACK -> askFeedbackInput(e, msgId);
            case ChoiceRegistry.WAIT_ABORT -> askAbortConfirm(e, msgId);
            case ChoiceRegistry.WAIT_ABORT_CONFIRM -> confirmAbort(e, msgId);
            case ChoiceRegistry.WAIT_ABORT_CANCEL -> cancel(msgId);
            default -> {
                say(EXPIRED);
                clear(msgId);
            }
        }
    }

    /**
     * 그 세션·그 대기 세대에 답을 보낸다. 지난 버튼이면 안내 + 눌린 글의 버튼 줄 지우기(규칙 4).
     *
     * @param msgId          눌린 버튼이 달린 글 id(답장 입력이면 null)
     * @param clearIfApplied 전달했을 때도 그 글의 버튼 줄을 지울지([진행])
     */
    private void sendReply(Entry e, String reply, String msgId, boolean clearIfApplied) {
        String stale = issues.replyFromChoice(sessionOf(e), e.arg(ChoiceRegistry.ARG_STATE), generationOf(e), reply);
        if (stale != null) {
            say(staleText(e, stale));
            clear(msgId);
        } else if (clearIfApplied) {
            clear(msgId);
        }
    }

    private void askFeedbackInput(Entry e, String msgId) {
        String stale = staleOf(e);
        if (stale != null) {
            say(staleText(e, stale));
            clear(msgId);
            return;
        }
        String inputId = registry.register(ChoiceRegistry.INPUT_FEEDBACK, e.args(), ChoiceRegistry.INPUT_TTL_MS, true);
        messenger.promptSelf("「" + e.arg(ChoiceRegistry.ARG_REF) + "」 피드백을 입력하세요 — 이 글에 답장으로, 10분 안에", inputId);
    }

    private void askAbortConfirm(Entry e, String msgId) {
        String stale = staleOf(e);
        if (stale != null) {
            say(staleText(e, stale));
            clear(msgId);
            return;
        }
        Map<String, String> args = new HashMap<>(e.args());
        args.put(ChoiceRegistry.ARG_MESSAGE, msgId == null ? "" : msgId);   // 확인한 뒤 원래 알림의 버튼 줄도 지운다
        String group = registry.newGroup();   // [중단]/[취소] 중 먼저 누른 쪽만 처리
        String yes = registry.register(ChoiceRegistry.WAIT_ABORT_CONFIRM, args, ChoiceRegistry.MENU_TTL_MS, true, group);
        String no = registry.register(ChoiceRegistry.WAIT_ABORT_CANCEL, args, ChoiceRegistry.MENU_TTL_MS, true, group);
        messenger.sendToSelf(MessengerCommandRouter.ISSUE_PREFIX + "「" + e.arg(ChoiceRegistry.ARG_REF) + "」를 중단할까요?",
                List.of(List.of(new Choice(yes, "중단"), new Choice(no, "취소"))));
    }

    private void confirmAbort(Entry e, String confirmMsgId) {
        String stale = issues.replyFromChoice(sessionOf(e), e.arg(ChoiceRegistry.ARG_STATE), generationOf(e), "중단");
        if (stale != null) {
            say(staleText(e, stale));
        }
        clear(confirmMsgId);                              // 확인 글(지난 버튼이어도 버튼 줄은 한 번만 지운다)
        String original = e.arg(ChoiceRegistry.ARG_MESSAGE);
        if (original != null && !original.isEmpty()) {
            clear(original);                              // 원래 알림
        }
    }

    private String staleOf(Entry e) {
        return issues.staleWaitState(sessionOf(e), e.arg(ChoiceRegistry.ARG_STATE), generationOf(e));
    }

    static String staleText(Entry e, String currentState) {
        return "지난 확인 버튼입니다 — " + e.arg(ChoiceRegistry.ARG_REF) + "는 지금 " + currentState + ". 최신 알림의 버튼을 쓰세요";
    }

    private static long sessionOf(Entry e) {
        return Long.parseLong(e.arg(ChoiceRegistry.ARG_SESSION));
    }

    private static long generationOf(Entry e) {
        return Long.parseLong(e.arg(ChoiceRegistry.ARG_GENERATION));
    }

    // ---------------------------------------------------------------- 전송

    /** 버튼 없는 답(본문을 로그에 남기지 않는 전송). */
    private void say(String text) {
        messenger.sendToSelf(text, List.of());
    }

    private void clear(String messageId) {
        if (messageId == null || messageId.isEmpty()) {
            return;
        }
        quietly(() -> messenger.clearChoices(messageId));
    }

    private static void quietly(Runnable r) {
        try {
            r.run();
        } catch (RuntimeException e) {
            log.warn("선택지 후처리 실패: {}", MessengerReceiver.describe(e));
        }
    }
}
