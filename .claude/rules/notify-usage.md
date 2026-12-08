---
paths:
  - "server/src/notify/**"
  - "server/src/usage/**"
  - "server/src/platform/port-health.ts"
  - "server/src/http/notification-routes.ts"
  - "server/src/http/usage-routes.ts"
  - "server/src/http/platform-routes.ts"
  - "server/test/notifications.test.ts"
  - "server/test/usage*.test.ts"
  - "server/test/platform-routes.test.ts"
---

# 알림함/사용량/연동 카드 (`notify/`, `usage/`, `http/notification-routes.ts`, `usage-routes.ts`, `platform-routes.ts`)

- **알림함의 방향: 메신저는 활용하되 의존하지 않는다.** 사용자가 알아야 할 일은 메신저 전송과 별개로 `notify/notifications.ts` 의
  `Notifications.add(kind, level, title, body, link)` 로 남긴다(실패해도 예외 없음).
  기록 지점: 이슈 안내문(`issue/notifier.ts` -> `addIssue` - 첫 줄이 제목, 수준은 `issueLevel` 문구 규칙,
  링크는 `issueLink` 가 `/agent#ref=<owner/repo#번호>` 로 만들고(옛 기록의 `/agent.html#ref=…` 는 서버가
  `/agent#ref=…` 로 넘긴다) 에이전트 화면의 `hashSession`(`agent/view.ts`)이 세션으로 푼다),
  질의 끝(`research/service.ts`, 자기방 알림 여부와 무관), 작업 공간/플랫폼 관리의 끝/확인 대기, 루틴 접수 실패,
  시작/오류(`ops/alerts.ts` 의 `AlertService`), 메신저 수신 루프 멈춤.
  **새 기능이 자기방으로만 알리게 만들지 말 것.**
- 알림함 조회(`/api/notifications`)는 메모리 목록(최근 60건, 추가 때만 다시 읽음)을 그대로 준다.
  DB 에는 200건(`KEEP`)까지 남긴다.
  읽음은 서버가 모른다(아래 화면 절).
- **메신저 알림 유형별 끄기**: 플랫폼이 스스로 자기방에 보내는 알림은 `messenger/messenger-service.ts` 의
  `NOTICES`(issue/research/workspace/system) 유형을 달아 `notifySelf(kind, text)` 로 보내거나,
  전송 전에 `notifyOn(kind)` 를 확인한다(채널은 `command/channels.ts`,
  꺼짐 목록은 `bot_setting.messenger_notify_off`, 기본 전부 켜짐, 메신저 탭 "메신저 알림" 카드, `/api/messenger-notify`).
  **새 자기방 알림을 `sendToSelf` 로 직접 보내지 말 것** - 사용자가 끌 수 없게 된다.
  사용자가 메신저에서 친 명령(`이슈 …`, `질문 …`, `작업 …`)의 답은 알림이 아니므로 `sendToSelf` 그대로(항상 전송).
  꺼도 내용은 알림함에 남는다.
  예전 설치에 저장된 `summary`, `mention` 꺼짐 값은 읽을 때 무시한다.
- 연동 카드(`/api/platform`)는 포트의 `health()`, `selfTest()` 만 부른다(메신저는 `MessengerService` -
  `NO_MESSENGER_STATUS` 는 시험용).
- **사용량**(`usage/usage-service.ts`, `GET /api/usage` - 응답의 `plan.source` 는 `api`,
  `sdk`): 모든 Claude 호출이 `claude_usage` 에 기록되고(`usage/usage-log.ts` 의 `UsageLog`),
  집계는 `UsageLog.since`, 한도에 걸린 시점의 5시간 사용량을 용량으로 배운다(`usage_window_capacity` - 생성자가
  `UsageLog.onLimit` 에 걸므로 첫 실행 전에 만든다).
  직전 거부 이벤트가 5시간 창이 아닌 한도(7일/Opus 주간)면 배우지 않는다(그 시점의 5시간 합계로 5시간 용량을 줄여 버린다).
  SDK 이벤트는 창(`rateLimitType`)마다 마지막 것을 따로 둔다(`UsageLog.planFor`) - 뒤에 온 7일 창 이벤트가 5시간 창의 사용률을 덮지 않게.
  요약은 10초 캐시.
- **구독 사용률은 ① 인증 파일(`USAGE_CREDENTIALS_FILE`, 비우면 `~/.claude/.credentials.json`)의 OAuth 토큰으로 부른 구독
  API(`https://api.anthropic.com/api/oauth/usage`, 머리글 `anthropic-beta: oauth-2025-04-20` - Claude
  Code `/usage` 와 같은 소스, 3분 캐시 `PLAN_TTL_MS`) -> ② 그 앞 값과 SDK 의 `rate_limit_event`(5시간 창,
  `utilization` 0~1 -> %) 중 나중 것 -> ③ 토큰 합계 추정치** 순서로 고른다.
  마지막 구독 사용률은 `bot_setting.usage_plan_snapshot` 에 저장해 재시작 직후 못 읽어도 이전 값을 쓴다.
  macOS 는 Claude Code 가 토큰을 키체인에 두어 인증 파일이 없다 - 그래서 SDK 값이 실제 사용률을 보여 주는 길이다(`USAGE_PLAN_API=false`
  여도 SDK 값은 쓴다: 토큰을 읽지도 부르지도 않는다).
  SDK 의 `utilization` 단위(0~1)는 Claude Code 실행 파일의 스키마 설명에서 읽은 것이고 실측하지 않았다.
  사용률이 오지 않는 이벤트(경고 문턱 아래의 `allowed`)는 쓰지 않는다.
  받은 지 3분이 넘으면 `stale`(화면의 「이전 값」), 리셋 시각이 지났거나 모르는데 5시간이 넘었으면 버린다.
  **추정치(토큰 합계÷용량, 배우기 전에는 `USAGE_WINDOW_BUDGET`)는 실제와 크게 다르다** - 화면은 `~N% 추정` 으로 표시하고 경고색을 쓰지 않는다(추정
  27% 일 때 실제는 99% 남아 있었다).
- **한도 판정에는 구독 사용률을 쓰지 않는다**: 추가 사용량으로 계속 쓰는 중에도 5시간 창은 100% 가 되고,
  `isLimited()` 는 여러 모듈이 동기로 부르는데 구독 사용률은 네트워크 호출이다.
- 토큰은 메모리에서만 쓴다: 구독 API 의 넘겨주는 응답(3xx)은 따라가지 않고(`redirect: 'manual'`), 오류 글은 고정 문구/오류 이름만, 인증 파일 경로도 싣지 않는다.
  토큰은 절대 로그/응답에 싣지 않는다.
