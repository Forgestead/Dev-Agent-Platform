/** OS 차이를 한곳에 모은다. `cmd /c` 나 `sh -c` 를 다른 곳에서 직접 쓰지 않는다. */
const WINDOWS = process.platform === 'win32';

export function isWindows(): boolean {
  return WINDOWS;
}

/** 표시용 이름: Windows / macOS / Linux. */
export function osName(): string {
  return WINDOWS ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux';
}

/** 셸을 거쳐 실행할 명령(배치 파일·PATH 탐색용). Windows: `cmd /c 인자…`, 그 외: 인자 그대로. */
export function viaShell(...args: string[]): string[] {
  return WINDOWS ? ['cmd', '/c', ...args] : args;
}

/** 한 줄 명령 문자열 실행. Windows: `cmd /c 줄`, 그 외: `sh -c 줄`. */
export function shellLine(line: string): string[] {
  return WINDOWS ? ['cmd', '/c', line] : ['sh', '-c', line];
}
