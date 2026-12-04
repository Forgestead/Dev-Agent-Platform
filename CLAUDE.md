# Dev Agent — Claude 작업 가이드

**Dev Agent** 는 로컬에서 도는 에이전트 운용 플랫폼이다: GitHub 이슈 수정 에이전트 + 메신저 봇(선택, `MessengerPort` 어댑터) + 질의·루틴을 한 Spring Boot 앱에 담았다. 제품 이름은 Dev Agent 하나만 쓴다(패키지 `io.github.lib0823.devagent`, jar 이름 `dev-agent`).
이 문서는 이 저장소에서 작업하는 Claude(및 사람)가 먼저 알아야 할 것만 적는다. 상세는 `README.md`.

## 한눈에

| 구성 | 패키지 | 역할 |
|---|---|---|
| 메신저 명령 | `messenger/ command/ llm/` | 자기 대화 새 글 수신(`MessengerReceiver`)·알림/답 전송, 첫 단어로 `이슈 …`·`질문 …` 명령 분기(`MessengerCommandRouter`). 방 목록·다른 방 읽기·그룹 전송·요약·멘션·문서 RAG 는 없다(2.0.0) |
| 이슈 에이전트 | `issue/` | 라벨(`ai-fix`) 이슈를 분석→설계 확인→수정→검증(봇 검사+독립 리뷰, 자동 재수정)→리뷰 확인→컨벤션 브랜치(`fix/123456`) 푸시→Draft MR(→develop). 자기방 대화형 확인 |
| 질의(리서치) | `research/`, `static/research.html`, `admin/ResearchController` | 「리서치」 탭/`질문 batch: …`: 대상 프로젝트 읽기 전용 worktree 에서 소스를 훑어 마크다운 문서로 답(수정·빌드 없음). 후속 질문은 같은 세션 `--resume`. 이슈 워커와 분리된 단일 워커 |
| 에이전트 대시보드 | `static/agent.html`, `admin/AgentMonitorController` | 스테퍼·실시간 활동 로그(SSE)·설계안/변경요약·diff·스크린샷·진행/중단/피드백 |
| 루틴(예약 질의) | `routine/`, `admin/RoutineController` | 요일·시각마다 같은 질문을 질의 워크플로우에 접수(1분 틱). 리서치 탭 "예약" · 루틴 목록 |
| 기동·배포 | `boot/`, `admin/SystemController`, `ops/Doctor` | `.env` 틀·메신저 없음 모드·내장 DB(`Bootstrap`/`EmbeddedDb`), 설치 점검·재시작·구성 묶음 |
| 알림함 | `notify/`, `admin/NotificationController`, `ui.js` | 상단 종 버튼(Alt+N): 화면 토스트 기록(localStorage) + 플랫폼 알림(이슈·질의·작업 공간·플랫폼 관리·시스템, `notification` 테이블)을 합쳐 보여 준다. 메신저와 독립 |
| 작업 공간 | `workspace/`, `admin/WorkspaceController`·`WorkspaceAskController`, `static/workspace.html` | 「작업 공간」 탭(Alt+4): 사용자가 등록한 폴더를 작업 디렉터리로 한 Claude 세션과 대화하며 파일 수정·명령 실행(이슈·GitHub 없이 바로, 코드 저장소가 아니어도 됨). 메신저 `작업 …` |
| 플랫폼 관리 | `maintain/`, `admin/MaintainController`, `ui.js`(mt*) | 상단 렌치 버튼(Alt+M) 채팅 창: 이 저장소를 작업 디렉터리로 한 Claude 세션이 플랫폼 자체의 버그 확인·수정·빌드·커밋·스킬 등록. 푸시·재시작은 창의 버튼 |

LLM 호출은 전부 **Claude Code CLI(headless)** 다. 코딩은 저장소 worktree 에서 `claude -p --session-id/--resume`(`agent/claude/ClaudeCliAgent`). API 키 없음(구독 로그인).

**포트-어댑터 구조(11-16)**: 코어는 포트만 의존한다 — `messenger/MessengerPort`(자기 대화 받기·보내기만 — 방 목록·다른 방 읽기·그룹 전송 없음. 알림 유형 켜고 끄기는 코어 `MessengerService`), `agent/CodingAgent`. 구현체는 `messenger/none/`(메신저 없음 — 기본), `messenger/telegram/`(Telegram 봇 1:1 대화), `agent/claude/` 에만 있고 `platform.messenger|coding-agent` 값(`@ConditionalOnProperty`, 기본 none/claude-cli)으로 하나씩 뜬다. 활성 구현체 `GET /api/platform`. **코어 패키지(issue/research/command/admin)에서 어댑터 클래스(`ClaudeCli*`, 메신저 어댑터)를 직접 참조하지 말 것.** **메신저의 사용자·메시지 id 는 어댑터가 정하는 문자열**이다(Slack `ts`, Discord snowflake 등): 코어는 같은지만 비교한다. `receiveSelf` 는 자기 대화의 새 글을 시간순으로 돌려주고 글마다 `cursorAfter` 를 준다(코어는 커서를 해석하지 않고 `bot_setting.messenger_cursor.<provider>` 에 저장만 한다). 새 메신저/코딩 에이전트는 포트 구현 빈 추가 + 설정값 변경. 모든 포트는 `health()`(즉시 응답, 호출 없음, `platform/PortHealth`·`CallStats`)를 구현해야 하고 코딩 에이전트 포트는 토큰 없는 `selfTest()` 도 — 플랫폼 탭 "연동" 카드(`PlatformController`: `GET /api/platform`, `POST /api/platform/test?port=`)가 이를 보여 준다. 구현체 전환·자격증명은 화면에 두지 않는다(.env + 재시작).

## Git 작업 규칙 (이 저장소)

이 저장소 자체를 고칠 때의 규칙이다. 이슈 에이전트가 **대상 프로젝트**에 쓰는 브랜치·커밋 규칙(`issue.convention`, 아래 이슈 에이전트 절)과는 별개다. 브랜치 이름·커밋 메시지·PR 의 제목과 본문은 한국어로 쓴다(브랜치 이름만 영문).

### 개발을 맡았을 때의 흐름

"이거 개발하자", "이 버그 고쳐 줘"처럼 일을 맡으면 따로 묻지 않고 아래 순서대로 **PR 을 올리고 리뷰를 반영하는 데까지** 한다. 병합은 하지 않는다.

1. **시작**: `git fetch origin` 을 하고 지금 브랜치를 본다.
   - `main` 이면 최신 `origin/main` 에서 새 브랜치를 딴다(이름은 아래 규칙대로).
   - 이미 같은 일을 하던 작업 브랜치면 거기서 이어 간다.
   - 다른 일의 브랜치에 있거나 커밋하지 않은 변경이 남아 있으면, 손대기 전에 어떻게 할지 묻는다.
2. **구현**: 테스트를 함께 쓴다(단위 테스트 규칙은 코드 작업 규칙 절).
3. **커밋**: 뜻이 하나인 단위로 나눠 커밋한다(아래 커밋 메시지 규칙).
   - 사용자에게 보이는 변경이면 `build.gradle` 의 `version` 도 올린다(아래 버전 절).
   - 문서도 같은 PR 에서 고친다(아래 「문서는 코드와 같은 PR 에서」).
4. **확인**: 아래 「PR 전 확인」을 돌린다. 실패하면 고친 뒤 다시 돌리고, 고칠 수 없는 실패는 PR 본문에 그대로 적는다.
5. **푸시와 PR**: `git push -u origin <브랜치>` 를 하고 `gh pr create --base main` 으로 PR 을 연다(제목·본문은 아래 PR 규칙). 확인을 다 끝내지 못했으면 `--draft` 로 연다.
6. **리뷰**: 코드를 바꾼 PR 이면 아래 「병합 전 코드 리뷰」를 한다. 문서·주석·문구만 바꾼 PR 은 생략한다.
7. **보고**: PR 주소, 확인 결과, 리뷰 결과, 남은 일을 사용자에게 알린다.
8. **병합은 사람이 시킬 때만** 한다.
   - `gh pr merge <번호> --merge` 로 합친다.
   - 버전을 올린 PR 이면 아래 「버전 태그와 릴리스」를 한다.
   - `git checkout main && git pull --ff-only` 을 하고, 로컬 브랜치를 `git branch -d <브랜치>` 로 지운다. 원격 브랜치는 GitHub 이 자동으로 지운다(`delete_branch_on_merge`).

플랫폼 관리 창(렌치 버튼)의 세션은 `git push` 가 막혀 있다. 3단계(커밋)까지만 하고, 푸시는 창의 「푸시」 버튼으로, PR 은 사람에게 맡긴다. 저장소가 `main` 에 있으면 「푸시」가 거부되니 브랜치부터 딴다.

### 브랜치 이름

`<종류>/<요약>` — 예: `feature/workspace-routine`, `fix/home-callout-overflow`, `docs/git-rules`.

- **종류**: 커밋 type 과 짝을 맞춘다.
  - `feature/` — 기능 추가(`feat`)
  - `fix/` — 버그 수정(`fix`)
  - `refactor/` — 동작이 바뀌지 않는 구조 정리(`refactor`)
  - `docs/` — 문서만(`docs`)
  - `test/` — 테스트만(`test`)
  - `ci/` — CI·배포 설정(`ci`)
  - `chore/` — 빌드·의존성·잡일(`build`·`chore`)
  - 여러 종류가 섞이면 가장 큰 쪽을 고른다.
- **요약**: 영문 소문자, 낱말은 `-` 로 잇고 2~5 낱말. 무엇을 하는지가 보이게 쓴다(`fix/bug` 처럼 뭉뚱그리지 않는다). GitHub 이슈가 있으면 번호를 앞에 붙인다(`fix/42-telegram-retry`).
- 한 브랜치에는 한 가지 일만 담는다. 하다가 다른 일이 생기면 브랜치를 따로 딴다.

### 커밋 메시지

```
<type>(<scope>): <제목>

<본문 — 무엇을, 왜. 줄마다 72자 안팎>
```

- **type**: `feat`·`fix`·`refactor`·`docs`·`test`·`build`·`ci`·`chore`·`style`.
- **scope**: 선택. 바뀐 패키지나 기능 이름을 쓴다(`workspace`·`issue`·`research`·`messenger`·`agent`·`ui` 등).
- **제목**: 한국어 한 줄, 72자 이내, 마침표 없이. "~ 추가", "~ 수정", "~ 하게"처럼 무엇이 달라지는지가 보이게 쓴다. 지시서 번호(T-번호)나 이슈 번호, 올린 버전이 있으면 끝 괄호에 둔다 — 예: `feat: Telegram / 명령 메뉴 추가 (T-035, 2.6.0)`, `fix(workspace): 되돌린 파일에 지금 시각 달기 (2.8.1)`.
- **본문**: 제목으로 다 말할 수 있으면 생략한다. 바꾼 이유, 사용자에게 보이는 변화, 호환성이 깨지는 것(설정 키·DB·실행 방식)은 본문에 적는다.

### 문서는 코드와 같은 PR 에서

- 구조·동작·이름을 바꾸거나 지우면, 같은 PR 에서 `CLAUDE.md` 의 해당 설명도 고친다. 이름은 클래스·메서드·API 경로·설정 키·테이블·화면 단축키 같은 것이다. 없어진 것을 가리키는 설명은 지운다.
  - 바꾼 이름으로 `grep -n '<이름>' CLAUDE.md README.md` 를 돌려 찾는다.
  - 이유: 낡은 설명이 남으면 다음 세션이 그것을 믿고 없는 코드를 부른다. 2.8.0 병합 때 이미 지워진 `SystemController.foreign` 설명이 main 의 `CLAUDE.md` 에 남아 있었다.
- 사용자가 보는 기능·설정·명령이 바뀌면 `README.md` 도 고친다. 새 설정 키는 코드 작업 규칙 절의 네 곳(`*Properties`·`application.yml`·`.env.example`·README 표)을 함께 고친다.
- 실측으로 알게 된 함정(재현 조건과 피하는 법)은 「이 환경에서 확인된 함정」 절에 한 줄로 남긴다.

### PR

- **제목**: 브랜치를 대표하는 커밋 제목과 같은 형식으로 쓴다(`type(scope): 제목 (T-번호, 버전)`). 커밋이 여럿이면 전체를 한 줄로 요약한다.
- **본문**: `.github/pull_request_template.md` 의 틀을 따른다(요약 / 변경 내용 / 확인 / 주의·남은 일 / 관련). 비는 절은 "없음"이라고 적고, 절 자체를 지우지 않는다.
- base 는 항상 `main` 이다. PR 하나에는 한 가지 일만 담는다.
- **병합은 머지 커밋**으로만 한다(`--merge`). 스쿼시·리베이스로 합치지 않는다. 브랜치의 커밋을 이력에 그대로 남기려는 것이다 — 따로 자란 줄기를 스쿼시로 합치면, 원래 브랜치를 지운 뒤 그 커밋들이 사라진다(2.8.0 legacy 병합).
- 브랜치를 손으로 지울 때는 먼저 `git rev-list --count origin/main..<브랜치>` 가 0 인지(그 브랜치에만 있는 커밋이 없는지) 확인한다.

### main 이 앞서 나갔을 때

- PR 을 연 뒤 main 에 다른 PR 이 들어왔고 충돌이 나거나 그 변경이 필요하면, 작업 브랜치에서 `git fetch origin && git merge origin/main` 으로 따라잡는다.
  - 충돌도 작업 브랜치에서 풀고, 다시 「PR 전 확인」을 돌린 뒤 푸시한다.
  - 이 병합 커밋의 메시지는 git 기본값 그대로 둔다.
- **rebase 는 쓰지 않는다.** 이미 푸시한 브랜치를 rebase 하면 강제 푸시가 필요해진다.
- **버전이 겹치면 다시 올린다.** main 의 `version` 이 이 PR 이 올린 번호와 같거나 더 높아졌으면, 따라잡은 뒤 버전 절 기준으로 다시 올린다(예: main 이 2.8.1 이 됐으면 이 PR 은 2.8.2 또는 2.9.0). 이때 PR 제목의 버전 괄호도 고친다. 이미 푸시한 커밋의 제목은 고치지 않는다.

### PR 전 확인

- `gradlew test bootJar` 통과. 환경 탓에 실패하는 테스트가 있으면 무엇인지, `main` 에서도 실패하는지 PR 본문에 적는다.
- `server/` 를 바꿨으면 `server/` 에서 `bun test`·`bun run typecheck`·`bun run build` 통과, `dist/dev-agent --check` 가 상태를 찍고 끝나는지 본다. PR 을 올리면 GitHub Actions(`server.yml`)가 같은 것을 Linux·macOS·Windows 에서 돌린다.
- 바꾼 화면 스크립트는 `node --check` 통과.
- 화면·API 를 바꿨으면 e2e core 를 돌린다.
  - `QA_HOME=<e2e/test-results 밖의 폴더> e2e/scripts/start-app.sh` 로 QA 인스턴스(포트 8778)를 띄운다.
  - `QA_BASE_URL=http://127.0.0.1:8778 npx playwright test core`(`e2e/` 에서) 를 돌린다.
  - 끝나면 `e2e/scripts/stop-app.sh`.
  - **`QA_HOME` 을 `e2e/test-results` 밖에 두는 이유**: Playwright 가 시작할 때 그 폴더를 비우면서 QA 의 내장 DB 까지 지운다(그러면 DB 오류로 대부분 실패한다).
- 위 「문서는 코드와 같은 PR 에서」를 지켰는지 본다.

### 병합 전 코드 리뷰

- 코드를 바꾼 PR 은 PR 을 연 뒤, 병합을 요청하기 전에 Claude Code 의 `/code-review <PR 번호>` 로 리뷰한다. 수준은 기본값(high 이하)으로 하고, max·ultra 는 사람이 시킬 때만 쓴다. 그 스킬이 없는 환경에서는 새 세션이 PR diff 를 처음부터 따로 읽고 검토한다.
- 지적은 하나씩 코드에서 확인한다.
  - 맞으면 같은 브랜치에 커밋으로 고치고, 가능하면 회귀 테스트를 더한다.
  - 틀렸거나 의도된 동작이면 고치지 않고 이유를 적는다.
- 끝나면 PR 코멘트로 「지적 / 처리(반영·보류) / 이유」 표와 다시 돌린 확인 결과를 남긴다(예: PR #1 의 리뷰 코멘트).
- 2.8.0 병합 때 이 리뷰가 「확인 후 실행」을 우회하는 MCP 호출 같은 중요한 문제 5건을 잡았다.

### 버전 태그와 릴리스

- 버전을 올린 PR 을 병합하면 그 병합 커밋에 `v<버전>` 태그를 달고 GitHub 릴리스를 만든다. 사람이 병합을 시키면 이 단계까지 함께 한다.
  - `gh release create v<버전> --target <병합 커밋 SHA> --title "v<버전>" --notes-file <노트 파일>`
  - **노트**는 한국어로 쓴다. PR 의 요약 / 변경 내용 / 주의 절을 옮기고, PR 링크를 단다.
- 버전을 올리지 않은 PR(문서·내부 정리)은 태그를 달지 않는다. 같은 버전 태그가 이미 있으면 만들지 않는다.
- 태그는 옮기거나 지우지 않는다. 잘못 달았으면 사람에게 알린다.

### 하지 않는 것

- **`main` 에 직접 푸시하지 않는다.** GitHub 브랜치 보호로 막혀 있다(관리자 포함, PR 필수·승인 0, 강제 푸시·삭제 금지).
- 강제 푸시(`--force`)와 이미 푸시한 브랜치의 rebase 는 하지 않는다. PR 을 연 뒤에는 커밋을 더해서 고친다.
- PR 병합, 브랜치 삭제(병합 뒤 로컬 정리는 제외), GitHub 설정 변경은 사람이 시킬 때만 한다.
- `.env`·토큰·비밀번호는 절대 커밋하지 않는다. 커밋 전에 `git status` 로 올라가는 파일을 확인한다.

## TypeScript 백엔드 전환 (`server/`, 3.0.0 준비)

백엔드를 Java·Spring 에서 TypeScript·Bun·Hono 로 옮기는 중이다(DB 는 SQLite, 엔진은 Claude Agent SDK, 화면은 그 뒤에 React). 목적은 설치형 제품의 품질이다: JDK 없이 실행 파일 하나로 설치, 빠른 기동. 계획과 작업 목록은 조직 프로젝트 「Dev Agent 스택 전환」(비공개)에 있다. **전환이 끝날 때까지 릴리스와 실제 실행은 Java(`src/`)다** — 이 문서의 다른 절은 Java 기준이다.

- **전환 규칙**
  - API 경로·요청·응답과 `.env` 키 이름을 그대로 둔다. 지금 화면과 e2e 가 새 백엔드의 합격 기준이다.
  - 전환 동안 Java 쪽에는 버그 수정만 한다. 고친 것은 `server/` 에도 반영한다.
  - 기능을 옮길 때 그 기능의 단위 테스트도 함께 옮긴다(테스트가 그 기능의 명세다).
  - 옮긴 기능의 설명은 이 절에 적고, Java 를 지울 때 문서 전체를 새 구조로 다시 쓴다.
- **실행**: `server/` 에서 `bun install` 뒤 `bun run dev`(포트는 `ADMIN_PORT`, 기본 8777 — Java 앱과 겹치니 함께 띄울 때는 바꾼다). 홈은 실행한 현재 디렉터리다(`bun run dev` 면 `server/` — 거기에 `.env` 와 `dev-agent.db` 가 생긴다, 둘 다 git 제외). 화면은 Java 쪽 정적 파일(`src/main/resources/static`)을 그대로 내준다(`DEV_AGENT_STATIC_DIR` 로 바꿀 수 있다). 빌드한 실행 파일에는 아직 화면이 들어 있지 않다(릴리스 작업에서 넣는다 — 그때까지 실행 파일은 `DEV_AGENT_STATIC_DIR` 를 줘야 화면이 뜬다). Bun 버전은 `server/.bun-version` 한 곳에서 정하고(CI 가 이 파일을 읽는다) `@types/bun` 도 같은 번호로 고정한다.
- **확인**: `bun test`(Vitest 가 아니다 — `bun:sqlite` 같은 Bun 내장 모듈을 쓰기 때문. 오래 걸리는 테스트까지 돌리려면 `SLOW_TESTS=1 bun test`), `bun run typecheck`, `bun run build`, `dist/dev-agent --check`(임시 홈에서 첫 기동 — 설정 틀·DB 만들기 — 을 하고 빈 포트로 띄워 상태 API 를 스스로 불러 본 뒤 끝낸다. 실행한 폴더에는 아무것도 남기지 않는다). 에이전트 엔진이나 SDK 버전을 고쳤으면 `bun run engine:smoke [시험 이름…]` 도 돌린다(실제 Claude Code 로 임시 저장소에서 haiku 를 돌린다 — 토큰을 쓰므로 CI 에는 없다. 로그인된 Claude Code 필요). 이슈 에이전트의 흐름(상태 기계·git·화면 API·기동 조립)을 고쳤으면 `bun run issue:smoke` 도 돌린다(아래 이슈 에이전트 항목). 질의 흐름을 고쳤으면 `bun run research:smoke`(아래 질의·루틴 항목), 작업 공간 흐름을 고쳤으면 `bun run workspace:smoke`(아래 작업 공간 항목), 플랫폼 관리·스킬 주입을 고쳤으면 `bun run maintain:smoke`(아래 플랫폼 관리 항목).
- **지금 옮겨진 것**: 설정 읽기, 접근 보호, 정적 파일, `GET /api/system/status`, OS·자식 프로세스 환경 정리, DB(SQLite 스키마·마이그레이션), 설정 저장소(`bot_setting`), 첫 기동의 `.env` 틀, 옛 설정 키 경고, 에이전트 엔진(코딩 에이전트 포트 + Agent SDK 어댑터), 에이전트 설정·단계별 모델, 토큰 사용량 기록·한도 상태, 연동 상태 기록(`PortHealth`·`CallStats`), **이슈 에이전트**(스캔부터 Draft PR 까지 + 에이전트 화면 API), **질의·루틴**(`/api/research`·`/api/routines`), **작업 공간**(`/api/workspaces`), **플랫폼 관리**(`/api/maintain`), **플랫폼 스킬**(`/api/skills`), **사용자 정의 MCP**(`/api/mcp-servers`), **구성 묶음**(`/api/bundle`), 에이전트 설정 저장(`/api/agent-models`·`/api/agent-subagents`·`/api/agent-teams`), **알림함**(기록·`/api/notifications`), **사용량 화면**(`/api/usage`), **연동 카드**(`/api/platform`), **메신저**(포트·Telegram 어댑터·자기 대화 수신·명령·선택 버튼·`/api/messenger-notify`), **재시작·종료**(`/api/system/restart`·`shutdown`), **설치 점검**(`/api/system/doctor`). 아직 없는 것: 기존 설치의 데이터 이전 도구, 실행 파일 배포(화면 포함·systemd 유닛·「재시작 적용」), React 화면.
- **DB (SQLite)**
  - 홈 폴더의 `dev-agent.db` 파일 하나다(WAL 모드라 실행 중에는 `-wal`·`-shm` 이 옆에 생긴다). 기동 때 `db/database.ts` 의 `openDatabase` 가 열고(없으면 만든다) 마이그레이션을 적용한다. 상태 API 의 `db` 는 `embedded`(지금 화면이 「내장」으로 보여 준다).
  - **스키마는 `db/schema.ts` 한 곳**이다. 고쳤으면 `bun run db:generate <이름>` 을 돌린다 → `db/migrations/` 에 `<번호>_<이름>.sql`, 목록 `index.ts`, `meta/` 의 `_journal.json`·`<번호>_snapshot.json` 이 만들어지거나 바뀐다(**넷 다 커밋** — 스냅샷이 빠지면 다음 생성이 앞 변경을 다시 넣는다). SQL 을 손으로 쓰지 않는다. 잊으면 `test/db.test.ts` 의 「schema.ts 를 고치고 만들지 않은 마이그레이션이 없다」가 실패한다(drizzle-kit 으로 마지막 스냅샷과 비교). Java 의 `ensureTable()` + `db/schema.sql` 두 곳 관리를 대신한다.
  - **이미 병합된 마이그레이션 파일은 고치거나 지우지 않는다**(적용 여부를 이름으로만 본다 — `schema_migration` 테이블). 고칠 것이 있으면 새 마이그레이션을 더한다.
  - 마이그레이션 SQL 을 폴더에서 읽지 않고 `with { type: 'text' }` 로 가져온다(실행 파일 하나로 묶으면 폴더가 없다). drizzle 의 `migrate()` 를 쓰지 않고 `db/migrate.ts` 가 적용한다: 밀린 마이그레이션 **전부가 트랜잭션 하나**(하나라도 실패하면 DB 는 올리기 전 그대로 — 반쯤 올라간 DB 가 없으니 다시 띄워도 사본이 올리기 전 모습이다), 모르는 마이그레이션이 적용된 DB(더 새 버전이 쓰던 것)는 손대지 않고 기동을 멈춘다, 쓰던 DB 를 올릴 때는 적용 전 사본을 `dev-agent.db.before-upgrade` 로 떠 둔다. 적용하는 동안 외래 키 검사를 끄고 끝에 `foreign_key_check` 를 돌린다(SQLite 는 트랜잭션 안의 `PRAGMA foreign_keys=OFF` 를 무시한다 — 켜진 채 테이블을 다시 만들면 자식 행이 지워진다).
  - **기동 순서는 포트 → DB**(`main.ts`): 같은 홈에서 이미 도는 인스턴스가 있으면 포트에서 멈추므로, 그 인스턴스의 DB 를 새 버전이 먼저 올려 버리지 않는다. 이 순서를 바꾸지 말 것. 포트를 다르게 준 두 인스턴스가 같은 홈을 쓰는 것까지는 막지 않는다.
  - 형식: 시각은 밀리초 정수(코드에서 `Date`, API 응답에서 ISO 문자열 `…Z`), 참·거짓은 0/1, 글 길이 제한은 DB 에 두지 않는다, id 는 AUTOINCREMENT(지운 번호를 다시 쓰지 않는다). 테이블·컬럼 이름은 Java 판과 같다(데이터 이전 도구가 그대로 옮긴다).
  - **macOS 에서는 `bun:sqlite` 가 OS 의 SQLite 를 쓴다**(실측: 컴파일 옵션에 `BUG_COMPATIBLE_20160819`·`ENABLE_SQLLOG`). 그래서 SQLite 버전이 사용자의 macOS 버전을 따른다(macOS 13 은 3.39) → 스키마·질의에 새 SQL 기능을 쓰기 전에 도입 버전을 확인한다. 시각 기본값에 `unixepoch('subsec')`(3.42) 대신 `julianday` 식을 쓴 이유다. 또 macOS 에서는 정상 종료 뒤에도 `-wal`·`-shm` 파일이 남는다(Apple 판의 동작, 문제 아님).
  - 사본 뜨기: 실행 중에는 파일을 그냥 복사하지 않는다(`-wal` 에 아직 합쳐지지 않은 내용이 있다). 앱을 끄고 `dev-agent.db` 를 복사하거나, 실행 중이면 `sqlite3 dev-agent.db ".backup 사본.db"`. 코드에서는 `db/migrate.ts` 의 `snapshot`(`VACUUM INTO`).
  - 기능 코드는 `AppDatabase.db`(Drizzle, 형식이 붙은 질의)를 쓴다. `sqlite`(원본 연결)는 마이그레이션·사본·닫기에만. 테스트는 `openMemoryDatabase()`.
  - **문장은 정리(`finalize`)되어야 한다.** 정리하지 않은 문장이 남으면 `close()` 뒤에도 연결이 실제로 닫히지 않아, Windows 에서 DB 파일이 잠긴 채 남는다(CI 실측: 닫은 뒤 폴더 삭제가 `EBUSY`). Drizzle 은 질의마다 `prepare` 를 부르고 정리하지 않으므로 `db/database.ts` 의 `StatementCache` 가 같은 SQL 의 문장을 다시 쓰고(최근 500개, 밀려난 것은 바로 정리) 닫을 때 모두 정리한다 — Drizzle 에 원본 연결을 직접 넘기지 말 것, Drizzle 의 `.prepare()`(문장을 들고 있다가 나중에 실행)는 쓰지 말 것. **Bun 의 `sqlite.query()` 는 문장을 20개까지만 기억하고 그 뒤로는 기억하지도 정리하지도 않는 문장을 돌려준다**(`Database.MAX_QUERY_CACHE_SIZE`, 실측 — 예전에는 Drizzle 을 이것으로 돌렸다가 질의 모양이 20개를 넘는 앱에서 닫기가 "database is locked" 로 실패했다). 그래서 원본 연결의 `query()` 는 마이그레이션처럼 문장 몇 개만 쓰는 곳에만 쓰고, 많이 돌릴 것은 `prepare` 한 뒤 바로 `finalize` 한다. `AppDatabase.close()` 는 남은 문장이 있으면 경고를 찍는다.
  - `setting/settings.ts` 의 `Settings` 가 `bot_setting` 전체를 메모리에 두고 읽는다(Java `SettingService` 의 캐시와 같은 뜻). 이 저장소만 쓰기를 하므로, `bot_setting` 을 다른 곳에서 직접 고치지 말 것. 키별 접근자(대상 프로젝트·에이전트 모델 등)는 그 기능을 옮길 때 더한다.
- **첫 기동**: `.env` 가 없으면 `boot/env-template.ts` 가 틀(`boot/env.template`)을 만든다(권한 600). 틀에 값이 채워진 키는 `ISSUE_ENABLED=false` 하나뿐이어야 한다 — 새 키는 주석이나 빈 값으로 넣는다. `boot/legacy-env.ts` 가 더 읽지 않는 키를 이름만 모아 기동 로그로 알린다: `GITLAB_*` 는 `.env` 와 OS 환경변수 양쪽, `DB_*`·`SPRING_DATASOURCE_*` 는 `.env` 에서만(`DB_URL` 같은 이름은 다른 프로젝트가 셸에 흔히 내보내 둔다). 설치 점검을 옮길 때 그 항목에도 연결한다.
- **에이전트 엔진 (Claude Agent SDK)**
  - 코어는 포트 `agent/coding-agent.ts`(`CodingAgent`: `run`·`kill`·`runInfo`·`health`·`selfTest`)만 의존한다. 구현체는 `agent/claude/` 에만 있다 — `sdk-agent.ts`(`ClaudeSdkAgent`, provider `claude-agent-sdk`), `tools.ts`(도구 허용·금지·권한 방식), `stream.ts`(메시지 → 활동 이벤트·결과), `session-env.ts`(세션 환경), `locator.ts`·`probe.ts`(Claude Code 찾기·버전 확인). 기능 코드에서 `agent/claude/*` 를 직접 가져오지 말 것(Java 의 「어댑터 클래스 직접 참조 금지」와 같다). provider 이름은 Java 의 `claude-cli` 에서 바뀌었다 — `.env` 의 `PLATFORM_CODING_AGENT=claude-cli` 를 어떻게 받을지는 구현체 선택을 옮길 때 정한다.
  - **SDK 버전은 `package.json` 에 정확한 번호로 고정한다**(`0.3.N` ↔ Claude Code `2.1.N`, `expectedClaudeCodeVersion`). 올릴 때는 `bun run engine:smoke` 를 돌린다 — 아래 계약은 공식 문서에 없고 0.3.336 에서 실측한 것이다.
  - **권한 방식**(`tools.ts` 의 `permissionMode`): 「바로 실행」 = `bypassPermissions` / 「확인 후 실행」 = `default` + 아래의 확인 구조 / 수정 단계(FIX)·플랫폼 관리 = `acceptEdits` / **읽기 전용 단계(분석·검증·질의) = `dontAsk`**. `dontAsk` 는 허용 목록 밖의 것을 전부 거부한다(읽기 전용 셸 명령과 `Bash(git log:*)` 같은 허용 규칙은 그대로 돈다). Java 는 읽기 전용 단계도 `acceptEdits` 라, 편집 도구를 금지해도 `touch`·`rm` 같은 파일 명령이 돈다(실측) — Java 쪽은 아직 그대로다.
  - **「확인 후 실행」의 구조**: MCP 확인 서버(`/mcp/approval/{token}`)가 없다. `Permission` 이 `{mode:'ask', decide}` 면 엔진이 `decide(도구 이름, 입력, {signal, toolUseId})` 를 불러 답을 기다린다. 묻지 않을 도구는 요청의 `allowedTools` 중 이름만 있는 것(`askFreeNames`)이다. 구현은 PreToolUse 훅이 `permissionDecision: 'ask'` 를 돌려주고 `canUseTool` 이 `decide` 를 부르는 두 겹이다 — **`canUseTool` 만으로는 읽기 전용 셸 명령(`ls`·`cat`·`git status`)이 묻지 않고 돈다**(실측). SDK 의 `allowedTools` 는 비워 둔다(이름을 넣으면 그 도구는 콜백을 건너뛴다 — 경고 `CLAUDE_SDK_CAN_USE_TOOL_SHADOWED`). 금지 목록은 확인보다 먼저 적용된다. 세션 안에서만 도는 도구(`tools.ts` 의 `ASK_INTERNAL_TOOLS` — 할 일 목록·도구 찾기·서브 에이전트)는 훅이 손대지 않아 묻지 않는다 — 여기 없는 도구는 모르는 도구까지 전부 묻으니, Claude Code 에 내부 도구가 새로 생겨 확인 창이 뜨면 이 목록에 더한다. 답을 기다리는 동안은 무응답 상한을 세지 않는다(`stream.waiting`, 전체 상한은 그대로 센다).
  - **도구 금지는 `tools.ts` 의 `disallowedTools` 한 곳**(Java `ClaudeCliAgent.disallowedTools` 와 같은 규칙 + 추가): 서브 에이전트를 끄면 `Workflow` 도 금지, 그리고 플랫폼 세션에 쓸 일이 없는 도구(`OUT_OF_SCOPE_TOOLS` — 예약·원격 실행·알림·게시·worktree 이동·`AskUserQuestion`)는 항상 금지. Claude Code 에 새 도구가 생기면 이 목록을 본다.
  - **실패의 모양(실측)**: 오류로 끝나면 SDK 가 result 메시지를 준 **다음에 예외를 던진다** → result 가 있으면 그 예외는 무시한다. 없는 세션을 이으면 result `error_during_execution` + `errors: ["No conversation found with session ID: …"]` — 부르는 쪽이 알아보도록 `AgentError("claude(agent) 실패 (exit=1): No conversation found …")` 로 바꾼다. 이미 있는 세션 id 로 새로 시작하면 result 없이 exit 1(stderr `Session ID … is already in use`). 모델을 쓸 수 없으면 `assistant.error: 'model_not_found'` + `is_error` result — 같은 세션을 `resume` 으로 opus 에 다시 돌린다(세션 파일이 이미 만들어져 있어 같은 id 로 새로 시작할 수 없다).
  - **사용량 한도**: `rate_limit_event` 의 `status: 'rejected'`(리셋 시각 `resetsAt` 은 초 단위), `assistant.error: 'rate_limit'`, 한도 안내 문구(`usage/limit-text.ts`) 중 하나를 보고 결과가 오류·빈 글·0턴이면 `UsageLimitError`. 잘못 읽지 않게: 추가 사용량으로 계속 쓰는 중(`isUsingOverage`)의 거부는 한도가 아니고, 거부 뒤에 허용 이벤트가 오면 풀고, 안내 문구는 **실행의 마지막 글일 때만** 본다(대상 코드를 설명하다 나온 문구 뒤로 실행이 이어지면 푼다), 서브 에이전트 안의 글·모델 오류(`parent_tool_use_id` 가 있는 메시지)는 본 실행의 신호로 보지 않는다. 추가 사용량 중의 이벤트 모양은 SDK 타입 선언을 보고 넣은 것이고 실측하지 못했다. 리셋 시각을 모르면 30분 뒤로 본다. 문구의 시각은 이 PC 의 시간대로 읽는다(Java 는 Asia/Seoul 고정). 한도 정보는 `UsageLog.plan()` 에 남는다 — 사용량 화면이 구독 사용률로 쓴다(아래 사용량 항목).
  - **중단과 상한**: `kill()` 은 먼저 `interrupt` 를 보내고(토큰 수가 든 result 가 온다) 5초 안에 끝나지 않으면 프로세스 트리를 죽인다. 전체 상한·무응답 상한은 바로 죽인다. **프로세스 그룹째 죽이는 것으로는 도구가 띄운 명령에 닿지 않는다**(Claude Code 가 다른 그룹에 띄운다, 실측: 그룹에 SIGKILL 을 보내도 `ping` 이 남았다) → `platform/process-tree.ts` 가 부모 번호를 따라 자손을 찾는다. 유닉스는 부모가 죽으면 자손의 부모 번호가 바뀌므로 **죽이기 전에** 목록을 뜬다. Windows 는 반대로 부모가 죽어도 부모 번호가 남고 pid 를 다시 쓰므로, 만들어진 시각(`CreationDate`)을 함께 읽어 부모보다(끝난 세션이면 띄운 시각보다) 먼저 만들어진 프로세스는 자손으로 보지 않는다 — 빼면 무관한 프로세스를 죽일 수 있다. 목록 조회에는 상한(10초)이 있다. **결과(result)를 받은 뒤에는 상한을 세지 않는다**: 프로세스가 늦게 끝나도 결과와 토큰 기록을 살리고, 30초 안에 끝나지 않으면 정리만 한다. 사용자가 중단한 실행과 사용량 한도는 연동의 실패로 세지 않는다.
  - **시스템 프롬프트**는 `systemPrompt: {type:'preset', preset:'claude_code', append, snapshot:false}` 로 넘긴다(파일·명령행 인자가 아니다). `snapshot:false` 여야 이어 쓴 세션이 새 덧붙임(단계 안내·스킬)을 쓴다(실측). 스킬 안내와 MCP 구성은 `ClaudeAgentDeps.skillNote`·`mcpFor` 로 받는다(조립에서 `SkillService.promptNote`·`McpService.forSession` 을 넘긴다 — 아래 플랫폼 관리·스킬·MCP 항목).
  - **세션 환경**은 `cleanEnv()` 위에 `session-env.ts` 가 얹는다(`DEV_AGENT_PORT`, Gradle 데몬 끄기, Bash 도구 상한, 팀 기능 끄기). SDK 는 `env` 를 주지 않으면 `process.env` 를 통째로 넘기니 반드시 준다. 플랫폼 관리 세션의 `JAVA_HOME` 지정은 옮기지 않았다(Java 앱이 자기 JDK 를 물려주던 것).
  - 사용자의 Claude Code 설정(`~/.claude` 의 훅·플러그인)이 플랫폼 세션에도 실린다(`settingSources` 기본값 — Java 도 같다). 줄일지는 아직 정하지 않았다.
  - 활동 이벤트의 글(`stream.ts`)은 화면 계약이다 — 에이전트 화면의 「서브 에이전트」 탭이 `Agent …` 시작 글과 `↳ Agent 완료 (…) · Ns` 를 짝짓는다. Claude Code 는 파일 경로를 링크를 푼 실제 경로로 알려 주므로(macOS `/var` → `/private/var`) 작업 디렉터리의 두 표기를 모두 본다.
- **이슈 에이전트 (`issue/`)**
  - 구성: 상태 기계 `agent-service.ts`(`IssueAgentService` — Java 와 같은 상태·전이·문구) + 협력 객체 `work-queue.ts`(작업 줄) · `session-store.ts`(`issue_session`) · `event-bus.ts`(활동 로그·구독) · `github-client.ts` · `git-runner.ts` · `projects.ts`(대상 프로젝트) · `references.ts`(참고 저장소) · `prompts.ts` · `notifier.ts`(자기방·알림함) · `verify.ts`(검사 명령·리뷰어 프롬프트·판정) · `texts.ts`(순수 함수) · `scheduler.ts`(스캔·확인 재촉). 화면 API 는 `http/issue-routes.ts`, 조립은 `boot/services.ts`.
  - **겹침을 다루는 규칙**: DB 연산(`bun:sqlite`)은 동기라 `await` 없는 구간은 끼어들 수 없다. 겹침은 `await`(git·GitHub·에이전트·검사) 뒤에만 생긴다 → **`await` 뒤에는 세션을 다시 읽거나 조건부 쓰기(`claimState`·`updateIf`·`restartIfFinished`)로 쓴다.** Java 의 워커 풀 + 세션별 체인 + 선분석 워커는 `WorkQueue`(`submitFor(세션 id)` = 같은 세션은 순서대로·다른 세션은 `ISSUE_CONCURRENCY` 까지, `submitSerial('issue-prefetch')` = 선분석 한 줄, `submit` = 바로)가 맡는다. 상태 전이는 반드시 `#transition`(이벤트 기록·확인 대기 세대 올리기)을 거친다.
  - **git 은 저장소마다 차례로**: `GitRunner` 가 기준 clone 을 건드리는 작업(`prepare`·`prepareReference`·`cleanup`·`referenceChanges`·`resetReference`·`commitAndPush`)을 기준 clone 경로를 열쇠로 하나씩 돌린다(`#serial`) — 이슈 세션 여럿과 질의가 같은 clone 을 쓴다. 처음 준비가 겹치면 clone 이 같은 폴더에 두 번 돌아 실패했다(실측, Java 는 아직 막지 않는다). 차례를 지키는 메서드 안에서 다른 차례 메서드를 부르지 말 것(같은 열쇠면 서로 기다려 멈춘다 — 안에서는 `#cleanup`·`#commitAndPush` 같은 잠금 없는 쪽을 부른다). 남은 것: 질의가 참고 worktree 를 읽는 동안 같은 저장소·브랜치의 이슈 참고 준비가 그 worktree 를 새 커밋으로 옮길 수 있다(읽는 중의 파일이 바뀐다 — 차례는 git 명령 단위다).
  - 메모리에만 있는 것(다시 띄우면 사라진다 — Java 와 같다): 확인 대기 세대(`#waitGenerations` — 피드백 처리 뒤 같은 대기 상태로 돌아왔을 때 그 전에 접수된 「진행」을 버린다), 중단 요청 표시, 한도로 멈춘 세션의 자동 재개 목록, 재촉 시각.
  - 메신저: `notifier.ts` 의 `SelfChannel`(자기방 보내기 — 확인 대기 알림에는 `WaitTarget{세션·상태·세대}` 가 실린다)에 조립이 `command/channels.ts` 의 `issueChannel`(유형 `issue` 끄기를 따르고, 확인 대기 알림의 마지막 조각에 답변 버튼을 붙인다)을 끼운다. 받은 글은 명령 라우터가 `deliverReply`·`command` 로, 버튼은 선택지 라우터가 `replyFromChoice`·`staleWaitState`·`openIssuesForPick` 으로 넘긴다(아래 메신저 항목).
  - `usage.isLimited()` 는 실행 중에 받은 한도 신호만 본다 — 구독 사용률은 화면 표시에만 쓴다(Java 는 100% 를 한도로 봤다 — 아래 사용량 항목).
  - **화면 API**(`http/issue-routes.ts`): 경로·응답은 Java `AgentMonitorController` 와 `AdminController` 의 이슈 부분 그대로다. 요청 값은 `http/params.ts` 의 `Params` 로 읽는다(주소의 질의 + 폼 본문 — Java `@RequestParam` 과 같다. 빠진 필수 값·잘못된 숫자는 400). 새 라우트 묶음은 `(app: Hono) => void` 로 만들어 `createServices` 의 `routes` 에 더한다. 실시간 이벤트(`/api/agent/stream`)는 `http/sse.ts` 의 `sseResponse`(20초마다 ping, 밀린 것이 5,000건을 넘으면 끊는다 — 브라우저가 다시 붙는다).
  - **조립은 `boot/services.ts` 한 곳**: 어댑터(`agent/claude/*`)를 고르는 곳은 여기뿐이다. `main.ts` 는 포트 → DB → `createServices` → `services.start()`(작업 중이던 세션을 실패로 닫고 주기 작업 시작) → 요청 받기 순서다. 작업 디렉터리(`ISSUE_WORK_DIR`)는 **홈 기준** 상대 경로다(실행한 폴더가 아니다).
  - 주기 작업은 `platform/schedule.ts` 의 `repeat`(앞 실행이 끝난 뒤 다음을 건다 — 겹치지 않는다, 타이머는 프로세스를 붙잡지 않는다).
  - Java 와 다른 점: ① 리뷰 확인 알림의 「리뷰어 근거」를 검증 결과의 `## 근거` 절에서 바로 찾는다(Java 는 늘 비어 있는 `## 독립 리뷰` 절 본문에서 찾아 그 줄이 나온 적이 없다 — Java 는 아직 그대로). ② 검증 중 중단하면 돌던 검사 명령을 바로 죽인다(Java 는 끝나기를 기다린다). ③ 활동 로그의 옛 종류 이름(`GITLAB` → `REMOTE`) 바꾸기는 옮기지 않았다(데이터 이전 도구가 한다). 아래는 PR #7 리뷰에서 고친 것으로, **Java 에는 같은 문제가 그대로 있다**(Java 를 고칠지는 사람이 정한다): ④ 푸시가 실패하면 방금 만든 커밋을 풀어 변경을 작업트리에 돌려놓는다(Java 는 커밋이 남아 「진행」으로 다시 시도해도 "푸시할 내용이 없습니다"). ⑤ 독립 리뷰어가 상한을 넘기거나 오류로 끝나면 판정 없이 리뷰 확인으로 올린다(Java 는 세션이 실패로 닫히며 끝난 수정이 작업트리째 지워진다). ⑥ 푸시 단계의 중단: 요약을 만드는 세션을 끝내고 커밋·푸시 전에 멈춘다 — 푸시한 뒤에는 PR·코멘트까지 마친다(Java 는 중단이 먹지 않는다). ⑦ 「검증만 다시」 판별(`texts.ts` 의 `isVerifyOnly`)이 잘못을 짚는 말(틀렸·빠졌·버그 …)이 든 글과 「피드백:」 을 붙인 글을 피드백으로 본다(Java 는 「검증 로직이 틀렸어요」를 검증 재실행으로 읽어 피드백을 버린다). ⑧ 끝난 세션을 다시 시작할 때 검증 회차·결과·작업 유형·기준 브랜치도 비운다(Java 는 회차가 남아 새 실행의 자동 재수정이 돌지 않는다). ⑨ 스캔 라벨이 비어 있어도 주기가 큐의 세션을 시작한다(Java 는 한도로 되돌아간 세션이 멈춘다). ⑩ GitHub 응답은 2xx 만 성공이다(이름이 바뀐 저장소의 301 을 결과로 읽지 않는다). ⑪ 바뀐 파일 목록을 `git status -z` 로 읽는다(한글 이름 파일이 검사에서 빠지지 않게).
  - **테스트**: 상태 기계는 `test/support/issue-harness.ts` 의 `harness()` 로 돌린다 — 저장소·이벤트·알림함·대상 프로젝트는 진짜(메모리 DB), GitHub·git·에이전트·검사만 가짜. 겹침은 가짜의 Promise 를 밖에서 풀어 주는 식으로 만든다(`FakeGit.before`, `FakeAgent.script` 의 함수 단계). Java 의 `AbortQueuedSessionTest`·`IssueStartTest`·`ReplyDeliveryTest`·`ChoiceReplyTest` 는 `issue-abort-queued`·`issue-start`·`issue-reply-delivery` 테스트로 옮겼다(스레드 겹침 한 건은 TS 에서 생길 수 없어 뺐다).
  - **`bun run issue:smoke`**: 임시 폴더에서 이슈 한 건을 스캔부터 푸시·Draft PR 까지 실제로 돌린다 — 조립·HTTP API·상태 기계·git·Claude Code(haiku)는 진짜, GitHub API 와 원격 저장소(bare)만 가짜다. 토큰을 쓰므로 CI 에는 없다(30초~수 분). `--serve` 를 붙이면 끝난 뒤 서버를 띄워 둔다 — 돌린 결과를 지금 에이전트 화면(스테퍼·활동 로그·검증·Diff)으로 볼 수 있다. **실제 GitHub 저장소에서의 확인은 아직 하지 않았다**(토큰·시험 저장소가 있어야 한다).
- **질의·루틴 (`research/`·`routine/`)**
  - 구성: `research/service.ts`(`ResearchService` — 접수·실행·2차 검증·중단·첨부 정리·조회, Java `ResearchService` 와 같은 글) + `job-store.ts`(`research_job`) · `job.ts`(상태·화면용 모양 `jobView`) · `attachments.ts`(첨부 이미지) · `prompts.ts` · `texts.ts`(순수 함수) · `scheduler.ts`(주기 작업). 루틴은 `routine/routine.ts`(순수 함수 `isDue`·`nextRun`·`normalize`) · `routine-store.ts` · `routine-service.ts`. 화면 API 는 `http/research-routes.ts`·`http/routine-routes.ts`(경로·응답은 Java `ResearchController`·`RoutineController` 그대로 — 고정 경로 `options`·`branches`·`attach` 를 `/api/research/:id` 보다 먼저 건다). 설정은 `config/research.ts`(`RESEARCH_*`, Java 와 같은 키).
  - 이슈 에이전트의 GitHub 연결·`GitRunner.prepareReference`(읽기 전용 worktree)·대상 프로젝트(`IssueProjects`)·이벤트 버스(세션 id = `EVENT_BASE` 10억 + 질의 id)를 함께 쓴다(조립은 `boot/services.ts`). 켜지는 조건은 `RESEARCH_ENABLED` 와 `ISSUE_ENABLED` 둘 다.
  - 실행은 한 번에 하나(`kick()` 이 Promise 줄에 잇는다). 받을 수 없는 입력은 `platform/input-error.ts` 의 `InputError` → 라우트가 `{ok:false, result}`(Java 의 `IllegalArgumentException`). 첨부는 작업 디렉터리(`ISSUE_WORK_DIR`) 아래 `research-attach/`.
  - 메신저: `ResearchChannel` 에 조립이 `researchChannel`(유형 `research`)을 끼우고, `질문 …` 명령은 명령 라우터가 `submitFromMessenger` 로 넘긴다. 알림함 기록(`research` 종류)은 메신저와 무관하게 남는다.
  - 주기 작업(`research/scheduler.ts`): 질의 대기열 1분(사용량 한도가 풀리면 다시 시작), 첨부 정리 기동 3분 뒤·6시간마다, 루틴 기동 45초 뒤·1분마다.
  - Java 와 다른 점: ① 루틴 시각을 **이 PC 의 시간대**로 읽는다(Java 는 Asia/Seoul 고정). ② 실행 중에 사용량 한도에 닿으면 질의를 NEW 로 되돌린 뒤 실행 줄을 멈추고 주기 작업이 다시 시작한다(Java 는 곧바로 다음을 집는다 — 한도 기록이 늦으면 같은 질의를 되풀이할 수 있다). ③ 중단하면 2차 검증 세션도 끝내고, 지적 반영 세션을 띄우지 않는다(Java 는 작성 세션만 끝낸다). ④ 현황의 `running` 이 검증 중에도 나온다(검증자 세션의 모델). ⑤ 첨부 올리기는 알려 준 크기가 10MB 를 넘으면 본문을 읽기 전에 거른다. 아래는 PR #8 리뷰에서 고친 것으로, **Java 에는 같은 문제가 그대로 있다**(Java 를 고칠지는 사람이 정한다): ⑥ 첨부를 옮기지 못하면 방금 넣은 질의를 지운다(Java 는 오류를 돌려준 뒤에도 질의가 대기열에 남아 첨부 없이 돈다). ⑦ 꺼진 채 기동해도 실행 중이던 질의를 실패로 닫고, 이 프로세스가 돌리지 않는 RUNNING 질의는 중단하면 바로 닫는다(Java 는 둘 다 RUNNING 으로 남는다). ⑧ 이어 쓸 세션이 없는 후속 질문(첫 질문이 저장소 준비 실패 등으로 Claude 에 닿지 못했다)은 새 세션으로 처음부터 묻고 첫 질문에 그 세션을 적는다(Java 는 「No conversation found」로 계속 실패한다 — 판별은 포트의 `isSessionMissing`). ⑨ 루틴의 예약 실행이 접수에 실패하면 알림함에 남긴다(Java 는 로그만).
  - **테스트**: `test/support/research-harness.ts` 의 `researchHarness()`(질의 저장소·이벤트·알림함·대상 프로젝트·첨부는 진짜, GitHub·git·에이전트만 가짜 — 이슈의 `FakeGitHub`·`FakeGit`·`FakeAgent` 를 함께 쓴다). Java `ResearchServiceTest`(TC-026 포함)·`RoutineServiceTest` 를 `research-service`·`research-texts`·`routine` 테스트로 옮겼다. 루틴 테스트는 시각을 `new Date(연, 월, 일, …)`(이 PC 의 시간대)로 만들어 어느 시간대에서도 같게 돈다.
  - **`bun run research:smoke`**: 임시 폴더에서 질의를 실제로 돌린다(첫 질문 + 2차 검증, 후속 질문의 세션 이어 쓰기, 다른 브랜치, `.md` 내려받기, 루틴 즉시 실행) — 조립·HTTP API·git·Claude Code(haiku)는 진짜, GitHub API 와 원격 저장소(bare)만 가짜다. 토큰을 쓰므로 CI 에는 없다(2~5분). `--serve` 로 끝난 뒤 리서치 화면을 볼 수 있다. 질의 흐름(서비스·프롬프트·조립)을 고쳤으면 돌린다.
- **작업 공간 (`workspace/`)**
  - 구성: `service.ts`(`WorkspaceService` — 등록·접수·실행·확인 후 실행·중단·되돌리기·메신저 명령·조회, Java 와 같은 글) + `store.ts`(`workspace`·`workspace_turn`) · `workspace.ts`(상태·경로 확인 `checkPath`·메신저 글 해석·화면용 모양 `turnView`) · `approvals.ts`(확인 대기열) · `files.ts`(폴더 보기·스냅샷·변경분, 모든 경로는 `resolveInside`) · `checkpoints.ts`(요청별 되돌리기 지점) · `prompts.ts`. 화면 API 는 `http/workspace-routes.ts`(경로·응답은 Java `WorkspaceController` 그대로). 설정은 `config/workspace.ts`(`WORKSPACE_*`, Java 와 같은 키).
  - 이벤트 버스만 이슈 에이전트와 함께 쓴다(세션 id = `EVENT_BASE` 30억 + 차례 id). 같은 작업 공간은 한 번에 한 요청, 다른 작업 공간끼리는 `WORKSPACE_CONCURRENCY` 까지(`WorkQueue.submitFor(작업 공간 id)`). 되돌리기 지점은 작업 디렉터리(`ISSUE_WORK_DIR`) 아래 `workspace-ckpt/`.
  - **「확인 후 실행」에 MCP 확인 서버가 없다**(Java 의 `/mcp/approval/{token}`·`WorkspaceAskController`·임시 설정 파일·토큰): 차례마다 엔진에 `Permission {mode:'ask', decide}` 를 넘기고, 엔진이 도구마다 `decide` → `#askUser` → `WorkspaceApprovals.wait` 로 화면(또는 메신저)의 답을 기다린다. 묻지 않을 도구는 `READ_TOOLS`(Read·Grep·Glob·LS) — 엔진의 훅 덕에 읽기 전용 셸 명령(`ls`)도 묻는다(smoke 실측). 허용/거부 API 와 되돌리기 API 는 `fromPage`(Origin 없는 호출 = 세션이 돌리는 명령은 받지 않는다). 확인 id 는 2^52 아래 무작위 수(16자리) — `http/params.ts` 의 `pathId` 가 안전한 정수까지 받는다.
  - MCP·스킬 선택지는 조립에서 `WorkspaceCatalog`(`McpService.choices`·`serverNames`, 스킬 목록 — `auto` = 적용 단계가 `workspace`)로 끼운다. 이것이 null 이면(시험·옮기기 전) 고를 것이 없고, 저장해도 기존 선택을 그대로 둔다. 메신저는 조립이 `WorkspaceChannel` 에 `workspaceChannel`(유형 `workspace`)을 끼우고, `작업 …`·`새작업 …` 명령은 명령 라우터가 `messengerCommand` 로 넘긴다.
  - Java 와 다른 점: ① 중단 재시도 루프가 없다(엔진이 `run` 을 부르는 즉시 세션을 등록하므로, 중단 확인과 `run` 사이에 `await` 가 없으면 중단이 빠지지 않는다). ② 실패를 가를 때 중단을 사용량 한도·시간 초과보다 먼저 본다. ③ 폴더 스냅샷은 비동기(3만 개 stat 동안 서버가 멈추지 않게), 되돌리기 지점의 맞춤·떼어 두기·되돌리기·지우기는 작업 공간마다 차례로 돈다. ④ 폴더·변경분의 git 은 `cleanEnv` + 실행 차단 설정(`HARDENING`·`DIFF_SAFE`)으로 돌린다. 아래는 **Java 에도 같은 문제가 있을 수 있는 것**(Java 를 고칠지는 사람이 정한다): ⑤ 꺼진 채 기동해도 진행 중이던 차례를 실패로 닫는다. ⑥ 이 프로세스가 돌리지 않는 진행 중 차례는 중단하면 바로 닫는다. ⑦ 되돌리기·지점 지우기가 도는 동안 같은 작업 공간의 새 요청·다른 되돌리기·저장·해제를 받지 않는다(`#reverting`). ⑧ 되돌리기가 쓸 자리를 **실제 경로**로 확인한다(가장 가까운 있는 상위 폴더의 링크를 푼다) — Java `WorkspaceCheckpoints.inside` 는 글자로만 비교하고 `restore` 가 링크를 따라 쓰므로, 세션이 하위 폴더를 바깥 폴더 링크로 바꿔 두면 되돌리기가 작업 공간 밖에 파일을 쓴다(코드로 확인, Java 에서 재현하지는 않았다). 되돌릴 자리의 깨진 링크는 지우고 일반 파일로 되살린다. ⑨ 떼어 두기는 D → M → A, 되돌리기는 A → M → D 순서로 처리한다 — Java 순서로는 대소문자를 가리지 않는 파일 시스템(macOS·Windows)에서 대소문자만 바꾼 이름(`a.md` → `A.md`)의 옛 내용을 잃고, 폴더가 파일로 바뀐 차례는 떼어 두기가 실패한다(TS 에서 순서를 Java 대로 돌리면 그 시험이 실패한다). 아래는 PR #9 리뷰에서 고친 것으로, **Java 에는 같은 문제가 그대로 있다**(코드로 확인): ⑩ 빈자리를 기다리며 줄 서 있는 요청을 중단하면 바로 닫는다(Java 는 차례가 올 때까지 NEW 로 남아 그 작업 공간이 막힌다). ⑪ 되돌리기 사본을 맞추다 읽지 못한 파일(다른 프로그램이 잠근 문서 등)은 그 파일만 사본에서 뺀다(Java 는 사본 전체를 지워 매 요청이 폴더 전체를 다시 복사하고 지점이 끝내 생기지 않는다). ⑫ 확인 창의 경로 줄이기는 Windows·macOS 에서만 대소문자를 무시한다(Java 는 늘 무시해 Linux 에서 대소문자만 다른 바깥 폴더가 안쪽 경로로 보인다). ⑬ 「되돌렸다」 참고의 기준 시각은 실제로 시작한 차례의 끝난 시각이다(Java 는 시작 전에 끝난 차례도 넣어 그 앞의 되돌리기 참고가 빠진다). ⑭ 중단한 차례의 답도 `WORKSPACE_MAX_ANSWER_CHARS` 에서 자른다. ⑮ 요청에서 상한(2MB) 넘게 커진 파일은 「이후에 다시 바뀜」이 아니라 「큰 파일이라 보관하지 않음」으로 건너뛴다.
  - **테스트**: `test/support/workspace-harness.ts` 의 `workspaceHarness()`(저장소·이벤트·알림함·확인 대기열·되돌리기 지점·폴더는 진짜, 에이전트만 가짜). Java `WorkspaceServiceTest`·`WorkspaceMessengerTest` 를 `workspace-service`·`workspace` 테스트로, 파일·지점은 `workspace-files`·`workspace-checkpoints` 로 옮겼다.
  - **`bun run workspace:smoke`**: 임시 폴더 둘(바로 실행·확인 후 실행)을 등록해 HTTP API 로 실제로 돌린다(파일 고치기, 같은 세션 잇기, 차례 변경분, 되돌리기 — 화면 밖 요청 거부 포함, 확인 허용·거부, 중단) — 조립·HTTP API·Claude Code(haiku)는 진짜, 가짜는 없다. 토큰을 쓰므로 CI 에는 없다(1~3분). `--serve` 로 끝난 뒤 작업 공간 화면을 볼 수 있다.
- **플랫폼 관리·스킬·MCP·구성 묶음 (`maintain/`·`skill/`·`mcp/`·`bundle/`)**
  - 화면 API 는 `http/maintain-routes.ts`·`skill-routes.ts`·`mcp-routes.ts`·`bundle-routes.ts`·`agent-settings-routes.ts`(경로·응답은 Java `MaintainController`·`SkillController`·`McpController`·`BundleController`·`AdminController` 의 에이전트 설정 부분 그대로). 설정은 `config/maintain.ts`(`MAINTAIN_*`)·`config/mcp.ts`(`MCP_ENABLED`·`MCP_AGENT_ENABLED`) — Java 와 같은 키.
  - **플랫폼 관리**(`maintain/service.ts`, 이벤트 세션 id = 20억 + 차례 id): 소스 저장소 판별은 `.git` + `server/src/main.ts`(`isSourceRepo`). `MAINTAIN_REPO_DIR` 가 비면 **홈과 그 위 폴더**에서 찾는다(`bun run dev` 는 `server/` 에서 돈다 — 실행 파일만 받은 설치는 꺼진다). 엔진이 출처 `maintain` 으로 `git push`·작업 공간 API 호출을 막고 사용자 MCP 를 싣지 않는다(`agent/claude/tools.ts`). 기본 허용 도구에 `bun --no-env-file --cwd server test`·`bun run --no-env-file --cwd server typecheck|build` **셋만** 더했다 — 세션은 저장소 루트에서 돌고, 명령 앞에 `cd` 를 붙이면 허용 규칙의 접두가 달라져 거부된다. **`--no-env-file` 없이 bun 을 허용하지 말 것**: Bun 은 실행한 폴더의 `.env` 를 읽어 `bun --cwd server -e 'console.log(process.env.GITHUB_TOKEN)'` 로 토큰이 세션에 들어온다(실측, PR #10 리뷰). `bun run` 에 붙여도 스크립트 안에서 다시 띄운 bun 은 `.env` 를 읽는다. **금지 목록(`MAINTAIN_DENIED_APIS`)은 명령 글자를 맞추는 것이라 완전하지 않다** — 퍼센트 인코딩(`/api/mcp%2Dservers` 를 Hono 가 풀어 라우팅한다), `/./` 조각(curl 이 보내기 전에 정리한다), Origin 머리글 붙이기로 빠져나갈 수 있다(Java 도 같다). 플랫폼 관리 세션은 소스를 고치고 시험을 돌리는 세션이라 원래 임의 코드를 돌릴 수 있다 — 막아야 할 것을 세션 출처로 서버에서 가리는 방법은 아직 없다. 프롬프트(`maintain/prompts.ts`)는 TypeScript 백엔드에 맞게 고쳤다(떠 있는 플랫폼 = `server/` 를 Bun 으로 실행한 것, 확인 명령 = `bun --cwd server test`·`bun run --cwd server typecheck`). **「재시작 적용」 판정(jar 수정 시각 > JVM 시작)은 옮기지 않았다** — 재시작 API 는 있지만 실행 파일을 어디에 두고 어떻게 바꿔 끼우는지(배포 방식)가 릴리스 단계에서 정해진다. 그때 「새 실행 파일이 지금 프로세스보다 새것인가」로 정한다. 상태 조회 git 은 `GIT_OPTIONAL_LOCKS=0`(세션의 git 작업과 인덱스 잠금을 다투지 않게). 사용자의 저장소라 이슈 에이전트의 실행 차단 설정(`HARDENING`)은 쓰지 않는다(푸시가 사용자의 훅·ssh 를 써야 한다).
  - **스킬**(`skill/skill-service.ts`): 엔진의 `skillNote` = `promptNote(단계 키, 작업 공간이 고른 이름)`. 기본 스킬은 설치당 한 번(`bot_setting.skills_seeded`, `insertIfAbsent`). 긴 본문은 작업 디렉터리 아래 `skills/<name>/SKILL.md`. 지운 스킬 폴더는 내보낸 `SKILL.md` 만 지운다(사용자가 둔 파일이 있으면 폴더는 남는다).
  - **MCP**(`mcp/mcp-service.ts`): **설정 파일을 쓰지 않는다** — SDK 가 `mcpServers` 를 객체로 받으므로 `forSession(고른 이름 | null)` 이 세션마다 그 객체를 만든다(Java 의 `mcp-servers.json`·조합별 파일 없음). **자리표시자 `${NAME}` 은 설정에 그대로 두고 값은 세션 환경으로만 준다** — SDK 는 설정을 `--mcp-config <JSON>` 으로 넘기고 Claude Code 가 url·headers·command·args 의 `${VAR}`(`${VAR:-기본값}` 포함)를 자기 환경으로 푼다(Claude Code 2.1.336 실측, 환경에 없는 이름은 글자 그대로 남는다). 그래서 명령행(ps)에는 자리표시자만 보인다 — 설정 쪽에서 값을 풀어 넣지 말 것. 앱 비밀 키(`SECRET_KEYS`)는 자리표시자로 써도 넘기지 않는다. 주의: 엔진의 `session-env.ts` 가 MCP 값을 세션 환경 위에 얹으므로, OS 에는 없고 `.env` 에만 있는 `PATH`·`NODE_OPTIONS` 같은 이름을 MCP 서버가 참조하면 그 값이 Claude Code 의 환경까지 바꾼다(관리자 설정의 범위라 막지 않았다).
  - **구성 묶음**(`bundle/bundle.ts`): MCP 는 묶음이 쓰는 만큼(`list`·`save`)만 받는다 — 저장 검증을 그대로 타 비밀 헤더가 든 묶음은 거부된다. 대상 프로젝트는 `IssueProjects.mergeProjects` 로 합친다(TC-026 R1). 에이전트 설정은 모델·노력 값이 하나라도 틀리면 아무것도 바꾸지 않는다.
  - Java 와 다른 점(MCP — **Java 에는 같은 문제가 그대로 있다**, Java 를 고칠지는 사람이 정한다): ① 인증·토큰·키·secret·cookie 헤더는 값에 완성된 `${이름}` 이 있어야 통과한다(Java 는 `${` 가 들었는지만 봐서 `Bearer abc123${` 처럼 비밀이 든 값이 저장되고 구성 묶음으로 나간다). ② 그 검사를 stdio 서버에도 한다. ③ 명령(command)의 자리표시자도 값을 넘기고 「env 없음」에 표시한다(Java 는 검증만 하고 값을 넘기지 않는다). ④ 「env 없음」에 앱 비밀 자리표시자도 넣는다(Java 는 저장된 `${GITHUB_TOKEN}` 을 「값 있음」으로 보여 주지만 넘기지 않는다). 플랫폼 관리: ⑤ 이 프로세스가 돌리지 않는 진행 중 요청과 시작 전 요청은 중단하면 바로 닫고, 꺼진 채 기동해도 진행 중 요청을 닫는다. ⑥ 중단한 요청의 답도 길이 상한으로 자른다.
  - **테스트**: `skill`·`mcp-*`·`maintain`(실제 git 저장소·bare 원격)·`bundle`·`agent-settings-routes`. Java `SkillServiceTest`·`Mcp*Test` 넷·`MaintainServiceTest`·`BundleProjectsTest` 를 옮겼다.
  - **`bun run maintain:smoke`**: 임시 소스 저장소(작은 git 저장소 + bare 원격)에서 실제로 돌린다 — haiku 로 고치고 커밋, 세션의 `git push` 가 막히는지, 플랫폼 관리 단계 스킬이 실려 지켜지는지, 창의 「푸시」 버튼, 중단. 토큰을 쓰므로 CI 에는 없다(1~3분). 엔진의 출처 규칙·스킬 주입을 고쳤으면 돌린다.
- **알림함·사용량·연동 카드 (`notify/`·`usage/`, `http/notification-routes.ts`·`usage-routes.ts`·`platform-routes.ts`)**
  - 알림함 조회(`/api/notifications`)는 기록(`Notifications`)의 메모리 목록(최근 60건)을 그대로 준다. 연동 카드(`/api/platform`)는 포트의 `health()`·`selfTest()` 만 부른다(메신저는 `MessengerService` — `NO_MESSENGER_STATUS` 는 시험용).
  - **사용량**(`usage/usage-service.ts`, 응답은 Java `UsageService.summary()` 와 같다 + `plan.source`): 집계는 `claude_usage`(`UsageLog.since`), 한도에 걸린 시점의 5시간 사용량을 용량으로 배운다(`usage_window_capacity` — 생성자가 `UsageLog.onLimit` 에 걸므로 첫 실행 전에 만든다). 직전 거부 이벤트가 5시간 창이 아닌 한도(7일·Opus 주간)면 배우지 않는다(그 시점의 5시간 합계로 5시간 용량을 줄여 버린다 — Java 도 가리지 않았다). SDK 이벤트는 창(`rateLimitType`)마다 마지막 것을 따로 둔다(`UsageLog.planFor`) — 뒤에 온 7일 창 이벤트가 5시간 창의 사용률을 덮지 않게. **구독 사용률은 ① 인증 파일(`USAGE_CREDENTIALS_FILE`, 비우면 `~/.claude/.credentials.json`)의 OAuth 토큰으로 부른 구독 API → ② 그 앞 값과 SDK 의 `rate_limit_event`(5시간 창, `utilization` 0~1 → %) 중 나중 것 → ③ 토큰 합계 추정치** 순서로 고른다. macOS 는 Claude Code 가 토큰을 키체인에 두어 인증 파일이 없다 — 그래서 SDK 값이 실제 사용률을 보여 주는 길이다(`USAGE_PLAN_API=false` 여도 SDK 값은 쓴다: 토큰을 읽지도 부르지도 않는다). SDK 의 `utilization` 단위(0~1)는 Claude Code 실행 파일의 스키마 설명에서 읽은 것이고 실측하지 않았다. 사용률이 오지 않는 이벤트(경고 문턱 아래의 `allowed`)는 쓰지 않는다. 받은 지 3분이 넘으면 `stale`(화면의 「이전 값」), 리셋 시각이 지났거나 모르는데 5시간이 넘었으면 버린다.
  - **한도 판정에는 구독 사용률을 쓰지 않는다**: 추가 사용량으로 계속 쓰는 중에도 5시간 창은 100% 가 되고, `isLimited()` 는 여러 모듈이 동기로 부르는데 구독 사용률은 네트워크 호출이다. Java 는 100% 를 한도로 봐서 매 판정이 HTTP 를 기다릴 수 있었다(Java 를 고칠지는 사람이 정한다).
  - 토큰은 메모리에서만 쓴다: 구독 API 의 넘겨주는 응답(3xx)은 따라가지 않고(`redirect: 'manual'`), 오류 글은 고정 문구·오류 이름만, 인증 파일 경로도 싣지 않는다.
- **메신저 (`messenger/`·`command/`)**
  - 포트는 `messenger/port.ts`(`MessengerPort` — Java 와 같은 규약: 자기 대화 하나만 받고 보낸다, 커서는 어댑터가 정하고 코어는 `bot_setting.messenger_cursor.<provider>` 에 저장만, 버튼·답장 입력). 네트워크 호출은 비동기이고 `receiveSelf` 는 `signal` 로 끊는다(어댑터는 끊기면 받은 커서 그대로 빈 결과). 구현체는 `NO_MESSENGER_PORT`(기본)와 `messenger/telegram/`(`TelegramMessenger`) — **조립(`boot/services.ts`)만 `PLATFORM_MESSENGER`(`config/platform.ts`, 모르는 값은 경고하고 none)로 고른다**. 기능 코드는 `MessengerService`(알림 유형 끄기 `notifyOn`·`notifySelf`, 전송, 연결 시험, 수신 루프 상태)와 채널만 안다.
  - 기동 끝에 시작 알림(Java `onReady`): 알림함에 「Dev Agent 시작됨」, 메신저로 「[봇] 시작됨 — 시각」(시스템 알림을 켰을 때). **`--check` 는 메신저를 받지도 보내지도 않는다**(`services.start({ messenger: false })` — 운영 중인 봇과 같은 토큰이 OS 환경에 있으면 getUpdates 를 다투거나 글을 읽음 처리한다).
  - 코어: `command/receiver.ts`(수신 루프 — 글마다 처리 직전에 커서 저장, 오류는 백오프, 오류 이름만 로그, 기동 마지막에 시작하고 `Services.stop()` 이 끝나기를 기다린다) → `command/command-router.ts`(첫 단어로 이슈·질문·작업, 그 밖은 확인 대기 답변 — 답은 알림이 아니라 항상 보낸다) · `command/choice-router.ts`(버튼·답장 입력, `messenger/choices.ts` 의 `ChoiceRegistry` — 메모리에만, 재시작하면 사라진다). 채널은 `command/channels.ts`.
  - **Telegram**(`messenger/telegram/`, 서브 에이전트가 옮기고 검토): 토큰은 주소(`/bot<TOKEN>/…`)에 들어가므로 오류 글·로그·`health()` 에 토큰이 든 주소를 싣지 않는다(시험마다 확인). 처음 시작(커서 없음)은 쌓인 글을 건너뛴다. 허용 대화(`TELEGRAM_CHAT_ID`) 하나에만 `/` 메뉴를 등록한다. 허용 대화가 없으면 **페어링**: 받은 글을 명령으로 넘기지 않고, 연동 카드의 요약에 코드(봇에게 보낼 글)와 코드를 보낸 대화의 id 를 보여 준다(같은 안내를 `health().details.fix` 로도 주어 설치 점검의 메신저 항목이 고치는 방법으로 보여 준다). 그동안 포트의 `canSend()` 가 false 라 알림 채널은 보내지 않는다(보내면 매번 실패해 연동 상태가 down 이 되고 안내를 가린다). 같은 때 들어온 `connect()` 는 하나로 합친다(Java 는 getMe·메뉴 등록을 두 번 부를 수 있다).
  - **시험**: Java 의 메신저·명령·Telegram 시험을 `messenger-*`·`command-*`·`telegram-*` 로 옮겼다. `test/messenger-e2e.test.ts` 는 실제 조립 + 실제 HTTP 어댑터 + 수신 루프를 이 시험이 띄우는 가짜 Bot API 서버로 돌린다(토큰 없음 — CI 에서 돈다). **실제 Telegram 으로는 돌려 보지 않았다**(봇 토큰·대화가 있어야 한다).
  - Java 와 다른 점: ① 모르는 `PLATFORM_MESSENGER` 로도 기동한다(Java 는 빈이 없어 기동이 실패했다). ② 연동 상태(`CallStats`)의 실패 판정을 시각이 아니라 마지막 호출의 결과로 한다 — Java 는 같은 밀리초에 실패 뒤 성공이 오면 「down」으로 남는다. ③ Telegram 이 공백뿐인 전송 조각을 만들지 않는다(Java 는 빈칸·줄바꿈이 4,000자 넘게 이어지면 만들 수 있다).
- **재시작·종료 (`http/system-routes.ts`)**: Java 와 같은 규약 — 「재시작」= 종료 코드 10(감시자가 다시 띄운다), 「종료」= 0. 감시자는 `DEV_AGENT_RUN_MODE=systemd`(`platform/run-mode.ts`)일 때만 있다고 보고, 없으면 재시작을 거부한다(`bun run dev`·실행 파일을 직접 띄운 것). 작업 중인 세션이 있으면 거부(`force=true` 로 강행). 응답이 나간 뒤(0.4초) `main` 의 정리(메신저 수신 루프 → 서버 → DB)를 거쳐 끝낸다 — 라우트는 `main` 이 넘긴 `exit` 만 부른다(`createServices` 밖에서 붙인다). 연타해도 한 번만. **정리가 실패하거나 멈춰도 요청한 코드로 끝낸다**(`boot/shutdown.ts` 의 `makeShutdown`: 단계마다 감싸고, 15초 상한, 종료 API 와 신호가 겹쳐도 한 번) — 「종료」(0)가 처리되지 않은 거부로 1 이 되면 systemd 가 다시 띄운다(Bun 은 처리되지 않은 거부가 있으면 1 로 끝난다, 실측). TS 실행 파일용 systemd 유닛은 릴리스 단계에서 만든다(Java 의 `deploy/systemd` 는 내장 PostgreSQL·JDK 를 전제한다 — TS 판은 SQLite 라 DB 준비 단계가 없다).
- **설치 점검 (`ops/doctor.ts`·`ops/github-check.ts`, `http/doctor-routes.ts`)**: 응답은 Java 와 같다(`status·fail·warn·total·checks·envFile`, 항목 `key·name·status·detail·hint?` — 고칠 것이 없으면 `hint` 키를 넣지 않는다, 화면이 그것으로 한 줄 접기를 정한다). 항목 순서도 같다(runtime·db·agent·login·git·messenger·github·legacyEnv·workdir·node, Windows 는 bash). TS 판에 맞춘 것: 실행 환경 = Bun 버전, DB = 내장 SQLite(파일까지 실제로 닿는지 본다), 로그인 파일 = `USAGE_CREDENTIALS_FILE`, 옛 설정 키 = `boot/legacy-env.ts`, 코딩 에이전트 = 포트의 `selfTest()`(`claude --version` — `agent/claude/*` 를 가져오지 않는다). 항목은 함께 재고(도구 실행은 `platform/capture.ts` — `cleanEnv` + 10초 상한) 재는 중의 요청은 같은 결과를 기다린다. **짧은 명령의 상한은 `capture` 로 건다**: 자식만 죽이고 출력 파이프가 닫히기를 기다리면, 래퍼가 띄운 손자(Windows 의 `Git\cmd\git.exe`·Volta 심·셸 스크립트)가 파이프를 붙잡는 동안 끝나지 않는다(실측: 300ms 상한에 20초) — `capture` 는 상한에서 바로 돌아오고 자손까지 죽인다. **새 외부 의존(도구·서버)을 더하면 `Doctor` 의 항목 목록에 더한다.** Java 와 다른 점(**Java 에는 같은 문제가 그대로 있다**): ① 저장소마다 401 이면 재발급 안내가 되풀이되던 것을 한 번만. ② 작업 디렉터리 자신의 CLAUDE.md 도 본다(Java 는 위 폴더부터 봐 놓친다). ③ Git 설치 안내를 OS 마다(Java 는 macOS 에도 `apt install`). ④ 동시에 다시 잰 요청은 한 번만 잰다.
- **구조와 지킬 것**
  - `http/app.ts` 의 `createHandler` 가 접근 보호(`http/access-control.ts` 의 `checkAccess` — Java `AccessControlFilter` 와 같은 규칙)를 **라우터 앞**에 둔다. 경로 표기(`/api;x/…`·`/%61pi/…`)와 무관하게 모든 요청이 지나가게 하려는 것이니 Hono 미들웨어로 옮기지 말 것. 새 라우트에 Origin 확인을 따로 넣지 않고, Origin 없는 호출까지 막을 라우트만 `fromPage(req)` 를 쓴다.
  - 자식 프로세스를 띄우는 코드는 환경을 `platform/child-env.ts` 의 `cleanEnv()` 로 만든다(비밀 변수 제거, 새 비밀 설정 키는 `SECRET_KEYS` 에 추가). `test/child-env.test.ts` 가 `src/`·`scripts/` 에서 Bun 의 spawn·셸(`$`)·`child_process`·Claude Agent SDK 를 쓰는 파일에 `cleanEnv` 가 있는지 확인한다 — 파일에 그 이름이 있는지만 보므로, 호출마다 환경을 넘겼는지는 리뷰에서 본다(Agent SDK 는 `env` 를 주지 않으면 `process.env` 를 통째로 넘긴다).
  - OS 차이는 `platform/os.ts`(`viaShell`·`shellLine`)로 — `cmd /c` 를 직접 쓰지 말 것.
  - **두 경로가 같은 곳인지는 글자로 비교하지 말고 `platform/real-path.ts` 의 `sameFile` 로 본다**(실제 경로는 `realPath`·`realPathOr`). Bun 의 `realpathSync` 는 Windows 의 짧은 이름(`C:\Users\RUNNER~1\…`)을 펴지 않는데 git 은 긴 이름으로 적는다 — worktree 의 `.git` 확인이 멀쩡한 worktree 를 전부 거부했다(CI 실측, Windows 의 임시 폴더가 짧은 이름이다). `sameFile` 은 `realpathSync.native` 로 구한 경로가 달라도 파일 번호가 같으면 같다고 본다(둘 중 어느 쪽이 Windows 에서 통하게 했는지는 나눠 재지 않았다).
  - **서버는 `http/listen.ts` 의 `listen` 으로만 띄운다(`Bun.serve` 를 직접 부르지 말 것).** Bun 의 기본 유휴 제한(10초)이 조용한 연결을 끊는다 — 실측: 12초는 넘기고 16초에 끊긴다. 실시간 이벤트 연결(ping 20초)이 끊겨 화면이 「재연결 중」을 오가고, 오래 걸리는 요청(이슈 스캔·GitHub 조회)은 응답 없이 끊긴다. `listen` 이 `idleTimeout: 0` 으로 끈다. 이것을 잡는 테스트(`test/listen.test.ts`, 17초)는 `SLOW_TESTS=1` 일 때만 돈다(CI 는 켠다).
  - **기다림을 푸는 타이머를 `unref()` 하지 말 것 — `AbortSignal.timeout()` 도 쓰지 말 것**(그 타이머도 프로세스를 붙잡지 않는다). Windows 의 Bun 은 `unref` 한 타이머만 남은 기다림을 풀지 않았다(CI 실측: 작업 공간 확인 대기의 시간 초과 시험이 30분 넘게, 구독 API 의 응답 시간 초과 시험이 15분 상한까지 멈춤). HTTP 상한은 `platform/deadline.ts` 의 `deadline`·`withDeadline`(보통 타이머로 끊고 끝나면 지운다). `unref` 는 주기 작업(`platform/schedule.ts` 의 `repeat`)처럼 아무도 기다리지 않는 타이머에만 쓴다. CI 의 단위 테스트 단계에는 15분 상한이 있다.
  - 시험에서 기대 경로를 만들 때도 `realPath`(`platform/real-path.ts`)를 쓴다 — Bun 의 `realpathSync` 는 Windows 의 짧은 이름(`RUNNER~1`)을 펴지 않아, `realPath` 로 경로를 구하는 코드와 비교하면 Windows 에서만 어긋난다(CI 실측).
  - 설정은 `config/config.ts` 의 `loadConfig` 한 곳에서 읽는다(OS 환경변수 → `.env`). 필수 설정에 기본값 없는 자리를 만들지 않는다. `server/` 에만 있는 설정 키(지금은 `DEV_AGENT_STATIC_DIR`)는 이 절에만 적고, `.env.example`·README 표에는 Java 를 지울 때 옮긴다(그 두 문서는 지금 실행되는 Java 앱 기준이다).
  - 정적 파일은 `http/static.ts` 의 `serveStatic` 이 링크를 푼 실제 경로로 폴더 안인지 다시 확인한다. `resolveInside` 는 경로 글자만 보니, 다른 곳(작업 공간 파일 조회 등)에서 쓸 때도 실제 경로 확인을 함께 넣는다.
  - `.env` 읽기는 Java 와 한 가지가 다르다: 따옴표로 감싼 값 안의 ` #` 을 주석으로 자르지 않는다(Java `Bootstrap.readEnv` 는 `"a #b"` 를 `"a` 로 읽는다 — Java 쪽은 아직 고치지 않았다).
  - `/api/system/status` 의 `busy`·`setup`·`db` 는 `boot/services.ts` 가 채운다(`StatusSources`). 지금 `busy` 는 작업 중인 이슈 세션 수 + 실행 중인 질의(1) + 작업 공간의 요청(줄 선 것 포함) + 플랫폼 관리 요청(1), `setup` 은 이슈 에이전트가 꺼져 있으면 「GitHub 연결(이슈 에이전트·질의)」, 메신저가 없으면 「메신저 연결(선택)」(Java 와 같은 글).
- **Bun 의 자동 `.env` 읽기는 끈다**: 값 안의 `$이름` 을 환경변수로 풀어 버린다(`B=pa$HOME` → `pa/Users/…`, 실측) → 토큰·비밀번호가 조용히 바뀐다. `.env` 는 `config/env.ts` 의 `readEnvFile`(Java `Bootstrap.readEnv` 와 같은 규칙)이 읽고, 실행 스크립트는 `--no-env-file`, 빌드는 `--no-compile-autoload-dotenv` 를 붙인다. `bun run src/main.ts` 를 플래그 없이 직접 돌리지 말 것. `.ts` 를 실행하는 `package.json` 스크립트는 모두 `--no-env-file` 을 붙인다(테스트가 확인한다). 자식으로 Bun 을 띄울 때도 같다 — `bunx` 대신 `process.execPath --no-env-file <파일>`(`scripts/db-generate.ts`).
- **실행 파일 크기**: Claude Code 실행 파일을 내장하면 456MB 가 된다(그 파일 하나가 410MB, 실측). 내장하지 않고 사용자가 설치한 Claude Code 를 가리킨다(`pathToClaudeCodeExecutable`) — 62~95MB.

## 실행 · 빌드 · 배포 (소스 실행)

- 빌드: JDK 17 로 `.\gradlew.bat test bootJar`. 산출물 `build/libs/dev-agent.jar`. 실행 방식은 둘뿐이다 — 서버는 systemd unit(`deploy/README.md`), 개발 PC 는 `java -jar build/libs/dev-agent.jar`(감시자 없음, 화면의 「재시작」은 거부됨). 새 빌드는 재시작해야 반영된다.
- **재시작은 이슈 세션이 대기 상태(DESIGN_WAIT/REVIEW_WAIT)일 때만.** 작업 중(ANALYZING/FIXING/VERIFYING/PUSHING) 재시작하면 그 세션은 FAILED 처리된다. 확인: `GET http://localhost:8777/api/issues`.
- 화면(**Dev Agent**): `http://localhost:8777/` → 홈 `/home.html`(Alt+1, 전체 현황) · 에이전트 `/agent.html`(Alt+2) · 질의 `/research.html`(Alt+3, 탭 이름 「리서치」) · 작업 공간 `/workspace.html`(Alt+4, 등록한 폴더에서 대화하며 작업) · 메신저 `/messenger.html`(Alt+5, 알림 유형 켜기/끄기) · 플랫폼 `/platform.html`(Alt+6, 연동·에이전트 설정·스킬·MCP·RAG). 예전 `/index.html`·`/admin.html` 은 메신저로 리다이렉트(`admin/WebConfig`). 홈·메신저·플랫폼은 `static/admin.js`·`admin.css` 를 함께 쓰고 각 HTML 이 필요한 `load*()` 만 부른다 — **admin.js 최상위에서 요소에 이벤트를 걸 때는 `on(id, ev, fn)`**(요소가 없는 화면에서 예외가 나면 그 화면 전체가 멈춘다). 전부 localhost 전용.
- 설정은 `application.yml`(기본값) + `.env`(비밀값, git 제외). 예시는 `.env.example`. **토큰/비밀번호는 절대 커밋하지 않는다.**
- 로그: `logs/dev-agent.log`. DEBUG 로그는 시끄러우니 grep 시 필요한 것만 본다.

## 기동 준비 · 실행 방식 (11-16)

- **두 가지 실행 방식**: ① 서버 — jar + systemd(`deploy/`, `DEV_AGENT_RUN_MODE=systemd`), ② 개발 PC — `java -jar`(`DB_URL` 지정 또는 내장 DB). `main` 은 `Bootstrap.prepare()` 뒤 Spring 을 띄운다. 예전의 실행 파일 패키지(`Launcher`·트레이·jpackage)와 `run.cmd` 감시 루프는 없다(2.0.0).
- `Bootstrap.prepare()`(Spring 전, `.env` 를 직접 읽음): `.env` 없으면 틀 생성(`resources/dist/env.template`) → (메신저 기본값은 `platform.messenger=none` — `messenger/none/NoMessengerAdapter`: 방 없음, 전송 버림) → `DB_URL` 없으면 내장 PostgreSQL(`EmbeddedDb`, zonky, 홈의 `pgdata-embedded/`·`pg-bin/`, 포트 54329, 127.0.0.1 trust) → `bot_setting` 테이블이 없으면 `db/schema.sql`(jar 에 포함, **DROP 문 제외**) 실행.
- **필수 설정에 기본값 없는 자리표시자(`${X}`)를 새로 만들지 말 것** — 설정 없이 첫 기동이 실패한다. 숫자형은 `${X:0}`. `.env` 틀에 빈 값(`KEY=`)을 두면 yml 기본값을 빈 문자열로 덮으니 숫자·기본값 있는 키는 주석으로 둔다.
- 내장 DB 는 앱이 강제 종료되면 서버만 남는다 → 다음 기동이 포트가 열려 있으면 그대로 붙는다. 정상 종료(`/api/system/shutdown`)는 종료 훅이 DB 까지 내린다. 첫 기동은 바이너리 풀기+initdb 로 1분, 이후 8초 안팎.
- 종료 코드 규약: 앱이 종료 코드 10(`SystemController.EXIT_RESTART`)으로 끝나면 감시자(systemd `Restart=on-failure`)가 다시 띄우고, 0 이면 다시 뜨지 않는다. 감시자 없이 뜬 앱(`direct`)은 「재시작」을 거부한다(`RunMode.supervised`).
- Claude CLI 경로는 박아 두지 않는다: `config/ClaudeCliLocator`(PATH → npm 전역 → `~/.local/bin` → Homebrew). OS 차이는 `platform/Os`(`viaShell`·`shellLine`)로 — `cmd /c` 를 직접 쓰지 말 것.
- 설치 점검 `ops/Doctor`(`/api/system/doctor`, 60초 캐시, 토큰 없음 — TS 판은 `server/src/ops/doctor.ts`) — 새 외부 의존(도구·서버)을 추가하면 항목과 "고치는 방법" 한 줄을 여기에 넣는다. `/api/system/status` 는 화면이 자주 부르므로 외부 호출 금지.
- 구성 묶음 `admin/BundleController`: 스킬·사용자 MCP·루틴·에이전트 설정·대상 프로젝트만. **계정·토큰·`.env` 값은 절대 넣지 않는다**(MCP 는 `saveCustom` 검증을 그대로 타게 해 비밀 헤더가 든 묶음은 거부된다). 새 "공유할 만한 구성"이 생기면 export/import 양쪽에 추가.
- **다른 사이트로부터의 보호는 `config/AccessControlFilter` 한 곳이 맡는다(Host 확인은 2.8.0 에 합침)**: ① Host 확인(모든 요청) — 호스트가 이 PC(localhost·127.0.0.1·[::1])나 `ACCESS_ALLOWED_HOSTS`·`ACCESS_ALLOWED_ORIGINS` 의 호스트가 아니면 403(DNS rebinding 으로 GET 응답 — 작업 공간의 파일 내용 등 — 을 읽어 가는 것 차단). ② Origin 확인 — GET·HEAD·OPTIONS 가 아닌 요청은 경로와 무관하게 Origin 이 루프백이거나 `ACCESS_ALLOWED_ORIGINS` 여야 한다. 그래서 **새 POST 엔드포인트에 따로 확인을 넣을 필요는 없다**. Origin 이 없는 요청(curl·세션의 로컬 API 호출)은 통과한다 — 그것도 막아야 하는 호출(작업 공간의 실행 전 확인 허용/거부, 요청별 되돌리기)은 컨트롤러가 `AccessControlFilter.fromPage(req)` 를 확인한다. `/mcp/approval/**` 는 CLI 가 Origin 없이 부르므로 통과하고 주소의 토큰으로 구분한다.
- 루틴: `RoutineService.isDue` — 오늘이 대상 요일 && 예약 시각 지남 && 그 시각 이후 실행·수정된 적 없음(수정 시각을 보는 이유: 오후에 만든 09:00 루틴이 바로 돌지 않게). `research_job.requester` 는 VARCHAR(32) 라 `"routine"` 고정(이름을 붙이면 넘친다).

## 버전 (11-17)

- `build.gradle` 의 `version` 한 곳(major.minor.patch) → `buildInfo()` → `/api/system/status` → 상단바 배터리 왼쪽 `v1.1.0`·플랫폼 시스템 카드·배포 파일 이름. 시작은 1.0.0(첫 실행 파일 배포), 알림함부터 1.1.0.
- 플랫폼 관리(렌치 버튼 채팅 창)부터 1.8.0, 메신저 알림 유형별 끄기부터 1.9.0, 리서치 이미지 첨부부터 1.10.0, 기본 스킬부터 1.11.0, 에이전트 화면 문서·Diff 보기 정리부터 1.12.0, 메신저 포트 축소·수집/요약/멘션/문서 RAG 제거부터 2.0.0, GitHub 연동(GitLab 교체)부터 2.1.0, 이름 정리(gitlab→issue 패키지·ISSUE_* 설정·DB 컬럼)와 화면 GitHub 표기부터 2.2.0, Telegram 메신저 어댑터부터 2.5.0, Telegram `/` 명령 메뉴부터 2.6.0, 메신저 선택 버튼(인라인 키보드·답장 입력)부터 2.7.0, 따로 자라던 1.13~1.18 줄기(에이전트 화면 집중 보기·글자 크기·Diff 파일 트리, 작업 공간 탭, Host 확인)를 2.x 구조로 옮겨 합친 것부터 2.8.0. 2.0.x~2.2.x 는 서버에 반영된 적 없는 전환 중 버전이다.
- 1.13.0~1.18.0 은 main 과 갈라져 따로 자란 줄기(`legacy/workspace-1.18`)의 번호다 — 아래 작업 공간 절의 1.1x 표기는 그 줄기 기준이고, 2.8.0 에서 2.x 구조(포트-어댑터·`issue` 패키지·`AccessControlFilter`·메신저 첫 단어 명령)로 옮겼다.
- 올리는 기준: **major** = 기존 설치가 그대로는 안 도는 변경(설정 키·DB 스키마 비호환, 실행 방식 변경) / **minor** = 기능 추가(화면·API·설정 추가, 하위 호환) / **patch** = 버그 수정·문구·내부 정리. 사용자에게 보이는 변경을 커밋할 때 같이 올린다(문서만 고친 커밋은 그대로).

## 플랫폼 관리 (11-23, 1.8.0)

- 목적: 플랫폼 자체를 고치려고 터미널에서 Claude Code 를 켜는 일을 화면 안으로. `MaintainService` 가 **이 소스 저장소를 cwd 로** `CodingAgent.run(…, Stage.FIX, Overrides(source="maintain"))` 을 돌린다(그래서 이 CLAUDE.md 가 그 세션에도 읽힌다). worktree 없음 → 한 번에 한 요청(`submit` 이 진행 중이면 거부), 대화(`maintain_turn.thread_id`)마다 세션 하나를 `--resume`. 이벤트는 `IssueEventBus` 공유(세션 id = `EVENT_BASE(20억)` + 차례 id).
- **세션은 push·재시작을 하지 않는다.** 세션은 봇의 자식 프로세스라 재시작하면 같이 죽고(재기동 때 RUNNING 은 FAILED 로 닫고 「이어서 진행해 줘」로 같은 세션 재개), 푸시는 사람이 본 뒤 올린다. `ClaudeCliAgent` 가 source 가 `maintain` 이면 `--disallowedTools Bash(git push:*)` 를 붙이고, 사용자 정의 MCP 를 빼고, JAVA_HOME 을 이 JVM 의 JDK 로 둔다. 창의 「푸시」= `MaintainService.push()`(`git push -u origin <현재 브랜치>`, 강제 없음), 「재시작 적용」= 기존 `/api/system/restart`(`busyCount` 에 `maintain.busy()` 포함). 「재시작 적용」은 `build/libs/dev-agent.jar` 수정 시각이 JVM 시작보다 나중일 때만 보인다.
- 켜지는 조건: `maintain.repo-dir` 가 비면 실행 디렉터리가 소스 저장소(`.git`·`build.gradle`·`src/main/java`, `isSourceRepo`)일 때만. 배포판은 꺼져 있고 버튼도 숨는다(`GET /api/maintain` 의 `enabled`). 허용 도구는 `maintain.tools`.
- 상태를 바꾸는 API(`POST /api/maintain`, `…/abort`, `/push`)는 전부 공통 Origin 확인(`config/AccessControlFilter`)을 받는다 — 요청이 코드 수정 세션으로 이어지므로 다른 사이트 페이지가 지시를 밀어 넣지 못하게. 새 엔드포인트를 추가할 때도 지킬 것.
- 화면은 `ui.js` 의 "플랫폼 관리" 블록 하나(모든 탭 공통, `dialog.maint`). **SSE 를 쓰지 않고** 창이 열린 동안만 폴링한다(진행 중 2초, 저장소 상태 10초) — 탭 문서마다 연결을 열면 호스트당 6개 제한에 닿는다. 창(dialog)이 떠 있으면 토스트가 가려지므로 안내는 `mtNote`(창 안 한 줄). 알림함 항목의 link `#maintain` 은 창을 여는 신호.
- 스킬 단계 키에 `maintain` 추가(`AgentSkill.STAGES`). 예전에 "전 단계"로 저장된 스킬은 네 단계가 명시돼 있어 플랫폼 관리 세션에는 실리지 않는다(대상 프로젝트용 지침이 섞이지 않게 — 의도된 동작).
- 이 세션(Claude Code)의 Bash 도구에서 **작은따옴표가 든 따옴표 친 heredoc(`<<'EOF'`)은 "unexpected EOF" 로 깨진다**(11-23 두 번 실측). 여러 파일을 스크립트로 고칠 때는 스크립트를 Write 도구로 파일에 쓴 뒤 실행.

## 작업 공간 (11-24, 1.14.0)

- 목적: 이슈로 등록할 만큼은 아닌 수정·인프라 확인·논문/문서/실험 폴더 작업을 **바로 소통하며** 처리(터미널·VSCode 의 Claude Code 를 켜던 일). GitHub 이슈를 쓰지 않는 사용자도 일을 시작할 수 있는 길이다. 엔진은 플랫폼 관리와 같은 구조다(`WorkspaceService` ≈ `MaintainService`: 대화 = 세션 하나 `--resume`, 재기동 때 RUNNING 은 FAILED 로 닫고 「이어서 진행해 줘」, 이벤트는 `IssueEventBus` 공유, 세션 id = `EVENT_BASE(30억)` + 차례 id). 플랫폼 관리는 "이 저장소 하나 + 푸시·재시작 버튼"인 특수한 경우로 그대로 뒀다 — 두 서비스를 합치는 일은 아직 하지 않았다(중복: 실행 루프 90줄).
- 작업 공간 = 등록한 폴더 하나(`workspace` 테이블), worktree 없음 → **같은 작업 공간은 한 번에 한 요청**(`findActiveIn`), 다른 작업 공간끼리는 `workspace.concurrency`(기본 2) 워커 풀. `checkPath` 가 절대 경로·실제 디렉터리만 받고 드라이브 루트·사용자 홈 자체는 거부한다.
- **실행 방식은 작업 공간의 `mode` 둘 중 하나다(1.16.0, 그 전의 read/edit/full 은 `migrateModes` 가 옮긴다)**: `bypass` = `--permission-mode bypassPermissions`(묻지 않고 전부, push 포함 — 프롬프트로 "요청받았을 때만") / `ask` = `--permission-mode manual` + `--permission-prompt-tool mcp__approval__ask`. 호출별 구성은 `CodingAgent.Overrides.access`(`Access`: permission·mcpServers·skills·askConfig·askTool, 5인자 생성자는 그대로)로 넘긴다. **`acceptEdits` 에서는 허용 목록에 없어도 편집 도구가 돈다**(그래서 ask 는 manual).
- 확인 후 실행(ask)의 구조: CLI 가 허용 목록(`askFreeTools` = 읽기·검색) 밖의 도구를 쓰려 하면 확인 도구를 부른다 → `WorkspaceAskController` 가 아주 작은 MCP 서버(`POST /mcp/approval/{token}`, JSON-RPC 한 번에 한 응답: initialize·tools/list·tools/call)로 받아 `WorkspaceApprovals.await` 에서 사용자의 답을 기다린다 → 화면이 `thread().pending` 을 카드로 띄우고 `POST /api/workspaces/approvals/{id}`(allow·remember·message). 토큰은 차례마다 새로 만들어 임시 설정 파일(`--mcp-config` 두 번째 파일)에 주소로 넣고 끝나면 닫는다. **실측한 계약(CLI 2.1.330, 공식 문서에 없음)**: 도구 인자는 `tool_name`·`input`(+`tool_use_id`), 답은 text 블록 안의 JSON `{"behavior":"allow","updatedInput":<input>}` / `{"behavior":"deny","message":"…"}` — 거부 사유가 세션에 그대로 전달된다. HTTP MCP 는 응답 없는 호출을 5분 뒤 끊으므로 `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT=0` + `MCP_TOOL_TIMEOUT`=실행 상한을 자식 env 에 넣고, 기다림의 상한은 `ASK_WAIT_MS`(40분 — 에이전트 무응답 상한 45분보다 짧아야 답이 없을 때 세션이 죽지 않고 거부로 이어진다).
- `ClaudeCliAgent` 는 source 가 `workspace` 면 JAVA_HOME 을 바꾸지 않고(사용자 환경 그대로), MCP 는 **작업 공간에서 고른 서버만** 싣는다(2.8.0: `workspace.mcp_servers` 쉼표 이름 → `Workspace.mcpList` → `Access.mcpServers` → `McpConfigService.forSession`. 1.18 에서 온 행은 `mcp_servers` 가 NULL 이라 `ops_mcp=true` 면 등록된 서버 전부, 아니면 없음). 금지 목록(`disallowedTools` — curl·wget·`.env` 읽기)은 「바로 실행」이어도 그대로 걸린다(main 의 T-023 방침 — 세션이 로컬 API 를 부르거나 비밀을 읽지 못하게). 스킬은 단계 키 `workspace`(`AgentSkill.STAGES` — fix 단계용 대상 프로젝트 지침이 논문 폴더 세션에 섞이지 않게)인 것 + 작업 공간마다 고른 것(`workspace.skills` → `SkillService.promptNote(stage, names)`).
- 폴더 찾아보기(`GET /api/workspaces/browse`, Origin 확인): 브라우저는 폴더의 절대 경로를 알려 주지 않으므로(`showDirectoryPicker`) 서버가 이 PC 의 폴더를 한 단계씩 보여 준다(하위 폴더 이름만, 숨김 제외). 시작 위치 `workspace.base-dir` → 홈. 네이티브 폴더 창은 쓰지 않았다(작업 스케줄러로 뜬 JVM 은 화면이 없을 수 있고 원격에서는 뜻이 없다).
- 상태를 바꾸는 API 는 공통 Origin 확인(`AccessControlFilter`)을 받는다 — 폴더 등록과 요청이 코드 실행으로 이어진다. `busyCount` 에 `workspaces.busyCount()` 포함(줄 서 있는 요청도 센다).
- **「확인 후 실행」이 스스로 뚫리지 않게 지킬 것(1.17.0 점검에서 고친 구멍들)**: ① ask 세션에는 묻지 않고 도는 셸이 하나도 없어야 한다(있으면 세션이 로컬 API 로 자기 확인을 허용한다) — 허용 목록은 `askFreeTools`(Read·Grep·Glob·LS)뿐이고 웹 접근도 확인을 거친다. curl 은 공통 금지 목록으로도 막힌다. ② 허용/거부 API 는 `AccessControlFilter.fromPage`(Origin 없는 호출 거부) + 확인 id 는 무작위. MCP 도구도 ask 세션에서는 허용 목록에 넣지 않는다(`ClaudeCliAgent.allowList` — 넣으면 DB 쓰기 같은 MCP 호출이 묻지 않고 돈다). 플랫폼 관리 세션은 작업 공간 API 전체(`api/workspaces`)를 curl 로 부르지 못한다(`MAINTAIN_DENIED_APIS` — Origin 을 붙여 화면인 척할 수 있고, 등록 수정으로 확인 후 → 바로 실행·MCP 추가도 된다. 작업 중인지는 `/api/system/status` 의 busy). ③ 한 차례에 동시에 기다리는 확인은 4건까지(`WorkspaceApprovals.MAX_PENDING_PER_TURN` — 기다리는 동안 서버 스레드를 하나씩 잡는다, 풀은 16). 남은 약점: 확인 도구 주소(토큰)가 든 임시 설정 파일은 세션이 Read 로 읽을 수 있다 — 읽어도 "확인 요청을 만드는 것"만 되고 허용은 못 한다.
- 문서 미리보기의 링크·그림 주소는 **속성에 넣기 직전에 반드시 `esc`**(`mdDoc` 의 `inline`): `joinPath` 가 `%22` 를 따옴표로 되돌리므로 빠뜨리면 작업 공간의 문서(받아 온 저장소·세션이 쓴 파일)가 이 화면에서 스크립트를 실행한다 → 곧 임의 명령 실행이다(1.17.0 에 고침, 검증: 속성 끼워 넣기·javascript: 주소 모두 무력화).
- 기능 사이의 넘겨주기는 **localStorage `ws.draft`**(`{text, from, at}`) 하나로 한다: 리서치 `toWorkspace(id)`·에이전트 `toWorkspace()` 가 쓰고 `UI.nav('/workspace.html')`, 작업 공간의 `takeDraft()` 가 `storage` 이벤트(다른 탭 문서가 썼을 때)와 첫 로드 때 읽어 입력칸에 넣는다(10분 지난 것은 버림, 보내는 것은 사용자). 반대 방향은 답변의 「이슈로 등록」→ `/api/issues-create`(리서치와 같은 흐름). 이슈 알림의 링크는 `/agent.html#ref=<group/repo#번호>`(`NotificationService.issueLink` → `agent.html hashId` 가 세션으로 푼다). **알림함 안의 링크는 `noticePanel` 클릭 처리에서 직접 `nav()`** 한다(전파를 막아 문서의 링크 가로채기가 못 본다 — 안 하면 바탕 문서가 통째로 새로 읽힌다).
- 화면 `workspace.html`: 왼쪽 작업 공간(고른 것 아래에 대화 목록) · 오른쪽 대화. SSE 없이 폴링(진행 중 2초 대화만, 목록 15초 `UI.every`). 주소 `#w=<작업 공간>&t=<대화>`(알림함 링크도 이 형식), 마지막으로 보던 것은 localStorage `ws.sel`·`ws.thread.<id>`·`ws.model`. 답변 마크다운은 `UI.mdLite`(= 플랫폼 관리의 `mtMd`). 탭이 여섯이 되면서 단축키가 밀렸다(메신저 Alt+5, 플랫폼 Alt+6) — 탭을 추가하면 `ui.js` 의 nav·단축키 맵·`TABS`·`PAGE_NAMES` 네 곳.
- 파일 패널(1.15.0, `WorkspaceFiles` + `workspace.html` 의 "파일 패널" 블록): 읽기 전용 GET 넷 — `…/{id}/tree?dir=`(한 단계, `.git` 숨김) · `/file?path=&ifMtime=`(글 1.5MB 까지, 그림·바이너리·큰 파일은 표시만) · `/raw?path=`(png/jpg/gif/webp 만 — **svg 는 스크립트를 담을 수 있어 그림으로 내보내지 않는다**) · `/diff?path=`(`git diff HEAD`). 모든 경로는 `resolveInside` 를 거친다(.. · 절대 경로 · 바깥을 가리키는 링크 거부) — 새 조회를 추가할 때도 반드시. 화면은 경로를 `data-*` 에 싣고 위임 클릭으로 받는다(경로의 따옴표). 열어 둔 파일은 3초마다 `ifMtime` 으로 수정 시각만 확인한다.
- 이번 차례에 바뀐 파일(`workspace_turn.changed`, 줄마다 `A|M|D 경로`): **git 이 아니라 실행 전후 폴더 스냅샷 비교**다(`snapshot`/`changes`, git 저장소가 아닌 논문 폴더·셸로 바꾼 파일도 잡으려고). 의존성·빌드 폴더(`SNAPSHOT_SKIP`)는 보지 않고 파일 3만 개를 넘으면 생략(null). 스냅샷은 `walkFileTree` 의 속성을 쓴다(파일마다 stat 을 따로 부르면 수십 배 느리다).
- **Windows 에서는 git 실행이 건당 1초를 넘기도 한다**(JVM 에서 2초, 실측) → 변경분 조회는 git 을 한 번만 부르고(`git diff HEAD` 실패 = 저장소 아님·커밋 없음), 화면은 「변경분」을 눌렀을 때만 부른다. 주기 갱신에 git 을 넣지 말 것. 또 **로컬 API 시간을 잴 때 `localhost` 로 재면 IPv6 시도 때문에 2초가 더 붙는다**(서버는 127.0.0.1 에만 바인딩) — `127.0.0.1` 로 잴 것(파일 조회 0.09초를 3.9초로 오판함).
- 문서 미리보기 `mdDoc`(workspace.html)은 에이전트 화면 `md()`·`UI.mdLite` 와 별개다: 문단 줄 잇기·중첩 목록·인용·표·그림(상대 경로 → `/raw`)·문서 사이 링크(`data-open`). 수식은 글자 그대로, 구문 강조 없음.
- **화면 배치(1.18.0)**: 칸을 넷(작업 목록·대화·트리·파일)으로 나누면 칸마다 좁다 → 평소에는 대화와 파일 두 칸, 나머지는 겹쳐 띄운다. 전부 `workspace.html` 의 클래스 전환이다: `body.sideoff`(목록 접기, Alt+B — 머리줄 이름을 누르면 `body.sidepop` 으로 같은 `.wside` 가 fixed 로 겹쳐 뜬다. 고른 작업 공간이 없으면 접지 않는다) · `.wfiles.treeopen`/`.pin`(트리 겹침/고정 — 파일을 고르거나 바깥을 누르면 닫힘) · `#main.fmax`(파일만 크게, Alt+Shift+P) · `#main.narrow`(본문 폭 760px 미만이면 파일을 열 때 대화를 접는다 — **화면 폭이 아니라 본문 폭 기준**이라 ResizeObserver 가 붙인다) · `--chat-w`(대화 | 파일 경계, `.wsplit` 을 끌어 %로 저장 `ws.split.<id>`). 격자 폭과 손잡이 위치가 같은 `clamp()` 식을 쓰니 한쪽을 바꾸면 같이 바꿀 것.
- **별도 창(`#…&pop=1`, `body.pop`)**: 같은 `workspace.html` 이 파일 패널만 그린다. 창 사이 신호는 localStorage 의 `storage` 이벤트 — 대화 창 → 파일 창 `ws.popopen`(연 파일), 파일 창 → 대화 창 `ws.quote`(긁은 인용·경로). 떼어 둔 동안(`popAlive()`) 대화 창의 `openFile` 은 자기 패널을 열지 않는다. 대화 창을 새로 읽으면 창 참조를 잃어 다시 자기 패널에 연다(그때는 다시 떼면 된다).
- **파일 찾기(Ctrl+P · 입력칸의 `@`)**: `GET …/{id}/names`(전체 경로 2만 개까지, 스냅샷과 같은 폴더 제외) 를 한 번 받아 30초 기억하고 화면에서 거른다(`qoScore`: 이름에 포함 > 경로에 포함 > 글자 순서만 맞음). 타자마다 서버를 부르지 않는다.
- **긁어서 질문(`selCheck`/`quotePick`)**: `#fview`·답변(`.wa .md`)에서 글을 긁으면 버튼이 뜬다. 줄 번호는 원문 보기에서만(`pre.cd` 앞부분의 줄 수) — 미리보기·변경분은 경로만 싣는다.
- **요청별 되돌리기(1.18.0, `WorkspaceCheckpoints`)**: 작업 디렉터리 `workspace-ckpt/<작업 공간 id>/` 에 폴더 사본(`mirror/`)을 두고 요청 직전에 달라진 파일만 맞춘 뒤(`sync` — 통째로 다시 뜨지 않는다), 끝나면 바뀐 파일의 요청 전 내용(사본에서 옮김)과 요청 후 내용을 `t<차례 id>/before|after` 로 떼어 둔다(`capture`, `manifest` = 잘리지 않은 변경 목록). 되돌리기(`revert`)는 **그 요청이 남긴 상태 그대로인 파일만** 건드린다(지금 내용 = after 일 때만 before 로) — 이후의 다른 요청·손 편집을 덮어쓰지 않으려는 것이니 이 조건을 느슨하게 하지 말 것. 대상 밖: 파일 8천 개·300MB 초과 폴더(지점 없음), 2MB 초과 파일(건너뜀), 폴더 밖 부작용. 차례의 `checkpoint`(조회 때 채움)·`reverted_at`. 되돌린 뒤 같은 대화의 다음 요청 앞에 "되돌렸다"는 참고를 붙인다(`revertedSince` — 세션은 모르므로). 되돌리기 API 는 `fromPage`(세션이 스스로 부르지 못하게). 되돌려 놓은 파일은 지금 시각을 단다(옛 수정 시각이면 make 같은 도구가 다시 빌드하지 않는다). 작업 공간의 폴더를 바꾸면 그 작업 공간의 지점을 모두 버린다(`save` → `drop`). 요청별 변경분은 `git diff --no-index`(저장소 불필요) — **머리줄에 보관 폴더의 절대 경로가 들어 있어 첫 `@@` 부터만 내보낸다**.
- **메신저 명령(1.18.0 의 `@AI 작업` → 2.8.0 에 첫 단어 명령으로, `MessengerCommandRouter` → `WorkspaceService.messengerCommand`)**: 자기 대화 `작업 <작업 공간>: <요청>`(마지막 대화에 이어서) · `새작업 …` · `작업 상태|허용|거부 <이유>|중단|목록`(Telegram 메뉴 `/work`·`/work_new`). 명령의 답은 `[작업]` 접두어로 `sendToSelf`(알림이 아니라 항상). `작업 허용|거부` 는 **메신저로 시킨 차례(origin=messenger)의 확인에만** 답한다(`WorkspaceApprovals.oldestIn` — 화면에서 시작한 요청의 확인을 메신저가 대신 허용하지 않게). 명령 낱말(허용·거부·중단·상태·목록)로 시작하는 요청은 `작업 <이름>: …` 로 보내야 한다(이름이 없으면 명령으로 읽힌다). 그렇게 들어온 차례는 `origin=messenger` — 끝나면 답 앞부분(1,800자)과 화면 주소를, 「확인 후 실행」의 확인 요청은 건마다 자기방으로 보낸다(`notifySelf(NOTICE_WORKSPACE, …)` — 메신저 탭에서 끌 수 있다). 접두어 `[작업]` 이 붙은 봇 글은 어댑터가 자기 글로 거른다(`receiveSelf` 규약). 이름은 정확히 → 유일한 앞부분 → 유일한 포함 순으로 찾고, 둘에 걸리면 고르지 않는다(엉뚱한 폴더에서 일하지 않게). **실제 메신저를 거친 왕복은 아직 돌려 보지 않았다**(명령 해석·접수·결과 글은 단위 테스트 `WorkspaceMessengerTest`·`MessengerCommandRouterTest`).
- 구성 묶음(`BundleController`)에는 넣지 않았다(경로가 PC 마다 다르다). 아직 없는 것: 화면에서 직접 편집, 수식 렌더링·구문 강조, 긴 실험의 백그라운드 실행, 자주 쓰는 요청 저장, 루틴으로 예약 실행.
- 재시작하지 않고 화면만 볼 수는 없다(새 API 가 필요) — E2E 는 시험 폴더를 등록해 haiku 로 한두 차례 돌려 확인했다(편집 모드에서 파일 수정·후속 질문의 맥락 유지, 읽기 모드에서 파일 미변경).

## 알림함 (11-17)

- 방향: **메신저는 활용하되 의존하지 않는다.** 사용자가 알아야 할 일은 메신저 전송과 별개로 `NotificationService.add(kind, level, title, body, link)` 로 남긴다(실패해도 예외 없음). 현재 기록 지점: `IssueNotifier.sendSelf`(이슈 안내문 → `addIssue`, 첫 줄이 제목, 수준은 `issueLevel` 문구 규칙), `ResearchService.finish`(자기방 알림 여부와 무관), `AlertService`(시작·오류). 새 기능이 자기방으로만 알리게 만들지 말 것.
- **메신저 알림 유형별 끄기(1.9.0)**: 플랫폼이 스스로 자기방에 보내는 알림은 `MessengerService.NOTICES`(issue·research·system)의 유형을 달아 `notifySelf(kind, text)` 로 보내거나, 전송 전에 `notifyOn(kind)` 를 확인한다(꺼짐 목록은 `bot_setting.messenger_notify_off`, 기본 전부 켜짐, 메신저 탭 "메신저 알림" 카드 · `/api/messenger-notify`). **새 자기방 알림을 `sendToSelf` 로 직접 보내지 말 것** — 사용자가 끌 수 없게 된다. 사용자가 메신저에서 친 명령(`이슈 …`·`질문 …`)의 답은 알림이 아니므로 `sendToSelf` 그대로(항상 전송). 꺼도 내용은 남아야 한다: 이슈·리서치·시스템은 알림함. 예전 설치에 저장된 `summary`·`mention` 꺼짐 값은 읽을 때 무시한다.
- 서버는 읽음 상태를 모른다: 최근 60건을 메모리 캐시로 돌려주고(추가 때만 다시 읽음, 화면이 1분마다 호출) 읽음·비우기 시각은 브라우저 localStorage `da-notices`(`seen`/`cleared`/토스트 `items`)가 기억한다. `UI.toast()` 는 자동으로 기록되므로 화면 코드는 할 일이 없다.

## 이슈 에이전트 사용법

- 자동: 대상 프로젝트의 열린 이슈 중 라벨 `ai-fix`(스캔 2분 주기, `이슈 스캔`/대시보드 `스캔` 은 즉시). 대상 프로젝트는 플랫폼 탭 「GitHub에서 고르기」(T-029, `GET /api/issues-repos`·`POST /api/issues-projects/set`, 상한 50개), 관리 페이지 "대상 프로젝트" 칩이나 `이슈 프로젝트 추가|삭제 group/repo` 로 바꾼다(`SettingService.getIssueProjects`, DB `bot_setting.projects` 가 `ISSUE_PROJECTS` 보다 우선, 재시작 불필요). 수동: 자기방에 `이슈 group/repo#12` 또는 이슈 URL.
- 동시 처리 `issue.concurrency`(기본 2): 워커 풀 + 세션별 직렬 체인(`submit(sessionId, …)`), `findActiveAll/findWaiting`. 대기 세션 2건 이상이면 자기방 답변 앞에 `shop#1`/`#7` 대상 필수(`splitSessionRef`). 에이전트 실행 상한은 단계별(`CodingAgent.run` 의 stage): 분석 60분/80턴, **개발 4시간/600턴**(`issue.agent.fix-timeout-ms`), 리뷰어 60분(`issue.verify.reviewer-timeout-ms`), 무응답 45분(`idle-timeout-ms`, stream 출력이 없으면 중단 — 긴 gradlew build 가 20분을 넘겨 끊긴 실측). 초과 시 `AgentTimeoutException` — 개발 단계는 `timeoutToReview()` 가 변경을 보존한 채 REVIEW_WAIT 로 넘기고 「피드백: 이어서 진행」으로 같은 세션 재개. Bash 도구 상한은 단계 상한에 맞춰 최대 50분.
- 토큰 사용량: 모든 Claude 호출이 `llm/UsageService.record` → `claude_usage`(agent — 예전 행의 ops·chat 은 남아 있고 새로 생기지 않는다). `GET /api/usage`, 상단바 배터리(`ui.js renderBattery`). **실제 구독 사용률**은 `UsageService.planUsage()` 가 `~/.claude/.credentials.json` 의 OAuth accessToken 으로 `https://api.anthropic.com/api/oauth/usage`(헤더 `anthropic-beta: oauth-2025-04-20`)를 호출해 `five_hour/seven_day.utilization`(%)·`resets_at` 을 받는다(Claude Code `/usage` 와 같은 소스, 실측 OK, 3분 캐시 — 코드의 `PLAN_TTL_MS`). `isLimited()` 는 이 값(100%)을 우선 본다. 토큰은 절대 로그·응답에 싣지 않는다. **사용량 한도**는 CLI 가 텍스트 "You've hit your session limit · resets 2:20pm (Asia/Seoul)" 로 알리고 result 는 오류가 아닌 0턴 빈 결과(실측 11-12) → `ClaudeCliAgent` 가 stream TEXT 에서 감지(`UsageService.isLimitText`)해 `UsageLimitException(until)`. `IssueAgentService`: 분석→NEW 로 되돌림, 수정→`interruptedToReview`(변경 없으면 DESIGN_WAIT), 리뷰어→생략, `startNextIfIdle/prefetch` 는 `usage.isLimited()` 동안 보류, 자기방 알림 1회(`notifyLimit`).
- 참고 저장소: 이슈 본문 `## 참고 저장소` 절의 `group/repo`(+`@branch`/`**branch**`/`branch 브랜치`)를 `parseReferenceRepos` 가 뽑아 `GitRunner.prepareReference` 로 `work/<grp__repo>__ref/<branch>` detached worktree 를 만들고(`ensureReferences`, 분석·수정 시작 때), 시스템 프롬프트에 경로+읽기 전용을 안내한다(`referenceNote`). 매 실행 뒤 `guardReferences` 가 변경을 되돌리고 ERROR 이벤트. 다른 서비스 코드를 참고하는 마이그레이션 이슈용. git 은 모든 호출에 `-c core.longpaths=true`(scheduler 같은 깊은 경로 저장소가 Windows 260자 제한으로 checkout 실패하던 문제).
- 질의 워크플로우(`research/ResearchService`): `research_job`(루트+후속, `root_id`), 저장소는 `GitRunner.prepareReference` 의 detached worktree(기본 브랜치) 재사용, 도구는 `agent.analyze-tools`(+문서 curl·MCP), 실행은 `CodingAgent.run(…, Overrides(model, effort, timeout, maxTurns, source="research"))`. 이벤트는 `IssueEventBus` 공유(세션 id = `EVENT_BASE(10억)` + 질의 id, 대시보드 SSE 동일). 한도(`UsageLimitException`) 면 NEW 로 되돌려 60초 틱에서 재시작. 재기동 시 RUNNING 은 FAILED. 메신저 접수(`notify`)는 완료 시 자기방 `[질의]` 알림(이 접두어도 수집 제외). 설정 `research.*`(`ResearchProperties`). MyBatis `<script>` 안에서는 `<>` 대신 `!=`(XML 파싱 오류로 기동 실패 실측).
- 질의 브랜치 선택: `research_job.projects` 항목은 `group/repo` 또는 `group/repo@branch`(첫 `@` 기준, `ResearchService.splitEntry`). 접수 때 `normalizeProjects` 가 브랜치 존재를 확인하고 기본 브랜치는 표기를 생략한다. 같은 프로젝트의 다른 브랜치를 함께 넣을 수 있다(worktree 가 브랜치별 `work/<grp__repo>__ref/<branch>`). 화면은 `GET /api/research/branches?project=`(기본 브랜치 + 최근 갱신 순 100개)로 선택지를 채운다. 화면에서 프로젝트 항목을 표시할 때 `/` 로 자르면 브랜치의 `/` 때문에 깨지니 `shortEntry` 를 쓴다.
- 질의 2차 검증(`ResearchService.verifyAndRevise`, 기본 켜짐 `research.verify`, 질의마다 `verify` 파라미터): 독립 검증자(새 세션, 테스트 모델, `ResearchPrompts.verifierPrompt`)가 수치 재계산·누락/과잉·근거 표본 확인 후 `## 판정 PASS|FAIL`(`VerifyService.parseVerdict` 재사용). FAIL 이면 `## 문제` 를 작성 세션(`--resume`)에 돌려 1회 수정. 결과 `verify_state`(PASS/FIXED/FAIL/SKIPPED)·`verify_md`. 검증 실행이 실패해도 원 문서는 살린다.
- 질의 이슈 초안(1.4.0): `research_job.kind`(`doc` 기본 / `issue`, 항목마다 따로 — 후속 질문이 물려받지 않음). `issue` 면 `ResearchPrompts.issueDraftPrompt` 가 출력 틀만 이슈 본문(`# 제목` + 배경/현재 동작/요구 사항/수정 방향/확인 방법/참고)으로 바꾸고, 검증 지적 반영은 `reviseIssuePrompt`(본문에 검증 메모가 섞이지 않게). 화면 「이슈로 등록」은 첫 `# ` 줄을 제목으로 잘라 `/api/issues-create` 로 보낸다 — **자동 등록은 하지 않는다**(사람이 확인). 등록 여부는 서버가 모른다(localStorage `research.issued`). 루틴·메신저 접수는 `doc` 고정.
- 대시보드 「진행」+ 입력칸 글(1.2.0): `/api/issues-reply` 의 `note` → `handleReply(…, note)`. DESIGN_WAIT 는 `fix(s, null, note)`(수정 프롬프트에 추가 지시로 덧붙임), REVIEW_WAIT 는 **푸시하지 않고** `fix(s, note)`(반영 안 된 요청을 둔 채 올리지 않기 위해). 자기방 「진행」은 코멘트를 받지 않는다.
- 화면에서 이슈 등록(1.2.0): `POST /api/issues-create`(Origin 확인) → `IssueAgentService.createIssue` → `GitHubClient.createIssue`. 대상 프로젝트만 받고, `start=true` 면 스캔 라벨을 붙여 만든 뒤 `startManual` 로 바로 큐에 넣는다. 에이전트 화면 「가져오기」는 `/api/issues-command?cmd=스캔`. **내 저장소 이슈 시작(2.4.0)**: `GET /api/issues-list` 는 대상이 아닌 내 소유 저장소(`repoList(false)` 60초 캐시의 `repos[].path`)도 조회하고(`target`·`archived`·항목 `blocked`), `POST /api/issues-start`(`IssueAgentService.startIssue`)는 검사(보관·이슈 없음/닫힘/PR·신뢰 작성자·진행 중) 통과 뒤에만 `addProjectChecked(path, false)` 로 대상에 추가하고 시작한 다음 스캔을 건다(추가 → 수동 시작 → 스캔, 스캔이 먼저 집으면 시작이 「이미 진행 중」으로 실패하므로). 두 경로 모두 플랫폼 관리 세션 curl 금지. 왼쪽 위 명령 입력창은 없앴다(1.3.0) — 대신 「이슈 목록」(`GET /api/issues-list?project=` → `openIssueList`, 열린 이슈 50건 + 세션 상태, 창을 열 때만 조회)에서 골라 `issues-command?cmd=group/repo#n` 으로 시작·다시 시작한다. 닫힌 이슈 재실행은 자기방 `@AI 이슈 repo#n` 으로만.
- 질의 이미지 첨부(1.10.0): `research/ResearchAttachments` — 화면이 `POST /api/research/attach`(본문 = 파일 바이트, Origin 확인)로 올리면 작업 디렉터리 `research-attach/tmp/<uuid>.<확장자>` 에 받아 두고, 접수 때 `attachments`(임시 이름 쉼표 구분)를 받아 `research-attach/<질의 id>/<순번>.<확장자>` 로 옮긴다(`research_job.attachments`). 모델에는 **절대 경로를 프롬프트에 적어 Read 도구로 열게** 한다(`promptNote`, 실측 OK — 코딩 에이전트 포트에 이미지 입력을 따로 두지 않았다). 형식은 내용 앞머리로 판별(png/jpg/gif/webp, 10MB·6장), 이름은 서버가 정한다(올린 쪽 이름·경로 불신). 항목마다 따로라 후속 질문이 물려받지 않고, 루틴·메신저 접수에는 없다. 화면은 붙여넣기·끌어놓기·버튼(`attAdd`), 리서치 프로젝트 선택은 「프로젝트 추가」 드롭다운 + `번호 이름 | 브랜치 ▾ | ×` 칩(1.9.2).
- 사용자 정의 MCP 서버: `mcp_server` 테이블 + `McpConfigService.saveCustom/deleteCustom/rebuild()`(설정 파일·허용 도구 재생성, 재시작 불필요). 세션별 고르기는 `forSession(names)` — null 이면 에이전트 설정대로 전부, 목록이면 그 서버만(작업 공간이 쓴다. 일부만 고르면 `mcp-servers-<hash>.json` 을 따로 쓴다, 빈 목록 = 싣지 않음). 내장 운영 서버(opensearch·postgres·k3s-ops)는 없다(2.0.0 에서 제거 — 같은 이름으로 등록해도 된다). **비밀값 저장 금지** — 인증·토큰·키류 헤더는 `${ENV}` 자리표시자만 통과(`validate`), 값은 `Environment`(.env)에서 읽어 자식 env 로만 전달(`env()`). API `/api/mcp-servers`(GET/POST), `/api/mcp-servers/delete`.
- 플랫폼 스킬: `skill/SkillService`(`agent_skill` 테이블, `work/skills/<name>/SKILL.md` 동기화). `promptNote(stageKey)`(analyze|fix|verify|research|maintain|workspace, 작업 공간은 고른 스킬을 더하는 `promptNote(stage, names)`)를 코딩 에이전트 구현체가 시스템 프롬프트에 덧붙인다(`ClaudeCliAgent.runOnce`; 새 `CodingAgent` 구현체도 같은 호출 필요). 본문 1,500자 이하는 인라인, 초과는 파일 참조, 인라인 합계 6,000자 상한(시스템 프롬프트가 명령행 인자라 Windows 32K 제한). API `/api/skills`(GET/POST), `/api/skills/delete`. Claude Code 네이티브 스킬은 쓰지 않는다(`--disable-slash-commands` + 구현체 종속). **기본 스킬(1.11.0)**: `skill/DefaultSkills`(regression-test · new-dependency)를 `SkillService.seedDefaults()` 가 설치당 한 번 심는다(`bot_setting.skills_seeded`, `insertIfAbsent` — upsert 인 `save()` 로 심으면 사용자가 고친 것을 덮어쓴다). 심은 뒤로는 사용자 것이라 지운 스킬을 되살리지 않고, 본문을 고쳐 배포해도 기존 설치에는 반영되지 않는다. 화면 「기본 스킬 다시 넣기」= `POST /api/skills/defaults`(없는 것만). 기본 스킬을 추가할 때의 기준(기본 프롬프트와 겹치지 않기 · 단계 명시 · 특정 도구 전제 금지 · 짧게)은 `DefaultSkills` 주석 — 화면 캡처(화면 검증 도구 없음)와 DB 변경 안전(분석 출력 틀과 중복)은 검토 뒤 뺐다.
- 확인 대기 중 자기방 답변은 **명령(진행/승인/중단/diff/상태)과 `피드백: …` 만** 인정하고 그 외(스티커·잡담)는 무시한다(`IssueAgentService.parseSelfReply`). 대시보드 입력은 접두어 없이 전부 피드백.
- `issue/` 구성(11-16 분해): `IssueAgentService`(상태 기계·큐·대화 처리, 1,700줄) + 협력 객체 `IssueTexts`(순수 함수: 답변 해석·작업 유형·커밋 제목·절 추출, static import), `IssueReferences`(참고 저장소 worktree·안내·변경 되돌림), `IssueProjects`(대상 프로젝트 목록·캐시), `IssueNotifier`(자기방 전송·한도 알림), `IssuePrompts`(시스템/분석/수정 프롬프트). 새 순수 함수는 `IssueTexts` 에, 상태 전이는 서비스에 둔다. 남은 덩어리는 검증(verify)·푸시(push) 흐름 — 상태 전이와 얽혀 있어 통합 테스트 없이 떼지 않았다.
- 흐름: NEW → ANALYZING → DESIGN_WAIT → FIXING → **VERIFYING** → REVIEW_WAIT → PUSHING → DONE. 선분석: NEW → PREPARING → READY(앞 건 종료 후 제시).
- 모델은 플랫폼 탭 "에이전트 설정"의 모델(기획=ANALYZE/개발=FIX/테스트=VERIFY 따로, `SettingService.getAgentModels`, DB 우선, `/api/agent-models`, 허용 fable/opus/sonnet/haiku)에서 바꾼다. `.env` 값은 초기값. 모델을 쓸 수 없으면(`is_error` + "issue with the selected model") `ClaudeCliAgent.run()` 이 `--resume` 으로 opus 재실행(같은 `--session-id` 재사용은 "already in use" 로 거부됨, 실측). 실행 중 모델은 `runInfo()` → overview `running` → 대시보드 아바타.
- 서브/팀 에이전트 토글(플랫폼 탭 "에이전트 설정" 카드, 둘 다 기본 허용): `agent_subagents` 끄면 `--disallowedTools Agent,Task`; `agent_teams` 끄면 자식 env `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=0` + `--disallowedTools SendMessage,TeamCreate,TeamDelete`. **env 0 만으로는 팀 도구가 안 사라진다**(사용자 settings.json 의 env 가 1 이라 우선, 11-13 실측) → 도구 금지가 실제 효과. scheduler#1 에서 토큰이 급증한 건 팀 기능이 켜진 채 Agent 15회·SendMessage 4회.
- VERIFYING(`issue.verify`): 봇이 직접 `node --check`/빌드(바뀐 JSP 는 검사 도구가 없어 SKIP)(pom → `mvn -o -q compile`, 3.5분)를 돌리고(`VerifyService`), 독립 리뷰어 Claude 세션(새 세션, 읽기 전용)이 PASS/FAIL. FAIL 이면 같은 수정 세션에 자동 재수정 최대 2회, 그래도 FAIL 이면 실패 내역과 함께 REVIEW_WAIT. 결과는 `verify_result` → 대시보드 검증 탭.
- 저장소는 프로젝트당 기준 clone(`work/<grp__repo>`) + 세션별 worktree(`work/<grp__repo>__wt/issue-<n>`). 종료 시 worktree 제거.
- 브랜치/커밋 컨벤션(`issue.convention`): `{feature|fix|refactor|doc|hotfix}/{일감번호}`, 일반은 develop 기준→develop MR, hotfix 는 main 기준(라벨 `hotfix`/`긴급` 또는 설계의 `## 작업 유형`). 커밋 첫 줄 `feat|fix|docs|…: 제목`. 푸시는 컨벤션 접두어 브랜치만, 기준 브랜치 금지, 강제 푸시 없음(있으면 `-ai`, 또 있으면 `-ai-r<MMddHHmm>`). 그룹방에는 절대 자동 발송하지 않는다.
- 수정 단계에서 Claude 가 쓸 수 있는 것: 파일 편집, `gradlew/mvn/npm test` 등 지정 명령, 사용자 정의 MCP 도구.

## 코드 작업 규칙

- 주석·메시지·문서는 한국어. 코드 식별자는 영어. 기존 파일의 스타일(2단 구분선 주석, record 기반 Properties, MyBatis 어노테이션 매퍼)을 따른다.
- 자식 프로세스는 공통 함수(`platform/ChildEnv.clean`)로 환경을 정리한 뒤 띄운다(앱 비밀 변수 제거 — 목록은 `ChildEnv.SECRET_KEYS`, 새 비밀 설정 키가 생기면 거기에 추가). 앱이 일부러 넣는 값(`GIT_CONFIG_*`, MCP env)은 정리 뒤에 넣는다.
- 새 설정은 `config/*Properties`(record) + `application.yml` + `.env.example` + README 표를 함께 갱신한다. 상태 전이는 반드시 `IssueAgentService.transition()`(이벤트 기록) 을 통한다.
- DB 스키마 변경은 매퍼의 `ensureTable()`(멱등) 과 `db/schema.sql` 둘 다.
- 단위 테스트: `src/test/java` (JUnit 5, Spring 컨텍스트 없이 순수 단위). `gradlew test` 로 전부 통과시킨 뒤 jar 빌드.
- 프런트는 `static/ui.css`·`ui.js`(공통 디자인 시스템)를 쓰고, 수정 후 `node --check` 로 스크립트 문법을 확인한다.
- 탭 전환 셸(1.7.0, `ui.js` "탭 전환(셸)"): 여섯 화면은 별도 문서지만 탭 이동 때 새로 읽지 않는다 — 처음 연 화면이 바탕 문서, 나머지는 화면 전체를 덮는 `iframe.tabframe` 으로 한 번 띄운 뒤 보이기/숨기기만. 그래서 ① 화면 코드에서 탭 사이 이동은 `<a href="/x.html#…">`(자동 가로챔) 또는 `UI.nav(url)` 로 — `location.href` 로 옮기면 iframe 안에서만 이동한다. ② 주기 작업은 `UI.every` 또는 `UI.asleep()` 확인(가려진 탭은 쉰다, `document.hidden` 만 보면 안 됨). ③ 전체 새로고침은 `window.top.location.reload()`. ④ 한 창에 같은 `ui.js` 가 문서마다 따로 돈다(상단바도 문서마다 하나 — 테마는 `storage` 이벤트로 맞춘다). 화면 확인은 `~/AppData/Local/npm-cache/_npx/*/node_modules/playwright` + `ms-playwright/chromium-*/chrome.exe`(executablePath 지정) 헤드리스 스크립트로 가능(실측).
- 에이전트 화면의 문서·Diff(1.12.0, `agent.html` 의 `md()`·`loadDiff()`): 서버가 주는 글(설계안·변경 요약·검증 보고·git diff)은 그대로 두고 **화면에서만** 구조를 입힌다 — 절(`#`·`##`)마다 카드(`.msec`, 「확인 필요」·「위험」·「수정 요청」은 강조), 들여쓴 목록은 중첩, `[OK]/[SKIP]/[FAIL]`·`PASS/FAIL`·첫 줄 `✅/❌` 는 배지, 「커밋 메시지」 절은 줄바꿈 그대로, 검증 보고의 리뷰어 절은 「독립 리뷰」 카드 안 소제목(`vmdc`). Diff 는 파일별 `<details>` 이고 **줄은 펼칠 때 그린다**(`dfFill`, 전체 400줄 이하면 처음부터 펼침) — 71개 파일·2,485줄 diff 가 처음엔 파일 목록만 DOM 에 있다. 프롬프트의 출력 틀(절 제목)을 바꾸면 이 강조 규칙도 본다. 새 클래스 이름은 `ui.css` 와 겹치지 않게(`.sec` 는 이미 사이드바 제목용 — 겹쳐서 카드가 가로로 깨진 적 있음). 리서치(`research.html`)·플랫폼 관리(`ui.js mtMd`)의 마크다운 변환기는 별개다. **Diff 문법 강조(2.7.4)**: highlight.js 11.12.0 공식 배포본을 `static/vendor/highlight/` 에 고정(LICENSE·VERSION.md, `agent.html` 만 로드), 확장자로 언어를 정하고 hunk 마다 수정 전/후 쪽을 이어 칠한 뒤 줄로 나눈다(`dfFill` → `hlPrepare`). 결과에 `hljs-`·`language-` span 외 태그·짝 불일치가 보이면 그 파일은 평문, 2,000줄·200,000자 초과도 평문, 색은 CSS 변수 `--hl-*`(Dark+/Light+ — 테마 전환에 다시 그리지 않는다).
- 에이전트 화면 보기 설정(1.13.0, `agent.html` 의 `setFz`·`setFocus`·`dfTree`): 글자 크기는 `#main` 의 `--pz` 로 `.pane` 전체를 `zoom` 한다 — 그래서 **pane 안에서 `vh` 로 높이를 잡을 때는 `/ var(--pz, 1)` 로 나눈다**(안 나누면 크게 볼 때 화면을 넘는다). 집중 보기는 `body.focus`(Alt+W)로 사이드바·스테퍼·통계를 CSS 로만 숨긴다(확인 대기 `.act.wait` 는 남김). 둘 다 localStorage(`agent.fz`·`agent.focus`). Diff 파일 트리는 파일 4개 이상일 때만, 변경된 파일만 — 저장소 전체 탐색기는 작업 공간 탭의 파일 패널 소관이다. 2.8.0 에서 main 의 문법 강조(`dfFill`·`hlPrepare`) 위에 그대로 얹었다. 화면만 고쳤을 때는 정적 파일을 서빙하고 `/api` GET 만 실행 중인 앱으로 넘기는 작은 서버 + 헤드리스 Playwright 로 재시작 없이 확인할 수 있다(실측).
- 다시 그리기: 주기 갱신으로 그리는 목록·문서는 `UI.set(el, html)`(내용이 같으면 건너뜀), 마크다운은 `UI.memo(md)`. 세션·스레드 전환은 `UI.swapOut/swapIn`.
- 사이드바 폭 조절(1.5.0): `UI.splitter(key, 기본폭)` 이 `.body` 에 손잡이를 넣고 `--side-w` 를 바꾼다(localStorage `da-side-<key>`, 더블클릭 = 기본). 손잡이 위치(`ui.css .splitter`)는 `.body` 의 padding 22px·gap 18px 을 전제로 하니 그 값을 바꾸면 같이 고친다. 리서치 탭의 접기 상태는 `research.fold.*`.

## 이 환경에서 확인된 함정 (다시 겪지 말 것)

- 봇이 보낸 글을 거르는 것은 어댑터 책임이다(`MessengerPort.receiveSelf` 규약 — 코어는 접두어로 거르지 않는다). 사용자 계정의 자기방을 쓰던 예전 메신저는 봇 메시지 접두어(`[이슈]`, `[질의]`, `[봇]` …)로 걸렀다. Telegram 은 봇이 보낸 글을 돌려주지 않고 보낸 이(`is_bot`·봇 id)로 거르므로 접두어를 보지 않는다 — 접두어로 거르면 사용자가 붙여 넣은 글까지 버린다.
- **도구 금지는 `ClaudeCliAgent.disallowedTools` 한 곳**(T-023): 금지가 허용보다 우선이라 플랫폼 관리가 아닌 세션은 `*-tools` 설정에 curl 을 넣어도 막힌다(로컬 API 는 플랫폼 관리 세션만). 검증 리뷰어는 Edit/Write 류 금지, 모든 세션은 `.env` 읽기 금지.
- Claude Code `--allowedTools` Bash 패턴에 **URL(`http://…:8777`)을 넣으면 ':' 때문에 매칭이 깨져 거부**된다 → `Bash(curl -s -G:*)` 처럼 접두만.
- Windows 에서 Claude 의 Bash→curl **인자에 한글을 넣으면 서버가 깨진 바이트를 받는다** → 검색어는 heredoc 으로 stdin(`--data-urlencode "q@-"`). 응답의 한글은 정상.
- Claude Code WebFetch 는 localhost 를 거부하고 세션에 따라 도구 자체가 없을 수 있다 → 로컬 API 는 curl.
- `--mcp-config` 파일의 `${ENV}` 는 치환된다(토큰은 파일에 쓰지 말고 env 로). Windows 에서 npx 기반 MCP 는 `cmd /c npx …` 로 감싼다.
- 디버그 출력에서 `python -I` 로 한글을 print 하면 깨져 보인다 → 바이트로 확인하거나 파일로 저장해 UTF-8 로 읽는다.
- Git Bash `curl` 로 한글 폼을 보내면 깨진다(테스트 클라이언트 문제). API 검증은 Python urllib 로.
- Claude Code 의 Bash 도구에서 heredoc 으로 Python/sed 를 돌려 **Java 문자열 리터럴에 `\n`·`\\` 를 써 넣으면 이스케이프가 한 단계 벗겨져** 실제 개행/단일 백슬래시가 소스에 들어간다(컴파일 오류 "unclosed string literal"). Java/JS 소스의 문자열은 Edit/Write 도구로 넣을 것.
- 이 호스트에서 파일 stat 이 매우 느리다(`Files.walk`+`toFile().lastModified()` 가 4,700개에 17초). 트리 스냅샷은 `Files.walkFileTree` 의 `visitFile(path, attrs)` 속성을 써라(0.4초).
- **`@Component`/`@Service` 에 생성자를 둘 두면(테스트용 포함) Spring 이 쓸 것에 `@Autowired` 를 붙여야 한다.** 없으면 기본 생성자를 찾다가 `No default constructor found` 로 **기동이 실패**하고 감시 루프가 계속 재시작만 한다(11-23 실측, 6분 중단). 단위 테스트는 Spring 컨텍스트를 띄우지 않아 이런 배선 오류를 못 잡는다 — 빈을 추가·변경했으면 재시작 직후 `/api/system/status` 가 뜨는지 반드시 확인하고, 안 뜨면 `logs/dev-agent.log` 끝의 `Caused by` 를 본다.
- Bash heredoc 안의 Python 으로 Java 소스에 `\n` 을 써 넣는 것도 같은 함정이다(따옴표 친 heredoc·이중 백슬래시여도 실제 개행이 들어감, 11-16 두 번 실측). 문자열 리터럴이 든 줄은 반드시 Edit/Write.
- 경량 운용 설정(11-16): JVM 옵션(SerialGC·Xmx512m·C1 — 실행 방식이 준다), Hikari 5, Tomcat 스레드 16, `spring.task.scheduling.pool.size=3`(단일 스케줄 스레드가 LLM 호출 동안 답변 폴링을 막던 문제). 실측 기동 27초→8초, 메모리(private) 311MB→149MB, 스레드 63→42.
- **시스템 프롬프트를 명령행 인자(`--append-system-prompt`)로 넘기지 말 것.** 본문에 큰따옴표가 있으면 Java ProcessBuilder 가 이스케이프하지 않아 Windows 인자 파싱이 깨지고, 그 뒤에 붙인 내용(스킬·MCP 안내)이 시스템 프롬프트에서 떨어져 나간다(11-16 실측: 모델이 "스킬 블록 없음" 이라고 답함). `ClaudeCliProbe.writePromptFile` + `--append-system-prompt-file` 로 넘긴다(길이 제한도 없음). 프로세스 명령행을 검사할 때 줄 단위로 자르면 개행 뒤가 안 보여 오판한다.
- **에이전트 작업 디렉터리는 이 저장소 밖에 둔다**(`.env` 의 `ISSUE_WORK_DIR`). 저장소 안(`work/`)에 두면 Claude Code 가 상위 디렉터리의 이 CLAUDE.md 를 대상 저장소 세션에도 읽어 들여 토큰이 들고 무관한 규칙이 섞인다(11-16 실측 후 이동). 옮길 때는 봇을 내리고 → 디렉터리 이동 → 기준 clone 마다 `git worktree repair <worktree 경로…>` → `~/.claude/projects/` 의 세션 폴더 이름(경로를 `-` 로 바꾼 것)도 새 경로에 맞춰 바꾸면 기존 세션 `--resume` 이 유지된다. 아래 문서의 `work/…` 표기는 이 작업 디렉터리 기준 상대 경로다.
- 경량화 2차(11-16 점검): ① 앱 로그 기본 INFO(`LOG_LEVEL_APP`) — DEBUG 는 MyBatis SQL·파라미터(메시지 본문)가 로그의 88% 였다. ② `SettingService` 가 `bot_setting` 을 메모리에 캐시(쓰기 때 갱신, DB 를 직접 고치면 재시작) — 폴링마다 수백 번 조회하던 것. ③ `UsageService.summary()` 10초 캐시, 구독 사용률 3분 캐시 + 마지막 값을 `bot_setting.usage_plan_snapshot` 에 저장해 재시작 직후 429 여도 이전 값(`stale`)을 쓴다. 5시간 창이 리셋된 옛 값은 버린다. **구독 API 를 못 읽을 때의 추정치(토큰 합계÷가정 예산)는 실제와 크게 다르다** — 화면은 `~N% 추정` 으로 표시하고 경고색을 쓰지 않는다(추정 27% 일 때 실제는 99% 남아 있었다). ④ 화면 폴링은 `UI.every(fn, ms)`(탭이 가려지면 중지, 다시 보이면 즉시 1회). ⑤ 브라우저가 SSE 를 끊을 때의 IOException 은 `ClientAbortAdvice` 가 삼킨다(응답이 나가기 시작한 뒤의 것만). ⑥ 사용자 중단·사용량 한도는 연동 카드의 "실패" 로 세지 않는다(`ClaudeCliAgent.killed`).
- Claude Code 서브 에이전트를 작업트리 격리로 띄우면 `.claude/worktrees/agent-*` 에 작업트리가 생기고 **`main` 에서 시작한다**(작업 브랜치가 아니다 — 지시에 기준 커밋을 적어 그 커밋으로 맞추게 한다). 이 폴더는 `.gitignore` 에 넣었다: 없을 때 `git add -A` 가 그 작업트리들을 저장소 안의 저장소로 커밋에 넣었다(실측). 커밋할 때는 경로를 지정해 올린다.
