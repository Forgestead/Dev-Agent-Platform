import type { AskDecision } from '../agent/coding-agent.ts';

/** 화면에 보여 줄 대기 항목(Java `WorkspaceApprovals.Pending` 과 같은 이름 — `createdAt` 은 밀리초). */
export interface Pending {
  readonly id: number;
  readonly turnId: number;
  readonly tool: string;
  readonly summary: string;
  readonly detail: string;
  readonly createdAt: number;
}

interface Entry {
  readonly pending: Pending;
  readonly answer: (d: AskDecision) => void;
}

/** 한 차례에 동시에 기다릴 수 있는 확인 수. 병렬 도구 호출이 확인 창을 한꺼번에 띄우지 않게 묶는다. */
export const MAX_PENDING_PER_TURN = 4;

/**
 * 「확인 후 실행」 작업 공간의 확인 대기열(메모리). 세션이 파일 수정·명령 실행을 하려 하면 엔진이 차례의 `decide` 를 부르고,
 * 그 호출은 여기서 사용자가 화면(또는 메신저)에서 허용/거부할 때까지 기다린다.
 * - 차례마다 창구를 연다(`open`). 끝나면 `close` — 남은 대기는 거부로 풀린다.
 * - 「이번 요청 동안 계속 허용」은 도구 이름 단위로 그 차례가 끝날 때까지만 기억한다.
 * - 다시 띄우면 대기 중이던 확인은 사라진다(세션도 함께 끊기므로 문제없다).
 *
 * Java 판은 확인을 MCP 서버(`/mcp/approval/{token}`)로 받아 토큰으로 차례를 찾았다. 여기서는 엔진이 차례마다 준 콜백으로 부르므로
 * 토큰이 없다 — 세션이 확인 주소를 읽어 확인 요청을 스스로 만드는 길도 함께 없어졌다.
 */
export class WorkspaceApprovals {
  readonly #open = new Set<number>();
  readonly #waiting = new Map<number, Entry>();
  readonly #always = new Map<number, Set<string>>();
  readonly #now: () => number;

  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  /** 차례의 확인 창구를 연다. */
  open(turnId: number): void {
    this.#open.add(turnId);
  }

  /** 차례가 끝났다(또는 중단): 창구를 닫고 남은 대기는 거부로 닫는다. */
  close(turnId: number): void {
    this.#open.delete(turnId);
    this.#always.delete(turnId);
    for (const e of [...this.#waiting.values()]) {
      if (e.pending.turnId === turnId) {
        e.answer({ allow: false, message: '요청이 끝났습니다.' });
      }
    }
  }

  /**
   * 확인을 요청하고 답을 기다린다. 창구가 닫혔으면 거부. `timeoutMs` 안에 답이 없거나 `signal` 이 켜지면(실행이 끝남·중단) 거부.
   */
  wait(turnId: number, tool: string, summary: string, detail: string, timeoutMs: number, signal?: AbortSignal): Promise<AskDecision> {
    if (!this.#open.has(turnId)) {
      return Promise.resolve({ allow: false, message: '확인 창구가 닫혔습니다.' });
    }
    if (this.#always.get(turnId)?.has(tool) === true) {
      return Promise.resolve({ allow: true, message: null });
    }
    if (this.pending(turnId).length >= MAX_PENDING_PER_TURN) {
      return Promise.resolve({ allow: false, message: '확인을 기다리는 실행이 너무 많습니다. 하나씩 차례로 실행하세요.' });
    }
    if (signal?.aborted === true) {
      return Promise.resolve({ allow: false, message: '확인을 기다리다 중단되었습니다.' });
    }
    const id = this.#newId();
    return new Promise<AskDecision>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const onAbort = () => answer({ allow: false, message: '확인을 기다리다 중단되었습니다.' });
      const answer = (d: AskDecision) => {
        if (!this.#waiting.has(id)) {
          return; // 이미 답했다(한 번만)
        }
        this.#waiting.delete(id);
        if (timer !== null) {
          clearTimeout(timer);
        }
        signal?.removeEventListener('abort', onAbort);
        resolve(d);
      };
      this.#waiting.set(id, { pending: { id, turnId, tool, summary, detail, createdAt: this.#now() }, answer });
      // unref 하지 않는다: 답·차례 종료·중단 때 지우므로 프로세스를 오래 붙잡지 않고, Windows 의 Bun 은 unref 한 타이머만 남은
      // 기다림을 풀지 않았다(CI 실측: 시간 초과 시험이 30분 넘게 멈춤)
      timer = setTimeout(() => answer({ allow: false, message: '사용자가 답하지 않아 실행하지 않았습니다.' }), timeoutMs);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  /**
   * 사용자의 답을 전한다. `remember` 는 허용일 때 같은 도구를 이 차례가 끝날 때까지 다시 묻지 않는다(이미 줄 선 같은 도구도 함께 푼다).
   * 대기 항목이 있었으면 true.
   */
  decide(id: number, allow: boolean, remember: boolean, message: string | null | undefined): boolean {
    const e = this.#waiting.get(id);
    if (e === undefined) {
      return false;
    }
    const { turnId, tool } = e.pending;
    if (allow && remember) {
      let set = this.#always.get(turnId);
      if (set === undefined) {
        set = new Set();
        this.#always.set(turnId, set);
      }
      set.add(tool);
      for (const o of [...this.#waiting.values()]) {
        if (o !== e && o.pending.turnId === turnId && o.pending.tool === tool) {
          o.answer({ allow: true, message: null });
        }
      }
    }
    const m = (message ?? '').trim();
    e.answer({ allow, message: m === '' ? null : m });
    return true;
  }

  /** 이 차례에서 답을 기다리는 항목(오래된 것부터). */
  pending(turnId: number): Pending[] {
    return this.#all().filter((p) => p.turnId === turnId);
  }

  /** 가장 오래 기다린 확인. 없으면 null. */
  oldest(): Pending | null {
    return this.#all()[0] ?? null;
  }

  /** 주어진 차례들 가운데 가장 오래 기다린 확인(메신저의 「허용/거부」가 답할 대상 — 메신저로 시킨 차례만). 없으면 null. */
  oldestIn(turnIds: ReadonlySet<number>): Pending | null {
    return this.#all().find((p) => turnIds.has(p.turnId)) ?? null;
  }

  /** 답을 기다리는 차례 → 대기 수. */
  waitingTurns(): Map<number, number> {
    const m = new Map<number, number>();
    for (const p of this.#all()) {
      m.set(p.turnId, (m.get(p.turnId) ?? 0) + 1);
    }
    return m;
  }

  /** 오래된 순(같은 시각이면 넣은 순 — Map 은 넣은 순서를 지킨다). */
  #all(): Pending[] {
    return [...this.#waiting.values()].map((e) => e.pending).sort((a, b) => a.createdAt - b.createdAt);
  }

  /** 추측할 수 없는 id(1 ~ 2^52): 다른 프로세스가 번호를 세어 허용 요청을 흉내 내지 못하게. */
  #newId(): number {
    const a = new Uint32Array(2);
    for (;;) {
      crypto.getRandomValues(a);
      const id = (a[0]! & 0xfffff) * 2 ** 32 + a[1]!;
      if (id !== 0 && !this.#waiting.has(id)) {
        return id;
      }
    }
  }
}
