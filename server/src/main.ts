import { join } from 'node:path';

import { loadConfig } from './config/config.ts';
import { readEnvFile } from './config/env.ts';
import { createHandler, type Handler } from './http/app.ts';
import { log } from './log.ts';

/**
 * 진입점. 작업 디렉터리(홈)는 실행한 현재 디렉터리다.
 * `--check`: 빈 포트로 띄워 상태 API 가 답하는지 스스로 확인하고 끝낸다(빌드한 실행 파일의 기동 확인용).
 */
async function main(): Promise<void> {
  const checkOnly = process.argv.includes('--check');
  const home = process.cwd();
  const config = loadConfig(process.env, readEnvFile(join(home, '.env')), home);

  // 127.0.0.1 고정(환경변수로 바꾸지 않는다). 밖에서 붙는 길은 접근 보호 설정과 함께 따로 연다.
  // 접근 보호가 믿는 Origin 은 실제로 연 포트로 정한다(`--check` 는 빈 포트를 받는다).
  const server = listen(checkOnly ? 0 : config.port, (port) => createHandler({ ...config, port }));

  if (checkOnly) {
    const ok = await selfCheck(server.port);
    await server.stop(true);
    process.exit(ok ? 0 : 1);
  }

  log.info(`Dev Agent ${config.version} — http://127.0.0.1:${server.port}/ (홈: ${home})`);
  if (config.staticDir === null) {
    log.warn('화면 파일 폴더를 찾지 못했습니다. API 만 동작합니다.');
  }
}

function listen(port: number, makeHandler: (port: number) => Handler) {
  let handler: Handler | null = null;
  try {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port,
      fetch: (req) => (handler === null ? new Response(null, { status: 503 }) : handler(req)),
    });
    handler = makeHandler(server.port ?? port);
    return server;
  } catch (e) {
    if ((e as { code?: string }).code === 'EADDRINUSE') {
      log.error(`포트 ${port} 을 이미 쓰고 있습니다. 실행 중인 Dev Agent 를 끄거나 ADMIN_PORT 를 바꾸세요.`);
      process.exit(1);
    }
    throw e;
  }
}

/** 띄운 서버의 상태 API 를 불러 응답을 찍는다. 받지 못하면 이유를 찍고 false. */
async function selfCheck(port: number | undefined): Promise<boolean> {
  // 프록시 환경변수가 있으면 Bun 의 fetch 는 루프백 요청도 프록시로 보낸다(실측) → 이 주소는 건너뛰게 한다
  for (const key of ['NO_PROXY', 'no_proxy']) {
    process.env[key] = [process.env[key], '127.0.0.1'].filter(Boolean).join(',');
  }
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/system/status`);
    console.log(await res.text());
    return res.ok;
  } catch (e) {
    log.error(`상태 API 를 부르지 못했습니다: ${(e as Error).message}`);
    return false;
  }
}

await main();
