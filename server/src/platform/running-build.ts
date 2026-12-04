import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** 지금 도는 프로그램(다시 띄워야 반영되는 새 빌드가 있는지 볼 때 쓴다). */
export interface RunningProgram {
  /** 이 프로세스를 띄운 시각(밀리초) */
  readonly startedAt: number;
  /** 지금 디스크에 있는 프로그램이 만들어진(고친) 시각. 알 수 없으면 null. */
  builtAt(): number | null;
}

/** 빌드한 실행 파일로 도는가(소스 경로가 실행 파일 안의 가상 폴더 — `/$bunfs/root`, Windows `B:\~BUN\root`). */
export function isCompiled(dir: string = import.meta.dir): boolean {
  return /\$bunfs|~BUN/.test(dir);
}

/**
 * 이 프로세스. 실행 파일로 돌면 그 파일의 고친 시각, 소스(`bun run src/main.ts`)로 돌면 `server/src` 의 가장 늦게 고친 `.ts` 의 시각.
 * 플랫폼 관리 창의 「재시작 적용」이 쓴다(Java 는 `build/libs/dev-agent.jar` 가 JVM 시작보다 나중인지 봤다).
 */
export function thisProgram(): RunningProgram {
  const startedAt = Math.round(performance.timeOrigin);
  const compiled = isCompiled();
  const sourceDir = resolve(import.meta.dir, '..');
  return {
    startedAt,
    builtAt: () => (compiled ? mtimeOf(process.execPath) : newestMtime(sourceDir, '.ts')),
  };
}

function mtimeOf(path: string): number | null {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return null;
  }
}

/** 폴더 아래(하위 폴더 포함) `ext` 로 끝나는 파일 중 가장 늦게 고친 시각. 없거나 못 읽으면 null. */
export function newestMtime(dir: string, ext: string): number | null {
  let newest: number | null = null;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    const path = join(dir, e.name);
    const t = e.isDirectory() ? newestMtime(path, ext) : e.isFile() && e.name.endsWith(ext) ? mtimeOf(path) : null;
    if (t !== null && (newest === null || t > newest)) {
      newest = t;
    }
  }
  return newest;
}
