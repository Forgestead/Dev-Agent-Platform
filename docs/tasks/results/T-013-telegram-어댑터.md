# T-013 변경 설명서 — Telegram 어댑터

> 담당: backend-dev (backend-dev) · 2026-11-30 · 지시서: [T-013](../T-013-telegram-어댑터.md)

## 요약
`MessengerPort` 의 Telegram 구현체(`messenger/telegram/`, 버전 2.5.0)를 추가했다(FR-401~403, TC-018~020·TC-033). 봇과의 1:1 대화 하나로 알림을 받고 `이슈 …`·`질문 …`·`진행` 같은 명령·확인 답변을 보낼 수 있다.
허용 대화(`TELEGRAM_CHAT_ID`)가 비었거나 숫자가 아니면 기동은 되지만 어떤 글도 명령이 되지 않고, 설치 점검이 **페어링 코드**를 보여 주며 그 코드를 보낸 1:1 대화의 id 를 알려 준다(재작업 R1~R7 반영). 토큰은 예외·로그·health·자식 프로세스 환경 어디에도 남지 않는다.

## 그림
### 그림 1. 수신 흐름 (허용 / 미설정 + 페어링 / 다른 대화 / 전달 글)
```mermaid
sequenceDiagram
  participant R as MessengerReceiver
  participant A as TelegramMessengerAdapter
  participant T as Bot API getUpdates
  R->>A: receiveSelf(cursor, 25s)
  alt 커서가 없음, 형식 아님, 예전 숫자, 다른 봇 id (처음 시작)
    A->>T: getUpdates timeout=0 (100건씩 비움)
    A-->>R: 글 0건, nextCursor = 봇id:마지막 update_id+1 (대기 없으면 봇id:0)
  else 정상 커서 봇id:offset
    A->>T: getUpdates offset, timeout, allowed_updates=message
    T-->>A: updates
    loop update 마다
      alt private, chat.id == 설정 id, text 있음, 사람이 보냄, 전달·via_bot 아님
        A-->>R: SelfMessage(cursorAfter = 봇id:update_id+1)
      else 허용 대화 미설정 또는 숫자 아님
        Note over A: 넘기지 않음. 본문이 페어링 코드와 같은 1:1 글(전달 제외)만 id·이름·시각 후보로 기억
      else 다른 대화, 그룹, 사진, 편집, 봇 발신, 전달 글
        Note over A: 버림, 답하지 않음
      end
    end
    A-->>R: SelfInbox(글들, nextCursor = 봇id:마지막 update_id+1)
  end
  R->>R: 글 처리 직전 커서 저장, 라우터 route(body)
```
커서는 `<봇 id>:<offset>` 이라 토큰을 바꿔 다른 봇이 되면 옛 커서를 처음 시작으로 취급한다(봇 id 는 `connect()` 의 `getMe` 결과, 연결 전 수신은 `IllegalStateException`). 버린 update 도 `nextCursor` 는 앞으로 간다. 처음 시작 때 대기가 없으면 null 대신 `봇id:0` 을 돌려줘 1초 간격 `timeout=0` 반복 호출이 생기지 않는다. 허용 chat id 가 없을 때 `health().details.fix` 에는 시작 때 `SecureRandom` 으로 만든 8자 코드(메모리에만, 로그·DB 없음)가 실리고, 그 코드를 보낸 1:1 대화만 후보가 된다 — 봇 이름만 아는 다른 사람의 글은 후보를 덮어쓰지 못한다. 후보 이름은 제어·FORMAT 문자를 빼고 64자로 자른다.

### 그림 2. 전송 흐름과 실패
```mermaid
sequenceDiagram
  participant C as 호출측 (IssueNotifier 등)
  participant A as TelegramMessengerAdapter
  participant H as TelegramHttpApi
  participant T as Bot API sendMessage
  C->>A: sendSelf(text)
  alt 토큰 없음 또는 chat id 미설정
    A-->>C: IllegalStateException (토큰·URL 없는 문구)
  else 정상
    A->>A: 4000자 이하로 분할 (줄바꿈 우선, 서로게이트 보존)
    loop 조각마다 순서대로
      A->>H: call(sendMessage, 평문)
      H->>T: POST /bot토큰/sendMessage
      alt 429
        T-->>H: retry_after
        A->>A: 최대 10초 대기 후 1회 재시도
      else 4xx 5xx 또는 연결 실패
        H-->>A: TelegramApiException (메서드·상태·description 200자 또는 원인 클래스 이름, cause 없음)
        A-->>C: 예외 전파 (호출측은 로그만 남기고 진행)
      end
    end
  end
```
`TelegramHttpApi` 만 토큰이 든 URL 을 만든다. 실패는 JDK 예외 메시지를 쓰지 않고 클래스 이름만 담아 cause·스택 없는 예외로 바꾸므로 `CallStats.lastError`·`selfTest` 응답·알림함에 토큰이 새지 않는다. description 에 토큰 문자열이 있으면 `***` 로 바꾼다.

## 파일 지도
| 파일 | 추가/수정 | 역할 (한 줄) |
|---|---|---|
| `messenger/telegram/TelegramMessengerAdapter.java` | 추가 | 포트 구현: 수신 거르기(전달·via_bot 포함)·커서 `봇id:offset`·처음 시작 정책·분할 전송·health(`apiUrl`)·페어링 코드 |
| `messenger/telegram/TelegramApi.java` | 추가 | Bot API 호출 경계(시험에서 가짜로 교체) |
| `messenger/telegram/TelegramHttpApi.java` | 추가 | JDK HttpClient 구현, 토큰 비노출 예외, https/loopback 만 허용(userinfo·쿼리·프래그먼트 거부), 응답 `readNBytes(상한+1)` |
| `messenger/telegram/TelegramApiException.java` | 추가 | cause·스택 없는 실패 예외(상태·retry_after 보관) |
| `config/TelegramProperties.java` | 추가 | `telegram.*` 설정 record(bot-token, chat-id, api-url), `toString()` 토큰 가림 |
| `platform/ChildEnv.java` | 수정 | `SECRET_KEYS` 에 `TELEGRAM_BOT_TOKEN` |
| `ops/Doctor.java` | 수정 | 메신저 항목: 어댑터 `fix` 를 힌트로, `none` 문구를 telegram 기준으로(테스트용 static 메서드 분리) |
| `messenger/none/NoMessengerAdapter.java`, `messenger/MessengerService.java` | 수정 | `none` 안내 문구만 telegram 기준으로 |
| `application.yml`, `.env.example`, `dist/env.template`, `deploy/env.server.example` | 수정 | Telegram 설정 블록(값 없음), 페어링 코드로 대화 id 알아내는 절차 |
| `build.gradle` | 수정 | version 2.5.0 |
| `README.md`, `CLAUDE.md` | 수정 | 포트 표·Telegram 연결 절차(페어링 코드)·`jdk.httpclient` 로그 경고·설정 표·패키지 구조·버전 절·포트-어댑터 절 |
| 테스트 `TelegramMessengerAdapterTest`, `TelegramHttpApiTest`, `TelegramPropertiesTest`(추가), `DoctorMessengerCheckTest`(4), `ChildEnvTest`(+1) | 추가/수정 | TC-018~020·TC-033 외 보조 케이스, 재작업 ①~⑥ |

## 주요 결정
| 결정 | 이유 | 검토한 대안 |
|---|---|---|
| `TelegramApi` 인터페이스 분리 + 가짜 구현 주입 | 실제 Telegram 호출 없이 어댑터 로직 단위 테스트. 생성자가 둘이라 공개 쪽에 `@Autowired` | RestClient(기존 GitHubClient 방식) — 예외 메시지 통제가 어려워 JDK HttpClient 로 직접 처리 |
| 예외를 cause·스택 없이 던짐 | JDK 예외 메시지·스택에 URI(토큰)가 실릴 수 있고 코어가 `getMessage()`·`toString()` 을 화면에 싣는다 | 메시지만 정리하고 cause 유지 — 호출측이 cause 체인을 로그에 낼 수 있어 배제 |
| `telegram.api-url` 설정 추가(기본 공개 API, https/loopback 만) | 시험용 가짜 서버와 기동 확인(실제 Telegram 호출 방지)에 필요. 평문 http 로 토큰이 나가지 않게 제한 | 설정 없이 상수 — 로컬 HTTP 서버 시험 불가 |
| 처음 시작 시 100건씩 최대 50회 비움 | 100건 넘게 쌓였을 때 나머지가 다음 호출에서 명령으로 실행되는 것을 막음 | 첫 호출만 비움 — 잔여분이 실행될 수 있음 |
| 받은 글 본문·chat id·후보 id·페어링 코드는 로그에 없음(건수만 debug) | 지시서 ⑥⑦ | — |
| 후보 = 페어링 코드와 같은 1:1 글만(공백·대소문자 무시, 전달·via_bot 제외), 코드는 시작 때 `SecureRandom` 8자(`0 O 1 I L` 제외)·메모리에만 | 봇 이름만 알면 후보를 덮어쓸 수 있던 결함(M-1) 제거 | 마지막 1:1 글을 후보로(반려됨) |
| 허용 대화의 전달·via_bot 글은 라우터로 안 넘김 | 전달 글로 명령을 밀어 넣는 경로 차단(L-1) | — |
| 커서 `<봇 id>:<offset>`, 연결 전 수신 거부, 대기 없으면 `봇id:0` | 토큰 교체 때 옛 offset 재사용 방지(L-6), 불필요한 빠른 반복 호출 제거 | null 유지(코어가 저장 안 함) |
| `isSafeBase` 가 userinfo·쿼리·프래그먼트 거부, health 에 `apiUrl`(default/custom/insecure-loopback) + 비기본이면 WARN | 자격증명·경로 변조 방지, 주소 원문 비노출(L-3·L-4). 미설정 `fix` 가 우선 | 원문 표시 — 주소에 비밀이 섞일 수 있어 배제 |
| 응답은 `ofInputStream` + `readNBytes(상한+1)` | 상한 초과 시 더 읽지 않고 실패(L-5). 시험용으로 상한을 받는 생성자 추가 | `ofByteArray`(전체를 메모리에 읽음) |
| `TelegramProperties.toString()` 토큰 `***` | 레코드가 찍혀도 토큰 비노출(L-2 중 이 작업분) | — |
| 커버리지 도구(jacoco)가 프로젝트에 없어 수치 미측정 | build.gradle 에 도구 없음, 새 의존·플러그인은 범위 밖 | — |

## 지시서 밖 추가
없음. (`telegram.api-url`·`TELEGRAM_API_URL` 은 기본값 있는 선택 키로 지시서의 "필요하면 API 주소 등 기본값 있는 키"에 해당)

## 제안
- 메신저 포트가 `down` 일 때 `CallStats` 가 어댑터 자체의 WARN/DOWN 요약(예: "허용 대화 미설정")을 "최근 호출 실패" 요약으로 덮는다(기동 확인에서 관찰: API 가 닿지 않으면 `summary` 가 실패 문구, `fix` 는 details 에 유지). 화면 표시 정책이므로 PM 판단 요청.
- (재작업으로 해소) 대기 없음 → `봇id:0` 커서(R5).
- `GitHubProperties.toString()` 의 토큰 노출은 범위 밖이라 건드리지 않았다(OI-47).
- 응답 본문 읽기는 요청 timeout 이 헤더 수신까지만 적용되므로, 응답 서버가 본문을 아주 느리게 보내면 수신 스레드가 묶일 수 있다(상대는 Telegram 이거나 사용자가 정한 주소라 위험은 낮음). 필요하면 본문 읽기 제한 시간을 따로 두는 안을 검토.

## 검증
- 검증 명령: `./gradlew test bootJar` → 성공(exit 0), 테스트 333건 중 실패 0·오류 0, `build/libs/dev-agent.jar` 생성. 전체 테스트에 내가 만들지 않은 실패 없음.
- 테스트: 이전 319건 + 14건 = 333건. 재작업 ①~⑥ 추가: 페어링(코드 다른 글 무시, 코드 같은 글만 후보·공백/대소문자, 전달·via_bot 코드 글 제외, 마지막 코드 글 우선, 첫 시작 비움 중에도 후보, `fix` 에 코드/id, 이름 제어·FORMAT 제거·64자), 허용 대화 전달·via_bot 6종 거부, 커서(다른 봇 id·예전 숫자·형식 오류 → 처음 시작, 대기 없음 `봇id:0`, 연결 전 수신 거부), `isSafeBase`(userinfo·쿼리·프래그먼트), `apiUrl` details·WARN·미설정 우선, 응답 상한(정확히 상한은 성공·초과는 실패), `TelegramProperties.toString()`. 커버리지 수치는 측정 도구 없음.
- 기동 확인(`java -jar`, 포트 8778, 임시 작업 디렉터리·내장 DB, 가짜 토큰, `TELEGRAM_CHAT_ID=<숫자 아닌 값>`, `TELEGRAM_API_URL` 을 닫힌 loopback 포트로 지정): `/api/system/status` 200(version 2.5.0), `/api/platform` messenger `telegram`·details `receiver: running`·`chat: invalid`·`apiUrl: insecure-loopback`·`fix` 에 페어링 코드("… 1:1 로 코드 <8자> 를 보낸 뒤 …"), `/api/system/doctor?refresh=true` 메신저 항목 hint 에 같은 안내. 로그(`out.log`·`logs/dev-agent.log`)에서 페어링 코드·가짜 토큰·`TELEGRAM_CHAT_ID` 설정값 0건(WARN 한 줄은 문구만), 배선 오류 없음. `POST /api/system/shutdown` 200 후 8778·54329 LISTEN 없음(TIME_WAIT 만), 임시 디렉터리 삭제. 실제 Telegram 호출 없음.
- security-scan: Skill 도구로 호출해 telegram 패키지·설정·문서 범위를 검사. 하드코딩 시크릿·토큰 형태 문자열·exec/ProcessBuilder 없음, `.env` git 제외, 로그는 건수와 고정 문구뿐. 재작업 항목(M-1, L-1~L-6 중 이 작업분)은 위 결정대로 반영. 지시서가 요구한 security-reviewer 1회는 이미 받았고 재작업 뒤에는 PM 재검수로 확인한다.

### 사용자가 확인할 것
1. BotFather 로 봇을 만들고 토큰을 서버 `.env` 의 `TELEGRAM_BOT_TOKEN` 에, `PLATFORM_MESSENGER=telegram` 을 넣는다.
2. (`TELEGRAM_CHAT_ID` 가 비었거나 봇 이름이면) 재시작 → 플랫폼 탭 설치 점검의 메신저 항목에서 **페어링 코드** 확인 → 봇에게 1:1 로 그 코드를 보냄 → 「다시 점검」 → 메신저 항목의 id·이름·시각 확인 → `TELEGRAM_CHAT_ID` 에 넣고 재시작(코드는 재시작마다 바뀐다).
3. 플랫폼 탭 연동 카드 메신저 테스트 → Telegram 에 테스트 글 수신.
4. 봇에게 `이슈 스캔` → 답 수신(왕복).
5. 확인 대기(DESIGN_WAIT) 세션에 `진행` → 진행됨.
6. 다른 Telegram 계정에서 봇에게 `이슈 스캔` → 아무 답·동작 없음.
7. 메신저 탭 카드에 봇 이름·허용 대화 설정됨·마지막 수신 시각.
재시작은 이슈 세션이 대기 상태일 때만.

## 재작업 이력
- 2026-11-30 (R1~R7): 페어링 코드(R1), 전달·via_bot 거부(R2), `isSafeBase` 강화·`apiUrl` details(R3), 응답 `readNBytes(상한+1)`(R4), 커서 `봇id:offset`·대기 없음 `봇id:0`(R5), `TelegramProperties.toString()`(R6), README `jdk.httpclient` 경고·연결 절차·설정 파일 안내 문구(R7). 그림 1·파일 지도·주요 결정·사용자 확인 2 갱신.
