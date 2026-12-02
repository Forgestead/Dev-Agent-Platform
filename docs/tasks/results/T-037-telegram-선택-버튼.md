# T-037 변경 설명서 — Telegram 선택 버튼

> 담당: backend-dev (backend-dev) · 2026-11-30 · 지시서: [T-037](../T-037-telegram-선택-버튼.md)

## 요약
T-036이 만든 선택지 규약(`supportsChoices`·`sendSelf(text, rows)`·`promptSelf`·`clearChoices`·`IncomingMessage.choiceId`)을 Telegram 어댑터가 구현했다(FR-401·402, OI-50·52, 06 §4.2 규칙 1·5~9).
인라인 키보드(`callback_data` = `Choice.id`), 답장 입력(`force_reply` + 연결표), `callback_query` 수신(검사 → 즉시 `answerCallbackQuery` → 코어)을 더했다.
코어는 고치지 않았다. 버전 2.7.0.

## 그림
### 그림 1. callback_query 수신
```mermaid
sequenceDiagram
  participant TG as Telegram Bot API
  participant AD as TelegramMessengerAdapter
  participant RX as MessengerReceiver(코어)
  AD->>TG: getUpdates(allowed_updates message+callback_query)
  TG-->>AD: update(callback_query)
  AD->>AD: callbackRejection 검사
  alt 다른 대화·다른 사용자·message 없음·봇 자신·data 형식 다름·허용 대화 없음
    AD->>AD: 넘기지도 응답하지도 않음, 커서만 전진
  else 통과
    AD->>TG: answerCallbackQuery(글자 없음)
    Note over AD,TG: 실패하면 WARN 한 줄, 처리는 계속
    AD->>RX: IncomingMessage(id=버튼 글 id, body 빈 글, choiceId=data)
  end
```
검사는 `message.chat.id`와 `from.id`가 둘 다 허용 대화 id일 때만 통과한다. 검사에 걸린 누름에는 `answerCallbackQuery`도 부르지 않아 다른 계정이 반응을 얻지 못한다. `callback_query`는 페어링 후보(`remember`)로 쓰지 않는다. 로그에는 거절 종류(chat/message/bot/data)만 DEBUG로 남는다.

### 그림 2. 답장 입력
```mermaid
sequenceDiagram
  participant CO as 코어(등록부·라우터)
  participant AD as TelegramMessengerAdapter
  participant CT as TelegramChoices 연결표
  participant TG as Telegram
  CO->>AD: promptSelf(text, inputId)
  AD->>TG: sendMessage(reply_markup force_reply)
  TG-->>AD: message_id
  AD->>CT: link(message_id, inputId)
  TG-->>AD: 사용자 답장(reply_to_message.message_id)
  alt 연결 있음, 본문이 / 로 시작하지 않음
    AD->>CT: unlink
    AD->>CO: IncomingMessage(body=답장 글, choiceId=inputId)
  else 본문이 / 로 시작
    AD->>CO: TelegramCommands 변환 결과, choiceId 없음(연결 유지)
  else 모르는 글에 대한 답장
    AD->>CO: 지금과 같은 일반 글
  end
```
연결표는 상한 100개(오래된 것부터 버림), 24시간 지난 항목 정리, 메모리에만 둔다. 10분 만료는 어댑터가 판정하지 않고 코어가 한다(10분 넘은 답장도 연결이 남아 있으면 choiceId를 넘긴다). `/`로 시작하는 답장은 입력이 아니라 명령이라 T-037 지시대로 변환을 적용하고(코어 라우터는 `/ask`를 모른다 — T-036 리뷰 LOW-6) 연결을 남긴다.

### 그림 3. 분할 전송에서 키보드 위치
```mermaid
flowchart LR
  T[긴 글 + rows] --> S[split 4000자 단위]
  S --> C1[조각 1: 키보드 없음]
  S --> C2[조각 2: 키보드 없음]
  S --> C3[마지막 조각: inline_keyboard]
```
버튼 id가 `^[A-Za-z0-9_-]{16}$`가 아니면 그 버튼만 빼고 WARN 한 줄(개수만, 값 없음). 남는 버튼이 없거나 허용 대화가 없으면 글만 보낸다.

## 파일 지도
| 파일 | 추가/수정 | 역할 |
|---|---|---|
| `messenger/telegram/TelegramChoices.java` | 추가 | 키보드·force_reply 조립, id 형식 검사, 답장 연결표 |
| `messenger/telegram/TelegramMessengerAdapter.java` | 수정 | 포트 default 4개 구현, `callback_query` 수신, 답장 입력, `allowed_updates` 확장(496 → 637줄) |
| `TelegramChoicesTest.java` | 추가 | TC-036 ①~⑧ 21건 |
| `TelegramMessengerAdapterTest.java` | 수정 | `allowed_updates` 기대값 한 줄 |
| `README.md` | 수정 | 선택 버튼 설명 |
| `CLAUDE.md` | 수정 | 버전 절 한 줄(2.7.0). 「2.5.0」 중복 문장은 없었음 |
| `build.gradle` | 수정 | `version = '2.7.0'` |

`git status` 기준 변경은 위 파일뿐이며 `command/`·`issue/`·`research/`·`messenger/*.java`(코어)에는 diff가 없다.

## 주요 결정
| 결정 | 이유 | 검토한 대안 |
|---|---|---|
| 검사 사유를 함수(`callbackRejection`)로 분리 | 함수 50줄·중첩 제한, 로그에는 종류만 | 한 함수에 인라인 |
| `sendOne`이 응답을 돌려줌(markup 인자 추가) | `promptSelf`가 `message_id`를 받아야 함 | 별도 전송 함수 |
| 허용 대화가 없을 때 `sendSelf(text, rows)`·`promptSelf`는 `sendSelf(text)`로 위임(기존대로 예외) | 지시 "글만 보낸다"와 기존 미설정 오류 규칙 일치 | 조용히 무시 |
| 답장 판정은 명령 변환보다 앞, `/` 시작 본문은 제외 | 지시 범위 6 | 변환 뒤 판정 |
| `callback_query`의 `sentAt`은 수신 시각 | 버튼 글의 날짜는 누름 시각이 아님 | message.date |

## 지시서 밖 추가
없음.

## 제안
없음. (코어 변경이 필요한 규약 부족은 없었다.)

## 검증
- 검증 명령: `./gradlew test bootJar` → 전체 420건 통과, 실패 0, jar 빌드 성공.
- 기동 확인: 포트 8778·임시 디렉터리·내장 DB·가짜 토큰·`TELEGRAM_API_URL=http://127.0.0.1:1`·`PLATFORM_MESSENGER=telegram`, `/api/system/status` 200, `No default constructor` 없음, `/api/system/shutdown` 200 뒤 8778·54329 닫힘.
- 테스트: 신규 21건(TC-036 ①~⑧ — 지원 조건, 키보드, 분할 마지막 조각, 잘못된 id, clearChoices 성공·실패, 거절 callback 6종과 커서 전진, 정상 누름, 답장 입력·`/` 답장·만료 후 답장·상한 100, 로그·health 누출 없음). 기존 TC-018·019·033·034 통과. 커버리지 수치는 측정하지 않았고 새 분기는 시험이 지난다.
- security-scan(호출함): 변경 범위에서 하드코딩 비밀·명령 실행·인젝션 없음. 로그에 `callback_data`·버튼 글자·답장 글·chat id·토큰 없음(시험으로 확인). 입력 경계는 허용 대화·사용자·`data` 형식 검사.

## 사용자가 확인할 것
서버 반영 뒤 휴대폰에서(실제 Telegram 왕복은 자동 시험이 확인하지 못한다):
1. `/ask` → 프로젝트 버튼 → 안내 글에 답장으로 질문 → 접수 확인
2. `/issue` → 저장소 버튼 → 이슈 버튼으로 시작
3. `/project_remove` → [빼기]·[취소]
4. 설계·리뷰 확인 대기 알림의 [진행]·[diff]·[검증]·[피드백](답장)·[중단](확인)
5. 같은 버튼 두 번 누름 → 「이미 처리한 버튼입니다」
6. 재시작 뒤 옛 버튼 → 만료 안내
7. 다른 계정이 같은 봇에서 버튼을 눌러도 반응 없음
