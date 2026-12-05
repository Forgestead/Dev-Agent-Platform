/**
 * 구독 사용량 한도 안내 문구. 한도에 걸리면 Claude Code 는 오류가 아닌 글로 알린다(실측 문구:
 * `You've hit your session limit · resets 2:20pm (Asia/Seoul)`) — 구조화된 신호(한도 이벤트·어시스턴트 오류)를 못 받았을 때의 대비다.
 *
 * Java 판의 `rate limit(ed)` 는 뺐다: 대상 저장소가 rate limiter 를 다루기만 해도 걸려, 그 실행이 한도로 기록됐다.
 */
const LIMIT = /hit your (?:session|usage|weekly|daily) limit|usage limit reached|you(?:'ve| have) reached your .*limit|limit will reset/i;
const RESET = /resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i;
const ZONE = /\(([A-Za-z_]+\/[A-Za-z_]+)\)/;

export function isLimitText(text: string | null | undefined): boolean {
  return text != null && LIMIT.test(text);
}

/**
 * 문구의 리셋 시각(`resets 2:20pm (Asia/Seoul)`)을 읽는다. 시각이 없으면 null.
 * 시간대가 적혀 있지 않거나 모르는 이름이면 이 PC 의 시간대로 본다. 그 시각이 이미 지났으면 내일이다.
 */
export function parseReset(text: string | null | undefined, now: Date, defaultZone: string = systemZone()): Date | null {
  const m = text == null ? null : RESET.exec(text);
  if (m === null) {
    return null;
  }
  const hour = (Number(m[1]) % 12) + (m[3]!.toLowerCase() === 'pm' ? 12 : 0);
  const minute = m[2] === undefined ? 0 : Number(m[2]);
  if (minute > 59) {
    return null;
  }
  const named = ZONE.exec(text!)?.[1];
  const zone = named !== undefined && isZone(named) ? named : defaultZone;

  const today = wallClock(now, zone);
  // 그 시간대의 "오늘 그 시각"을 UTC 로 본 값에서 시간대 차이를 뺀다
  const offset = Date.UTC(today.year, today.month - 1, today.day, today.hour, today.minute, today.second) - floorSecond(now);
  let at = Date.UTC(today.year, today.month - 1, today.day, hour, minute, 0) - offset;
  if (at <= now.getTime()) {
    at += 24 * 60 * 60 * 1000;
  }
  return new Date(at);
}

function systemZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function isZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

function floorSecond(at: Date): number {
  return Math.floor(at.getTime() / 1000) * 1000;
}

function wallClock(at: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}
