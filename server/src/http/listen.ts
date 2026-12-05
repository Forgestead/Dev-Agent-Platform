import type { Handler } from './app.ts';

/** 포트를 이미 다른 프로세스가 쓰고 있다. */
export class PortInUseError extends Error {
  constructor(readonly port: number) {
    super(`포트 ${port} 을 이미 쓰고 있습니다.`);
    this.name = 'PortInUseError';
  }
}

export interface Listener {
  readonly server: ReturnType<typeof Bun.serve>;
  /** 실제로 연 포트(0 을 주면 빈 포트를 받는다). */
  readonly port: number;
  /** 요청 처리기를 붙인다. 그 전의 요청은 503. */
  serve(handler: Handler): void;
}

/**
 * 포트를 잡는다(127.0.0.1 고정 — 환경변수로 바꾸지 않는다. 밖에서 붙는 길은 접근 보호 설정과 함께 따로 연다).
 * 요청 처리기는 준비가 끝난 뒤 `serve` 로 붙인다.
 *
 * **유휴 제한을 끈다(`idleTimeout: 0`).** Bun 의 기본값은 10초라, 그대로 두면 10초 동안 보낸 것이 없는 연결을 끊는다(실측) —
 * 조용한 실시간 이벤트 연결(ping 은 20초마다)이 끊겨 화면이 「재연결 중」을 오가고, 10초 넘게 걸리는 요청(이슈 스캔·GitHub 조회)은
 * 응답 없이 끊긴다. 이 PC 에서만 붙는 서버라 유휴 연결을 서버가 먼저 끊을 이유가 없다(Java 판도 끊지 않는다).
 */
export function listen(port: number): Listener {
  let handler: Handler | null = null;
  let server: ReturnType<typeof Bun.serve>;
  try {
    server = Bun.serve({
      hostname: '127.0.0.1',
      port,
      idleTimeout: 0,
      fetch: (req) => (handler === null ? new Response(null, { status: 503 }) : handler(req)),
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'EADDRINUSE') {
      throw new PortInUseError(port);
    }
    throw e;
  }
  return {
    server,
    port: server.port ?? port,
    serve: (h) => {
      handler = h;
    },
  };
}
