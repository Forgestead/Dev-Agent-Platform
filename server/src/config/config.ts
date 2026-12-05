import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import pkg from '../../package.json' with { type: 'json' };
import { log } from '../log.ts';
import { detectRunMode, type RunMode } from '../platform/run-mode.ts';
import { type EnvMap, envValue, isBlank, splitCsv } from './env.ts';

export const DEFAULT_PORT = 8777;

/** 접근 제어 설정. 뜻은 `http/access-control.ts`. */
export interface AccessConfig {
  /** 루프백 외에 상태 변경 요청을 허용할 Origin(정확히 일치). */
  readonly allowedOrigins: readonly string[];
  /** 이 PC 외에 받아 줄 Host 이름(소문자, 포트 제외). 허용 Origin 의 호스트를 포함한다. */
  readonly allowedHosts: ReadonlySet<string>;
}

export interface AppConfig {
  /** 작업 디렉터리(홈): `.env`·DB·로그가 놓이는 곳. 실행한 현재 디렉터리다. */
  readonly home: string;
  readonly version: string;
  /** 화면 포트(`ADMIN_PORT`). 신뢰하는 루프백 Origin 도 이 값으로 정한다. */
  readonly port: number;
  readonly access: AccessConfig;
  readonly runMode: RunMode;
  /** 화면 정적 파일 폴더. 없으면 화면 없이 API 만 뜬다. */
  readonly staticDir: string | null;
}

/**
 * 전환 동안 화면은 Java 쪽 정적 파일을 그대로 쓴다(소스에서 실행할 때의 기본 위치).
 * 빌드한 실행 파일에서는 소스 경로가 가상 폴더(`/$bunfs/root`, Windows `B:\~BUN\root`)라 기본 위치가 없다 —
 * 그대로 풀면 `/src/main/resources/static` 같은 엉뚱한 절대 경로가 된다(실측).
 */
const SOURCE_STATIC_DIR = /\$bunfs|~BUN/.test(import.meta.dir)
  ? null
  : resolve(import.meta.dir, '../../../src/main/resources/static');

export function loadConfig(osEnv: EnvMap, fileEnv: ReadonlyMap<string, string>, home: string): AppConfig {
  const get = (key: string) => envValue(osEnv, fileEnv, key);
  return {
    home,
    version: pkg.version,
    port: parsePort(get('ADMIN_PORT')),
    access: accessConfig(get('ACCESS_ALLOWED_ORIGINS'), get('ACCESS_ALLOWED_HOSTS')),
    runMode: detectRunMode(osEnv),
    staticDir: staticDir(get('DEV_AGENT_STATIC_DIR')),
  };
}

export function accessConfig(originsCsv: string | undefined, hostsCsv: string | undefined): AccessConfig {
  const allowedOrigins = splitCsv(originsCsv);
  const hosts = new Set(splitCsv(hostsCsv).map((h) => h.toLowerCase()));
  for (const origin of allowedOrigins) {
    // 잘못 적은 Origin 은 Host 허용에 쓰지 않는다(Origin 확인에서는 그대로 정확히 일치 비교)
    const host = hostOf(origin);
    if (host !== null) {
      hosts.add(host);
    }
  }
  return { allowedOrigins, allowedHosts: hosts };
}

function hostOf(origin: string): string | null {
  try {
    const host = new URL(origin).hostname;
    return host === '' ? null : host.toLowerCase();
  } catch {
    return null;
  }
}

/** 포트는 십진 숫자 1~65535 만 받는다. 0(빈 포트)은 화면 주소가 기동마다 달라지므로 받지 않는다. */
function parsePort(value: string | undefined): number {
  if (isBlank(value)) {
    return DEFAULT_PORT;
  }
  const text = value.trim();
  const port = /^\d{1,5}$/.test(text) ? Number(text) : Number.NaN;
  if (!(port >= 1 && port <= 65535)) {
    log.warn(`ADMIN_PORT 값을 읽을 수 없어 기본 포트 ${DEFAULT_PORT} 을 씁니다.`);
    return DEFAULT_PORT;
  }
  return port;
}

function staticDir(configured: string | undefined): string | null {
  const dir = isBlank(configured) ? SOURCE_STATIC_DIR : resolve(configured.trim());
  return dir !== null && existsSync(dir) ? dir : null;
}
