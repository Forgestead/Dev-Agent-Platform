// 만든 파일이다. 손으로 고치지 말고 `bun run db:generate <이름>` 을 돌린다.
import type { Migration } from '../migrate.ts';

import m0 from './0000_init.sql' with { type: 'text' };

/** 적용 순서대로. 이미 배포한 항목은 고치거나 지우지 않는다. */
export const MIGRATIONS: readonly Migration[] = [
  { tag: '0000_init', sql: m0 },
];
