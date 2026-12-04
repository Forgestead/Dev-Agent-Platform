import type { Hono } from 'hono';

import type { DoctorReport } from '../ops/doctor.ts';
import { Params } from './params.ts';

/** 설치 점검을 내는 쪽(조립에서는 `ops/doctor.ts` 의 `Doctor`). */
export interface DoctorSource {
  report(refresh: boolean): Promise<DoctorReport>;
}

/**
 * 플랫폼 탭 「설치 점검」 카드. 경로·응답은 Java `SystemController.doctor` 와 같다:
 * `{status, fail, warn, total, checks: [{key, name, status, detail, hint?}], envFile}`.
 * 결과는 60초 기억하고 `refresh=true` 면 다시 잰다. 토큰(LLM·GitHub 토큰 값)은 쓰지도 싣지도 않는다.
 */
export function doctorRoutes(doctor: DoctorSource): (app: Hono) => void {
  return (app) => {
    app.get('/api/system/doctor', async (c) => {
      const refresh = (await Params.of(c.req.raw)).bool('refresh', false);
      return c.json(await doctor.report(refresh));
    });
  };
}
