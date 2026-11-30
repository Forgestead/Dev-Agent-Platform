package io.github.lib0823.devagent.messenger;

import java.time.OffsetDateTime;

/**
 * 메신저 중립 수신 메시지.
 *
 * @param id       자기 대화 안에서 고유한 메시지 id(어댑터가 정하는 문자열). 버튼 눌림이면 버튼이 달린 글의 id
 * @param rawJson  어댑터 원본(디버깅·재처리용, 없으면 null)
 * @param choiceId 선택지 id — 버튼 눌림(body 는 빈 글)이면 버튼 id, 답장 입력이면 입력 id(body 는 답장 글). 일반 글이면 null
 */
public record IncomingMessage(String id, String senderId, String senderName, String body, OffsetDateTime sentAt, String rawJson,
                              String choiceId) {

    /** 일반 글(선택지와 무관): {@code choiceId = null}. */
    public IncomingMessage(String id, String senderId, String senderName, String body, OffsetDateTime sentAt, String rawJson) {
        this(id, senderId, senderName, body, sentAt, rawJson, null);
    }
}
