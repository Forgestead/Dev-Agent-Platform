import { defineConfig } from 'drizzle-kit';

/** 마이그레이션 생성 설정(`bun run db:generate`). 실행 중인 DB 에는 접속하지 않는다. */
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
});
