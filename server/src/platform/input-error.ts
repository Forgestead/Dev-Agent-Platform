/**
 * 사용자가 고칠 수 있는 입력 오류(빈 질문, 없는 프로젝트, 잘못된 시각 …). 메시지를 그대로 화면에 보여 준다.
 * 화면 API 는 이것을 잡아 `{ ok: false, result: 메시지 }` 로 답한다(Java 의 `IllegalArgumentException` 자리).
 */
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}
