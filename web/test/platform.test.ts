import { describe, expect, test } from 'bun:test';

import { kindOf } from '../src/lib/changes.ts';
import { detailValue } from '../src/screens/platform/PortsCard.tsx';
import { upFmt } from '../src/screens/platform/SystemCard.tsx';

describe('플랫폼 화면의 글 만들기', () => {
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

  test('가동 시간', () => {
    expect([upFmt(59), upFmt(3599), upFmt(3600), upFmt(86_399), upFmt(86_400 * 3)]).toEqual(['0분', '59분', '1시간', '23시간', '3일']);
  });

  test('변경 신호의 종류 읽기(kind:시각:난수)', () => {
    expect(kindOf('projects:1700000000000:abc')).toBe('projects');
    expect(kindOf('')).toBeNull();
    expect(kindOf(null)).toBeNull();
  });
});
