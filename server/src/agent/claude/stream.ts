import { isAbsolute, relative, sep } from 'node:path';

import { isLimitText } from '../../usage/limit-text.ts';
import { realPathOr } from '../../platform/real-path.ts';
import type { Listener, RunResult } from '../coding-agent.ts';

/**
 * Claude Code 가 내는 메시지 스트림을 읽어 활동 이벤트로 바꾸고, 결과·한도·모델 오류 신호를 모은다.
 * 이벤트의 글은 **화면 계약**이다(「서브 에이전트」 탭이 `Agent …` 시작 글과 `↳ Agent 완료 (…) · Ns` 를 짝짓는다).
 */

/** 스트림 메시지. SDK 타입에 묶지 않고 읽는 필드만 느슨하게 본다(버전마다 종류가 늘어난다). */
export type StreamMessage = Record<string, unknown> & { readonly type?: unknown };

export interface RateLimitInfo {
  readonly status?: string;
  /** 초 단위 epoch(실측). */
  readonly resetsAt?: number;
  readonly rateLimitType?: string;
  /** 추가 사용량으로 계속 쓰는 중(이때는 `status` 가 `rejected` 여도 실행이 이어진다 — SDK 타입 선언 기준, 실측 전). */
  readonly isUsingOverage?: boolean;
  readonly overageInUse?: boolean;
  readonly [key: string]: unknown;
}

const SUBAGENT_TOOLS = new Set(['Agent', 'Task']);
const PATH_TOOLS = new Set(['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

export class RunStream {
  /** 작업 디렉터리와 그 실제 경로(링크를 푼 것). Claude Code 는 실제 경로로 알려 준다(macOS 의 `/var` → `/private/var`). */
  readonly #roots: readonly string[];
  readonly #listener: Listener | null;
  readonly #now: () => number;
  readonly #onRateLimit: (info: RateLimitInfo) => void;
  readonly #toolNames = new Map<string, string>();
  readonly #subagentStart = new Map<string, number>();
  readonly #subagentDesc = new Map<string, string>();

  toolCalls = 0;
  /** 마지막 result 메시지. */
  result: StreamMessage | null = null;
  /** result 를 받은 시각. */
  resultAt: number | null = null;
  /** 마지막으로 메시지가 온 시각(무응답 감시 기준). */
  lastActivityAt: number;
  /** 사용자의 답을 기다리는 확인 수. 0 보다 크면 무응답 감시를 쉰다. */
  waiting = 0;
  /** 마지막 메시지(오류 글에 싣는다). */
  lastMessage = '';
  /** 한도 이벤트가 알려 준 리셋 시각. */
  limitUntil: Date | null = null;
  /** 본 실행의 모델을 쓸 수 없다는 신호(`model_not_found`). 서브 에이전트의 것은 세지 않는다. */
  modelMissing = false;
  /** 한도 이벤트가 거부를 알렸다(뒤에 허용이 오면 푼다). */
  #limitByEvent = false;
  /** 어시스턴트 오류 `rate_limit` 과 그 글. */
  #limitByError = false;
  #errorText: string | null = null;
  /** 마지막 글이 한도 안내 문구였다. 그 뒤로 실행이 이어지면 푼다 — 대상 코드를 설명하다 나온 문구였던 것이다. */
  #limitByText: string | null = null;
  /** 실행된 Claude Code 버전(init 메시지). */
  cliVersion: string | null = null;

  constructor(cwd: string, listener: Listener | null, now: () => number, onRateLimit: (info: RateLimitInfo) => void) {
    this.#roots = [...new Set([cwd, realPathOr(cwd)])];
    this.#listener = listener;
    this.#now = now;
    this.#onRateLimit = onRateLimit;
    this.lastActivityAt = now();
  }

  /** 한도 신호를 봤는지: 한도 이벤트의 거부, 어시스턴트 오류 `rate_limit`, 실행의 마지막 글인 한도 안내 문구. */
  get sawLimit(): boolean {
    return this.#limitByEvent || this.#limitByError || this.#limitByText !== null;
  }

  /** 구조화된 한도 신호만 봤는지(한도 이벤트의 거부·어시스턴트 오류 `rate_limit`). 글이 한도 문구와 닮았다는 것은 세지 않는다. */
  get sawLimitSignal(): boolean {
    return this.#limitByEvent || this.#limitByError;
  }

  /** 한도를 알린 글(없으면 null). */
  get limitText(): string | null {
    return this.#errorText ?? this.#limitByText;
  }

  /** 무응답 시계를 되돌린다(확인 대기를 시작하고 끝낼 때도 부른다). */
  touch(): void {
    this.lastActivityAt = this.#now();
  }

  /** 메시지 하나를 처리한다. 예외를 던지지 않는다 — 처리 중 오류가 스트림 읽기를 멈추면 안 된다. */
  handle(message: StreamMessage): void {
    this.touch();
    try {
      this.lastMessage = JSON.stringify(message) ?? '';
      this.#dispatch(message);
    } catch {
      // 모르는 모양의 메시지는 건너뛴다
    }
  }

  #dispatch(m: StreamMessage): void {
    switch (m.type) {
      case 'result':
        this.result = m;
        this.resultAt = this.#now();
        return;
      case 'assistant':
        this.#assistant(m);
        return;
      case 'user':
        for (const block of contentBlocks(m)) {
          if (block.type === 'tool_result') {
            this.#toolResult(block);
          }
        }
        return;
      case 'rate_limit_event':
        this.#rateLimit(m);
        return;
      case 'system':
        if (m.subtype === 'init' && typeof m.claude_code_version === 'string') {
          this.cliVersion = m.claude_code_version;
        }
        return;
      default:
    }
  }

  #assistant(m: StreamMessage): void {
    // 서브 에이전트 안에서 나온 메시지는 본 실행의 한도 문구·모델 오류로 보지 않는다
    const top = m.parent_tool_use_id == null;
    const texts: string[] = [];
    let limitText: string | null = null;
    let went = false;
    for (const block of contentBlocks(m)) {
      if (block.type === 'tool_use') {
        went = true;
        this.#toolUse(block);
      } else if (block.type === 'text') {
        const text = str(block.text).trim();
        if (text !== '') {
          texts.push(text);
          if (isLimitText(text)) {
            limitText = text;
          } else {
            went = true;
          }
          this.#emit('TEXT', abbreviate(text.replaceAll('\n', ' '), 160), text);
        }
      }
    }
    if (top) {
      if (limitText !== null) {
        this.#limitByText = limitText;
      } else if (went) {
        this.#limitByText = null;
      }
    }
    if (m.error === 'rate_limit') {
      this.#limitByError = true;
      this.#errorText ??= texts.join('\n') || null;
    } else if (m.error === 'model_not_found' && top) {
      this.modelMissing = true;
    }
  }

  #toolUse(block: Block): void {
    this.toolCalls++;
    const name = str(block.name) || 'tool';
    const id = str(block.id);
    const input = isRecord(block.input) ? block.input : {};
    this.#toolNames.set(id, name);
    if (SUBAGENT_TOOLS.has(name)) {
      this.#subagentStart.set(id, this.#now());
      this.#subagentDesc.set(id, str(input.description));
    }
    this.#emit('TOOL', describeTool(name, input, this.#roots), null);
  }

  #toolResult(block: Block): void {
    const id = str(block.tool_use_id);
    const name = this.#toolNames.get(id) ?? 'tool';
    const failed = block.is_error === true;
    const body = resultText(block.content);
    if (SUBAGENT_TOOLS.has(name)) {
      const started = this.#subagentStart.get(id);
      const seconds = started === undefined ? 0 : Math.floor((this.#now() - started) / 1000);
      const description = this.#subagentDesc.get(id) ?? '';
      this.#subagentStart.delete(id);
      this.#subagentDesc.delete(id);
      this.#emit('TOOL_RESULT', `${failed ? '⚠ ' : '↳ '}${name} 완료 (${description}) · ${seconds}s${failed ? ' · 오류' : ''}`, body);
    } else if (failed) {
      this.#emit('TOOL_RESULT', `⚠ ${name} 오류: ${abbreviate(firstLines(body, 2), 200)}`, body);
    } else if (name === 'Bash') {
      const head = firstLines(body, 3).trim();
      this.#emit('TOOL_RESULT', `↳ ${head === '' ? '(출력 없음)' : abbreviate(head, 200)}`, body);
    }
    // 오류가 아닌 Read·Edit·Grep 등의 결과는 이벤트를 내지 않는다
  }

  #rateLimit(m: StreamMessage): void {
    if (!isRecord(m.rate_limit_info)) {
      return;
    }
    const info = m.rate_limit_info as RateLimitInfo;
    // 추가 사용량으로 계속 쓰는 동안에는 거부로 와도 실행이 이어진다 — 한도로 보지 않는다
    const overage = info.isUsingOverage === true || info.overageInUse === true;
    if (info.status === 'rejected' && !overage) {
      this.#limitByEvent = true;
      if (typeof info.resetsAt === 'number' && info.resetsAt > 0) {
        this.limitUntil = new Date(epochMs(info.resetsAt));
      }
    } else {
      this.#limitByEvent = false;
      this.limitUntil = null;
    }
    this.#onRateLimit(info);
  }

  #emit(kind: Parameters<Listener>[0], message: string, detail: string | null): void {
    try {
      this.#listener?.(kind, message, detail);
    } catch {
      // 받는 쪽의 예외가 스트림 읽기를 멈추지 않는다
    }
  }
}

/** result 메시지를 결과로 옮긴다. `toolCalls`·`elapsedMs` 는 엔진이 센 값이다. */
export function parseResult(result: StreamMessage, toolCalls: number, elapsedMs: number): RunResult {
  const subtype = typeof result.subtype === 'string' ? result.subtype : 'success';
  const error = result.is_error === true || subtype !== 'success';
  let text = str(result.result).trim();
  if (text === '' && error) {
    // 오류로 끝난 result 에는 글 대신 errors 배열이 온다
    const errors = Array.isArray(result.errors) ? result.errors.map(str).filter((e) => e !== '') : [];
    text = `(오류) ${subtype} ${errors.join(' / ')}`.trim();
  }
  const usage = isRecord(result.usage) ? result.usage : {};
  return {
    text,
    sessionId: typeof result.session_id === 'string' ? result.session_id : null,
    error,
    costUsd: num(result.total_cost_usd),
    turns: num(result.num_turns),
    toolCalls,
    elapsedMs,
    inputTokens: num(usage.input_tokens),
    outputTokens: num(usage.output_tokens),
    cacheReadTokens: num(usage.cache_read_input_tokens),
    cacheCreateTokens: num(usage.cache_creation_input_tokens),
  };
}

/**
 * 토큰 수를 result 의 `modelUsage`(모델별 합 — 포크·서브 에이전트의 호출까지 든다) 합계로 바꾼다. 없으면 그대로.
 * result 의 `usage` 는 본 실행의 호출만 센다(SDK 문서: "MAIN AGENT LOOP ONLY") — PR 리뷰는 일의 거의 전부가 `/code-review` 의 포크 안에서
 * 돌아서, `usage` 로는 리뷰 한 번이 수백 토큰으로 적힌다(실측: usage 출력 258 · modelUsage 출력 984).
 */
export function withModelUsage(parsed: RunResult, result: StreamMessage): RunResult {
  if (!isRecord(result.modelUsage)) {
    return parsed;
  }
  const models = Object.values(result.modelUsage).filter(isRecord);
  if (models.length === 0) {
    return parsed;
  }
  const sum = (key: string) => models.reduce((total, m) => total + num(m[key]), 0);
  return {
    ...parsed,
    inputTokens: sum('inputTokens'),
    outputTokens: sum('outputTokens'),
    cacheReadTokens: sum('cacheReadInputTokens'),
    cacheCreateTokens: sum('cacheCreationInputTokens'),
  };
}

/** 도구 호출 한 줄 요약: `Read src/main/A.java`, `Bash gradlew test`, `Grep /pattern/ in src`. */
export function describeTool(name: string, input: Record<string, unknown>, cwd: string | readonly string[]): string {
  const optPath = str(input.path).trim() === '' ? '' : ` in ${rel(str(input.path), cwd)}`;
  let arg: string;
  if (PATH_TOOLS.has(name)) {
    arg = rel(str(input.file_path), cwd);
  } else if (name === 'Glob') {
    arg = str(input.pattern) + optPath;
  } else if (name === 'Grep') {
    arg = `/${str(input.pattern)}/${optPath}`;
  } else if (name === 'LS') {
    arg = rel(str(input.path), cwd);
  } else if (name === 'Bash') {
    arg = str(input.command);
  } else if (name === 'WebFetch' || name === 'WebSearch') {
    arg = str(input.url) || str(input.query);
  } else if (name === 'Task' || name === 'Agent') {
    arg = str(input.description);
  } else if (name === 'TodoWrite') {
    arg = '(할 일 목록 갱신)';
  } else {
    const json = JSON.stringify(input) ?? '';
    arg = json.length <= 2 ? '' : json;
  }
  return `${name} ${abbreviate(arg.replaceAll('\n', ' ').trim(), 220)}`.trim();
}

/** 작업 디렉터리 아래의 절대 경로는 상대 경로로, 그 밖에는 그대로(역슬래시만 `/` 로). */
function rel(path: string, cwd: string | readonly string[]): string {
  if (path !== '' && isAbsolute(path)) {
    for (const root of typeof cwd === 'string' ? [cwd] : cwd) {
      const r = relative(root, path);
      if (r !== '' && r !== '..' && !r.startsWith(`..${sep}`) && !isAbsolute(r)) {
        return r.replaceAll('\\', '/');
      }
    }
  }
  return path.replaceAll('\\', '/');
}

export function abbreviate(s: string | null | undefined, max: number): string {
  if (s == null) {
    return '';
  }
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

/** 앞 n줄을 ` | ` 로 잇는다. */
export function firstLines(s: string, n: number): string {
  return s
    .trim()
    .split('\n')
    .slice(0, n)
    .map((line) => line.trim())
    .join(' | ');
}

/** 도구 결과의 글: 문자열이면 그대로, 블록 배열이면 text 블록만 줄바꿈으로 잇는다(그림 등은 버린다). */
export function resultText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (!Array.isArray(content)) {
    return '';
  }
  let out = '';
  for (const block of content) {
    if (isRecord(block) && block.type === 'text') {
      out += `${str(block.text)}\n`;
    }
  }
  return out;
}

type Block = Record<string, unknown>;

function contentBlocks(m: StreamMessage): Block[] {
  const content = isRecord(m.message) ? m.message.content : null;
  return Array.isArray(content) ? content.filter(isRecord) : [];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** 초 단위로 온 시각을 밀리초로(이미 밀리초면 그대로). */
function epochMs(at: number): number {
  return at < 100_000_000_000 ? at * 1000 : at;
}
