import type { Hono } from 'hono';

import type { NotificationList } from '../api/common.ts';
import type { Notifications } from '../notify/notifications.ts';

/**
 * 알림함(상단 종 버튼)의 플랫폼 알림 목록. 경로·응답은 Java `NotificationController` 와 같다. 화면이 1분마다 부르므로 메모리에 둔
 * 최근 목록만 읽는다(추가될 때만 다시 읽는다). 읽음·비우기는 화면(localStorage)이 기억한다 — 서버는 모른다.
 */
export function notificationRoutes(notifications: Pick<Notifications, 'recent'>): (app: Hono) => void {
  return (app) => {
    app.get('/api/notifications', (c) =>
      c.json({
        items: notifications.recent().map((n) => ({
          id: n.id,
          kind: n.kind,
          level: n.level,
          title: n.title,
          body: n.body,
          link: n.link,
          at: n.createdAt.getTime(),
        })),
      } satisfies NotificationList),
    );
  };
}
