import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** 지금 도는 프로그램(다시 띄워야 반영되는 새 빌드가 있는지 볼 때 쓴다). */
export interface RunningProgram {
  /** 이 프로세스를 띄운 시각(밀리초) */
  readonly startedAt: number;
  /** 지금 디스크에 있는 프로그램이 만들어진(고친) 시각. 알 수 없으면 null. */
  builtAt(): number | null;
  /** 띄운 뒤 디스크의 프로그램이 바뀌었는가(다시 띄워야 반영된다). */
  changed(): boolean;
}

/** 빌드한 실행 파일로 도는가(소스 경로가 실행 파일 안의 가상 폴더 — `/$bunfs/root`, Windows `B:\~BUN\root`). */
export function isCompiled(dir: string = import.meta.dir): boolean {
  return /\$bunfs|~BUN/.test(dir);
}

/** 소스 실행에서 볼 파일: 코드와 코드가 글로 불러오는 파일(`with { type: 'text' }` — 마이그레이션 SQL·설정 틀). */
export const SOURCE_EXTENSIONS: readonly string[] = ['.ts', '.sql', '.template', '.json'];

/**
 * 이 프로세스. 플랫폼 관리 창의 「재시작 적용」이 쓴다(Java 는 `build/libs/dev-agent.jar` 가 JVM 시작보다 나중인지 봤다).
 * - 실행 파일로 돌면 그 파일이 띄울 때와 같은지(파일 번호·크기·고친 시각) 본다 — 시각만 보면 `mv`·`cp -p` 로 바꿔 넣은
 *   새 파일(받은 시각이 그대로 — 띄운 시각보다 앞설 수 있다)을 놓친다.
 * - 소스(`bun run src/main.ts`)로 돌면 `server/src` 의 코드·글로 불러오는 파일 중 가장 늦게 고친 것이 띄운 뒤인지 본다.
 */
export function thisProgram(): RunningProgram {
  const startedAt = Math.round(performance.timeOrigin);
  if (isCompiled()) {
    const first = fileId(process.execPath);
    return {
      startedAt,
      builtAt: () => mtimeOf(process.execPath),
      changed: () => {
        const now = fileId(process.execPath);
        return first !== null && now !== null && now !== first;
      },
    };
  }
  const sourceDir = resolve(import.meta.dir, '..');
  const built = () => newestMtime(sourceDir, SOURCE_EXTENSIONS);
  return {
    startedAt,
    builtAt: built,
    changed: () => (built() ?? 0) > startedAt,
  };
}

/** 파일을 알아보는 글(장치·번호·크기·고친 시각). 못 읽으면 null. */
export function fileId(path: string): string | null {
  try {
    const s = statSync(path);
    return `${s.dev}:${s.ino}:${s.size}:${s.mtimeMs}`;
  } catch {
    return null;
  }
}

function mtimeOf(path: string): number | null {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return null;
  }
}

/** 폴더 아래(하위 폴더 포함) `exts` 중 하나로 끝나는 파일 중 가장 늦게 고친 시각. 없거나 못 읽으면 null. */
export function newestMtime(dir: string, exts: string | readonly string[]): number | null {
  const ext = typeof exts === 'string' ? [exts] : exts;
  let newest: number | null = null;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    const path = join(dir, e.name);
    const t = e.isDirectory() ? newestMtime(path, ext) : e.isFile() && ext.some((x) => e.name.endsWith(x)) ? mtimeOf(path) : null;
    if (t !== null && (newest === null || t > newest)) {
      newest = t;
    }
  }
  return newest;
}
