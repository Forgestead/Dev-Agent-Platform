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

/**
 * 자식 프로세스를 띄울 수 있는 글: Bun 의 spawn·셸(`Bun.$`, `from 'bun'` 의 spawn·$), `child_process`(따옴표·`node:`
 * 접두어·require·동적 import 무관), Claude Agent SDK(세션을 띄울 때 환경을 따로 주지 않으면 `process.env` 를 통째로 넘긴다).
 */
const SPAWNS =
  /\bBun\.(spawn(Sync)?|\$)|\bimport\s*\{[^}]*(\bspawn(Sync)?\b|\$)[^}]*\}\s*from\s*['"]bun['"]|['"](node:)?child_process['"]|claude-agent-sdk|\bspawnClaudeCodeProcess\b/;

/**
 * 자식 프로세스를 띄우는 파일은 환경을 cleanEnv 로 만들어야 한다 — 빠뜨리면 앱의 토큰이 세션으로 샌다.
 * 파일에 `cleanEnv` 가 있는지만 본다(호출마다 썼는지는 리뷰에서 본다).
 */
test('자식 프로세스를 띄우는 소스는 child-env 를 쓴다', () => {
  const root = resolve(import.meta.dir, '../src');
  const offenders: string[] = [];
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, 'utf8');
    if (SPAWNS.test(text) && !text.includes('cleanEnv')) {
      offenders.push(relative(root, file));
    }
  }
  expect(offenders).toEqual([]);
});

test('자식 프로세스를 띄우는 여러 표기를 알아본다', () => {
  const spawning = [
    'Bun.spawn(["git"])',
    'Bun.spawnSync(["git"])',
    'await Bun.$`ls`',
    "import { spawn } from 'bun';",
    'import { $, file } from "bun";',
    "import { execFile } from 'node:child_process';",
    'import { exec } from "child_process";',
    "const cp = require('child_process');",
    "await import('node:child_process')",
    "import { query } from '@anthropic-ai/claude-agent-sdk';",
    'spawnClaudeCodeProcess: (o) => run(o)',
  ];
  for (const text of spawning) {
    expect(SPAWNS.test(text), text).toBe(true);
  }
  for (const text of ["import { file } from 'bun';", 'Bun.serve({ port })', 'const spawned = 1;']) {
    expect(SPAWNS.test(text), text).toBe(false);
  }
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? sourceFiles(path) : e.name.endsWith('.ts') ? [path] : [];
  });
}
