package io.github.lib0823.devagent.messenger.telegram;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** TC-034: / 명령 → 한글 명령 변환(순수 함수). 가짜 값만 쓴다. */
class TelegramCommandsTest {

    private static final String BOT = "dev_bot";

    private static String fwd(String text) {
        TelegramCommands.Result r = TelegramCommands.translate(text, BOT);
        assertTrue(r != null && r.forward() != null, "넘겨야 함: " + text);
        return r.forward();
    }

    private static String reply(String text) {
        TelegramCommands.Result r = TelegramCommands.translate(text, BOT);
        assertTrue(r != null && r.reply() != null, "답해야 함: " + text);
        return r.reply();
    }

    @Test
    void TC034_simpleAndArgCommands() {
        assertEquals("이슈 스캔", fwd("/scan"));
        assertEquals("이슈 상태", fwd("/status"));
        assertEquals("이슈 목록", fwd("/list"));
        assertEquals("이슈 프로젝트", fwd("/projects"));
        assertEquals("질문 batch: 질문", fwd("/ask batch: 질문"));
        assertEquals("질문", fwd("/ask"));
        assertEquals("이슈", fwd("/issue"));
        assertEquals("이슈 repo#3", fwd("/issue repo#3"));
        assertEquals("이슈 프로젝트 추가 owner/repo", fwd("/project_add owner/repo"));
        assertEquals("이슈 프로젝트 삭제 owner/repo", fwd("/project_remove  owner/repo  "));
    }

    @Test
    void TC034_confirmationReplyCommandsWithAndWithoutRef() {
        assertEquals("진행", fwd("/go"));
        assertEquals("shop#1 진행", fwd("/go shop#1"));
        assertEquals("#7 diff", fwd("/diff #7"));
        assertEquals("owner/shop#1 검증", fwd("/verify owner/shop#1"));
        assertEquals("검증", fwd("/verify"));
        assertEquals("이슈 중단", fwd("/stop"));
        assertEquals("이슈 중단 shop#1", fwd("/stop shop#1"));
    }

    @Test
    void TC034_nonRefArgumentOnReplyCommandIsUsageNotForwarded() {
        assertEquals("사용법: /go [repo#n]", reply("/go 지금"));
        assertTrue(reply("/stop shop").startsWith("사용법: /stop"));
    }

    @Test
    void TC034_feedbackKeepsNewlines() {
        assertEquals("shop#1 피드백: 첫 줄\n둘째 줄", fwd("/feedback shop#1 첫 줄\n둘째 줄"));
        assertEquals("피드백: 글 하나", fwd("/feedback 글 하나"));
        assertEquals(TelegramCommands.FEEDBACK_USAGE, reply("/feedback"));
        assertEquals(TelegramCommands.FEEDBACK_USAGE, reply("/feedback shop#1"));
    }

    @Test
    void TC034_nameCaseAndBotSuffix() {
        assertEquals("이슈 스캔", fwd("/SCAN"));
        assertEquals("이슈 스캔", fwd("/scan@Dev_Bot"));
        assertEquals(TelegramCommands.UNKNOWN_REPLY, reply("/scan@other_bot"));
        assertEquals(TelegramCommands.UNKNOWN_REPLY, TelegramCommands.translate("/scan@dev_bot", null).reply());
    }

    @Test
    void TC034_unknownHelpStartAndMalformed() {
        assertEquals(TelegramCommands.UNKNOWN_REPLY, reply("/nope"));
        assertEquals(TelegramCommands.UNKNOWN_REPLY, reply("/"));
        assertEquals(TelegramCommands.UNKNOWN_REPLY, reply("/한글"));
        assertEquals(TelegramCommands.helpText(), reply("/help"));
        assertEquals(TelegramCommands.helpText(), reply("/start"));
    }

    @Test
    void TC034_nonSlashTextIsNotTouched() {
        assertNull(TelegramCommands.translate("이슈 스캔", BOT));
        assertNull(TelegramCommands.translate("hello /scan", BOT));
        assertNull(TelegramCommands.translate(null, BOT));
    }

    @Test
    void TC034_tableIsSingleSourceForMenuAndHelp() {
        Set<String> names = new HashSet<>();
        TelegramCommands.menu().forEach(m -> names.add(m.get("command")));
        assertEquals(TelegramCommands.TABLE.size(), names.size());
        String help = TelegramCommands.helpText();
        for (String n : names) {
            assertTrue(help.contains("/" + n), n);
        }
    }
}
