import { statSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';

/**
 * 사용자가 설치한 Claude Code 실행 파일 찾기(`CLAUDE_EXE_COMMAND` 를 비웠을 때). 호스트마다 설치 위치가 달라 경로를 설정에 박아 두지 않는다.
 *
 * 순서: PATH → (Windows) npm 전역 설치 위치 / (그 외) Homebrew·`/usr/local/bin`·`~/.claude/local` → `~/.local/bin`.
 * Windows 에서는 `.cmd` 래퍼가 아니라 `claude.exe` 를 찾는다(cmd.exe 를 거치면 한글 인자가 코드페이지로 깨진다).
 */
export function locateClaude(
  platform: string,
  home: string,
  path: string | undefined | null,
  appData: string | undefined | null,
  isFile: (file: string) => boolean = isRegularFile,
): string | null {
  const win = platform === 'win32';
  const p = win ? win32 : posix;
  const exe = win ? 'claude.exe' : 'claude';
  const candidates: string[] = [];
  for (const dir of (path ?? '').split(p.delimiter)) {
    if (dir.trim() !== '') {
      candidates.push(p.join(dir.trim(), exe));
    }
  }
  if (win) {
    if (appData != null && appData.trim() !== '') {
      candidates.push(p.join(appData, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', exe));
    }
    candidates.push(p.join(home, 'AppData', 'Roaming', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', exe));
  } else {
    candidates.push(p.join('/opt/homebrew/bin', exe), p.join('/usr/local/bin', exe), p.join(home, '.claude', 'local', exe));
  }
  candidates.push(p.join(home, '.local', 'bin', exe));
  for (const file of candidates) {
    if (isFile(file)) {
      return p.resolve(file);
    }
  }
  return null;
}

function isRegularFile(file: string): boolean {
  try {
    return statSync(file).isFile();
  } catch {
    // PATH 에 잘못된 항목이 있어도 계속
    return false;
  }
}

let cached: string | null | undefined;

/** 찾은 절대 경로. 못 찾으면 `fallback`(보통 `claude` — PATH 에 맡긴다). 결과는 프로세스가 사는 동안 기억한다. */
export function findClaude(fallback: string): string {
  if (cached === undefined) {
    cached = locateClaude(process.platform, homedir(), process.env.PATH ?? process.env.Path, process.env.APPDATA);
  }
  return cached ?? fallback;
}
