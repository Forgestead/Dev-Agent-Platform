import { describe, expect, test } from 'bun:test';

import { openMemoryDatabase } from '../src/db/database.ts';
import { CI_FIX_MAX, CI_TIMEOUT_MIN, KEY_CI_FIX_MAX, KEY_CI_TIMEOUT_MIN, KEY_DELETE_BRANCH, KEY_PR_AUTOMATION, issueAutomation } from '../src/issue/automation.ts';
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
