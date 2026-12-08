---
paths:
  - "server/src/messenger/**"
  - "server/src/command/**"
  - "server/src/http/messenger-routes.ts"
  - "server/test/messenger-*.ts"
  - "server/test/command-*.ts"
  - "server/test/telegram-*.ts"
---

# 메신저 (`messenger/`, `command/`)

- 포트는 `messenger/port.ts`(`MessengerPort` - 규약: 자기 대화 하나만 받고 보낸다,
  커서는 어댑터가 정하고 코어는 `bot_setting.messenger_cursor.<provider>` 에 저장만, 버튼/답장 입력).
  네트워크 호출은 비동기이고 `receiveSelf` 는 `signal` 로 끊는다(어댑터는 끊기면 받은 커서 그대로 빈 결과).
  구현체는 `NO_MESSENGER_PORT`(기본)와 `messenger/telegram/`(`TelegramMessenger`) -
  **조립(`boot/services.ts`)만 `PLATFORM_MESSENGER`(`config/platform.ts`,
  모르는 값은 경고하고 none 으로 기동)로 고른다**. 기능 코드는 `MessengerService`(알림 유형 끄기 `notifyOn`, `notifySelf`, 전송,
  연결 시험, 수신 루프 상태)와 채널만 안다.
- 기동 끝에 시작 알림: 알림함에 「Dev Agent 시작됨」, 메신저로 「[봇] 시작됨 — 시각」(시스템 알림을 켰을 때).
  **`--check` 는 메신저를 받지도 보내지도 않는다**(`services.start({ messenger: false })` - 운영 중인 봇과 같은 토큰이 OS 환경에
  있으면 getUpdates 를 다투거나 글을 읽음 처리한다).
- 코어: `command/receiver.ts`(`MessengerReceiver` - 수신 루프: 글마다 처리 직전에 커서 저장, 오류는 백오프, 오류 이름만 로그,
  기동 마지막에 시작하고 `Services.stop()` 이 끝나기를 기다린다) -> `command/command-router.ts`(첫 단어로 `이슈 …`,
  `질문 …`(`질의 …`)/`작업 …`, `새작업 …`, 그 밖은 확인 대기 답변 - 답은 알림이 아니라 항상 보낸다),
  `command/choice-router.ts`(버튼/답장 입력, `messenger/choices.ts` 의 `ChoiceRegistry` - 메모리에만, 재시작하면 사라진다).
  채널은 `command/channels.ts`.
- **Telegram**(`messenger/telegram/`): 토큰은 주소(`/bot<TOKEN>/…`)에 들어가므로 오류 글/로그/`health()` 에 토큰이 든 주소를 싣지 않는다(시험마다 확인).
  처음 시작(커서 없음)은 쌓인 글을 건너뛴다.
  허용 대화(`TELEGRAM_CHAT_ID`) 하나에만 `/` 메뉴를 등록한다.
  허용 대화가 없으면 **페어링**: 받은 글을 명령으로 넘기지 않고, 연동 카드의 요약에 코드(봇에게 보낼 글)와 코드를 보낸 대화의 id 를 보여 준다(같은 안내를
  `health().details.fix` 로도 주어 설치 점검의 메신저 항목이 고치는 방법으로 보여 준다).
  그동안 포트의 `canSend()` 가 false 라 알림 채널은 보내지 않는다(보내면 매번 실패해 연동 상태가 down 이 되고 안내를 가린다).
  같은 때 들어온 `connect()` 는 하나로 합친다(getMe/메뉴 등록을 두 번 부르지 않게).
  공백뿐인 전송 조각은 만들지 않는다.
- 연동 상태(`CallStats`)의 실패 판정은 시각이 아니라 마지막 호출의 결과로 한다(같은 밀리초에 실패 뒤 성공이 와도 「down」으로 남지 않게).
- **시험**: `messenger-*`, `command-*`, `telegram-*`.
  `test/messenger-e2e.test.ts` 는 실제 조립 + 실제 HTTP 어댑터 + 수신 루프를 이 시험이 띄우는 가짜 Bot API 서버로 돌린다(토큰 없음 - CI 에서 돈다).
  **실제 Telegram 으로는 돌려 보지 않았다**(봇 토큰/대화가 있어야 한다).
