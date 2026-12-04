import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { PortInUseError, listen } from '../src/http/listen.ts';
import { sseResponse, type SseChannel } from '../src/http/sse.ts';

const QUIET_MS = 17_000;

describe('포트 잡기', () => {
  test('처리기를 붙이기 전의 요청은 503, 붙인 뒤에는 처리기가 받는다', async () => {
    const listener = listen(0);
    try {
      const url = `http://127.0.0.1:${listener.port}/`;
      expect((await fetch(url)).status).toBe(503);
      listener.serve(async () => new Response('ok'));
      expect(await (await fetch(url)).text()).toBe('ok');
    } finally {
      await listener.server.stop(true);
    }
  });

  test('이미 쓰는 포트면 PortInUseError', async () => {
    const first = listen(0);
    try {
      expect(() => listen(first.port)).toThrow(PortInUseError);
    } finally {
      await first.server.stop(true);
    }
  });

  test('서버는 listen 으로만 띄운다(Bun.serve 를 직접 부르는 곳이 없다)', () => {
    const server = join(import.meta.dir, '..');
    const files = ['src', 'scripts'].flatMap((dir) =>
      readdirSync(join(server, dir), { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.ts'))
        .map((f) => join(server, dir, f)),
    );
    expect(files.length).toBeGreaterThan(20);
    const direct = files
      .filter((f) => /\bBun\s*\.\s*serve\s*\(/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(server, f).split(sep).join('/'));
    expect(direct).toEqual(['src/http/listen.ts']);
  });

  // Bun 의 기본 유휴 제한은 10초다. 그대로 두면 조용한 실시간 이벤트 연결과 오래 걸리는 요청이 끊긴다
  // (실측: 확인 간격 때문에 12초는 넘기고 16초에는 끊긴다 → 17초를 기다려야 이 테스트가 그 실수를 잡는다).
  // 오래 걸리므로 `SLOW_TESTS=1` 일 때만 돈다(CI 는 켠다).
  test.skipIf(process.env.SLOW_TESTS !== '1')(
    '조용한 연결과 오래 걸리는 요청을 끊지 않는다',
    async () => {
      const listener = listen(0);
      let channel: SseChannel | null = null;
      listener.serve(async (req) => {
        if (new URL(req.url).pathname === '/slow') {
          await Bun.sleep(QUIET_MS);
          return new Response('늦은 답');
        }
        // ping 이 연결을 살려 두지 않게 간격을 길게 둔다
        return sseResponse(
          (ch) => {
            channel = ch;
            ch.send('hello', '{}');
            return () => {};
          },
          { pingMs: 600_000 },
        );
      });
      try {
        const base = `http://127.0.0.1:${listener.port}`;
        const slow = fetch(`${base}/slow`).then((r) => r.text());
        const stream = await fetch(`${base}/stream`);
        const reader = stream.body!.getReader();
        const decoder = new TextDecoder();
        expect(decoder.decode((await reader.read()).value)).toBe('event: hello\ndata: {}\n\n');

        expect(await slow).toBe('늦은 답'); // 그동안 스트림 쪽도 아무것도 오가지 않았다
        channel!.send('event', '{"id":1}', '1');
        expect(decoder.decode((await reader.read()).value)).toBe('event: event\nid: 1\ndata: {"id":1}\n\n');
        await reader.cancel();
      } finally {
        await listener.server.stop(true);
      }
    },
    QUIET_MS + 13_000,
  );
});
