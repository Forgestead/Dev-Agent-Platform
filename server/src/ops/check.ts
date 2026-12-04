/**
 * 설치 점검 항목 하나의 모양(Java `Doctor.check` 가 만들던 맵과 같은 키). 화면(`admin.js` 의 `loadDoctor`)이 이 키를 그대로 읽는다.
 */

import type { Check, CheckStatus } from '../api/settings.ts';

export type { Check, CheckStatus } from '../api/settings.ts';

/** 항목을 만든다. `hint` 가 없거나 비면 키를 넣지 않는다(Java 와 같이 응답에 `hint: null` 이 나가지 않게). */
export function check(key: string, name: string, status: CheckStatus, detail: string, hint?: string | null): Check {
  return hint == null || hint === '' ? { key, name, status, detail } : { key, name, status, detail, hint };
}

/** ok(0) < warn(1) < fail(2) 중 가장 나쁜 값을 기억한다. */
export class Severity {
  #level = 0;

  warn(): void {
    this.#level = Math.max(this.#level, 1);
  }

  fail(): void {
    this.#level = 2;
  }

  get clean(): boolean {
    return this.#level === 0;
  }

  get status(): CheckStatus {
    return this.#level === 2 ? 'fail' : this.#level === 1 ? 'warn' : 'ok';
  }
}
