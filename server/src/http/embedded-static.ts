import { posix } from 'node:path';

/**
 * 실행 파일에 넣은 화면 파일. 릴리스 빌드(`scripts/build.ts`)가 만든 진입점이 기동 전에 `registerEmbeddedStatic` 으로 넣는다 —
 * 주소 경로(`workspace.html`, `app/index.html`, `vendor/highlight/highlight.min.js`) → 실행 파일 안의 경로(`/$bunfs/root/workspace-1a2b.html`).
 * 소스에서 실행할 때(`bun run dev`)는 넣지 않으므로 화면 폴더를 그대로 읽는다.
 */
let embedded: ReadonlyMap<string, string> | null = null;
/** 파일마다 내용으로 만든 ETag(처음 요청 때 한 번 잰다 — 실행 중에는 바뀌지 않는다). 실행 파일 안의 경로로 기억한다(이름은 목록마다 다른 파일일 수 있다) */
const etags = new Map<string, string>();

export function registerEmbeddedStatic(files: Readonly<Record<string, string>> | null): void {
  embedded = files === null ? null : new Map(Object.entries(files));
  etags.clear();
}

/** 넣은 화면 파일(없으면 null). */
export function embeddedStatic(): ReadonlyMap<string, string> | null {
  return embedded;
}

/**
 * 넣은 화면 파일을 내준다(폴더에서 내줄 때와 같은 머리글: `no-cache` + ETag, 바뀌지 않았으면 304). 없는 파일이면 null.
 * 목록에 있는 이름만 내주므로 경로 표기(`..`, 인코딩한 구분자)로 다른 것을 읽을 길이 없다.
 */
export async function serveEmbedded(files: ReadonlyMap<string, string>, pathname: string, req: Request): Promise<Response | null> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) {
    return null;
  }
  const name = posix.normalize(`/${decoded}`).slice(1);
  const path = files.get(name);
  if (path === undefined) {
    return null;
  }
  const body = Bun.file(path);
  let etag = etags.get(path);
  if (etag === undefined) {
    const bytes = await body.bytes();
    etag = `W/"${bytes.length.toString(16)}-${Bun.hash(bytes).toString(16)}"`;
    etags.set(path, etag);
  }
  const headers = new Headers({ 'Cache-Control': 'no-cache', ETag: etag });
  if (req.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers });
  }
  // 형식은 주소의 이름으로 정한다(실행 파일 안의 이름은 빌드가 붙인 해시가 섞여 있다)
  headers.set('Content-Type', Bun.file(name).type);
  headers.set('Content-Length', String(body.size));
  return new Response(req.method === 'HEAD' ? null : body, { status: 200, headers });
}
