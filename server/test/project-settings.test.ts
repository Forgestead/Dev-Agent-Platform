import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { type AppDatabase, openMemoryDatabase } from '../src/db/database.ts';
import {
  KEY_PROJECT_SETTINGS,
  MERGE_METHODS,
  projectSettingsOf,
  readProjectSettings,
  validBranchName,
  validMergeMethod,
  validVerifyCommand,
  writeProjectSettings,
} from '../src/issue/project-settings.ts';
import { Settings } from '../src/setting/settings.ts';

/** `bot_setting.project_settings`(프로젝트 경로 → 개발·배포 브랜치·검사 명령)의 읽기·쓰기·검사. */
let database: AppDatabase;
let settings: Settings;
beforeEach(() => {
  database = openMemoryDatabase();
  settings = new Settings(database.db);
});
afterEach(() => database.close());

describe('프로젝트 설정 저장', () => {
  test('없으면 빈 값', () => {
    expect(readProjectSettings(settings)).toEqual({});
    expect(projectSettingsOf(settings, 'me/app')).toEqual({});
  });

  test('쓰고 읽기: 경로는 대소문자를 가리지 않고, 빈 값은 빼고, 다 비면 항목을 지운다', () => {
    writeProjectSettings(settings, 'me/app', { devBranch: ' develop ', deployBranch: '', verifyCommand: './gradlew test' });
    expect(projectSettingsOf(settings, 'ME/App')).toEqual({ devBranch: 'develop', verifyCommand: './gradlew test' });
    // 다른 표기로 쓰면 옛 표기 항목을 지운다
    writeProjectSettings(settings, 'Me/App', { devBranch: 'dev' });
    expect(readProjectSettings(settings)).toEqual({ 'Me/App': { devBranch: 'dev' } });
    writeProjectSettings(settings, 'me/app', {});
    expect(readProjectSettings(settings)).toEqual({});
    expect(settings.get(KEY_PROJECT_SETTINGS)).toBe('{}');
  });

  test('손상된 값·형식이 틀린 항목은 빼고 읽는다(손으로 고친 DB)', () => {
    settings.set(KEY_PROJECT_SETTINGS, '{not json');
    expect(readProjectSettings(settings)).toEqual({});
    settings.set(
      KEY_PROJECT_SETTINGS,
      JSON.stringify({ 'me/a': { devBranch: '../x', deployBranch: 'main', verifyCommand: 'a\nb' }, 'me/b': 'x', 'me/c': [1] }),
    );
    expect(readProjectSettings(settings)).toEqual({ 'me/a': { deployBranch: 'main' } });
  });

  test('브랜치 이름 검사', () => {
    for (const ok of ['develop', 'release/2026.12', 'feature/a_b-c', 'main']) {
      expect(validBranchName(ok), ok).toBe(true);
    }
    for (const bad of ['', '-x', '/x', 'x/', 'x.', 'x.lock', 'a..b', 'a//b', 'a/.b', '.a', 'a b', 'a~1', 'a:b', 'a\\b', 'x'.repeat(201)]) {
      expect(validBranchName(bad), bad).toBe(false);
    }
  });

  test('병합 방식: merge·squash·rebase 만 남긴다(auto 는 저장하지 않는 값)', () => {
    expect(MERGE_METHODS).toEqual(['merge', 'squash', 'rebase']);
    expect(['merge', 'squash', 'rebase'].every((m) => validMergeMethod(m))).toBe(true);
    for (const bad of ['auto', 'Merge', 'ff', '', null, 3]) {
      expect(validMergeMethod(bad), String(bad)).toBe(false);
    }
    writeProjectSettings(settings, 'me/app', { devBranch: 'develop', mergeMethod: 'squash' });
    expect(projectSettingsOf(settings, 'me/app')).toEqual({ devBranch: 'develop', mergeMethod: 'squash' });
    writeProjectSettings(settings, 'me/app', { mergeMethod: 'auto' });
    expect(readProjectSettings(settings)).toEqual({});
    settings.set(KEY_PROJECT_SETTINGS, JSON.stringify({ 'me/a': { mergeMethod: 'octopus', deployBranch: 'main' }, 'me/b': { mergeMethod: 'rebase' } }));
    expect(readProjectSettings(settings)).toEqual({ 'me/a': { deployBranch: 'main' }, 'me/b': { mergeMethod: 'rebase' } });
  });

  test('검사 명령은 한 줄·500자까지', () => {
    expect(validVerifyCommand('./gradlew test')).toBe(true);
    expect(validVerifyCommand('')).toBe(false);
    expect(validVerifyCommand('a\nb')).toBe(false);
    expect(validVerifyCommand('x'.repeat(501))).toBe(false);
  });
});
