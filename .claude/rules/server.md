---
paths:
  - "server/**"
---

# 백엔드 (`server/`)

## 실행

### 띄우기

`server/` 에서 `bun install` 뒤 `bun run dev` 로 띄운다.

- 포트는 `ADMIN_PORT` 이고 기본값은 8777 이다.
- 127.0.0.1 에만 붙는다.
  - 코드: `http/listen.ts`
- 홈은 실행한 현재 디렉터리다. `bun run dev` 면 `server/` 다.
- 홈에 생기는 것은 아래 셋이다. 모두 git 제외다.
  - `.env`
  - `dev-agent.db`
  - `logs/`

### 화면 파일

서버는 `server/static` 을 화면으로 내준다.
이 폴더는 `DEV_AGENT_STATIC_DIR` 로 바꿀 수 있다.

**화면 앱을 먼저 빌드한다.**

1. `web/` 에서 `bun install` 을 돌린다.
2. 이어서 `bun run build` 를 돌린다.
3. 결과는 `server/static/app` 에 생긴다. git 제외다.

빌드 결과와 화면 주소의 관계는 이렇다.

- 빌드 결과가 없으면 화면 주소가 빌드 안내 503 을 낸다.
- 빌드한 실행 파일에는 화면 파일이 들어 있다.
  화면 폴더가 없으면 실행 파일에 넣은 화면을 내준다.
  - 자세한 것: `.claude/rules/release.md`

### Bun 버전

- Bun 버전은 `server/.bun-version` 한 곳에서 정한다. CI 가 이 파일을 읽는다.
- `@types/bun` 도 같은 번호로 고정한다.

### 실행 방식

실행 방식은 둘이다.

| 어디서  | 띄우는 법                         |
|---------|-----------------------------------|
| 서버    | systemd 유닛                      |
| 개발 PC | `bun run dev` 또는 실행 파일 직접 |

- systemd 유닛 파일은 `release/dev-agent.service` 다.
- systemd 유닛은 `DEV_AGENT_RUN_MODE=systemd` 로 띄운다.
- 개발 PC 는 감시자가 없어 화면의 「재시작」은 거부된다.
- 고친 코드는 다시 띄워야 반영된다.
  화면 파일은 예외다. 자세한 것은 `.claude/rules/web.md` 에 있다.

### 설정

설정은 `.env` 와 코드의 기본값으로 이뤄진다.
코드의 기본값은 `config/` 에 있다.

- `.env` 에는 비밀값이 들어가며 git 제외다.
- 예시는 저장소 루트의 `.env.example` 이다.
- **토큰/비밀번호는 절대 커밋하지 않는다.**

### 로그

코드: `log.ts`

로그는 한 줄을 표준 출력과 홈의 `logs/dev-agent.log` 에 함께 남긴다.
수준 설정은 없다.

- 파일에는 `log.*` 로 낸 줄이 간다.
- 파일 로그는 `main.ts` 가 홈을 정한 뒤 `startFileLog` 로 켠다.
  그래서 `log` 만 가져다 쓰는 시험은 파일을 만들지 않는다.
- **줄마다 열고-붙이고-닫는다.**
  파일 손잡이를 쥐고 있으면 Windows 에서 두 가지가 막힌다.
  - 돌려 쓰기, 곧 이름 바꾸기
  - `--check` 의 임시 홈 지우기

#### 돌려 쓰기

- 다음 줄로 10MB 를 넘게 되면 `.1`~`.5` 로 밀고 가장 오래된 것을 지운다.
- 기동 때도 크기를 본다.
- 첫 빈자리까지만 밀고, 지금 파일은 맨 마지막에 옮긴다.
  그래서 도중에 실패해도 지금 파일은 그대로다.
  다시 해도 옛 파일을 더 지우지 않는다.

#### 실패했을 때

| 실패                      | 처리                                           |
|---------------------------|------------------------------------------------|
| 폴더를 못 만듦, 쓰기 실패 | 표준 출력에 경고 한 번, 파일 로그만 끈다       |
| 돌려 쓰기 실패            | 끄지 않는다. 경고 한 번, 지금 파일에 이어 쓴다 |

- 파일 로그를 꺼도 앱은 계속 돈다.
- 실행 중에 로그 폴더가 지워졌으면 다시 만들어 이어 쓴다.
- 돌려 쓰기 실패는 Windows 에서 다른 프로그램이 파일을 쥐고 있을 때 생긴다.
  - 60초마다 다시 해 본다.
  - 성공한 뒤에 다시 실패하면 다시 경고한다.

#### 처리되지 않은 오류

대상은 `uncaughtException`, `unhandledRejection` 이다.
`main.ts` 의 `fatal` 이 스택을 `log.error` 로 남긴 뒤 1 로 끝낸다.

- 처리기가 없을 때의 Bun 도 1 로 끝낸다. 실측이다.
  그래서 종료 코드는 그대로다.
- 그 밖에 Bun 이 직접 표준 오류에 내는 것은 파일에 가지 않는다.

## 확인

### 늘 돌리는 확인

- `bun test`
  - Vitest 가 아니다. `bun:sqlite` 같은 Bun 내장 모듈을 쓰기 때문이다.
  - 오래 걸리는 테스트까지 돌리려면 `SLOW_TESTS=1 bun test`.
- `bun run typecheck`
- `bun run build`
- `dist/dev-agent --check`

`dist/dev-agent --check` 는 아래 순서로 돌고 끝낸다.

1. 임시 홈에서 첫 기동을 한다. 설정 틀과 DB 를 만든다.
2. 빈 포트로 띄운다.
3. 상태 API 를 스스로 불러 본다.
4. 첫 화면을 스스로 불러 본다. `/` -> `/home`, 곧 화면 앱의 첫 문서다.
5. 로그 파일에 한 줄을 써 본다.

실행한 폴더에는 아무것도 남기지 않는다.

### 실제 Claude Code 로 도는 확인

실제 Claude Code 의 haiku 로 돈다.
토큰을 쓰므로 CI 에는 없다.
로그인된 Claude Code 가 필요하다.

| 고친 것                       | 돌릴 명령                           |
|-------------------------------|-------------------------------------|
| 에이전트 엔진, SDK 버전       | `bun run engine:smoke [시험 이름…]` |
| PR 리뷰, **Claude Code 올림** | `bun run engine:smoke review`       |
| 이슈 에이전트 흐름            | `bun run issue:smoke`               |
| 질의 흐름                     | `bun run research:smoke`            |
| 작업 공간 흐름                | `bun run workspace:smoke`           |
| 플랫폼 관리, 스킬 주입        | `bun run maintain:smoke`            |

- `engine:smoke` 는 임시 저장소에서 haiku 를 돌린다.
- PR 리뷰는 감지기/격리/권한을 말한다.
- `engine:smoke review` 는 1분 안팎, $0.02 안팎이 든다.
- 이슈 에이전트 흐름은 상태 기계/git/화면 API/기동 조립을 말한다.
- 각 흐름은 `.claude/rules/` 의 issue-agent, research, workspace, maintain 문서에 있다.

## DB (SQLite)

### 파일과 열기

DB 는 홈 폴더의 `dev-agent.db` 파일 하나다.
WAL 모드라 실행 중에는 옆에 `-wal`, `-shm` 이 생긴다.

- 기동 때 `db/database.ts` 의 `openDatabase` 가 연다. 없으면 만든다.
- 열면서 마이그레이션을 적용한다.
- 상태 API 의 `db` 는 `embedded` 다. 화면은 「내장」으로 보여 준다.

### 스키마 고치기

**스키마는 `db/schema.ts` 한 곳**이다.
고쳤으면 `bun run db:generate <이름>` 을 돌린다.
그러면 아래 넷이 만들어지거나 바뀐다.

- `db/migrations/<번호>_<이름>.sql`
- 목록 `db/migrations/index.ts`
- `db/migrations/meta/_journal.json`
- `db/migrations/meta/<번호>_snapshot.json`

**넷 다 커밋한다.**
스냅샷이 빠지면 다음 생성이 앞 변경을 다시 넣는다.

- SQL 을 손으로 쓰지 않는다.
- 생성을 잊으면 `test/db.test.ts` 의 테스트가 실패한다.
  - 테스트 이름: 「schema.ts 를 고치고 만들지 않은 마이그레이션이 없다」
  - drizzle-kit 으로 마지막 스냅샷과 비교한다.
- **이미 병합된 마이그레이션 파일은 고치거나 지우지 않는다.**
  - 적용 여부를 이름으로만 보기 때문이다.
  - 이름은 `schema_migration` 테이블에 남는다.
  - 고칠 것이 있으면 새 마이그레이션을 더한다.

### 마이그레이션 적용

마이그레이션 SQL 은 폴더에서 읽지 않고 `with { type: 'text' }` 로 가져온다.
실행 파일 하나로 묶으면 폴더가 없기 때문이다.

drizzle 의 `migrate()` 는 쓰지 않는다.
`db/migrate.ts` 가 적용하며, 규칙은 아래와 같다.

- 밀린 마이그레이션 **전부가 트랜잭션 하나**다.
  - 하나라도 실패하면 DB 는 올리기 전 그대로다.
  - 반쯤 올라간 DB 가 없으니, 다시 띄워도 사본이 올리기 전 모습이다.
- 모르는 마이그레이션이 적용된 DB 는 손대지 않고 기동을 멈춘다.
  더 새 버전이 쓰던 DB 가 이렇다.
- 쓰던 DB 를 올릴 때는 적용 전 사본을 `dev-agent.db.before-upgrade` 로 떠 둔다.
- 적용하는 동안 외래 키 검사를 끄고, 끝에 `foreign_key_check` 를 돌린다.
  - SQLite 는 트랜잭션 안의 `PRAGMA foreign_keys=OFF` 를 무시한다.
  - 외래 키가 켜진 채 테이블을 다시 만들면 자식 행이 지워진다.

### 기동 순서

코드: `main.ts`

**기동 순서는 포트 -> DB 다.**
**이 순서를 바꾸지 말 것.**

- 같은 홈에서 이미 도는 인스턴스가 있으면 포트에서 멈춘다.
- 그래서 그 인스턴스의 DB 를 새 버전이 먼저 올려 버리지 않는다.
- 포트를 다르게 준 두 인스턴스가 같은 홈을 쓰는 것까지는 막지 않는다.

### 형식

| 값      | 형식                                        |
|---------|---------------------------------------------|
| 시각    | 밀리초 정수                                 |
| 참/거짓 | 0/1                                         |
| 글 길이 | DB 에 제한을 두지 않는다                    |
| id      | AUTOINCREMENT. 지운 번호를 다시 쓰지 않는다 |

- 시각은 코드에서 `Date` 로, API 응답에서 ISO 문자열 `…Z` 로 다룬다.
- 테이블/컬럼 이름은 옛 판 2.x 와 같다.
  데이터 이전 도구가 그대로 옮기기 때문이다.

### macOS 의 SQLite

**macOS 에서는 `bun:sqlite` 가 OS 의 SQLite 를 쓴다.**
실측 근거는 컴파일 옵션에 있는 `BUG_COMPATIBLE_20160819`, `ENABLE_SQLLOG` 다.

그래서 SQLite 버전이 사용자의 macOS 버전을 따른다.
macOS 13 은 3.39 다.

- 스키마/질의에 새 SQL 기능을 쓰기 전에 도입 버전을 확인한다.
- 시각 기본값에 `unixepoch('subsec')` 대신 `julianday` 식을 쓴 이유다.
  `unixepoch('subsec')` 는 3.42 에 들어왔다.
- macOS 에서는 정상 종료 뒤에도 `-wal`, `-shm` 파일이 남는다.
  Apple 판의 동작이며 문제가 아니다.

### 사본 뜨기

실행 중에는 파일을 그냥 복사하지 않는다.
`-wal` 에 아직 합쳐지지 않은 내용이 있기 때문이다.

- 앱을 끄고 `dev-agent.db` 를 복사한다.
- 실행 중이면 `sqlite3 dev-agent.db ".backup 사본.db"` 를 쓴다.
- 코드에서는 `db/migrate.ts` 의 `snapshot` 을 쓴다. `VACUUM INTO` 로 뜬다.

### 연결 쓰기

- 기능 코드는 `AppDatabase.db` 를 쓴다. Drizzle 로 형식이 붙은 질의다.
- 원본 연결 `sqlite` 는 아래에만 쓴다.
  - 마이그레이션, 사본, 닫기
  - 데이터 이전: `importer/`, 자세한 것은 `.claude/rules/importer.md`
- 테스트는 `openMemoryDatabase()` 를 쓴다.

### 문장 정리

**문장은 정리(`finalize`)되어야 한다.**
정리하지 않은 문장이 남으면 `close()` 뒤에도 연결이 실제로 닫히지 않는다.
그러면 Windows 에서 DB 파일이 잠긴 채 남는다.
CI 실측: 닫은 뒤 폴더 삭제가 `EBUSY` 로 실패했다.

Drizzle 은 질의마다 `prepare` 를 부르고 정리하지 않는다.
그래서 `db/database.ts` 의 `StatementCache` 가 문장을 관리한다.

- 같은 SQL 의 문장을 다시 쓴다.
- 최근 500개를 기억하고, 밀려난 것은 바로 정리한다.
- 닫을 때 모두 정리한다.
- Drizzle 에 원본 연결을 직접 넘기지 말 것.
- Drizzle 의 `.prepare()` 는 쓰지 말 것. 문장을 들고 있다가 나중에 실행하는 방식이다.

#### Bun 의 문장 기억

**Bun 의 `sqlite.query()` 는 문장을 20개까지만 기억한다.**
**그 뒤로는 기억하지도 정리하지도 않는 문장을 돌려준다.**
근거는 `Database.MAX_QUERY_CACHE_SIZE` 와 실측이다.

예전에는 Drizzle 을 이것으로 돌렸다.
질의 모양이 20개를 넘는 앱에서 닫기가 "database is locked" 로 실패했다.

- 그래서 원본 연결의 `query()` 는 마이그레이션처럼 문장 몇 개만 쓰는 곳에만 쓴다.
- 많이 돌릴 것은 `prepare` 한 뒤 바로 `finalize` 한다.
- `AppDatabase.close()` 는 남은 문장이 있으면 경고를 찍는다.

### 설정 테이블

`setting/settings.ts` 의 `Settings` 가 `bot_setting` 전체를 메모리에 두고 읽는다.

- 이 저장소만 `bot_setting` 에 쓴다.
- 그래서 `bot_setting` 을 다른 곳에서 직접 고치지 말 것.
- 키별 읽기/쓰기는 그 기능 쪽에 둔다.
  - 예: `issue/projects.ts` 의 `readIssueProjects`, `writeIssueProjects`
  - 예: `setting/agent-settings.ts`

## 첫 기동

### `.env` 틀

`.env` 가 없으면 `boot/env-template.ts` 가 틀(`boot/env.template`)을 만든다.
만든 파일의 권한은 600 이다.

- 틀에 값이 채워진 키는 `ISSUE_ENABLED=false` 하나뿐이어야 한다.
- 새 키는 주석이나 빈 값으로 넣는다.
- **필수 설정에 기본값 없는 자리를 만들지 않는다.** 설정 없이 첫 기동이 실패한다.

### 옛 설정 키 알림

`boot/legacy-env.ts` 가 더 읽지 않는 키를 이름만 모아 기동 로그로 알린다.

| 키                            | 어디서 찾나                |
|-------------------------------|----------------------------|
| `GITLAB_*`                    | `.env` 와 OS 환경변수 양쪽 |
| `DB_*`, `SPRING_DATASOURCE_*` | `.env` 에서만              |

- `DB_*` 등을 `.env` 에서만 보는 이유가 있다.
  `DB_URL` 같은 이름은 다른 프로젝트가 셸에 흔히 내보내 둔다.
- 설치 점검의 옛 설정 키 항목도 같은 목록을 보여 준다.
  - 코드: `ops/doctor.ts` 의 `legacyEnvCheck`

## 코드 작업 규칙

### 언어와 스타일

- 주석/메시지/문서는 한국어로 쓴다.
- 코드 식별자는 영어로 쓴다.
- 기존 파일의 스타일을 따른다.

### 단위 테스트

**단위 테스트**는 `server/test` 에 두고 `bun test` 로 돌린다.

- 상태 기계/서비스는 `test/support/` 의 하네스로 돌린다.
  - 진짜: 저장소, 이벤트, 알림함. 메모리 DB 를 쓴다.
  - 가짜: 외부만. GitHub, git, 에이전트, 검사가 외부다.
  - 기능별 하네스는 `.claude/rules/` 의 각 기능 문서 「시험」 항목에 있다.
- 전부 통과시킨 뒤 빌드한다.

### 새 설정 키

**새 설정 키**를 더할 때는 아래를 함께 고친다.

- 기능별 `config/<기능>.ts`: 읽기와 기본값
  - `config/config.ts` 의 `loadConfig` 가 부른다.
  - 읽는 순서는 OS 환경변수 -> `.env` 다.
- `.env.example`
- README 표

비밀 값이면 `platform/child-env.ts` 의 `SECRET_KEYS` 에도 더한다.

### 상태 전이와 스키마

- 상태 전이는 반드시 `IssueAgentService` 의 `#transition` 을 거친다.
  이 함수가 이벤트를 기록하고 확인 대기 세대를 올린다.
- DB 스키마 변경은 `db/schema.ts` 를 고치고 `bun run db:generate` 를 돌린다.
  자세한 것은 이 문서의 DB 절에 있다.

### 접근 보호

**접근 보호는 `http/access-control.ts` 의 `checkAccess` 한 곳**이 맡는다.
`http/app.ts` 의 `createHandler` 가 이것을 **라우터 앞**에 둔다.

- 경로 표기와 무관하게 모든 요청이 지나가게 하려는 것이다.
  - 경로 표기 예: `/api;x/…`, `/%61pi/…`
- 그러니 Hono 미들웨어로 옮기지 말 것.

검사는 Host 확인과 Origin 확인, 둘이다.

#### 1. Host 확인

모든 요청이 대상이다.
호스트가 아래 중 하나가 아니면 403 이다.

- 이 PC: localhost/127.0.0.1/[::1]
- `ACCESS_ALLOWED_HOSTS` 의 호스트
- `ACCESS_ALLOWED_ORIGINS` 의 호스트

DNS rebinding 으로 GET 응답을 읽어 가는 것을 막는다. 예: 작업 공간의 파일 내용.

#### 2. Origin 확인

GET/HEAD/OPTIONS 가 아닌 요청은 경로와 무관하게 확인한다.
Origin 이 루프백이거나 `ACCESS_ALLOWED_ORIGINS` 여야 한다.

- 그래서 **새 POST 라우트에 Origin 확인을 따로 넣지 않는다**.
- Origin 이 없는 요청은 통과한다. 예: curl, 세션의 로컬 API 호출.
- 그것도 막아야 하는 라우트만 `fromPage(req)` 를 확인한다.
  작업 공간의 실행 전 확인 허용/거부, 요청별 되돌리기가 그렇다.

### 자식 프로세스 환경

자식 프로세스를 띄우는 코드는 환경을 `platform/child-env.ts` 의 `cleanEnv()` 로 만든다.
`cleanEnv()` 는 앱 비밀 변수를 뺀다.
앱이 일부러 넣는 값은 정리 뒤에 얹는다. MCP 값 등이 그렇다.

`test/child-env.test.ts` 가 `src/`, `scripts/` 의 파일을 확인한다.

- 대상 파일은 아래 넷 중 하나를 쓰는 파일이다.
  - Bun 의 spawn
  - 셸 `$`
  - `child_process`
  - Claude Agent SDK
- 확인 내용은 파일에 `cleanEnv` 가 있는지다.
- 테스트는 파일에 그 이름이 있는지만 본다.
  호출마다 환경을 넘겼는지는 리뷰에서 본다.
- Agent SDK 는 `env` 를 주지 않으면 `process.env` 를 통째로 넘긴다.

### OS 차이

OS 차이는 `platform/os.ts` 로 다룬다.
쓸 함수는 `viaShell`, `shellLine` 이다.
`cmd /c` 를 직접 쓰지 말 것.

### 같은 경로 판정

**두 경로가 같은 곳인지는 글자로 비교하지 말고 `platform/real-path.ts` 의 `sameFile` 로 본다.**
실제 경로는 `realPath`, `realPathOr` 로 구한다.

Bun 의 `realpathSync` 는 Windows 의 짧은 이름을 펴지 않는다.
짧은 이름은 `C:\Users\RUNNER~1\…` 같은 모양이다.
git 은 긴 이름으로 적는다.
그래서 worktree 의 `.git` 확인이 멀쩡한 worktree 를 전부 거부했다.
CI 실측이며, Windows 의 임시 폴더가 짧은 이름이다.

- `sameFile` 은 `realpathSync.native` 로 구한 경로가 달라도 파일 번호가 같으면 같다고 본다.
  둘 중 어느 쪽이 Windows 에서 통하게 했는지는 나눠 재지 않았다.
- 시험에서 기대 경로를 만들 때도 `realPath` 를 쓴다.
  그러지 않으면 `realPath` 로 경로를 구하는 코드와 Windows 에서만 어긋난다. CI 실측이다.

### 서버 띄우기

**서버는 `http/listen.ts` 의 `listen` 으로만 띄운다.**
**`Bun.serve` 를 직접 부르지 말 것.**

Bun 의 기본 유휴 제한 10초가 조용한 연결을 끊는다.
실측: 12초는 넘기고 16초에 끊긴다.

- 실시간 이벤트 연결이 끊겨 화면이 「재연결 중」을 오간다. 이 연결의 ping 은 20초다.
- 오래 걸리는 요청은 응답 없이 끊긴다. 예: 이슈 스캔, GitHub 조회.
- `listen` 이 `idleTimeout: 0` 으로 이 제한을 끈다.
- 이것을 잡는 테스트는 `test/listen.test.ts` 이고 17초 걸린다.
  `SLOW_TESTS=1` 일 때만 돌며, CI 는 켠다.

### 타이머

**기다림을 푸는 타이머를 `unref()` 하지 말 것.**
**`AbortSignal.timeout()` 도 쓰지 말 것.** 그 타이머도 프로세스를 붙잡지 않는다.

Windows 의 Bun 은 `unref` 한 타이머만 남은 기다림을 풀지 않았다.
CI 실측은 아래와 같다.

- 작업 공간 확인 대기의 시간 초과 시험이 30분 넘게 멈췄다.
- 구독 API 의 응답 시간 초과 시험이 15분 상한까지 멈췄다.

CI 의 단위 테스트 단계에는 15분 상한이 있다.

- HTTP 상한은 `platform/deadline.ts` 의 `deadline`, `withDeadline` 을 쓴다.
  보통 타이머로 끊고, 끝나면 지운다.
- `unref` 는 아무도 기다리지 않는 타이머에만 쓴다.
  예: 주기 작업, 곧 `platform/schedule.ts` 의 `repeat`

### 주기 작업

주기 작업은 `platform/schedule.ts` 의 `repeat` 을 쓴다.

- 앞 실행이 끝난 뒤 다음을 건다. 그래서 겹치지 않는다.
- 타이머는 프로세스를 붙잡지 않는다.

### 화면 API 라우트

요청 값은 `http/params.ts` 의 `Params` 로 읽는다.

- 주소의 질의와 폼 본문을 읽는다.
- 빠진 필수 값과 잘못된 숫자는 400 이다.
- 경로의 id 는 `pathId` 로 읽는다.

라우트를 만들 때는 아래를 따른다.

- 받을 수 없는 입력은 `platform/input-error.ts` 의 `InputError` 를 던진다.
  라우트가 이것을 `{ok:false, result}` 로 돌려준다.
- 새 라우트 묶음은 `(app: Hono) => void` 로 만든다.
  `createServices` 의 `routes` 에 더한다.

실시간 이벤트 `/api/agent/stream` 은 `http/sse.ts` 의 `sseResponse` 를 쓴다.

- 20초마다 ping 을 보낸다.
- 밀린 것이 5,000건을 넘으면 끊는다. 브라우저가 다시 붙는다.

### 조립과 기동

**조립은 `boot/services.ts` 한 곳**이다.
어댑터를 고르는 곳은 여기뿐이다.
어댑터는 `agent/claude/*` 와 메신저다.

`main.ts` 는 아래 순서로 돈다.

1. 포트
2. DB
3. `createServices`
4. `services.start()`: 작업 중이던 세션을 실패로 닫고 주기 작업을 시작한다.
5. 요청 받기

작업 디렉터리 `ISSUE_WORK_DIR` 의 기본값은 `work` 다.
이 경로는 **홈 기준** 상대 경로다.
실행한 폴더 기준이 아니다.

### 정적 파일

- `http/static.ts` 의 `serveStatic` 은 링크를 푼 실제 경로로 폴더 안인지 다시 확인한다.
- `resolveInside` 는 경로 글자만 본다.
  그래서 다른 곳에서 쓸 때도 실제 경로 확인을 함께 넣는다. 예: 작업 공간 파일 조회.

### 상태 API

코드: `boot/services.ts` 의 `StatusSources`

`/api/system/status` 의 `busy`, `setup`, `db` 는 `boot/services.ts` 가 채운다.

`busy` 는 아래를 더한 수다.

- 작업 중인 이슈 세션 수
- 실행 중인 질의: 1
- 작업 공간의 요청: 줄 선 것 포함
- 플랫폼 관리 요청: 1

`setup` 은 아래 문구를 담는다.

| 조건                      | 문구                                |
|---------------------------|-------------------------------------|
| 이슈 에이전트가 꺼져 있음 | 「GitHub 연결(이슈 에이전트·질의)」 |
| 메신저가 없음             | 「메신저 연결(선택)」               |

### `.env` 읽기

**Bun 의 자동 `.env` 읽기는 끈다.**
Bun 은 값 안의 `$이름` 을 환경변수로 풀어 버린다.
실측: `B=pa$HOME` 이 `pa/Users/…` 가 된다.
그러면 토큰/비밀번호가 조용히 바뀐다.

`.env` 는 `config/env.ts` 의 `readEnvFile` 이 읽는다.
따옴표로 감싼 값 안의 ` #` 은 주석으로 자르지 않는다.

자동 읽기를 끄는 곳은 아래와 같다.

- 실행 스크립트는 `--no-env-file` 을 붙인다.
- 빌드는 `--no-compile-autoload-dotenv` 를 붙인다.
- `bun run src/main.ts` 를 플래그 없이 직접 돌리지 말 것.
- `.ts` 를 실행하는 `package.json` 스크립트는 모두 `--no-env-file` 을 붙인다. 테스트가 확인한다.
- 자식으로 Bun 을 띄울 때도 같다.
  `bunx` 대신 `process.execPath --no-env-file <파일>` 을 쓴다.
  - 예: `scripts/db-generate.ts`
