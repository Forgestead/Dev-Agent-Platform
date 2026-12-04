import { log } from '../log.ts';
import type { Notifications } from '../notify/notifications.ts';

/**
 * 오류 알림. 기능 코드는 이 모양만 안다.
 * 전달에 실패해도 예외를 던지지 않는다.
 */
export interface Alerts {
  alert(context: string, error: unknown): void;
}

export interface AlertOptions {
  /** 오류 알림 사이의 최소 간격(같은 오류가 반복될 때 쏟아지지 않게). */
  readonly cooldownMs?: number;
  readonly now?: () => number;
  /** 메신저의 자기 대화로도 보낸다(시스템 알림을 켰을 때). 메신저를 옮길 때 연결한다. */
  readonly sendSelf?: (text: string) => void;
}

const COOLDOWN_MS = 30 * 60 * 1000;

/** 오류를 알림함(시스템, err)에 남긴다. 쿨다운 안의 알림은 버린다. */
export class AlertService implements Alerts {
  readonly #notifications: Notifications;
  readonly #cooldownMs: number;
  readonly #now: () => number;
  readonly #sendSelf: ((text: string) => void) | null;
  #lastAlertMs: number | null = null;

  constructor(notifications: Notifications, options: AlertOptions = {}) {
    this.#notifications = notifications;
    this.#cooldownMs = options.cooldownMs ?? COOLDOWN_MS;
    this.#now = options.now ?? Date.now;
    this.#sendSelf = options.sendSelf ?? null;
  }

  alert(context: string, error: unknown): void {
    const now = this.#now();
    if (this.#lastAlertMs !== null && now - this.#lastAlertMs < this.#cooldownMs) {
      return;
    }
    this.#lastAlertMs = now;
    const detail = errorText(error);
    this.#notifications.add('system', 'err', `오류: ${context}`, detail, '/platform.html');
    if (this.#sendSelf === null) {
      return;
    }
    try {
      this.#sendSelf(`[봇 오류] ${context} — ${stamp(new Date(now))}\n${detail}`);
    } catch (e) {
      log.warn(`오류 알림 전달 실패(무시): ${(e as Error).message}`);
    }
  }
}

/** `이름: 메시지`(Java 의 `String.valueOf(예외)` 와 같은 모양). */
export function errorText(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return String(error);
}

/** 이 PC 의 시간대로 `2026-11-16 14:20:05`. */
function stamp(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
}
