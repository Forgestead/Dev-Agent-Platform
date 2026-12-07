import type { AgentModelsInfo, IssueAutomationView } from '@api/settings.ts';
import { describe, expect, test } from 'bun:test';

import { kindOf } from '../src/lib/changes.ts';
import { modelsHint, modelsToSave } from '../src/screens/settings/AgentCard.tsx';
import { prAutomationNote, rangeValue, REVIEW_LEVELS, reviewLevelNote, reviewNote } from '../src/screens/settings/AutomationCard.tsx';
import { detailValue } from '../src/screens/settings/PortsCard.tsx';
import { SECTIONS, projectHash, projectOf, sectionHash, sectionOf } from '../src/screens/settings/sections.ts';
import { formStages, generalStages, STAGE_NAMES, stageBadges } from '../src/screens/settings/SkillsCard.tsx';
import { upFmt } from '../src/screens/settings/SystemCard.tsx';

describe('설정 화면의 글 만들기', () => {
  test('연동 부가 정보: 시각은 「전」, 걸린 시간은 ms·s, CLI 는 파일 이름만, 참거짓은 예/아니오', () => {
    expect(detailValue('lastElapsedMs', 420)).toBe('420ms');
    expect(detailValue('lastElapsedMs', 1530)).toBe('1.5s');
    expect(detailValue('cli', '/usr/local/bin/claude')).toBe('claude');
    expect(detailValue('cli', 'C:\\tools\\claude.exe')).toBe('claude.exe');
    expect(detailValue('running', true)).toBe('예');
    expect(detailValue('running', false)).toBe('아니오');
    expect(detailValue('lastOkAt', new Date(Date.now() - 5 * 60_000).toISOString())).toBe('5분 전');
    expect(detailValue('model', 'opus')).toBe('opus');
  });

  test('리뷰 확인 자동이 돌지 않는 설치의 안내: 검증 꺼짐 > 리뷰어 꺼짐, 둘 다 켜져 있으면 없음', () => {
    const on = {
      autoDesign: false,
      autoReview: true,
      verifyEnabled: true,
      reviewerEnabled: true,
      prAutomation: false,
      createPr: true,
      ciTimeoutMin: 60,
      ciFixMax: 2,
      deleteBranch: true,
      reviewLevel: 'low' as const,
      reviewFixMax: 2,
      autoMerge: 'observe' as const,
      mergeDailyCap: 10,
      maxDiffLines: 500,
      maxDiffFiles: 30,
      riskPaths: '',
      riskPathsBuiltin: [],
      mergePaused: [],
      autoMergeNote: null,
    };
    expect(reviewNote(on)).toBeNull();
    expect(reviewNote({ ...on, reviewerEnabled: false })).toContain('ISSUE_VERIFY_REVIEWER');
    const off = reviewNote({ ...on, verifyEnabled: false, reviewerEnabled: false });
    expect(off).toContain('ISSUE_VERIFY_ENABLED');
    expect(off).not.toContain('ISSUE_VERIFY_REVIEWER');
  });

  test('가동 시간', () => {
    expect([upFmt(59), upFmt(3599), upFmt(3600), upFmt(86_399), upFmt(86_400 * 3)]).toEqual(['0분', '59분', '1시간', '23시간', '3일']);
  });

  test('변경 신호의 종류 읽기(kind:시각:난수)', () => {
    expect(kindOf('projects:1700000000000:abc')).toBe('projects');
    expect(kindOf('')).toBeNull();
    expect(kindOf(null)).toBeNull();
  });
});

describe('설정 구획', () => {
  test('주소의 #s= 로 구획을 고르고, 없거나 모르면 시스템', () => {
    expect(SECTIONS.map((s) => s.id)).toEqual(['system', 'agent', 'projects', 'automation', 'skills', 'mcp']);
    expect(sectionOf('')).toBe('system');
    expect(sectionOf('#s=mcp')).toBe('mcp');
    expect(sectionOf('#s=projects&p=a%2Fb')).toBe('projects');
    expect(sectionOf('#s=nope')).toBe('system');
    expect(sectionOf('#r=12')).toBe('system');
    expect(sectionHash('skills')).toBe('#s=skills');
  });

  test('프로젝트 설정 주소: #s=projects&p=<경로>', () => {
    expect(projectHash('me/app')).toBe('#s=projects&p=me%2Fapp');
    expect(projectOf(projectHash('me/app'))).toBe('me/app');
    expect(sectionOf(projectHash('me/app'))).toBe('projects');
    expect(projectOf('#s=projects')).toBeNull();
    expect(projectOf('#s=projects&p=')).toBeNull();
    expect(sectionOf('#s=automation')).toBe('automation');
  });
});

describe('이슈 자동화: PR 뒤', () => {
  const info = (over: Partial<IssueAutomationView> = {}): IssueAutomationView => ({
    autoDesign: false,
    autoReview: false,
    verifyEnabled: true,
    reviewerEnabled: true,
    prAutomation: true,
    createPr: true,
    ciTimeoutMin: 60,
    ciFixMax: 2,
    deleteBranch: true,
    reviewLevel: 'low',
    reviewFixMax: 2,
    autoMerge: 'observe',
    mergeDailyCap: 10,
    maxDiffLines: 500,
    maxDiffFiles: 30,
    riskPaths: '',
    riskPathsBuiltin: [],
    mergePaused: [],
    autoMergeNote: null,
    ...over,
  });

  test('PR 을 만들지 않는 설치면 적용되지 않는다고 알린다', () => {
    expect(prAutomationNote(info())).toBeNull();
    expect(prAutomationNote(info({ createPr: false }))).toBe('ISSUE_CREATE_PR=false 라 PR 을 만들지 않아 PR 뒤 자동화가 적용되지 않습니다.');
    expect(prAutomationNote(info({ createPr: false, prAutomation: false }))).toBeNull();
  });

  test('숫자 칸: 정수이고 범위 안일 때만', () => {
    expect(rangeValue('90', 5, 1440)).toBe(90);
    expect(rangeValue(' 0 ', 0, 10)).toBe(0);
    expect(rangeValue('11', 0, 10)).toBeNull();
    expect(rangeValue('4', 5, 1440)).toBeNull();
    expect(rangeValue('2.5', 0, 10)).toBeNull();
    expect(rangeValue('-1', 0, 10)).toBeNull();
    expect(rangeValue('', 0, 10)).toBeNull();
    // 리뷰 수정 반복 상한(3.6.0): 0~5
    expect(rangeValue('5', 0, 5)).toBe(5);
    expect(rangeValue('6', 0, 5)).toBeNull();
  });

  test('리뷰 수준(3.6.0): 끔·low·medium 과 고른 수준의 안내', () => {
    expect(REVIEW_LEVELS.map((x) => x.value)).toEqual(['off', 'low', 'medium']);
    expect(REVIEW_LEVELS[0]?.label).toBe('끔');
    expect(reviewLevelNote('off')).toContain('리뷰 없이 병합 대기');
    expect(reviewLevelNote('low')).toContain('바뀐 줄의 버그만');
    expect(reviewLevelNote('low')).toContain('시험 파일과 CLAUDE.md 는 보지 않습니다');
    expect(reviewLevelNote('medium')).toContain('CLAUDE.md 규칙');
    expect(reviewLevelNote('medium')).toContain('오래 걸리고');
    expect(reviewLevelNote('high')).toBe(reviewLevelNote('low')); // 모르는 값(더 새 서버)은 기본 수준의 글
  });
});

describe('에이전트 설정: 리뷰 모델(3.6.0)', () => {
  test('한 줄 요약에 리뷰 모델·노력도 싣는다', () => {
    const info: AgentModelsInfo = {
      designModel: 'opus',
      designEffort: 'high',
      devModel: 'sonnet',
      devEffort: 'medium',
      verifyModel: 'sonnet',
      verifyEffort: 'high',
      reviewModel: 'haiku',
      reviewEffort: 'low',
      models: ['fable', 'opus', 'sonnet', 'haiku'],
      efforts: ['low', 'medium', 'high'],
      fallback: '',
      subagents: true,
      teams: true,
    };
    expect(modelsHint(info)).toBe('기획 opus/high · 개발 sonnet/medium · 테스트 sonnet/high · 리뷰 haiku/low · 사용 불가 시 opus 대체');
  });
});

describe('에이전트 모델 저장: 리뷰 칸은 바꿨을 때만 보낸다', () => {
  const loaded = { designModel: 'opus', designEffort: 'high', devModel: 'sonnet', devEffort: 'medium', verifyModel: 'sonnet', verifyEffort: 'medium', reviewModel: 'sonnet', reviewEffort: 'medium' };

  test('리뷰 줄을 건드리지 않았으면 리뷰 칸을 빼고 보낸다 — 서버가 준 값(테스트 모델을 따라간 값)으로 굳히지 않게', () => {
    // 테스트 모델만 haiku 로 바꾸고 저장: 리뷰는 보내지 않는다 → 저장 뒤 리뷰도 haiku 를 따라간다
    const sent = modelsToSave({ ...loaded, verifyModel: 'haiku' }, loaded);
    expect(sent).toEqual({ designModel: 'opus', designEffort: 'high', devModel: 'sonnet', devEffort: 'medium', verifyModel: 'haiku', verifyEffort: 'medium' });
    expect('reviewModel' in sent || 'reviewEffort' in sent).toBe(false);
  });

  test('바꾼 칸만 싣는다', () => {
    expect(modelsToSave({ ...loaded, reviewModel: 'haiku' }, loaded)).toMatchObject({ reviewModel: 'haiku' });
    expect('reviewEffort' in modelsToSave({ ...loaded, reviewModel: 'haiku' }, loaded)).toBe(false);
    expect(modelsToSave({ ...loaded, reviewModel: 'haiku', reviewEffort: 'low' }, loaded)).toMatchObject({ reviewModel: 'haiku', reviewEffort: 'low' });
  });
});

describe('스킬 단계: PR 리뷰 규칙은 고른 스킬만(3.6.0)', () => {
  const ALL = ['analyze', 'fix', 'verify', 'research', 'maintain', 'workspace', 'review'];
  const GENERAL = ALL.slice(0, 6);

  test('전 단계는 리뷰를 뺀 나머지 — 리뷰는 따로 단 이름표', () => {
    expect(STAGE_NAMES.review).toBe('PR 리뷰 규칙');
    expect(generalStages(ALL)).toEqual(GENERAL);
    // 단계를 모두 끄고 저장한 스킬: 서버가 리뷰를 뺀 여섯으로 푼다 → 「전 단계」(이름표 일곱 개가 아니다)
    expect(stageBadges(GENERAL, ALL)).toEqual({ everywhere: true, keys: [] });
    expect(stageBadges(ALL, ALL)).toEqual({ everywhere: true, keys: ['review'] });
    expect(stageBadges(['review'], ALL)).toEqual({ everywhere: false, keys: ['review'] });
    expect(stageBadges(['fix', 'review'], ALL)).toEqual({ everywhere: false, keys: ['fix', 'review'] });
    // 리뷰 단계를 모르는 서버(옛 판)에서는 지금까지와 같다
    expect(stageBadges(GENERAL, GENERAL)).toEqual({ everywhere: true, keys: [] });
    expect(stageBadges(['fix'], GENERAL)).toEqual({ everywhere: false, keys: ['fix'] });
    expect(stageBadges([], [])).toEqual({ everywhere: false, keys: [] });
  });

  test('고치기 폼: 가진 단계를 그대로 켠다 — 전 단계 스킬에 리뷰 규칙 칸을 켜면 일곱이 된다(리뷰만 남지 않게)', () => {
    expect(formStages(GENERAL)).toEqual(GENERAL);
    // 전 단계 스킬을 열어 「PR 리뷰 규칙」 한 칸을 더 켜고 저장하면 일반 단계가 그대로 남는다
    expect([...formStages(GENERAL), 'review']).toEqual(ALL);
    expect(formStages(ALL)).toEqual(ALL);
    expect(formStages(['review'])).toEqual(['review']);
    expect(formStages(['fix', 'verify'])).toEqual(['fix', 'verify']);
  });
});
