import type { AccessConfig } from '../config/config.ts';
import { isBlank } from '../config/env.ts';
import { log } from '../log.ts';

/**
 * 이 서버를 브라우저의 다른 사이트로부터 지키는 공통 관문 둘. 라우트마다 따로 확인하지 않는다.
 *
 * - **Host 확인(모든 요청)**: 주소의 호스트가 이 PC(localhost·127.0.0.1·[::1])·허용 Origin 의 호스트·허용 Host 가 아니면 403.
 *   다른 사이트가 자기 도메인을 127.0.0.1 로 돌려 같은 출처인 척 API 를 읽어 가는 수법(DNS rebinding)을 막는다 —
 *   파일 내용·폴더 구조를 돌려주는 GET(작업 공간)이 있으므로 필요하다. Host 머리글이 없으면 통과.
 * - **Origin 확인(상태를 바꾸는 요청 — GET·HEAD·OPTIONS 외 전부, 경로 무관)**: Origin 이 있으면 루프백(이 서버 포트)
 *   또는 허용 Origin 과 정확히 일치해야 하고, 아니면 403. Origin 이 없으면(curl 등 로컬 도구) 통과.
 *
 * **경로로 거르지 않는다.** 라우터에 넘기기 전에 요청 전체에 건다(`createHandler`) — 경로 표기를 바꿔
 * (`/api;x/…`, `/%61pi/…`) 확인을 건너뛰는 길이 없어야 한다.
 */
export interface AccessRules extends AccessConfig {
  /** 신뢰하는 루프백 Origin 의 포트. 설정값을 쓴다 — 요청의 Host 에서 읽으면 신뢰 대상이 요청에 따라 달라진다. */
  readonly port: number;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export const REJECT_BODY = '{"ok":false,"result":"이 화면에서만 요청할 수 있습니다."}';
export const REJECT_HOST_BODY = '{"ok":false,"result":"이 주소로는 접속할 수 없습니다(허용되지 않은 호스트)."}';

/** 거부할 요청이면 403 응답을, 통과면 null 을 돌려준다. */
export function checkAccess(req: Request, rules: AccessRules): Response | null {
  const method = req.method.toUpperCase();
  if (!hostAllowed(req.headers.get('host'), rules.allowedHosts)) {
    // 헤더 값·본문은 남기지 않는다(메서드와 경로만)
    log.warn(`허용되지 않은 호스트로 온 요청을 거부했습니다: ${method} ${pathOf(req)}`);
    return reject(REJECT_HOST_BODY);
  }
  if (SAFE_METHODS.has(method)) {
    return null;
  }
  const origin = req.headers.get('origin');
  if (isBlank(origin) || isTrusted(origin, rules)) {
    return null;
  }
  log.warn(`신뢰하지 않는 Origin 의 상태 변경 요청을 거부했습니다: ${method} ${pathOf(req)}`);
  return reject(REJECT_BODY);
}

/**
 * 이 서버의 화면(브라우저)이 보낸 요청인가: Origin 이 있다. 상태를 바꾸는 요청은 {@link checkAccess} 가 신뢰하지 않는
 * Origin 을 이미 걸렀으므로 Origin 이 있으면 화면이다. Origin 이 없는 요청(curl 등 로컬 도구)까지 막아야 하는 호출 —
 * 에이전트 세션이 로컬 API 로 스스로 부르면 안 되는 것(실행 전 확인의 허용·거부, 되돌리기) — 에 쓴다.
 */
export function fromPage(req: Request): boolean {
  return !isBlank(req.headers.get('origin'));
}

/** Host 머리글의 호스트 이름(포트 제외)이 이 PC 이거나 허용 목록에 있는가. 머리글이 없으면 통과. */
export function hostAllowed(host: string | null | undefined, extra: ReadonlySet<string>): boolean {
  if (isBlank(host)) {
    return true;
  }
  let h = host.trim().toLowerCase();
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    h = end > 0 ? h.slice(0, end + 1) : h;
  } else {
    const colon = h.lastIndexOf(':');
    if (colon > 0) {
      h = h.slice(0, colon);
    }
  }
  return LOCAL_HOSTS.has(h) || extra.has(h);
}

function isTrusted(origin: string, rules: AccessRules): boolean {
  return (
    origin === `http://127.0.0.1:${rules.port}` ||
    origin === `http://localhost:${rules.port}` ||
    rules.allowedOrigins.includes(origin)
  );
}

function reject(body: string): Response {
  return new Response(body, { status: 403, headers: { 'Content-Type': 'application/json;charset=UTF-8' } });
}

function pathOf(req: Request): string {
  try {
    return new URL(req.url).pathname;
  } catch {
    return '?';
  }
}
