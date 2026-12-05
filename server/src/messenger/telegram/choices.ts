import type { Choice } from '../port.ts';

/**
 * Telegram 선택지(버튼) 보조(Java `TelegramChoices`): `inline_keyboard`·`force_reply` 본문 조립과 「답장 입력 요청 글 id → 입력 id」
 * 연결표(02 §2.3, 06 §4.2 규칙 1·5). 어댑터가 따로 기억하는 것은 이 연결표 하나이고 메모리에만 둔다(다시 띄우면 사라진다).
 * 만료(10분) 판정은 하지 않는다 — 코어 등록부 몫. 24시간 지난 항목만 정리한다.
 * 버튼 글자·callback_data·답장 글·id 값을 로그에 남기지 않는다(이 파일은 로그를 쓰지 않는다 — 버린 버튼 수는 어댑터가 남긴다).
 */

/** 코어 등록부가 만드는 id 형식(16자) — callback_data 한도 64바이트 안쪽이다. */
export const ID_FORMAT = /^[A-Za-z0-9_-]{16}$/;
/** 연결표 상한(넘으면 오래된 것부터 버린다). */
export const MAX_INPUTS = 100;
/** 연결표 항목 보관 상한(밀리초) — 이보다 오래된 것은 정리한다. */
export const INPUT_KEEP_MS = 24 * 60 * 60 * 1000;
/** sendMessage 글자 수 한도(UTF-16 단위). */
export const MAX_MESSAGE = 4096;

export interface InlineButton {
  readonly text: string;
  readonly callback_data: string;
}

export interface Keyboard {
  /** 쓸 수 있는 버튼 줄(빈 줄 없음). 하나도 없으면 빈 목록. */
  readonly rows: InlineButton[][];
  /** id 형식이 틀려 뺀 버튼 수. */
  readonly skipped: number;
}

/** Choice 줄 → `inline_keyboard`. id 형식이 틀린 버튼은 빼고 빈 줄은 버린다. */
export function keyboard(rows: readonly (readonly (Choice | null | undefined)[] | null | undefined)[] | null | undefined): Keyboard {
  const out: InlineButton[][] = [];
  let skipped = 0;
  for (const row of rows ?? []) {
    const line: InlineButton[] = [];
    for (const c of row ?? []) {
      if (c == null || typeof c.id !== 'string' || !ID_FORMAT.test(c.id)) {
        skipped++;
        continue;
      }
      line.push({ text: c.label, callback_data: c.id });
    }
    if (line.length > 0) {
      out.push(line);
    }
  }
  return { rows: out, skipped };
}

export function inlineMarkup(rows: InlineButton[][]): Record<string, unknown> {
  return { inline_keyboard: rows };
}

export function forceReplyMarkup(): Record<string, unknown> {
  return { force_reply: true };
}

/** 4096자를 넘으면 잘라 한 글로 만든다(서로게이트 쌍은 자르지 않는다). */
export function fitOne(text: string): string {
  if (text.length <= MAX_MESSAGE) {
    return text;
  }
  const cut = isHighSurrogate(text.charCodeAt(MAX_MESSAGE - 1)) ? MAX_MESSAGE - 1 : MAX_MESSAGE;
  return text.slice(0, cut);
}

export function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

/** 요청 글 message_id → 입력 id 연결표(넣은 순서 유지 — Map 의 순서). */
export class InputLinks {
  readonly #inputs = new Map<string, { readonly inputId: string; readonly at: number }>();

  /** 요청 글에 입력 id 를 연결한다. 상한(100)을 넘으면 가장 오래된 것부터 버린다. */
  link(messageId: string, inputId: string, now: number): void {
    this.#prune(now);
    this.#inputs.delete(messageId);
    this.#inputs.set(messageId, { inputId, at: now });
    for (const key of this.#inputs.keys()) {
      if (this.#inputs.size <= MAX_INPUTS) {
        break;
      }
      this.#inputs.delete(key);
    }
  }

  /** 요청 글에 연결된 입력 id 를 꺼내면서 연결을 지운다(없으면 null). */
  take(messageId: string, now: number): string | null {
    this.#prune(now);
    const l = this.#inputs.get(messageId);
    this.#inputs.delete(messageId);
    return l === undefined ? null : l.inputId;
  }

  get size(): number {
    return this.#inputs.size;
  }

  #prune(now: number): void {
    for (const [key, l] of this.#inputs) {
      if (now - l.at > INPUT_KEEP_MS) {
        this.#inputs.delete(key);
      }
    }
  }
}
