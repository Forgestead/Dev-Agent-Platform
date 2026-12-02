# T-035 변경 설명서 — Telegram `/` 명령 메뉴 등록과 한글 명령 변환

> 담당: backend-dev (backend-dev) · 2026-11-30 · 지시서: [T-035](../T-035-telegram-명령-메뉴.md)

## 요약
Telegram에서 `/`를 누르면 명령 메뉴가 뜨도록 연결 직후 `setMyCommands`를 허용 대화 하나에만 등록하고(FR-401, 06 §4.2), 받은 `/명령`은 어댑터 안에서 기존 한글 명령으로 바꿔 라우터에 넘긴다.
코어(`command/`·`issue/`·`research/`·`messenger/*.java`)는 수정하지 않았고, 한글 명령도 그대로 동작한다. 버전은 2.6.0.

## 그림
### 그림 1. 수신 → 검사 → 변환 → 라우터
```mermaid
sequenceDiagram
  participant TG as Telegram
  participant AD as TelegramMessengerAdapter
  participant CM as TelegramCommands
  participant RT as MessengerCommandRouter
  TG->>AD: getUpdates (message "/go shop#1")
  AD->>AD: accept: 허용 대화·전달 아님·봇 자신 아님 검사
  alt 검사 실패
    AD-->>AD: 버림(변환·답 없음, 커서만 전진)
  else 통과
    AD->>CM: translate(본문, 봇 username)
    alt 표에 있는 명령
      CM-->>AD: forward "shop#1 진행"
      AD->>RT: IncomingMessage(body 교체, id·보낸 사람 원래 값)
    else /help · /start · 알 수 없는 명령 · 인자 오류
      CM-->>AD: reply 문장
      AD->>TG: sendMessage (실패해도 WARN만, 수신 계속)
    else "/" 로 시작 안 함
      CM-->>AD: null
      AD->>RT: 원문 그대로
    end
  end
```
검사가 항상 먼저라서 다른 대화·전달 글·허용 대화 미설정일 때의 `/명령`은 변환도 답도 없다. `/help`·`/start`·알 수 없는 명령·인자가 잘못된 명령은 코어로 넘기지 않고 어댑터가 자기 대화로 한 번 답한다. 변환 전후 본문은 로그에 남기지 않는다.

### 그림 2. 메뉴 등록 시점
```mermaid
sequenceDiagram
  participant L as 수신 루프
  participant AD as TelegramMessengerAdapter
  participant TG as Telegram Bot API
  L->>AD: connect()
  AD->>TG: getMe
  alt 허용 대화 설정됨 && 아직 registered 아님
    AD->>TG: setMyCommands(scope=chat 허용 대화)
    alt 성공
      AD-->>AD: commands=registered
    else 예외
      AD-->>AD: 첫 실패만 WARN(예외 종류·HTTP 상태만), commands=failed, 실패 시각 기록
    end
  else 허용 대화 없음
    AD-->>AD: commands=skipped (호출 없음)
  end
  L->>AD: connect() 또는 reset() 후 connect()
  Note over AD: registered면 재등록 없음. failed면 실패 뒤 10분(COMMANDS_RETRY_MS) 안에는 호출 없음
  L->>AD: connect() (실패 10분 뒤)
  AD->>TG: setMyCommands
  Note over AD: 성공이면 INFO 한 줄 후 registered, 또 실패면 DEBUG만
```
`connect()`는 수신 long-poll·알림 전송마다 불리므로, 실패 뒤 10분 안에는 이미 연결된 상태든 재연결이든 `setMyCommands`를 다시 부르지 않는다(영구 실패 시 요청·WARN이 쌓이는 것 방지, 검수 R1). 시각은 패키지 전용 시험 생성자의 `LongSupplier`로 주입한다(공개 생성자 `@Autowired` 유지). 등록 실패는 연결 실패가 아니라서 `connect()`는 정상 반환한다. `health()`는 HTTP 호출 없이 details `commands`(registered/failed/skipped/pending)만 보여 주고 요약·상태는 바꾸지 않는다.

## 파일 지도
| 파일 | 추가/수정 | 역할 (한 줄) |
|---|---|---|
| `messenger/telegram/TelegramCommands.java` | 추가 | 명령 표 상수 하나에서 메뉴 목록·변환·`/help` 답을 만드는 순수 함수 |
| `messenger/telegram/TelegramMessengerAdapter.java` | 수정 | `registerCommands`(실패 뒤 10분 재시도 간격·로그 수준 구분)·`replyToSelf`, `accept`에 변환 연결, health `commands`, 시각 주입 생성자 (496줄) |
| `test/.../TelegramCommandsTest.java` | 추가 | 변환 표 시험(8건) |
| `test/.../TelegramMessengerAdapterTest.java` | 수정 | FakeApi에 `setMyCommands`, TC-034 어댑터 시험 10건(재시도 간격·연속 실패 WARN 1회·`/go shop` 등 사용법 답 추가) |
| `README.md` | 수정 | 「Telegram `/` 명령」 표, 연결 3단계 한 줄, 메신저 명령 행 |
| `CLAUDE.md` | 수정 | 버전 절에 2.5.0·2.6.0 |
| `build.gradle` | 수정 | `version = '2.6.0'` |

## 주요 결정
| 결정 | 이유 | 검토한 대안 |
|---|---|---|
| `/go`·`/diff`·`/verify`·`/stop`에 `repo#n` 꼴이 아닌 인자가 오면 사용법 답(넘기지 않음) | 엉뚱한 글이 붙어 의도와 다른 세션이 중단·승인되는 것을 막음. 06 §4.2 규칙 5에 반영됨(`/go shop`·`/stop shop#1 지금`·`/go shop#1 좋습니다` → 사용법 답, 시험으로 고정) | 인자를 버리고 그대로 전달(`/stop shop`이 1건 진행 중이면 바로 중단됨) |
| 등록 실패 재시도는 `failed`일 때만, 실패 뒤 10분(`COMMANDS_RETRY_MS`)이 지난 `connect()`에서(연결된 상태·재연결 모두) | 06 §4.2 규칙 2(R1): `connect()`가 25초 long-poll·전송마다 불려 영구 실패 시 요청·WARN이 쌓임 | 매 `connect()`마다 재시도(R1 이전 구현) |
| 연속 실패 WARN은 첫 번째만, 이후 DEBUG. 실패 뒤 성공은 INFO 한 줄 | 로그 홍수 방지, 복구 확인 | 매번 WARN |
| 시각은 4-인자 패키지 전용 생성자의 `LongSupplier`로 주입 | 10분 경과를 시험에서 재현. 공개 생성자 `@Autowired` 유지, 빈 구성 변경 없음 | `Thread.sleep`, `Clock` 빈 추가 |
| 실패 로그는 예외 클래스명과 HTTP 상태만 | 토큰·주소·chat id 누출 방지(시험으로 확인) | 예외 메시지 포함 |
| `/start`는 표에 없지만 `/help`와 같은 답 | 06 규칙 6 | 알 수 없는 명령 처리 |

## 지시서 밖 추가
없음. (`/go` 등의 비 ref 인자 처리와 실패 뒤 재시도 간격은 06 §4.2 규칙 5·2·8에 반영돼 지시서 범위 안이다.)

## 제안
- 없음(비 ref 인자 처리는 PM이 06 §4.2 규칙 5에 반영함).
- 범위 7 확인 결과(아래 「범위 7」): 대기 중이 아닌 큐 상태(NEW·PREPARING·READY)의 세션은 `이슈 중단`으로 멈출 수 없다. 코어 동작이라 건드리지 않았고, 필요하면 별도 작업으로.

### 범위 7: `/stop` → `이슈 중단`이 확인 대기 세션에도 통하는가 — 통한다
- `IssueAgentService.command`의 중단 분기는 `sessions.findActiveAll()`로 대상을 고른다. 이 쿼리는 `state NOT IN ('NEW','PREPARING','READY','DONE','ABORTED','FAILED')`이라 DESIGN_WAIT·REVIEW_WAIT를 포함한다.
- `requestAbort`는 `isActive()`(종료 상태가 아님)를 확인하고 `submit(id, () -> abort(id, …))`로 큐에 넣는다. `abort`는 작업트리를 정리하고 `ABORTED`로 전이하며 자기방에 알린다. 대기 세션에는 실행 중인 Claude가 없어 `kill`은 false여도 접수·중단이 된다.
- 대기 2건 이상이면 `중단 shop#1` 형식(`splitSessionRef`)으로 대상을 지정할 수 있고, `/stop shop#1`이 그 형식으로 변환된다. 변환 그대로 사용 가능, 명세 불일치 없음.
- 한계: NEW·PREPARING·READY 세션은 `findActiveAll`에서 빠져 이 명령으로 못 멈춘다(코어 기존 동작).

## 검증
- 검증 명령: `./gradlew test bootJar` → 성공(exit 0), 테스트 352건·실패 0·오류 0, `build/libs/dev-agent.jar` 생성
- 테스트: 신규 19건(TelegramCommandsTest 8, TelegramMessengerAdapterTest TC-034 11). 기존 TC-018·019·033 시험 통과. 변경 범위 커버리지는 TC-034 ①~⑧ 전 경로를 시험으로 확인(측정 도구 수치는 따로 돌리지 않음). 코드는 TDD 순서를 엄밀히 지키지 못했다(구현을 먼저 쓰고 시험을 붙임) — 시험은 이후 통과 확인.
- `git diff --stat`: `command/`·`issue/`·`research/`·`messenger/*.java` 변경 없음. 어댑터 496줄, 새·바뀐 함수 50줄 이하.
- security-scan: 변경 범위에서 하드코딩 비밀·인젝션·로그 누출 없음. 시험은 가짜 토큰·chat id만 사용.
- 앱 기동 확인(R1에서 생성자 추가): 임시 디렉터리에서 `java -jar`, 포트 8778·내장 DB·가짜 토큰·닫힌 loopback `TELEGRAM_API_URL`·`PLATFORM_MESSENGER=telegram` → `/api/system/status` 200, `/api/system/shutdown` 200 뒤 8778 닫힘 확인(`No default constructor` 없음).

## 사용자가 확인할 것
서버 반영 뒤 휴대폰에서:
1. 허용 대화에서 `/`를 누르면 14개 명령 메뉴가 뜨는지.
2. 다른 계정으로 봇을 열었을 때 메뉴가 뜨지 않는지.
3. `/scan`, `/ask <프로젝트>: <질문>`이 한글 명령과 같은 답을 주는지.
4. 확인 대기 중 `/go`(대기 2건이면 `/go shop#1`), `/diff`, `/feedback` 왕복.
5. `/stop`이 확인 대기 세션을 중단하는지.
6. 메신저 포트 상세에 `commands=registered`가 보이는지(실패면 `failed`와 WARN 로그).

## 재작업 이력
- 2026-11-30 (반려 R1): `setMyCommands` 실패 뒤 10분 재시도 간격(`COMMANDS_RETRY_MS`, 시각 주입 생성자), 연속 실패 WARN 1회·이후 DEBUG·성공 INFO, 시험 2건 추가와 기존 실패 시험 갱신(재시도 간격·`/go shop` 등 사용법 답), 설명서 그림 2·파일 지도·주요 결정 갱신. 버전 2.6.0 유지.
