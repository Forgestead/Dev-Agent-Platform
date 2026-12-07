import { describe, expect, test } from 'bun:test';

import { openMemoryDatabase } from '../src/db/database.ts';
import {
  AUTO_MERGE_DEFAULT,
  CI_FIX_MAX,
  CI_TIMEOUT_MIN,
  KEY_AUTO_MERGE,
  KEY_AUTO_MERGE_PAUSED,
  KEY_CI_FIX_MAX,
  KEY_CI_TIMEOUT_MIN,
  KEY_DELETE_BRANCH,
  KEY_MAX_DIFF_FILES,
  KEY_MAX_DIFF_LINES,
  KEY_MERGE_DAILY_CAP,
  KEY_PR_AUTOMATION,
  KEY_REVIEW_FIX_MAX,
  KEY_REVIEW_LEVEL,
  KEY_RISK_PATHS,
  issueAutomation,
  MAX_DIFF_FILES,
  MAX_DIFF_LINES,
  MERGE_DAILY_CAP,
  parseAutoMergeMode,
  parseMergePaused,
  parseReviewLevel,
  prReviewWanted,
  REVIEW_FIX_MAX,
  REVIEW_LEVEL_DEFAULT,
} from '../src/issue/automation.ts';
import { Settings } from '../src/setting/settings.ts';

/** PR 뒤 자동화 설정(설계서 §6-3): `bot_setting` 의 키 넷 — 기본값·저장·범위·이상한 값. */
function setup() {
  const d = openMemoryDatabase();
  const settings = new Settings(d.db);
  return { d, settings, a: issueAutomation(settings) };
}

describe('PR 뒤 자동화 설정(§6-3)', () => {
  test('기본값: 자동화 꺼짐 · CI 60분 · 수정 2회 · 브랜치 지우기 켬', () => {
    const { d, a } = setup();
    expect([a.prAutomation(), a.ciTimeoutMin(), a.ciFixMax(), a.deleteBranch()]).toEqual([false, 60, 2, true]);
    expect([CI_TIMEOUT_MIN.def, CI_FIX_MAX.def]).toEqual([60, 2]);
    d.close();
  });

  test('저장한 값을 읽고, 범위 밖 숫자는 저장하지 않는다', () => {
    const { d, settings, a } = setup();
    a.setPrAutomation(true);
    a.setDeleteBranch(false);
    expect(a.setCiTimeoutMin(30)).toBe(true);
    expect(a.setCiFixMax(0)).toBe(true);
    expect([settings.get(KEY_PR_AUTOMATION), settings.get(KEY_DELETE_BRANCH), settings.get(KEY_CI_TIMEOUT_MIN), settings.get(KEY_CI_FIX_MAX)]).toEqual([
      'true',
      'false',
      '30',
      '0',
    ]);
    expect([a.prAutomation(), a.deleteBranch(), a.ciTimeoutMin(), a.ciFixMax()]).toEqual([true, false, 30, 0]);
    expect(a.setCiTimeoutMin(4)).toBe(false);
    expect(a.setCiTimeoutMin(1441)).toBe(false);
    expect(a.setCiFixMax(11)).toBe(false);
    expect(a.setCiFixMax(-1)).toBe(false);
    expect(a.setCiFixMax(1.5)).toBe(false);
    expect(a.setCiTimeoutMin(Number.NaN)).toBe(false);
    expect([a.ciTimeoutMin(), a.ciFixMax()]).toEqual([30, 0]);
    // 경계는 받는다
    expect([a.setCiTimeoutMin(5), a.setCiTimeoutMin(1440), a.setCiFixMax(10)]).toEqual([true, true, true]);
    expect([a.ciTimeoutMin(), a.ciFixMax()]).toEqual([1440, 10]);
    a.setPrAutomation(false);
    a.setDeleteBranch(true);
    expect([a.prAutomation(), a.deleteBranch()]).toEqual([false, true]);
    d.close();
  });

  test('손으로 고친 이상한 값은 기본값으로 읽는다', () => {
    const { d, settings, a } = setup();
    settings.set(KEY_CI_TIMEOUT_MIN, 'abc');
    settings.set(KEY_CI_FIX_MAX, '99');
    settings.set(KEY_PR_AUTOMATION, 'yes'); // 'true' 만 켬
    settings.set(KEY_DELETE_BRANCH, ' FALSE ');
    expect([a.ciTimeoutMin(), a.ciFixMax(), a.prAutomation(), a.deleteBranch()]).toEqual([60, 2, false, false]);
    settings.set(KEY_CI_TIMEOUT_MIN, ' ');
    settings.set(KEY_CI_FIX_MAX, '1.5');
    settings.set(KEY_DELETE_BRANCH, '');
    expect([a.ciTimeoutMin(), a.ciFixMax(), a.deleteBranch()]).toEqual([60, 2, true]);
    d.close();
  });
});

describe('PR 리뷰 설정(3.6.0)', () => {
  test('기본값: 수준 low · 리뷰 지적 수정 2회', () => {
    const { d, a } = setup();
    expect([a.reviewLevel(), a.reviewFixMax()]).toEqual(['low', 2]);
    expect([REVIEW_LEVEL_DEFAULT, REVIEW_FIX_MAX.def, REVIEW_FIX_MAX.min, REVIEW_FIX_MAX.max]).toEqual(['low', 2, 0, 5]);
    d.close();
  });

  test('수준은 off·low·medium 만 저장한다 — high 는 내지 않는다', () => {
    const { d, settings, a } = setup();
    expect(a.setReviewLevel('medium')).toBe(true);
    expect(settings.get(KEY_REVIEW_LEVEL)).toBe('medium');
    expect(a.setReviewLevel(' OFF ')).toBe(true);
    expect([settings.get(KEY_REVIEW_LEVEL), a.reviewLevel()]).toEqual(['off', 'off']);
    for (const bad of ['high', 'max', '', 'true', 'lowest']) {
      expect(a.setReviewLevel(bad)).toBe(false);
    }
    expect(a.reviewLevel()).toBe('off');
    expect([parseReviewLevel('Low'), parseReviewLevel(null), parseReviewLevel('high')]).toEqual(['low', null, null]);
    d.close();
  });

  test('상한은 0~5 의 정수만, 손으로 고친 이상한 값은 기본값으로 읽는다', () => {
    const { d, settings, a } = setup();
    expect([a.setReviewFixMax(0), a.reviewFixMax()]).toEqual([true, 0]);
    expect([a.setReviewFixMax(5), a.reviewFixMax()]).toEqual([true, 5]);
    expect([a.setReviewFixMax(6), a.setReviewFixMax(-1), a.setReviewFixMax(1.5), a.setReviewFixMax(Number.NaN)]).toEqual([false, false, false, false]);
    expect(settings.get(KEY_REVIEW_FIX_MAX)).toBe('5');
    settings.set(KEY_REVIEW_FIX_MAX, '99');
    settings.set(KEY_REVIEW_LEVEL, 'high'); // 옛 값·손으로 고친 값
    expect([a.reviewFixMax(), a.reviewLevel()]).toEqual([2, 'low']);
    d.close();
  });

  test('리뷰가 도는 설치인가(설치 점검의 PR 리뷰 항목): 이슈 에이전트·PR 만들기·PR 뒤 자동화가 모두 켜져 있고 수준이 off 가 아닐 때만', () => {
    const { d, a } = setup();
    const on = { enabled: true, createPr: true };
    expect(prReviewWanted(on, a)).toBe(false); // PR 뒤 자동화는 기본 꺼짐
    a.setPrAutomation(true);
    expect(prReviewWanted(on, a)).toBe(true);
    // 이슈 에이전트를 끈 설치는 저장된 설정이 켜져 있어도 리뷰가 돌 일이 없다 — /code-review 를 재지 않는다
    expect(prReviewWanted({ enabled: false, createPr: true }, a)).toBe(false);
    expect(prReviewWanted({ enabled: true, createPr: false }, a)).toBe(false);
    a.setReviewLevel('off');
    expect(prReviewWanted(on, a)).toBe(false);
    d.close();
  });
});

describe('자동 병합 관문 설정(3.7.0) — 읽기와 기본값', () => {
  test('기본값: 모드 observe · 하루 10건 · 500줄 · 30파일 · 위험 경로 없음 · 멈춘 저장소 없음', () => {
    const { d, a } = setup();
    expect([a.autoMerge(), a.mergeDailyCap(), a.maxDiffLines(), a.maxDiffFiles(), a.riskPaths(), a.mergePaused()]).toEqual(['observe', 10, 500, 30, '', []]);
    expect(AUTO_MERGE_DEFAULT).toBe('observe');
    expect([MERGE_DAILY_CAP, MAX_DIFF_LINES, MAX_DIFF_FILES]).toEqual([
      { def: 10, min: 0, max: 100 },
      { def: 500, min: 1, max: 20000 },
      { def: 30, min: 1, max: 500 },
    ]);
    d.close();
  });

  test('저장된 값을 읽고, 범위 밖·모르는 값은 기본값으로 읽는다', () => {
    const { d, settings, a } = setup();
    settings.set(KEY_AUTO_MERGE, ' ON ');
    settings.set(KEY_MERGE_DAILY_CAP, '0');
    settings.set(KEY_MAX_DIFF_LINES, '20000');
    settings.set(KEY_MAX_DIFF_FILES, '1');
    settings.set(KEY_RISK_PATHS, 'deploy/\n/infra/**');
    expect([a.autoMerge(), a.mergeDailyCap(), a.maxDiffLines(), a.maxDiffFiles(), a.riskPaths()]).toEqual(['on', 0, 20000, 1, 'deploy/\n/infra/**']);
    settings.set(KEY_AUTO_MERGE, 'yes');
    settings.set(KEY_MERGE_DAILY_CAP, '101');
    settings.set(KEY_MAX_DIFF_LINES, '0');
    settings.set(KEY_MAX_DIFF_FILES, '2.5');
    expect([a.autoMerge(), a.mergeDailyCap(), a.maxDiffLines(), a.maxDiffFiles()]).toEqual(['observe', 10, 500, 30]);
    expect([parseAutoMergeMode('Off'), parseAutoMergeMode(null), parseAutoMergeMode('auto')]).toEqual(['off', null, null]);
    d.close();
  });

  test('멈춘 저장소 목록: 모양이 맞는 항목만 읽는다', () => {
    const { d, settings, a } = setup();
    const at = '2026-12-07T00:00:00.000Z';
    settings.set(KEY_AUTO_MERGE_PAUSED, JSON.stringify([{ project: 'acme/shop', at, reason: '예상하지 못한 병합' }, { project: 1 }, 'x']));
    expect(a.mergePaused()).toEqual([{ project: 'acme/shop', at, reason: '예상하지 못한 병합' }]);
    expect([parseMergePaused(''), parseMergePaused(null), parseMergePaused('{}')]).toEqual([[], [], []]);
    d.close();
  });
});
