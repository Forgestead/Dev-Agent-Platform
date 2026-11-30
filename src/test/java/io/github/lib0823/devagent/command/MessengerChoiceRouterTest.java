package io.github.lib0823.devagent.command;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.github.lib0823.devagent.admin.SettingService;
import io.github.lib0823.devagent.config.IssueProperties;
import io.github.lib0823.devagent.issue.GitHubClient;
import io.github.lib0823.devagent.issue.IssueAgentService;
import io.github.lib0823.devagent.issue.IssueAgentService.ReplyOutcome;
import io.github.lib0823.devagent.issue.IssueNotifier;
import io.github.lib0823.devagent.messenger.Choice;
import io.github.lib0823.devagent.messenger.ChoiceRegistry;
import io.github.lib0823.devagent.messenger.IncomingMessage;
import io.github.lib0823.devagent.messenger.MessengerService;
import io.github.lib0823.devagent.notify.NotificationService;
import io.github.lib0823.devagent.research.ResearchService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** TC-035: 메신저 선택 버튼(코어) — 고르기 흐름 ①~③, 확인 대기 버튼 ④, 만료·두 번 누름·지난 버튼·미지원·알림 끔·분할·로그. */
class MessengerChoiceRouterTest {

    private static final Pattern URL_SAFE_16 = Pattern.compile("[A-Za-z0-9_-]{16}");
    private static final String SHOP = "acme/shop";
    private static final String API = "acme/api";
    private static final String DESIGN = "DESIGN_WAIT";
    private static final String REVIEW = "REVIEW_WAIT";

    private final AtomicLong now = new AtomicLong(1_000_000);
    private final ChoiceFakePort port = new ChoiceFakePort();
    private final SettingService settings = mock(SettingService.class);
    private final MessengerService messenger = new MessengerService(port, settings);
    private final ChoiceRegistry registry = new ChoiceRegistry(now::get);
    private final IssueAgentService issues = mock(IssueAgentService.class);
    private final ResearchService research = mock(ResearchService.class);
    private final NotificationService box = mock(NotificationService.class);
    private final IssueNotifier notifier = new IssueNotifier(mock(IssueProperties.class, RETURNS_DEEP_STUBS),
            messenger, null, null, box, registry);
    private MessengerChoiceRouter choices;
    private MessengerCommandRouter router;

    @BeforeEach
    void setUp() {
        when(settings.getIssueProjects()).thenReturn(List.of(SHOP, API));
        MessengerMenus menus = new MessengerMenus(messenger, registry, settings);
        router = new MessengerCommandRouter(messenger, issues, research, menus);
        choices = new MessengerChoiceRouter(messenger, registry, issues, research, router);
        when(issues.deliverReply(anyString())).thenReturn(ReplyOutcome.NO_WAITING);
        when(research.submitFromMessenger("")).thenReturn("사용법: 질문 <프로젝트>: <질문>");
        when(issues.command("")).thenReturn("이슈 에이전트 명령: …");
        when(issues.command("프로젝트 삭제")).thenReturn("삭제할 프로젝트를 적어 주세요");
    }

    // ------------------------------------------------------------------ 도우미

    private void press(Choice c, String messageId) {
        choices.handle(new IncomingMessage(messageId, "U1", "나", "", OffsetDateTime.now(), null, c.id()));
    }

    private void press(String choiceId, String messageId) {
        choices.handle(new IncomingMessage(messageId, "U1", "나", "", OffsetDateTime.now(), null, choiceId));
    }

    private void replyTo(String inputId, String body) {
        choices.handle(new IncomingMessage("900", "U1", "나", body, OffsetDateTime.now(), null, inputId));
    }

    private static List<Choice> flat(List<List<Choice>> rows) {
        return rows.stream().flatMap(List::stream).toList();
    }

    private static Choice byLabel(List<List<Choice>> rows, String label) {
        return flat(rows).stream().filter(c -> c.label().equals(label)).findFirst().orElseThrow();
    }

    private ChoiceFakePort.WithChoices lastChoiceSend() {
        return port.choiceSends.get(port.choiceSends.size() - 1);
    }

    private String lastPlain() {
        return port.sent.get(port.sent.size() - 1);
    }

    private ChoiceFakePort.WithChoices sendWait(String state, long generation) {
        int before = port.choiceSends.size();
        notifier.sendWait("[이슈] 확인해 주세요", 7, "acme/shop#7", state, generation);
        assertEquals(before + 1, port.choiceSends.size());
        return lastChoiceSend();
    }

    private static GitHubClient.Issue issue(long n, String title) {
        return new GitHubClient.Issue(n, title, "", "", List.of(), "u", "OWNER", "", "open");
    }

    // ------------------------------------------------------------------ ① ~ ③ 고르기

    @Test
    void tc035_1_noArgCommandsAddProjectChoices_twoPerRow_distinctSixteenCharIds() {
        router.route("질문");
        router.route("이슈");
        router.route("이슈 프로젝트 삭제");

        assertEquals(3, port.choiceSends.size());
        assertEquals("[질의] 사용법: 질문 <프로젝트>: <질문>", port.choiceSends.get(0).text());   // 지금과 같은 글
        assertEquals("[이슈] 이슈 에이전트 명령: …", port.choiceSends.get(1).text());
        assertTrue(port.choiceSends.get(2).text().contains("뺄 프로젝트를 고르세요"));
        Set<String> ids = new HashSet<>();
        for (var send : port.choiceSends) {
            assertEquals(1, send.rows().size());
            assertEquals(List.of(SHOP, API), send.rows().get(0).stream().map(Choice::label).toList());
            send.rows().get(0).forEach(c -> {
                assertTrue(URL_SAFE_16.matcher(c.id()).matches());
                ids.add(c.id());
            });
        }
        assertEquals(6, ids.size());
        assertTrue(port.sent.isEmpty());
    }

    @Test
    void tc035_1_projectChoicesAreCappedAtTwenty() {
        List<String> many = new ArrayList<>();
        for (int i = 0; i < 25; i++) {
            many.add("acme/r" + i);
        }
        when(settings.getIssueProjects()).thenReturn(many);

        router.route("질문");

        var rows = lastChoiceSend().rows();
        assertEquals(20, flat(rows).size());
        assertEquals(10, rows.size());
    }

    @Test
    void tc035_1_noProjectsMeansTextOnly() {
        when(settings.getIssueProjects()).thenReturn(List.of());

        router.route("질문");
        router.route("이슈 프로젝트 삭제");

        assertTrue(port.choiceSends.isEmpty());
        assertEquals(List.of("[질의] 사용법: 질문 <프로젝트>: <질문>", "[이슈] 삭제할 프로젝트를 적어 주세요"), port.sent);
    }

    @Test
    void tc035_1_argumentCommandsStayTextOnly() {
        when(research.submitFromMessenger("shop: 뭐야")).thenReturn("#1 접수");
        when(issues.command("스캔")).thenReturn("스캔 완료");

        router.route("질문 shop: 뭐야");
        router.route("이슈 스캔");

        assertTrue(port.choiceSends.isEmpty());
        assertEquals(List.of("[질의] #1 접수", "[이슈] 스캔 완료"), port.sent);
    }

    @Test
    void tc035_2_projectPress_clearsRow_asksForReply_andReplySubmitsQuestionKeepingNewlines() {
        router.route("질문");
        Choice shop = byLabel(lastChoiceSend().rows(), SHOP);
        when(research.submitFromMessenger(SHOP + ": 첫 줄\n둘째 줄")).thenReturn("#5 접수");

        press(shop, "m10");

        assertEquals(List.of("m10"), port.cleared);
        assertEquals(1, port.prompts.size());
        assertTrue(port.prompts.get(0).text().contains(SHOP));
        assertTrue(URL_SAFE_16.matcher(port.prompts.get(0).inputId()).matches());

        replyTo(port.prompts.get(0).inputId(), "첫 줄\n둘째 줄");

        verify(research).submitFromMessenger(SHOP + ": 첫 줄\n둘째 줄");
        assertEquals("[질의] #5 접수", lastPlain());
        replyTo(port.prompts.get(0).inputId(), "또 한 번");   // 입력은 한 번 접수하면 끝
        assertEquals("이미 처리한 버튼입니다", lastPlain());
        verify(research, never()).submitFromMessenger(SHOP + ": 또 한 번");
    }

    @Test
    void tc035_2_pressingTheSameProjectTwiceIsAlreadyHandled() {
        router.route("질문");
        Choice shop = byLabel(lastChoiceSend().rows(), SHOP);

        press(shop, "m10");
        press(shop, "m10");

        assertEquals("이미 처리한 버튼입니다", lastPlain());
        assertEquals(1, port.prompts.size());
    }

    @Test
    void tc035_3_issueProject_listsRecentTen_truncatesLabels_andPickStartsTheIssue() {
        router.route("이슈");
        List<GitHubClient.Issue> open = new ArrayList<>();
        for (int i = 1; i <= 10; i++) {
            open.add(issue(i, i == 3 ? "아주 아주 아주 아주 아주 아주 아주 아주 긴 제목입니다 정말로" : "제목 " + i));
        }
        when(issues.openIssuesForPick(SHOP, 10)).thenReturn(open);
        when(issues.command("acme/shop#3")).thenReturn("시작: acme/shop#3");

        press(byLabel(port.choiceSends.get(0).rows(), SHOP), "m20");

        assertEquals(List.of("m20"), port.cleared);
        var list = lastChoiceSend();
        assertEquals(10, list.rows().size());
        list.rows().forEach(r -> assertEquals(1, r.size()));
        assertEquals("#1 제목 1", list.rows().get(0).get(0).label());
        Choice third = list.rows().get(2).get(0);
        assertEquals(32, third.label().length());
        assertTrue(third.label().startsWith("#3 아주"));

        press(third, "m21");

        verify(issues).command("acme/shop#3");
        assertEquals("[이슈] 시작: acme/shop#3", lastPlain());
        assertEquals(List.of("m20", "m21"), port.cleared);
    }

    @Test
    void tc035_12_issueLabel_neverSplitsSurrogatePairs_stripsInvisibles_andSerializesWithJackson() throws Exception {
        String cut = "a".repeat(27) + "😀😀😀";   // "#1 " 뒤 29번째 자리에 이모지가 걸린다
        String onlyEmoji = "😀".repeat(60);
        String invisible = "a\nb‮c​d e";
        String unpaired = "ab\uD83Dcd";
        List<GitHubClient.Issue> open = List.of(issue(1, cut), issue(2, onlyEmoji), issue(3, invisible),
                issue(4, unpaired), issue(5, "​\n "), issue(6, null));

        List<String> labels = open.stream().map(MessengerChoiceRouter::issueLabel).toList();

        for (String l : labels) {
            assertTrue(l.codePointCount(0, l.length()) <= MessengerChoiceRouter.LABEL_MAX, l);
            for (int i = 0; i < l.length(); i++) {
                char c = l.charAt(i);
                if (Character.isHighSurrogate(c)) {
                    assertTrue(i + 1 < l.length() && Character.isLowSurrogate(l.charAt(i + 1)));
                    i++;
                } else {
                    assertFalse(Character.isLowSurrogate(c));
                }
            }
        }
        assertTrue(labels.get(0).endsWith("…"));
        assertTrue(labels.get(1).endsWith("…"));
        assertEquals(32, labels.get(1).codePointCount(0, labels.get(1).length()));
        assertEquals("#3 abcde", labels.get(2));
        assertEquals("#4 abcd", labels.get(3));
        assertEquals("#5", labels.get(4));
        assertEquals("#6", labels.get(5));
        new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(labels);   // 예외 없음
    }

    @Test
    void tc035_3_githubFailureAnswersWithoutTheCauseAndEmptyListAnswersInText() {
        router.route("이슈");
        Choice shop = byLabel(port.choiceSends.get(0).rows(), SHOP);
        Choice api = byLabel(port.choiceSends.get(0).rows(), API);
        when(issues.openIssuesForPick(SHOP, 10)).thenThrow(new IllegalStateException("401 Bad credentials token=ghp_SECRET"));
        when(issues.openIssuesForPick(API, 10)).thenReturn(List.of());

        press(shop, "m1");
        assertTrue(lastPlain().contains("가져오지 못했습니다"));
        assertFalse(lastPlain().contains("SECRET"));
        press(api, "m1");
        assertTrue(lastPlain().contains("열린 이슈가 없습니다"));
        assertEquals(1, port.choiceSends.size());   // 새 선택지 없음
    }

    @Test
    void tc035_3_removeConfirm_removesTheProject_andBothButtonRowsAreCleared() {
        router.route("이슈 프로젝트 삭제");
        when(issues.command("프로젝트 삭제 acme/shop")).thenReturn("삭제함");

        press(byLabel(port.choiceSends.get(0).rows(), SHOP), "m30");
        var confirm = lastChoiceSend();
        assertTrue(confirm.text().contains("「acme/shop」를 대상에서 뺄까요?"));
        assertEquals(List.of("빼기", "취소"), confirm.rows().get(0).stream().map(Choice::label).toList());

        press(byLabel(confirm.rows(), "빼기"), "m31");

        verify(issues).command("프로젝트 삭제 acme/shop");
        assertEquals("[이슈] 삭제함", lastPlain());
        assertEquals(List.of("m30", "m31"), port.cleared);
    }

    @Test
    void tc035_3_removeCancel_doesNotRemove() {
        router.route("이슈 프로젝트 삭제");
        press(byLabel(port.choiceSends.get(0).rows(), SHOP), "m30");

        press(byLabel(lastChoiceSend().rows(), "취소"), "m31");

        verify(issues, never()).command("프로젝트 삭제 acme/shop");
        assertEquals(List.of("m30", "m31"), port.cleared);
    }

    // ------------------------------------------------------------------ ④ 확인 대기 버튼

    @Test
    void tc035_4_designWaitGetsApproveFeedbackAbort_reviewWaitGetsTwoRows() {
        var design = sendWait(DESIGN, 3);
        assertEquals("[이슈] 확인해 주세요", design.text());   // 글은 지금과 같다
        assertEquals(List.of(List.of("진행", "피드백", "중단")), design.rows().stream().map(r -> r.stream().map(Choice::label).toList()).toList());

        var review = sendWait(REVIEW, 4);
        assertEquals(List.of(List.of("진행", "diff", "검증"), List.of("피드백", "중단")),
                review.rows().stream().map(r -> r.stream().map(Choice::label).toList()).toList());
        verify(box, times(2)).addIssue(anyString());
    }

    @Test
    void tc035_5_approveDiffVerify_goToThatSessionWithTheButtonGeneration_noRefNeeded() {
        var review = sendWait(REVIEW, 4);

        press(byLabel(review.rows(), "diff"), "m40");
        press(byLabel(review.rows(), "diff"), "m40");   // 여러 번 누를 수 있다
        press(byLabel(review.rows(), "검증"), "m40");
        press(byLabel(review.rows(), "진행"), "m40");

        verify(issues, times(2)).replyFromChoice(7L, REVIEW, 4L, "diff");
        verify(issues).replyFromChoice(7L, REVIEW, 4L, "검증");
        verify(issues).replyFromChoice(7L, REVIEW, 4L, "진행");
        verify(issues, never()).deliverReply(anyString());
        assertEquals(List.of("m40"), port.cleared);   // [진행]만 버튼 줄을 지운다
    }

    @Test
    void tc035_5_twoWaitingSessions_buttonsTargetTheirOwnSession() {
        notifier.sendWait("a", 1, "acme/shop#1", DESIGN, 1);
        notifier.sendWait("b", 2, "acme/api#2", REVIEW, 5);

        press(byLabel(port.choiceSends.get(0).rows(), "진행"), "m1");
        press(byLabel(port.choiceSends.get(1).rows(), "진행"), "m2");

        verify(issues).replyFromChoice(1L, DESIGN, 1L, "진행");
        verify(issues).replyFromChoice(2L, REVIEW, 5L, "진행");
    }

    @Test
    void tc035_5_feedbackPressAsksForReply_andReplyIsSentAsFeedback() {
        var design = sendWait(DESIGN, 3);

        press(byLabel(design.rows(), "피드백"), "m50");

        assertEquals(1, port.prompts.size());
        assertTrue(port.prompts.get(0).text().contains("acme/shop#7"));
        replyTo(port.prompts.get(0).inputId(), "이름을 바꿔 주세요\n그리고 테스트도");

        verify(issues).replyFromChoice(7L, DESIGN, 3L, "피드백: 이름을 바꿔 주세요\n그리고 테스트도");
        press(byLabel(design.rows(), "피드백"), "m50");   // 버튼은 다시 눌러도 된다
        assertEquals(2, port.prompts.size());
    }

    @Test
    void tc035_5_abortAsksAgain_confirmAbortsAndClearsBothRows_cancelDoesNothing() {
        var design = sendWait(DESIGN, 3);

        press(byLabel(design.rows(), "중단"), "m60");

        var ask = lastChoiceSend();
        assertTrue(ask.text().contains("「acme/shop#7」를 중단할까요?"));
        verify(issues, never()).replyFromChoice(anyLong(), anyString(), anyLong(), anyString());
        press(byLabel(ask.rows(), "취소"), "m61");
        verify(issues, never()).replyFromChoice(anyLong(), anyString(), anyLong(), anyString());
        assertEquals(List.of("m61"), port.cleared);

        press(byLabel(design.rows(), "중단"), "m60");   // 다시 묻기
        press(byLabel(lastChoiceSend().rows(), "중단"), "m62");

        verify(issues).replyFromChoice(7L, DESIGN, 3L, "중단");
        assertEquals(List.of("m61", "m62", "m60"), port.cleared);
    }

    @Test
    void tc035_pairedAbortButtons_cancelThenAbortRunsNothing() {
        var design = sendWait(DESIGN, 3);
        press(byLabel(design.rows(), "중단"), "m60");
        var ask = lastChoiceSend();
        press(byLabel(ask.rows(), "취소"), "m61");
        int sent = port.sent.size();

        press(byLabel(ask.rows(), "중단"), "m62");

        verify(issues, never()).replyFromChoice(anyLong(), anyString(), anyLong(), anyString());
        assertEquals(sent + 1, port.sent.size());
        assertEquals(MessengerChoiceRouter.ALREADY, lastPlain());
    }

    @Test
    void tc035_pairedAbortButtons_abortThenCancelDoesNotSayCanceled() {
        var design = sendWait(DESIGN, 3);
        press(byLabel(design.rows(), "중단"), "m60");
        var ask = lastChoiceSend();
        press(byLabel(ask.rows(), "중단"), "m62");

        press(byLabel(ask.rows(), "취소"), "m61");

        verify(issues, times(1)).replyFromChoice(7L, DESIGN, 3L, "중단");
        assertEquals(MessengerChoiceRouter.ALREADY, lastPlain());
        assertTrue(port.sent.stream().noneMatch(t -> t.contains(MessengerChoiceRouter.CANCELED)));
    }

    @Test
    void tc035_pairedRemoveButtons_cancelThenRemoveRunsNothing_andRemoveThenCancelSaysNoCanceled() {
        router.route("이슈 프로젝트 삭제");
        press(byLabel(port.choiceSends.get(0).rows(), SHOP), "m30");
        var confirm = lastChoiceSend();
        press(byLabel(confirm.rows(), "취소"), "m31");

        press(byLabel(confirm.rows(), "빼기"), "m32");

        verify(issues, never()).command("프로젝트 삭제 acme/shop");
        assertEquals(MessengerChoiceRouter.ALREADY, lastPlain());

        router.route("이슈 프로젝트 삭제");
        press(byLabel(port.choiceSends.get(port.choiceSends.size() - 1).rows(), SHOP), "m40");
        var second = lastChoiceSend();
        press(byLabel(second.rows(), "빼기"), "m41");
        long canceledBefore = port.sent.stream().filter(t -> t.contains(MessengerChoiceRouter.CANCELED)).count();

        press(byLabel(second.rows(), "취소"), "m42");

        assertEquals(canceledBefore, port.sent.stream().filter(t -> t.contains(MessengerChoiceRouter.CANCELED)).count());
        assertEquals(MessengerChoiceRouter.ALREADY, lastPlain());
    }

    // ------------------------------------------------------------------ 판정: 모름·만료·이미 씀·지난 버튼

    @Test
    void tc035_6_unknownAndExpiredButtonsAnswerExpiredAndClearTheRow() {
        press("zzzzzzzzzzzzzzzz", "m70");
        assertEquals("이 버튼은 만료됐습니다(재시작했거나 시간이 지남). 명령으로 다시 해 주세요 — /help", lastPlain());
        assertEquals(List.of("m70"), port.cleared);

        router.route("질문");
        Choice shop = byLabel(lastChoiceSend().rows(), SHOP);
        now.addAndGet(30 * 60_000);   // 메뉴 30분
        press(shop, "m71");
        assertTrue(lastPlain().startsWith("이 버튼은 만료됐습니다"));
        assertEquals(List.of("m70", "m71"), port.cleared);
        assertTrue(port.prompts.isEmpty());
    }

    @Test
    void tc035_6_waitButtonsLive72Hours_inputsLive10Minutes() {
        var design = sendWait(DESIGN, 3);
        now.addAndGet(72L * 3_600_000 - 1);
        press(byLabel(design.rows(), "진행"), "m80");
        verify(issues).replyFromChoice(7L, DESIGN, 3L, "진행");

        press(byLabel(design.rows(), "피드백"), "m81");
        String inputId = port.prompts.get(0).inputId();
        now.addAndGet(10 * 60_000);
        replyTo(inputId, "늦은 피드백");

        assertEquals("입력 시간이 지났습니다 — 다시 골라 주세요", lastPlain());
        verify(issues, never()).replyFromChoice(anyLong(), anyString(), anyLong(), eq("피드백: 늦은 피드백"));

        now.addAndGet(1);   // 72시간 경과
        press(byLabel(design.rows(), "피드백"), "m82");
        assertTrue(lastPlain().startsWith("이 버튼은 만료됐습니다"));
    }

    @Test
    void tc035_6_doublePressOfOnceButtonIsHandledOnce() {
        var design = sendWait(DESIGN, 3);
        Choice approve = byLabel(design.rows(), "진행");

        press(approve, "m90");
        press(approve, "m90");

        verify(issues, times(1)).replyFromChoice(7L, DESIGN, 3L, "진행");
        assertEquals("이미 처리한 버튼입니다", lastPlain());
    }

    @Test
    void tc035_6_twoThreadsPressingOnceButtonAtTheSameTime_handledOnce() throws Exception {
        var design = sendWait(DESIGN, 3);
        Choice approve = byLabel(design.rows(), "진행");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            var a = pool.submit(() -> { go.await(); press(approve, "m91"); return null; });
            var b = pool.submit(() -> { go.await(); press(approve, "m91"); return null; });
            go.countDown();
            a.get();
            b.get();
        } finally {
            pool.shutdownNow();
        }

        verify(issues, times(1)).replyFromChoice(7L, DESIGN, 3L, "진행");
    }

    @Test
    void tc035_7_staleApproveIsNotAppliedAndAnswersWithTheCurrentState() {
        var design = sendWait(DESIGN, 3);
        when(issues.replyFromChoice(7L, DESIGN, 3L, "진행")).thenReturn("FIXING");

        press(byLabel(design.rows(), "진행"), "m100");

        assertEquals("지난 확인 버튼입니다 — acme/shop#7는 지금 FIXING. 최신 알림의 버튼을 쓰세요", lastPlain());
        assertEquals(List.of("m100"), port.cleared);
    }

    @Test
    void tc035_7_staleDiffAfterProgress_andStaleFeedbackPress_andStaleFeedbackReply() {
        var review = sendWait(REVIEW, 4);
        when(issues.replyFromChoice(7L, REVIEW, 4L, "diff")).thenReturn("PUSHING");
        press(byLabel(review.rows(), "diff"), "m110");
        assertTrue(lastPlain().contains("지난 확인 버튼입니다") && lastPlain().contains("PUSHING"));
        assertEquals(List.of("m110"), port.cleared);

        when(issues.staleWaitState(7L, REVIEW, 4L)).thenReturn("REVIEW_WAIT(새 결과)");
        press(byLabel(review.rows(), "피드백"), "m111");
        assertTrue(lastPlain().contains("REVIEW_WAIT(새 결과)"));
        assertTrue(port.prompts.isEmpty());   // 지난 버튼에는 입력을 받지 않는다

        when(issues.staleWaitState(7L, REVIEW, 4L)).thenReturn(null);
        press(byLabel(review.rows(), "피드백"), "m112");
        String inputId = port.prompts.get(0).inputId();
        when(issues.replyFromChoice(7L, REVIEW, 4L, "피드백: 옛 결과 기준")).thenReturn("REVIEW_WAIT(새 결과)");   // 답장 사이 새 결과
        replyTo(inputId, "옛 결과 기준");
        assertTrue(lastPlain().startsWith("지난 확인 버튼입니다"));
    }

    // ------------------------------------------------------------------ ⑧ ⑨ ⑩ ⑪

    @Test
    void tc035_8_unsupportedMessengerGetsNoChoicesAndRegistersNothing() {
        port.supports = false;
        router.route("질문");
        router.route("이슈");
        router.route("이슈 프로젝트 삭제");
        notifier.sendWait("[이슈] 확인해 주세요", 7, "acme/shop#7", DESIGN, 3);

        assertEquals(0, port.choiceCalls());
        assertEquals(0, registry.size());
        assertEquals(List.of("[질의] 사용법: 질문 <프로젝트>: <질문>", "[이슈] 이슈 에이전트 명령: …", "[이슈] 삭제할 프로젝트를 적어 주세요",
                "[이슈] 확인해 주세요"), port.sent);
    }

    @Test
    void tc035_9_issueNoticeOffSendsNeitherTextNorChoices_butKeepsNotificationBox() {
        when(settings.getMessengerNotifyOff()).thenReturn(Set.of(MessengerService.NOTICE_ISSUE));

        notifier.sendWait("[이슈] 확인해 주세요", 7, "acme/shop#7", DESIGN, 3);

        assertEquals(0, port.choiceCalls());
        assertTrue(port.sent.isEmpty());
        assertEquals(0, registry.size());
        verify(box).addIssue("[이슈] 확인해 주세요");
    }

    @Test
    void tc035_13_slashBodyWithChoiceId_isNotRoutedAsACommand_andDoesNotConsumeTheInput() {
        router.route("질문");
        press(byLabel(lastChoiceSend().rows(), SHOP), "m120");
        String inputId = port.prompts.get(0).inputId();

        replyTo(inputId, "/help");

        verify(issues, never()).deliverReply("/help");   // 어댑터가 변환하지 않은 원문은 라우터로 넘기지 않는다
        verify(research, never()).submitFromMessenger(org.mockito.ArgumentMatchers.startsWith(SHOP));
        when(research.submitFromMessenger(SHOP + ": 진짜 질문")).thenReturn("#9 접수");
        replyTo(inputId, "진짜 질문");   // 입력이 소모되지 않았으므로 그대로 접수된다
        assertEquals("[질의] #9 접수", lastPlain());
    }

    @Test
    void tc035_11_longNoticeIsSplit_choicesOnlyOnTheLastPart() {
        String text = ("긴 줄입니다 ".repeat(30) + "\n").repeat(8);   // 500자 분할 상한을 넘는다

        notifier.sendWait(text, 7, "acme/shop#7", REVIEW, 4);

        assertTrue(port.sent.size() >= 2, "앞 조각은 버튼 없이");
        assertEquals(1, port.choiceSends.size());
        assertFalse(flat(lastChoiceSend().rows()).isEmpty());
        assertTrue(lastChoiceSend().text().length() > 0);
        assertEquals(5, registry.size());   // 마지막 조각 몫만 등록(진행·diff·검증·피드백·중단)
    }

    // ------------------------------------------------------------------ 로그

    @Test
    void tc035_log_buttonPathNeverLogsIdsLabelsRepliesOrIssueTitles() {
        Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        root.addAppender(appender);
        try {
            when(issues.openIssuesForPick(SHOP, 10)).thenReturn(List.of(issue(3, "비밀스러운 이슈 제목ZZ")));
            when(issues.command("acme/shop#3")).thenReturn("시작했습니다");
            when(research.submitFromMessenger(SHOP + ": 비밀 질문내용QQ")).thenReturn("접수");
            router.route("이슈");
            Choice shopRepo = byLabel(lastChoiceSend().rows(), SHOP);
            press(shopRepo, "m130");
            Choice pick = byLabel(lastChoiceSend().rows(), "#3 비밀스러운 이슈 제목ZZ");
            press(pick, "m131");
            press(pick, "m131");
            press("unknown-id-123456", "m132");
            router.route("질문");
            press(byLabel(lastChoiceSend().rows(), SHOP), "m133");
            replyTo(port.prompts.get(0).inputId(), "비밀 질문내용QQ");
            var design = sendWait(DESIGN, 3);
            press(byLabel(design.rows(), "피드백"), "m134");
            replyTo(port.prompts.get(1).inputId(), "피드백내용WW");

            List<String> secrets = new ArrayList<>(List.of("비밀스러운", "이슈 제목ZZ", "비밀 질문내용QQ", "피드백내용WW", "unknown-id-123456"));
            port.choiceSends.forEach(s -> flat(s.rows()).forEach(c -> secrets.add(c.id())));
            port.prompts.forEach(p -> secrets.add(p.inputId()));
            for (ILoggingEvent e : appender.list) {
                String line = e.getFormattedMessage();
                for (String secret : secrets) {
                    assertFalse(line.contains(secret), "로그에 노출: " + line);
                }
            }
        } finally {
            root.detachAppender(appender);
        }
    }
}
