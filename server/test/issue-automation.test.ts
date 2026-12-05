import { describe, expect, test } from 'bun:test';

import { openMemoryDatabase } from '../src/db/database.ts';
import { KEY_AUTO_DESIGN, KEY_AUTO_REVIEW, issueAutomation } from '../src/issue/automation.ts';
import { Settings } from '../src/setting/settings.ts';

/** PR 전 두 확인의 자동 통과(설계서 1-1): 설정과 상태 기계에서의 동작. */
describe('이슈 자동화 설정', () => {
  test('기본은 둘 다 꺼짐, "true" 로 저장한 것만 켜짐', () => {
    const database = openMemoryDatabase();
    try {
      const settings = new Settings(database.db);
      const a = issueAutomation(settings);
      expect([a.autoDesign(), a.autoReview()]).toEqual([false, false]);
      a.setAutoDesign(true);
      expect([a.autoDesign(), a.autoReview()]).toEqual([true, false]);
      expect(settings.get(KEY_AUTO_DESIGN)).toBe('true');
      // 다른 글은 꺼짐
      settings.set(KEY_AUTO_REVIEW, 'yes');
      expect(a.autoReview()).toBe(false);
      a.setAutoDesign(false);
      expect(a.autoDesign()).toBe(false);
    } finally {
      database.close();
    }
  });
});
