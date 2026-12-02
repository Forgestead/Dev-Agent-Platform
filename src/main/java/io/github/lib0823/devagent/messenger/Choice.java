package io.github.lib0823.devagent.messenger;

/**
 * 메신저 중립 선택지(버튼) 하나. {@code id} 는 코어가 만든 불투명 문자열({@link ChoiceRegistry})이고,
 * 어댑터는 그것을 메신저의 버튼 데이터에 그대로 싣고 눌림을 {@link IncomingMessage#choiceId()} 로 돌려줄 뿐이다.
 *
 * @param id    버튼 id(16자 URL-safe)
 * @param label 버튼에 그릴 글자
 */
public record Choice(String id, String label) {
}
