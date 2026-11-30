# T-035. Telegram `/` 명령 메뉴 — 등록과 한글 명령 변환

```
id: T-035
담당: backend-dev (backend-dev)
상태: 완료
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
2. **등록**: 허용 대화가 설정돼 있으면(`allowedChatId != null`) `connect()`의 getMe 성공 뒤 `setMyCommands`를 `scope = {"type":"chat","chat_id":<허용 대화>}`로 한 번 부른다. 미설정·숫자 아님이면 부르지 않는다. 같은 프로세스에서 성공했으면 재연결(`reset()` 뒤 `connect()`) 때 다시 부르지 않고, 실패했으면 다음 `connect()`에서 다시 시도한다. 단 실패 뒤 **최소 10분**이 지나기 전의 `connect()`는 재시도하지 않는다(06 §4.2 규칙 2, 검수 R1).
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
- 일시: 2026-11-30 14:25
- 명령: ./gradlew test bootJar
- 결과: 성공(exit 0), 테스트 352건 실패 0·오류 0, dev-agent.jar 생성. 신규 18건(TC-034). R1 재작업 반영, 8778 기동·shutdown 확인
- 변경 설명서: [results/T-035-telegram-명령-메뉴.md](./results/T-035-telegram-명령-메뉴.md)

## 이력
| 일자 | 상태 | 내용 |
|---|---|---|
| 2026-11-30 | 대기 | PM 작성. 사용자 결정(① `/` 메뉴 먼저, ② 인라인 버튼은 다음 기획 — OI-50). 버전 2.6.0(기능 추가). 리뷰는 java-reviewer 1회(보안 리뷰 생략 근거는 BOARD 비고) |
| 2026-11-30 | 반려 | PM 검수. 확인한 것: 지시서 변경은 상태·검증 증거뿐(HEAD 7de5c92 대비), 코어(`command/`·`issue/`·`research/`·`messenger/*.java`) diff 없음, `./gradlew test bootJar` PM 재실행 BUILD SUCCESSFUL·350건 실패 0(TelegramCommandsTest 8, AdapterTest 37), 어댑터 471줄, 설명서 그림 2개·파일 지도가 `git status`와 일치, 범위 7 보고 확인(대기 세션 중단 가능, NEW·PREPARING·READY 불가는 코어 기존 동작 — 아래 제안 처리). **반려 사유 R1(java-reviewer MEDIUM 채택)**: `connect()`는 수신 루프의 long-poll마다(`MessengerReceiver`)와 `IssueNotifier`·`AlertService` 전송마다 불리므로, `setMyCommands`가 영구 실패(400 등)하면 25초마다 HTTP 요청과 WARN이 쌓이고 알림 전송이 SHORT_CALL만큼 늦어진다. 재작업 지시: ① 실패 시각을 기록하고 실패 뒤 **10분**(상수 이름 예: `COMMANDS_RETRY_MS`)이 지나기 전의 `connect()`(이미 연결된 상태의 재시도 경로 포함)는 `setMyCommands`를 부르지 않는다 ② 연속 실패의 WARN은 첫 번째만, 이후는 DEBUG(형식은 지금과 같이 예외 클래스·HTTP 상태만), 실패 뒤 성공하면 INFO 한 줄 ③ 시각은 시험에서 주입할 수 있게(패키지 전용 시험 생성자에 `LongSupplier` 등 추가 — 공개 생성자 `@Autowired` 유지, 빈 구성 변경 없음) ④ TC-034 ② 갱신분(07 0.39) 시험: 실패 → 즉시 `connect()` 재호출 시 `setMyCommands` 호출 수 그대로·WARN 1회 → 시각을 10분 넘겨 `connect()` 시 재시도·성공이면 `registered` ⑤ 06 §4.2 규칙 5 추가분 시험: `/go shop`·`/stop shop#1 지금`·`/go shop#1 좋습니다` → 사용법 답(현 구현 동작 고정) ⑥ 설명서 갱신: `주요 결정`·`지시서 밖 추가`에서 「06이 비워 둔 부분」 문구를 06 §4.2 규칙 5·8 반영으로 고치고, R1 변경을 그림 2와 파일 지도에 반영. 함수 50줄·어댑터 800줄 유지, 버전은 2.6.0 그대로(아직 미커밋). LOW-1(동시 connect 중복 등록)은 멱등이라 그대로 둔다. **처리한 제안**: `repo#n` 아닌 인자 → 사용법 답은 채택해 06 §4.2 규칙 5에 반영, `/`로 시작하는 글 처리(LOW-3·4)는 규칙 8로 명시(코드 변경 없음). NEW·PREPARING·READY 중단 불가는 이번 요청과 무관한 코어 동작이라 OI 후보로 사용자 확인에 올림 |
| 2026-11-30 | 완료 | PM 재검수(R1). 확인한 것: 지시서 변경은 상태·검증 증거뿐(HEAD d6f07fa 대비), BOARD·01~07 변경 없음, 코어(`command/`·`issue/`·`research/`·`messenger/*.java`) diff 없음. `./gradlew test bootJar` PM 재실행 BUILD SUCCESSFUL·352건 실패 0·오류 0(TelegramCommandsTest 8, AdapterTest 39 — TC-034 어댑터 시험 11). R1 ①: `registerCommands`가 `failed`이고 실패 뒤 `COMMANDS_RETRY_MS`(10분) 안이면 호출 안 함 — 연결된 상태(`connect()`의 `connected` 분기)와 `reset()` 뒤 재연결 모두 같은 함수를 지남, `reset()`은 등록 상태를 지우지 않음 ② 첫 실패 WARN·재시도 실패 DEBUG·재시도 성공 INFO(예외 클래스·HTTP 상태만) ③ 4-인자 패키지 전용 생성자 `LongSupplier`, 공개 생성자 `@Autowired` 유지 ④ 시험 `registrationFailure…`(즉시 재호출·reset 뒤 재연결 호출 수 1 그대로·WARN 1회·10분 뒤 재시도 성공 `registered`·INFO)·`repeatedFailuresWarnOnlyOnce…` ⑤ `refArgumentMisuse…`(`/go shop`·`/stop shop#1 지금`·`/go shop#1 좋습니다` → 사용법 답) ⑥ 설명서 그림 2·파일 지도·주요 결정·지시서 밖 추가 갱신, 「06이 비워 둔 부분」 문구 제거. 어댑터 496줄, 새 함수 50줄 이하. 파일 지도가 `git status --porcelain`과 일치. 기동 확인(8778, `No default constructor` 없음)은 개발 에이전트·메인 세션 기록으로 확인. 사소한 것(반려 사유 아님): 설명서 「TC-034 10」은 실제 11건, CLAUDE.md 버전 절에 「Telegram 어댑터부터 2.5.0」이 앞 문장과 중복 — 커밋 전 메인 세션이 한 줄 정리 권장. 실제 Telegram 왕복은 서버 반영 뒤 사용자 확인(설명서 「사용자가 확인할 것」) |
