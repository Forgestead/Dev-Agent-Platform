# T-013. Telegram 어댑터

```
id: T-013
담당: backend-dev (backend-dev)
상태: 완료
depends: [T-007]
병렬: 불가            # 진행 중인 다른 작업 없음. ChildEnv·Doctor·설정 파일을 고친다
충돌: []
관련 제안: -
Redmine 일감: 없음
Figma 반영: 아니오
유형: 구현
QA 확인: 아니오       # 실제 Telegram 봇·토큰이 있어야 관찰된다. 단위 테스트(TC-018~020·TC-033)로 확인하고 왕복 동작은 사용자가 확인한다(설명서 「사용자가 확인할 것」)
DB 접속: 없음
대상: -
대상 저장소: -
클러스터 접속: 없음
수집 자료: -
작성: 2026-11-24 (2026-11-30 착수 전 점검으로 다듬음)
```

Phase 4. 버전 **2.5.0**(기능 추가). 보안 리뷰(security-reviewer)를 **1회** 받는다 — 외부에서 들어오는 글이 에이전트 명령이 된다.
보안 리뷰 확인 항목:
1. 허용 chat id 외 글 차단(미설정·숫자 아님 상태에서는 어떤 글도 명령이 되지 않음).
2. **봇 토큰이 든 URL이 예외 메시지·원인 체인·로그·`health()`(`CallStats.lastError` 포함)·`selfTest` 응답·알림함·자식 프로세스 환경에 남지 않는지**(T-006 M-4 후속).
3. 전송·수신 실패 응답 본문의 로그·화면 노출(Telegram `description`만, 잘라서).
4. 미설정 상태의 대화 id 후보 표시가 다른 사람의 글로 오염될 때의 영향(이름·시각 표시로 사용자가 판별 — 아래 범위 ⑥). → 11-30 검토 M-1로 **페어링 코드 방식**으로 바꿈(⑥, 재작업 R1). 재작업 뒤 검토 에이전트는 다시 부르지 않고 PM 재검수로 확인한다.

## 목적
봇과의 1:1 대화로 알림을 받고 명령(`이슈 …`·`질문 …`)·확인 답변(`진행` 등)을 보낸다.

## 근거
- 요구사항: `FR-401`, `FR-402`, `FR-403`, `FR-205` ([01 §4.4](../01-requirements.md)), `NFR-302`
- 설계: [02 §2.3 메신저·설치 점검](../02-architecture.md)(포트 메서드, 설치 점검 `fix`), [02 §3.1](../02-architecture.md)(수신 계약·커서), [02 §4.1](../02-architecture.md)(long polling)
- 화면: `S-04` Phase 4 ([06 §3.5](../06-functional-specification.md)) — 화면 코드는 고치지 않는다. 상태는 메신저 포트 `summary`, 시험 전송은 플랫폼 탭 연동 카드의 기존 테스트 버튼
- 테스트: `TC-018`, `TC-019`, `TC-020`, `TC-033` ([07 §4](../07-test-plan.md))
- 코딩 규약: [04 §4](../04-project-structure.md), 저장소 `CLAUDE.md`(포트-어댑터 구조, 새 설정 반영 위치, `ChildEnv.SECRET_KEYS`, 필수 설정 자리표시자 금지, `@Autowired` 생성자 함정)

## 관련 코드 경로 (2026-11-30 HEAD 3486a74 기준 확인)
- 구현할 규약(읽기만): `messenger/MessengerPort.java` — `provider()`, `health()`, `selfId()`, `connect()`, `reset()`, `receiveSelf(String cursor, Duration timeout)` → `SelfInbox(List<SelfMessage>, String nextCursor)`, `sendSelf(String text)`. 모델 `SelfMessage(IncomingMessage message, String cursorAfter)`, `IncomingMessage(id, senderId, senderName, body, sentAt, rawJson)`. 참고 구현 `messenger/none/NoMessengerAdapter.java`
- 코어(읽기만, 고치지 않는다): `command/MessengerReceiver.java`(전용 스레드 루프, `LONG_POLL` 25초, 실패 시 `reset()` 뒤 2~60초 백오프, 예외는 클래스 이름만 로그, 커서 키 `messenger_cursor.<provider>` 저장은 `MessengerService`), `command/MessengerCommandRouter.java`(`route(String body)` — 글 본문만 받는다), `messenger/MessengerService.java`(`health()`가 어댑터 details를 합치고 `receiver` 추가, `selfTest`가 실패 시 `e.getMessage()`를 응답에 싣는다, `stats.track`이 `CallStats.lastError`에 `e.getMessage()`를 300자까지 저장해 `/api/platform`에 보인다)
- 신규: `messenger/telegram/`(구현체 `@Component` + `@ConditionalOnProperty(prefix = "platform", name = "messenger", havingValue = "telegram")`, Bot API 호출부, 설정 record), 테스트 `src/test/java/.../messenger/telegram/`
- 수정:
  - `config/` — 설정 record(`telegram.*`, 기존 `@ConfigurationPropertiesScan` 방식) 또는 `messenger/telegram/` 안 record. 위치는 기존 Properties 관례를 따른다
  - `src/main/resources/application.yml` — `platform.messenger` 주석에 `telegram` 추가, `telegram.bot-token: ${TELEGRAM_BOT_TOKEN:}`, `telegram.chat-id: ${TELEGRAM_CHAT_ID:}`(**기본값 없는 자리표시자 금지** — 빈 기본값), 필요하면 API 주소 등 기본값 있는 키
  - `.env.example`, `src/main/resources/dist/env.template`, `deploy/env.server.example` — Telegram 블록(키 이름·설명만, 값 없음. 숫자·기본값 있는 키는 주석으로). chat id 알아내는 절차 한 줄 안내
  - `platform/ChildEnv.java` — `SECRET_KEYS`에 `TELEGRAM_BOT_TOKEN` 추가(서버는 systemd `EnvironmentFile`로 `.env`가 JVM 환경변수가 되어 Claude CLI 자식 프로세스로 이어진다) + 기존 `ChildEnv` 테스트 갱신
  - `ops/Doctor.java` — `messengerCheck()`: ① 어댑터 `health()` details에 `fix`가 있으면 그 문구를 고치는 방법으로 쓴다(어댑터 클래스 참조 금지 — 포트 details만) ② `none` 안내 문구를 "`PLATFORM_MESSENGER=telegram`과 `TELEGRAM_BOT_TOKEN`·`TELEGRAM_CHAT_ID`" 기준으로 갱신
  - `messenger/none/NoMessengerAdapter.java`·`messenger/MessengerService.java` — `none` 안내 문구("어댑터를 추가하면")만 `telegram` 기준으로. 로직은 바꾸지 않는다
  - `README.md` — 포트 표(101행 부근)에 `messenger/telegram/`, 새 메신저 절(110행 부근), 메신저 안내(311행 부근), 설정 표(341행 부근)에 `TELEGRAM_BOT_TOKEN`·`TELEGRAM_CHAT_ID`, 패키지 구조(358행 부근), Telegram 연결 절차(봇 만들기 → 토큰 → 대화 id 확인 → 재시작)
  - `CLAUDE.md`(저장소) — 「버전」 절 목록 끝에 "Telegram 메신저 어댑터부터 2.5.0" 추가, 「포트-어댑터 구조」의 구현체 위치에 `messenger/telegram/` 추가
  - `build.gradle` — `version = '2.5.0'`
- 화면(`static/*`)은 고치지 않는다.

## 범위
1. **수신**: Bot API `getUpdates` long polling(수신 포트 없음, webhook 없음). `timeout` = 인자(코어 25초)의 초 단위, `allowed_updates=["message"]`, HTTP 요청 제한 시간은 `timeout`보다 길게(예: +10초). HTTP 클라이언트는 JDK `java.net.http.HttpClient`(`issue/GitHubClient`와 같은 방식, 새 의존성 없음), JSON은 기존 Jackson.
2. **수신 계약**([02 §3.1](../02-architecture.md)): 커서 = `getUpdates`의 `offset`(문자열). 글마다 `SelfMessage.cursorAfter` = 그 update의 `update_id + 1`(**null 금지**). 버린 update(다른 대화·텍스트 아님·편집·봇 발신)도 `nextCursor`는 마지막 `update_id + 1`로 전진. 커서 저장·재시도·백오프는 코어 몫이라 어댑터는 저장하지 않고 자체 루프를 돌리지 않는다.
   - **처음 시작 정책**(`cursor`가 null이거나 숫자가 아님): 쌓여 있던 update(최대 24시간)는 명령으로 처리하지 않는다 — `timeout=0`으로 받아 글 0건, `nextCursor` = 마지막 `update_id + 1`(없으면 null 유지 → 코어가 저장하지 않음). 재시작·봇 교체 직후 옛 명령이 실행되지 않게 하는 결정(PM).
   - (11-30 검수에서 변경, R5) **커서 형식 = `<봇 id>:<offset>`**(봇 id는 `connect()`의 `getMe` 결과). 커서가 이 형식이 아니거나 **봇 id가 지금 봇과 다르면**(토큰 교체 — security-reviewer L-6) 처음 시작 정책을 적용한다. 처음 시작 때 대기 update가 없으면 null 대신 `<봇 id>:0`을 돌려준다(offset 0 = 확인하지 않은 update부터 — 첫 글을 기다리는 동안 1초 간격 `timeout=0` 반복 호출이 생기지 않게, 개발 에이전트 제안 ②). 봇 id를 모르면(`connect()` 전) 수신하지 않고 `IllegalStateException`(코어가 `reset()`·백오프). 예전 형식(숫자만) 커서는 처음 시작으로 본다(아직 배포 전이라 이관 불필요).
   - `IncomingMessage`: `id` = `message_id` 문자열, `senderId` = `from.id`, `senderName` = `from.first_name`(없으면 `username`), `sentAt` = `date`, `rawJson` = **null**(원문 보관 안 함).
3. **거르기**(어댑터 책임, `MessengerPort` 규약): 넘기는 글은 `message.chat.type == "private"` **그리고** `chat.id == 설정 chat id` **그리고** `text`가 있음 **그리고** `from.is_bot`이 아님(봇 자신 id도 제외) **그리고** 전달·봇 경유 글이 아님(`forward_origin`·`forward_from`·`forward_from_chat`·`forward_sender_name`·`forward_date`·`via_bot` 중 하나라도 있으면 버림 — 11-30 검수 추가, security-reviewer L-1, R2). 그 외(다른 대화, 그룹, 사진·스티커, `edited_message` 등)는 버리고 답하지 않는다. `getUpdates`는 보통 봇 자신의 글을 돌려주지 않지만 발신자 검사를 둔다 — 단위 테스트와 설명서에 근거.
4. **전송**: `sendMessage`(`chat_id` = 설정값, **`parse_mode` 지정 안 함**(평문 — 알림 본문의 `*`·`_`·`[`가 파싱 오류를 내지 않게), 링크 미리보기 끔). 한 건 한도 4096자보다 작은 상수(예: 4000, UTF-16 단위, 서로게이트 쌍을 자르지 않음)로 나눠 순서대로 보낸다. 줄바꿈 경계 우선. `IssueNotifier`의 3000자 분할과 별개로 어댑터가 항상 지킨다(라우터 답·질의 알림은 분할하지 않고 들어온다). 429는 `parameters.retry_after`(상한 예: 10초)만큼 한 번 기다렸다 재시도, 그래도 실패면 예외.
5. **연결·상태**: `connect()` = 세션이 없을 때만 `getMe`로 토큰 확인 후 봇 id·이름을 기억(이미 확인됐으면 호출 없음). `reset()` = 기억한 상태 무효화. `selfId()` = 봇 id(확인 전이면 `"0"`). `health()`는 **네트워크 호출 없이** 기억한 값만:
   - 토큰 없음 → DOWN "TELEGRAM_BOT_TOKEN 없음"(기동은 된다. `connect()`는 토큰 없는 메시지의 `IllegalStateException` — 수신 루프가 백오프)
   - 허용 대화 미설정·숫자 아님 → WARN "허용 대화 미설정 — 설치 점검의 안내대로 TELEGRAM_CHAT_ID 를 넣으세요"
   - 정상 → OK, `summary`에 봇 이름(`@username`)·허용 대화 설정됨·마지막 수신 시각(06 §3.5 — 메신저 탭 카드가 `summary`를 그대로 보여 준다)
   - details: `bot`(봇 이름), `chat`(`set`/`unset`/`invalid` — **설정값 원문은 싣지 않는다**), `lastReceiveAt`, 미설정일 때 `fix`(아래 ⑥). 토큰·설정된 chat id는 어디에도 없다.
6. **chat id 알아내는 절차**(메인 세션 제안을 PM이 채택 — 근거: 로그에 남기지 않고 화면에서 바로 복사, 서버에 접속해 로그를 뒤질 필요 없음, 잘못된 값으로도 기동이 실패하지 않음):
   - `TELEGRAM_CHAT_ID`가 비었거나 정수(`Long.parseLong`)로 읽히지 않으면(현 서버 `.env`처럼 **봇 이름이 들어 있는 경우 포함**) 기동·수신은 정상으로 하되 **어떤 글도 라우터로 넘기지 않는다**(커서는 전진 — 나중에 값을 넣고 재시작해도 그동안 보낸 글이 명령으로 실행되지 않는다). 시작 때 WARN 로그 한 줄은 "TELEGRAM_CHAT_ID 미설정 또는 숫자 아님"까지만(값 원문·후보 id 없음).
   - ~~그동안 받은 1:1 대화의 텍스트 글 중 마지막 것을 후보로~~ (11-30 검수에서 변경 — 봇 이름만 알면 누구나 후보를 덮어쓸 수 있고 표시 이름은 위장할 수 있다, security-reviewer M-1) → **페어링 코드**: 허용 대화가 미설정·숫자 아니면 어댑터 생성 때 `SecureRandom`으로 무작위 코드 **8자**(헷갈리는 글자 `0 O 1 I L` 뺀 영대문자·숫자)를 만들어 **메모리에만** 둔다(DB·파일·로그에 쓰지 않음, 재시작마다 새 코드). 코드는 `health()` details `fix`에만 실린다(→ `/api/platform`·설치 점검, 둘 다 localhost 전용 화면).
   - 후보 = **본문(앞뒤 공백 제거, 대소문자 무시)이 그 코드와 같은** 1:1 대화(`chat.type == private`)의 사람이 보낸 텍스트 글(전달·`via_bot` 글 제외 — ③). 코드가 다른 글은 후보가 되지 않는다. 같은 코드가 여러 번 오면 마지막 것. 기억하는 것은 `chat.id`·보낸 사람 이름·받은 시각뿐(메모리만). 이름은 `Character.getType`이 CONTROL·FORMAT(양방향 제어 문자 포함)인 문자를 빼고 64자로 자른다.
   - `health()` details `fix`: 코드를 받기 전 = "Telegram 에서 봇에게 1:1 로 코드 <코드> 를 보낸 뒤 설치 점검을 다시 실행하세요". 받은 뒤 = "코드를 보낸 1:1 대화: id <숫자> (<이름>, <시각>) — 이 값을 .env 의 TELEGRAM_CHAT_ID 에 넣고 재시작하세요". Doctor가 이 `fix`를 메신저 항목 "고치는 방법"으로 보여 준다(Doctor 60초 캐시 — 「다시 점검」으로 갱신).
   - 미설정 상태의 `sendSelf`는 보낼 곳이 없으므로 토큰·URL 없는 메시지("TELEGRAM_CHAT_ID 미설정 — 설치 점검 참고")의 `IllegalStateException`(호출측은 이미 전송 실패를 로그만 남기고 넘어간다 — `IssueNotifier`·`ResearchService`·`AlertService` 확인됨).
7. **예외·로그**: 모든 실패는 어댑터 자체 RuntimeException(예: `TelegramApiException`)으로 바꿔 던진다. 메시지 = Bot API 메서드 이름 + HTTP 상태 + Telegram `description`(200자 이하로 자름) 또는 원인 **클래스 이름**만. **원인 예외를 cause로 붙이지 않는다**(JDK 예외 메시지·스택에 URI가 들어갈 수 있다 — 호출측 `e.toString()`·`String.valueOf(t)`·`CallStats`·`selfTest`가 메시지를 화면·알림함에 싣는다). URL은 토큰을 뺀 형태로도 로그에 남기지 않는다. 받은 글 본문은 로그에 남기지 않는다(길이만).
7-1. (11-30 검수 추가, R3·R4·R6) **API 주소·응답 크기·설정 표기**: `telegram.api-url`(`TELEGRAM_API_URL`, 선택)은 `https` 또는 loopback `http`만, 그리고 **userinfo(`@`)·쿼리·프래그먼트가 있으면 거부**(L-3). `health()` details `apiUrl` = `default`/`custom`/`insecure-loopback`(주소 원문 없음), 기본값이 아니면 정상 상태여도 WARN과 `fix`("TELEGRAM_API_URL 을 지우면 기본 주소를 씁니다")를 준다 — 미설정 `fix`가 있으면 그것이 우선(L-4). 응답 본문은 `BodyHandlers.ofInputStream()` + `readNBytes(상한 + 1)`로 읽어 상한을 넘으면 더 읽지 않고 실패(L-5). `TelegramProperties`는 `toString()`을 재정의해 `botToken`을 `***`로(빈 값이면 빈 값 그대로) 보인다(L-2 — 같은 구조의 `GitHubProperties`는 범위 밖, OI-47). README Telegram 절에 "`jdk.httpclient.HttpClient.log`를 켜면 토큰이 든 요청 주소가 로그에 남는다 — 켜지 말 것" 한 줄.
8. 토큰·chat id는 `.env`로만(`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`). 구성 묶음(`BundleController`)에 넣지 않는다(지금 구조상 들어갈 경로 없음 — 확인만).

## 범위 밖
- webhook, 그룹 대화, 버튼(인라인 키보드)·파일·사진 전송, Slack
- 명령 체계·수신 루프·커서 저장 변경(`command/` 고치지 않음)
- 화면(`static/*`) 변경, 메신저 탭 카드에 새 필드·버튼 추가
- 여러 chat id 허용, 대화 id 자동 저장(사용자가 `.env`에 넣고 재시작)

## 완료 조건
- [ ] `TC-018`, `TC-019`, `TC-020`, `TC-033`이 단위 테스트(가짜 HTTP — 실제 Telegram 호출 없음)로 존재하고 통과한다. 그 밖에 처음 시작 정책(쌓인 update 미처리), 봇 발신 글 거름, 429 재시도, 예외 메시지·`toString()`에 토큰 문자열이 없음(가짜 토큰으로 단언), `ChildEnv`가 `TELEGRAM_BOT_TOKEN`을 지움을 테스트로 확인한다. **재작업(11-30) 추가 테스트**: ① 페어링 — 코드가 다른 1:1 글은 후보가 안 됨, 코드가 같은 글(공백·대소문자 차이 포함)만 후보, 전달 글로 보낸 코드는 후보 아님, `fix`에 코드(받기 전)·id(받은 뒤), 이름의 제어·FORMAT 문자 제거와 64자 자름 ② 허용 대화의 전달·`via_bot` 글은 라우터로 안 넘김 ③ 커서 `<봇 id>:<offset>` — 다른 봇 id·예전 숫자 커서면 처음 시작 정책, 대기 없음이면 `<봇 id>:0` ④ `isSafeBase`가 userinfo·쿼리·프래그먼트 거부, `apiUrl` details·WARN ⑤ 응답 상한 초과 시 실패(전체를 읽지 않음) ⑥ `TelegramProperties.toString()`에 토큰 없음
- [ ] `platform.messenger=none`(기본)에서 동작이 바뀌지 않는다(Doctor `none` 문구 외). 토큰 없이 `telegram`을 켜도, `TELEGRAM_CHAT_ID`에 숫자가 아닌 값(봇 이름)을 넣어도 기동은 된다 — 단위 테스트 + 설명서에 `java -jar` 기동 확인 절차(가짜 토큰 → `/api/system/status` 200, `/api/platform` 메신저 `telegram`·DOWN, `/api/system/doctor?refresh=true` 메신저 항목)
- [ ] `telegram`일 때 `GET /api/platform`의 messenger details에 `receiver`(running/stopped/died)가 보인다(`none`에서는 키가 없는 것이 정상 — T-006 검수). 위 기동 확인 절차로 증명
- [ ] 새 빈·생성자 배선이 실제 기동에서 뜬다(`@Component` 생성자가 둘이면 `@Autowired` — CLAUDE.md 함정). 단위 테스트는 배선을 못 잡으므로 위 기동 확인으로 증명
- [ ] `version = '2.5.0'`, 저장소 `CLAUDE.md` 버전 절·포트-어댑터 절, README, 설정 파일 4곳(`application.yml`·`.env.example`·`env.template`·`env.server.example`)이 갱신됐고 어디에도 실제 토큰·chat id·서버 주소가 없다
- [ ] 변경 설명서(`docs/tasks/results/T-013-telegram-어댑터.md`, dev-report 형식)가 그림(수신 흐름 `sequenceDiagram` — 허용/미설정/다른 대화 분기)·그림별 설명과 함께 있고, 아래 「사용자가 확인할 것」 절차가 있다:
  1. BotFather로 봇 만들기 → 토큰을 서버 `.env` `TELEGRAM_BOT_TOKEN`에, `PLATFORM_MESSENGER=telegram`
  2. (`TELEGRAM_CHAT_ID`가 비었거나 지금처럼 봇 이름이면) 재시작 → 플랫폼 탭 설치 점검의 메신저 항목에서 **페어링 코드** 확인 → 봇에게 1:1로 그 코드를 보냄 → 「다시 점검」 → 메신저 항목의 id·이름·시각 확인 → `TELEGRAM_CHAT_ID`에 넣고 재시작 (11-30 재작업으로 바뀜)
  3. 플랫폼 탭 연동 카드 메신저 테스트 → Telegram에 테스트 글 수신
  4. 봇에게 `이슈 스캔` → 답 수신(왕복)
  5. 확인 대기(DESIGN_WAIT) 세션에 `진행` → 진행됨
  6. 다른 Telegram 계정에서 봇에게 `이슈 스캔` → 아무 답 없음, 아무 동작 없음
  7. 메신저 탭 카드에 봇 이름·허용 대화 설정됨·마지막 수신 시각
  - 재시작은 이슈 세션이 대기 상태일 때만(CLAUDE.md)

## 변경 설명서
개발 에이전트가 작성: [results/T-013-telegram-어댑터.md](./results/T-013-telegram-어댑터.md)

## 검증 명령
```bash
./gradlew test bootJar
```

## 검증 증거
- 일시: 2026-11-30 12:50 (재작업 R1~R7)
- 명령: ./gradlew test bootJar; java -jar(ADMIN_PORT=8778, 임시 디렉터리·내장 DB, 가짜 토큰, TELEGRAM_CHAT_ID 숫자 아님, TELEGRAM_API_URL 닫힌 loopback 포트)로 기동 확인
- 결과: 테스트 333건 실패 0, bootJar 성공. 기동 200(2.5.0), /api/platform messenger telegram·receiver running·chat invalid·apiUrl insecure-loopback, details fix 와 설치 점검 메신저 hint 에 페어링 코드 표시, 로그(out.log·logs)에서 코드·토큰 0건, 종료 후 8778·54329 LISTEN 없음
- 변경 설명서: [results/T-013-telegram-어댑터.md](./results/T-013-telegram-어댑터.md)

## 이력
| 일자 | 상태 | 내용 |
|---|---|---|
| 2026-11-24 | 대기 | PM 작성(단계 수준) |
| 2026-11-24 | 대기 | PM 수정(T-006 검수): 확정된 수신 계약(`SelfInbox`·`SelfMessage.cursorAfter`·커서 키)과 토큰 비노출 보안 리뷰 항목 추가. 순서: `depends: [T-007]` 유지 — T-007이 `mention/`·`collect/`를 지운 뒤라야 실제 어댑터에서 답 중복이 없다(M-6) |
| 2026-11-24 | 대기 | PM 수정(T-006 완료): 실제 어댑터에서 `receiver` 상태 노출 확인을 완료 조건에 추가 |
| 2026-11-25 | 대기 | PM 수정(T-007 검수): 확정된 `MessengerPort` 메서드 목록(02 §2.3), 수신 루프·라우터의 `command/` 이동(읽기만), 자기가 보낸 글 거름 확인 항목 추가 |
| 2026-11-30 | 대기 | PM 착수 전 점검(사용자 결정: 지금 착수, HEAD 3486a74 = 2.4.1 기준): 포트·수신 루프·라우터·`MessengerService` 실제 코드와 대조(메서드 목록·수신 계약 일치 확인, `CallStats`·`selfTest`가 예외 메시지를 화면에 싣는 경로 추가). 수정 파일에 `ChildEnv.SECRET_KEYS`·`build.gradle`(2.5.0)·저장소 `CLAUDE.md`·`none` 안내 문구 추가. chat id 알아내는 절차 확정(미설정·숫자 아님 → 기동 유지·명령 미처리·Doctor `fix`에 마지막 1:1 대화 id 후보, 로그 없음). 처음 시작 정책(쌓인 update 미처리)·평문 전송·429·cause 미첨부 결정. TC-033 추가(07 0.35), 06 §3.5·02 §2.3 보강. 화면 변경 없음 |
| 2026-11-30 | 검수 요청 | backend-dev 완료 보고(319건 실패 0, `java -jar` 기동 확인) |
| 2026-11-30 | 반려 | **PM 검수**: 지시서 변조 없음(HEAD 0e7afc6 대비 상태·검증 증거만), 문서(01~07·BOARD·proposals) 변경 없음, `git status` 변경 파일 = 설명서 파일 지도, 검증 명령 재실행 통과(`gradlew test bootJar` BUILD SUCCESSFUL, exit 0), 설명서 그림 2·사용자 확인 절차 있음. 그러나 security-reviewer(1회, CRITICAL 0·HIGH 0·MEDIUM 1·LOW 6) M-1이 PM 설계(범위 ⑥ 후보 = 마지막 1:1 글) 자체의 결함이고 사용자가 곧 이 경로로 실제 chat id를 얻으므로 고친 뒤 완료한다. 범위 ②③⑥·7-1, 완료 조건, 사용자 확인 2를 PM이 고침. **재작업**: R1 페어링 코드(⑥, M-1) / R2 전달·`via_bot` 글 거부(③, L-1) / R3 `isSafeBase` userinfo·쿼리·프래그먼트 거부(L-3) + `apiUrl` details·WARN(L-4) / R4 응답을 `ofInputStream`+`readNBytes(상한+1)`(L-5) / R5 커서 `<봇 id>:<offset>`·봇 id 다르면 처음 시작·대기 없음이면 `<봇 id>:0`(②, L-6 + 개발 제안 ②) / R6 `TelegramProperties.toString()` 토큰 가림(L-2 중 이 작업분) / R7 README에 `jdk.httpclient` 로그 경고 한 줄 + 설명서(그림 1 분기·파일 지도·사용자 확인 2)·README 연결 절차·설정 파일 안내 문구를 페어링 기준으로. 검증: 같은 검증 명령 + `java -jar` 기동 확인을 다시(미설정 상태 `fix`에 코드가 보이고 로그에 코드·토큰 없음). 개발 제안 ①(`CallStats`가 어댑터 요약을 덮음)은 OI-48, L-2의 `GitHubProperties`분은 OI-47 |
| 2026-11-30 | 검수 요청 | backend-dev 재작업 보고(R1~R7, 333건 실패 0, `java -jar` 기동 재확인) |
| 2026-11-30 | 완료 | **PM 재검수**: 지시서 변조 없음(HEAD 9090bbc 대비 상태·검증 증거만), 01~07·BOARD·proposals 변경 없음, `git status` 변경 파일 = 설명서 파일 지도. 검증 명령 재실행 `./gradlew test bootJar` BUILD SUCCESSFUL(exit 0), 테스트 결과 XML 집계 333건 실패·오류 0. 코드 대조: R1 `SecureRandom` 8자·`0 O 1 I L` 제외·메모리만·본문 일치(strip·equalsIgnoreCase)·비전달 1:1만 후보·이름 CONTROL/FORMAT 제거 64자 / R2 `FORWARD_FIELDS` 6종 / R3 `isSafeBase` userinfo·query·fragment 거부, `apiUrl` details·비기본 WARN·미설정 `fix` 우선 / R4 `ofInputStream`+`readNBytes(상한+1)` / R5 커서 `<봇 id>:<offset>`·다른 봇·옛 숫자 → 처음 시작·대기 없음 `봇id:0`·연결 전 `IllegalStateException` / R6 `toString()` `***` / R7 README 경고·연결 절차·설정 4곳 안내. 재작업 추가 테스트 ①~⑥ 존재. **지적 1건(커밋 전 처리)**: `.env.example`의 `GITHUB_API_URL` 주석에 "(userinfo·쿼리 불가)"가 추가됐으나 지시서 밖이고 `지시서 밖 추가`에 표시되지 않았으며 `GitHubProperties.apiUrlPolicy`는 그것을 검사하지 않는다(문구가 실제 동작보다 강함) → 메인 세션이 커밋 전에 그 한 줄을 HEAD로 되돌린다(주석만이라 재빌드 불필요). 개발 제안(본문 읽기 제한 시간)은 OI-49. 실제 Telegram 왕복은 서버 반영 뒤 사용자 확인(설명서 「사용자가 확인할 것」 1~7) |
