# T-037. Telegram 선택 버튼 — 인라인 키보드·답장 입력·`callback_query` 수신

```
id: T-037
담당: backend-dev (backend-dev)
상태: 완료
depends: [T-036]
병렬: 불가
충돌: [T-036]
관련 제안: -
Redmine 일감: 없음
Figma 반영: 아니오
유형: 구현
QA 확인: 아니오
DB 접속: 없음
대상: -
대상 저장소: -
클러스터 접속: 없음
수집 자료: -
작성: 2026-11-30
```

## 목적
T-036이 만든 선택지 규약을 Telegram 어댑터가 구현한다. 그러면 휴대폰에서 `/ask`·`/issue`·`/project_remove`를 누르면 고르기 버튼이 뜨고, 확인 대기 알림의 [진행]·[diff]·[검증]·[피드백]·[중단]을 누르기만 해도 답이 된다.

QA 확인은 아니오다. Telegram 어댑터 안의 변환과 HTTP 호출이라 qa가 앱으로 확인할 경로가 없다. 실제 버튼 표시와 누름 왕복은 서버 반영 뒤 사용자가 확인한다(07 TC-036 비고, 설명서 「사용자가 확인할 것」).

## 근거
- 구조: [02 §2.3](../02-architecture.md) 「메신저」의 **선택지(버튼) 규약**(어댑터는 id를 `callback_data`에 그대로 싣고, 따로 기억하는 것은 "답장 입력 요청 글 id → 입력 id" 하나), [02 §3.1](../02-architecture.md) 「버튼 눌림」(`allowed_updates`에 `callback_query`, 허용 대화·보낸 사람 검사, 즉시 `answerCallbackQuery`)
- 기능·규칙: [06 §4.2](../06-functional-specification.md) 「메신저 선택 버튼」 규칙 1·5~7(그리기·답장 입력·누를 수 있는 사람·누름 응답), 규칙 8(분할 시 마지막 조각), 규칙 9(로그). `/` 명령 변환은 같은 절 「Telegram `/` 명령 메뉴」(T-035)
- 결정: 00-INDEX `OI-50`(결정), `OI-52`(결정 2026-11-30 — ④ 답장 입력 취소 버튼 없음·10분 만료)
- 요구사항: `FR-401`, `FR-402` ([01 §4](../01-requirements.md))
- 테스트: `TC-036`(신규 ①~⑧), 회귀 `TC-018`·`TC-019`·`TC-033`·`TC-034` ([07 §4](../07-test-plan.md))
- 선행: T-036의 `Choice`·`MessengerPort` default 메서드 4개·`IncomingMessage.choiceId`(7개 인자)
- 진단(PM 코드 확인, HEAD 537d6aa):
  - `messenger/telegram/TelegramMessengerAdapter` 496줄. `getUpdates`가 `allowed_updates = ["message"]`(341행), `accept(update)`(347행)가 `remember(update)`(페어링 후보) → 허용 대화·전달 글·봇 자신 검사 → `TelegramCommands.translate` → `IncomingMessage` 순서로 처리한다. `sendSelf(text)`(432행)가 4096자 기준으로 나눠 보낸다.
  - `TelegramHttpApi.call(method, params, timeout)`가 Bot API를 호출하고, 실패하면 토큰·URL 없는 `TelegramApiException`을 던진다.

## 관련 코드 경로
- 수정: `src/main/java/io/github/lib0823/devagent/messenger/telegram/TelegramMessengerAdapter.java`
- 신규(권장): `messenger/telegram/TelegramChoices.java` — `inline_keyboard`·`force_reply` 본문 조립, `callback_query` 해석·검사, 답장 입력 연결표(어댑터가 800줄·함수 50줄을 넘지 않게)
- 시험: `src/test/java/.../messenger/telegram/TelegramMessengerAdapterTest.java`(경로 추가), `TelegramChoicesTest.java`(신규) — 이름은 구현 결정
- 수정: `README.md`(메신저 명령 절에 버튼 설명 몇 줄), `CLAUDE.md` 「버전」 절("메신저 선택 버튼부터 2.7.0" — T-035 검수 때 지적한 「Telegram 어댑터부터 2.5.0」 중복 문장이 남아 있으면 함께 정리), `build.gradle` `version = '2.7.0'`
- 참고(읽기만): T-036 결과의 `messenger/MessengerPort.java`·`Choice.java`·`IncomingMessage.java`, `messenger/telegram/TelegramCommands.java`, `messenger/telegram/TelegramHttpApi.java`

## 범위
1. **`supportsChoices()`**: 허용 대화(`allowedChatId != null`)가 있을 때만 `true`. 페어링 모드(미설정·숫자 아님)에서는 `false`라 코어가 선택지를 만들지 않는다(06 규칙 6).
2. **`sendSelf(text, rows)`**: 지금 `sendSelf(text)`와 같이 나눠 보내고, `reply_markup.inline_keyboard`는 **마지막 조각에만** 싣는다. 줄·글자는 받은 그대로이고 `callback_data`는 `Choice.id` 그대로다. id가 64바이트를 넘거나 형식(`^[A-Za-z0-9_-]{16}$`)이 아니면 그 버튼은 싣지 않고 WARN 한 줄을 남긴다(값 없이). 허용 대화가 없으면 선택지 없이 글만 보낸다. `rows`가 비면 `sendSelf(text)`와 같다.
3. **`promptSelf(text, inputId)`**: `reply_markup = {"force_reply": true}`로 보내고, 응답의 `message_id` → `inputId`를 연결표에 넣는다. 연결표는 상한 100개(넘으면 오래된 것부터 버림)를 둔다. 10분 만료는 어댑터가 판정하지 않는다(범위 6 — 코어 등록부가 판정한다). 다만 24시간 지난 항목은 지워도 된다(시각 주입). 메모리에만 두고 재시작하면 사라진다. 글이 4096자를 넘는 경우는 없지만, 넘으면 잘라서 한 글로 보낸다(답장 연결이 한 글이어야 한다).
4. **`clearChoices(messageId)`**: `editMessageReplyMarkup`(`chat_id` = 허용 대화, `message_id`, `reply_markup = {"inline_keyboard": []}`)을 부른다. 숫자가 아닌 id나 허용 대화가 없으면 아무 일도 하지 않는다.
5. **`callback_query` 수신**(06 규칙 6·7, 02 §3.1):
   - `getUpdates`의 `allowed_updates`를 `["message", "callback_query"]`로 바꾼다.
   - 받으면 **검사를 먼저** 한다: 허용 대화가 있고, `callback_query.message`가 있으며, `message.chat.id`와 `from.id`가 **둘 다** 허용 대화 id여야 한다(개인 대화라 같은 값). 봇 자신이 보낸 것이 아니어야 하고, `data`가 범위 2의 형식이어야 한다. 하나라도 어긋나면 넘기지도 응답하지도 않고(`answerCallbackQuery`도 부르지 않음) 커서만 전진한다.
   - 통과하면 즉시 `answerCallbackQuery`(`callback_query_id`, 글자 없음)를 한 번 부른다. 실패하면 WARN 한 줄을 남기고 처리는 계속한다. 그다음 `IncomingMessage(id = message.message_id, senderId = from.id, senderName, body = "", sentAt, rawJson = null, choiceId = data)`를 돌려준다.
   - `callback_query`는 페어링 후보(`remember`)로 쓰지 않는다. 페어링 코드는 지금처럼 글로만 받는다.
6. **답장 입력**(06 규칙 5): 허용 대화의 글(기존 `accept` 검사를 모두 통과한 것)이 `reply_to_message.message_id`를 가지고 그 id가 연결표에 있으면, `choiceId` = 입력 id, `body` = 답장 글로 넘기고 연결표에서 뺀다. 답장 글이 `/`로 시작하면 입력으로 보지 않는다(`choiceId = null`, T-035 명령 변환 그대로, 연결은 남겨 둔다). 답장이 아니거나 모르는 글에 대한 답장이면 `choiceId = null`로 지금과 똑같이 넘긴다. 10분이 지난 답장도 연결표에 남아 있으면 `choiceId` = 입력 id로 넘긴다. 코어 등록부가 만료를 판정하고 「입력 시간이 지났습니다」로 답한다(만료 판정을 한곳에 둔다).
7. **오류**(TC-036 ⑦): `answerCallbackQuery`·`editMessageReplyMarkup`·선택지 붙인 `sendMessage`의 실패는 기존 `TelegramApiException` 규칙대로 처리한다. `clearChoices`·`answerCallbackQuery`는 예외를 밖으로 던지지 않고 WARN 한 줄(예외 클래스·HTTP 상태만)을 남긴다. 선택지 붙인 전송 실패는 `sendSelf(text)` 실패와 같이 호출자에게 알린다. 수신 루프는 계속 돈다.
8. **로그·health**(06 규칙 9): 로그와 `health()`에 `callback_data`·버튼 글자·답장 글·chat id 값·토큰·API 주소 원문을 남기지 않는다. 필요하면 종류만 남긴다(DEBUG, 예: `callback accepted`, `callback rejected: chat`). `health()`는 여전히 HTTP 호출이 없다.
9. README·CLAUDE.md·`build.gradle`(2.7.0 — 기능 추가 = minor) 갱신. 커밋은 T-036과 한 묶음(메인 세션).

## 범위 밖
- 코어(`messenger/*.java` 포트·서비스·등록부, `command/`, `issue/`, `research/`) — T-036 결과를 고치지 않는다. 규약이 부족하면 고치지 말고 응답과 설명서 `제안`에 보고한다.
- 버튼 목록·뜻(어떤 버튼을 언제 붙일지)은 코어 몫이다. 어댑터가 프로젝트·이슈 목록을 조회하거나 알림 본문(`repo#n`)을 읽어 버튼을 만들지 않는다.
- 고정 reply keyboard, 인라인 모드(`inline_query`), 답장 입력 취소 버튼(OI-52 ④), 버튼 상태 저장.
- `/` 명령 표·등록(T-035) 변경. OI-47·48·49(범위 밖 기록 사항 — 49 본문 읽기 제한 시간은 이번에 같이 고치지 않는다).
- 화면(`static/`).

## 완료 조건
- [ ] `TC-036` ①~⑧이 자동 테스트로 있고 통과한다. 기존 `TC-018`·`TC-019`·`TC-033`·`TC-034`, T-036의 `TC-035` 시험이 그대로 통과한다
- [ ] `getUpdates` 요청의 `allowed_updates`가 `message`·`callback_query` 둘이다(시험으로 확인)
- [ ] 다른 대화의 `callback_query`, `from.id`가 다른 것, `message` 없는 것, 형식이 다른 `data`는 넘겨지지 않고 `answerCallbackQuery`도 불리지 않으며 커서는 전진한다(각 시험)
- [ ] 허용 대화의 정상 누름은 `answerCallbackQuery` 1회 + `IncomingMessage.choiceId` = 그 id·`id` = 버튼이 달린 글 id·`body` = ""
- [ ] 4096자 넘는 글 + 선택지에서 `inline_keyboard`는 마지막 `sendMessage`에만 있다
- [ ] 허용 대화 미설정이면 `supportsChoices()`가 `false`이고, 선택지 없이 글만 보내며, `callback_query`를 넘기지 않는다
- [ ] 로그 캡처·`health()` 결과에 `callback_data`·버튼 글자·답장 글·chat id 값·토큰·API 주소가 없다(시험으로 확인)
- [ ] `command/`·`issue/`·`research/`·`messenger/*.java`(코어)에 T-036 결과 대비 diff가 없다(`git diff --stat`으로 T-037 변경 파일이 `messenger/telegram/`·시험·README·CLAUDE.md·`build.gradle`뿐임을 설명서 파일 지도에 적는다)
- [ ] `TelegramMessengerAdapter.java` 800줄 이하, 새·바뀐 함수 50줄 이하
- [ ] 앱이 기동한다(8778 등에서 `/api/system/status` 200, 로그에 `No default constructor` 없음)
- [ ] README·CLAUDE.md 버전 절·`build.gradle` 2.7.0
- [ ] 명세와 구현이 다르면 응답에 보고했다
- [ ] 변경 설명서(`docs/tasks/results/T-037-telegram-선택-버튼.md`)가 그림(① `callback_query` 수신 → 검사 → `answerCallbackQuery` → 코어 ② 답장 입력: `promptSelf` → 연결표 → 답장 글 → 코어 ③ 분할 전송에서 키보드 위치)·그림별 설명과 함께 있고, 「사용자가 확인할 것」에 다음을 적었다: 서버 반영 뒤 휴대폰에서 `/ask` → 프로젝트 버튼 → 답장으로 질문 접수, `/issue` → 저장소 → 이슈 버튼으로 시작, `/project_remove` → [빼기]·[취소], 설계·리뷰 확인 대기 알림의 버튼([진행]·[diff]·[검증]·[피드백] 답장·[중단] 확인), 같은 버튼 두 번 누름, 재시작 뒤 옛 버튼의 만료 안내, 다른 계정이 같은 봇에서 버튼을 눌러도 반응 없음

## 변경 설명서
개발 에이전트가 작성: [results/T-037-telegram-선택-버튼.md](./results/T-037-telegram-선택-버튼.md)

## 검증 명령
```bash
./gradlew test bootJar
```

## 검증 증거
- 일시: 2026-11-30 16:20
- 명령: `./gradlew test bootJar` (+ 8778 기동 확인: 임시 디렉터리·내장 DB·가짜 토큰·닫힌 loopback API 주소·`PLATFORM_MESSENGER=telegram`)
- 결과: 전체 420건 통과·실패 0(T-037 신규 `TelegramChoicesTest` 21건), jar 빌드 성공. 기동 `/api/system/status` 200, `No default constructor` 0건, `/api/system/shutdown` 200 뒤 8778·54329 닫힘
- 변경 설명서: [results/T-037-telegram-선택-버튼.md](./results/T-037-telegram-선택-버튼.md)

## 이력
| 일자 | 상태 | 내용 |
|---|---|---|
| 2026-11-30 | 대기 | PM 작성. OI-50 결정·OI-52 결정(가정대로). 2.7.0(기능 추가). 리뷰는 security-reviewer 1회(새 외부 입력 `callback_query`, T-036+T-037 diff — BOARD 비고) |
| 2026-11-30 | 완료 | PM 검수 통과. 지시서 PM 작성본 대비 변경은 상태·검증 증거뿐. `./gradlew test bootJar` PM 재실행 → 420건 실패 0(`TelegramChoicesTest` 21건), bootJar 성공. `git status` 변경 파일 = 설명서 파일 지도(코어 `messenger/*.java`·`command/`·`issue/`·`research/` diff 없음). 어댑터 637줄, `allowed_updates` 시험 2곳, 설명서 그림 3·「사용자가 확인할 것」 1~7. 기동 확인은 개발 에이전트 기록(8778 200). security-reviewer 승인(CRITICAL·HIGH·MEDIUM 0, LOW 6) — LOW-1·2(제어 문자)·4(코어 `command/MessengerChoiceRouter`, 이 작업 범위 밖)와 LOW-5(어댑터 `peek`+`unlink` → `take`)는 T-038로, LOW-2 후단·LOW-3은 OI-53, LOW-6 조치 없음. 남은 것: 서버 반영(T-038 뒤 2.7.1) 뒤 사용자 확인 1~7 |
