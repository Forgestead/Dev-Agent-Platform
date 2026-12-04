import type { Db } from '../db/database.ts';
import { claudeUsage } from '../db/schema.ts';
import { log } from '../log.ts';

/** 한도에 걸렸는데 리셋 시각을 알 수 없을 때 기다릴 시간. */
const UNKNOWN_RESET_MS = 30 * 60 * 1000;

export interface UsageEntry {
  /** 구분: agent · research · maintain · workspace */
  readonly source: string;
  readonly stage: string;
  readonly model: string | null;
  /** 작업 디렉터리의 폴더 이름. */
  readonly ref: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheCreateTokens: number;
  readonly limitHit: boolean;
}

export interface LimitState {
  readonly until: Date;
  readonly hitAt: Date;
  readonly text: string;
}

/** 화면에 내려 주는 한도 상태. */
export interface LimitInfo {
  readonly active: boolean;
  readonly until: string | null;
  readonly untilText: string | null;
  readonly lastHitAt: string | null;
  readonly message: string | null;
}

/** 엔진이 사용량을 알리는 곳. 엔진은 이 모양만 안다. */
export interface UsageSink {
  /** 실행 한 번의 토큰 수를 남긴다. 실패해도 예외를 던지지 않는다. */
  record(entry: UsageEntry): void;
  /** 한도에 걸렸음을 알린다. 리셋 시각을 모르면(null) 30분 뒤로 본다. 정한 시각을 돌려준다. */
  noteLimit(until: Date | null, text: string): Date;
  /** 실행마다 오는 구독 한도 정보(사용률·리셋 시각). */
  notePlan(info: Record<string, unknown>): void;
}

/**
 * 토큰 사용량 기록(`claude_usage`)과 한도 상태. 합계·배터리 표시 같은 조회는 사용량 기능을 옮길 때 더한다.
 */
export class UsageLog implements UsageSink {
  readonly #db: Db;
  readonly #now: () => number;
  #limit: LimitState | null = null;
  #plan: { readonly at: Date; readonly info: Record<string, unknown> } | null = null;

  constructor(db: Db, now: () => number = Date.now) {
    this.#db = db;
    this.#now = now;
  }

  record(entry: UsageEntry): void {
    try {
      this.#db
        .insert(claudeUsage)
        .values({
          at: new Date(this.#now()),
          source: entry.source,
          stage: entry.stage,
          model: entry.model == null || entry.model.trim() === '' ? 'default' : entry.model,
          ref: entry.ref,
          inputTokens: entry.inputTokens,
          outputTokens: entry.outputTokens,
          cacheRead: entry.cacheReadTokens,
          cacheCreate: entry.cacheCreateTokens,
          limitHit: entry.limitHit,
        })
        .run();
    } catch (e) {
      // 기록이 안 돼도 실행 결과는 살린다
      log.warn(`토큰 사용량을 기록하지 못했습니다: ${(e as Error).message}`);
    }
  }

  noteLimit(until: Date | null, text: string): Date {
    const now = this.#now();
    const at = until !== null && until.getTime() > now ? until : new Date(now + UNKNOWN_RESET_MS);
    this.#limit = { until: at, hitAt: new Date(now), text };
    log.warn(`Claude 사용량 한도에 걸렸습니다. ${at.toISOString()} 까지 새 실행을 미룹니다.`);
    return at;
  }

  notePlan(info: Record<string, unknown>): void {
    this.#plan = { at: new Date(this.#now()), info };
  }

  /** 한도에 걸려 아직 리셋 전인지. 새 실행을 미룰지는 부르는 쪽이 이것으로 정한다. */
  isLimited(): boolean {
    return this.#limit !== null && this.#limit.until.getTime() > this.#now();
  }

  /** 마지막으로 걸린 한도(리셋이 지났어도 남아 있다). */
  limit(): LimitState | null {
    return this.#limit;
  }

  /** 한도가 풀리는 시각을 이 PC 의 시간대로 `14:20`. 한도에 걸린 적이 없으면 null. */
  limitUntilText(): string | null {
    if (this.#limit === null) {
      return null;
    }
    const at = this.#limit.until;
    const two = (n: number) => String(n).padStart(2, '0');
    return `${two(at.getHours())}:${two(at.getMinutes())}`;
  }

  /** 화면에 내려 주는 한도 상태(에이전트 화면의 한도 띠·상단 배터리). */
  limitInfo(): LimitInfo {
    const limit = this.#limit;
    return {
      active: this.isLimited(),
      until: limit === null ? null : limit.until.toISOString(),
      untilText: this.limitUntilText(),
      lastHitAt: limit === null ? null : limit.hitAt.toISOString(),
      message: limit === null ? null : limit.text,
    };
  }

  /** 마지막으로 받은 구독 한도 정보. */
  plan(): { readonly at: Date; readonly info: Record<string, unknown> } | null {
    return this.#plan;
  }
}
