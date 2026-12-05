/**
 * 서버가 보내는 이벤트(SSE) 응답.
 *
 * 브라우저가 끊으면(`cancel`) 정리 함수를 부른다. 유휴 연결을 프록시·브라우저가 끊지 않게 20초마다 주석 줄을 보낸다.
 * 한 번에 한 줄씩 `enqueue` 하므로 느린 브라우저가 보내는 쪽을 막지 않는다(쌓인 것이 `MAX_QUEUED` 를 넘으면 연결을 끊는다 —
 * 절전 중인 탭에 이벤트가 끝없이 쌓이지 않게. 브라우저는 깨어나면 스스로 다시 붙는다).
 */

export interface SseChannel {
  /** `event:`·`id:`·`data:` 한 건. 연결이 닫혔으면 아무 일도 하지 않는다. */
  send(event: string, data: string, id?: string): void;
  close(): void;
}

export interface SseOptions {
  readonly pingMs?: number;
  readonly maxQueued?: number;
}

const PING_MS = 20_000;
const MAX_QUEUED = 5000;

/**
 * `open` 은 채널을 받아 듣기를 시작하고 정리 함수를 돌려준다(연결이 닫히면 한 번 불린다).
 */
export function sseResponse(open: (channel: SseChannel) => () => void, options: SseOptions = {}): Response {
  const encoder = new TextEncoder();
  const maxQueued = options.maxQueued ?? MAX_QUEUED;
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let cleanup: (() => void) | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let closed = false;

  const finish = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    clearInterval(timer);
    cleanup?.();
    cleanup = null;
  };
  const write = (text: string): void => {
    if (closed || controller === null) {
      return;
    }
    try {
      // desiredSize 는 (기준 - 쌓인 조각 수). 기준이 maxQueued 이므로 0 이하면 그만큼 밀린 것이다.
      if ((controller.desiredSize ?? 1) <= 0) {
        channel.close();
        return;
      }
      controller.enqueue(encoder.encode(text));
    } catch {
      finish();
    }
  };
  const channel: SseChannel = {
    send(event, data, id) {
      const lines = data.split('\n').map((l) => `data: ${l}`);
      write(`event: ${event}\n${id === undefined ? '' : `id: ${id}\n`}${lines.join('\n')}\n\n`);
    },
    close() {
      if (closed) {
        return;
      }
      try {
        controller?.close();
      } catch {
        // 이미 닫혔다
      }
      finish();
    },
  };

  const stream = new ReadableStream<Uint8Array>(
    {
      start(c) {
        controller = c;
        cleanup = open(channel);
        if (closed) {
          // open 안에서 이미 닫았다
          cleanup();
          cleanup = null;
          return;
        }
        timer = setInterval(() => write(': ping\n\n'), options.pingMs ?? PING_MS);
      },
      cancel() {
        finish();
      },
    },
    new CountQueuingStrategy({ highWaterMark: maxQueued }),
  );

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
