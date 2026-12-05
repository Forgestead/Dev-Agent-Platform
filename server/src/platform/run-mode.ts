import type { EnvMap } from '../config/env.ts';

/** 실행 방식: systemd(서버) | direct(직접 실행). */
export type RunMode = 'systemd' | 'direct';

export const ENV_RUN_MODE = 'DEV_AGENT_RUN_MODE';

export function detectRunMode(env: EnvMap): RunMode {
  // EnvironmentFile 을 CRLF 로 만들었거나 대문자로 적어도 알아본다(못 알아보면 조용히 direct 가 되어 「재시작」이 거부된다)
  const value = env[ENV_RUN_MODE];
  return value != null && value.trim().toLowerCase() === 'systemd' ? 'systemd' : 'direct';
}

/** 앱이 종료 코드 10(재시작)으로 끝났을 때 다시 띄워 주는 감시자가 있는가. */
export function supervised(mode: RunMode): boolean {
  return mode !== 'direct';
}
