import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { APP_BASE, APP_DIR, SCREENS } from '../server/src/api/screens.ts';

/**
 * 화면 앱 빌드. 결과는 서버의 정적 파일 폴더 아래(`server/static/app`)에 놓인다 — 서버가 화면 주소(`/home`·`/agent` …)에
 * 그 `index.html` 을 내주고, 실행 파일 빌드(`server/scripts/build.ts`)가 함께 넣는다. git 에는 올리지 않는다.
 *
 * 개발 서버(`bun run dev`, http://127.0.0.1:5173/home): 화면 주소는 이 앱, 그 밖(API·옛 화면 문서·`ui.css` 등)은
 * 실행 중인 서버(`DEV_AGENT_URL`, 기본 http://127.0.0.1:8777)로 넘긴다. 화면에서 상태를 바꾸는 요청(POST)을 보내려면
 * 서버의 `.env` 에 `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:5173` 을 넣는다(다른 출처의 요청을 막는 규칙이 그대로 걸린다).
 */
const SERVER_DIR = fileURLToPath(new URL('../server', import.meta.url));
const BACKEND = process.env.DEV_AGENT_URL ?? 'http://127.0.0.1:8777';
const ROUTES = new Set(['/', ...SCREENS.map((s) => s.path)]);

/** 개발 서버: 화면 주소를 앱의 첫 문서로 돌린다(빌드 뒤에는 서버가 같은 일을 한다 — `server/src/http/screens.ts`). */
function screenRoutes(): Plugin {
  return {
    name: 'dev-agent-screen-routes',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = (req.url ?? '/').split(/[?#]/)[0] ?? '/';
        if (ROUTES.has(path)) {
          req.url = APP_BASE;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  base: APP_BASE,
  plugins: [react(), screenRoutes()],
  resolve: { alias: { '@api': `${SERVER_DIR}/src/api` } },
  // .env 를 읽지 않는다(서버의 비밀값이 화면 빌드에 섞이지 않게). 공개 파일 폴더도 쓰지 않는다
  envDir: false,
  publicDir: false,
  build: {
    outDir: `${SERVER_DIR}/static/${APP_DIR}`,
    emptyOutDir: true,
    target: 'es2022',
    // 묶은 서드파티의 라이선스(실행 파일 옆 THIRD_PARTY_NOTICES.md 에 서버 빌드가 옮긴다). 화면에 내주지는 않는다
    license: { fileName: '.vite/license.json' },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
    // 앱(/app/…) 말고는 전부 서버로. 화면 주소는 위 플러그인이 먼저 /app/ 으로 바꿔 둔다(플러그인 미들웨어가 프록시보다 앞선다)
    proxy: { [`^/(?!${APP_DIR}/)`]: { target: BACKEND, ws: false } },
  },
});
