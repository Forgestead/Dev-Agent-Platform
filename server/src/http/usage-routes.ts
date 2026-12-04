import type { Hono } from 'hono';

import type { UsageSummary } from '../usage/usage-service.ts';

/**
 * 토큰 사용량 API. 경로·응답은 Java `AgentMonitorController.usage()`(= `UsageService.summary()`)와 같다 — 상단바 배터리
 * (화면 앱 `ui/views.ts` 의 `batteryView`, 옛 `ui.js` 의 `renderBattery`)·홈의 사용량 카드·에이전트 화면(`agent.html` 의 `loadUsage`)이 부른다.
 * 응답에 토큰·인증 파일 경로는 없다(`UsageService`).
 */
export function usageRoutes(service: { summary(): Promise<UsageSummary> }): (app: Hono) => void {
  return (app) => {
    /** 5시간·24시간·7일 합계, 모델별·출처별·시간대별, 한도 상태, 배터리 게이지, 구독 사용률. */
    app.get('/api/usage', async (c) => c.json(await service.summary()));
  };
}
