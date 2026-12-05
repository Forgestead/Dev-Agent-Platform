import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 한 줄 로그: 표준 출력에 `ISO 시각 수준 글` 한 줄을 내고, 파일 로그가 켜져 있으면 같은 줄을 파일에도 붙인다.
 *
 * 파일 로그는 `main.ts` 가 홈을 정한 뒤 `startFileLog(home)` 으로 켠다(`<홈>/logs/dev-agent.log`) — 시험처럼 `log` 만
 * 가져다 쓰는 곳은 파일을 만들지 않는다. 파일이 10MB 를 넘게 되면 `.1` … `.5` 로 밀어 두고 가장 오래된 것을 지운다.
 *
 * 줄마다 열고-붙이고-닫는다(손잡이를 쥐고 있지 않는다): Windows 에서는 열린 파일의 이름을 바꾸거나 지우지 못하므로,
 * 쥐고 있으면 돌려 쓰기와 `--check` 의 임시 홈 지우기가 막힌다. 로그는 많지 않아 줄마다 여는 값은 작다.
 * 폴더를 만들거나 쓰거나 돌려 쓰다 실패하면 경고를 표준 출력에 한 번 내고 파일 로그만 끈다(앱은 멈추지 않는다).
 */

export const LOG_DIR = 'logs';
export const LOG_FILE = 'dev-agent.log';
/** 한 파일의 상한(바이트). 다음 줄을 붙이면 넘을 때 돌려 쓴다. */
export const LOG_MAX_BYTES = 10 * 1024 * 1024;
/** 남겨 두는 옛 파일 수(`.1` 이 가장 최근, `.5` 가 가장 오래된 것). */
export const LOG_KEEP = 5;

interface FileLog {
  path: string;
  maxBytes: number;
  keep: number;
  /** 지금 파일 크기(바이트) — 줄마다 stat 하지 않으려고 메모리에서 센다. 돌려 쓰기 전에는 실제 크기로 다시 본다. */
  size: number;
}

let file: FileLog | null = null;

export interface FileLogOptions {
  maxBytes?: number;
  keep?: number;
}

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
    size: 0,
  };
  try {
    mkdirSync(dir, { recursive: true });
    target.size = sizeOf(target.path);
    if (target.size >= target.maxBytes) {
      rotate(target);
      target.size = 0;
    }
  } catch (e) {
    disable(target.path, e);
    return null;
  }
  file = target;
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
  try {
    // 센 크기로 넘을 것 같으면 실제 크기로 다시 본다(밖에서 지웠거나 비웠으면 돌려 쓰지 않는다).
    // 빈 파일에는 상한보다 긴 줄도 그대로 쓴다.
    if (target.size + bytes > target.maxBytes) {
      target.size = sizeOf(target.path);
      if (target.size > 0 && target.size + bytes > target.maxBytes) {
        rotate(target);
        target.size = 0;
      }
    }
    appendFileSync(target.path, text);
    target.size += bytes;
  } catch (e) {
    disable(target.path, e);
  }
}

/** `dev-agent.log` → `.1` → … → `.keep`. 가장 오래된 것을 먼저 지우고 뒤에서부터 밀어 이름이 겹치지 않게 한다. */
function rotate(target: FileLog): void {
  rmSync(`${target.path}.${target.keep}`, { force: true });
  for (let i = target.keep - 1; i >= 1; i--) {
    moveIfExists(`${target.path}.${i}`, `${target.path}.${i + 1}`);
  }
  moveIfExists(target.path, `${target.path}.1`);
}

function moveIfExists(from: string, to: string): void {
  if (existsSync(from)) {
    renameSync(from, to);
  }
}

function sizeOf(path: string): number {
  return existsSync(path) ? statSync(path).size : 0;
}

/** 파일 로그를 끄고 그 사실을 표준 출력에만 한 번 알린다(파일에 쓰려다 실패했으니 파일에는 쓰지 않는다). */
function disable(path: string, e: unknown): void {
  file = null;
  console.log(`${new Date().toISOString()} WARN 로그 파일(${path})에 쓰지 못해 파일 로그를 끕니다: ${e instanceof Error ? e.message : String(e)} — 표준 출력에는 계속 남깁니다.`);
}

export const log = {
  info: (message: string) => line('INFO', message),
  warn: (message: string) => line('WARN', message),
  error: (message: string) => line('ERROR', message),
};
