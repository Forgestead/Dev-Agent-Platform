import type { PortHealth, TestResult } from '../platform/port-health.ts';

/**
 * 코딩 에이전트 포트. 코어(이슈·질의·작업 공간·플랫폼 관리)는 이 파일의 타입만 의존하고,
 * 구현체(`agent/claude/`)를 직접 참조하지 않는다.
 */

/** 실행 단계. 모델·상한·편집 허용 여부가 단계마다 다르다. */
export type Stage = 'ANALYZE' | 'FIX' | 'VERIFY';

/** 엔진이 내는 활동 종류. `▶ 시작`·`■ 완료` 같은 글은 부르는 쪽이 낸다. */
export type ActivityKind = 'TOOL' | 'TOOL_RESULT' | 'TEXT' | 'ERROR';

/** 실행 중 활동을 받는다. 던진 예외는 무시된다(스트림 읽기를 멈추지 않는다). */
export type Listener = (kind: ActivityKind, message: string, detail: string | null) => void;

export interface AskDecision {
  readonly allow: boolean;
  /** 거부 사유. 세션에 그대로 전달된다. */
  readonly message?: string | null;
}

/**
 * 「확인 후 실행」에서 도구를 쓰기 전에 사용자에게 묻는다. 답이 올 때까지 실행이 멈춘다 —
 * 대기 상한(지금 40분, 무응답 상한보다 짧아야 한다)은 이 함수를 주는 쪽이 둔다. `signal` 은 실행이 끝나거나 중단되면 켜진다.
 */
export type AskHandler = (
  toolName: string,
  input: Record<string, unknown>,
  context: { readonly signal: AbortSignal; readonly toolUseId: string },
) => Promise<AskDecision>;

/**
 * 권한 방식. 없으면 구현체 기본(읽기 전용 단계는 허용 목록만, 수정 단계는 편집까지).
 * - `bypass`: 묻지 않고 전부 실행(금지 목록은 그대로 적용).
 * - `ask`: 허용 목록(이름만 적은 도구) 밖의 모든 호출을 `decide` 로 묻는다.
 */
export type Permission = { readonly mode: 'bypass' } | { readonly mode: 'ask'; readonly decide: AskHandler };

export interface Access {
  readonly permission?: Permission | null;
  /** 실을 사용자 정의 MCP 서버 이름. 없으면(null) 구현체 기본, 빈 목록이면 싣지 않는다. */
  readonly mcpServers?: readonly string[] | null;
  /** 단계와 무관하게 추가로 실을 스킬 이름. */
  readonly skills?: readonly string[];
}

export interface Overrides {
  /** 비었으면 단계 설정값. */
  readonly model?: string | null;
  readonly effort?: string | null;
  /** 0 보다 클 때만 단계 기본값을 대신한다. */
  readonly timeoutMs?: number;
  readonly maxTurns?: number;
  /** 사용량 기록 구분. 비면 `agent`. `maintain`·`workspace`·`research` 는 엔진 동작도 바꾼다. */
  readonly source?: string | null;
  readonly access?: Access | null;
}

export interface RunRequest {
  /** 세션의 작업 디렉터리(절대 경로). */
  readonly cwd: string;
  /** 부르는 쪽이 정한 UUID. `kill`·`runInfo` 가 이것으로 찾는다. */
  readonly sessionId: string;
  /** true 면 그 세션을 이어 쓰고, false 면 그 id 로 새 세션을 만든다. */
  readonly resume: boolean;
  /** 허용 도구(Claude Code 표기). */
  readonly allowedTools?: readonly string[] | null;
  /** 시스템 프롬프트에 덧붙일 글. */
  readonly systemAppend?: string | null;
  readonly prompt: string;
  readonly listener?: Listener | null;
  /** 기본 ANALYZE. */
  readonly stage?: Stage;
  readonly overrides?: Overrides | null;
}

export interface RunResult {
  readonly text: string;
  readonly sessionId: string | null;
  /** 오류로 끝났는지(턴 상한 포함). 예외가 아니라 결과로 온다. */
  readonly error: boolean;
  readonly costUsd: number;
  readonly turns: number;
  /** 스트림에서 센 도구 호출 수. */
  readonly toolCalls: number;
  /** 엔진이 잰 실행 시간. */
  readonly elapsedMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheCreateTokens: number;
}

export function inputTotal(r: RunResult): number {
  return r.inputTokens + r.cacheReadTokens + r.cacheCreateTokens;
}

/** 완료 이벤트에 넣는 토큰 글. **대시보드가 파싱하는 고정 형식**이다. */
export function tokensText(r: RunResult): string {
  return `토큰 in=${inputTotal(r)} out=${r.outputTokens}`;
}

export interface RunInfo {
  readonly model: string;
  readonly effort: string;
  readonly stage: Stage;
  readonly startedAt: number;
}

/** 엔진이 던지는 오류의 바탕. 메시지는 `claude(agent) …` 로 시작한다(부르는 쪽이 글자를 본다 — 예: `no conversation found`). */
export class AgentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgentError';
  }
}

/** 이어 쓸 세션이 없다는 엔진 오류인가(첫 실행이 Claude 에 닿기 전에 끝났거나 세션 파일이 정리됐다). */
export function isSessionMissing(e: unknown): boolean {
  return e instanceof AgentError && e.message.toLowerCase().includes('no conversation found');
}

/** 실행 시간 상한(`idle=false`) 또는 무응답 상한(`idle=true`, `limitMs` 는 그 순간 잰 무응답 시간)을 넘겨 중단했다. */
export class AgentTimeoutError extends AgentError {
  readonly idle: boolean;
  readonly limitMs: number;
  readonly toolCalls: number;
  readonly elapsedMs: number;

  constructor(idle: boolean, limitMs: number, toolCalls: number, elapsedMs: number) {
    super(
      idle
        ? `claude(agent) 무응답 ${minutes(limitMs)}분 — 멈춘 것으로 보고 중단 (도구 호출 ${toolCalls}회, 경과 ${minutes(elapsedMs)}분)`
        : `claude(agent) 타임아웃 (${minutes(limitMs)}분 상한, 도구 호출 ${toolCalls}회 후)`,
    );
    this.name = 'AgentTimeoutError';
    this.idle = idle;
    this.limitMs = limitMs;
    this.toolCalls = toolCalls;
    this.elapsedMs = elapsedMs;
  }
}

/** 구독 사용량 한도에 걸렸다. `until` 뒤에 다시 실행할 수 있다. */
export class UsageLimitError extends AgentError {
  readonly until: Date;
  readonly toolCalls: number;

  constructor(text: string, until: Date, toolCalls: number) {
    const head = text.length > 120 ? `${text.slice(0, 120)}…` : text;
    super(`Claude 사용량 한도 도달 (리셋 ${clock(until)}, 도구 호출 ${toolCalls}회 후): ${head}`);
    this.name = 'UsageLimitError';
    this.until = until;
    this.toolCalls = toolCalls;
  }
}

function minutes(ms: number): number {
  return Math.floor(ms / 60_000);
}

/** 이 PC 의 시간대로 `14:20`(초가 0 이 아니면 `14:20:37`). */
function clock(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const head = `${two(at.getHours())}:${two(at.getMinutes())}`;
  return at.getSeconds() === 0 ? head : `${head}:${two(at.getSeconds())}`;
}

export interface CodingAgent {
  /** 구현체 이름. */
  readonly provider: string;
  /** 즉시 응답(LLM·프로세스 호출 없음). */
  health(): PortHealth;
  /** 토큰을 쓰지 않는 확인. */
  selfTest(): Promise<TestResult>;
  /**
   * 한 번 실행하고 결과를 돌려준다. 턴 상한 같은 오류 종료는 `RunResult.error` 로 오고,
   * 상한 초과는 {@link AgentTimeoutError}, 사용량 한도는 {@link UsageLimitError}, 그 밖의 실패는 {@link AgentError} 로 던진다.
   */
  run(request: RunRequest): Promise<RunResult>;
  /** 그 세션의 실행을 끊는다. 실행이 접수돼 있지 않으면 false. */
  kill(sessionId: string): boolean;
  /** 지금 실행 중이면 그 정보, 아니면 null. */
  runInfo(sessionId: string | null): RunInfo | null;
}
