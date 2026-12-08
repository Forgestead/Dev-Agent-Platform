---
paths:
  - "server/src/importer/**"
  - "server/test/importer*.test.ts"
  - "server/test/fixtures/java-2.8-schema.sql"
---

# 데이터 이전 (`importer/`, `dev-agent --import <원본> [--replace]`)

옛 설치(1.x~2.x 판, PostgreSQL)의 DB 를 실행한 폴더(홈)의 `dev-agent.db` 로 옮기고 끝낸다(서버는 띄우지 않는다,
종료 코드 0 = 옮김 / 1 = 못 옮김 - DB 는 그대로).

- 원본(`legacy-home.ts` 의 `resolveSource`): `postgres://사용자@호스트:포트/DB`(비밀번호는 주소 대신 `PGPASSWORD` 로 줄 수
  있다) 또는 옛 홈 폴더 - 그 폴더 `.env` 의 `DB_URL`(jdbc, +`DB_USERNAME`, `DB_PASSWORD`)이 있으면 그 DB,
  없으면 내장 DB(`pgdata-embedded/`, 포트 `DB_EMBEDDED_PORT` 기본 54329).
  **`DB_*` 는 옛 홈의 `.env` 에서만** 읽는다.
  서버 배포(DB_URL 을 기동 때 만든다)는 주소로 준다.
- 내장 DB 가 꺼져 있으면 옛 홈의 zonky 바이너리(`pg-bin/PG-<해시>/bin/pg_ctl`,
  여럿이면 `PG_VERSION` 과 주 버전이 같은 것)로 빈 포트/127.0.0.1 에 잠깐 띄웠다가 내린다.
  **띄운 서버를 남기지 않는다**: 띄우기가 실패해도(pg_ctl 이 90초 기다리다 포기해도 서버는 긴 복구로 계속 뜨는 중일 수 있다) 내리고,
  중단 신호(Ctrl+C/SIGTERM - pg_ctl 이 서버를 터미널에서 떼어 내 신호가 닿지 않는다)를 받으면 띄우기가 끝나기를 기다린 뒤 내리고 130/143 으로
  끝낸다(그동안 본 흐름은 끝내지 않는다 - 먼저 끝내면 서버가 남는다).
  떠 있으면(옛 앱이 강제 종료돼 서버만 남음) 그대로 붙되 `data_directory` 가 그 폴더인지 확인한다.
  **`pg_ctl` 은 출력을 받지 않고 돌린다** - `pg_ctl start` 가 띄운 서버가 파이프를 물려받으면(Windows) 출력을 기다리는 동안 끝나지 않는다.
  이유는 서버 로그(`-l`)로 본다.
- 겹침 막기: 이 홈의 화면 포트를 잡아 둔 채 옮긴다(기동과 같은 「포트 → DB」).
  옛 홈을 받았으면 옛 앱의 `ADMIN_PORT` 가 열려 있을 때 멈춘다(실행 중인 DB 를 옮기면 그 뒤의 기록이 빠진다).
  원본에 붙은 뒤에 이 홈의 DB 를 연다(붙지 못하면 빈 DB 파일도 남기지 않는다).
- 읽기(`postgres.ts`): Bun.SQL, `REPEATABLE READ READ ONLY` 트랜잭션 하나.
  **주소의 부분(호스트/포트/DB/사용자)을 옵션으로도 준다** - Bun.SQL 은 `PGDATABASE` 를 주소의 DB 이름보다 앞세우고 주소에 없는 부분을 `PGHOST`, `PGUSER` 에서 채운다.
  주소에 DB 이름이 없으면 사용자 이름(pgjdbc/libpq 와 같다 - `postgres` 가 아니다).
  이어 읽기는 키 순서 묶음(500행)이고, 키 값은 글로 넘겨 원본 형식으로 `cast` 한다(BIGINT 는 글로 온다).
  순번(`pg_sequence_last_value`)은 저장점 안에서 읽는다(실패해도 트랜잭션이 깨지지 않게).
- 쓰기(`importer.ts`, `plan.ts`): 옮길 테이블/컬럼은 **`db/schema.ts` 에서 읽는다**(Drizzle `getTableConfig`) - 컬럼을
  더하면 이전기에서 할 일이 없다(원본에 없으면 기본값).
  새 테이블은 `plan.ts` 의 `ORDER` 에 넣는다(빠지면 시험이 실패).
  원본에 `bot_setting` 이 없으면(엉뚱한 DB/스키마) 멈춘다 - 그냥 두면 0건을 「옮겼다」 하고 `--replace` 가 지금 데이터를 지운다.
  트랜잭션 하나(중간에 실패하면 시작 전 그대로 - SQLite 가 스스로 되돌린 오류면 ROLLBACK 하지 않는다),
  id 그대로 + 원본 순번이 더 앞서 있으면 그 번호까지 쓴 것으로(`sqlite_sequence`).
  옛 판이 기동 때 바꾸던 옛 이름/값을 옮기면서 바꾼다: `issue_iid`->`issue_number`,
  `mr_url`->`pr_url`(`RENAMED_COLUMNS`), 활동 로그 `GITLAB`->`REMOTE`, 작업 공간 권한 read/edit/full->ask/bypass(`VALUE_CHANGES`).
  꼭 있어야 할 컬럼이 원본에 없으면 쓰기 전에 멈춘다.
  이 홈의 DB 에 데이터가 있으면 멈추고, `--replace` 면 `dev-agent.db.before-import-<시각>` 으로 사본을 뜬 뒤 바꾼다(시각을 붙여 앞
  사본을 덮지 않는다 - 두 번 바꾸면 첫 사본에만 원래 데이터가 있다.
  새 판을 한 번 띄웠으면 기본 스킬/시작 알림이 있어 `--replace` 가 필요하다).
  끝에 `bot_setting.imported_from`(원본/시각)을 남긴다.
  옮긴 뒤(SQLite COMMIT 뒤) 원본 연결 닫기/임시 서버 내리기에서 난 오류는 실패로 알리지 않는다(결과와 경고를 내고 0).
  옮길 테이블 목록은 처음 쓸 때 만든다(`targetTablesOf` - 모듈을 불러올 때 만들면 옮길 수 없는 형식의 컬럼이 생겼을 때 앱 기동이 실패한다).
  초 단위 시각(`integer({mode:'timestamp'})`)은 `timestamp_s`.
- 여기서는 **`sqlite.query()` 를 쓰지 않고 `prepare` + `finalize`**(`withStatement`)/`sqlite.run` 을 쓴다 -
  테이블마다 SQL 이 달라 Bun 의 문장 캐시(20개)를 넘기고, 넘친 문장이 정리되지 않아 `close()` 가 "database is locked" 로 실패했다(실측).
- 설치 점검의 DB 항목: 홈에 `pgdata-embedded/` 가 있는데 `imported_from` 이 없으면 warn +
  `dev-agent --import . --replace`(내장 DB 를 쓰던 설치는 `.env` 에 옛 DB 키가 없어 옛 설정 키 항목이 잡지 못한다.
  설치 점검이 돈다는 것은 새 판이 이미 떠서 기본 데이터를 만들었다는 뜻이라 `--replace` 다).
  옛 DB 키 안내(`boot/legacy-env.ts`)에는 옮기는 명령과 「옮겼으면 이 줄을 지우라」를 적었다.
- 옮기지 않는 것: `.env`(키 이름이 같으니 옛 것을 그대로 둔다), 작업 디렉터리의 파일(질의 첨부/되돌리기 지점/worktree - `ISSUE_WORK_DIR` 를
  같은 곳으로 두면 그대로 쓴다), 옛 DB 폴더(지우지 않는다).
  지금 판에 없는 테이블/컬럼은 보고서에 이름만 남긴다.
- 확인: 단위 시험(`importer*.test.ts` - 가짜 원본), `importer-pg.test.ts`(실제 PostgreSQL - `SLOW_TESTS=1` 이고 실행
  파일이 있을 때: `PG_BIN`, `PGBIN`, `pg_config`/Homebrew/`/usr/lib/postgresql/*/bin`.
  옛 홈을 흉내 내어 옛 판 스키마(`test/fixtures/java-2.8-schema.sql`)를 그대로 싣고 명령줄 `--import` 를 부른다.
  CI 의 Ubuntu/Windows 에서 돈다 - macOS 실행기에는 PostgreSQL 이 없어 건너뛴다).
  실제 옛 판 2.8.0(내장 PostgreSQL 16.4)으로 만든 데이터를 옮겨 화면 API 가 옛 판과 같은 응답을 내는 것까지 손으로 확인했다(macOS).
