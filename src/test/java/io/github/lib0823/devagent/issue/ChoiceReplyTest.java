package io.github.lib0823.devagent.issue;

import io.github.lib0823.devagent.config.IssueProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** TC-035 ⑤⑦: 버튼이 만든 답변은 버튼을 만든 때의 대기 상태·세대일 때만 기존 handleReply 경로로 전달된다. */
class ChoiceReplyTest {

    private final IssueProperties props = mock(IssueProperties.class, RETURNS_DEEP_STUBS);
    private final IssueSessionMapper sessions = mock(IssueSessionMapper.class);
    private final IssueEventBus events = mock(IssueEventBus.class);
    private final IssueNotifier notifier = mock(IssueNotifier.class);
    private IssueAgentService service;
    private IssueSession session;

    @BeforeEach
    void setUp() {
        when(props.enabled()).thenReturn(true);
        when(props.concurrencyOr()).thenReturn(1);
        service = new IssueAgentService(props, null, null, null, sessions, null, null, null, events, null,
                null, mock(IssueProjects.class), notifier, null, null, 8777);
        session = new IssueSession();
        session.setId(1);
        session.setProjectPath("acme/shop");
        session.setIssueNumber(7);
        session.setState(IssueSession.DESIGN_WAIT);
        when(sessions.find(1L)).thenReturn(session);
        service.transition(session, IssueSession.DESIGN_WAIT);   // 세대 1
    }

    @AfterEach
    void tearDown() {
        service.shutdown();
    }

    @Test
    void tc035_matchingStateAndGenerationIsDeliveredThroughHandleReply() {
        assertNull(service.replyFromChoice(1L, IssueSession.DESIGN_WAIT, 1L, "진행"));

        verify(events).emit(eq(1L), eq(IssueEvent.REPLY), anyString(), eq("진행"));
        verify(events, timeout(3000)).emit(eq(1L), eq(IssueEvent.STATE), org.mockito.ArgumentMatchers.contains("FIXING"), eq("FIXING"));
    }

    @Test
    void tc035_newResultAfterButton_sameState_isStaleAndNotApplied() {
        service.transition(session, IssueSession.DESIGN_WAIT);   // 세대 2: 피드백 반영 뒤 새 설계

        String stale = service.replyFromChoice(1L, IssueSession.DESIGN_WAIT, 1L, "진행");

        assertEquals("DESIGN_WAIT(새 결과)", stale);
        verify(events, never()).emit(eq(1L), eq(IssueEvent.REPLY), anyString(), anyString());
        assertEquals("DESIGN_WAIT(새 결과)", service.staleWaitState(1L, IssueSession.DESIGN_WAIT, 1L));
    }

    @Test
    void tc035_alreadyProgressedSessionIsStaleWithItsCurrentState() {
        session.setState(IssueSession.FIXING);

        assertEquals("FIXING", service.replyFromChoice(1L, IssueSession.REVIEW_WAIT, 1L, "diff"));
        verify(events, never()).emit(eq(1L), eq(IssueEvent.REPLY), anyString(), anyString());
    }

    @Test
    void tc035_missingSessionIsStale() {
        assertEquals("없음", service.replyFromChoice(99L, IssueSession.DESIGN_WAIT, 1L, "진행"));
    }

    @Test
    void tc035_freshButtonIsNotStale() {
        assertNull(service.staleWaitState(1L, IssueSession.DESIGN_WAIT, 1L));
    }
}
