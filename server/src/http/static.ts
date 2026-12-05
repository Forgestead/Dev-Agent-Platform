import { stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

import { realPath } from '../platform/real-path.ts';

/**
 * 화면 정적 파일. 매번 변경 여부만 확인하게 한다(`no-cache` + ETag, 바뀌지 않았으면 304) —
 * 새 버전으로 다시 띄운 뒤 옛 화면이 남지 않게.
 * 폴더 밖을 가리키는 경로(`..`, 인코딩한 구분자)는 찾지 못한 것으로 답한다.
 */
export async function serveStatic(root: string, pathname: string, req: Request): Promise<Response | null> {
  const file = resolveInside(root, pathname);
  if (file === null) {
    return null;
  }
  let info;
  try {
    // 폴더 안에 있어도 바깥을 가리키는 링크면 내주지 않는다(링크를 푼 실제 경로로 다시 확인).
    // 양쪽 다 `realPath` 로 구한다 — 같은 폴더의 표기(Windows 의 짧은 이름·대소문자)가 달라 어긋나지 않게.
    if (!inside(realPath(root), realPath(file))) {
      return null;
    }
    info = await stat(file);
  } catch {
    return null;
  }
  if (!info.isFile()) {
    return null;
  }
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const headers = new Headers({
    'Cache-Control': 'no-cache',
    ETag: etag,
    'Last-Modified': info.mtime.toUTCString(),
  });
  if (req.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers });
  }
  const body = Bun.file(file);
  headers.set('Content-Type', body.type);
  headers.set('Content-Length', String(info.size));
  return new Response(req.method === 'HEAD' ? null : body, { status: 200, headers });
}

/**
 * 주소의 경로를 폴더 안의 파일 경로로 바꾼다. 폴더 밖이면 null.
 * 경로 글자만 본다 — 바깥을 가리키는 링크는 걸러 내지 못하니, 파일을 열기 전에 실제 경로를 따로 확인한다(`serveStatic`).
 */
export function resolveInside(root: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) {
    return null;
  }
  const base = resolve(root);
  const target = resolve(base, `.${decoded.startsWith('/') ? '' : '/'}${decoded}`);
  return inside(base, target) ? target : null;
}

function inside(base: string, target: string): boolean {
  return target.startsWith(base + sep);
}
