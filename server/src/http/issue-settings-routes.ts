import type { Hono } from 'hono';

import type { ActionResult } from '../api/common.ts';
import type { IssueAutomationView, ProjectSettingsView, ResultText } from '../api/settings.ts';
import type { IssueAutomation } from '../issue/automation.ts';
import type { IssueProjects } from '../issue/projects.ts';
import type { VerifyService } from '../issue/verify.ts';
import { ParamError, Params } from './params.ts';

export interface IssueSettingsDeps {
  readonly projects: Pick<IssueProjects, 'settingsView' | 'saveSettings'>;
  readonly automation: IssueAutomation;
  readonly verify: Pick<VerifyService, 'enabled' | 'cfg' | 'envCommand'>;
}

const DESIGN_ON = '설계 확인 자동 켬 — 「## 확인 필요」가 없음인 설계안은 묻지 않고 수정을 시작합니다(hotfix·재설계 제외, 다음 설계안부터)';
const DESIGN_OFF = '설계 확인 자동 끔 — 설계안마다 확인을 기다립니다';
const REVIEW_ON = '리뷰 확인 자동 켬 — 봇 검사 통과 + 리뷰어 PASS 면 묻지 않고 커밋·푸시·Draft PR 을 올립니다(다음 검증부터)';
const REVIEW_OFF = '리뷰 확인 자동 끔 — 검증이 끝나면 리뷰 확인을 기다립니다';

/**
 * 설정 탭의 프로젝트 설정 칸(대상 프로젝트 구획 `#s=projects&p=…`)과 「이슈 자동화」 구획 API.
 * 저장은 재시작 없이 다음 판정·다음 세션부터 적용된다(진행 중 세션의 기준 브랜치는 그대로).
 * 플랫폼 관리 세션은 이 경로들을 부르지 못한다(`MAINTAIN_DENIED_APIS`).
 */
export function issueSettingsRoutes(d: IssueSettingsDeps): (app: Hono) => void {
  return (app) => {
    app.get('/api/project-settings', async (c) => {
      const path = (await Params.of(c.req.raw)).required('path');
      const view = await d.projects.settingsView(path, (p) => d.verify.envCommand(p));
      return c.json(view satisfies ProjectSettingsView);
    });

    /** 보내지 않은 값은 그대로, 빈 값은 지움(개발 = 기본 브랜치, 배포 = 자동, 검사 = .env·자동 감지). */
    app.post('/api/project-settings', async (c) => {
      const params = await Params.of(c.req.raw);
      const result = await d.projects.saveSettings(params.required('path'), {
        devBranch: params.text('devBranch'),
        deployBranch: params.text('deployBranch'),
        verifyCommand: params.text('verifyCommand'),
      });
      return c.json(result satisfies ActionResult);
    });

    app.get('/api/issue-automation', (c) =>
      c.json({
        autoDesign: d.automation.autoDesign(),
        autoReview: d.automation.autoReview(),
        verifyEnabled: d.verify.enabled(),
        reviewerEnabled: d.verify.enabled() && d.verify.cfg().reviewer,
      } satisfies IssueAutomationView),
    );

    app.post('/api/issue-automation', async (c) => {
      const params = await Params.of(c.req.raw);
      const which = params.required('which');
      const on = params.requiredBool('on');
      if (which === 'design') {
        d.automation.setAutoDesign(on);
        return c.json({ result: on ? DESIGN_ON : DESIGN_OFF } satisfies ResultText);
      }
      if (which === 'review') {
        d.automation.setAutoReview(on);
        return c.json({ result: on ? REVIEW_ON : REVIEW_OFF } satisfies ResultText);
      }
      throw new ParamError(`which 는 design 또는 review 여야 합니다: ${which}`);
    });
  };
}
