/** 여러 API 가 함께 쓰는 응답 모양 — 서버와 화면(`web/`)이 함께 쓴다. */

/** 상태를 바꾸는 요청의 결과(화면은 `result` 를 토스트로 보인다). */
export interface ActionResult {
  readonly ok: boolean;
  readonly result: string;
}

/** 활동 로그 한 줄(API·실시간 이벤트가 같다). 목록에서는 `detail` 이 null 이고 `hasDetail` 로 본문이 있는지만 알린다. */
export interface IssueEventView {
  readonly id: number;
  readonly sessionId: number;
  readonly kind: string;
  readonly message: string | null;
  readonly detail: string | null;
  readonly hasDetail: boolean;
  /** ISO 문자열(`…Z`) */
  readonly createdAt: string;
}

/** `GET /api/system/status` — 화면이 자주 부른다(외부 호출 없음). */
export interface SystemStatus {
  readonly name: string;
  readonly version: string;
  readonly os: string;
  readonly home: string;
  readonly runMode: string;
  readonly supervised: boolean;
  readonly db: string;
  readonly uptimeSec: number;
  /** 작업 중인 세션 수(줄 서 있는 요청 포함). 0 이 아니면 재시작을 막는다. */
  readonly busy: number;
  /** 첫 실행 길잡이: 아직 채우지 않은 핵심 설정. */
  readonly setup: readonly string[];
}

/** 알림함의 플랫폼 알림 한 건. `at` 은 밀리초. */
export interface NotificationItem {
  readonly id: number;
  /** issue · research · system · maintain · workspace */
  readonly kind: string;
  /** info · ok · warn · wait · err */
  readonly level: string;
  readonly title: string;
  readonly body: string | null;
  /** 화면 주소(`/agent#ref=…` — 옛 기록에는 `/agent.html#…` 도 있다) 또는 `#maintain`(플랫폼 관리 창). 없으면 null. */
  readonly link: string | null;
  readonly at: number;
}

/** `GET /api/notifications` */
export interface NotificationList {
  readonly items: readonly NotificationItem[];
}

/** `GET /api/messenger-notify` — 메신저 알림 유형별 켜짐 상태. */
export interface MessengerNotify {
  readonly connected: boolean;
  readonly kinds: readonly { readonly key: string; readonly label: string; readonly hint: string; readonly on: boolean }[];
}
