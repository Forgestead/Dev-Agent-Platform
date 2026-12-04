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
}

/** `root` 의 자손 pid(가까운 것부터). `root` 자신은 넣지 않는다. */
export function descendantsOf(root: number, table: readonly ProcessRow[]): number[] {
  const children = new Map<number, number[]>();
  for (const row of table) {
    const list = children.get(row.ppid);
    if (list === undefined) {
      children.set(row.ppid, [row.pid]);
    } else {
      list.push(row.pid);
    }
  }
  const out: number[] = [];
  const seen = new Set<number>([root]);
  const queue = [root];
  while (queue.length > 0) {
    for (const pid of children.get(queue.shift()!) ?? []) {
      if (!seen.has(pid)) {
        seen.add(pid);
        out.push(pid);
        queue.push(pid);
      }
    }
  }
  return out;
}

/** `pid ppid` 줄들을 읽는다(앞뒤 공백·빈 줄·머리줄 무시). */
export function parseProcessTable(text: string): ProcessRow[] {
  const rows: ProcessRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s*$/.exec(line);
    if (m !== null) {
      rows.push({ pid: Number(m[1]), ppid: Number(m[2]) });
    }
  }
  return rows;
}

/** 지금 도는 프로세스의 pid·부모 pid. 못 읽으면 빈 목록. */
export async function listProcesses(): Promise<ProcessRow[]> {
  const command = isWindows()
    ? [
        'powershell',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }',
      ]
    : ['ps', '-A', '-o', 'pid=,ppid='];
  try {
    const child = Bun.spawn(command, { env: cleanEnv(), stdin: 'ignore', stdout: 'pipe', stderr: 'ignore' });
    const text = await new Response(child.stdout).text();
    await child.exited;
    return parseProcessTable(text);
  } catch {
    return [];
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
 */
export async function killOrphansOf(pid: number, windows: boolean = isWindows()): Promise<void> {
  if (!windows) {
    return;
  }
  const table = await listProcesses();
  if (table.some((row) => row.pid === pid)) {
    return;
  }
  killAll(descendantsOf(pid, table));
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
