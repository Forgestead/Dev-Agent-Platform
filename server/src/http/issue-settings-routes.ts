import type { Hono } from 'hono';

import type { ActionResult } from '../api/common.ts';
import type { IssueAutomationView, ProjectSettingsView } from '../api/settings.ts';
import { type IssueAutomation, parseReviewLevel, REVIEW_FIX_MAX, REVIEW_LEVELS, type ReviewLevelSetting } from '../issue/automation.ts';
import type { IssueProjects } from '../issue/projects.ts';
import { RISK_PATHS_BUILTIN } from '../issue/merge-gate.ts';
import type { VerifyService } from '../issue/verify.ts';
import { ParamError, Params } from './params.ts';

export interface IssueSettingsDeps {
  readonly projects: Pick<IssueProjects, 'settingsView' | 'saveSettings'>;
  readonly automation: IssueAutomation;
  readonly verify: Pick<VerifyService, 'enabled' | 'cfg' | 'envCommand'>;
  /** `.env` 의 `ISSUE_CREATE_PR` — 꺼져 있으면 PR 을 만들지 않아 PR 뒤 자동화가 적용되지 않는다(화면이 알린다). */
  readonly createPr: boolean;
}

const DESIGN_ON = '설계 확인 자동 켬 — 「## 확인 필요」가 없음인 설계안은 묻지 않고 수정을 시작합니다(hotfix·재설계 제외, 다음 설계안부터)';
const DESIGN_OFF = '설계 확인 자동 끔 — 설계안마다 확인을 기다립니다';
const REVIEW_ON = '리뷰 확인 자동 켬 — 봇 검사 통과 + 리뷰어 PASS 면 묻지 않고 커밋·푸시·Draft PR 을 올립니다(다음 검증부터)';
const REVIEW_OFF = '리뷰 확인 자동 끔 — 검증이 끝나면 리뷰 확인을 기다립니다';
const PR_ON = 'PR 뒤 자동화 켬 — 다음에 PR 을 올리는 세션부터 일반 PR 로 올리고 CI 를 지켜봅니다(병합은 사람이 합니다)';
const PR_ON_NO_PR = 'PR 뒤 자동화 켬 — 단, ISSUE_CREATE_PR=false 라 PR 을 만들지 않아 적용되지 않습니다';
const PR_OFF =
  'PR 뒤 자동화 끔 — 다음에 PR 을 올리는 세션부터 Draft PR 을 올리고 끝냅니다(이미 PR 을 올린 세션은 CI 결과가 나오면 고치지 않고 사람에게 넘깁니다)';
const DELETE_ON = '병합 뒤 브랜치 지우기 켬';
const DELETE_OFF = '병합 뒤 브랜치 지우기 끔 — 병합한 브랜치를 남깁니다';
const REVIEW_LEVEL_SAVED: Readonly<Record<ReviewLevelSetting, string>> = {
  off: 'PR 리뷰 끔 — CI 가 통과하면 리뷰 없이 병합 대기로 알립니다',
  low: 'PR 리뷰 수준 low — CI 가 통과하면 바뀐 줄의 버그를 봅니다(시험 파일·CLAUDE.md 는 보지 않음, 다음 리뷰부터)',
  medium: 'PR 리뷰 수준 medium — CI 가 통과하면 버그와 CLAUDE.md 규칙을 봅니다(더 오래 걸림, 다음 리뷰부터)',
};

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
        mergeMethod: params.text('mergeMethod'),
      });
      return c.json(result satisfies ActionResult);
    });

    app.get('/api/issue-automation', (c) =>
      c.json({
        autoDesign: d.automation.autoDesign(),
        autoReview: d.automation.autoReview(),
        verifyEnabled: d.verify.enabled(),
        reviewerEnabled: d.verify.enabled() && d.verify.cfg().reviewer,
        prAutomation: d.automation.prAutomation(),
        createPr: d.createPr,
        ciTimeoutMin: d.automation.ciTimeoutMin(),
        ciFixMax: d.automation.ciFixMax(),
        deleteBranch: d.automation.deleteBranch(),
        reviewLevel: d.automation.reviewLevel(),
        reviewFixMax: d.automation.reviewFixMax(),
        autoMerge: d.automation.autoMerge(),
        mergeDailyCap: d.automation.mergeDailyCap(),
        maxDiffLines: d.automation.maxDiffLines(),
        maxDiffFiles: d.automation.maxDiffFiles(),
        riskPaths: d.automation.riskPaths(),
        riskPathsBuiltin: RISK_PATHS_BUILTIN,
        mergePaused: d.automation.mergePaused(),
        autoMergeNote: null,
      } satisfies IssueAutomationView),
    );

    /**
     * 켜고 끄기(`on`) 또는 값 칸(`value` — 숫자 셋과 리뷰 수준). 응답은 `{ok, result}` — 숫자가 범위 밖이면 저장하지 않고 ok:false(정한 것 (bj)).
     * 리뷰 수준이 off·low·medium 이 아니면 400.
     */
    app.post('/api/issue-automation', async (c) => {
      const params = await Params.of(c.req.raw);
      const which = params.required('which');
      if (which === 'ciTimeoutMin' || which === 'ciFixMax') {
        const value = params.requiredInt('value'); // 숫자가 아니면 400
        const ok = which === 'ciTimeoutMin' ? d.automation.setCiTimeoutMin(value) : d.automation.setCiFixMax(value);
        if (!ok) {
          return c.json({ ok: false, result: which === 'ciTimeoutMin' ? 'CI 대기 상한은 5~1440분입니다.' : 'CI 수정 반복 상한은 0~10회입니다.' } satisfies ActionResult);
        }
        return c.json({
          ok: true,
          result: which === 'ciTimeoutMin' ? `CI 대기 상한 ${value}분` : `CI 수정 반복 상한 ${value}회${value === 0 ? '(CI 가 실패하면 늘 사람에게)' : ''}`,
        } satisfies ActionResult);
      }
      if (which === 'reviewLevel') {
        const level = parseReviewLevel(params.required('value'));
        if (level === null) {
          throw new ParamError(`value 는 ${REVIEW_LEVELS.join('·')} 중 하나여야 합니다`);
        }
        d.automation.setReviewLevel(level);
        return c.json({ ok: true, result: REVIEW_LEVEL_SAVED[level] } satisfies ActionResult);
      }
      if (which === 'reviewFixMax') {
        const value = params.requiredInt('value'); // 숫자가 아니면 400
        if (!d.automation.setReviewFixMax(value)) {
          return c.json({ ok: false, result: `리뷰 수정 반복 상한은 ${REVIEW_FIX_MAX.min}~${REVIEW_FIX_MAX.max}회입니다.` } satisfies ActionResult);
        }
        return c.json({ ok: true, result: `리뷰 수정 반복 상한 ${value}회${value === 0 ? '(리뷰가 지적하면 늘 사람에게)' : ''}` } satisfies ActionResult);
      }
      const on = params.requiredBool('on');
      if (which === 'design') {
        d.automation.setAutoDesign(on);
        return c.json({ ok: true, result: on ? DESIGN_ON : DESIGN_OFF } satisfies ActionResult);
      }
      if (which === 'review') {
        d.automation.setAutoReview(on);
        return c.json({ ok: true, result: on ? REVIEW_ON : REVIEW_OFF } satisfies ActionResult);
      }
      if (which === 'pr') {
        d.automation.setPrAutomation(on);
        return c.json({ ok: true, result: on ? (d.createPr ? PR_ON : PR_ON_NO_PR) : PR_OFF } satisfies ActionResult);
      }
      if (which === 'deleteBranch') {
        d.automation.setDeleteBranch(on);
        return c.json({ ok: true, result: on ? DELETE_ON : DELETE_OFF } satisfies ActionResult);
      }
      throw new ParamError(`which 는 design·review·pr·deleteBranch·ciTimeoutMin·ciFixMax·reviewLevel·reviewFixMax 중 하나여야 합니다: ${which}`);
    });
  };
}
