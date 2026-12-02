# T-038 변경 설명서 — 선택 버튼 보안 LOW 정리

> 담당: backend-dev (backend-dev) · 2026-11-30 · 지시서: [T-038](../T-038-선택-버튼-보안-LOW-정리.md)

## 요약
T-037 보안 리뷰의 LOW 넷을 정리했다(06 §4.2 「메신저 선택 버튼」 ②·규칙 5, TC-035 ⑫⑬).
이슈 버튼 글자가 코드 포인트 단위로 줄고 제어·서식 문자가 빠져 이모지 제목 때문에 Jackson 직렬화가 깨지는 일이 없어졌다.
`choiceId`가 붙은 `/` 글은 명령 라우터로 가지 않고, Telegram 답장 연결은 `take` 하나로 꺼낸다. 버전 2.7.1.

## 그림
### 그림 1. 답장 입력 처리 흐름
```mermaid
sequenceDiagram
  participant TG as TelegramMessengerAdapter
  participant CH as TelegramChoices
  participant R as MessengerChoiceRouter
  TG->>TG: acceptInputReply
  alt 답장 대상 없음 또는 / 로 시작
    TG-->>TG: null 반환 (연결 유지, 명령 변환 경로)
  else 일반 답장
    TG->>CH: take(replyTo, now)
    CH-->>TG: inputId 또는 null (꺼내며 삭제)
    TG->>R: IncomingMessage(choiceId=inputId)
    alt 본문이 / 로 시작 (규약 위반 원문)
      R-->>R: DEBUG 한 줄, 등록부·라우터 무변경
    else 정상
      R->>R: registry.claim → runInput
    end
  end
```
`/` 판정은 `take` 이전이라 `/` 답장은 연결을 남긴다. 코어의 `/` 분기는 어댑터가 규약을 어긴 경우의 방어선이다.

## 파일 지도
| 파일 | 추가/수정 | 역할 (한 줄) |
|---|---|---|
| `command/MessengerChoiceRouter.java` | 수정 | `issueLabel` 코드 포인트·제어 문자 처리, `handleInput` `/` 분기 변경 |
| `messenger/MessengerPort.java` | 수정 | `promptSelf` javadoc에 `/` 답장 규약 추가 |
| `messenger/telegram/TelegramChoices.java` | 수정 | `peek`+`unlink`를 `take`로 대체 |
| `messenger/telegram/TelegramMessengerAdapter.java` | 수정 | `acceptInputReply`가 `take` 사용 |
| `build.gradle` | 수정 | version 2.7.1 |
| `MessengerChoiceRouterTest.java` | 수정 | TC-035 ⑫ 추가, ⑬(기존 tc035_10 대체) |
| `TelegramChoicesTest.java` | 수정 | `peek` 사용을 `take`로 |

## 주요 결정
| 결정 | 이유 | 검토한 대안 |
|---|---|---|
| 짝 없는 서로게이트(`Character.SURROGATE`)도 제거 | Jackson 직렬화 실패 방지 | 대체 문자(U+FFFD)로 치환 |
| 줄임 뒤 `stripTrailing` 없이 31 코드 포인트 + `…` | 지시서 규칙 그대로 | 끝 공백 정리 |
| 기존 `tc035_10`(`/` 답장을 명령으로 라우팅 기대)을 ⑬으로 교체 | 지시서가 그 동작을 바꿈(`deliverReply` 호출 0 기대로 변경) | 시험 유지(범위 위반) |

## 지시서 밖 추가
없음

## 제안
없음

## 검증
- 검증 명령: `./gradlew test bootJar` → 성공, 테스트 421건·실패 0
- 기동: 8778, `/api/system/status` 200, `No default constructor` 0건, shutdown 200 후 8778·54329 닫힘, 임시 디렉터리 삭제 성공
- 테스트: ⑫(경계 이모지·이모지만·개행·RLO·영폭·짝 없는 서로게이트·빈 제목·null 제목, 실제 ObjectMapper 직렬화), ⑬ 추가, `take` 시험 보강. 기존 TC-036 ⑤ 등은 그대로 통과
- security-scan(skill 호출): 변경 diff에서 비밀값·exec/eval 패턴 없음. 외부 입력(이슈 제목) 정화는 오히려 강화됨. 발견 사항 없음
