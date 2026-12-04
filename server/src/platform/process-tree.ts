import { cleanEnv } from './child-env.ts';
import { isWindows } from './os.ts';

/**
 * 프로세스와 그 자손을 모두 강제 종료한다.
 *
 * 세션(Claude Code)만 죽이면 그것이 띄운 명령(빌드·node·셸)이 남아 작업 폴더의 파일을 잡는다.
 * Claude Code 는 명령을 다른 프로세스 그룹에 띄우므로 그룹째 죽이는 것으로는 닿지 않는다(실측: 그룹에 SIGKILL 을 보내도 `ping` 이 남았다)
 * → 부모 번호를 따라 자손을 찾아 하나씩 죽인다. 부모가 먼저 죽으면 자손의 부모 번호가 바뀌므로(유닉스) **죽이기 전에** 목록을 뜬다.
 */

export interface ProcessRow {
  readonly pid: number;
  readonly ppid: number;
  /** 만들어진 시각(밀리초). Windows 에서만 읽는다 — 부모 번호가 가리키는 것이 정말 그 부모인지 가리는 데 쓴다. */
  readonly startedAt?: number;
}

/**
 * `root` 의 자손 pid(가까운 것부터). `root` 자신은 넣지 않는다.
 *
 * Windows 는 부모가 죽어도 자식의 부모 번호가 그대로 남고 pid 를 다시 쓴다 → 오래전에 끝난 프로세스가 띄운 것이
 * 같은 번호를 받은 새 프로세스의 자식처럼 보인다. 만들어진 시각을 알면 **부모보다 먼저 만들어진 것은 자손으로 보지 않는다.**
 * `rootStartedAt` 은 `root` 가 목록에 없을 때(이미 끝났을 때) 그 시각을 대신한다.
 */
export function descendantsOf(root: number, table: readonly ProcessRow[], rootStartedAt?: number): number[] {
  const children = new Map<number, ProcessRow[]>();
  const startedAt = new Map<number, number | undefined>();
  for (const row of table) {
    startedAt.set(row.pid, row.startedAt);
    const list = children.get(row.ppid);
    if (list === undefined) {
      children.set(row.ppid, [row]);
    } else {
      list.push(row);
    }
  }
  if (startedAt.get(root) === undefined) {
    startedAt.set(root, rootStartedAt);
  }
  const out: number[] = [];
  const seen = new Set<number>([root]);
  const queue = [root];
  while (queue.length > 0) {
    const parent = queue.shift()!;
    const parentStartedAt = startedAt.get(parent);
    for (const row of children.get(parent) ?? []) {
      if (seen.has(row.pid)) {
        continue;
      }
      if (parentStartedAt !== undefined && row.startedAt !== undefined && row.startedAt < parentStartedAt) {
        continue; // 부모보다 먼저 만들어졌다 — 같은 번호를 쓰던 다른 프로세스의 자식이다
      }
      seen.add(row.pid);
      out.push(row.pid);
      queue.push(row.pid);
    }
  }
  return out;
}

/** `pid ppid [만들어진 시각(밀리초)]` 줄들을 읽는다(앞뒤 공백·빈 줄·머리줄 무시). 시각 0 은 모름. */
export function parseProcessTable(text: string): ProcessRow[] {
  const rows: ProcessRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)(?:\s+(\d+))?\s*$/.exec(line);
    if (m !== null) {
      const startedAt = m[3] === undefined ? 0 : Number(m[3]);
      rows.push({ pid: Number(m[1]), ppid: Number(m[2]), ...(startedAt > 0 ? { startedAt } : {}) });
    }
  }
  return rows;
}

/** 목록 조회의 상한. 조회가 멈추면(Windows 의 WMI 무응답 등) 그것을 기다리는 중단·정리까지 멈춘다. */
const LIST_TIMEOUT_MS = 10_000;

const WINDOWS_LIST =
  'Get-CimInstance Win32_Process | ForEach-Object { ' +
  '$t = if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }; ' +
  '"$($_.ProcessId) $($_.ParentProcessId) $t" }';

/** 지금 도는 프로세스의 pid·부모 pid(Windows 는 만들어진 시각도). 못 읽거나 상한을 넘기면 빈 목록. */
export async function listProcesses(timeoutMs: number = LIST_TIMEOUT_MS, command?: readonly string[]): Promise<ProcessRow[]> {
  const cmd = command ?? (isWindows() ? ['powershell', '-NoProfile', '-NonInteractive', '-Command', WINDOWS_LIST] : ['ps', '-A', '-o', 'pid=,ppid=']);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const child = Bun.spawn([...cmd], { env: cleanEnv(), stdin: 'ignore', stdout: 'pipe', stderr: 'ignore' });
    let timedOut = false;
    timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    const text = await new Response(child.stdout).text();
    await child.exited;
    return timedOut ? [] : parseProcessTable(text);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** 살아 있는 `pid` 와 그 자손을 강제 종료한다. 예외를 던지지 않는다. */
export async function killTree(pid: number): Promise<void> {
  const targets = descendantsOf(pid, await listProcesses());
  // 부모부터: 자손을 다시 띄우지 못하게
  killAll([pid, ...targets]);
}

/**
 * 이미 끝난 `pid` 가 남긴 자손을 강제 종료한다(정상 종료 뒤의 정리).
 *
 * Windows 는 부모가 죽어도 자손의 부모 번호가 그대로라 찾을 수 있다(남은 node·빌드 프로세스가 작업 폴더의 파일을 잠근다).
 * 유닉스는 부모가 죽으면 자손이 init 으로 넘어가 찾을 것이 없다 → 목록을 뜨지 않고 끝낸다(실행마다 `ps` 를 띄우지 않게).
 * 목록에 `pid` 가 있으면 아무것도 하지 않는다 — 아직 살아 있거나, 그 번호를 다른 프로세스가 다시 쓰고 있는 것이다
 * (그 프로세스의 자손을 죽이면 안 된다).
 *
 * `startedAt` 은 그 프로세스를 띄운 시각이다. 그보다 먼저 만들어진 프로세스는 건드리지 않는다 —
 * 같은 번호를 쓰던 옛 프로세스가 남긴 것일 수 있다(탐색기·IDE 같은 무관한 프로세스). 만들어진 시각을 모르는 것도 건드리지 않는다.
 */
export async function killOrphansOf(pid: number, startedAt: number, windows: boolean = isWindows()): Promise<void> {
  if (!windows) {
    return;
  }
  killAll(orphansOf(pid, startedAt, await listProcesses()));
}

/** 띄운 시각은 우리가 잰 것이고 만들어진 시각은 OS 가 적은 것이라 조금 어긋날 수 있다. */
const START_SLACK_MS = 2_000;

/** `startedAt` 에 띄웠고 이미 끝난 `pid` 가 남긴 자손(`killOrphansOf` 가 죽일 것). */
export function orphansOf(pid: number, startedAt: number, table: readonly ProcessRow[]): number[] {
  if (table.some((row) => row.pid === pid)) {
    return [];
  }
  return descendantsOf(
    pid,
    table.filter((row) => row.startedAt !== undefined),
    startedAt - START_SLACK_MS,
  );
}

function killAll(pids: readonly number[]): void {
  for (const pid of pids) {
    if (pid === process.pid) {
      continue;
    }
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // 이미 끝났거나 권한이 없다
    }
  }
}
