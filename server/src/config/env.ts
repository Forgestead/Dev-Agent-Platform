import { existsSync, readFileSync, statSync } from 'node:fs';

import { log } from '../log.ts';

export type EnvMap = Record<string, string | undefined>;

/**
 * `.env` 의 `KEY=VALUE` 줄만 읽는다(양끝 따옴표와 뒤따르는 ` # 주석` 제거, 따옴표 안의 ` #` 은 값). 파일이 없으면 빈 맵.
 * Bun 의 자동 `.env` 읽기는 끈 채로 쓴다(값 안의 `$` 를 변수로 풀어 버린다) — 실행 스크립트의 `--no-env-file`,
 * 빌드의 `--no-compile-autoload-dotenv`.
 */
export function readEnvFile(file: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(file) || !statSync(file).isFile()) {
    return out;
  }
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    log.warn(`.env 를 읽지 못했습니다: ${(e as Error).message}`);
    return out;
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const eq = line.indexOf('=');
    if (line === '' || line.startsWith('#') || eq <= 0) {
      continue;
    }
    out.set(line.slice(0, eq).trim(), parseValue(line.slice(eq + 1).trim()));
  }
  return out;
}

/** 따옴표로 감싼 값(뒤에 ` # 주석`이 올 수 있다). 가장 짧게 닫히는 쪽을 고른다. */
const QUOTED = /^(["'])(.*?)\1(?:\s+#.*)?$/;

/**
 * 값 하나. 따옴표로 감싼 값은 안의 글을 그대로 둔다 — ` #` 이 든 비밀번호가 잘리지 않게
 * (Java `Bootstrap.readEnv` 는 주석부터 잘라 `"a #b"` 를 `"a` 로 읽는다).
 */
function parseValue(value: string): string {
  const quoted = QUOTED.exec(value);
  if (quoted !== null) {
    return quoted[2] ?? '';
  }
  // `KEY=   # 설명` 처럼 값 없이 주석만 있으면 빈 값이다(값은 앞뒤 공백을 떼고 들어오므로 ` #` 으로는 못 잡는다 —
  // 그대로 두면 주석 글이 값이 된다). `#` 으로 시작하는 진짜 값은 따옴표로 감싼다
  if (value.startsWith('#')) {
    return '';
  }
  const comment = value.indexOf(' #');
  return comment >= 0 ? value.slice(0, comment).trim() : value;
}

/** 설정값 하나: OS 환경변수가 비어 있지 않으면 그것, 아니면 `.env` 의 값. */
export function envValue(osEnv: EnvMap, fileEnv: ReadonlyMap<string, string>, key: string): string | undefined {
  const fromOs = osEnv[key];
  return isBlank(fromOs) ? fileEnv.get(key) : fromOs;
}

export function isBlank(s: string | null | undefined): s is null | undefined | '' {
  return s == null || s.trim() === '';
}

/** 쉼표로 나눈 목록(공백·빈 항목 제외). */
export function splitCsv(csv: string | null | undefined): string[] {
  if (isBlank(csv)) {
    return [];
  }
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}
