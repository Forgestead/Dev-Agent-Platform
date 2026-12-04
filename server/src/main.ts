import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ENV_FILE, ensureEnvFile } from './boot/env-template.ts';
import { findLegacyKeys, legacyHints } from './boot/legacy-env.ts';
import { createServices } from './boot/services.ts';
import { loadConfig } from './config/config.ts';
import { readEnvFile } from './config/env.ts';
import { type AppDatabase, openDatabase } from './db/database.ts';
import { createHandler, type Handler } from './http/app.ts';
import { log } from './log.ts';

/**
 * 진입점. 작업 디렉터리(홈)는 실행한 현재 디렉터리다.
 * `--check`: 임시 홈에서 첫 기동(설정 틀·DB 만들기)을 하고 상태 API 가 답하는지 스스로 확인한 뒤 끝낸다
 * (빌드한 실행 파일의 기동 확인용 — 실행한 폴더에는 아무것도 남기지 않는다).
 */
async function main(): Promise<void> {
  const checkOnly = process.argv.includes('--check');
  const home = checkOnly ? mkdtempSync(join(tmpdir(), 'dev-agent-check-')) : process.cwd();
  if (checkOnly) {
    // 어떻게 끝나든(준비 단계에서 실패해도) 임시 홈을 지운다. 정리는 확인의 결과가 아니다.
    process.on('exit', () => {
      try {
        rmSync(home, { recursive: true, force: true });
      } catch {
        // 못 지워도 종료 코드는 그대로
      }
    });
  }

  ensureEnvFile(home);
  const fileEnv = readEnvFile(join(home, ENV_FILE));
  for (const hint of legacyHints(findLegacyKeys(fileEnv.keys(), Object.keys(process.env)))) {
    log.warn(hint);
  }
  const config = loadConfig(process.env, fileEnv, home);

  // 포트를 먼저 잡고 나서 DB 를 연다. 같은 홈에서 이미 도는 인스턴스가 있으면 포트에서 멈추므로,
  // 그 인스턴스가 쓰는 DB 를 새 버전이 먼저 올려 버리는 일이 없다.
  // 127.0.0.1 고정(환경변수로 바꾸지 않는다). 밖에서 붙는 길은 접근 보호 설정과 함께 따로 연다.
  const listener = listen(checkOnly ? 0 : config.port);
  const database = openOrExit(home);

  // 접근 보호가 믿는 Origin 은 실제로 연 포트로 정한다(`--check` 는 빈 포트를 받는다).
  const live = { ...config, port: listener.port };
  const services = createServices(live, database);
  // 기동 정리(작업 중이던 세션 닫기)를 끝낸 뒤에 요청을 받는다 — 그 전의 요청은 503
  await services.start();
  listener.serve(createHandler(live, { status: services.status, routes: services.routes }));

  const shutdown = async (code: number): Promise<never> => {
    services.stop();
    await listener.server.stop(true);
    database.close();
    process.exit(code);
  };

  if (checkOnly) {
    await shutdown((await selfCheck(listener.port)) ? 0 : 1);
  }

  // 끌 때 DB 를 닫는다(WAL 을 본 파일에 합친다)
  process.on('SIGINT', () => void shutdown(0));
  process.on('SIGTERM', () => void shutdown(0));

  log.info(`Dev Agent ${config.version} — http://127.0.0.1:${listener.port}/ (홈: ${home})`);
  if (config.staticDir === null) {
    log.warn('화면 파일 폴더를 찾지 못했습니다. API 만 동작합니다.');
  }
}

function openOrExit(home: string): AppDatabase {
  try {
    return openDatabase(home);
  } catch (e) {
    log.error(`DB 를 열지 못했습니다: ${(e as Error).message}`);
    process.exit(1);
  }
}

/** 포트를 잡는다. 요청 처리기는 준비가 끝난 뒤 `serve` 로 붙인다(그 전의 요청은 503). */
function listen(port: number) {
  let handler: Handler | null = null;
  try {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port,
      fetch: (req) => (handler === null ? new Response(null, { status: 503 }) : handler(req)),
    });
    return {
      server,
      port: server.port ?? port,
      serve: (h: Handler) => {
        handler = h;
      },
    };
  } catch (e) {
    if ((e as { code?: string }).code === 'EADDRINUSE') {
      log.error(`포트 ${port} 을 이미 쓰고 있습니다. 실행 중인 Dev Agent 를 끄거나 ADMIN_PORT 를 바꾸세요.`);
      process.exit(1);
    }
    throw e;
  }
}

/** 띄운 서버의 상태 API 를 불러 응답을 찍는다. 받지 못하면 이유를 찍고 false. */
async function selfCheck(port: number): Promise<boolean> {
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
