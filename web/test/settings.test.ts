import type { IssueAutomationView } from '@api/settings.ts';
import { describe, expect, test } from 'bun:test';

import { kindOf } from '../src/lib/changes.ts';
import { prAutomationNote, rangeValue, reviewNote } from '../src/screens/settings/AutomationCard.tsx';
import { detailValue } from '../src/screens/settings/PortsCard.tsx';
import { SECTIONS, projectHash, projectOf, sectionHash, sectionOf } from '../src/screens/settings/sections.ts';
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
  });
});
