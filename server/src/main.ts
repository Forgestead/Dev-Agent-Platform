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
  const port = checkOnly ? 0 : config.port;

  // 127.0.0.1 고정(환경변수로 바꾸지 않는다). 밖에서 붙는 길은 접근 보호 설정과 함께 따로 연다.
  const server = listen(port, createHandler({ ...config, port }));

  if (checkOnly) {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/system/status`);
    const body = await res.text();
    await server.stop(true);
    console.log(body);
    process.exit(res.ok ? 0 : 1);
  }

  log.info(`Dev Agent ${config.version} — http://127.0.0.1:${server.port}/ (홈: ${home})`);
  if (config.staticDir === null) {
    log.warn('화면 파일 폴더를 찾지 못했습니다. API 만 동작합니다.');
  }
}

function listen(port: number, fetch: Handler) {
  try {
    return Bun.serve({ hostname: '127.0.0.1', port, fetch });
  } catch (e) {
    if ((e as { code?: string }).code === 'EADDRINUSE') {
      log.error(`포트 ${port} 을 이미 쓰고 있습니다. 실행 중인 Dev Agent 를 끄거나 ADMIN_PORT 를 바꾸세요.`);
      process.exit(1);
    }
    throw e;
  }
}

await main();
