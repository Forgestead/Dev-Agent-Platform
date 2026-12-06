import { randomBytes } from 'node:crypto';

/**
 * 선택지(버튼) 등록부(Java `ChoiceRegistry` 와 같은 규칙). 코어가 만든 버튼 id 와 그 뜻(동작 종류 + 글 인자)을 메모리에만 둔다.
 * 메신저 중립 데이터만 다룬다 — 뜻의 해석·실행은 `command/` 가 한다.
 * - id: 무작위 12바이트 → base64url(패딩 없음) 16자. 겹치면 다시 만든다.
 * - 수명: 메뉴 30분 · 답장 입력 10분 · 확인 대기 72시간. 개수 상한 300(넘으면 만료 → 사용됨 → 가장 오래된 순으로 버린다).
 * - 한 번만 쓰는 항목은 `claim` 이 확인과 사용 표시를 한 번에 한다(동기 함수라 끼어들 수 없다).
 * - 저장하지 않는다: 재시작하면 모두 사라진다.
 */

// ---- 동작 종류(코어 내부 약속 — 어댑터는 모른다)
export const ASK_PROJECT = 'ask.project';
export const ISSUE_REPO = 'issue.repo';
export const ISSUE_PICK = 'issue.pick';
export const REMOVE_PICK = 'remove.pick';
export const REMOVE_CONFIRM = 'remove.confirm';
export const REMOVE_CANCEL = 'remove.cancel';
export const WAIT_APPROVE = 'wait.approve';
export const WAIT_DIFF = 'wait.diff';
export const WAIT_VERIFY = 'wait.verify';
export const WAIT_FEEDBACK = 'wait.feedback';
export const WAIT_ABORT = 'wait.abort';
export const WAIT_ABORT_CONFIRM = 'wait.abort.confirm';
export const WAIT_ABORT_CANCEL = 'wait.abort.cancel';
/** 병합 대기의 [병합] → 확인 한 번(중단과 같은 구조, §1-4). */
export const WAIT_MERGE = 'wait.merge';
export const WAIT_MERGE_CONFIRM = 'wait.merge.confirm';
export const WAIT_MERGE_CANCEL = 'wait.merge.cancel';
export const INPUT_ASK = 'input.ask';
export const INPUT_FEEDBACK = 'input.feedback';

// ---- 인자 이름
export const ARG_PROJECT = 'project';
export const ARG_NUMBER = 'number';
export const ARG_SESSION = 'session';
export const ARG_STATE = 'state';
export const ARG_GENERATION = 'generation';
export const ARG_REF = 'ref';
export const ARG_MESSAGE = 'message';
/** 병합 버튼: 보여 준 head(전체 SHA)·대상 브랜치 — 확인 글에 싣고, 확인 [병합]이 SHA 를 서비스에 넘겨 지금 head 와 비교한다(N1) */
export const ARG_SHA = 'sha';
export const ARG_BASE = 'base';

// ---- 수명·상한(설정으로 빼지 않는다)
export const MENU_TTL_MS = 30 * 60_000;
export const INPUT_TTL_MS = 10 * 60_000;
export const WAIT_TTL_MS = 72 * 3_600_000;
export const MAX_ENTRIES = 300;
const ID_BYTES = 12; // base64url 16자

export type ChoiceStatus = 'UNKNOWN' | 'EXPIRED' | 'USED' | 'VALID';

/** 등록된 선택지의 뜻. */
export interface ChoiceEntry {
  readonly id: string;
  readonly kind: string;
  readonly args: Readonly<Record<string, string>>;
  readonly expiresAt: number;
  readonly once: boolean;
}

/** 조회 결과. `entry` 는 UNKNOWN 이면 null. */
export interface Lookup {
  readonly status: ChoiceStatus;
  readonly entry: ChoiceEntry | null;
}

interface Slot {
  readonly entry: ChoiceEntry;
  /** 짝 버튼 묶음(없으면 null) */
  readonly group: string | null;
  used: boolean;
}

export class ChoiceRegistry {
  readonly #now: () => number;
  /** 넣은 순서(오래된 것이 앞). */
  readonly #slots = new Map<string, Slot>();

  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  /**
   * 새 선택지를 등록하고 id 를 돌려준다. `group` 이 있으면 같은 묶음의 항목 하나를 `claim` 할 때 묶음 전체가 사용 표시된다
   * ([빼기]/[취소]처럼 둘 중 하나만 처리돼야 하는 짝 버튼). 묶음 이름은 `newGroup()` 으로 받는다.
   */
  register(kind: string, args: Readonly<Record<string, string>>, ttlMs: number, once: boolean, group: string | null = null): string {
    let id = newId();
    while (this.#slots.has(id)) {
      id = newId();
    }
    this.#makeRoom();
    this.#slots.set(id, { entry: { id, kind, args: { ...args }, expiresAt: this.#now() + ttlMs, once }, group, used: false });
    return id;
  }

  /** 새 묶음 이름. */
  newGroup(): string {
    return newId();
  }

  /** 상한이면 만료된 것을 모두, 그래도 가득이면 사용 표시된 것, 그다음 가장 오래된 것 순으로 한 칸씩 비운다. */
  #makeRoom(): void {
    if (this.#slots.size < MAX_ENTRIES) {
      return;
    }
    const now = this.#now();
    for (const [id, s] of this.#slots) {
      if (now >= s.entry.expiresAt) {
        this.#slots.delete(id);
      }
    }
    while (this.#slots.size >= MAX_ENTRIES) {
      const used = [...this.#slots].find(([, s]) => s.used)?.[0];
      this.#slots.delete(used ?? this.#slots.keys().next().value!);
    }
  }

  /** 사용 표시 없이 조회(답장 입력이 `/` 명령인지 판단하기 전처럼 소모하면 안 될 때). */
  peek(id: string | null | undefined): Lookup {
    const slot = id == null ? undefined : this.#slots.get(id);
    if (slot === undefined) {
      return { status: 'UNKNOWN', entry: null };
    }
    return { status: this.#statusOf(slot), entry: slot.entry };
  }

  /** 조회하고, 한 번만 쓰는 항목이 유효하면 사용 표시를 한다(묶음이면 묶음 전체). */
  claim(id: string | null | undefined): Lookup {
    const found = this.peek(id);
    if (found.status === 'VALID' && found.entry!.once) {
      const slot = this.#slots.get(id!)!;
      slot.used = true;
      if (slot.group !== null) {
        for (const s of this.#slots.values()) {
          if (s.group === slot.group) {
            s.used = true;
          }
        }
      }
    }
    return found;
  }

  size(): number {
    return this.#slots.size;
  }

  #statusOf(slot: Slot): ChoiceStatus {
    if (this.#now() >= slot.entry.expiresAt) {
      return 'EXPIRED';
    }
    return slot.used ? 'USED' : 'VALID';
  }
}

function newId(): string {
  return randomBytes(ID_BYTES).toString('base64url');
}
