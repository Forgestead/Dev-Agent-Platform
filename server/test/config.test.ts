import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DEFAULT_PORT, loadConfig } from '../src/config/config.ts';
import { envValue, readEnvFile, splitCsv } from '../src/config/env.ts';
import { detectRunMode, supervised } from '../src/platform/run-mode.ts';

const dir = mkdtempSync(join(tmpdir(), 'dev-agent-config-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('.env 읽기', () => {
  test('주석·따옴표·빈 값·공백을 처리한다', () => {
    const file = join(dir, '.env');
    const lines = ['# 주석', '', 'ISSUE_URL=http://git.example  # 뒤 주석', 'QUOTED="a b"', 'EMPTY=', '  SPACED = v ', '# OFF=1', 'no-equals'];
    writeFileSync(file, lines.join('\n'), 'utf8');
    const m = readEnvFile(file);
    expect(m.get('ISSUE_URL')).toBe('http://git.example');
    expect(m.get('QUOTED')).toBe('a b');
    expect(m.get('EMPTY')).toBe('');
    expect(m.get('SPACED')).toBe('v');
    expect(m.has('OFF')).toBe(false);
    expect(readEnvFile(join(dir, 'missing')).size).toBe(0);
  });

  test('CRLF 줄바꿈과 값 안의 $ 를 그대로 읽는다', () => {
    const file = join(dir, 'crlf.env');
    writeFileSync(file, 'A=1\r\nB=pa$$word$HOME\r\n', 'utf8');
    const m = readEnvFile(file);
    expect(m.get('A')).toBe('1');
    expect(m.get('B')).toBe('pa$$word$HOME');
  });

  test('OS 환경변수가 .env 보다 앞서고, 비어 있으면 .env 를 쓴다', () => {
    const fileEnv = new Map([['K', 'file'], ['ONLY_FILE', 'f']]);
    expect(envValue({ K: 'os' }, fileEnv, 'K')).toBe('os');
    expect(envValue({ K: '  ' }, fileEnv, 'K')).toBe('file');
    expect(envValue({}, fileEnv, 'ONLY_FILE')).toBe('f');
    expect(envValue({}, fileEnv, 'NONE')).toBeUndefined();
  });

  test('쉼표 목록', () => {
    expect(splitCsv(' a , ,b ')).toEqual(['a', 'b']);
    expect(splitCsv('')).toEqual([]);
    expect(splitCsv(undefined)).toEqual([]);
  });
});

describe('설정', () => {
  test('아무 설정이 없어도 기본값으로 뜬다', () => {
    const c = loadConfig({}, new Map(), dir);
    expect(c.port).toBe(DEFAULT_PORT);
    expect(c.access.allowedOrigins).toEqual([]);
    expect(c.access.allowedHosts.size).toBe(0);
    expect(c.runMode).toBe('direct');
    expect(c.home).toBe(dir);
  });

  test('포트를 읽을 수 없으면 기본 포트', () => {
    expect(loadConfig({ ADMIN_PORT: '8778' }, new Map(), dir).port).toBe(8778);
    expect(loadConfig({ ADMIN_PORT: 'abc' }, new Map(), dir).port).toBe(DEFAULT_PORT);
    expect(loadConfig({ ADMIN_PORT: '70000' }, new Map(), dir).port).toBe(DEFAULT_PORT);
  });

  test('화면 폴더가 없으면 null', () => {
    expect(loadConfig({ DEV_AGENT_STATIC_DIR: join(dir, 'nope') }, new Map(), dir).staticDir).toBeNull();
    expect(loadConfig({ DEV_AGENT_STATIC_DIR: dir }, new Map(), dir).staticDir).toBe(dir);
  });
});

describe('실행 방식', () => {
  test('systemd 는 감시자가 있다', () => {
    const mode = detectRunMode({ DEV_AGENT_RUN_MODE: 'systemd' });
    expect(mode).toBe('systemd');
    expect(supervised(mode)).toBe(true);
  });

  test('기본은 direct, 감시자 없음', () => {
    expect(detectRunMode({})).toBe('direct');
    expect(supervised('direct')).toBe(false);
  });

  test('대소문자와 끝 공백(CRLF)을 알아본다', () => {
    expect(detectRunMode({ DEV_AGENT_RUN_MODE: 'SYSTEMD' })).toBe('systemd');
    expect(detectRunMode({ DEV_AGENT_RUN_MODE: 'systemd\r' })).toBe('systemd');
    expect(detectRunMode({ DEV_AGENT_RUN_MODE: ' systemd ' })).toBe('systemd');
  });

  test('없어진 실행 방식 변수와 모르는 값은 direct', () => {
    expect(detectRunMode({ DEV_AGENT_LAUNCHER: '1' })).toBe('direct');
    expect(detectRunMode({ DEV_AGENT_SUPERVISED: '1' })).toBe('direct');
    expect(detectRunMode({ DEV_AGENT_RUN_MODE: 'whatever' })).toBe('direct');
  });
});
