import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { cleanEnv, isSecretKey, SECRET_KEYS } from '../src/platform/child-env.ts';

test('비밀 변수를 모두 지운다', () => {
  const env = Object.fromEntries(SECRET_KEYS.map((k) => [k, 'secret-value']));
  expect(cleanEnv(env)).toEqual({});
});

test('앱 설정의 비밀 키를 목록이 덮는다', () => {
  for (const key of ['DB_URL', 'DB_USERNAME', 'DB_PASSWORD', 'GITHUB_TOKEN', 'GITLAB_TOKEN', 'TELEGRAM_BOT_TOKEN']) {
    expect(SECRET_KEYS, key).toContain(key);
  }
});

test('대소문자 변형도 지우고 나머지는 남긴다', () => {
  const env = { TELEGRAM_BOT_TOKEN: '111111:fake', telegram_bot_token: 'x', Db_Password: 'p', TELEGRAM_CHAT_ID: '1', PATH: '/bin' };
  expect(cleanEnv(env)).toEqual({ TELEGRAM_CHAT_ID: '1', PATH: '/bin' });
});

test('자식이 정당하게 쓰는 토큰 변수는 지우지 않는다', () => {
  expect(isSecretKey('gitlab_token')).toBe(true);
  expect(isSecretKey('CLAUDE_CODE_OAUTH_TOKEN')).toBe(false);
  expect(isSecretKey('NPM_TOKEN')).toBe(false);
  expect(isSecretKey(null)).toBe(false);
});

test('원래 환경 객체는 바꾸지 않고, 값이 없는 항목은 뺀다', () => {
  const env = { GITHUB_TOKEN: 't', KEEP: '1', GONE: undefined };
  expect(cleanEnv(env)).toEqual({ KEEP: '1' });
  expect(env.GITHUB_TOKEN).toBe('t');
});

/** 자식 프로세스를 띄우는 파일은 환경을 cleanEnv 로 만들어야 한다 — 빠뜨리면 앱의 토큰이 세션으로 샌다. */
test('자식 프로세스를 띄우는 소스는 child-env 를 쓴다', () => {
  const root = resolve(import.meta.dir, '../src');
  const spawns = /\bBun\.spawn(Sync)?\b|from 'node:child_process'|\bspawnClaudeCodeProcess\b/;
  const offenders: string[] = [];
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, 'utf8');
    if (spawns.test(text) && !text.includes('cleanEnv')) {
      offenders.push(relative(root, file));
    }
  }
  expect(offenders).toEqual([]);
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? sourceFiles(path) : e.name.endsWith('.ts') ? [path] : [];
  });
}
