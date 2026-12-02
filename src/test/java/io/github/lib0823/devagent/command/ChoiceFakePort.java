package io.github.lib0823.devagent.command;

import io.github.lib0823.devagent.messenger.Choice;
import io.github.lib0823.devagent.messenger.MessengerPort;
import io.github.lib0823.devagent.messenger.SelfInbox;
import io.github.lib0823.devagent.platform.PortHealth;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** 선택지 규약을 기록하는 가짜 어댑터(TC-035): 글·버튼 달린 글·답장 요청·버튼 지우기를 따로 쌓는다. */
class ChoiceFakePort implements MessengerPort {

    record WithChoices(String text, List<List<Choice>> rows) {
    }

    record Prompt(String text, String inputId) {
    }

    volatile boolean supports = true;
    final List<String> sent = new CopyOnWriteArrayList<>();
    final List<WithChoices> choiceSends = new CopyOnWriteArrayList<>();
    final List<Prompt> prompts = new CopyOnWriteArrayList<>();
    final List<String> cleared = new CopyOnWriteArrayList<>();

    public String provider() { return "fake"; }
    public PortHealth health() { return PortHealth.of("fake", PortHealth.OK, "ok"); }
    public String selfId() { return "U1"; }
    public void connect() { }
    public void reset() { }
    public SelfInbox receiveSelf(String cursor, Duration timeout) { return new SelfInbox(List.of(), cursor); }

    public void sendSelf(String text) { sent.add(text); }

    @Override public boolean supportsChoices() { return supports; }
    @Override public void sendSelf(String text, List<List<Choice>> rows) { choiceSends.add(new WithChoices(text, rows)); }
    @Override public void promptSelf(String text, String inputId) { prompts.add(new Prompt(text, inputId)); }
    @Override public void clearChoices(String messageId) { cleared.add(messageId); }

    /** 선택지·답장 요청·지우기 호출 수 합(미지원이면 0이어야 한다). */
    int choiceCalls() { return choiceSends.size() + prompts.size() + cleared.size(); }
}
