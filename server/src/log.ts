import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * 한 줄 로그: 표준 출력에 `ISO 시각 수준 글` 한 줄을 내고, 파일 로그가 켜져 있으면 같은 줄을 파일에도 붙인다.
 * 파일에는 `log.*` 로 낸 줄이 간다(처리되지 않은 오류는 `main.ts` 가 받아 `log.error` 로 남긴다).
 *
 * 파일 로그는 `main.ts` 가 홈을 정한 뒤 `startFileLog(home)` 으로 켠다(`<홈>/logs/dev-agent.log`) — 시험처럼 `log` 만
 * 가져다 쓰는 곳은 파일을 만들지 않는다. 파일이 10MB 를 넘게 되면 `.1` … `.5` 로 밀어 두고 가장 오래된 것을 지운다.
 *
 * 줄마다 열고-붙이고-닫는다(손잡이를 쥐고 있지 않는다): Windows 에서는 열린 파일의 이름을 바꾸거나 지우지 못하므로,
 * 쥐고 있으면 돌려 쓰기와 `--check` 의 임시 홈 지우기가 막힌다. 로그는 많지 않아 줄마다 여는 값은 작다.
 *
 * 실패: 폴더를 만들거나 쓰다 실패하면 경고를 표준 출력에 한 번 내고 파일 로그만 끈다(앱은 멈추지 않는다).
 * 실행 중에 로그 폴더가 지워졌으면 다시 만들어 이어 쓴다.
 * 돌려 쓰다 실패하면(Windows 에서 다른 프로그램이 파일을 쥐고 있을 때) 끄지 않는다 — 경고를 한 번 내고 지금 파일에
 * 이어 쓰며 60초마다 다시 해 본다. 돌려 쓰기가 한 번 성공하면 다음 실패에 다시 경고한다.
 */

export const LOG_DIR = 'logs';
export const LOG_FILE = 'dev-agent.log';
/** 한 파일의 상한(바이트). 다음 줄을 붙이면 넘을 때 돌려 쓴다. */
export const LOG_MAX_BYTES = 10 * 1024 * 1024;
/** 남겨 두는 옛 파일 수(`.1` 이 가장 최근, `.5` 가 가장 오래된 것). */
export const LOG_KEEP = 5;
/** 돌려 쓰기가 실패한 뒤 다시 해 보기까지(밀리초). */
export const LOG_ROTATE_RETRY_MS = 60_000;

export interface FileLogOptions {
  maxBytes?: number;
  keep?: number;
  retryMs?: number;
  /** 지금 시각(밀리초, 단조 시계) — 시험이 바꾼다. */
  now?: () => number;
  /** 이름 바꾸기 — 시험이 실패를 끼워 넣는다. */
  rename?: (from: string, to: string) => void;
}

interface FileLog {
  path: string;
  maxBytes: number;
  keep: number;
  retryMs: number;
  now: () => number;
  rename: (from: string, to: string) => void;
  /** 지금 파일 크기(바이트) — 줄마다 stat 하지 않으려고 메모리에서 센다. 돌려 쓰기 전에는 실제 크기로 다시 본다. */
  size: number;
  /** 마지막으로 돌려 쓰기에 실패한 시각 — 그 뒤 `retryMs` 동안은 다시 해 보지 않는다. */
  rotateFailedAt: number | null;
  /** 이번 실패 구간에 경고를 이미 냈는가(돌려 쓰기가 성공하면 풀린다). */
  rotateWarned: boolean;
}

let file: FileLog | null = null;

/**
 * `<home>/logs/dev-agent.log` 에 로그를 남기기 시작한다. 파일이 이미 상한 이상이면 먼저 돌려 쓴다.
 * 켠 파일의 경로를 돌려주고, 켜지 못했으면(경고를 이미 냈다) null.
 */
export function startFileLog(home: string, options: FileLogOptions = {}): string | null {
  const dir = join(home, LOG_DIR);
  const target: FileLog = {
    path: join(dir, LOG_FILE),
    maxBytes: options.maxBytes ?? LOG_MAX_BYTES,
    keep: options.keep ?? LOG_KEEP,
    retryMs: options.retryMs ?? LOG_ROTATE_RETRY_MS,
    // 단조 시계 — 벽시계가 뒤로 가도(시각 맞추기) 다시 해 보기가 미뤄지지 않게
    now: options.now ?? (() => performance.now()),
    rename: options.rename ?? renameSync,
    size: 0,
    rotateFailedAt: null,
    rotateWarned: false,
  };
  let warning: string | null = null;
  try {
    mkdirSync(dir, { recursive: true });
    target.size = sizeOf(target.path);
    if (target.size >= target.maxBytes) {
      warning = tryRotate(target);
    }
  } catch (e) {
    disable(target.path, e);
    return null;
  }
  file = target;
  if (warning !== null) {
    line('WARN', warning);
  }
  return target.path;
}

/** 파일 로그를 끈다(표준 출력은 그대로). 임시 홈을 지우기 전·시험 정리에 쓴다. */
export function stopFileLog(): void {
  file = null;
}

/** 지금 로그를 남기는 파일 — 꺼져 있으면 null. */
export function fileLogPath(): string | null {
  return file?.path ?? null;
}

function line(level: string, message: string): void {
  const text = `${new Date().toISOString()} ${level} ${message}`;
  console.log(text);
  if (file !== null) {
    append(file, `${text}\n`);
  }
}

function append(target: FileLog, text: string): void {
  const bytes = Buffer.byteLength(text);
  let warning: string | null = null;
  try {
    // 센 크기로 넘을 것 같으면 실제 크기로 다시 본다(밖에서 지웠거나 비웠으면 돌려 쓰지 않는다).
    // 빈 파일에는 상한보다 긴 줄도 그대로 쓴다. 돌려 쓰기에 실패한 뒤 기다리는 동안은 stat 도 하지 않고 이어 쓴다.
    if (target.size + bytes > target.maxBytes && rotationDue(target)) {
      target.size = sizeOf(target.path);
      if (target.size > 0 && target.size + bytes > target.maxBytes) {
        warning = tryRotate(target);
      } else {
        // 밖에서 지웠거나 비웠다 — 돌려 쓸 것이 없으니 실패 구간도 끝난 것으로 본다(다음 실패에 다시 경고)
        target.rotateFailedAt = null;
        target.rotateWarned = false;
      }
    }
    appendOrRecreate(target.path, text);
    target.size += bytes;
  } catch (e) {
    disable(target.path, e);
    return;
  }
  // 경고는 이 줄을 쓴 뒤에 낸다(다시 해 볼 때가 아니므로 경고 줄은 돌려 쓰기 없이 붙는다)
  if (warning !== null) {
    line('WARN', warning);
  }
}

/** 붙인다. 실행 중에 로그 폴더가 지워졌으면(ENOENT) 폴더를 다시 만들고 한 번 더 해 본다 — 그것도 실패하면 던진다. */
function appendOrRecreate(path: string, text: string): void {
  try {
    appendFileSync(path, text);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw e;
    }
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, text);
  }
}

function rotationDue(target: FileLog): boolean {
  return target.rotateFailedAt === null || target.now() - target.rotateFailedAt >= target.retryMs;
}

/**
 * 돌려 써 본다. 실패하면 지금 파일을 그대로 두고(이어 쓴다) 다시 해 볼 시각을 미루며,
 * 이번 실패 구간의 첫 실패면 낼 경고 글을 돌려준다.
 */
function tryRotate(target: FileLog): string | null {
  try {
    rotate(target);
  } catch (e) {
    target.rotateFailedAt = target.now();
    if (target.rotateWarned) {
      return null;
    }
    target.rotateWarned = true;
    return `로그 파일을 돌려 쓰지 못했습니다(${target.path}): ${messageOf(e)} — 지금 파일에 이어 쓰고 ${Math.round(target.retryMs / 1000)}초마다 다시 해 봅니다.`;
  }
  target.size = 0;
  target.rotateFailedAt = null;
  target.rotateWarned = false;
  return null;
}

/**
 * `dev-agent.log` → `.1` → … → `.keep`. 첫 빈자리까지만 뒤에서부터 민다(이름이 겹치지 않는다). 빈자리가 없으면
 * 가장 오래된 `.keep` 을 지워 자리를 낸다. 지금 파일은 마지막에 한 번에 옮기므로, 도중에 실패해도 그대로 남는다.
 * 앞선 시도가 중간에 실패해 빈자리가 생겼으면 다시 할 때 그 자리까지만 밀어 — 되풀이해도 옛 파일을 더 지우지 않는다.
 * 같은 홈에서 두 인스턴스가 함께 쓰는 것은 맞추지 않는다(지원하지 않는 구성 — 서로의 돌려 쓰기가 겹칠 수 있다).
 */
function rotate(target: FileLog): void {
  const old = (i: number) => `${target.path}.${i}`;
  let gap = 1;
  while (gap <= target.keep && existsSync(old(gap))) {
    gap++;
  }
  if (gap > target.keep) {
    rmSync(old(target.keep), { force: true });
    gap = target.keep;
  }
  for (let i = gap - 1; i >= 1; i--) {
    target.rename(old(i), old(i + 1));
  }
  target.rename(target.path, old(1));
}

/** 파일 크기 — 없으면 0(확인과 읽기 사이에 사라져도 던지지 않게 한 번에 본다). */
function sizeOf(path: string): number {
  return statSync(path, { throwIfNoEntry: false })?.size ?? 0;
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** 파일 로그를 끄고 그 사실을 표준 출력에만 한 번 알린다(파일에 쓰려다 실패했으니 파일에는 쓰지 않는다). */
function disable(path: string, e: unknown): void {
  file = null;
  console.log(`${new Date().toISOString()} WARN 로그 파일(${path})에 쓰지 못해 파일 로그를 끕니다: ${messageOf(e)} — 표준 출력에는 계속 남깁니다.`);
}

export const log = {
  info: (message: string) => line('INFO', message),
  warn: (message: string) => line('WARN', message),
  error: (message: string) => line('ERROR', message),
};
