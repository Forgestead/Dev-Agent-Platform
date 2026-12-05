import { realpathSync, statSync } from 'node:fs';

/**
 * 링크를 푼 실제 경로. 없는 경로면 예외.
 *
 * `realpathSync` 가 아니라 `realpathSync.native` 를 쓴다: Windows 에서 앞의 것은 짧은 이름(`C:\Users\RUNNER~1\…`)을
 * 긴 이름으로 펴지 않는다(CI 실측). git 은 worktree 의 경로를 긴 이름으로 적으므로, 펴지 않은 경로와 글자로 비교하면
 * 같은 폴더가 다르다고 나온다.
 */
export function realPath(path: string): string {
  return realpathSync.native(path);
}

/** 실제 경로. 구하지 못하면(없는 경로 등) 받은 것을 그대로 돌려준다. */
export function realPathOr(path: string): string {
  try {
    return realPath(path);
  } catch {
    return path;
  }
}

/**
 * 두 경로가 같은 파일·폴더를 가리키는가(링크를 따라간다). 어느 한쪽이 없으면 예외.
 *
 * 경로의 글자가 달라도 같은 것일 수 있다 — Windows 의 짧은 이름·대소문자·드라이브 글자. 그래서 실제 경로가 다르면
 * 파일 번호(볼륨 + 번호)로 한 번 더 본다. 번호를 주지 않는 파일 시스템(0)은 같다고 보지 않는다.
 */
export function sameFile(a: string, b: string): boolean {
  const ra = realPath(a);
  const rb = realPath(b);
  if (ra === rb) {
    return true;
  }
  if (process.platform === 'win32' && ra.toLowerCase() === rb.toLowerCase()) {
    return true;
  }
  const sa = statSync(ra, { bigint: true });
  const sb = statSync(rb, { bigint: true });
  return sa.ino !== 0n && sa.ino === sb.ino && sa.dev === sb.dev;
}
