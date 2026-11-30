# T-035. Telegram `/` 명령 메뉴 — 등록과 한글 명령 변환

```
id: T-035
담당: backend-dev (backend-dev)
상태: 대기
depends: [T-013]
병렬: 가능
충돌: []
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
휴대폰 Telegram에서 `/`를 누르면 명령 목록이 뜨고, 고르기만 하면 기존 한글 명령(`이슈 스캔`, `질문 …`, `진행` …)과 똑같이 처리된다. 지금은 자동완성이 없어 한글 명령을 손으로 쳐야 해서 불편하다(사용자 보고 2026-11-30, 서버 2.5.0).

QA 확인은 아니오다: 화면이 없고 Telegram 어댑터 안의 변환이라 qa가 앱으로 확인할 경로가 없다(실제 Telegram 왕복은 서버 반영 뒤 사용자 확인 — 07 TC-034 비고).

## 근거
- 화면·규칙: [06 §4.2](../06-functional-specification.md) 「Telegram `/` 명령 메뉴」 표와 규칙 ①~⑦, [06 §3.5](../06-functional-specification.md) Phase 4 (2.6.0) 줄
- 요구사항: `FR-401`, `FR-402`, `FR-203` ([01 §4](../01-requirements.md))
- 테스트: `TC-034`(신규), 회귀 `TC-018`·`TC-019`·`TC-033` ([07 §4](../07-test-plan.md))
- 진단(PM 코드 확인, HEAD 3b3ee4c):
  - `command/MessengerCommandRouter.route` — 첫 단어 `이슈` → `IssueAgentService.command(rest)`, `질문`·`질의` → `ResearchService.submitFromMessenger(rest)`, 그 외 → `IssueAgentService.deliverReply(body)`(대기 없으면 `GUIDE`).
  - `IssueAgentService.command` — 빈 값·`도움말` → `help()`, `상태`, `목록`, `스캔`, `프로젝트`, `프로젝트 추가|삭제 <경로>`, `중단 [repo#n]`, 그 외 `startManual`(ref·URL).
  - `IssueTexts.parseSelfReply` — `APPROVE`(진행·승인…)·`ABORT`·`STATUS`·`DIFF`·`isVerifyOnly`(검증)·`FEEDBACK_PREFIX`(`피드백:` …). 대기 2건 이상이면 `splitSessionRef`가 앞의 `repo#n`을 대상 지정으로 본다(`^path#n[:,]? 나머지`).
  - `ResearchService.submitFromMessenger("")` → 사용법 문장을 돌려준다. `command("")` → `help()`. 그래서 인자 없는 `/ask`·`/issue`는 **변환만 하면 코어가 사용법을 답한다**(어댑터가 따로 답하지 않음).
  - `TelegramMessengerAdapter` — `connect()`(getMe), `accept(update)`(허용 대화·전달 글·봇 자신 검사 뒤 `IncomingMessage`), 파일 419줄.

## 관련 코드 경로
- 수정: `src/main/java/io/github/lib0823/devagent/messenger/telegram/TelegramMessengerAdapter.java`
- 신규(권장): `src/main/java/io/github/lib0823/devagent/messenger/telegram/TelegramCommands.java` — 명령 표·변환 순수 함수(어댑터가 800줄·함수 50줄 규칙을 넘지 않게)
- 시험: `src/test/java/io/github/lib0823/devagent/messenger/telegram/TelegramCommandsTest.java`(신규), `TelegramMessengerAdapterTest.java`(등록·변환 경로 추가)
- 수정: `README.md`(메신저 명령 절에 `/` 명령 표, 「Telegram 연결」 3단계에 `/` 메뉴 한 줄), `CLAUDE.md` 「버전」 절(“Telegram `/` 명령 메뉴부터 2.6.0”), `build.gradle` `version = '2.6.0'`
- 참고(읽기만): `command/MessengerCommandRouter.java`, `issue/IssueAgentService.java`(`command`·`deliverReply`·`requestAbort`), `issue/IssueTexts.java`, `research/ResearchService.java`(`submitFromMessenger`)

## 범위
1. **명령 표 하나**(06 §4.2 표 그대로)를 `TelegramCommands`에 상수로 두고, 등록 목록·변환·`/help` 답이 모두 이 표에서 나오게 한다(어긋나지 않게).
2. **등록**: 허용 대화가 설정돼 있으면(`allowedChatId != null`) `connect()`의 getMe 성공 뒤 `setMyCommands`를 `scope = {"type":"chat","chat_id":<허용 대화>}`로 한 번 부른다. 미설정·숫자 아님이면 부르지 않는다. 같은 프로세스에서 성공했으면 재연결(`reset()` 뒤 `connect()`) 때 다시 부르지 않고, 실패했으면 다음 `connect()`에서 다시 시도한다.
   - 기본 scope(default)로 등록하지 않는 이유: 봇은 누구나 찾아 대화를 열 수 있고, 허용 대화 밖에서는 명령이 처리되지 않으므로 메뉴를 보여 줄 이유가 없다(명령 이름 노출 최소화). 06 §4.2 규칙 ②.
3. **실패는 기동·연결 실패가 아니다**: `setMyCommands` 예외(`TelegramApiException`·`RuntimeException`)는 잡아서 WARN 로그 한 줄(예외 클래스와 토큰·URL 없는 요약만 — 기존 `TelegramApiException` 메시지 규칙)로 남기고 `connect()`는 정상 반환한다. `health()` details에 `commands` = `registered` / `failed` / `skipped`(허용 대화 없음) / `pending`(아직 연결 전)을 싣는다. 요약(summary)·상태(OK/WARN)는 바꾸지 않는다. `health()`는 여전히 HTTP 호출 없음.
4. **변환**(`accept` 안, 기존 검사를 모두 통과한 뒤에만): 본문이 `/`로 시작하면 `^/([A-Za-z0-9_]{1,32})(@\S+)?(?:\s+(.*))?$`(DOTALL)로 나눈다.
   - 이름은 소문자로 비교한다. `@봇이름`이 붙었으면 getMe의 username과 대소문자 무시로 같을 때만 인정하고, 다르면 알 수 없는 명령으로 본다.
   - 표에 있는 명령 → 06 §4.2 표의 한글 문장으로 바꾼 `IncomingMessage`를 돌려준다(메시지 id·보낸 사람·시각은 원래 값). 인자는 앞뒤 공백만 정리하고 그대로 붙인다(줄바꿈 보존).
   - 확인 대기 답변 명령(`/go`·`/diff`·`/verify`·`/feedback`)은 인자의 첫 토큰이 `^[A-Za-z0-9_.\-/]*#\d+$`이면 대상 지정으로 보고 `<ref> 진행`처럼 **앞에** 붙인다(코어 `splitSessionRef` 형식).
   - `/start`·`/help`·알 수 없는 명령·인자 없는 `/feedback` → 코어로 넘기지 않고(`null`) 어댑터가 `sendSelf`로 한 번 답한다(사용자가 친 명령의 답이라 알림 유형 끄기 대상이 아니다). 전송 실패는 잡아서 WARN(본문 없이)으로 남기고 수신은 계속한다. 커서는 다른 글과 같이 전진한다.
   - `/`로 시작하지 않는 글은 지금과 똑같이 넘긴다(변환 없음).
5. **페어링 모드와의 관계**: 허용 대화 미설정이면 지금처럼 명령을 처리하지 않는다(변환·답 모두 없음). `remember`(페어링 후보)는 원문 그대로 본다.
6. **로그**: 변환 전후 본문·인자는 로그에 남기지 않는다. 필요하면 명령 이름만(DEBUG).
7. `/stop`은 `이슈 중단 [ref]`로 바꾼다. `IssueAgentService.requestAbort`가 확인 대기(DESIGN_WAIT·REVIEW_WAIT) 세션에서도 중단으로 끝나는지 코드로 확인하고, 아니면 바꾸지 말고 응답·설명서 `제안`에 보고한다(코어 수정 금지).
8. README·CLAUDE.md·`build.gradle`(2.6.0 — 기능 추가 = minor) 갱신.

## 범위 밖
- `command/`(라우터·수신 루프), `issue/`, `research/`, `MessengerPort`·`MessengerService` 등 코어 — 고치지 않는다. 변환은 어댑터 안에서만.
- 인라인 버튼(확인 대기 알림의 「진행/중단/diff」 버튼)·고정 reply keyboard — 다음 기획(OI-50). `callback_query`를 `allowed_updates`에 넣지 않는다.
- 기본(default) scope 등록, `deleteMyCommands`, 언어별(`language_code`) 등록.
- OI-47·OI-48·OI-49(범위 밖 기록 사항).
- 화면(`static/`) — 메신저 탭 명령 안내 글은 바꾸지 않는다.

## 완료 조건
- [ ] `TC-034` ①~⑧이 자동 테스트(`TelegramCommandsTest`, `TelegramMessengerAdapterTest`)로 있고 통과한다. 기존 `TC-018`·`TC-019`·`TC-033` 시험이 그대로 통과한다
- [ ] 등록 요청 본문이 06 §4.2 표와 같다: 명령 이름이 모두 `^[a-z0-9_]{1,32}$`, 설명이 1~256자 한글, 개수 100 이하, scope가 허용 대화 하나
- [ ] `setMyCommands` 실패 시 `connect()`가 예외 없이 끝나고, 로그·`health()`에 토큰·API 주소 원문·chat id 값이 없다(시험으로 확인)
- [ ] 허용 대화가 아닌 글·전달 글·허용 대화 미설정일 때 `/명령`은 변환되지 않고 답도 없다(시험으로 확인)
- [ ] `command/`·`issue/`·`research/`·`messenger/*.java`(포트·서비스)에 diff가 없다(`git diff --stat`)
- [ ] `TelegramMessengerAdapter.java` 800줄 이하, 새·바뀐 함수 50줄 이하
- [ ] README 명령 표·CLAUDE.md 버전 절·`build.gradle` 2.6.0
- [ ] 명세와 구현이 다르면 응답에 보고했다(특히 범위 7 `/stop`)
- [ ] 변경 설명서(`docs/tasks/results/T-035-telegram-명령-메뉴.md`)가 그림(수신 → 검사 → 변환 → 라우터, 등록 시점)·설명과 함께 있고, 「사용자가 확인할 것」(서버 반영 뒤 휴대폰에서 `/` 메뉴가 뜨는지, `/scan`·`/ask`·확인 대기 중 `/go` 왕복, 다른 계정에는 메뉴가 안 뜨는지)을 적었다

## 변경 설명서
개발 에이전트가 작성: [results/T-035-telegram-명령-메뉴.md](./results/T-035-telegram-명령-메뉴.md)

## 검증 명령
```bash
./gradlew test bootJar
```

## 검증 증거
개발 에이전트가 작성: 실행한 명령, 결과 요약(통과/실패 수), 일시.

## 이력
| 일자 | 상태 | 내용 |
|---|---|---|
| 2026-11-30 | 대기 | PM 작성. 사용자 결정(① `/` 메뉴 먼저, ② 인라인 버튼은 다음 기획 — OI-50). 버전 2.6.0(기능 추가). 리뷰는 java-reviewer 1회(보안 리뷰 생략 근거는 BOARD 비고) |
