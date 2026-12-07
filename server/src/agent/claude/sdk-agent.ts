import { type Options, query as sdkQuery, type SpawnedProcess, type SpawnOptions } from '@anthropic-ai/claude-agent-sdk';
import { spawn as nodeSpawn } from 'node:child_process';
import { basename } from 'node:path';

import pkg from '../../../package.json' with { type: 'json' };
import type { AgentConfig } from '../../config/config.ts';
import type { EnvMap } from '../../config/env.ts';
import { log } from '../../log.ts';
import { cleanEnv } from '../../platform/child-env.ts';
import { emptyGhConfigDir } from '../../platform/credential-block.ts';
import { CallStats, type PortHealth, type TestResult } from '../../platform/port-health.ts';
import { killOrphansOf, killTree } from '../../platform/process-tree.ts';
import type { AgentSettings } from '../../setting/agent-settings.ts';
import { isLimitText, parseReset } from '../../usage/limit-text.ts';
import type { UsageSink } from '../../usage/usage-log.ts';
import {
  AgentError,
  AgentTimeoutError,
  type AskHandler,
  type CodingAgent,
  type Listener,
  type ReviewRequest,
  type ReviewRun,
  type RunInfo,
  type RunRequest,
  type RunResult,
  type Stage,
  tokensText,
  UsageLimitError,
} from '../coding-agent.ts';
import { findClaude } from './locator.ts';
import { probeVersion } from './probe.ts';
import { sessionEnv } from './session-env.ts';
import { parseResult, RunStream, type StreamMessage } from './stream.ts';
import { ASK_INTERNAL_TOOLS, allowList, askFreeNames, disallowedTools, permissionMode, skillStageKey, stageNote } from './tools.ts';

/**
 * Claude Agent SDK 로 만든 코딩 에이전트. 세션은 **사용자가 설치한 Claude Code** 를 띄워 돌린다
 * (실행 파일을 내장하지 않는다 — 내장하면 배포 파일이 456MB 가 된다). 인증은 그 Claude Code 의 것을 그대로 쓴다:
 * 구독 로그인이 기본이고, 환경에 `ANTHROPIC_API_KEY` 가 있으면 그것으로도 돈다(환경에서 지우지 않는다).
 */

export const PROVIDER = 'claude-agent-sdk';

/** 고른 모델을 쓸 수 없을 때 대신 실행할 모델. */
export const FALLBACK_MODEL = 'opus';

/** 함께 설치한 SDK 버전(`package.json` 에 정확한 번호로 고정한다). */
export const SDK_VERSION: string = pkg.dependencies['@anthropic-ai/claude-agent-sdk'];

/**
 * 이 SDK 가 짝으로 삼는 Claude Code 버전. SDK 0.3.N 은 Claude Code 2.1.N 에 맞춰 나온다(SDK 문서).
 * 설치 점검이 사용자의 Claude Code 가 이보다 낮은지 볼 때 쓴다. 번호 체계가 바뀌어 읽을 수 없으면 null.
 */
export function expectedClaudeCodeVersion(sdkVersion: string = SDK_VERSION): string | null {
  const m = /^0\.3\.(\d+)$/.exec(sdkVersion);
  return m === null ? null : `2.1.${m[1]}`;
}

/** 실을 사용자 정의 MCP 서버(MCP 기능을 옮길 때 채운다). */
export interface McpSelection {
  /** 서버 이름 → 설정(stdio·http·sse). 비밀값은 `${ENV}` 자리표시자로 두고 값은 `env` 로만 준다. */
  readonly servers: Readonly<Record<string, unknown>>;
  /** 허용 목록에 넣을 도구 이름(`mcp__서버__도구` 또는 `mcp__서버`). */
  readonly tools: readonly string[];
  /** 자식 환경에 넣을 값. */
  readonly env: Readonly<Record<string, string>>;
  /** 시스템 프롬프트에 붙일 안내. */
  readonly usageHint: string;
}

/** SDK `query` 중 엔진이 쓰는 부분. */
export interface QueryHandle extends AsyncIterable<unknown> {
  interrupt?: () => Promise<unknown>;
}
export type QueryFn = (params: { prompt: string; options: Options }) => QueryHandle;
export type SpawnFn = (options: SpawnOptions) => SpawnedProcess & { readonly pid?: number; readonly stderr?: NodeJS.ReadableStream | null };

export interface Timing {
  /** 상한을 확인하는 간격. */
  readonly tickMs: number;
  /** 사용자 중단: 부드럽게 멈추기를 기다리는 시간. 지나면 강제 종료한다. */
  readonly killGraceMs: number;
  /** 강제 종료 뒤 스트림이 끝나기를 기다리는 시간. 지나면 기다리지 않고 끝낸다. */
  readonly stopGraceMs: number;
  /** 결과를 받은 뒤 프로세스가 스스로 끝나기를 기다리는 시간. 지나면 강제 종료한다(결과는 그대로 쓴다). */
  readonly resultGraceMs: number;
}

const DEFAULT_TIMING: Timing = { tickMs: 1000, killGraceMs: 5000, stopGraceMs: 10_000, resultGraceMs: 30_000 };

export interface ClaudeAgentDeps {
  readonly config: AgentConfig;
  readonly settings: AgentSettings;
  readonly usage: UsageSink;
  /** 화면 포트(세션 환경의 `DEV_AGENT_PORT`). */
  readonly port: number;
  /** 단계에 맞는 스킬 안내(스킬 기능을 옮길 때 붙인다). */
  readonly skillNote?: (stageKey: string, extraNames: readonly string[]) => string;
  /** 실을 MCP 서버. `picked` 가 null 이면 에이전트 설정대로, 목록이면 그 서버만(MCP 기능을 옮길 때 붙인다). */
  readonly mcpFor?: (picked: readonly string[] | null) => McpSelection | null;
  // 아래는 시험에서 바꿔 끼운다
  readonly query?: QueryFn;
  readonly spawn?: SpawnFn;
  readonly now?: () => number;
  readonly osEnv?: EnvMap;
  readonly executable?: () => string;
  readonly timing?: Partial<Timing>;
  readonly killTree?: (pid: number) => Promise<void>;
  readonly killOrphansOf?: (pid: number, startedAt: number) => Promise<unknown>;
}

/** 실행 한 건(대체 실행까지 포함)의 상태. */
interface ActiveRun {
  killed: boolean;
  info: RunInfo | null;
  /** 지금 도는 프로세스를 멈춘다. 프로세스가 없을 때는 null. */
  stop: (() => void) | null;
}

interface ChildState {
  pid: number | undefined;
  spawned: boolean;
  /** 띄운 시각(실제 시계 — OS 가 적는 프로세스 생성 시각과 견준다). */
  spawnedAt: number;
  stderr: string;
  exited: boolean;
  exitCode: number | null;
  signal: string | null;
  onExit: (() => void) | null;
}

const STDERR_KEEP = 16_000;
const MCP_NOTE = '\nMCP 도구는 원인 확인·재현·검증에만 쓰고, 조회 실패가 작업을 막지 않게 하세요.';

export class ClaudeSdkAgent implements CodingAgent {
  readonly provider = PROVIDER;
  readonly #deps: ClaudeAgentDeps;
  readonly #query: QueryFn;
  readonly #spawn: SpawnFn;
  readonly #now: () => number;
  readonly #timing: Timing;
  readonly #stats: CallStats;
  readonly #active = new Map<string, ActiveRun>();
  #cliVersion: string | null = null;

  constructor(deps: ClaudeAgentDeps) {
    this.#deps = deps;
    this.#query = deps.query ?? (sdkQuery as QueryFn);
    this.#spawn = deps.spawn ?? defaultSpawn;
    this.#now = deps.now ?? Date.now;
    this.#timing = { ...DEFAULT_TIMING, ...deps.timing };
    this.#stats = new CallStats(this.#now);
  }

  // ── 포트 ─────────────────────────────

  health(): PortHealth {
    const running = this.#active.size;
    const summary = running > 0 ? `세션 ${running}개 실행 중` : this.#stats.everCalled() ? '대기(최근 실행 정상)' : '대기(아직 실행 없음)';
    const health = this.#stats.health(PROVIDER, 'ok', summary);
    const details: Record<string, unknown> = { ...health.details, cli: this.#executable(), running, sdk: SDK_VERSION };
    if (this.#cliVersion !== null) {
      details.cliVersion = this.#cliVersion;
    }
    return { ...health, details };
  }

  selfTest(): Promise<TestResult> {
    return probeVersion(this.#executable());
  }

  kill(sessionId: string): boolean {
    const run = this.#active.get(sessionId);
    if (run === undefined) {
      return false;
    }
    // 프로세스가 뜨기 전이면 표시만 해 둔다 — 실행이 시작할 때 보고 멈춘다
    run.killed = true;
    run.stop?.();
    return true;
  }

  runInfo(sessionId: string | null): RunInfo | null {
    return sessionId === null ? null : (this.#active.get(sessionId)?.info ?? null);
  }

  /** PR 리뷰 — 3.6.0 에서 채운다(`agent/claude/review.ts`). */
  async review(_request: ReviewRequest): Promise<ReviewRun> {
    throw new AgentError('claude(agent) 리뷰 미구현');
  }

  async reviewSupport(): Promise<boolean | null> {
    return null;
  }

  async run(request: RunRequest): Promise<RunResult> {
    if (this.#active.has(request.sessionId)) {
      throw new AgentError('claude(agent) 실행 실패: 같은 세션의 실행이 아직 끝나지 않았습니다.');
    }
    const run: ActiveRun = { killed: false, info: null, stop: null };
    this.#active.set(request.sessionId, run);
    const started = this.#now();
    try {
      const result = await this.#withFallback(request, run);
      // 사용자가 끊은 실행은 성공도 실패도 아니다
      if (!run.killed) {
        if (result.error) {
          this.#stats.error(new AgentError(result.text.slice(0, 200)));
        } else {
          this.#stats.ok(this.#now() - started);
        }
      }
      return result;
    } catch (e) {
      // 사용자 중단과 사용량 한도는 연동의 "실패"가 아니다
      if (!run.killed && !(e instanceof UsageLimitError)) {
        this.#stats.error(e);
      }
      throw e;
    } finally {
      this.#active.delete(request.sessionId);
    }
  }

  // ── 실행 ─────────────────────────────

  /** 단계의 모델로 실행하고, 그 모델을 쓸 수 없으면 같은 세션을 이어 대체 모델로 한 번 더 실행한다. */
  async #withFallback(request: RunRequest, run: ActiveRun): Promise<RunResult> {
    const stage = request.stage ?? 'ANALYZE';
    const models = this.#deps.settings.models();
    let model = stage === 'VERIFY' ? models.verifyModel : stage === 'ANALYZE' ? models.designModel : models.devModel;
    let effort = stage === 'VERIFY' ? models.verifyEffort : stage === 'ANALYZE' ? models.designEffort : models.devEffort;
    const overrides = request.overrides ?? null;
    if (!blank(overrides?.model)) {
      model = overrides!.model!.trim();
    }
    if (!blank(overrides?.effort)) {
      effort = overrides!.effort!.trim();
    }

    const first = await this.#runOnce(request, run, stage, request.resume, model, effort);
    const unavailable = first.modelMissing || isModelUnavailable(first.result.text);
    if (!first.result.error || !unavailable || model.toLowerCase() === FALLBACK_MODEL) {
      return first.result;
    }
    emit(request.listener, 'ERROR', `⚠ 모델 '${model}' 사용 불가(권한 없음 또는 미지원) → '${FALLBACK_MODEL}' 로 대체 실행`, first.result.text);
    // 거부된 실행도 세션 파일은 만든다. 같은 id 로 새로 시작하면 "already in use" 로 거부되므로 이어서 실행한다(실측)
    return (await this.#runOnce(request, run, stage, true, FALLBACK_MODEL, effort)).result;
  }

  async #runOnce(
    request: RunRequest,
    run: ActiveRun,
    stage: Stage,
    resume: boolean,
    model: string,
    effort: string,
  ): Promise<{ result: RunResult; modelMissing: boolean }> {
    if (run.killed) {
      throw new AgentError('claude(agent) 실패 (exit=중단): 시작하기 전에 중단을 요청받았습니다.');
    }
    const { config, settings } = this.#deps;
    const overrides = request.overrides ?? null;
    const source = blank(overrides?.source) ? 'agent' : overrides!.source!.trim();
    const maintain = source === 'maintain';
    const access = overrides?.access ?? null;
    const permission = access?.permission ?? null;
    const ask = permission?.mode === 'ask' ? permission.decide : null;

    const timeoutMs = positive(overrides?.timeoutMs) ?? stageTimeout(config, stage);
    const maxTurns = positive(overrides?.maxTurns) ?? (stage === 'FIX' && config.fixMaxTurns > 0 ? config.fixMaxTurns : config.maxTurns);
    const idleMs = config.idleTimeoutMs;
    const teams = settings.teams();
    // 플랫폼 관리 세션에는 사용자 MCP 를 싣지 않는다
    const mcp = maintain ? null : (this.#deps.mcpFor?.(access?.mcpServers ?? null) ?? null);
    const system = [
      (request.systemAppend ?? '').trim(),
      this.#deps.skillNote?.(skillStageKey(stage, source), access?.skills ?? []) ?? '',
      stageNote(stage),
      mcp === null ? '' : mcp.usageHint + (source === 'workspace' ? '' : MCP_NOTE),
    ]
      .filter((part) => part.trim() !== '')
      .join('\n\n');

    const started = this.#now();
    const stream = new RunStream(request.cwd, request.listener ?? null, this.#now, (info) => this.#deps.usage.notePlan(info));
    const controller = new AbortController();
    const child: ChildState = { pid: undefined, spawned: false, spawnedAt: 0, stderr: '', exited: false, exitCode: null, signal: null, onExit: null };

    const options: Options = {
      cwd: request.cwd,
      pathToClaudeCodeExecutable: this.#executable(),
      // 비밀 변수를 지운 환경에 앱이 일부러 주는 값만 얹는다. `env` 를 주지 않으면 SDK 가 process.env 를 통째로 넘긴다
      env: sessionEnv(cleanEnv(this.#deps.osEnv ?? process.env), {
        mcpEnv: mcp?.env,
        port: this.#deps.port,
        teams,
        timeoutMs,
        // 이슈 에이전트·질의 세션은 사용자의 git·gh 인증을 끊는다(작업 공간·플랫폼 관리는 사용자의 도구를 그대로 쓴다)
        blockCredentials: maintain || source === 'workspace' ? null : emptyGhConfigDir(),
      }),
      abortController: controller,
      spawnClaudeCodeProcess: (spawnOptions) => this.#track(child, Date.now(), this.#spawn(spawnOptions)),
      // 사용자·프로젝트의 MCP 설정과 claude.ai 커넥터를 싣지 않는다(주는 서버만)
      strictMcpConfig: true,
      // 네이티브 스킬·슬래시 명령을 끈다(스킬은 플랫폼 스킬로 싣는다)
      extraArgs: { 'disable-slash-commands': null },
      disallowedTools: disallowedTools(stage, maintain, settings.subagents(), teams),
      allowedTools: allowList(request.allowedTools, mcp?.tools, ask !== null),
      permissionMode: permissionMode(permission, stage, maintain),
      // snapshot: false — 이어 쓴 세션에도 지금의 덧붙임(스킬·MCP 안내)이 반영된다. 기본값이면 처음 것을 계속 쓴다(실측)
      systemPrompt: { type: 'preset', preset: 'claude_code', snapshot: false, ...(system === '' ? {} : { append: system }) },
      ...(resume ? { resume: request.sessionId } : { sessionId: request.sessionId }),
    };
    if (!blank(model)) {
      options.model = model;
    }
    if (!blank(effort)) {
      options.effort = effort as Options['effort'];
    }
    if (maxTurns > 0) {
      options.maxTurns = maxTurns;
    }
    if (mcp !== null) {
      options.mcpServers = mcp.servers as Options['mcpServers'];
    }
    if (permission?.mode === 'bypass') {
      options.allowDangerouslySkipPermissions = true;
    }
    if (ask !== null) {
      this.#gateWithAsk(options, askFreeNames(request.allowedTools), ask, stream);
    }

    // ── 멈추기: 상한 초과와 강제 중단은 프로세스 트리를 죽이고, 사용자 중단은 먼저 부드럽게 멈춘다
    let stopped: { readonly kind: 'timeout' } | { readonly kind: 'idle'; readonly idleMs: number } | null = null;
    let forced = false;
    let finished = false;
    let handle: QueryHandle | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const abandoned = Promise.withResolvers<void>();
    const forceStop = async (): Promise<void> => {
      if (forced || finished) {
        return;
      }
      forced = true;
      if (child.pid !== undefined && !child.exited) {
        // 세션이 띄운 명령까지 죽인다(목록은 세션을 죽이기 전에 뜬다)
        await (this.#deps.killTree ?? killTree)(child.pid);
      }
      if (finished) {
        return; // 목록을 뜨는 사이에 실행이 끝났다 — 정리는 끝낸 쪽이 했다
      }
      controller.abort();
      timers.push(setTimeout(() => abandoned.resolve(), this.#timing.stopGraceMs));
    };
    run.stop = () => {
      const interrupt = handle?.interrupt?.bind(handle);
      if (interrupt === undefined || !child.spawned) {
        void forceStop();
        return;
      }
      // 끼어들기로 멈추면 그때까지의 토큰 수가 든 결과가 온다. 제때 안 끝나면 강제 종료
      interrupt().catch(() => undefined);
      timers.push(setTimeout(() => void forceStop(), this.#timing.killGraceMs));
    };
    const deadline = started + timeoutMs;
    const watchdog = setInterval(() => {
      if (stopped !== null || forced || finished) {
        return;
      }
      const at = this.#now();
      if (stream.resultAt !== null) {
        // 결과를 이미 받았다. 상한을 더 세지 않고, 프로세스가 끝나지 않으면(종료 훅·남은 백그라운드 작업) 정리만 한다
        if (at - stream.resultAt >= this.#timing.resultGraceMs) {
          void forceStop();
        }
        return;
      }
      const idle = at - stream.lastActivityAt;
      if (at >= deadline) {
        stopped = { kind: 'timeout' };
      } else if (idleMs > 0 && stream.waiting === 0 && idle >= idleMs) {
        // 사용자의 답을 기다리는 동안은 출력이 없는 것이 정상이다
        stopped = { kind: 'idle', idleMs: idle };
      }
      if (stopped !== null) {
        void forceStop();
      }
    }, this.#timing.tickMs);
    run.info = { model, effort, stage, startedAt: started };

    let streamError: unknown = null;
    try {
      const consume = (async () => {
        try {
          handle = this.#query({ prompt: request.prompt, options });
          for await (const message of handle) {
            stream.handle(message as StreamMessage);
          }
        } catch (e) {
          streamError = e;
        }
      })();
      await Promise.race([consume, abandoned.promise]);
      // 스트림이 끝난 직후에는 종료 코드가 아직 안 왔을 수 있다
      await exitOf(child, 2000);
    } finally {
      finished = true;
      clearInterval(watchdog);
      timers.forEach(clearTimeout);
      run.stop = null;
      run.info = null;
      if (stream.cliVersion !== null) {
        this.#cliVersion = stream.cliVersion;
      }
      if (child.pid !== undefined) {
        // 끝난 뒤에도 남은 자손(빌드·node)이 작업 폴더의 파일을 잡지 않게
        await (child.exited ? (this.#deps.killOrphansOf ?? killOrphansOf)(child.pid, child.spawnedAt) : (this.#deps.killTree ?? killTree)(child.pid));
      }
    }

    const elapsed = this.#now() - started;
    const raw = stream.result;
    if (raw === null) {
      // 상한 오류는 결과가 없을 때만이다 — 결과가 왔으면 끝난 작업이니 결과와 토큰 기록을 살린다
      const timedOut = stopped as { kind: 'timeout' } | { kind: 'idle'; idleMs: number } | null;
      if (timedOut?.kind === 'timeout') {
        throw new AgentTimeoutError(false, timeoutMs, stream.toolCalls, elapsed);
      }
      if (timedOut?.kind === 'idle') {
        throw new AgentTimeoutError(true, timedOut.idleMs, stream.toolCalls, elapsed);
      }
      throw failure(child, streamError, stream.lastMessage);
    }
    if (isSessionMissing(raw, child.stderr)) {
      // 이어 쓸 세션이 없다. 부르는 쪽이 이 글(`no conversation found`)을 보고 새 세션으로 다시 실행한다 →
      // stderr 에 다른 글(훅 출력·경고)이 있어도 result 의 오류 글이 빠지지 않게 앞에 둔다
      throw failure(child, null, stream.lastMessage, errorsOf(raw));
    }

    const result = parseResult(raw, stream.toolCalls, elapsed);
    const limit = stream.sawLimit || isLimitText(result.text);
    const ref = basename(request.cwd);
    this.#deps.usage.record({
      source,
      stage,
      model,
      ref,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      cacheReadTokens: result.cacheReadTokens,
      cacheCreateTokens: result.cacheCreateTokens,
      limitHit: limit,
    });
    log.info(
      `claude(agent) 완료 cwd=${ref} resume=${resume} turns=${result.turns} tools=${result.toolCalls} ${tokensText(result)} ${elapsed}ms error=${result.error} limit=${limit}`,
    );
    if (limit && (result.error || result.text.trim() === '' || result.turns === 0)) {
      const text = stream.limitText ?? (result.text.trim() === '' ? 'Claude 구독 사용량 한도' : result.text);
      const until = this.#deps.usage.noteLimit(stream.limitUntil ?? parseReset(text, new Date(this.#now())), text);
      throw new UsageLimitError(text, until, stream.toolCalls);
    }
    return { result, modelMissing: stream.modelMissing };
  }

  /**
   * 「확인 후 실행」: 묻지 않는 도구(`free`)와 세션 안에서만 도는 도구(`ASK_INTERNAL_TOOLS`) 밖의 모든 호출을 `ask` 로 보낸다.
   *
   * 권한 방식만으로는 읽기 전용으로 분류된 셸 명령(`ls`·`cat`·`git log`)이 묻지 않고 돈다(실측) →
   * 훅이 그 호출들에도 "묻기"를 돌려줘 확인 콜백을 거치게 한다. 금지 목록은 그보다 먼저 적용된다.
   * 허용 목록은 비운다: 이름만 적은 허용 항목은 콜백보다 먼저 통과시킨다 — 그 도구들은 콜백에서 바로 허용한다.
   * 세션 안에서만 도는 도구는 훅이 손대지 않고 Claude Code 의 판단에 맡긴다(그래도 권한을 물어 오면 사용자에게 묻는다).
   */
  #gateWithAsk(options: Options, free: ReadonlySet<string>, ask: AskHandler, stream: RunStream): void {
    options.allowedTools = [];
    options.hooks = {
      PreToolUse: [
        {
          hooks: [
            async (input) => {
              const tool = (input as { tool_name?: unknown }).tool_name;
              if (typeof tool === 'string' && (free.has(tool) || ASK_INTERNAL_TOOLS.has(tool))) {
                return {};
              }
              return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: '실행 전 확인' } };
            },
          ],
        },
      ],
    };
    options.canUseTool = async (toolName, input, context) => {
      if (free.has(toolName)) {
        return { behavior: 'allow', updatedInput: input };
      }
      // 답을 기다리는 동안은 세션의 출력이 없다 → 무응답 감시를 쉬고, 답이 온 때부터 다시 잰다
      stream.waiting++;
      try {
        const decision = await ask(toolName, input, { signal: context.signal, toolUseId: context.toolUseID });
        if (decision.allow) {
          return { behavior: 'allow', updatedInput: input };
        }
        const reason = blank(decision.message) ? '사용자가 이 작업을 허용하지 않았습니다.' : `사용자가 허용하지 않았습니다: ${decision.message}`;
        return { behavior: 'deny', message: reason };
      } catch (e) {
        // 확인을 받지 못하면 실행하지 않는다
        return { behavior: 'deny', message: `확인을 받지 못해 실행하지 않았습니다: ${(e as Error).message}` };
      } finally {
        stream.waiting--;
        stream.touch();
      }
    };
  }

  #track(state: ChildState, spawnedAt: number, child: ReturnType<SpawnFn>): SpawnedProcess {
    state.spawned = true;
    state.spawnedAt = spawnedAt;
    state.pid = child.pid;
    child.stderr?.on('data', (chunk: unknown) => {
      const text = `${state.stderr}${String(chunk)}`;
      state.stderr = text.length > STDERR_KEEP ? text.slice(-STDERR_KEEP) : text;
    });
    child.on('exit', (code, signal) => {
      state.exited = true;
      state.exitCode = code;
      state.signal = signal;
      state.onExit?.();
    });
    // 띄우지 못했을 때(실행 파일 없음 등)의 오류는 SDK 가 스트림의 예외로 알린다. 받는 곳이 없으면 프로세스가 죽는다
    child.on('error', () => undefined);
    return child;
  }

  #executable(): string {
    return this.#deps.executable?.() ?? this.#deps.config.exeCommand ?? findClaude(this.#deps.config.cliCommand);
  }
}

function defaultSpawn(options: SpawnOptions): ReturnType<SpawnFn> {
  const child = nodeSpawn(options.command, options.args, {
    cwd: options.cwd,
    env: options.env,
    signal: options.signal,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stderr.setEncoding('utf8');
  return child;
}

function stageTimeout(config: AgentConfig, stage: Stage): number {
  if (stage === 'FIX' && config.fixTimeoutMs > 0) {
    return config.fixTimeoutMs;
  }
  if (stage === 'VERIFY' && config.reviewerTimeoutMs > 0) {
    return config.reviewerTimeoutMs;
  }
  return config.timeoutMs;
}

/** 결과 글이 "그 모델을 쓸 수 없다"는 뜻인지. */
export function isModelUnavailable(text: string): boolean {
  return text.includes('issue with the selected model') || text.includes('unrecognized_model');
}

function isSessionMissing(result: StreamMessage, stderr: string): boolean {
  return result.is_error === true && result.num_turns === 0 && /no conversation found/i.test(`${errorsOf(result)}\n${stderr}`);
}

function errorsOf(result: StreamMessage): string {
  return Array.isArray(result.errors) ? result.errors.filter((e) => typeof e === 'string').join(' / ') : '';
}

/**
 * 결과 없이 끝난 실행의 오류. 글의 틀(`claude(agent) 실패 (exit=N): <stderr> / 마지막 출력: …`)은 부르는 쪽이 본다.
 */
function failure(child: ChildState, streamError: unknown, lastMessage: string, resultErrors = ''): AgentError {
  const reason = streamError instanceof Error ? streamError.message : streamError == null ? '' : String(streamError);
  if (child.pid === undefined) {
    return new AgentError(`claude(agent) 실행 실패: ${reason || 'Claude Code 를 띄우지 못했습니다.'}`);
  }
  const stderr = child.stderr.trim();
  // result 가 알려 준 오류가 먼저다. stderr 가 같은 글을 담고 있으면 한 번만 싣는다
  const detail = resultErrors === '' ? stderr || reason : stderr === '' || stderr.includes(resultErrors) ? resultErrors : `${resultErrors} / ${stderr}`;
  const last = abbreviate(lastMessage, 400);
  if (child.exitCode === 0) {
    return new AgentError(`claude(agent) result 이벤트 없음: ${abbreviate(detail, 400)} / 마지막 출력: ${last}`);
  }
  const exit = child.exitCode ?? child.signal ?? '알 수 없음';
  return new AgentError(`claude(agent) 실패 (exit=${exit}): ${abbreviate(detail, 800)} / 마지막 출력: ${last}`);
}

/** 프로세스가 끝나기를 잠깐 기다린다(띄운 적이 없거나 이미 끝났으면 바로). */
function exitOf(child: ChildState, waitMs: number): Promise<void> {
  if (!child.spawned || child.pid === undefined || child.exited) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, waitMs);
    child.onExit = () => {
      clearTimeout(timer);
      resolve();
    };
  });
}

function emit(listener: Listener | null | undefined, kind: Parameters<Listener>[0], message: string, detail: string | null): void {
  try {
    listener?.(kind, message, detail);
  } catch {
    // 받는 쪽의 예외는 실행을 멈추지 않는다
  }
}

function blank(s: string | null | undefined): s is null | undefined | '' {
  return s == null || s.trim() === '';
}

function positive(n: number | null | undefined): number | null {
  return n != null && n > 0 ? n : null;
}

function abbreviate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
