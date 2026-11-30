package io.github.lib0823.devagent.issue;

import io.github.lib0823.devagent.agent.CodingAgent;
import io.github.lib0823.devagent.config.IssueProperties;
import io.github.lib0823.devagent.messenger.Choice;
import io.github.lib0823.devagent.messenger.ChoiceRegistry;
import io.github.lib0823.devagent.messenger.MessengerService;
import io.github.lib0823.devagent.notify.NotificationService;
import io.github.lib0823.devagent.ops.AlertService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import static io.github.lib0823.devagent.issue.IssueTexts.*;

/**
 * 이슈 에이전트의 자기방 알림: 긴 메시지 분할 전송, 사용량 한도 알림(한도 창당 1회).
 * {@link IssueAgentService} 에서 분리.
 */
@Component
public class IssueNotifier {

    private static final Logger log = LoggerFactory.getLogger(IssueNotifier.class);
    private static final String PFX = "[이슈] ";

    private final IssueProperties props;
    private final MessengerService client;
    private final AlertService alert;
    private final io.github.lib0823.devagent.llm.UsageService usage;
    private final NotificationService notifications;

    private final ChoiceRegistry choices;   // null 이면 선택지를 붙이지 않는다(옛 생성자)

    public IssueNotifier(IssueProperties props, MessengerService client, AlertService alert,
                         io.github.lib0823.devagent.llm.UsageService usage, NotificationService notifications) {
        this(props, client, alert, usage, notifications, null);
    }

    @Autowired
    public IssueNotifier(IssueProperties props, MessengerService client, AlertService alert,
                         io.github.lib0823.devagent.llm.UsageService usage, NotificationService notifications,
                         ChoiceRegistry choices) {
        this.notifications = notifications;
        this.props = props;
        this.client = client;
        this.alert = alert;
        this.usage = usage;
        this.choices = choices;
    }

    /** 마지막으로 자기방에 알린 한도 리셋 시각(같은 한도 창에 한 번만 알림). */
    private volatile java.time.Instant limitNotified;

    /** 사용량 한도 알림(같은 리셋 시각에 대해 한 번만). 새 분석 시작은 {@code usage.isLimited()} 로 리셋까지 보류된다. */
    public void notifyLimit(CodingAgent.UsageLimitException e) {
        if (e.until().equals(limitNotified)) {
            return;
        }
        limitNotified = e.until();
        String until = usage.limitUntilText();
        sendSelf(PFX + "⚠ Claude 사용량 한도에 도달했습니다 (리셋 " + until + "). 그때까지 새 분석을 시작하지 않습니다. "
                + "진행 중이던 수정은 변경을 보존한 채 리뷰 대기로 넘깁니다(리셋 후 「피드백: 이어서 진행」). 큐의 이슈는 리셋 후 자동으로 이어집니다.");
        alert.alert("Claude 사용량 한도 (리셋 " + until + ")", e);
    }

    /** 자기방 전송(길면 분할). 전송 실패는 로그만(상태 전이는 이미 DB 에 저장됨). */
    public void sendSelf(String text) {
        send(text, null);
    }

    /**
     * 확인 대기 알림(06 §4.2 ④): {@link #sendSelf} 와 같되, 메신저가 버튼을 그릴 수 있으면 답변 버튼을 붙인다.
     * 알림을 껐으면 글도 버튼도 보내지 않고 등록도 하지 않는다. 긴 글을 나누면 버튼은 마지막 조각에만 붙는다.
     *
     * @param state      알림 시점의 대기 상태(DESIGN_WAIT / REVIEW_WAIT)
     * @param generation 그 시점의 대기 세대(지난 버튼 판정용)
     */
    public void sendWait(String text, long sessionId, String ref, String state, long generation) {
        send(text, new WaitTarget(sessionId, ref, state, generation));
    }

    private record WaitTarget(long sessionId, String ref, String state, long generation) {
    }

    private void send(String text, WaitTarget wait) {
        notifications.addIssue(text);   // 화면 알림함(메신저와 무관하게 남는다)
        if (!client.notifyOn(MessengerService.NOTICE_ISSUE)) {
            return;                     // 메신저 알림을 껐다: 확인·진행은 에이전트 화면과 알림함에서
        }
        List<String> parts = split(text);
        for (int i = 0; i < parts.size(); i++) {
            String p = parts.get(i);
            if (i > 0 && !p.startsWith(PFX)) {
                p = PFX + "(계속 " + (i + 1) + "/" + parts.size() + ")\n" + p;
            }
            boolean last = i == parts.size() - 1;
            try {
                client.connect();
                List<List<Choice>> rows = last ? waitRows(wait) : List.of();
                if (rows.isEmpty()) {
                    client.sendToSelf(p);   // 버튼 없음: 지금과 같은 전송
                } else {
                    client.sendToSelf(p, rows);
                }
            } catch (RuntimeException e) {
                log.warn("이슈 에이전트 자기방 전송 실패: {}", e.toString());
            }
        }
    }

    private List<String> split(String text) {
        int max = Math.max(500, props.agent().maxMessageChars());
        List<String> parts = new ArrayList<>();
        String rest = text;
        while (rest.length() > max) {
            int cut = rest.lastIndexOf('\n', max);
            if (cut < max / 2) {
                cut = max;
            }
            parts.add(rest.substring(0, cut));
            rest = rest.substring(cut).replaceFirst("^\n", "");
        }
        parts.add(rest);
        return parts;
    }

    /** 확인 대기 버튼 줄(설계 확인: 진행·피드백·중단 / 리뷰 확인: 진행·diff·검증 + 피드백·중단). 버튼을 못 그리면 빈 목록(등록도 하지 않는다). */
    private List<List<Choice>> waitRows(WaitTarget w) {
        if (w == null || choices == null || !client.supportsChoices()) {
            return List.of();
        }
        Map<String, String> args = Map.of(ChoiceRegistry.ARG_SESSION, String.valueOf(w.sessionId()),
                ChoiceRegistry.ARG_STATE, w.state(), ChoiceRegistry.ARG_GENERATION, String.valueOf(w.generation()),
                ChoiceRegistry.ARG_REF, w.ref());
        Choice approve = waitChoice(ChoiceRegistry.WAIT_APPROVE, "진행", args, true);
        Choice feedback = waitChoice(ChoiceRegistry.WAIT_FEEDBACK, "피드백", args, false);
        Choice abort = waitChoice(ChoiceRegistry.WAIT_ABORT, "중단", args, false);
        if (IssueSession.REVIEW_WAIT.equals(w.state())) {
            Choice diff = waitChoice(ChoiceRegistry.WAIT_DIFF, "diff", args, false);
            Choice verify = waitChoice(ChoiceRegistry.WAIT_VERIFY, "검증", args, false);
            return List.of(List.of(approve, diff, verify), List.of(feedback, abort));
        }
        return List.of(List.of(approve, feedback, abort));
    }

    private Choice waitChoice(String kind, String label, Map<String, String> args, boolean once) {
        return new Choice(choices.register(kind, args, ChoiceRegistry.WAIT_TTL_MS, once), label);
    }
}
