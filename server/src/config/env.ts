import { existsSync, readFileSync, statSync } from 'node:fs';

import { log } from '../log.ts';

export type EnvMap = Record<string, string | undefined>;

/**
 * `.env` 의 `KEY=VALUE` 줄만 읽는다(양끝 따옴표와 뒤따르는 ` # 주석` 제거). 파일이 없으면 빈 맵.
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
    let value = line.slice(eq + 1).trim();
    const comment = value.indexOf(' #');
    if (comment >= 0) {
      value = value.slice(0, comment).trim();
    }
    const quoted =
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")));
    if (quoted) {
      value = value.slice(1, -1);
    }
    out.set(line.slice(0, eq).trim(), value);
  }
  return out;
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
