# Dev Agent — Claude 작업 가이드

**Dev Agent** 는 로컬에서 도는 에이전트 운용 플랫폼이다: GitHub 이슈 수정 에이전트 + 메신저 봇(선택, `MessengerPort` 어댑터) + 질의·루틴 + 작업 공간 + 플랫폼 관리를 한 프로그램에 담았다. 제품 이름은 Dev Agent 하나만 쓴다(실행 파일 이름 `dev-agent`).
이 문서는 이 저장소에서 작업하는 Claude(및 사람)가 먼저 알아야 할 것만 적는다. 상세는 `README.md`, 사용자용 설치 안내는 `server/release/INSTALL.md`.

- **스택**: TypeScript · Bun · Hono, DB 는 SQLite(홈 폴더의 파일 하나), 에이전트 엔진은 Claude Agent SDK. 목적은 설치형 제품의 품질이다: JDK·DB 서버 없이 실행 파일 하나로 설치, 빠른 기동. 화면은 화면 앱(`web/`, React·Vite) 하나다 — 상단바·탭 전환과 여섯 화면을 한 문서에 모두 그린다(아래 화면 절). 계획과 작업 목록은 조직 프로젝트 「Dev Agent 스택 전환」(비공개)에 있다.
- **LLM 호출**은 전부 Claude Agent SDK 로 이 PC 에 설치된 **Claude Code** 를 띄운다(구독 로그인이 기본 — 환경에 `ANTHROPIC_API_KEY` 가 있으면 그것으로도 돈다. 플랫폼 설정에는 API 키가 없다, `agent/claude/sdk-agent.ts`). 코딩은 저장소 worktree 에서 세션을 만들거나 이어 쓴다(`resume`).
- **경로 표기**: 백엔드는 `server/`, 화면 앱은 `web/` 에 있다. 이 문서에서 `static/…` 은 `server/static/…`(고정해 둔 vendor 와 화면 앱 빌드 결과 `app/`), `test/…`·`scripts/…`·`release/…` 은 `server/` 아래, 그 밖의 `…/….ts` 는 `server/src/` 기준이다. `web/…` 은 화면 앱. 저장소 루트의 것은 `web/`·`e2e/`·`.github/`·`docs/`·`.env.example`.

**포트-어댑터 구조**: 코어는 포트만 의존한다 — `messenger/port.ts`(`MessengerPort`: 자기 대화 받기·보내기·선택 버튼만 — 방 목록·다른 방 읽기·그룹 전송 없음. 알림 유형 켜고 끄기는 코어 `messenger/messenger-service.ts`), `agent/coding-agent.ts`(`CodingAgent`). 구현체는 메신저 없음(`NO_MESSENGER_PORT`, 기본)·`messenger/telegram/`(Telegram 봇 1:1 대화)·`agent/claude/`(Agent SDK) 에만 있고, **조립(`boot/services.ts`) 한 곳**이 `PLATFORM_MESSENGER` 값으로 고른다(코딩 에이전트 구현체는 하나뿐이라 `PLATFORM_CODING_AGENT` 는 읽지 않는다). **기능 코드(issue/research/workspace/maintain/command/http)에서 어댑터(`agent/claude/*`, 메신저 어댑터)를 직접 가져오지 말 것.** **메신저의 사용자·메시지 id 는 어댑터가 정하는 문자열**이다(Slack `ts`, Discord snowflake 등): 코어는 같은지만 비교한다. `receiveSelf` 는 자기 대화의 새 글을 시간순으로 돌려주고 글마다 `cursorAfter` 를 준다(코어는 커서를 해석하지 않고 `bot_setting.messenger_cursor.<provider>` 에 저장만 한다). 새 메신저/코딩 에이전트는 포트 구현 + 조립에서 고르기. 모든 포트는 `health()`(즉시 응답, 호출 없음, `platform/port-health.ts` 의 `PortHealth`·`CallStats`)를 구현해야 하고 코딩 에이전트 포트는 토큰 없는 `selfTest()` 도 — 설정 탭 「시스템」 구획의 "연동" 카드(`http/platform-routes.ts`: `GET /api/platform`, `POST /api/platform/test?port=`)가 이를 보여 준다. 구현체 전환·자격증명은 화면에 두지 않는다(.env + 재시작).

## 한눈에

| 구성 | 위치 | 역할 |
|---|---|---|
| 메신저 명령 | `messenger/` `command/` | 자기 대화 새 글 수신(`command/receiver.ts`)·알림/답 전송, 첫 단어로 `이슈 …`·`질문 …`·`작업 …` 명령 분기(`command/command-router.ts`), 버튼·답장 입력(`command/choice-router.ts`). 방 목록·다른 방 읽기·그룹 전송·요약·멘션·문서 RAG 는 없다 |
| 이슈 에이전트 | `issue/`, `http/issue-routes.ts` | 라벨(`ai-fix`) 이슈를 분석→설계 확인→수정→검증(봇 검사+독립 리뷰, 자동 재수정)→리뷰 확인→컨벤션 브랜치(`fix/12`) 푸시→Draft PR(→ 개발 브랜치, hotfix 는 배포 브랜치). 설계·리뷰 확인은 설정으로 자동 통과 가능. 자기방 대화형 확인 |
| 에이전트 대시보드 | `web/src/screens/agent/`, `http/issue-routes.ts`(`/api/agent/*`) | 스테퍼·실시간 활동 로그(SSE)·설계안/변경요약·diff·진행/중단/피드백 |
| 질의(리서치) | `research/`, `http/research-routes.ts`, `web/src/screens/research/` | 「리서치」 탭/`질문 batch: …`: 대상 프로젝트 읽기 전용 worktree 에서 소스를 훑어 마크다운 문서로 답(수정·빌드 없음). 후속 질문은 같은 세션을 이어 쓴다. 이슈 작업 줄과 분리된 단일 실행 줄 |
| 루틴(예약 질의) | `routine/`, `http/routine-routes.ts` | 요일·시각마다 같은 질문을 질의에 접수(1분 틱). 리서치 탭 "예약" · 루틴 목록 |
| 작업 공간 | `workspace/`, `http/workspace-routes.ts`, `web/src/screens/workspace/` | 「작업 공간」 탭(Alt+4): 사용자가 등록한 폴더를 작업 디렉터리로 한 Claude 세션과 대화하며 파일 수정·명령 실행(이슈·GitHub 없이 바로, 코드 저장소가 아니어도 됨). 메신저 `작업 …` |
| 플랫폼 관리 | `maintain/`, `http/maintain-routes.ts`, `web/src/ui/Maintain.tsx` | 상단 렌치 버튼(Alt+M) 채팅 창: 이 저장소를 작업 디렉터리로 한 Claude 세션이 플랫폼 자체의 버그 확인·수정·시험·커밋·스킬 등록. 푸시·재시작은 창의 버튼 |
| 스킬·MCP·구성 묶음 | `skill/` `mcp/` `bundle/`, `http/skill-routes.ts`·`mcp-routes.ts`·`bundle-routes.ts`·`agent-settings-routes.ts` | 설정 탭: 단계별 지침(스킬), 사용자 정의 MCP 서버, 에이전트 설정(모델·서브/팀 에이전트), 구성 내보내기·가져오기. 이슈 에이전트의 프로젝트 설정·이슈 자동화는 `http/issue-settings-routes.ts`(아래 이슈 에이전트 항목) |
| 알림함 | `notify/`, `http/notification-routes.ts`, `web/src/lib/notices.ts`·`web/src/ui/TopBar.tsx` | 상단 종 버튼(Alt+N): 화면 토스트 기록(localStorage) + 플랫폼 알림(이슈·질의·작업 공간·플랫폼 관리·시스템, `notification` 테이블)을 합쳐 보여 준다. 메신저와 독립 |
| 사용량·연동 카드 | `usage/`, `platform/port-health.ts`, `http/usage-routes.ts`·`platform-routes.ts` | 토큰 사용량 기록·구독 사용률(상단바 배터리)·한도 상태, 포트별 연동 상태 |
| 기동·운영 | `main.ts` `boot/` `ops/` `importer/`, `http/system-routes.ts`·`doctor-routes.ts` | `.env` 틀·DB 열기·조립, 설치 점검·재시작·종료, 옛 판 데이터 이전(`--import`) |
| 공통 | `http/` `platform/` `config/` `db/` `setting/` | 접근 보호·라우트, OS·자식 프로세스, 설정 읽기, SQLite, `bot_setting` |
| 화면 앱 | `web/`, `api/`(서버와 함께 쓰는 응답 타입·화면 목록), `http/screens.ts` | React·Vite. 상단바·알림함·토스트·테마·플랫폼 관리 창·탭 셸, 여섯 화면(아래 줄) |
| React 화면 | `web/src/screens/`(`home/`·`agent/`·`research/`·`workspace/`·`Messenger.tsx`·`settings/`) | 「홈」(Alt+1, 전체 현황) · 「에이전트」(Alt+2, 이슈 세션 목록·진행 단계·확인·활동 로그·문서·Diff) · 「리서치」(Alt+3, 새 질문·루틴·스레드·결과·실시간 활동 로그) · 「작업 공간」(Alt+4, 등록한 폴더의 대화·확인 카드·파일 패널·되돌리기) · 「메신저」(Alt+5, 연결 상태·알림 유형 켜기/끄기·명령 안내) · 「설정」(Alt+6, 구획 시스템(설치 점검·구성 묶음·재시작·연동)·에이전트·대상 프로젝트·스킬·MCP) |

## Git 작업 규칙 (이 저장소)

이 저장소 자체를 고칠 때의 규칙이다. 이슈 에이전트가 **대상 프로젝트**에 쓰는 브랜치·커밋 규칙(아래 이슈 에이전트 항목의 브랜치·커밋 컨벤션)과는 별개다. 브랜치 이름·커밋 메시지·PR 의 제목과 본문은 한국어로 쓴다(브랜치 이름만 영문).

### 개발을 맡았을 때의 흐름

"이거 개발하자", "이 버그 고쳐 줘"처럼 일을 맡으면 따로 묻지 않고 아래 순서대로 **PR 을 올리고 리뷰를 반영하는 데까지** 한다. 병합은 하지 않는다.

1. **시작**: `git fetch origin` 을 하고 지금 브랜치를 본다.
   - `main` 이면 최신 `origin/main` 에서 새 브랜치를 딴다(이름은 아래 규칙대로).
   - 이미 같은 일을 하던 작업 브랜치면 거기서 이어 간다.
   - 다른 일의 브랜치에 있거나 커밋하지 않은 변경이 남아 있으면, 손대기 전에 어떻게 할지 묻는다.
2. **구현**: 테스트를 함께 쓴다(단위 테스트 규칙은 코드 작업 규칙 절).
3. **커밋**: 뜻이 하나인 단위로 나눠 커밋한다(아래 커밋 메시지 규칙).
   - 사용자에게 보이는 변경이면 `server/package.json` 의 `version` 도 올린다(아래 버전 절).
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
  - 이유: 낡은 설명이 남으면 다음 세션이 그것을 믿고 없는 코드를 부른다. 2.8.0 병합 때 이미 지워진 코드의 설명이 main 의 `CLAUDE.md` 에 남아 있었다.
- 사용자가 보는 기능·설정·명령이 바뀌면 `README.md` 도 고친다. 새 설정 키는 코드 작업 규칙 절의 세 곳(`config/` 의 읽기·기본값, `.env.example`, README 표)을 함께 고친다.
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

- `web/` 에서 `bun test`·`bun run typecheck`·`bun run build` 통과(빌드 결과가 `server/static/app` 에 놓인다 — 서버 빌드·e2e 가 쓴다).
- `server/` 에서 `bun test`·`bun run typecheck`·`bun run build` 통과, `dist/dev-agent --check` 가 상태를 찍고 끝나는지 본다. 환경 탓에 실패하는 테스트가 있으면 무엇인지, `main` 에서도 실패하는지 PR 본문에 적는다. PR 을 올리면 GitHub Actions(`server.yml`)가 같은 것을 Linux·macOS·Windows 에서 돌린다(화면 앱은 Linux 에서 따로 — `web` 작업).
- 화면·API 를 바꿨으면 e2e 를 돌린다(PR 을 올리면 GitHub Actions `e2e.yml` 이 Linux 에서 같은 것을 돈다).
  - 화면 앱을 먼저 빌드한다(`web/` 에서 `bun run build` — 없으면 `start-app.sh` 가 멈춘다).
  - QA 인스턴스(포트 8778)는 `server/` 를 Bun 으로 띄운 것(`QA_BIN=<빌드한 실행 파일>` 이면 그것)이다. 띄울 때마다 DB(`dev-agent.db`)와 행 번호로 이름 붙는 폴더를 지운다. 셸의 앱 설정 키(토큰·메신저·감시자·로그인 파일 …)는 모두 지우고, GitHub 는 닿지 않는 로컬 주소로 둔다(실제 GitHub 호출 금지).
  - 두 묶음을 따로 돌린다 — core·T-034 는 빈 DB·이슈 연동 끔(빈 상태 안내·「대상 0개」), T-033·T-041 은 `QA_SEED=1`(이슈 세션 시드 `e2e/seed/issue-sessions.ts` + 이슈 연동 켬, 토큰 없음).
    - `bash e2e/scripts/run-group.sh <QA 홈> 0 test-results-empty core tasks/T-034`
    - `bash e2e/scripts/run-group.sh <QA 홈> 1 test-results-seeded tasks/T-033 tasks/T-041`
    - `run-group.sh` 는 띄우기(`start-app.sh`) → 기다리기 → `npx playwright test` → 끄기(`stop-app.sh`)를 한 번에 한다. 8778 을 이미 쓰고 있으면 띄우지 않고 멈추고(남은 인스턴스를 시험하지 않게), 어떻게 끝나든 띄운 앱을 내린다. 앱 로그는 `<QA 홈>/app.log`, 보고서는 `e2e/<출력 폴더>/report.json`.
  - 시험은 화면을 `e2e/support/screen.ts` 의 `openScreen(page, '/agent')` 로 열고 돌려받은 Frame(바탕 문서)에서 확인한다(옛 주소 `/agent.html` 도 받는다). 요청 가로채기(`page.route`)·대화상자·키보드는 page 그대로. **React 화면은 한 문서를 함께 쓰므로 글로 찾는 표식은 보이는 것만**(`getByText(…).filter({ visible: true })`) — 가려진 화면이나 닫힌 창의 같은 글(작업 공간 등록 창의 「스킬」)이 먼저 잡힌다.
  - **QA 홈을 `e2e/test-results` 안에 두지 않는다**(기본 `e2e/.qa-home`): Playwright 가 시작할 때 그 폴더를 비우면서 실행 중인 QA 의 DB 까지 지운다. CI 는 `/tmp` 아래에 둔다 — 실행기의 임시 폴더 경로에는 계정 이름(runner)이 있어 「계정 이름이 화면에 없다」 시험이 실패한다.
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
- `v3.*` 태그가 생기면 릴리스 워크플로(`.github/workflows/release.yml`)가 실행 파일을 빌드·확인해 그 태그의 릴리스에 올린다(아래 릴리스 항목). 태그는 `server/package.json` 의 버전과 같아야 한다.
- 버전을 올리지 않은 PR(문서·내부 정리)은 태그를 달지 않는다. 같은 버전 태그가 이미 있으면 만들지 않는다.
- 태그는 옮기거나 지우지 않는다. 잘못 달았으면 사람에게 알린다.

### 하지 않는 것

- **`main` 에 직접 푸시하지 않는다.** GitHub 브랜치 보호로 막혀 있다(관리자 포함, PR 필수·승인 0, 강제 푸시·삭제 금지).
- 강제 푸시(`--force`)와 이미 푸시한 브랜치의 rebase 는 하지 않는다. PR 을 연 뒤에는 커밋을 더해서 고친다.
- PR 병합, 브랜치 삭제(병합 뒤 로컬 정리는 제외), GitHub 설정 변경은 사람이 시킬 때만 한다.
- `.env`·토큰·비밀번호는 절대 커밋하지 않는다. 커밋 전에 `git status` 로 올라가는 파일을 확인한다.

## 백엔드 (`server/`)

### 실행

- `server/` 에서 `bun install` 뒤 `bun run dev`(포트는 `ADMIN_PORT`, 기본 8777 — 127.0.0.1 에만 붙는다, `http/listen.ts`). 홈은 실행한 현재 디렉터리다(`bun run dev` 면 `server/` — 거기에 `.env`·`dev-agent.db`·`logs/` 가 생긴다, 모두 git 제외). 화면은 `server/static` 을 내준다(`DEV_AGENT_STATIC_DIR` 로 바꿀 수 있다) — **화면 앱을 먼저 빌드한다**: `web/` 에서 `bun install` 뒤 `bun run build`(결과 `server/static/app`, git 제외. 없으면 화면 주소가 빌드 안내 503 을 낸다). 빌드한 실행 파일에는 화면 파일이 들어 있다(화면 폴더가 없으면 넣은 화면을 내준다 — 아래 릴리스 항목).
- Bun 버전은 `server/.bun-version` 한 곳에서 정하고(CI 가 이 파일을 읽는다) `@types/bun` 도 같은 번호로 고정한다.
- 실행 방식은 둘이다: 서버는 systemd 유닛(`release/dev-agent.service`, `DEV_AGENT_RUN_MODE=systemd`), 개발 PC 는 `bun run dev` 또는 실행 파일을 직접 띄운 것(감시자 없음 — 화면의 「재시작」은 거부된다). 고친 코드는 다시 띄워야 반영된다(화면 파일은 예외 — 아래 화면 절).
- 설정은 `.env`(비밀값, git 제외) + 코드의 기본값(`config/`). 예시는 저장소 루트의 `.env.example`. **토큰/비밀번호는 절대 커밋하지 않는다.**
- 로그는 한 줄(`log.ts`)을 표준 출력과 홈의 `logs/dev-agent.log` 에 함께 남긴다(수준 설정은 없다). 파일은 `main.ts` 가 홈을 정한 뒤 `startFileLog` 로 켠다 — `log` 만 가져다 쓰는 시험은 파일을 만들지 않는다. 다음 줄로 10MB 를 넘게 되면 `.1`~`.5` 로 밀고 가장 오래된 것을 지운다(기동 때도 본다). **줄마다 열고-붙이고-닫는다**: 손잡이를 쥐고 있으면 Windows 에서 돌려 쓰기(이름 바꾸기)와 `--check` 의 임시 홈 지우기가 막힌다. 폴더를 못 만들거나 쓰기가 실패하면 경고 한 번을 표준 출력에 내고 파일 로그만 끈다(앱은 계속 돈다 — 실행 중에 로그 폴더가 지워졌으면 다시 만들어 이어 쓴다). 돌려 쓰기가 실패하면(Windows 에서 다른 프로그램이 파일을 쥐고 있을 때) 끄지 않는다 — 경고 한 번을 내고 지금 파일에 이어 쓰며 60초마다 다시 해 본다(성공한 뒤의 다음 실패는 다시 경고). 돌려 쓰기는 첫 빈자리까지만 밀고 지금 파일을 맨 마지막에 옮기므로, 도중에 실패해도 지금 파일은 그대로고 다시 해도 옛 파일을 더 지우지 않는다. 파일에는 `log.*` 로 낸 줄이 간다. 처리되지 않은 오류(`uncaughtException`·`unhandledRejection`)는 `main.ts` 의 `fatal` 이 스택을 `log.error` 로 남긴 뒤 1 로 끝낸다(처리기가 없을 때의 Bun 도 1 로 끝낸다 — 실측, 종료 코드는 그대로). 그 밖에 Bun 이 직접 표준 오류에 내는 것은 파일에 가지 않는다.

### 확인

- `bun test`(Vitest 가 아니다 — `bun:sqlite` 같은 Bun 내장 모듈을 쓰기 때문. 오래 걸리는 테스트까지 돌리려면 `SLOW_TESTS=1 bun test`), `bun run typecheck`, `bun run build`, `dist/dev-agent --check`(임시 홈에서 첫 기동 — 설정 틀·DB 만들기 — 을 하고 빈 포트로 띄워 상태 API 와 첫 화면(`/` → `/home`, 화면 앱의 첫 문서)을 스스로 불러 보고 로그 파일에 한 줄을 써 본 뒤 끝낸다. 실행한 폴더에는 아무것도 남기지 않는다).
- 실제 Claude Code(haiku)로 도는 확인 — 토큰을 쓰므로 CI 에는 없다. 로그인된 Claude Code 필요:
  - 에이전트 엔진이나 SDK 버전을 고쳤으면 `bun run engine:smoke [시험 이름…]`(임시 저장소에서 haiku 를 돌린다).
  - 이슈 에이전트의 흐름(상태 기계·git·화면 API·기동 조립)을 고쳤으면 `bun run issue:smoke`, 질의 흐름이면 `bun run research:smoke`, 작업 공간 흐름이면 `bun run workspace:smoke`, 플랫폼 관리·스킬 주입이면 `bun run maintain:smoke`(각각 아래 기능 항목).

### DB (SQLite)

- 홈 폴더의 `dev-agent.db` 파일 하나다(WAL 모드라 실행 중에는 `-wal`·`-shm` 이 옆에 생긴다). 기동 때 `db/database.ts` 의 `openDatabase` 가 열고(없으면 만든다) 마이그레이션을 적용한다. 상태 API 의 `db` 는 `embedded`(화면이 「내장」으로 보여 준다).
- **스키마는 `db/schema.ts` 한 곳**이다. 고쳤으면 `bun run db:generate <이름>` 을 돌린다 → `db/migrations/` 에 `<번호>_<이름>.sql`, 목록 `index.ts`, `meta/` 의 `_journal.json`·`<번호>_snapshot.json` 이 만들어지거나 바뀐다(**넷 다 커밋** — 스냅샷이 빠지면 다음 생성이 앞 변경을 다시 넣는다). SQL 을 손으로 쓰지 않는다. 잊으면 `test/db.test.ts` 의 「schema.ts 를 고치고 만들지 않은 마이그레이션이 없다」가 실패한다(drizzle-kit 으로 마지막 스냅샷과 비교).
- **이미 병합된 마이그레이션 파일은 고치거나 지우지 않는다**(적용 여부를 이름으로만 본다 — `schema_migration` 테이블). 고칠 것이 있으면 새 마이그레이션을 더한다.
- 마이그레이션 SQL 을 폴더에서 읽지 않고 `with { type: 'text' }` 로 가져온다(실행 파일 하나로 묶으면 폴더가 없다). drizzle 의 `migrate()` 를 쓰지 않고 `db/migrate.ts` 가 적용한다: 밀린 마이그레이션 **전부가 트랜잭션 하나**(하나라도 실패하면 DB 는 올리기 전 그대로 — 반쯤 올라간 DB 가 없으니 다시 띄워도 사본이 올리기 전 모습이다), 모르는 마이그레이션이 적용된 DB(더 새 버전이 쓰던 것)는 손대지 않고 기동을 멈춘다, 쓰던 DB 를 올릴 때는 적용 전 사본을 `dev-agent.db.before-upgrade` 로 떠 둔다. 적용하는 동안 외래 키 검사를 끄고 끝에 `foreign_key_check` 를 돌린다(SQLite 는 트랜잭션 안의 `PRAGMA foreign_keys=OFF` 를 무시한다 — 켜진 채 테이블을 다시 만들면 자식 행이 지워진다).
- **기동 순서는 포트 → DB**(`main.ts`): 같은 홈에서 이미 도는 인스턴스가 있으면 포트에서 멈추므로, 그 인스턴스의 DB 를 새 버전이 먼저 올려 버리지 않는다. 이 순서를 바꾸지 말 것. 포트를 다르게 준 두 인스턴스가 같은 홈을 쓰는 것까지는 막지 않는다.
- 형식: 시각은 밀리초 정수(코드에서 `Date`, API 응답에서 ISO 문자열 `…Z`), 참·거짓은 0/1, 글 길이 제한은 DB 에 두지 않는다, id 는 AUTOINCREMENT(지운 번호를 다시 쓰지 않는다). 테이블·컬럼 이름은 옛 판(2.x)과 같다(데이터 이전 도구가 그대로 옮긴다).
- **macOS 에서는 `bun:sqlite` 가 OS 의 SQLite 를 쓴다**(실측: 컴파일 옵션에 `BUG_COMPATIBLE_20160819`·`ENABLE_SQLLOG`). 그래서 SQLite 버전이 사용자의 macOS 버전을 따른다(macOS 13 은 3.39) → 스키마·질의에 새 SQL 기능을 쓰기 전에 도입 버전을 확인한다. 시각 기본값에 `unixepoch('subsec')`(3.42) 대신 `julianday` 식을 쓴 이유다. 또 macOS 에서는 정상 종료 뒤에도 `-wal`·`-shm` 파일이 남는다(Apple 판의 동작, 문제 아님).
- 사본 뜨기: 실행 중에는 파일을 그냥 복사하지 않는다(`-wal` 에 아직 합쳐지지 않은 내용이 있다). 앱을 끄고 `dev-agent.db` 를 복사하거나, 실행 중이면 `sqlite3 dev-agent.db ".backup 사본.db"`. 코드에서는 `db/migrate.ts` 의 `snapshot`(`VACUUM INTO`).
- 기능 코드는 `AppDatabase.db`(Drizzle, 형식이 붙은 질의)를 쓴다. `sqlite`(원본 연결)는 마이그레이션·사본·닫기와 데이터 이전(`importer/` — 아래 데이터 이전 항목)에만. 테스트는 `openMemoryDatabase()`.
- **문장은 정리(`finalize`)되어야 한다.** 정리하지 않은 문장이 남으면 `close()` 뒤에도 연결이 실제로 닫히지 않아, Windows 에서 DB 파일이 잠긴 채 남는다(CI 실측: 닫은 뒤 폴더 삭제가 `EBUSY`). Drizzle 은 질의마다 `prepare` 를 부르고 정리하지 않으므로 `db/database.ts` 의 `StatementCache` 가 같은 SQL 의 문장을 다시 쓰고(최근 500개, 밀려난 것은 바로 정리) 닫을 때 모두 정리한다 — Drizzle 에 원본 연결을 직접 넘기지 말 것, Drizzle 의 `.prepare()`(문장을 들고 있다가 나중에 실행)는 쓰지 말 것. **Bun 의 `sqlite.query()` 는 문장을 20개까지만 기억하고 그 뒤로는 기억하지도 정리하지도 않는 문장을 돌려준다**(`Database.MAX_QUERY_CACHE_SIZE`, 실측 — 예전에는 Drizzle 을 이것으로 돌렸다가 질의 모양이 20개를 넘는 앱에서 닫기가 "database is locked" 로 실패했다). 그래서 원본 연결의 `query()` 는 마이그레이션처럼 문장 몇 개만 쓰는 곳에만 쓰고, 많이 돌릴 것은 `prepare` 한 뒤 바로 `finalize` 한다. `AppDatabase.close()` 는 남은 문장이 있으면 경고를 찍는다.
- `setting/settings.ts` 의 `Settings` 가 `bot_setting` 전체를 메모리에 두고 읽는다. 이 저장소만 쓰기를 하므로, `bot_setting` 을 다른 곳에서 직접 고치지 말 것. 키별 읽기·쓰기는 그 기능 쪽에 둔다(예: `issue/projects.ts` 의 `readIssueProjects`·`writeIssueProjects`, `setting/agent-settings.ts`).

### 첫 기동

- `.env` 가 없으면 `boot/env-template.ts` 가 틀(`boot/env.template`)을 만든다(권한 600). 틀에 값이 채워진 키는 `ISSUE_ENABLED=false` 하나뿐이어야 한다 — 새 키는 주석이나 빈 값으로 넣는다.
- `boot/legacy-env.ts` 가 더 읽지 않는 키를 이름만 모아 기동 로그로 알린다: `GITLAB_*` 는 `.env` 와 OS 환경변수 양쪽, `DB_*`·`SPRING_DATASOURCE_*` 는 `.env` 에서만(`DB_URL` 같은 이름은 다른 프로젝트가 셸에 흔히 내보내 둔다). 설치 점검의 옛 설정 키 항목(`ops/doctor.ts` 의 `legacyEnvCheck`)도 같은 목록을 보여 준다.
- **필수 설정에 기본값 없는 자리를 만들지 않는다** — 설정 없이 첫 기동이 실패한다.

### 에이전트 엔진 (Claude Agent SDK)

- 코어는 포트 `agent/coding-agent.ts`(`CodingAgent`: `run`·`kill`·`runInfo`·`health`·`selfTest`)만 의존한다. 구현체는 `agent/claude/` 에만 있다 — `sdk-agent.ts`(`ClaudeSdkAgent`, provider `claude-agent-sdk`), `tools.ts`(도구 허용·금지·권한 방식), `stream.ts`(메시지 → 활동 이벤트·결과), `session-env.ts`(세션 환경), `locator.ts`·`probe.ts`(Claude Code 찾기·버전 확인). 기능 코드에서 `agent/claude/*` 를 직접 가져오지 말 것.
- Claude Code 경로는 박아 두지 않는다: `CLAUDE_EXE_COMMAND` 를 비우면 `locator.ts` 의 `locateClaude` 가 PATH → (Windows) npm 전역 설치 위치 / (그 외) Homebrew·`/usr/local/bin`·`~/.claude/local` → `~/.local/bin` 순서로 찾는다.
- **SDK 버전은 `package.json` 에 정확한 번호로 고정한다**(`0.3.N` ↔ Claude Code `2.1.N`, `expectedClaudeCodeVersion`). 올릴 때는 `bun run engine:smoke` 를 돌린다 — 아래 계약은 공식 문서에 없고 0.3.336 에서 실측한 것이다.
- **권한 방식**(`tools.ts` 의 `permissionMode`): 「바로 실행」 = `bypassPermissions` / 「확인 후 실행」 = `default` + 아래의 확인 구조 / 수정 단계(FIX)·플랫폼 관리 = `acceptEdits` / **읽기 전용 단계(분석·검증·질의) = `dontAsk`**. `dontAsk` 는 허용 목록 밖의 것을 전부 거부한다(읽기 전용 셸 명령과 `Bash(git log:*)` 같은 허용 규칙은 그대로 돈다). `acceptEdits` 면 편집 도구를 금지해도 `touch`·`rm` 같은 파일 명령이 돈다(실측) — 읽기 전용 단계를 `acceptEdits` 로 돌리지 말 것.
- **「확인 후 실행」의 구조**: `Permission` 이 `{mode:'ask', decide}` 면 엔진이 `decide(도구 이름, 입력, {signal, toolUseId})` 를 불러 답을 기다린다. 묻지 않을 도구는 요청의 `allowedTools` 중 이름만 있는 것(`askFreeNames`)이다. 구현은 PreToolUse 훅이 `permissionDecision: 'ask'` 를 돌려주고 `canUseTool` 이 `decide` 를 부르는 두 겹이다 — **`canUseTool` 만으로는 읽기 전용 셸 명령(`ls`·`cat`·`git status`)이 묻지 않고 돈다**(실측). SDK 의 `allowedTools` 는 비워 둔다(이름을 넣으면 그 도구는 콜백을 건너뛴다 — 경고 `CLAUDE_SDK_CAN_USE_TOOL_SHADOWED`). 금지 목록은 확인보다 먼저 적용된다. 세션 안에서만 도는 도구(`tools.ts` 의 `ASK_INTERNAL_TOOLS` — 할 일 목록·도구 찾기·서브 에이전트)는 훅이 손대지 않아 묻지 않는다 — 여기 없는 도구는 모르는 도구까지 전부 묻으니, Claude Code 에 내부 도구가 새로 생겨 확인 창이 뜨면 이 목록에 더한다. 답을 기다리는 동안은 무응답 상한을 세지 않는다(`stream.waiting`, 전체 상한은 그대로 센다).
- **도구 금지는 `tools.ts` 의 `disallowedTools` 한 곳**(금지가 허용보다 우선한다 — 아래 함정 절): 모든 세션 `PowerShell`(Bash 권한 패턴을 우회한다)·`.env` 읽기 금지, 수정 단계·플랫폼 관리가 아니면 편집 도구 금지(검증 리뷰어 포함), 플랫폼 관리는 `git push`·로컬 API 일부(`MAINTAIN_DENIED_APIS`) 금지, 그 밖의 세션은 `curl`·`wget` 금지, 서브 에이전트를 끄면 `Agent`·`Task`·`Workflow`, 팀 에이전트를 끄면 `SendMessage`·`TeamCreate`·`TeamDelete`, 그리고 플랫폼 세션에 쓸 일이 없는 도구(`OUT_OF_SCOPE_TOOLS` — 예약·원격 실행·알림·게시·worktree 이동·`AskUserQuestion`)는 항상 금지. Claude Code 에 새 도구가 생기면 이 목록을 본다.
- **실패의 모양(실측)**: 오류로 끝나면 SDK 가 result 메시지를 준 **다음에 예외를 던진다** → result 가 있으면 그 예외는 무시한다. 없는 세션을 이으면 result `error_during_execution` + `errors: ["No conversation found with session ID: …"]` — 부르는 쪽이 알아보도록 `AgentError("claude(agent) 실패 (exit=1): No conversation found …")` 로 바꾼다(판별은 `isSessionMissing`). 이미 있는 세션 id 로 새로 시작하면 result 없이 exit 1(stderr `Session ID … is already in use`). 모델을 쓸 수 없으면 `assistant.error: 'model_not_found'` + `is_error` result — 같은 세션을 `resume` 으로 opus 에 다시 돌린다(세션 파일이 이미 만들어져 있어 같은 id 로 새로 시작할 수 없다).
- **사용량 한도**: `rate_limit_event` 의 `status: 'rejected'`(리셋 시각 `resetsAt` 은 초 단위), `assistant.error: 'rate_limit'`, 한도 안내 문구(`usage/limit-text.ts` 의 `isLimitText`) 중 하나를 보고 결과가 오류·빈 글·0턴이면 `UsageLimitError`. 잘못 읽지 않게: 추가 사용량으로 계속 쓰는 중(`isUsingOverage`)의 거부는 한도가 아니고, 거부 뒤에 허용 이벤트가 오면 풀고, 안내 문구는 **실행의 마지막 글일 때만** 본다(대상 코드를 설명하다 나온 문구 뒤로 실행이 이어지면 푼다), 서브 에이전트 안의 글·모델 오류(`parent_tool_use_id` 가 있는 메시지)는 본 실행의 신호로 보지 않는다. 추가 사용량 중의 이벤트 모양은 SDK 타입 선언을 보고 넣은 것이고 실측하지 못했다. 리셋 시각을 모르면 30분 뒤로 본다. 문구의 시각은 이 PC 의 시간대로 읽는다. 한도 정보는 `UsageLog.plan()` 에 남는다 — 사용량 화면이 구독 사용률로 쓴다(아래 사용량 항목).
- **중단과 상한**: `kill()` 은 먼저 `interrupt` 를 보내고(토큰 수가 든 result 가 온다) 5초 안에 끝나지 않으면 프로세스 트리를 죽인다. 전체 상한·무응답 상한은 바로 죽인다. **프로세스 그룹째 죽이는 것으로는 도구가 띄운 명령에 닿지 않는다**(Claude Code 가 다른 그룹에 띄운다, 실측: 그룹에 SIGKILL 을 보내도 `ping` 이 남았다) → `platform/process-tree.ts` 가 부모 번호를 따라 자손을 찾는다. 유닉스는 부모가 죽으면 자손의 부모 번호가 바뀌므로 **죽이기 전에** 목록을 뜬다. Windows 는 반대로 부모가 죽어도 부모 번호가 남고 pid 를 다시 쓰므로, 만들어진 시각(`CreationDate`)을 함께 읽어 부모보다(끝난 세션이면 띄운 시각보다) 먼저 만들어진 프로세스는 자손으로 보지 않는다 — 빼면 무관한 프로세스를 죽일 수 있다. 목록 조회에는 상한(10초)이 있다. **결과(result)를 받은 뒤에는 상한을 세지 않는다**: 프로세스가 늦게 끝나도 결과와 토큰 기록을 살리고, 30초 안에 끝나지 않으면 정리만 한다. 사용자가 중단한 실행과 사용량 한도는 연동의 실패로 세지 않는다.
- **시스템 프롬프트**는 `systemPrompt: {type:'preset', preset:'claude_code', append, snapshot:false}` 로 넘긴다(파일·명령행 인자가 아니다). `snapshot:false` 여야 이어 쓴 세션이 새 덧붙임(단계 안내·스킬)을 쓴다(실측). 스킬 안내와 MCP 구성은 `ClaudeAgentDeps.skillNote`·`mcpFor` 로 받는다(조립에서 `SkillService.promptNote`·`McpService.forSession` 을 넘긴다 — 아래 스킬·MCP 항목). Claude Code 의 네이티브 스킬·슬래시 명령은 끈다(`disable-slash-commands`).
- **세션 환경**은 `cleanEnv()` 위에 `session-env.ts` 가 얹는다(`DEV_AGENT_PORT`, Gradle 데몬 끄기, Bash 도구 상한 — 실행 상한에 맞춰 10~50분, 팀 기능 끄기). SDK 는 `env` 를 주지 않으면 `process.env` 를 통째로 넘기니 반드시 준다.
- **자격 차단**(`platform/credential-block.ts` 의 `blockCredentials`): 이슈 에이전트·질의 세션과 봇의 검증 명령(`VerifyService` — 빌드·`node --check`·프로젝트 검사 명령)이 사용자의 git·gh 인증을 **실수로** 쓰지 않게 하는 환경이다(세션이 고친 빌드 스크립트를 봇이 돌린다).
  - 얹는 값(`credentialBlock`): 빈 `credential.helper`·`core.askPass`(`GIT_CONFIG_COUNT=2`), `GIT_TERMINAL_PROMPT=0`, `GIT_SSH_COMMAND=false`, 빈 임시 `GH_CONFIG_DIR`(`emptyGhConfigDir`).
  - 지우는 변수(대소문자 무시): 물려받은 `GIT_ASKPASS`·`SSH_ASKPASS`·`GIT_CONFIG_KEY_n`/`VALUE_n`/`PARAMETERS`(git 은 터미널 묻기를 꺼도 askpass 는 부른다 — VS Code 터미널에서 띄우면 GitHub 로그인을 주는 askpass 를 물려받는다), ssh-agent(`SSH_AUTH_SOCK`·`SSH_AGENT_PID`), gh 토큰(`GH_TOKEN`·`GH_ENTERPRISE_TOKEN`·`GITHUB_ENTERPRISE_TOKEN`).
  - 세션 환경에서는 MCP 값을 얹은 **뒤 마지막에** 건다 — MCP 의 `${GH_TOKEN}` 으로 토큰이 이슈·질의 세션에 되살아나지 않게.
  - gh 토큰은 앱 비밀(`SECRET_KEYS`)이 아니다 — 사용자의 것이라 작업 공간·플랫폼 관리 세션(차단을 걸지 않는다, 고르는 곳은 `sdk-agent.ts` 의 `blockCredentials:` 인자)과 플랫폼 관리의 「푸시」는 그대로 쓴다. 봇의 git(`GitRunner`)은 영향이 없다.
  - 그래서 `GH_TOKEN`·ssh-agent 가 있어야 하는 빌드는 검증 단계에서 실패한다(검사 명령을 그런 것 없이 도는 것으로 정한다).
  - **보안 경계가 아니다** — 사고 막기다. 같은 사용자로 도는 프로세스는 돌아갈 수 있다: `~/.netrc`(git 의 https 가 스스로 읽는다), `git -c credential.helper=…`, 키체인 도우미를 직접 부르거나 `~/.config/gh` 를 직접 읽기, 코드 안에서 환경변수를 다시 넣기. 그래서 뒤 단계의 자동 병합은 이 차단을 믿지 말고 「봇이 하지 않은 병합」을 찾아내는 쪽으로 지킨다.
  - 시험: 값과 실제 git(`git credential fill` — 세션 환경, 검증 명령 안)은 `test/credential-block.test.ts`, 세션 출처별은 `agent-engine`·`agent-port`.
- 사용자의 Claude Code 설정(`~/.claude` 의 훅·플러그인)이 플랫폼 세션에도 실린다(`settingSources` 기본값). 줄일지는 아직 정하지 않았다.
- 활동 이벤트의 글(`stream.ts`)은 화면 계약이다 — 에이전트 화면의 「서브 에이전트」 탭이 `Agent …` 시작 글과 `↳ Agent 완료 (…) · Ns` 를 짝짓는다. Claude Code 는 파일 경로를 링크를 푼 실제 경로로 알려 주므로(macOS `/var` → `/private/var`) 작업 디렉터리의 두 표기를 모두 본다.

### 재시작·종료 (`http/system-routes.ts`)

- 「재시작」= 종료 코드 10(`EXIT_RESTART` — 감시자 systemd 의 `Restart=on-failure` 가 다시 띄운다), 「종료」= 0(다시 뜨지 않는다). 감시자는 `DEV_AGENT_RUN_MODE=systemd`(`platform/run-mode.ts`)일 때만 있다고 보고, 없으면 재시작을 거부한다(`bun run dev`·실행 파일을 직접 띄운 것). 작업 중인 세션이 있으면 거부(`force=true` 로 강행).
- **재시작은 이슈 세션이 대기 상태(DESIGN_WAIT/REVIEW_WAIT)일 때만.** 작업 중(ANALYZING/FIXING/VERIFYING/PUSHING) 재시작하면 그 세션은 FAILED 처리된다(기동 때 `services.start()` 가 닫는다). 확인: `GET http://127.0.0.1:8777/api/issues`.
- 응답이 나간 뒤(0.4초) `main` 의 정리(메신저 수신 루프 → 서버 → DB)를 거쳐 끝낸다 — 라우트는 `main` 이 넘긴 `exit` 만 부른다(`createServices` 밖에서 붙인다). 연타해도 한 번만. **정리가 실패하거나 멈춰도 요청한 코드로 끝낸다**(`boot/shutdown.ts` 의 `makeShutdown`: 단계마다 감싸고, 15초 상한, 종료 API 와 신호가 겹쳐도 한 번) — 「종료」(0)가 처리되지 않은 거부로 1 이 되면 systemd 가 다시 띄운다(Bun 은 처리되지 않은 거부가 있으면 1 로 끝난다, 실측). systemd 유닛은 `release/dev-agent.service`.

### 설치 점검 (`ops/doctor.ts`·`ops/github-check.ts`, `http/doctor-routes.ts`)

- `GET /api/system/doctor`(60초 캐시 `DOCTOR_TTL_MS`, 토큰 없음). 응답은 `status·fail·warn·total·checks·envFile`, 항목 `key·name·status·detail·hint?` — 고칠 것이 없으면 `hint` 키를 넣지 않는다(화면이 그것으로 한 줄 접기를 정한다). 항목 순서: runtime·db·agent·login·git·messenger·github·legacyEnv·workdir·node, Windows 는 bash.
- 항목: 실행 환경 = Bun 버전, DB = 내장 SQLite(파일까지 실제로 닿는지 본다), 로그인 파일 = `USAGE_CREDENTIALS_FILE`, 옛 설정 키 = `boot/legacy-env.ts`, 코딩 에이전트 = 포트의 `selfTest()`(`claude --version` — `agent/claude/*` 를 가져오지 않는다), 작업 디렉터리 = 그 폴더 자신과 위 폴더에 CLAUDE.md 가 있는지(아래 함정 절). 저장소마다 401 이어도 재발급 안내는 한 번만, Git 설치 안내는 OS 마다.
- 항목은 함께 재고(도구 실행은 `platform/capture.ts` — `cleanEnv` + 10초 상한) 재는 중의 요청은 같은 결과를 기다린다. **짧은 명령의 상한은 `capture` 로 건다**: 자식만 죽이고 출력 파이프가 닫히기를 기다리면, 래퍼가 띄운 손자(Windows 의 `Git\cmd\git.exe`·Volta 심·셸 스크립트)가 파이프를 붙잡는 동안 끝나지 않는다(실측: 300ms 상한에 20초) — `capture` 는 상한에서 바로 돌아오고 자손까지 죽인다.
- **새 외부 의존(도구·서버)을 더하면 `Doctor` 의 항목 목록에 항목과 "고치는 방법" 한 줄을 더한다.** `/api/system/status` 는 화면이 자주 부르므로 외부 호출 금지.

### 데이터 이전 (`importer/`, `dev-agent --import <원본> [--replace]`)

옛 설치(1.x~2.x 판, PostgreSQL)의 DB 를 실행한 폴더(홈)의 `dev-agent.db` 로 옮기고 끝낸다(서버는 띄우지 않는다, 종료 코드 0 = 옮김 / 1 = 못 옮김 — DB 는 그대로).

- 원본(`legacy-home.ts` 의 `resolveSource`): `postgres://사용자@호스트:포트/DB`(비밀번호는 주소 대신 `PGPASSWORD` 로 줄 수 있다) 또는 옛 홈 폴더 — 그 폴더 `.env` 의 `DB_URL`(jdbc, +`DB_USERNAME`·`DB_PASSWORD`)이 있으면 그 DB, 없으면 내장 DB(`pgdata-embedded/`, 포트 `DB_EMBEDDED_PORT` 기본 54329). **`DB_*` 는 옛 홈의 `.env` 에서만** 읽는다. 서버 배포(DB_URL 을 기동 때 만든다)는 주소로 준다.
- 내장 DB 가 꺼져 있으면 옛 홈의 zonky 바이너리(`pg-bin/PG-<해시>/bin/pg_ctl`, 여럿이면 `PG_VERSION` 과 주 버전이 같은 것)로 빈 포트·127.0.0.1 에 잠깐 띄웠다가 내린다. **띄운 서버를 남기지 않는다**: 띄우기가 실패해도(pg_ctl 이 90초 기다리다 포기해도 서버는 긴 복구로 계속 뜨는 중일 수 있다) 내리고, 중단 신호(Ctrl+C·SIGTERM — pg_ctl 이 서버를 터미널에서 떼어 내 신호가 닿지 않는다)를 받으면 띄우기가 끝나기를 기다린 뒤 내리고 130/143 으로 끝낸다(그동안 본 흐름은 끝내지 않는다 — 먼저 끝내면 서버가 남는다). 떠 있으면(옛 앱이 강제 종료돼 서버만 남음) 그대로 붙되 `data_directory` 가 그 폴더인지 확인한다. **`pg_ctl` 은 출력을 받지 않고 돌린다** — `pg_ctl start` 가 띄운 서버가 파이프를 물려받으면(Windows) 출력을 기다리는 동안 끝나지 않는다. 이유는 서버 로그(`-l`)로 본다.
- 겹침 막기: 이 홈의 화면 포트를 잡아 둔 채 옮긴다(기동과 같은 「포트 → DB」). 옛 홈을 받았으면 옛 앱의 `ADMIN_PORT` 가 열려 있을 때 멈춘다(실행 중인 DB 를 옮기면 그 뒤의 기록이 빠진다). 원본에 붙은 뒤에 이 홈의 DB 를 연다(붙지 못하면 빈 DB 파일도 남기지 않는다).
- 읽기(`postgres.ts`): Bun.SQL, `REPEATABLE READ READ ONLY` 트랜잭션 하나. **주소의 부분(호스트·포트·DB·사용자)을 옵션으로도 준다** — Bun.SQL 은 `PGDATABASE` 를 주소의 DB 이름보다 앞세우고 주소에 없는 부분을 `PGHOST`·`PGUSER` 에서 채운다. 주소에 DB 이름이 없으면 사용자 이름(pgjdbc·libpq 와 같다 — `postgres` 가 아니다). 이어 읽기는 키 순서 묶음(500행)이고, 키 값은 글로 넘겨 원본 형식으로 `cast` 한다(BIGINT 는 글로 온다). 순번(`pg_sequence_last_value`)은 저장점 안에서 읽는다(실패해도 트랜잭션이 깨지지 않게).
- 쓰기(`importer.ts`·`plan.ts`): 옮길 테이블·컬럼은 **`db/schema.ts` 에서 읽는다**(Drizzle `getTableConfig`) — 컬럼을 더하면 이전기에서 할 일이 없다(원본에 없으면 기본값). 새 테이블은 `plan.ts` 의 `ORDER` 에 넣는다(빠지면 시험이 실패). 원본에 `bot_setting` 이 없으면(엉뚱한 DB·스키마) 멈춘다 — 그냥 두면 0건을 「옮겼다」 하고 `--replace` 가 지금 데이터를 지운다. 트랜잭션 하나(중간에 실패하면 시작 전 그대로 — SQLite 가 스스로 되돌린 오류면 ROLLBACK 하지 않는다), id 그대로 + 원본 순번이 더 앞서 있으면 그 번호까지 쓴 것으로(`sqlite_sequence`). 옛 판이 기동 때 바꾸던 옛 이름·값을 옮기면서 바꾼다: `issue_iid`→`issue_number`·`mr_url`→`pr_url`(`RENAMED_COLUMNS`), 활동 로그 `GITLAB`→`REMOTE`, 작업 공간 권한 read/edit/full→ask/bypass(`VALUE_CHANGES`). 꼭 있어야 할 컬럼이 원본에 없으면 쓰기 전에 멈춘다. 이 홈의 DB 에 데이터가 있으면 멈추고, `--replace` 면 `dev-agent.db.before-import-<시각>` 으로 사본을 뜬 뒤 바꾼다(시각을 붙여 앞 사본을 덮지 않는다 — 두 번 바꾸면 첫 사본에만 원래 데이터가 있다. 새 판을 한 번 띄웠으면 기본 스킬·시작 알림이 있어 `--replace` 가 필요하다). 끝에 `bot_setting.imported_from`(원본·시각)을 남긴다. 옮긴 뒤(SQLite COMMIT 뒤) 원본 연결 닫기·임시 서버 내리기에서 난 오류는 실패로 알리지 않는다(결과와 경고를 내고 0). 옮길 테이블 목록은 처음 쓸 때 만든다(`targetTablesOf` — 모듈을 불러올 때 만들면 옮길 수 없는 형식의 컬럼이 생겼을 때 앱 기동이 실패한다). 초 단위 시각(`integer({mode:'timestamp'})`)은 `timestamp_s`.
- 여기서는 **`sqlite.query()` 를 쓰지 않고 `prepare` + `finalize`**(`withStatement`)·`sqlite.run` 을 쓴다 — 테이블마다 SQL 이 달라 Bun 의 문장 캐시(20개)를 넘기고, 넘친 문장이 정리되지 않아 `close()` 가 "database is locked" 로 실패했다(실측).
- 설치 점검의 DB 항목: 홈에 `pgdata-embedded/` 가 있는데 `imported_from` 이 없으면 warn + `dev-agent --import . --replace`(내장 DB 를 쓰던 설치는 `.env` 에 옛 DB 키가 없어 옛 설정 키 항목이 잡지 못한다. 설치 점검이 돈다는 것은 새 판이 이미 떠서 기본 데이터를 만들었다는 뜻이라 `--replace` 다). 옛 DB 키 안내(`boot/legacy-env.ts`)에는 옮기는 명령과 「옮겼으면 이 줄을 지우라」를 적었다.
- 옮기지 않는 것: `.env`(키 이름이 같으니 옛 것을 그대로 둔다), 작업 디렉터리의 파일(질의 첨부·되돌리기 지점·worktree — `ISSUE_WORK_DIR` 를 같은 곳으로 두면 그대로 쓴다), 옛 DB 폴더(지우지 않는다). 지금 판에 없는 테이블·컬럼은 보고서에 이름만 남긴다.
- 확인: 단위 시험(`importer*.test.ts` — 가짜 원본), `importer-pg.test.ts`(실제 PostgreSQL — `SLOW_TESTS=1` 이고 실행 파일이 있을 때: `PG_BIN`·`PGBIN`·`pg_config`·Homebrew·`/usr/lib/postgresql/*/bin`. 옛 홈을 흉내 내어 옛 판 스키마(`test/fixtures/java-2.8-schema.sql`)를 그대로 싣고 명령줄 `--import` 를 부른다. CI 의 Ubuntu·Windows 에서 돈다 — macOS 실행기에는 PostgreSQL 이 없어 건너뛴다). 실제 옛 판 2.8.0(내장 PostgreSQL 16.4)으로 만든 데이터를 옮겨 화면 API 가 옛 판과 같은 응답을 내는 것까지 손으로 확인했다(macOS).

### 릴리스 (`scripts/build.ts`·`scripts/notices.ts`, `release/`, `.github/workflows/release.yml`)

- 빌드(`bun run build [--target=<Bun 대상>] [--outfile=…]`)는 `Bun.build({compile})` 를 같은 프로세스에서 부른다(Bun 을 자식으로 띄우지 않는다, 자동 `.env`·bunfig 읽기 끔). **화면 파일을 실행 파일에 넣는다**: 화면 폴더(`server/static`, `scripts/build.ts` 의 `STATIC_SOURCE`)의 파일마다 `import … with { type: 'file' }` 를 쓴 모듈(`.build/static-assets.ts`, git 제외)과 그것을 `registerEmbeddedStatic` 으로 등록한 뒤 `main.ts` 를 동적으로 불러오는 진입점(`.build/entry.ts`)을 만들어 컴파일한다. 파일을 진입점으로 그냥 넘기면 Bun 이 HTML·JS 를 묶어 내용이 바뀐다(실측). 화면을 내주는 순서(`http/app.ts`): 화면 폴더(소스 실행·`DEV_AGENT_STATIC_DIR`) → 넣은 화면(`http/embedded-static.ts` — 목록에 있는 이름만, ETag 는 내용 해시). **화면 앱 빌드(`app/index.html`)가 없으면 실행 파일을 만들지 않는다**(`embeddedFiles`), 빌드 부산물 `app/.vite/` 는 넣지 않는다.
- 빌드는 실행 파일 옆에 `THIRD_PARTY_NOTICES.md` 를 쓴다: **빌드 메타 정보의 입력에서 실제로 묶은 패키지만**(지금 hono·drizzle-orm·claude-agent-sdk — 설치만 된 선택 의존성은 넣지 않는다) + 화면 앱이 묶은 패키지(React 등 — 화면 빌드가 남긴 `app/.vite/license.json`, `webNotices`) + 화면에 넣은 외부 파일(`vendor/*` 의 LICENSE·VERSION.md) + Bun 런타임(구성 요소 라이선스와 LGPL 소스 주소). 새 의존성을 묶으면 저절로 들어간다.
- 대상: Linux x64(`bun-linux-x64-baseline` — AVX2 없는 CPU 도)·arm64, macOS arm64·x64, Windows x64(baseline). 다섯 다 이 PC 에서 교차 빌드되고, macOS 것은 ad-hoc 서명이 붙는다(실측). 릴리스 파일 이름은 버전을 붙이지 않는다(`dev-agent-linux-x64` 등 — `releases/latest/download/…` 주소가 바뀌지 않게).
- **릴리스 워크플로**(`release.yml`): `v3.*` 태그(v2.* 는 옛 판)에 다섯 실행기(ubuntu-latest·ubuntu-24.04-arm·macos-latest·macos-15-intel·windows-latest)가 각자 시험·빌드·`--check` 를 하고, Linux x64 는 `release/check-systemd.sh` 로 유닛을 실제로 띄워 화면·재시작(코드 10 → 다시 뜸)·종료(0 → 안 뜸)를 본다. 태그가 `server/package.json` 버전과 같아야 하고, 릴리스가 없으면 **초안**으로 만들어 올린다(노트는 사람이 PR 의 요약·변경·주의를 옮겨 적고 공개한다). 실행 파일 다섯·`SHA256SUMS.txt`·`INSTALL.md`·`dev-agent.service`·`THIRD_PARTY_NOTICES.md`·`LICENSE.txt`·`NOTICE.txt`(이 제품은 Apache-2.0 — 배포할 때 함께 준다)를 올린다. 릴리스 파일을 바꾸는 PR 과 손으로 돌릴 때(`workflow_dispatch`)는 빌드·확인까지만.
- 설치 안내 `release/INSTALL.md`(사용자용 — 받기·SHA256·Claude Code 로그인·실행·macOS 격리 표시/Windows PC 보호·설정·옛 판에서 옮기기·systemd·새 버전으로 바꾸기). **서명·공증은 하지 않기로 했다**(12-05 — 인증서 비용이 연 $400 안팎이고, 사용자가 Claude Code 를 쓰는 개발자라 첫 실행 한 단계는 안내로 넘긴다). macOS 는 `xattr -d com.apple.quarantine` 또는 터미널(`curl`)로 받기(격리 표시가 붙지 않는다), Windows 는 「추가 정보 → 실행」을 안내한다. 나중에 서명한다면: 하드닝 런타임(`--options runtime`, 공증 조건)에서 엔타이틀먼트 `com.apple.security.cs.allow-jit` 이 빠지면 앱은 뜨지만 JIT 이 조용히 꺼져 약 17배 느려진다 — `--check` 로는 안 잡힌다(실측: `bun:jsc` 의 `numberOfDFGCompiles` 가 1000000). 맨 실행 파일은 공증 티켓을 스테이플할 수 없다. macOS·Windows 의 서비스 등록 파일은 아직 없다.
- **실행 파일 크기**: Claude Code 실행 파일을 내장하면 456MB 가 된다(그 파일 하나가 410MB, 실측). 내장하지 않고 사용자가 설치한 Claude Code 를 가리킨다(`pathToClaudeCodeExecutable`) — 62~95MB.

### 코드 작업 규칙

- 주석·메시지·문서는 한국어. 코드 식별자는 영어. 기존 파일의 스타일을 따른다.
- **단위 테스트**는 `server/test` 에 둔다(`bun test`). 상태 기계·서비스는 `test/support/` 의 하네스로 돌린다 — 저장소·이벤트·알림함은 진짜(메모리 DB), 외부(GitHub·git·에이전트·검사)만 가짜(아래 기능별 「시험」 항목). 전부 통과시킨 뒤 빌드한다.
- **새 설정 키**는 기능별 `config/<기능>.ts`(읽기·기본값 — `config/config.ts` 의 `loadConfig` 가 부른다, OS 환경변수 → `.env` 순서) + `.env.example` + README 표를 함께 고친다. 비밀 값이면 `platform/child-env.ts` 의 `SECRET_KEYS` 에도 더한다.
- 상태 전이는 반드시 `IssueAgentService` 의 `#transition`(이벤트 기록·확인 대기 세대 올리기)을 거친다. DB 스키마 변경은 `db/schema.ts` + `bun run db:generate`(위 DB 항목).
- **접근 보호는 `http/access-control.ts` 의 `checkAccess` 한 곳**이 맡고, `http/app.ts` 의 `createHandler` 가 이것을 **라우터 앞**에 둔다. 경로 표기(`/api;x/…`·`/%61pi/…`)와 무관하게 모든 요청이 지나가게 하려는 것이니 Hono 미들웨어로 옮기지 말 것.
  - ① Host 확인(모든 요청) — 호스트가 이 PC(localhost·127.0.0.1·[::1])나 `ACCESS_ALLOWED_HOSTS`·`ACCESS_ALLOWED_ORIGINS` 의 호스트가 아니면 403(DNS rebinding 으로 GET 응답 — 작업 공간의 파일 내용 등 — 을 읽어 가는 것 차단).
  - ② Origin 확인 — GET·HEAD·OPTIONS 가 아닌 요청은 경로와 무관하게 Origin 이 루프백이거나 `ACCESS_ALLOWED_ORIGINS` 여야 한다. 그래서 **새 POST 라우트에 Origin 확인을 따로 넣지 않는다**. Origin 이 없는 요청(curl·세션의 로컬 API 호출)은 통과한다 — 그것도 막아야 하는 라우트(작업 공간의 실행 전 확인 허용/거부, 요청별 되돌리기)만 `fromPage(req)` 를 확인한다.
- 자식 프로세스를 띄우는 코드는 환경을 `platform/child-env.ts` 의 `cleanEnv()` 로 만든다(앱 비밀 변수 제거). 앱이 일부러 넣는 값(MCP 값 등)은 정리 뒤에 얹는다. `test/child-env.test.ts` 가 `src/`·`scripts/` 에서 Bun 의 spawn·셸(`$`)·`child_process`·Claude Agent SDK 를 쓰는 파일에 `cleanEnv` 가 있는지 확인한다 — 파일에 그 이름이 있는지만 보므로, 호출마다 환경을 넘겼는지는 리뷰에서 본다(Agent SDK 는 `env` 를 주지 않으면 `process.env` 를 통째로 넘긴다).
- OS 차이는 `platform/os.ts`(`viaShell`·`shellLine`)로 — `cmd /c` 를 직접 쓰지 말 것.
- **두 경로가 같은 곳인지는 글자로 비교하지 말고 `platform/real-path.ts` 의 `sameFile` 로 본다**(실제 경로는 `realPath`·`realPathOr`). Bun 의 `realpathSync` 는 Windows 의 짧은 이름(`C:\Users\RUNNER~1\…`)을 펴지 않는데 git 은 긴 이름으로 적는다 — worktree 의 `.git` 확인이 멀쩡한 worktree 를 전부 거부했다(CI 실측, Windows 의 임시 폴더가 짧은 이름이다). `sameFile` 은 `realpathSync.native` 로 구한 경로가 달라도 파일 번호가 같으면 같다고 본다(둘 중 어느 쪽이 Windows 에서 통하게 했는지는 나눠 재지 않았다). 시험에서 기대 경로를 만들 때도 `realPath` 를 쓴다 — 그러지 않으면 `realPath` 로 경로를 구하는 코드와 Windows 에서만 어긋난다(CI 실측).
- **서버는 `http/listen.ts` 의 `listen` 으로만 띄운다(`Bun.serve` 를 직접 부르지 말 것).** Bun 의 기본 유휴 제한(10초)이 조용한 연결을 끊는다 — 실측: 12초는 넘기고 16초에 끊긴다. 실시간 이벤트 연결(ping 20초)이 끊겨 화면이 「재연결 중」을 오가고, 오래 걸리는 요청(이슈 스캔·GitHub 조회)은 응답 없이 끊긴다. `listen` 이 `idleTimeout: 0` 으로 끈다. 이것을 잡는 테스트(`test/listen.test.ts`, 17초)는 `SLOW_TESTS=1` 일 때만 돈다(CI 는 켠다).
- **기다림을 푸는 타이머를 `unref()` 하지 말 것 — `AbortSignal.timeout()` 도 쓰지 말 것**(그 타이머도 프로세스를 붙잡지 않는다). Windows 의 Bun 은 `unref` 한 타이머만 남은 기다림을 풀지 않았다(CI 실측: 작업 공간 확인 대기의 시간 초과 시험이 30분 넘게, 구독 API 의 응답 시간 초과 시험이 15분 상한까지 멈춤). HTTP 상한은 `platform/deadline.ts` 의 `deadline`·`withDeadline`(보통 타이머로 끊고 끝나면 지운다). `unref` 는 주기 작업(`platform/schedule.ts` 의 `repeat`)처럼 아무도 기다리지 않는 타이머에만 쓴다. CI 의 단위 테스트 단계에는 15분 상한이 있다.
- 주기 작업은 `platform/schedule.ts` 의 `repeat`(앞 실행이 끝난 뒤 다음을 건다 — 겹치지 않는다, 타이머는 프로세스를 붙잡지 않는다).
- 화면 API 의 요청 값은 `http/params.ts` 의 `Params` 로 읽는다(주소의 질의 + 폼 본문. 빠진 필수 값·잘못된 숫자는 400, 경로의 id 는 `pathId`). 받을 수 없는 입력은 `platform/input-error.ts` 의 `InputError` → 라우트가 `{ok:false, result}`. 새 라우트 묶음은 `(app: Hono) => void` 로 만들어 `createServices` 의 `routes` 에 더한다. 실시간 이벤트(`/api/agent/stream`)는 `http/sse.ts` 의 `sseResponse`(20초마다 ping, 밀린 것이 5,000건을 넘으면 끊는다 — 브라우저가 다시 붙는다).
- **조립은 `boot/services.ts` 한 곳**: 어댑터(`agent/claude/*`, 메신저)를 고르는 곳은 여기뿐이다. `main.ts` 는 포트 → DB → `createServices` → `services.start()`(작업 중이던 세션을 실패로 닫고 주기 작업 시작) → 요청 받기 순서다. 작업 디렉터리(`ISSUE_WORK_DIR`, 기본 `work`)는 **홈 기준** 상대 경로다(실행한 폴더가 아니다).
- 정적 파일은 `http/static.ts` 의 `serveStatic` 이 링크를 푼 실제 경로로 폴더 안인지 다시 확인한다. `resolveInside` 는 경로 글자만 보니, 다른 곳(작업 공간 파일 조회 등)에서 쓸 때도 실제 경로 확인을 함께 넣는다.
- `/api/system/status` 의 `busy`·`setup`·`db` 는 `boot/services.ts` 가 채운다(`StatusSources`). `busy` 는 작업 중인 이슈 세션 수 + 실행 중인 질의(1) + 작업 공간의 요청(줄 선 것 포함) + 플랫폼 관리 요청(1), `setup` 은 이슈 에이전트가 꺼져 있으면 「GitHub 연결(이슈 에이전트·질의)」, 메신저가 없으면 「메신저 연결(선택)」.
- **Bun 의 자동 `.env` 읽기는 끈다**: 값 안의 `$이름` 을 환경변수로 풀어 버린다(`B=pa$HOME` → `pa/Users/…`, 실측) → 토큰·비밀번호가 조용히 바뀐다. `.env` 는 `config/env.ts` 의 `readEnvFile` 이 읽고(따옴표로 감싼 값 안의 ` #` 은 주석으로 자르지 않는다), 실행 스크립트는 `--no-env-file`, 빌드는 `--no-compile-autoload-dotenv` 를 붙인다. `bun run src/main.ts` 를 플래그 없이 직접 돌리지 말 것. `.ts` 를 실행하는 `package.json` 스크립트는 모두 `--no-env-file` 을 붙인다(테스트가 확인한다). 자식으로 Bun 을 띄울 때도 같다 — `bunx` 대신 `process.execPath --no-env-file <파일>`(`scripts/db-generate.ts`).

## 기능별 구현과 동작

### 이슈 에이전트 (`issue/`)

- 흐름: NEW → ANALYZING → DESIGN_WAIT → FIXING → **VERIFYING** → REVIEW_WAIT → PUSHING → DONE. 선분석: NEW → PREPARING → READY(앞 건 종료 후 제시).
- 구성: 상태 기계 `agent-service.ts`(`IssueAgentService` — 상태·전이·문구·대화 처리) + 협력 객체 `work-queue.ts`(작업 줄) · `session-store.ts`(`issue_session`) · `session.ts`(상태 묶음·판정) · `event-bus.ts`(활동 로그·구독) · `github-client.ts` · `git-runner.ts` · `projects.ts`(대상 프로젝트) · `references.ts`(참고 저장소) · `prompts.ts` · `notifier.ts`(자기방·알림함) · `verify.ts`(검사 명령·리뷰어 프롬프트·판정) · `texts.ts`(순수 함수: 답변 해석·작업 유형·커밋 제목·절 추출) · `scheduler.ts`(스캔·확인 재촉). 새 순수 함수는 `texts.ts` 에, 상태 전이는 서비스에 둔다. 화면 API 는 `http/issue-routes.ts`, 조립은 `boot/services.ts`.
- **겹침을 다루는 규칙**: DB 연산(`bun:sqlite`)은 동기라 `await` 없는 구간은 끼어들 수 없다. 겹침은 `await`(git·GitHub·에이전트·검사) 뒤에만 생긴다 → **`await` 뒤에는 세션을 다시 읽거나 조건부 쓰기(`claimState`·`updateIf`·`restartIfFinished`)로 쓴다.** 작업 줄은 `WorkQueue` 다(`submitFor(세션 id)` = 같은 세션은 순서대로·다른 세션은 `ISSUE_CONCURRENCY`(기본 2)까지, `submitSerial('issue-prefetch')` = 선분석 한 줄, `submit` = 바로).
- **git 은 저장소마다 차례로**: `GitRunner` 가 기준 clone 을 건드리는 작업(`prepare`·`prepareReference`·`cleanup`·`referenceChanges`·`resetReference`·`commitAndPush`)을 기준 clone 경로를 열쇠로 하나씩 돌린다(`#serial`) — 이슈 세션 여럿과 질의가 같은 clone 을 쓴다. 처음 준비가 겹치면 clone 이 같은 폴더에 두 번 돌아 실패했다(실측). 차례를 지키는 메서드 안에서 다른 차례 메서드를 부르지 말 것(같은 열쇠면 서로 기다려 멈춘다 — 안에서는 `#cleanup`·`#commitAndPush` 같은 잠금 없는 쪽을 부른다). 남은 것: 질의가 참고 worktree 를 읽는 동안 같은 저장소·브랜치의 이슈 참고 준비가 그 worktree 를 새 커밋으로 옮길 수 있다(읽는 중의 파일이 바뀐다 — 차례는 git 명령 단위다).
- 메모리에만 있는 것(다시 띄우면 사라진다): 확인 대기 세대(`#waitGenerations` — 피드백 처리 뒤 같은 대기 상태로 돌아왔을 때 그 전에 접수된 「진행」을 버린다), 중단 요청 표시, 한도로 멈춘 세션의 자동 재개 목록(`#limitPaused`), 재촉 시각.
- **대상과 시작**: 자동 = 대상 프로젝트의 열린 이슈 중 라벨 `ai-fix`(`ISSUE_LABEL`, 스캔 2분 주기 `ISSUE_SCAN_INTERVAL_MS`; `이슈 스캔`·에이전트 화면 「가져오기」(`/api/issues-command?cmd=스캔`)는 즉시). 수동 = 자기방 `이슈 owner/repo#12` 또는 이슈 URL. 대상 프로젝트는 설정 탭 「대상 프로젝트」 구획의 「GitHub에서 고르기」(T-029, `GET /api/issues-repos`·`POST /api/issues-projects/set`, 상한 50개 `MAX_PROJECTS`), 그 구획의 칩, `이슈 프로젝트 추가|삭제 owner/repo` 로 바꾼다 — `bot_setting.projects` 가 `ISSUE_PROJECTS`(초기값)보다 우선, 재시작 불필요. 프로젝트를 추가하면(화면·명령·일괄 저장·구성 묶음) 스캔을 걸기 전에 `develop` → `dev` 를 찾아 개발 브랜치로 적어 둔다(`IssueProjects.#detectDevBranch`·`DEV_BRANCH_CANDIDATES` — 기본 브랜치에 닿거나 못 찾으면 적지 않는다, GitHub 실패는 경고만). 저장소 정보(`project()`)는 10분 기억한다(`PROJECT_CACHE_MS`, 다시 읽기가 실패하면 지난 값).
- **동시 처리·상한**: 확인 대기 세션이 2건 이상이면 자기방 답변 앞에 `shop#1`/`#7` 대상 필수(`splitSessionRef`). 에이전트 실행 상한은 단계별: 분석 60분/80턴(`ISSUE_AGENT_TIMEOUT_MS`), **개발 4시간/600턴**(`ISSUE_AGENT_FIX_TIMEOUT_MS`), 리뷰어 60분(`ISSUE_VERIFY_REVIEWER_TIMEOUT_MS`), 무응답 45분(`ISSUE_AGENT_IDLE_TIMEOUT_MS`, 출력이 없으면 중단 — 긴 빌드가 20분을 넘겨 끊긴 실측). 초과하면 `AgentTimeoutError` — 개발 단계는 `#interruptedToReview` 가 변경을 보존한 채 REVIEW_WAIT 로 넘기고 「피드백: 이어서 진행」으로 같은 세션을 잇는다. Bash 도구 상한은 단계 상한에 맞춰 최대 50분.
- **사용량 한도**(`UsageLimitError`): 분석 → NEW 로 되돌림, 수정 → `#interruptedToReview`(변경이 없으면 DESIGN_WAIT, 있으면 리셋 뒤 자동으로 「이어서 진행」), 리뷰어 → 생략(판정 없이 리뷰 확인, 리셋 뒤 검증을 다시 돌린다). `#startNextIfIdle`·선분석은 `usage.isLimited()` 동안 보류, 자기방 알림은 한 번(`notifier.ts` 의 `notifyLimit`). `usage.isLimited()` 는 실행 중에 받은 한도 신호만 본다 — 구독 사용률은 화면 표시에만 쓴다(아래 사용량 항목).
- **참고 저장소**: 이슈 본문 `## 참고 저장소` 절의 `owner/repo`(+`@branch`/`**branch**`/`branch 브랜치`)를 `texts.ts` 의 `parseReferenceRepos` 가 뽑고, `references.ts` 의 `ensureReferences`(분석·수정 시작 때)가 `GitRunner.prepareReference` 로 `work/<grp__repo>__ref/<branch>` detached worktree 를 만들어 시스템 프롬프트에 경로+읽기 전용을 안내한다(`referenceNote`). 매 실행 뒤 `guardReferences` 가 변경을 되돌리고 ERROR 이벤트를 남긴다. 다른 서비스 코드를 참고하는 마이그레이션 이슈용. git 은 모든 호출에 `-c core.longpaths=true`(깊은 경로 저장소가 Windows 260자 제한으로 checkout 실패하던 문제).
- 저장소는 프로젝트당 기준 clone(`work/<grp__repo>`) + 세션별 worktree(`work/<grp__repo>__wt/issue-<n>`). 종료 시 worktree 제거.
- **브랜치·커밋 컨벤션**: `{feature|fix|refactor|doc|hotfix}/{이슈번호}`(유형은 설계의 `## 작업 유형`, 피드백 `작업 유형: …` 로 바꿀 수 있다). 보통 작업은 **개발 브랜치**(`IssueProjects.devBranch` — 프로젝트 설정, 없으면 저장소 기본 브랜치)에서 갈라지고 그리로, **hotfix 는 배포 브랜치**(`deployBranch` — 설정, 없으면 기본 브랜치가 `main`·`master` 면 그것, 아니면 `main` → `master` → 기본 브랜치(`DEPLOY_BRANCH_CANDIDATES` — 기본 브랜치가 master 인 저장소에 옛 main 이 남아 있어도 master), 찾은 값 10분 기억)에서 갈라지고 그리로 Draft PR 을 올린다. 세션 기준(`issue_session.base_branch`)은 분석을 시작할 때 개발 브랜치로 정해 끝까지 쓴다(진행 중에 설정을 바꿔도 그대로 — `#analyzeCore`). hotfix 는 유형이 정해진 뒤 첫 수정 때 배포 브랜치로 작업트리를 다시 받는다(`#fix` 의 `#plannedBase` — 다시 받는 것은 hotfix 이거나 기준이 비었을 때뿐, 보통 작업은 분석 뒤 저장소 기본 브랜치가 바뀌어도 다시 받지 않는다). hotfix 수정이 한도로 변경 없이 설계 확인으로 돌아가면 기준을 비운다(유형을 바꿔 다시 진행할 때 맞는 기준에서 받게). PR 대상은 `base_branch`(`#push`). 이슈는 커밋 메시지의 `Resolves #번호` 로 닫히는데 GitHub 은 기본 브랜치로 병합될 때만 닫는다 — 개발 브랜치로 간 PR 은 병합해도 이슈가 열린 채 남는다(지금은 사람이 닫고, 봇이 닫는 것은 뒤 단계 — README). 커밋 첫 줄 `feat|fix|docs|…: 제목`. 푸시는 컨벤션 접두어 브랜치만, 기준 브랜치 금지, 강제 푸시 없음(같은 이름이 있으면 `-ai`, 또 있으면 `-ai-r<MMddHHmm>`).
- **검증(VERIFYING)**: 봇이 직접 검사를 돌리고(`verify.ts` 의 `VerifyService` — 바뀐 `.js` 는 `node --check`, 바뀐 JSP 는 검사 도구가 없어 SKIP, 빌드는 프로젝트 설정의 검사 명령(`verifyCommand`, `VerifyService` 의 `projectCommand` 옵션) → `.env` 의 `ISSUE_VERIFY_COMMANDS`(`envCommand`) → pom → `mvn -o -q compile`·gradle → `gradlew compileJava` — 모두 자격 차단 환경에서 돈다, 위 엔진 항목), 독립 리뷰어 Claude 세션(새 세션, 읽기 전용)이 PASS/FAIL. FAIL 이면 같은 수정 세션에 자동 재수정 최대 2회(`ISSUE_VERIFY_MAX_RETRIES`), 그래도 FAIL 이면 실패 내역과 함께 REVIEW_WAIT. 결과는 `issue_session.verify_result` → 에이전트 화면 검증 탭.
- **PR 전 확인 자동**(`issue/automation.ts` 의 `IssueAutomation`, `bot_setting` 의 `issue_auto_design`·`issue_auto_review` — 값 `true` 만 켜짐, 기본 꺼짐, `.env` 키 없음, 화면 「설정 → 이슈 자동화」 · `/api/issue-automation`):
  - 설계 확인 자동은 설계안에 `## 확인 필요` 절이 **있고** 비었거나 「없음」일 때만(`texts.ts` 의 `designNeedsNoConfirm` — `section()` 은 절이 없으면 글 전체를 주므로 쓰지 않는다), hotfix·재설계(`#reviseDesign`)는 제외. 분석(`#analyze`)과 선분석 제시(`#present` → `#presentAuto`)에만. **DESIGN_WAIT 를 거치지 않고** ANALYZING/READY → FIXING 으로 간다 — 거치면 확인 대기 세대가 오르고 답변 버튼이 달린 대기 알림이 남는다. 그래서 대기 세대가 오르지 않고 그동안 답변을 받지 않으며, 설계안은 버튼 없는 「설계안(자동 진행) …」(info)로 알린다. 분석 중에 온 중단은 그 안내를 보내기 **전에** 본다(중단 표시와 DB 상태 — 중단된 세션은 「바로 수정을 시작합니다」를 받지 않는다), 선분석 제시는 READY → FIXING 조건부 쓰기가 대기열 즉시 중단과 겨룬다. 수정 시작 알림은 「설계 승인 —」 대신 「설계 확인 자동 —」.
  - 리뷰 확인 자동은 `#verify` 에서 봇 검사 OK **그리고** 실제로 돌아 통과한 검사가 하나 이상(`verify.ts` 의 `anyCheckPassed` — 건너뜀·「실행 불가」는 세지 않는다, `node` 가 없어 JS 검사를 못 돌리면 그 검사도 건너뜀) **그리고** 리뷰어 `PASS` 일 때만(`UNKNOWN`·리뷰어 꺼짐·검증 꺼짐·`#afterFix` 의 판정 없는 리뷰 대기는 사람이 본다. 검사가 모두 건너뜀이면 「봇 검사가 돌지 않아 자동으로 올리지 않았습니다」를 달고 리뷰 확인) → `#autoPush`(「수정 완료(자동 진행) …」 요약(info) 뒤 `#push`). **모든 검증 회차에 같다** — 자동 재수정 뒤의 검증, 피드백 수정 뒤의 검증, 사람이 리뷰 확인에서 시킨 「검증」, 한도가 풀려 자동으로 다시 돈 검증(`#limitPaused` VERIFY)도 통과·PASS 면 묻지 않고 올린다(의도된 동작 — 켜 둔 설정과 같게). 올릴 변경이 없으면(`hasChanges`) 요약을 보내지 않고 리뷰 확인으로 간다. 그 사이 온 중단은 `#autoPush`(변경 확인 뒤)와 `#push`(커밋·푸시 전)가 본다. 푸시가 실패하면 평소처럼 리뷰 확인 대기로 돌아간다.
- **프로젝트 설정**(`issue/project-settings.ts`, `bot_setting.project_settings` — 경로 → `{devBranch?, deployBranch?, verifyCommand?}` JSON): 쓰기는 `IssueProjects.saveSettings`(대상만, 브랜치는 저장된 값과 다를 때만 이름 검사 + 원격에 있는지 확인 — 화면은 칸을 모두 보내므로 GitHub 가 안 될 때도 검사 명령만 바꿀 수 있다, 명령은 한 줄 500자 `VERIFY_COMMAND_MAX`, 보내지 않은 값은 그대로·빈 값은 지움)·`#detectDevBranch`·`mergeBranchSettings` 만 한다. 대상에서 빼도 남는다. 조회 `settingsView` 는 저장값·지금 쓰는 값·`develop`/`dev` 제안(`suggestDev` — 개발 브랜치를 정하지 않았을 때)·`.env` 의 검사 명령을 준다. 화면 API `GET|POST /api/project-settings`(`http/issue-settings-routes.ts` — 이슈 자동화 API 도 여기). 둘 다 `MAINTAIN_DENIED_APIS`. 시험은 `project-settings`·`issue-projects`·`issue-branch-rules`·`issue-automation`·`issue-settings-routes`, 화면은 e2e TC-045(이슈 자동화)·TC-046(프로젝트 설정 칸).
- **확인 대기 답변**: 자기방 답변은 명령(진행/승인/중단/diff/상태)과 `피드백: …` 만 인정하고 그 외(스티커·잡담)는 무시한다(`texts.ts` 의 `parseSelfReply`). 화면 입력은 접두어 없이 전부 피드백. 「진행」+ 입력칸 글(`/api/issues-reply` 의 `note`): DESIGN_WAIT 는 설계대로 고치되 수정 프롬프트에 추가 지시로 덧붙이고, REVIEW_WAIT 는 **푸시하지 않고** 그 내용부터 고친다(반영 안 된 요청을 둔 채 올리지 않기 위해). 자기방 「진행」은 코멘트를 받지 않는다.
- **화면에서 등록·시작**: 「새 이슈」 = `POST /api/issues-create` → `IssueAgentService.createIssue` → `GitHubClient.createIssue`(대상 프로젝트만, `start=true` 면 스캔 라벨을 붙여 만든 뒤 바로 큐에 넣는다). 「이슈 목록」(`web/src/screens/agent/IssueList.tsx`, 창을 열 때만 조회): `GET /api/issues-list` 는 대상이 아닌 내 소유 저장소(`IssueProjects.repoList` 60초 캐시)도 조회하고(`target`·`archived`·항목 `blocked`), `POST /api/issues-start`(`startIssue`)는 검사(보관·이슈 없음/닫힘/PR·신뢰 작성자·진행 중) 통과 뒤에만 `addProjectChecked(path, false)` 로 대상에 추가하고 시작한 다음 스캔을 건다(추가 → 수동 시작 → 스캔 — 스캔이 먼저 집으면 시작이 「이미 진행 중」으로 실패하므로). 닫힌 이슈 재실행은 `이슈 owner/repo#n` 명령으로만 한다. 이 API 들은 플랫폼 관리 세션이 부르지 못한다(`MAINTAIN_DENIED_APIS`).
- **모델·서브/팀 에이전트**: 설정 탭 「에이전트」 구획에서 기획=ANALYZE/개발=FIX/테스트=VERIFY 모델을 따로 고른다(`setting/agent-settings.ts`, DB 우선, `/api/agent-models`, 허용 fable/opus/sonnet/haiku). `.env` 값은 초기값. 쓸 수 없는 모델은 엔진이 opus 로 다시 돌린다(위 엔진 항목). 실행 중 모델은 `runInfo()` → overview `running` → 대시보드 아바타. 서브/팀 에이전트 토글(둘 다 기본 허용, `bot_setting` 의 `agent_subagents`·`agent_teams`): 끄면 해당 도구를 금지하고, 팀은 세션 환경 `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=0` 도 넣는다. **env 0 만으로는 팀 도구가 안 사라진다**(사용자 settings.json 의 env 가 1 이라 우선, 실측) → 도구 금지가 실제 효과다. 한 이슈에서 토큰이 급증한 건 팀 기능이 켜진 채 Agent 15회·SendMessage 4회였다.
- 수정 단계에서 Claude 가 쓸 수 있는 것: 파일 편집, 지정 명령(`ISSUE_AGENT_FIX_TOOLS` — `gradlew`·`mvn`·`npm test` 등), 사용자 정의 MCP 도구. git commit/push 는 Claude 가 아니라 봇이 한다.
- 메신저: `notifier.ts` 의 `SelfChannel`(자기방 보내기 — 확인 대기 알림에는 `WaitTarget{세션·상태·세대}` 가 실린다)에 조립이 `command/channels.ts` 의 `issueChannel`(유형 `issue` 끄기를 따르고, 확인 대기 알림의 마지막 조각에 답변 버튼을 붙인다)을 끼운다. 받은 글은 명령 라우터가 `deliverReply`·`command` 로, 버튼은 선택지 라우터가 `replyFromChoice`·`staleWaitState`·`openIssuesForPick` 으로 넘긴다(아래 메신저 항목).
- **지킬 동작**(PR #7 리뷰 등에서 고친 것):
  - 리뷰 확인 알림의 「리뷰어 근거」는 검증 결과의 `## 근거` 절에서 찾는다.
  - 검증 중 중단하면 돌던 검사 명령을 바로 죽인다.
  - 푸시가 실패하면 방금 만든 커밋을 풀어 변경을 작업트리에 돌려놓는다(커밋이 남으면 「진행」으로 다시 시도해도 "푸시할 내용이 없습니다").
  - 독립 리뷰어가 상한을 넘기거나 오류로 끝나면 판정 없이 리뷰 확인으로 올린다(세션을 실패로 닫으면 끝난 수정이 작업트리째 지워진다).
  - 푸시 단계의 중단: 요약을 만드는 세션을 끝내고 커밋·푸시 전에 멈춘다 — 푸시한 뒤에는 PR·코멘트까지 마친다.
  - 「검증만 다시」 판별(`texts.ts` 의 `isVerifyOnly`)은 잘못을 짚는 말(틀렸·빠졌·버그 …)이 든 글과 「피드백:」 을 붙인 글을 피드백으로 본다(「검증 로직이 틀렸어요」를 검증 재실행으로 읽어 피드백을 버리지 않게).
  - 끝난 세션을 다시 시작할 때 검증 회차·결과·작업 유형·기준 브랜치도 비운다(회차가 남으면 새 실행의 자동 재수정이 돌지 않는다).
  - 스캔 라벨이 비어 있어도 주기가 큐의 세션을 시작한다(한도로 되돌아간 세션이 멈추지 않게).
  - GitHub 응답은 2xx 만 성공이다(이름이 바뀐 저장소의 301 을 결과로 읽지 않는다).
  - 바뀐 파일 목록을 `git status -z` 로 읽는다(한글 이름 파일이 검사에서 빠지지 않게).
- **시험**: 상태 기계는 `test/support/issue-harness.ts` 의 `harness()` 로 돌린다 — 저장소·이벤트·알림함·대상 프로젝트는 진짜(메모리 DB), GitHub·git·에이전트·검사만 가짜. 겹침은 가짜의 Promise 를 밖에서 풀어 주는 식으로 만든다(`FakeGit.before`, `FakeAgent.script` 의 함수 단계). 중단·시작·답변 전달은 `issue-abort-queued`·`issue-start`·`issue-reply-delivery` 시험.
- **`bun run issue:smoke`**: 임시 폴더에서 이슈 한 건을 스캔부터 푸시·Draft PR 까지 실제로 돌린다 — 조립·HTTP API·상태 기계·git·Claude Code(haiku)는 진짜, GitHub API 와 원격 저장소(bare)만 가짜다. 토큰을 쓰므로 CI 에는 없다(30초~수 분). `--serve` 를 붙이면 끝난 뒤 서버를 띄워 둔다 — 돌린 결과를 에이전트 화면(스테퍼·활동 로그·검증·Diff)으로 볼 수 있다. **실제 GitHub 저장소에서의 확인은 아직 하지 않았다**(토큰·시험 저장소가 있어야 한다).

### 질의·루틴 (`research/`·`routine/`)

- 구성: `research/service.ts`(`ResearchService` — 접수·실행·2차 검증·중단·첨부 정리·조회) + `job-store.ts`(`research_job`) · `job.ts`(상태·화면용 모양 `jobView`) · `attachments.ts`(첨부 이미지) · `prompts.ts` · `texts.ts`(순수 함수) · `scheduler.ts`(주기 작업). 루틴은 `routine/routine.ts`(순수 함수 `isDue`·`nextRun`·`normalize`) · `routine-store.ts` · `routine-service.ts`. 화면 API 는 `http/research-routes.ts`·`http/routine-routes.ts`(고정 경로 `options`·`branches`·`attach` 를 `/api/research/:id` 보다 먼저 건다). 설정은 `config/research.ts`(`RESEARCH_*`).
- 이슈 에이전트의 GitHub 연결·`GitRunner.prepareReference`(읽기 전용 worktree)·대상 프로젝트(`IssueProjects`)·이벤트 버스(세션 id = `EVENT_BASE` 10억 + 질의 id, 대시보드 SSE 와 같다)를 함께 쓴다(조립은 `boot/services.ts`). 켜지는 조건은 `RESEARCH_ENABLED` 와 `ISSUE_ENABLED` 둘 다.
- 실행은 한 번에 하나(`kick()` 이 Promise 줄에 잇는다). 첫 질문은 새 세션, 후속 질문(`research_job.root_id`)은 같은 세션을 이어 쓴다. 첨부는 작업 디렉터리(`ISSUE_WORK_DIR`) 아래 `research-attach/`.
- **브랜치 선택**: `research_job.projects` 항목은 `owner/repo` 또는 `owner/repo@branch`(첫 `@` 기준, `texts.ts` 의 `splitEntry`). 접수 때 `normalizeProjects` 가 브랜치 존재를 확인하고 기본 브랜치는 표기를 생략한다. 같은 프로젝트의 다른 브랜치를 함께 넣을 수 있다(worktree 가 브랜치별 `work/<grp__repo>__ref/<branch>`). 화면은 `GET /api/research/branches?project=`(기본 브랜치를 맨 앞에, 100개까지)로 선택지를 채운다. 화면에서 프로젝트 항목을 표시할 때 `/` 로 자르면 브랜치의 `/` 때문에 깨지니 `shortEntry` 를 쓴다.
- **2차 검증**(`#verifyAndRevise`, 기본 켜짐 `RESEARCH_VERIFY`, 질의마다 `verify` 파라미터): 독립 검증자(새 세션, 테스트 모델, `prompts.ts` 의 `verifierPrompt`)가 수치 재계산·누락/과잉·근거 표본 확인 후 `## 판정 PASS|FAIL`(`parseVerdict`). FAIL 이면 `## 문제` 를 작성 세션에 돌려 1회 수정. 결과 `verify_state`(PASS/FIXED/FAIL/SKIPPED)·`verify_md`. 검증 실행이 실패해도 원 문서는 살린다.
- **이슈 초안**: `research_job.kind`(`doc` 기본 / `issue`, 항목마다 따로 — 후속 질문이 물려받지 않음). `issue` 면 `issueDraftPrompt` 가 출력 틀만 이슈 본문(`# 제목` + 배경/현재 동작/요구 사항/수정 방향/확인 방법/참고)으로 바꾸고, 검증 지적 반영은 `reviseIssuePrompt`(본문에 검증 메모가 섞이지 않게). 화면 「이슈로 등록」은 첫 `# ` 줄을 제목으로 잘라 `/api/issues-create` 로 보낸다 — **자동 등록은 하지 않는다**(사람이 확인). 등록 여부는 서버가 모른다(localStorage `research.issued`). 루틴·메신저 접수는 `doc` 고정.
- **이미지 첨부**(`attachments.ts` 의 `ResearchAttachments`): 화면이 `POST /api/research/attach`(본문 = 파일 바이트)로 올리면 `research-attach/tmp/<uuid>.<확장자>` 에 받아 두고, 접수 때 `attachments`(임시 이름 쉼표 구분)를 받아 `research-attach/<질의 id>/<순번>.<확장자>` 로 옮긴다(`research_job.attachments`). 모델에는 **절대 경로를 프롬프트에 적어 Read 도구로 열게** 한다(`promptNote`, 실측 OK — 코딩 에이전트 포트에 이미지 입력을 따로 두지 않았다). 형식은 내용 앞머리로 판별(png/jpg/gif/webp, 10MB·6장), 이름은 서버가 정한다(올린 쪽 이름·경로 불신). 항목마다 따로라 후속 질문이 물려받지 않고, 루틴·메신저 접수에는 없다.
- 메신저: `ResearchChannel` 에 조립이 `researchChannel`(유형 `research`)을 끼우고, `질문 …` 명령은 명령 라우터가 `submitFromMessenger` 로 넘긴다. 메신저로 접수한 질문은 끝나면 자기방 `[질의]` 알림. 알림함 기록(`research` 종류)은 메신저와 무관하게 남는다.
- 주기 작업(`research/scheduler.ts`): 질의 대기열 1분(사용량 한도가 풀리면 다시 시작), 첨부 정리 기동 3분 뒤·6시간마다, 루틴 기동 45초 뒤·1분마다.
- **루틴**: `routine.ts` 의 `isDue` — 오늘이 대상 요일 && 예약 시각 지남 && 그 시각 이후 실행·수정된 적 없음(수정 시각을 보는 이유: 오후에 만든 09:00 루틴이 바로 돌지 않게). 놓친 실행은 같은 날 안에 켜지면 한 번 따라잡고, 날이 바뀌면 건너뛴다. 루틴 시각은 **이 PC 의 시간대**로 읽는다.
- **지킬 동작**(PR #8 리뷰 등에서 고친 것):
  - 실행 중에 사용량 한도에 닿으면 질의를 NEW 로 되돌린 뒤 실행 줄을 멈추고 주기 작업이 다시 시작한다(곧바로 다음을 집으면 한도 기록이 늦을 때 같은 질의를 되풀이할 수 있다).
  - 중단하면 2차 검증 세션도 끝내고, 지적 반영 세션을 띄우지 않는다.
  - 현황의 `running` 은 검증 중에도 나온다(검증자 세션의 모델).
  - 첨부 올리기는 알려 준 크기가 10MB 를 넘으면 본문을 읽기 전에 거른다.
  - 첨부를 옮기지 못하면 방금 넣은 질의를 지운다(오류를 돌려준 뒤 질의가 첨부 없이 돌지 않게).
  - 꺼진 채 기동해도 실행 중이던 질의를 실패로 닫고, 이 프로세스가 돌리지 않는 RUNNING 질의는 중단하면 바로 닫는다.
  - 이어 쓸 세션이 없는 후속 질문(첫 질문이 저장소 준비 실패 등으로 Claude 에 닿지 못했다)은 새 세션으로 처음부터 묻고 첫 질문에 그 세션을 적는다(판별은 포트의 `isSessionMissing`).
  - 루틴의 예약 실행이 접수에 실패하면 알림함에 남긴다.
- **시험**: `test/support/research-harness.ts` 의 `researchHarness()`(질의 저장소·이벤트·알림함·대상 프로젝트·첨부는 진짜, GitHub·git·에이전트만 가짜 — 이슈의 `FakeGitHub`·`FakeGit`·`FakeAgent` 를 함께 쓴다). `research-service`·`research-texts`·`routine` 시험. 루틴 시험은 시각을 `new Date(연, 월, 일, …)`(이 PC 의 시간대)로 만들어 어느 시간대에서도 같게 돈다.
- **`bun run research:smoke`**: 임시 폴더에서 질의를 실제로 돌린다(첫 질문 + 2차 검증, 후속 질문의 세션 이어 쓰기, 다른 브랜치, `.md` 내려받기, 루틴 즉시 실행) — 조립·HTTP API·git·Claude Code(haiku)는 진짜, GitHub API 와 원격 저장소(bare)만 가짜다. 토큰을 쓰므로 CI 에는 없다(2~5분). `--serve` 로 끝난 뒤 리서치 화면을 볼 수 있다. 질의 흐름(서비스·프롬프트·조립)을 고쳤으면 돌린다.

### 작업 공간 (`workspace/`)

- 목적: 이슈로 등록할 만큼은 아닌 수정·인프라 확인·논문/문서/실험 폴더 작업을 **바로 소통하며** 처리(터미널·VSCode 의 Claude Code 를 켜던 일). GitHub 이슈를 쓰지 않는 사용자도 일을 시작할 수 있는 길이다. 대화 = 세션 하나를 이어 쓴다.
- 구성: `service.ts`(`WorkspaceService` — 등록·접수·실행·확인 후 실행·중단·되돌리기·메신저 명령·조회) + `store.ts`(`workspace`·`workspace_turn`) · `workspace.ts`(상태·경로 확인 `checkPath`·메신저 글 해석·화면용 모양 `turnView`) · `approvals.ts`(확인 대기열) · `files.ts`(폴더 보기·스냅샷·변경분, 모든 경로는 `resolveInside`) · `checkpoints.ts`(요청별 되돌리기 지점) · `prompts.ts`. 화면 API 는 `http/workspace-routes.ts`. 설정은 `config/workspace.ts`(`WORKSPACE_*`).
- 작업 공간 = 등록한 폴더 하나(`workspace` 테이블), worktree 없음 → **같은 작업 공간은 한 번에 한 요청**(`findActiveIn`), 다른 작업 공간끼리는 `WORKSPACE_CONCURRENCY`(기본 2)까지(`WorkQueue.submitFor(작업 공간 id)`). `checkPath` 가 절대 경로·실제 디렉터리만 받고 드라이브 루트·사용자 홈 자체는 거부한다. 이벤트 버스만 이슈 에이전트와 함께 쓴다(세션 id = `EVENT_BASE` 30억 + 차례 id). 되돌리기 지점은 작업 디렉터리(`ISSUE_WORK_DIR`) 아래 `workspace-ckpt/`.
- **실행 방식은 작업 공간의 `mode` 둘 중 하나다**(`MODES`): `bypass` = 「바로 실행」(묻지 않고 전부 — 되돌리기 어려운 일·push 는 프롬프트로 "요청받았을 때만") / `ask` = 「확인 후 실행」. 옛 판의 read/edit/full 은 데이터 이전이 바꾼다(`VALUE_CHANGES`).
- **「확인 후 실행」의 구조**: 차례마다 엔진에 `Permission {mode:'ask', decide}` 를 넘기고, 엔진이 도구마다 `decide` → `#askUser` → `WorkspaceApprovals.wait` 로 화면(또는 메신저)의 답을 기다린다 → 화면이 대화의 `pending` 을 카드로 띄우고 `POST /api/workspaces/approvals/:id`(allow·remember·message — 거부 사유가 세션에 그대로 전달된다). 답이 없으면 40분 뒤 거부(`ASK_WAIT_MS`). 묻지 않을 도구는 `READ_TOOLS`(Read·Grep·Glob·LS) — 엔진의 훅 덕에 읽기 전용 셸 명령(`ls`)도 묻는다(smoke 실측). 확인 id 는 2^52 아래 무작위 수(16자리) — `http/params.ts` 의 `pathId` 가 안전한 정수까지 받는다.
- **「확인 후 실행」이 스스로 뚫리지 않게 지킬 것**: ① ask 세션에는 묻지 않고 도는 셸이 하나도 없어야 한다(있으면 세션이 로컬 API 로 자기 확인을 허용한다) — 묻지 않는 도구는 `READ_TOOLS` 뿐이고 웹 접근도 확인을 거친다. curl 은 금지 목록으로도 막힌다. ② 허용/거부 API 와 되돌리기 API 는 `fromPage`(Origin 없는 호출 = 세션이 돌리는 명령은 받지 않는다) + 확인 id 는 무작위. MCP 도구도 ask 세션에서는 허용 목록에 넣지 않는다(`agent/claude/tools.ts` 의 `allowList` — 넣으면 DB 쓰기 같은 MCP 호출이 묻지 않고 돈다). 플랫폼 관리 세션은 작업 공간 API 전체(`api/workspaces`)를 curl 로 부르지 못한다(`MAINTAIN_DENIED_APIS` — Origin 을 붙여 화면인 척할 수 있고, 등록 수정으로 확인 후 → 바로 실행·MCP 추가도 된다. 작업 중인지는 `/api/system/status` 의 busy). ③ 한 차례에 동시에 기다리는 확인은 4건까지(`MAX_PENDING_PER_TURN`).
- MCP·스킬: MCP 는 **작업 공간에서 고른 서버만** 싣는다(`workspace.mcp_servers` 쉼표 이름 → `workspace.ts` 의 `mcpList`. 옛 판에서 온 행은 `mcp_servers` 가 NULL 이라 `ops_mcp` 가 켜져 있으면 등록된 서버 전부, 아니면 없음). 스킬은 단계 키 `workspace` 인 것 + 작업 공간마다 고른 것(fix 단계용 대상 프로젝트 지침이 논문 폴더 세션에 섞이지 않게). 선택지는 조립에서 `WorkspaceCatalog`(`McpService.choices`·`serverNames`, 스킬 목록 — `auto` = 적용 단계가 `workspace`)로 끼운다. 이것이 null 이면(시험) 고를 것이 없고, 저장해도 기존 선택을 그대로 둔다. 금지 목록(curl·wget·`.env` 읽기)은 「바로 실행」이어도 그대로 걸린다(세션이 로컬 API 를 부르거나 비밀을 읽지 못하게).
- 폴더 찾아보기(`GET /api/workspaces/browse`): 브라우저는 폴더의 절대 경로를 알려 주지 않으므로(`showDirectoryPicker`) 서버가 이 PC 의 폴더를 한 단계씩 보여 준다(하위 폴더 이름만, 숨김 제외). 시작 위치 `WORKSPACE_BASE_DIR` → 홈. 네이티브 폴더 창은 쓰지 않는다(서비스로 뜬 앱은 화면이 없을 수 있고 원격에서는 뜻이 없다).
- 파일 조회(읽기 전용 GET): `…/:id/tree?dir=`(한 단계, `.git` 숨김) · `/file?path=&ifMtime=`(글 1.5MB 까지, 그림·바이너리·큰 파일은 표시만) · `/raw?path=`(png/jpg/gif/webp 만 — **svg 는 스크립트를 담을 수 있어 그림으로 내보내지 않는다**) · `/diff?path=`(`git diff HEAD`) · `/names`(파일 찾기용 전체 경로 2만 개까지). 모든 경로는 `files.ts` 의 `resolveInside` 를 거친다(.. · 절대 경로 · 바깥을 가리키는 링크 거부) — 새 조회를 추가할 때도 반드시.
- 이번 차례에 바뀐 파일(`workspace_turn.changed`, 줄마다 `A|M|D 경로`): **git 이 아니라 실행 전후 폴더 스냅샷 비교**다(`files.ts` 의 `snapshot`/`changes` — git 저장소가 아닌 논문 폴더·셸로 바꾼 파일도 잡으려고). 의존성·빌드 폴더(`SNAPSHOT_SKIP`)는 보지 않고 파일 3만 개를 넘으면 생략(null).
- **Windows 에서는 git 실행이 건당 1초를 넘기도 한다**(실측) → 변경분 조회는 git 을 한 번만 부르고(`git diff HEAD` 실패 = 저장소 아님·커밋 없음), 화면은 「변경분」을 눌렀을 때만 부른다. 주기 갱신에 git 을 넣지 말 것.
- **요청별 되돌리기**(`checkpoints.ts` 의 `WorkspaceCheckpoints`): 작업 디렉터리 `workspace-ckpt/<작업 공간 id>/` 에 폴더 사본(`mirror/`)을 두고 요청 직전에 달라진 파일만 맞춘 뒤(`sync` — 통째로 다시 뜨지 않는다), 끝나면 바뀐 파일의 요청 전 내용(사본에서 옮김)과 요청 후 내용을 `t<차례 id>/before|after` 로 떼어 둔다(`capture`, `manifest` = 잘리지 않은 변경 목록, 작업 공간마다 최근 30건 `KEEP_TURNS`). 되돌리기(`revert`)는 **그 요청이 남긴 상태 그대로인 파일만** 건드린다(지금 내용 = after 일 때만 before 로) — 이후의 다른 요청·손 편집을 덮어쓰지 않으려는 것이니 이 조건을 느슨하게 하지 말 것. 대상 밖: 파일 8천 개·300MB 초과 폴더(지점 없음), 2MB 초과 파일(건너뜀), 폴더 밖 부작용. 차례의 `checkpoint`(조회 때 채움)·`reverted_at`. 되돌린 뒤 같은 대화의 다음 요청 앞에 "되돌렸다"는 참고를 붙인다(`#revertedSince` — 세션은 모르므로). 되돌려 놓은 파일은 지금 시각을 단다(옛 수정 시각이면 make 같은 도구가 다시 빌드하지 않는다). 작업 공간의 폴더를 바꾸면 그 작업 공간의 지점을 모두 버린다(`drop`). 요청별 변경분은 `files.ts` 의 `fileDiff`(`git diff --no-index` — 저장소 불필요) — **머리줄에 보관 폴더의 절대 경로가 들어 있어 첫 `@@` 부터만 내보낸다**.
- **메신저 명령**(`command/command-router.ts` → `WorkspaceService.messengerCommand`): 자기 대화 `작업 <작업 공간>: <요청>`(마지막 대화에 이어서) · `새작업 …` · `작업 상태|허용|거부 <이유>|중단|목록`(Telegram 메뉴 `/work`·`/work_new`). 명령의 답은 `[작업]` 접두어로 항상 보낸다(알림이 아니다). `작업 허용|거부` 는 **메신저로 시킨 차례(origin=messenger)의 확인에만** 답한다(`WorkspaceApprovals.oldestIn` — 화면에서 시작한 요청의 확인을 메신저가 대신 허용하지 않게). 명령 낱말(허용·거부·중단·상태·목록)로 시작하는 요청은 `작업 <이름>: …` 로 보내야 한다(이름이 없으면 명령으로 읽힌다). 메신저로 들어온 차례는 끝나면 답 앞부분(1,800자)과 화면 주소를, 「확인 후 실행」의 확인 요청은 건마다 자기방으로 보낸다(조립이 `WorkspaceChannel` 에 `workspaceChannel`(유형 `workspace`)을 끼운다 — 메신저 탭에서 끌 수 있다). 이름은 정확히 → 유일한 앞부분 → 유일한 포함 순으로 찾고, 둘에 걸리면 고르지 않는다(엉뚱한 폴더에서 일하지 않게).
- 구성 묶음에는 넣지 않았다(경로가 PC 마다 다르다). 아직 없는 것: 화면에서 직접 편집, 수식 렌더링·구문 강조, 긴 실험의 백그라운드 실행, 자주 쓰는 요청 저장, 루틴으로 예약 실행.
- **지킬 동작**(PR #9 리뷰 등에서 고친 것):
  - 중단 재시도 루프가 없다 — 엔진이 `run` 을 부르는 즉시 세션을 등록하므로, 중단 확인과 `run` 사이에 `await` 가 없으면 중단이 빠지지 않는다.
  - 실패를 가를 때 중단을 사용량 한도·시간 초과보다 먼저 본다.
  - 폴더 스냅샷은 비동기(3만 개 stat 동안 서버가 멈추지 않게), 되돌리기 지점의 맞춤·떼어 두기·되돌리기·지우기는 작업 공간마다 차례로 돈다.
  - 폴더·변경분의 git 은 `cleanEnv` + 실행 차단 설정(`HARDENING`·`DIFF_SAFE`)으로 돌린다.
  - 꺼진 채 기동해도 진행 중이던 차례를 실패로 닫는다. 이 프로세스가 돌리지 않는 진행 중 차례는 중단하면 바로 닫는다. 빈자리를 기다리며 줄 서 있는 요청을 중단하면 바로 닫는다(NEW 로 남아 그 작업 공간을 막지 않게).
  - 되돌리기·지점 지우기가 도는 동안 같은 작업 공간의 새 요청·다른 되돌리기·저장·해제를 받지 않는다(`#fileWork`).
  - 되돌리기가 쓸 자리를 **실제 경로**로 확인한다(가장 가까운 있는 상위 폴더의 링크를 푼다) — 글자로만 비교하면 세션이 하위 폴더를 바깥 폴더 링크로 바꿔 둔 경우 되돌리기가 작업 공간 밖에 파일을 쓴다. 되돌릴 자리의 깨진 링크는 지우고 일반 파일로 되살린다.
  - 떼어 두기는 D → M → A, 되돌리기는 A → M → D 순서로 처리한다 — 다른 순서로는 대소문자를 가리지 않는 파일 시스템(macOS·Windows)에서 대소문자만 바꾼 이름(`a.md` → `A.md`)의 옛 내용을 잃고, 폴더가 파일로 바뀐 차례는 떼어 두기가 실패한다(순서를 바꾸면 그 시험이 실패한다).
  - 되돌리기 사본을 맞추다 읽지 못한 파일(다른 프로그램이 잠근 문서 등)은 그 파일만 사본에서 뺀다(사본 전체를 지우면 매 요청이 폴더 전체를 다시 복사하고 지점이 끝내 생기지 않는다).
  - 확인 창의 경로 줄이기는 Windows·macOS 에서만 대소문자를 무시한다(Linux 에서 대소문자만 다른 바깥 폴더가 안쪽 경로로 보이지 않게).
  - 「되돌렸다」 참고의 기준 시각은 실제로 시작한 차례의 끝난 시각이다(시작 전에 끝난 차례를 넣으면 그 앞의 되돌리기 참고가 빠진다).
  - 중단한 차례의 답도 `WORKSPACE_MAX_ANSWER_CHARS` 에서 자른다.
  - 요청에서 상한(2MB) 넘게 커진 파일은 「이후에 다시 바뀜」이 아니라 「큰 파일이라 보관하지 않음」으로 건너뛴다.
- **시험**: `test/support/workspace-harness.ts` 의 `workspaceHarness()`(저장소·이벤트·알림함·확인 대기열·되돌리기 지점·폴더는 진짜, 에이전트만 가짜). `workspace-service`·`workspace`·`workspace-files`·`workspace-checkpoints` 시험.
- **`bun run workspace:smoke`**: 임시 폴더 둘(바로 실행·확인 후 실행)을 등록해 HTTP API 로 실제로 돌린다(파일 고치기, 같은 세션 잇기, 차례 변경분, 되돌리기 — 화면 밖 요청 거부 포함, 확인 허용·거부, 중단) — 조립·HTTP API·Claude Code(haiku)는 진짜, 가짜는 없다. 토큰을 쓰므로 CI 에는 없다(1~3분). `--serve` 로 끝난 뒤 작업 공간 화면을 볼 수 있다.

### 플랫폼 관리 (`maintain/`)

- 목적: 플랫폼 자체를 고치려고 터미널에서 Claude Code 를 켜는 일을 화면 안으로. `MaintainService` 가 **이 소스 저장소를 작업 디렉터리로** 수정 단계·출처 `maintain` 의 세션을 돌린다(그래서 이 CLAUDE.md 가 그 세션에도 읽힌다). worktree 없음 → 한 번에 한 요청, 대화(`maintain_turn.thread_id`)마다 세션 하나를 이어 쓴다. 이벤트 버스 공유(세션 id = 20억 + 차례 id). 화면 API 는 `http/maintain-routes.ts`, 설정은 `config/maintain.ts`(`MAINTAIN_*`).
- **세션은 push·재시작을 하지 않는다.** 세션은 플랫폼의 자식 프로세스라 재시작하면 같이 죽고(재기동 때 진행 중 요청은 실패로 닫고 「이어서 진행해 줘」로 같은 세션 재개 — 꺼진 채 기동해도 닫는다), 푸시는 사람이 본 뒤 올린다. 엔진이 출처 `maintain` 이면 `git push`·로컬 API 일부(`MAINTAIN_DENIED_APIS`) 호출을 막고 사용자 MCP 를 싣지 않는다(`agent/claude/tools.ts`). 창의 「푸시」 = `MaintainService.push()`(`git push -u origin <현재 브랜치>`, 강제 없음), 「재시작 적용」 = `/api/system/restart`(`busy` 에 플랫폼 관리 요청 포함).
- 켜지는 조건: 소스 저장소 판별은 `.git` + `server/src/main.ts`(`maintain/maintain.ts` 의 `isSourceRepo`). `MAINTAIN_REPO_DIR` 가 비면 **홈과 그 위 폴더**에서 찾는다(`bun run dev` 는 `server/` 에서 돈다 — 실행 파일만 받은 설치는 꺼지고 버튼도 숨는다, `GET /api/maintain` 의 `enabled`).
- 허용 도구는 `MAINTAIN_TOOLS`. 기본 허용 도구에 `bun test --no-env-file --cwd server|web`·`bun run --no-env-file --cwd server|web typecheck|build` **여섯만** 더했다(화면 앱을 다시 빌드하면 떠 있는 플랫폼이 다음 요청부터 새 화면을 내준다) — 세션은 저장소 루트에서 돌고, 명령 앞에 `cd` 를 붙이면 허용 규칙의 접두가 달라져 거부된다. **`--no-env-file` 없이 bun 을 허용하지 말 것**: Bun 은 실행한 폴더의 `.env` 를 읽어 `bun --cwd server -e 'console.log(process.env.GITHUB_TOKEN)'` 로 토큰이 세션에 들어온다(실측, PR #10 리뷰). `bun run` 에 붙여도 스크립트 안에서 다시 띄운 bun 은 `.env` 를 읽는다. `bun --no-env-file --cwd server test` 는 시험 실행기가 아니라 package.json 의 `test` 스크립트를 돌리므로(실측, PR #23 검수) 시험은 실행기를 바로 부르고, 두 `test` 스크립트에도 `--no-env-file` 을 붙였다(`test/child-env.test.ts` 가 확인한다).
- **금지 목록(`MAINTAIN_DENIED_APIS`)은 명령 글자를 맞추는 것이라 완전하지 않다** — 퍼센트 인코딩(`/api/mcp%2Dservers` 를 Hono 가 풀어 라우팅한다), `/./` 조각(curl 이 보내기 전에 정리한다), Origin 머리글 붙이기로 빠져나갈 수 있다. 플랫폼 관리 세션은 소스를 고치고 시험을 돌리는 세션이라 원래 임의 코드를 돌릴 수 있다 — 막아야 할 것을 세션 출처로 서버에서 가리는 방법은 아직 없다.
- 프롬프트(`maintain/prompts.ts`)는 떠 있는 플랫폼 = `server/` 를 Bun 으로 실행한 것, 확인 명령 = `server/` 는 `bun test --no-env-file --cwd server`·`bun run --no-env-file --cwd server typecheck`, 화면 앱은 `bun test --no-env-file --cwd web`·`bun run --no-env-file --cwd web typecheck` 뒤 `bun run --no-env-file --cwd web build`(떠 있는 플랫폼이 다음 요청부터 새 화면을 내준다) 로 안내한다.
- 「재시작 적용」 판정은 `/api/maintain/status` 의 `builtAt`·`restartNeeded`(`platform/running-build.ts`): 감시자가 있고(`DEV_AGENT_RUN_MODE=systemd` — 없으면 「재시작」이 거부되니 띄우지 않는다) 띄운 뒤 프로그램이 바뀌었는가 — 실행 파일로 돌면 그 파일의 번호·크기·고친 시각이 띄울 때와 다른가(시각만 보면 `mv`·`cp -p` 로 넣은 옛 시각의 새 파일을 놓친다), 소스로 돌면 `server/src` 의 코드·글로 불러오는 파일(`.ts`·`.sql`·`.template`·`.json`) 중 가장 늦게 고친 것이 띄운 뒤인가.
- 상태 조회 git 은 `GIT_OPTIONAL_LOCKS=0`(세션의 git 작업과 인덱스 잠금을 다투지 않게). 사용자의 저장소라 이슈 에이전트의 실행 차단 설정(`HARDENING`)은 쓰지 않는다(푸시가 사용자의 훅·ssh 를 써야 한다).
- 상태를 바꾸는 API(`POST /api/maintain`, `…/:id/abort`, `/push`)는 공통 Origin 확인을 받는다 — 요청이 코드 수정 세션으로 이어지므로 다른 사이트 페이지가 지시를 밀어 넣지 못하게.
- 스킬 단계 키 `maintain`. 예전에 "전 단계"로 저장된 스킬은 네 단계가 명시돼 있어 플랫폼 관리 세션에는 실리지 않는다(대상 프로젝트용 지침이 섞이지 않게 — 의도된 동작).
- **지킬 동작**: 이 프로세스가 돌리지 않는 진행 중 요청과 시작 전 요청은 중단하면 바로 닫는다. 중단한 요청의 답도 길이 상한으로 자른다.
- **시험**: `maintain`(실제 git 저장소·bare 원격). **`bun run maintain:smoke`**: 임시 소스 저장소(작은 git 저장소 + bare 원격)에서 실제로 돌린다 — haiku 로 고치고 커밋, 세션의 `git push` 가 막히는지, 플랫폼 관리 단계 스킬이 실려 지켜지는지, 창의 「푸시」 버튼, 중단. 토큰을 쓰므로 CI 에는 없다(1~3분). 엔진의 출처 규칙·스킬 주입을 고쳤으면 돌린다.

### 스킬·MCP·구성 묶음 (`skill/`·`mcp/`·`bundle/`)

- 화면 API 는 `http/skill-routes.ts`(`/api/skills`, `/api/skills/delete`, `/api/skills/defaults`)·`mcp-routes.ts`(`/api/mcp-servers`, `/api/mcp-servers/delete`)·`bundle-routes.ts`(`/api/bundle/export`·`/import`)·`agent-settings-routes.ts`(`/api/agent-models`·`/api/agent-subagents`·`/api/agent-teams`). 설정은 `config/mcp.ts`(`MCP_ENABLED`·`MCP_AGENT_ENABLED`).
- **스킬**(`skill/skill-service.ts`, `agent_skill` 테이블): 엔진의 `skillNote` = `promptNote(단계 키, 작업 공간이 고른 이름)`. 단계 키는 `skill/skill.ts` 의 `STAGES`(analyze·fix·verify·research·maintain·workspace). 본문 1,500자 이하(`INLINE_MAX`)는 프롬프트에 그대로, 넘으면 설명만 싣고 작업 디렉터리 아래 `skills/<name>/SKILL.md` 를 읽게 한다(그대로 싣는 합계 상한 6,000자 `NOTE_MAX`). Claude Code 의 네이티브 스킬은 쓰지 않는다(구현체 종속). 지운 스킬 폴더는 내보낸 `SKILL.md` 만 지운다(사용자가 둔 파일이 있으면 폴더는 남는다).
- **기본 스킬**: `skill/default-skills.ts`(regression-test · new-dependency)를 `seedDefaults()` 가 설치당 한 번 심는다(`bot_setting.skills_seeded`, `insertIfAbsent` — upsert 로 심으면 사용자가 고친 것을 덮어쓴다). 심은 뒤로는 사용자 것이라 지운 스킬을 되살리지 않고, 본문을 고쳐 배포해도 기존 설치에는 반영되지 않는다. 화면 「기본 스킬 다시 넣기」 = `POST /api/skills/defaults`(없는 것만). 기본 스킬을 추가할 때의 기준(기본 프롬프트와 겹치지 않기 · 단계 명시 · 특정 도구 전제 금지 · 짧게) — 화면 캡처(화면 검증 도구 없음)와 DB 변경 안전(분석 출력 틀과 중복)은 검토 뒤 뺐다.
- **MCP**(`mcp/mcp-service.ts`, `mcp_server` 테이블): 내장 서버는 없다(같은 이름으로 등록해도 된다). **설정 파일을 쓰지 않는다** — SDK 가 `mcpServers` 를 객체로 받으므로 `forSession(고른 이름 | null)` 이 세션마다 그 객체를 만든다(null 이면 에이전트 설정대로 전부, 목록이면 그 서버만, 빈 목록 = 싣지 않음. 저장하면 다음 실행부터 — 재시작 불필요). **비밀값 저장 금지**: 인증·토큰·키·secret·cookie 헤더는 값에 완성된 `${이름}` 자리표시자가 있어야 통과한다(`Bearer abc123${` 처럼 비밀이 든 값이 저장돼 구성 묶음으로 나가지 않게) — stdio 서버에도 같은 검사를 한다. **자리표시자 `${NAME}` 은 설정에 그대로 두고 값은 세션 환경으로만 준다** — SDK 는 설정을 `--mcp-config <JSON>` 으로 넘기고 Claude Code 가 url·headers·command·args 의 `${VAR}`(`${VAR:-기본값}` 포함)를 자기 환경으로 푼다(Claude Code 2.1.336 실측, 환경에 없는 이름은 글자 그대로 남는다). 그래서 명령행(ps)에는 자리표시자만 보인다 — 설정 쪽에서 값을 풀어 넣지 말 것. 명령(command)의 자리표시자도 값을 넘기고, 값이 없으면 화면에 「env 없음」으로 보인다. 앱 비밀 키(`SECRET_KEYS`)는 자리표시자로 쓸 수 없다(`isAllowedPlaceholder` — 새로 저장하면 거부, 이미 저장된 서버는 넘기지 않고 「env 없음」에 넣는다). `${GH_TOKEN}`(`GH_ENTERPRISE_TOKEN`·`GITHUB_ENTERPRISE_TOKEN` 도)은 앱 비밀이 아니라 받는다. 다만 이슈 에이전트·질의 세션은 자격 차단이 세 토큰을 MCP 값까지 지우므로 거기서 도는 GitHub MCP 서버는 토큰을 받지 못한다(작업 공간·플랫폼 관리 세션은 받는다 — 위 엔진의 자격 차단 항목). 주의: 엔진의 `session-env.ts` 가 MCP 값을 세션 환경 위에 얹으므로, OS 에는 없고 `.env` 에만 있는 `PATH`·`NODE_OPTIONS` 같은 이름을 MCP 서버가 참조하면 그 값이 Claude Code 의 환경까지 바꾼다(관리자 설정의 범위라 막지 않았다).
- **구성 묶음**(`bundle/bundle.ts` 의 `exportBundle`·`importBundle`): 스킬·사용자 MCP·루틴·에이전트 설정·대상 프로젝트·프로젝트별 개발·배포 브랜치만. **계정·토큰·`.env` 값은 절대 넣지 않는다**. MCP 는 묶음이 쓰는 만큼(`list`·`save`)만 받는다 — 저장 검증을 그대로 타 비밀 헤더가 든 묶음은 거부된다. 대상 프로젝트는 `IssueProjects.mergeProjects` 로 합친다(TC-026 R1). 프로젝트 설정은 개발·배포 브랜치만 싣고(`settings.projectSettings` — `IssueProjects.branchSettings`), 가져올 때 대상 프로젝트를 합친 **뒤에** 대상이고 원격에 있는 브랜치만 받는다(`mergeBranchSettings` — 아니면 「거부」로 센다). 검사 명령은 싣지 않는다(가져오기가 곧 셸 명령 실행이 된다). 에이전트 설정은 모델·노력 값이 하나라도 틀리면 아무것도 바꾸지 않는다. 새 "공유할 만한 구성"이 생기면 내보내기·가져오기 양쪽에 더한다.
- **시험**: `skill`·`mcp-*`·`bundle`·`agent-settings-routes`.

### 메신저 (`messenger/`·`command/`)

- 포트는 `messenger/port.ts`(`MessengerPort` — 규약: 자기 대화 하나만 받고 보낸다, 커서는 어댑터가 정하고 코어는 `bot_setting.messenger_cursor.<provider>` 에 저장만, 버튼·답장 입력). 네트워크 호출은 비동기이고 `receiveSelf` 는 `signal` 로 끊는다(어댑터는 끊기면 받은 커서 그대로 빈 결과). 구현체는 `NO_MESSENGER_PORT`(기본)와 `messenger/telegram/`(`TelegramMessenger`) — **조립(`boot/services.ts`)만 `PLATFORM_MESSENGER`(`config/platform.ts`, 모르는 값은 경고하고 none 으로 기동)로 고른다**. 기능 코드는 `MessengerService`(알림 유형 끄기 `notifyOn`·`notifySelf`, 전송, 연결 시험, 수신 루프 상태)와 채널만 안다.
- 기동 끝에 시작 알림: 알림함에 「Dev Agent 시작됨」, 메신저로 「[봇] 시작됨 — 시각」(시스템 알림을 켰을 때). **`--check` 는 메신저를 받지도 보내지도 않는다**(`services.start({ messenger: false })` — 운영 중인 봇과 같은 토큰이 OS 환경에 있으면 getUpdates 를 다투거나 글을 읽음 처리한다).
- 코어: `command/receiver.ts`(`MessengerReceiver` — 수신 루프: 글마다 처리 직전에 커서 저장, 오류는 백오프, 오류 이름만 로그, 기동 마지막에 시작하고 `Services.stop()` 이 끝나기를 기다린다) → `command/command-router.ts`(첫 단어로 `이슈 …`·`질문 …`(`질의 …`)·`작업 …`·`새작업 …`, 그 밖은 확인 대기 답변 — 답은 알림이 아니라 항상 보낸다) · `command/choice-router.ts`(버튼·답장 입력, `messenger/choices.ts` 의 `ChoiceRegistry` — 메모리에만, 재시작하면 사라진다). 채널은 `command/channels.ts`.
- **Telegram**(`messenger/telegram/`): 토큰은 주소(`/bot<TOKEN>/…`)에 들어가므로 오류 글·로그·`health()` 에 토큰이 든 주소를 싣지 않는다(시험마다 확인). 처음 시작(커서 없음)은 쌓인 글을 건너뛴다. 허용 대화(`TELEGRAM_CHAT_ID`) 하나에만 `/` 메뉴를 등록한다. 허용 대화가 없으면 **페어링**: 받은 글을 명령으로 넘기지 않고, 연동 카드의 요약에 코드(봇에게 보낼 글)와 코드를 보낸 대화의 id 를 보여 준다(같은 안내를 `health().details.fix` 로도 주어 설치 점검의 메신저 항목이 고치는 방법으로 보여 준다). 그동안 포트의 `canSend()` 가 false 라 알림 채널은 보내지 않는다(보내면 매번 실패해 연동 상태가 down 이 되고 안내를 가린다). 같은 때 들어온 `connect()` 는 하나로 합친다(getMe·메뉴 등록을 두 번 부르지 않게). 공백뿐인 전송 조각은 만들지 않는다.
- 연동 상태(`CallStats`)의 실패 판정은 시각이 아니라 마지막 호출의 결과로 한다(같은 밀리초에 실패 뒤 성공이 와도 「down」으로 남지 않게).
- **시험**: `messenger-*`·`command-*`·`telegram-*`. `test/messenger-e2e.test.ts` 는 실제 조립 + 실제 HTTP 어댑터 + 수신 루프를 이 시험이 띄우는 가짜 Bot API 서버로 돌린다(토큰 없음 — CI 에서 돈다). **실제 Telegram 으로는 돌려 보지 않았다**(봇 토큰·대화가 있어야 한다).

### 알림함·사용량·연동 카드 (`notify/`·`usage/`, `http/notification-routes.ts`·`usage-routes.ts`·`platform-routes.ts`)

- **알림함의 방향: 메신저는 활용하되 의존하지 않는다.** 사용자가 알아야 할 일은 메신저 전송과 별개로 `notify/notifications.ts` 의 `Notifications.add(kind, level, title, body, link)` 로 남긴다(실패해도 예외 없음). 기록 지점: 이슈 안내문(`issue/notifier.ts` → `addIssue` — 첫 줄이 제목, 수준은 `issueLevel` 문구 규칙, 링크는 `issueLink` 가 `/agent#ref=<owner/repo#번호>` 로 만들고(옛 기록의 `/agent.html#ref=…` 는 서버가 `/agent#ref=…` 로 넘긴다) 에이전트 화면의 `hashSession`(`agent/view.ts`)이 세션으로 푼다), 질의 끝(`research/service.ts`, 자기방 알림 여부와 무관), 작업 공간·플랫폼 관리의 끝·확인 대기, 루틴 접수 실패, 시작·오류(`ops/alerts.ts` 의 `AlertService`), 메신저 수신 루프 멈춤. **새 기능이 자기방으로만 알리게 만들지 말 것.**
- 알림함 조회(`/api/notifications`)는 메모리 목록(최근 60건, 추가 때만 다시 읽음)을 그대로 준다. DB 에는 200건(`KEEP`)까지 남긴다. 읽음은 서버가 모른다(아래 화면 절).
- **메신저 알림 유형별 끄기**: 플랫폼이 스스로 자기방에 보내는 알림은 `messenger/messenger-service.ts` 의 `NOTICES`(issue·research·workspace·system) 유형을 달아 `notifySelf(kind, text)` 로 보내거나, 전송 전에 `notifyOn(kind)` 를 확인한다(채널은 `command/channels.ts`, 꺼짐 목록은 `bot_setting.messenger_notify_off`, 기본 전부 켜짐, 메신저 탭 "메신저 알림" 카드 · `/api/messenger-notify`). **새 자기방 알림을 `sendToSelf` 로 직접 보내지 말 것** — 사용자가 끌 수 없게 된다. 사용자가 메신저에서 친 명령(`이슈 …`·`질문 …`·`작업 …`)의 답은 알림이 아니므로 `sendToSelf` 그대로(항상 전송). 꺼도 내용은 알림함에 남는다. 예전 설치에 저장된 `summary`·`mention` 꺼짐 값은 읽을 때 무시한다.
- 연동 카드(`/api/platform`)는 포트의 `health()`·`selfTest()` 만 부른다(메신저는 `MessengerService` — `NO_MESSENGER_STATUS` 는 시험용).
- **사용량**(`usage/usage-service.ts`, `GET /api/usage` — 응답의 `plan.source` 는 `api`·`sdk`): 모든 Claude 호출이 `claude_usage` 에 기록되고(`usage/usage-log.ts` 의 `UsageLog`), 집계는 `UsageLog.since`, 한도에 걸린 시점의 5시간 사용량을 용량으로 배운다(`usage_window_capacity` — 생성자가 `UsageLog.onLimit` 에 걸므로 첫 실행 전에 만든다). 직전 거부 이벤트가 5시간 창이 아닌 한도(7일·Opus 주간)면 배우지 않는다(그 시점의 5시간 합계로 5시간 용량을 줄여 버린다). SDK 이벤트는 창(`rateLimitType`)마다 마지막 것을 따로 둔다(`UsageLog.planFor`) — 뒤에 온 7일 창 이벤트가 5시간 창의 사용률을 덮지 않게. 요약은 10초 캐시.
- **구독 사용률은 ① 인증 파일(`USAGE_CREDENTIALS_FILE`, 비우면 `~/.claude/.credentials.json`)의 OAuth 토큰으로 부른 구독 API(`https://api.anthropic.com/api/oauth/usage`, 머리글 `anthropic-beta: oauth-2025-04-20` — Claude Code `/usage` 와 같은 소스, 3분 캐시 `PLAN_TTL_MS`) → ② 그 앞 값과 SDK 의 `rate_limit_event`(5시간 창, `utilization` 0~1 → %) 중 나중 것 → ③ 토큰 합계 추정치** 순서로 고른다. 마지막 구독 사용률은 `bot_setting.usage_plan_snapshot` 에 저장해 재시작 직후 못 읽어도 이전 값을 쓴다. macOS 는 Claude Code 가 토큰을 키체인에 두어 인증 파일이 없다 — 그래서 SDK 값이 실제 사용률을 보여 주는 길이다(`USAGE_PLAN_API=false` 여도 SDK 값은 쓴다: 토큰을 읽지도 부르지도 않는다). SDK 의 `utilization` 단위(0~1)는 Claude Code 실행 파일의 스키마 설명에서 읽은 것이고 실측하지 않았다. 사용률이 오지 않는 이벤트(경고 문턱 아래의 `allowed`)는 쓰지 않는다. 받은 지 3분이 넘으면 `stale`(화면의 「이전 값」), 리셋 시각이 지났거나 모르는데 5시간이 넘었으면 버린다. **추정치(토큰 합계÷용량, 배우기 전에는 `USAGE_WINDOW_BUDGET`)는 실제와 크게 다르다** — 화면은 `~N% 추정` 으로 표시하고 경고색을 쓰지 않는다(추정 27% 일 때 실제는 99% 남아 있었다).
- **한도 판정에는 구독 사용률을 쓰지 않는다**: 추가 사용량으로 계속 쓰는 중에도 5시간 창은 100% 가 되고, `isLimited()` 는 여러 모듈이 동기로 부르는데 구독 사용률은 네트워크 호출이다.
- 토큰은 메모리에서만 쓴다: 구독 API 의 넘겨주는 응답(3xx)은 따라가지 않고(`redirect: 'manual'`), 오류 글은 고정 문구·오류 이름만, 인증 파일 경로도 싣지 않는다. 토큰은 절대 로그·응답에 싣지 않는다.

## 화면 (`web/` 화면 앱)

- **화면 앱**(`web/`, React 19 · Vite 8, Bun 으로 설치·빌드·시험): 한 창의 바탕 문서다. 상단바(탭·상태 칩·버전·사용량 배터리·알림함·플랫폼 관리 창·테마)·토스트·탭 전환·단축키를 맡고, 여섯 화면을 그린다(홈·에이전트·리서치·작업 공간·메신저·설정). 공통 디자인은 `web/src/styles/ui.css`(옛 화면에서 그대로 옮긴 것), 화면 공통 스타일은 `web/src/styles/screens.css`(옛 `admin.css`), 화면마다의 스타일은 그 화면 폴더의 CSS(`.scr-<id>` 아래). id·클래스는 옛 화면과 같게 둔다 — e2e 가 같은 선택자로 본다. 빌드 결과는 `server/static/app`(주소 `/app/…`, git 제외).
  - 개발: `web/` 에서 `bun run dev`(http://127.0.0.1:5173/home) — 화면 주소는 이 앱, 그 밖(API·`/vendor/…`)은 실행 중인 서버(`DEV_AGENT_URL`, 기본 8777)로 넘긴다. POST 를 보내려면 서버 `.env` 에 `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:5173`(다른 출처 막기는 그대로 걸린다).
  - 확인: `bun test`(순수 함수 — 주소 풀기·알림함 합치기·배터리·상태 칩·작은 마크다운의 이스케이프), `bun run typecheck`, `bun run build`. 화면 동작은 e2e 가 본다.
  - **서버와 함께 쓰는 것은 `server/src/api/`** 한 곳: 화면이 부르는 API 의 응답 타입(서버 라우트가 `satisfies` 로 따른다 — 응답을 바꾸면 화면 타입 검사가 깨진다 — `common.ts`·`agent.ts`(상단바·홈·에이전트 화면 — 현황·세션 상세·diff·이슈 목록·시작·등록)·`usage.ts`·`platform.ts`·`maintain.ts`·`settings.ts`(설정 탭)·`lists.ts`(질의·루틴·작업 공간 목록)·`research.ts`(리서치 탭 — 선택지·브랜치·스레드 상세·접수·첨부·루틴 실행, 이벤트 세션 id 의 `RESEARCH_EVENT_BASE`)·`workspace.ts`(작업 공간 탭 — 대화 상세·차례·확인 대기·폴더 찾아보기·파일 패널·접수/저장 결과, 보기 API 의 400 `{error}`))과 화면 목록(`screens.ts` — 화면마다 주소 `path` 와 넘길 옛 주소 `pages`). 이슈 세션 보기에 DB 열을 더하면 `api/agent.ts` 의 `IssueSessionView` 에도, 질의 항목에 더하면 `api/research.ts` 의 `ResearchJobView` 에도 더한다(`issue/session-store.ts`·`research/job.ts` 의 형 확인이 잡는다). 이 폴더는 같은 폴더 밖을 가져오지 않는다(화면 빌드가 그대로 묶는다 — `test/api-contract.test.ts`). 화면은 `@api/…` 로 가져온다. API 호출은 `web/src/lib/api.ts` 의 `api` 한 곳.
  - 주기 갱신은 `useEvery(fn, ms)`(`web/src/lib/awake.tsx` — 처음 한 번, 가려진 브라우저 탭·가려진 화면에서는 쉬고 깨어나면 밀린 것을 한 번 — 「가려짐」은 셸이 화면마다 두르는 `Shown` 이 정한다. 플랫폼 관리 창은 어느 화면에서나 뜨는 모달이라 화면 칸 밖(셸 바탕)에 둔다 — 화면이 가려져도 조회를 쉬지 않게).
  - 상단바와 React 화면은 오류 울타리(`ui/Guard.tsx`)로 감싼다 — 잡지 않은 그리기 오류는 바탕 문서 전체를 내린다. 저장해 둔 값(sessionStorage·localStorage)은 모양을 확인하고 쓴다(옛 판이 오류 응답을 저장해 두었을 수 있다 — `isUsageSummary`). 저장 키는 옛 화면과 같다(`web/src/lib/storage.ts` 의 `KEYS` — 테마 `mb-theme`, 알림함 `da-notices` … — 올린 뒤에도 사용자의 설정이 이어진다). 다른 브라우저 탭·작업 공간의 별도 창과는 `storage` 이벤트로 맞춘다.
- **화면 앱의 공통 동작**: 검색 가능한 선택 상자(`ui/select-popup.ts` — 문서의 모든 `<select>` 에 걸린다, 항목 8개 이상이면 검색칸. React 의 onChange 가 그대로 돈다), 화면 사이 변경 신호(`lib/changes.ts` — `changed(kind)`·`useOnChange`·`useOnShow`, 둘을 함께 걸 때는 `useRefresh(kinds, fn)` — 가려진 동안의 신호와 다시 보임을 한 번으로 합친다. 저장 키 `da-changed` — 다른 브라우저 탭에도 간다. 대상 프로젝트를 바꾸면 `changed('projects')` 를 알린다), 실시간 이벤트(`lib/stream.ts` 의 `useAgentStream` — `/api/agent/stream` 에 **그 화면이 보이는 동안만** 붙고, 다시 붙을 때 놓친 것을 화면이 조회로 채운다. 연결 상태는 상단바의 「실시간」 칩 `#live`), 목록 폭 조절(`ui/SplitBody.tsx` — `.body`·`--side-w`·저장 키 `da-side-<key>`. 끄는 동안은 React 를 다시 그리지 않고 CSS 변수만 바꾼다).
- **여섯 화면이 한 문서를 쓴다**: 화면을 숨길 때 셸이 그 안의 열린 창(모달 dialog)을 닫고(`Shell.tsx` 의 `ScreenBox` — 모달은 문서 전체를 막는다), 떠 있는 선택 상자 목록도 닫는다. 화면 내용의 CSS 는 `.scr-<id>` 아래에만 둔다. 입력칸의 Enter 처리는 `e.nativeEvent.isComposing` 을 본다(한글 조합을 끝내는 Enter 가 한 번 더 와서 두 번 보낸다).
- **화면 주소**: `http://127.0.0.1:8777/` → `/home`(Alt+1, 전체 현황) · `/agent`(Alt+2, 에이전트 대시보드) · `/research`(Alt+3, 탭 이름 「리서치」) · `/workspace`(Alt+4) · `/messenger`(Alt+5) · `/settings`(Alt+6, 탭 이름 「설정」 — 구획 `#s=system|agent|projects|automation|skills|mcp`, 프로젝트 설정 `#s=projects&p=owner%2Frepo`). 상단바의 알림함(Alt+N)·플랫폼 관리(Alt+M)·테마(Alt+T). 서버(`http/screens.ts`)는 화면 주소에 화면 앱의 첫 문서를 내고, 옛 주소(`SCREENS` 의 `pages` — `/home.html`·`/agent.html`·`/research.html`·`/workspace.html`·`/messenger.html`, 3.3.0 에 이름이 바뀐 「플랫폼」 탭의 `/platform`·`/platform.html` → `/settings`)·`/index.html`·`/admin.html` 은 새 주소로 넘긴다(화면 앱도 같은 화면으로 푼다)(`#…` 는 브라우저가 잇는다 — 3.1.6 전에 만든 알림·메신저 글의 `/agent.html#ref=…`·`/agent.html#s=…`·`/research.html#r=…`·`/workspace.html#w=…&t=…` 도 그대로 열린다).
- **탭 셸**(`web/src/shell/shell.ts`·`Shell.tsx`): 한 번 연 화면은 지우지 않고 가려 둔다(입력·스크롤이 남는다). 주소는 보이는 탭을 따른다(뒤로 가기·새로고침·주소 복사). 탭 사이 이동은 `<a href="/agent#…">`(문서의 링크 클릭을 셸이 가로챈다) 또는 `shell.go(url)`·`shell.open(target)` 로 — `location.href` 로 옮기면 문서를 통째로 새로 읽는다. 알림 링크·메신저 글의 옛 주소 `/agent.html#…` 도 같은 화면으로 푼다(`routes.ts` 의 `targetOf`). 화면은 주소의 `#…` 를 `hash` 로 받고, 자기가 고른 것(에이전트의 `#s=<세션 id>`, 리서치의 `#r=<질의 id>`)은 `shell.setHash(id, hash)` 로 알린다 — 셸이 기억했다가 `#` 없는 탭 링크·단축키로 돌아와도 주소에 남긴다. `history.replaceState` 를 화면에서 직접 부르지 말 것(셸이 모르는 `#` 는 탭을 오가면 사라진다).
  - **화면을 더할 때**: `server/src/api/screens.ts` 의 `SCREENS` 에 주소·옛 주소(`pages`)·단축키·이름을, `web/src/shell/screen-views.tsx` 의 `SCREEN_VIEWS`·`SUBTITLES` 에 화면 부품을, `web/src/ui/icons.tsx` 의 `TAB_ICONS` 에 탭 아이콘을 더한다(빠지면 `web/test/screens.test.ts` 가 실패한다). 화면 내용의 CSS 는 화면 뿌리 클래스(`.scr-<id>`) 아래로 둔다(같은 문서에 여러 화면이 함께 있다). 화면의 주소·id 를 바꿀 때는 예전 주소를 `pages` 에 남긴다(알림 링크·즐겨찾기 — `settings` 가 `/platform` 을 받는 것처럼).
- 화면 앱을 고쳤으면 `web/` 에서 다시 빌드한다(서버는 다시 띄우지 않아도 된다 — 소스 실행은 요청마다 폴더의 파일을 읽는다, `http/static.ts` 의 `no-cache` + ETag). 화면 확인은 헤드리스 Playwright 스크립트로 할 수 있다(실측).
- 사이드바 폭 조절: `ui/SplitBody.tsx` 가 `.body` 에 손잡이를 넣고 `--side-w` 를 바꾼다(localStorage `da-side-<key>`, 더블클릭 = 기본). 손잡이 위치(`ui.css .splitter`)는 `.body` 의 padding 22px·gap 18px 을 전제로 하니 그 값을 바꾸면 같이 고친다.
- **알림함**(`web/src/lib/notices.ts`·`ui/TopBar.tsx`): 서버는 읽음 상태를 모른다 — 화면이 1분마다 `/api/notifications` 를 부르고, 읽음·비우기 시각은 브라우저 localStorage `da-notices`(`seen`/`cleared`/토스트 `items`)가 기억한다. `ui/toast.tsx` 의 `toast()` 는 자동으로 기록되므로 화면 코드는 할 일이 없다. **알림함 안의 링크는 패널 클릭 처리에서 직접 탭 이동**한다(전파를 막아 문서의 링크 가로채기가 못 본다 — 안 하면 바탕 문서가 통째로 새로 읽힌다).
- **플랫폼 관리 창**(`web/src/ui/Maintain.tsx`, `dialog.maint`): **SSE 를 쓰지 않고** 창이 열린 동안만 폴링한다(진행 중 2초, 저장소 상태 10초) — 브라우저 탭마다 오래 붙는 연결이 늘면 호스트당 6개 제한에 닿는다(실시간 이벤트가 이미 하나를 쓴다). 창(dialog)이 떠 있으면 토스트가 가려지므로 안내는 창 안 한 줄(`.mnote`). 알림함 항목의 link `#maintain` 은 창을 여는 신호. 답변 마크다운은 `web/src/lib/md-lite.ts`(모든 글을 먼저 이스케이프). 「재시작 적용」 뒤 다시 열린 화면 앱이 창을 다시 연다(sessionStorage `da-maint-reopen`).
- **설정 화면**(`web/src/screens/settings/` — `Settings.tsx` 가 왼쪽 구획 목록과 고른 구획, `sections.ts`(`SECTIONS`·`sectionOf`·`sectionHash`·`projectOf`·`projectHash`, 시험은 `web/test/settings.test.ts`), 카드는 `SystemCard.tsx`(실행 정보·설치 점검·구성 묶음·재시작)·`PortsCard.tsx`(연동)·`AgentCard.tsx`(모델·서브/팀 에이전트)·`ProjectsCard.tsx`(대상 프로젝트 — 칩·「GitHub에서 고르기」 `RepoDialog.tsx`, 칩의 톱니 `a.gear` 가 `projectHash` 로 그 프로젝트의 설정 칸을 연다)·`ProjectSettings.tsx`(`#s=projects&p=` 로 연 프로젝트의 개발·배포 브랜치·검사 명령 — 빈 칸으로 저장하면 지움, 개발 브랜치를 정하지 않았는데 develop·dev 가 있으면 「개발 브랜치로 쓰기」 제안(`suggestDev`), 저장이 거부되면 입력칸을 두고 지금 값만 다시 읽는다, 「닫기」는 `#s=projects`)·`AutomationCard.tsx`(「이슈 자동화」 — 설계·리뷰 확인 자동 체크 상자, 누르면 바로 저장, 검증·독립 리뷰어가 꺼진 설치는 리뷰 확인 자동이 돌지 않는다는 안내 `reviewNote`, 다시 보일 때 다시 읽는다 — 조회마다 순번, 바꾸는 동안 나간 조회의 응답은 버린다)·`SkillsCard.tsx`·`McpCard.tsx`): 3.3.0 에 「플랫폼」 탭(`/platform`)에서 이름을 바꿨다.
  - 구획은 주소 `#s=<구획>`(system·agent·projects·automation·skills·mcp, 없거나 모르는 값이면 system)이 고른다. `#` 뒤는 질의 문자열로 읽는다(`sectionOf`) — 구획 안에서 더 고른 것을 `&` 로 함께 싣는다. 대상 프로젝트 구획은 `&p=<경로>`(`projectOf`·`projectHash`)로 그 프로젝트의 설정 칸(`ProjectSettings`)을 연다, 프로젝트가 바뀌면 칸을 새로 그린다(`key`). 구획 목록은 보통 링크(`<a href="/settings#s=mcp">`)라 셸이 같은 화면의 `#` 만 바꾸고(기록을 남기지 않는다), 다른 탭에 갔다 와도 고른 구획이 남는다.
  - **한 번 연 구획은 지우지 않고 가려 둔다**(탭 셸과 같은 규칙 — 다른 구획을 보고 와도 쓰던 스킬·MCP 폼, 저장 전 모델 선택이 남는다). 처음 여는 구획은 그때 그린다(카드가 그때 서버에서 읽는다). 구획마다 `Shown` 으로 감싸 가려진 구획의 주기 조회(연동 카드 20초)가 쉬고, `SectionBox` 가 가려질 때 그 안의 열린 창(dialog)을 닫는다. 구성 묶음을 가져오면 `reload` 를 올려 그려 둔 카드가 모두 다시 읽고, MCP 서버를 바꾸면 연동 카드만 다시 읽는다(`ports` — MCP 카드는 스스로 다시 읽으니 두 번 부르지 않게). 연동 카드는 `reload` 가 그린 뒤에 바뀔 때만 다시 읽는다(처음 그릴 때는 주기 실행이 읽는다). e2e 는 `openScreen(page, '/settings#s=<구획>')` 으로 열고, 한 시험 안에서 구획을 옮길 때는 `.snav a[data-sec="<구획>"]` 을 누른다. 390px 가로 넘침 시험(TC-024)은 여섯 구획을 모두 돈다 — 구획을 더하면 `e2e/core/narrow-topbar.spec.ts` 의 `SETTINGS_SECTIONS` 에도 더한다.
  - 화면 링크로 이 탭을 가리킬 때는 구획까지 적는다(알림 링크 `/settings#s=system`, 작업 공간 창의 스킬 안내 `/settings#s=skills`).
- **에이전트 화면**(`web/src/screens/agent/` — `Agent.tsx` 가 세션 목록·고른 세션·실시간 이벤트·보기 설정, `Detail.tsx`(머리·진행 단계·모델 아바타·확인 카드·탭)·`Diff.tsx`·`Timeline.tsx`(타임라인·서브 에이전트)·`IssueList.tsx`·`NewIssue.tsx`, 순수 함수 `view.ts`·`md.ts`·`diff.ts` 는 `web/test/agent.test.ts`. 활동 로그는 리서치의 `ActivityLog` 를 함께 쓴다):
  - 주소 `#s=<세션 id>` 가 고른 세션이고, 알림 링크의 `#ref=<owner/repo#번호>` 는 목록에서 그 이슈의 세션으로 푼다(`hashSession`). 처음에는 목록을 받은 뒤 주소의 세션(목록에 없으면 대표 세션 → 맨 위, `initialSession`)을 고른다. 열어 보니 없는 세션이면 대표 세션으로 옮긴다.
  - 목록 15초 주기(`/api/agent/overview?limit=80`). 고른 세션은 목록의 상태·고친 시각이 바뀔 때만 이벤트 증분(`afterId`)으로 다시 읽고, 끝난 세션이 다시 시작됐으면 처음부터(`reloadNeed` — 서버가 앞 회차의 이벤트를 지운다). 조회는 순번으로 늦게 온 옛 응답을 버리고, 받은 이벤트가 한 번에 2,000건(서버 상한)이면 이어서 읽는다(커서가 나아갈 때만, 열 쪽까지).
  - 실시간 이벤트는 고른 세션의 것만 로그에 붙이고(조회 커서는 옮기지 않는다 — `mergeSession`·`addLiveEvent` 가 id 순으로 합친다), 상태·오류·답변이면 목록·세션을 다시 읽고 상태면 토스트. 다른 이슈 세션의 상태·안내는 목록만 다시 읽는다(몰려와도 한 번). 이슈 세션 이벤트는 세션 id 가 10억 미만이다(`ISSUE_EVENT_MAX`).
  - 대상 프로젝트는 처음 한 번 + `useRefresh(['projects'])`(실패하면 이전 목록 — T-034), 「새 이슈」 창을 열 때도 먼저 다시 읽는다. 확인 카드의 진행·피드백은 보낸 뒤 목록을 다시 읽을 때까지 막는다(연타·한글 Enter). 입력칸은 세션마다 새로.
  - 저장 키는 옛 화면과 같다: `agent.projFilter`(목록 거르기)·`agent.ilRepo`(이슈 목록에서 고른 저장소)·`agent.fz`·`agent.focus`·`da-side-agent`(목록 폭).
- **에이전트 화면의 문서·Diff**(`agent/md.ts` 의 `md`·`verifyMd`, `agent/Diff.tsx`·`diff.ts`): 서버가 주는 글(설계안·변경 요약·검증 보고·git diff)은 그대로 두고 **화면에서만** 구조를 입힌다 — 절(`#`·`##`)마다 카드(`.msec`, 「확인 필요」·「위험」·「수정 요청」은 강조), 들여쓴 목록은 중첩, `[OK]/[SKIP]/[FAIL]`·`PASS/FAIL`·첫 줄 `✅/❌` 는 배지, 「커밋 메시지」 절은 줄바꿈 그대로, 검증 보고의 리뷰어 절은 「독립 리뷰」 카드 안 소제목(`verifyMd`). 글 안의 꾸밈은 리서치의 `inline`(모든 글을 먼저 이스케이프 — 시험의 「태그·속성을 끼워 넣지 못한다」). Diff 는 파일별 `<details>` 이고 **줄은 펼칠 때 그린다**(`fileBodyHtml` 을 처음 펼칠 때 `.dfb` 에 한 번 넣는다, 전체 400줄 이하면 처음부터 펼침) — 70개 파일·3천 줄 diff 가 처음엔 파일 목록만 DOM 에 있다(첫 그림 80ms 안팎, 실측). `.dfb` 에는 React 자식을 두지 않는다 — 다시 그려도(거르기·트리·목록 주기) 넣은 줄이 남는다. 프롬프트의 출력 틀(절 제목)을 바꾸면 이 강조 규칙도 본다. 새 클래스 이름은 `ui.css` 와 겹치지 않게(`.sec` 는 이미 사이드바 제목용 — 겹쳐서 카드가 가로로 깨진 적 있음). 리서치(`web/src/screens/research/md.ts`)·플랫폼 관리(`web/src/lib/md-lite.ts`)·작업 공간(`mdDoc`)의 마크다운 변환기는 별개다.
- **Diff 문법 강조**: highlight.js 11.12.0 공식 배포본을 `static/vendor/highlight/` 에 고정(LICENSE·VERSION.md — 실행 파일 옆 THIRD_PARTY_NOTICES 에 실린다). 화면 앱에 묶지 않고 Diff 탭을 처음 열 때 `/vendor/highlight/` 에서 읽는다(`agent/highlight.ts` — 본체 다음 groovy·properties, 못 읽으면 평문). 확장자로 언어를 정하고 hunk 마다 수정 전/후 쪽을 이어 칠한 뒤 줄로 나눈다(`diff.ts` 의 `hlPrepare` → `hlFile` → `hlSplit`). 결과에 `hljs-`·`language-` span 외 태그·짝 불일치가 보이면 그 파일은 평문, 2,000줄·200,000자 초과도 평문, 색은 CSS 변수 `--hl-*`(Dark+/Light+ — 테마 전환에 다시 그리지 않는다).
- **에이전트 화면 보기 설정**(`Agent.tsx` 의 `setFz`·`toggleFocus`, `diff.ts` 의 `diffTree`): 글자 크기는 본문(`.content`)의 `--pz` 로 `.pane` 전체를 `zoom` 한다 — 그래서 **pane 안에서 `vh` 로 높이를 잡을 때는 `/ var(--pz, 1)` 로 나눈다**(안 나누면 크게 볼 때 화면을 넘는다). 집중 보기는 화면 뿌리의 `.scr-agent.focus`(Alt+W — 화면이 보일 때만)로 사이드바·스테퍼·통계를 CSS 로만 숨긴다(확인 대기 `.act.wait` 는 남김). 둘 다 localStorage(`agent.fz`·`agent.focus`). Diff 파일 트리는 파일 4개 이상일 때만, 변경된 파일만 — 저장소 전체 탐색기는 작업 공간 탭의 파일 패널 소관이다.
- **기능 사이의 넘겨주기**는 **localStorage `ws.draft`**(`{text, from, at}`) 하나로 한다: 리서치(`research/Research.tsx` 의 `toWorkspace`)·에이전트(`agent/Agent.tsx` 의 `toWorkspace` — 글은 `view.ts` 의 `workspaceDraft`)가 쓰고 `shell.go('/workspace')` 로 옮기면, 작업 공간의 `takeDraft`(`workspace/Workspace.tsx`, 해석은 `view.ts` 의 `readDraft`)가 입력칸에 넣는다(`(여기에 할 일을 적으세요)` 를 고른 채, 10분 지난 것은 버림, 보내는 것은 사용자). **같은 문서의 화면이 쓴 값에는 `storage` 이벤트가 오지 않으므로** 처음 그릴 때(목록을 받은 뒤)와 다시 보일 때(`useOnShow`) 읽는 것이 본 길이고, `storage` 이벤트는 다른 브라우저 탭이 썼을 때뿐이다. 반대 방향은 답변의 「이슈로 등록」→ `/api/issues-create`(리서치와 같은 흐름).
- **작업 공간 화면**(`web/src/screens/workspace/` — `Workspace.tsx` 가 목록·고른 대화·입력칸·배치·단축키, `FilePanel.tsx`(`useFilePanel` 상태 + 트리·보기)·`Turns.tsx`(차례)·`Asks.tsx`(확인 카드)·`WorkspaceDialog.tsx`(등록·설정·폴더 찾아보기)·`RegisterIssue.tsx`·`Finder.tsx`(Ctrl+P)·`SelAsk.tsx`(긁어서 질문)·`Pop.tsx`(별도 창), 순수 함수 `view.ts`·`md-doc.ts` 는 `web/test/workspace.test.ts`): 왼쪽 작업 공간(고른 것 아래에 대화 목록) · 오른쪽 대화 | 파일 패널.
  - SSE 없이 폴링: 진행 중이면 2초마다 그 대화만(활동 로그 증분 `afterId`), 목록 15초(`useEvery`). 대화 조회는 순번으로 늦게 온 옛 응답을 버리고, 처음부터 읽는 동안에는 증분 조회를 보내지도 받지도 않는다(`fullPending`). 답한 확인은 늦게 온 응답으로 되살아나지 않게 뺀다(`mergeConv` 의 `decided` — 보내지 못한 답(오류·`ok:false`)은 빼지 않아 다음 조회에 카드가 다시 뜬다). 처음 읽기를 마치지 못한 대화(연결 오류)는 작업 중이 아니어도 2초 주기가 다시 읽는다.
  - 주소 `#w=<작업 공간>&t=<대화>`(알림함·메신저 링크도 이 형식 — 옛 `/workspace.html#…` 는 서버가 넘긴다)는 `shell.setHash`. 처음에는 목록을 받은 뒤 주소 → `ws.sel` → 맨 위(`pickWorkspace`). 주소의 작업 공간이 목록에 없으면 목록을 새로 받아 한 번 더 보고 알린다. 주소의 대화가 최근 목록에 없어도 열어 보고, 없거나 다른 작업 공간의 것이면 알리고 새 대화로. 처음 읽는 동안 밖에서 바뀐 주소(이 화면이 쓴 것 `ownHash` 제외)는 기억했다가 처음 읽기가 끝나면 그것으로 옮긴다. 저장 키는 옛 화면과 같다(`web/src/lib/storage.ts` 의 `KEYS.ws*` — `ws.sel`·`ws.thread.<id>`·`ws.model`·`ws.side`·`ws.files`·`ws.tree`·`ws.mdmode`·`ws.file.<id>`·`ws.recent.<id>`·`ws.split(.<id>)`). 답변 마크다운은 `lib/md-lite.ts`.
  - 버튼은 바쁜 동안 막는다(보내기·확인·중단·되돌리기·저장·등록 — 연타·한글 Enter). 등록 창은 고치던 작업 공간이 목록에서 사라지면 닫고, 이슈 등록 창은 고른 프로젝트가 빠지면 첫 프로젝트로.
  - 파일 패널: 화면은 경로를 `data-*` 에 싣고 위임 클릭으로 받는다(트리 `data-dir`·`data-file`, 바뀐 파일 `data-open`·`data-turn`·`data-revert`, 미리보기의 링크 `data-open`). 열어 둔 파일은 3초마다 `ifMtime` 으로 수정 시각만 확인하고(처음부터 읽는 중이면 보내지 않는다, 읽기가 연결 오류로 실패했으면 다시 읽는다), 작업 중이면 펼친 폴더를 6초마다 다시 읽는다. 조회마다 순번(폴더는 폴더마다). 패널은 작업 공간의 폴더도 받아(`useFilePanel` 의 `root`), 같은 작업 공간의 폴더가 바뀌면(`folderMoved` — 등록 창에서 바꾼 경우) 그 폴더 기준의 기억(`ws.file.<id>`·`ws.recent.<id>`·파일 찾기 목록)을 버리고 처음부터 읽는다.
  - **문서 미리보기 `md-doc.ts` 의 `mdDoc`** 은 에이전트 화면 `md`·`md-lite` 와 별개다: 문단 줄 잇기·중첩 목록·인용·표·그림·문서 사이 링크. 수식은 글자 그대로, 구문 강조 없음. **이 함수의 결과만 `dangerouslySetInnerHTML` 로 넣는다** — 모든 글을 이스케이프하고, 만드는 속성은 `a href="http(s)://…" target rel`·`a href="#" data-open`·`img src="/api/workspaces/<id>/raw?path=…" alt`·`ol start` 뿐이다. 주소는 **원래 글자(이스케이프 전)에서** 판단해 속성에 넣기 직전에 한 번 이스케이프한다(옛 화면은 이스케이프한 글에서 뽑아 `joinPath` 가 `%22` 를 따옴표로 되돌려 속성을 끼워 넣을 수 있었다 → 이 화면에서 스크립트가 돌면 곧 작업 공간 API 로 임의 명령 실행이다). `javascript:`·`data:`·`vbscript:` 등 스킴과 `#…` 는 글만, 그림은 작업 공간 안의 png·jpg·gif·webp 만 `/raw`(svg 등은 그 파일을 여는 링크, 바깥 주소의 그림은 그림으로 읽지 않고 링크 — 문서를 여는 것만으로 바깥에 요청이 나가지 않게). 꾸밈 규칙을 바꾸면 시험의 「태그·속성을 끼워 넣지 못한다」와 e2e TC-044(`window.__pwned`)를 함께 돌린다. 끝을 떼는 일(맨 주소 끝의 문장 부호·제목의 닫는 `#`)은 `[…]+$` 같은 정규식 대신 뒤에서 세는 반복으로 한다 — 긴 줄에서 되짚기가 제곱으로 늘어 탭이 멈춘다(8만 자에 6.7초였다, 시험의 「긴 표 줄도 금방 끝난다」).
  - **배치**(클래스는 모두 화면 뿌리·본문에 — 옛 `body.*`·`#main` 은 없다): 칸을 넷(작업 목록·대화·트리·파일)으로 나누면 칸마다 좁다 → 평소에는 대화와 파일 두 칸, 나머지는 겹쳐 띄운다. `.scr-workspace.sideoff`(목록 접기, Alt+B — 머리줄 이름을 누르면 `.sidepop` 으로 같은 `.wside` 가 fixed 로 겹쳐 뜬다. 고른 작업 공간이 없으면 접지 않는다) · `.wfiles.treeopen`/`.pin`(트리 겹침/고정 — 파일을 고르거나 바깥을 누르면 닫힘) · `.wmain.files`(파일 패널, Alt+P) · `.wmain.fmax`(파일만 크게, Alt+Shift+P) · `.wmain.narrow`(본문 폭 760px 미만이면 파일을 열 때 대화를 접는다 — **화면 폭이 아니라 본문 폭 기준**이라 ResizeObserver 가 붙인다) · `--chat-w`(대화 | 파일 경계, `.wsplit` 을 끌어 %로 저장 `ws.split.<id>`). 격자 폭과 손잡이 위치가 같은 `clamp()` 식을 쓰니 한쪽을 바꾸면 같이 바꿀 것.
  - **단축키는 화면이 보이는 동안만**(`useAsleep`): Alt+B · Alt+P · Alt+Shift+P · Ctrl+P(`preventDefault` — 인쇄 창이 뜨지 않게) · Esc(파일 찾기·겹쳐 뜬 목록·트리·「이 부분 물어보기」 닫기). Mac 의 Alt 조합은 `e.key` 가 다른 글자라 `e.code` 도 본다. 가려지면 파일 찾기·겹쳐 뜬 목록을 닫는다.
  - **별도 창**(`/workspace#w=<id>&pop=1`): `main.tsx` 가 셸 대신 `Pop.tsx` 만 그린다(상단바·탭·알림함·다른 화면의 조회 없음, 토스트만). 창 사이 신호는 localStorage 의 `storage` 이벤트 — 대화 창 → 파일 창 `ws.popopen`(연 파일), 파일 창 → 대화 창 `ws.quote`(긁은 인용·경로, 대화 창이 보일 때만 받는다). 두 창은 다른 문서라 이벤트가 간다. 떼어 둔 동안(`window.open` 의 창이 살아 있는 동안) 대화 창의 파일 열기는 자기 패널을 열지 않는다. 대화 창을 새로 읽으면 창 참조를 잃어 다시 자기 패널에 연다(그때는 다시 떼면 된다). 파일 창은 대화를 스스로 조회한다(`followThread` — 돌고 있는 대화, 없으면 대화 창이 마지막으로 연 대화 `ws.thread.<id>`. 작업 중 2초·아니면 10초, 활동 로그는 받지 않는다): 작업 중이면 펼친 폴더를 다시 읽고, 끝나면 트리·연 파일을 새로 읽고, 바뀐 파일 표시를 단다. 대화 창의 `storage` 처리는 처음 한 번 걸고 부르는 함수는 ref 로 지금 그린 것을 쓴다(처음 그린 함수는 처음의 배치를 본다).
  - **파일 찾기**(Ctrl+P · 입력칸에서 낱말 첫 글자로 친 `@`): `GET …/:id/names` 를 한 번 받아 30초 기억하고 화면에서 거른다(`view.ts` 의 `qoScore`·`finderList`: 이름에 포함 > 경로에 포함 > 글자 순서만 맞음, 빈 찾기는 최근 → 바뀐 파일 → 앞쪽). 타자마다 서버를 부르지 않는다.
  - **긁어서 질문**(`SelAsk.tsx`): 파일 보기(`.fview`)·답변(`.wa .md`)에서 글을 긁으면 버튼이 뜬다. 줄 번호는 원문 보기에서만(`pre.cd` 앞부분의 줄 수 — `quoteLines`) — 미리보기·변경분은 경로만 싣는다.
- **리서치 화면**(`web/src/screens/research/` — `Research.tsx` 가 목록·고른 스레드·실시간 이벤트, `ask-state.ts` 새 질문 폼 상태(루틴 「수정」이 폼을 채우므로 화면이 갖는다), `AskForm.tsx`·`Lists.tsx`(루틴·스레드)·`Detail.tsx`(머리·결과·이어서 질문)·`ActivityLog.tsx`·`IssueDialog.tsx`·`attachments.tsx`, 순수 함수 `view.ts`·`md.ts` 는 `web/test/research.test.ts`):
  - 주소 `#r=<질의 id>` 가 고른 스레드다. 처음에는 목록을 받은 뒤 주소의 스레드(목록에 없으면 맨 위)를 고른다. 목록 15초·루틴 60초 주기, 고른 스레드는 목록의 상태·고친 시각이 바뀔 때만 이벤트 증분(`afterId`)으로 다시 읽는다. 실시간 이벤트는 고른 스레드의 것만 로그에 붙이고(상태가 바뀌면 다시 읽고 토스트), 다른 리서치의 상태 변화는 목록만 다시 읽는다.
  - 대상 프로젝트는 처음 한 번 + `useRefresh(['projects'])`(다시 보일 때·변경 신호 — 프로젝트 목록과 켜짐만, 모델·노력·검증·입력 중인 질문·첨부는 그대로, 빠진 프로젝트의 칩만 뺀다, 실패하면 이전 목록 유지 — T-034).
  - 첨부는 붙여넣기·끌어놓기·버튼(`attachments.tsx` 의 `useAttachments` — 새 질문·이어서 질문이 따로), 프로젝트 선택은 「프로젝트 추가」 드롭다운 + `번호 이름 | 브랜치 ▾ | ×` 칩(보이지 않는 선택 상자를 칩 위에 덮어 공통 선택 목록을 띄운다).
  - 저장 키는 옛 화면과 같다: `research.entries`(고른 칩)·`research.issued`(등록한 이슈 주소)·`research.fold.ask|routines`(접기)·`da-side-research`(목록 폭).
  - **문서 마크다운 `md.ts`**: 옛 `md()` 의 규칙(제목 1~4·표·코드·인용·가로줄·2단계 목록·문단 줄 잇기, 글 안의 코드·굵게·기울임·`[글](주소)`·맨 주소)을 따르되 모든 글을 먼저 이스케이프하고, 코드·링크를 자리표시로 빼 두었다가 마지막에 넣는다 — 만든 `<a href>` 안의 주소를 다시 링크로 바꾸지 않게(옛 것은 `[x](https://a/https://b)` 에서 속성이 깨졌다). 링크는 `http(s)://` 만. 꾸밈 규칙을 바꾸면 시험의 「태그·속성을 끼워 넣지 못한다」를 함께 돌린다.

## 버전

- `server/package.json` 의 `version` 한 곳(major.minor.patch) → 상태 API(`/api/system/status`) → 상단바 배터리 왼쪽 `v3.0.0`·설정 탭 시스템 카드. 릴리스 태그도 이 번호다(`v<버전>`).
- 1.x~2.x 는 Java 판, 3.0.0 부터 TypeScript 판(실행 파일 배포)이다. 3.0.0~3.1.6 은 태그·릴리스 없이 지나간 전환 중 버전이다(PR #4~#24). 첫 `v3.*` 태그는 3.2.0 에 단다.
- 올리는 기준: **major** = 기존 설치가 그대로는 안 도는 변경(설정 키·DB 스키마 비호환, 실행 방식 변경) / **minor** = 기능 추가(화면·API·설정 추가, 하위 호환) / **patch** = 버그 수정·문구·내부 정리. 사용자에게 보이는 변경을 커밋할 때 같이 올린다(문서만 고친 커밋은 그대로).

## 이 환경에서 확인된 함정 (다시 겪지 말 것)

- 봇이 보낸 글을 거르는 것은 어댑터 책임이다(`MessengerPort.receiveSelf` 규약 — 코어는 접두어로 거르지 않는다). 사용자 계정의 자기방을 쓰던 예전 메신저는 봇 메시지 접두어(`[이슈]`, `[질의]`, `[봇]` …)로 걸렀다. Telegram 은 봇이 보낸 글을 돌려주지 않고 보낸 이(`is_bot`·봇 id)로 거르므로 접두어를 보지 않는다 — 접두어로 거르면 사용자가 붙여 넣은 글까지 버린다.
- **도구 금지는 `server/src/agent/claude/tools.ts` 의 `disallowedTools` 한 곳**(T-023): 금지가 허용보다 우선이라 플랫폼 관리가 아닌 세션은 `*-tools` 설정에 curl 을 넣어도 막힌다(로컬 API 는 플랫폼 관리 세션만). 검증 리뷰어는 Edit/Write 류 금지, 모든 세션은 `.env` 읽기 금지.
- Claude Code 허용 도구의 Bash 패턴에 **URL(`http://…:8777`)을 넣으면 ':' 때문에 매칭이 깨져 거부**된다 → `Bash(curl -s -G:*)` 처럼 접두만.
- Windows 에서 Claude 의 Bash→curl **인자에 한글을 넣으면 서버가 깨진 바이트를 받는다** → 검색어는 heredoc 으로 stdin(`--data-urlencode "q@-"`). 응답의 한글은 정상.
- Claude Code WebFetch 는 localhost 를 거부하고 세션에 따라 도구 자체가 없을 수 있다 → 로컬 API 는 curl.
- MCP 설정의 `${ENV}` 는 Claude Code 가 치환한다(토큰은 설정에 쓰지 말고 환경으로 — 위 MCP 항목). Windows 에서 npx 기반 MCP 는 `cmd /c npx …` 로 감싼다.
- 로컬 API 시간을 잴 때 `localhost` 로 재면 IPv6 시도 때문에 2초가 더 붙는다(서버는 127.0.0.1 에만 붙는다) — `127.0.0.1` 로 잴 것(파일 조회 0.09초를 3.9초로 오판함).
- 디버그 출력에서 `python -I` 로 한글을 print 하면 깨져 보인다 → 바이트로 확인하거나 파일로 저장해 UTF-8 로 읽는다.
- Git Bash `curl` 로 한글 폼을 보내면 깨진다(테스트 클라이언트 문제). API 검증은 Python urllib 로.
- Claude Code 의 Bash 도구에서 heredoc 으로 Python/sed 를 돌려 **소스의 문자열 리터럴에 `\n`·`\\` 를 써 넣으면 이스케이프가 한 단계 벗겨져** 실제 개행/단일 백슬래시가 소스에 들어간다(따옴표 친 heredoc·이중 백슬래시여도 같다, 여러 번 실측). 또 **작은따옴표가 든 따옴표 친 heredoc(`<<'EOF'`)은 "unexpected EOF" 로 깨진다**(두 번 실측). 문자열 리터럴이 든 줄은 Edit/Write 도구로 넣고, 여러 파일을 스크립트로 고칠 때는 스크립트를 Write 도구로 파일에 쓴 뒤 실행한다.
- **에이전트 작업 디렉터리는 이 저장소 밖에 둔다**(`.env` 의 `ISSUE_WORK_DIR` — 기본 `work` 는 홈 기준이라 `bun run dev` 면 `server/work`, 저장소 안이다). 저장소 안에 두면 Claude Code 가 상위 디렉터리의 이 CLAUDE.md 를 대상 저장소 세션에도 읽어 들여 토큰이 들고 무관한 규칙이 섞인다(실측 후 이동, 설치 점검의 workdir 항목이 알린다). 옮길 때는 플랫폼을 내리고 → 디렉터리 이동 → 기준 clone 마다 `git worktree repair <worktree 경로…>` → `~/.claude/projects/` 의 세션 폴더 이름(경로를 `-` 로 바꾼 것)도 새 경로에 맞춰 바꾸면 기존 세션 이어 쓰기가 유지된다. 이 문서의 `work/…` 표기는 이 작업 디렉터리 기준 상대 경로다.
- Claude Code 서브 에이전트를 작업트리 격리로 띄우면 `.claude/worktrees/agent-*` 에 작업트리가 생기고 **`main` 에서 시작한다**(작업 브랜치가 아니다 — 지시에 기준 커밋을 적어 그 커밋으로 맞추게 한다). 이 폴더는 `.gitignore` 에 넣었다: 없을 때 `git add -A` 가 그 작업트리들을 저장소 안의 저장소로 커밋에 넣었다(실측). 커밋할 때는 경로를 지정해 올린다.
