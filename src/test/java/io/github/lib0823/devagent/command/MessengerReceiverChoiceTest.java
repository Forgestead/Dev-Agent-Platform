package io.github.lib0823.devagent.command;

import io.github.lib0823.devagent.admin.SettingService;
import io.github.lib0823.devagent.messenger.IncomingMessage;
import io.github.lib0823.devagent.messenger.MessengerService;
import io.github.lib0823.devagent.messenger.SelfInbox;
import io.github.lib0823.devagent.messenger.SelfMessage;
import io.github.lib0823.devagent.notify.NotificationService;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** TC-035 수신 연결: choiceId 가 있는 글(본문이 빈 버튼 눌림 포함)은 선택지 처리로, 없는 글은 지금처럼 route 로. */
class MessengerReceiverChoiceTest {

    private final Map<String, String> store = new ConcurrentHashMap<>();
    private final SettingService settings = mock(SettingService.class);
    private final MessengerCommandRouter router = mock(MessengerCommandRouter.class);
    private final MessengerChoiceRouter choices = mock(MessengerChoiceRouter.class);
    private final NotificationService notifications = mock(NotificationService.class);

    private MessengerReceiver receiverWith(List<IncomingMessage> messages) {
        when(settings.getRaw(anyString())).thenAnswer(i -> store.get(i.<String>getArgument(0)));
        doAnswer(i -> store.put(i.getArgument(0), i.getArgument(1))).when(settings).setRaw(anyString(), any());
        ChoiceFakePort port = new ChoiceFakePort() {
            @Override
            public SelfInbox receiveSelf(String cursor, Duration timeout) {
                int from = cursor == null ? 0 : Integer.parseInt(cursor);
                List<SelfMessage> out = new java.util.ArrayList<>();
                for (int i = from; i < messages.size(); i++) {
                    out.add(new SelfMessage(messages.get(i), String.valueOf(i + 1)));
                }
                return new SelfInbox(out, String.valueOf(messages.size()));
            }
        };
        return new MessengerReceiver(new MessengerService(port, settings), router, notifications, choices);
    }

    private static IncomingMessage msg(String body, String choiceId) {
        return new IncomingMessage("1", "U1", "나", body, OffsetDateTime.now(), null, choiceId);
    }

    @Test
    void tc035_blankBodyButtonPressReachesChoiceRouter_andPlainTextStillRoutes() {
        IncomingMessage press = msg("", "abcdefghijklmnop");
        IncomingMessage reply = msg("답장 글", "qrstuvwxyz012345");
        IncomingMessage plain = msg("이슈 상태", null);

        int handled = receiverWith(List.of(press, reply, plain)).pollOnce(Duration.ofMillis(10));

        assertEquals(3, handled);
        verify(choices).handle(press);
        verify(choices).handle(reply);
        verify(router).route("이슈 상태");
        verify(router, never()).route("");
        verify(router, never()).route("답장 글");
        assertEquals("3", store.get("messenger_cursor.fake"));
    }

    @Test
    void tc035_choiceRouterFailureDoesNotStopTheNextMessage() {
        IncomingMessage press = msg("", "abcdefghijklmnop");
        org.mockito.Mockito.doThrow(new IllegalStateException("boom")).when(choices).handle(press);

        int handled = receiverWith(List.of(press, msg("이슈 상태", null))).pollOnce(Duration.ofMillis(10));

        assertEquals(2, handled);
        verify(router).route("이슈 상태");
    }
}
