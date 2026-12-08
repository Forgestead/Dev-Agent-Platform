# Dev Agent - Claude 작업 가이드

**Dev Agent** 는 로컬에서 도는 에이전트 운용 플랫폼이다: GitHub 이슈 수정 에이전트 + 메신저 봇(선택,
`MessengerPort` 어댑터) + 질의/루틴 + 작업 공간 + 플랫폼 관리를 한 프로그램에 담았다.
제품 이름은 Dev Agent 하나만 쓴다(실행 파일 이름 `dev-agent`).
이 문서는 이 저장소에서 작업하는 Claude(및 사람)가 먼저 알아야 할 것만 적는다.
상세는 `README.md`, 사용자용 설치 안내는 `server/release/INSTALL.md`.

- **스택**: TypeScript, Bun, Hono, DB 는 SQLite(홈 폴더의 파일 하나),
  에이전트 엔진은 Claude Agent SDK. 목적은 설치형 제품의 품질이다: JDK/DB 서버 없이 실행 파일 하나로 설치, 빠른 기동.
  화면은 화면 앱(`web/`, React/Vite) 하나다 - 상단바/탭 전환과 여섯 화면을 한 문서에 모두 그린다(아래 화면 절).
  계획과 작업 목록은 조직 프로젝트 「Dev Agent 스택 전환」(비공개)에 있다.
- **LLM 호출**은 전부 Claude Agent SDK 로 이 PC 에 설치된 **Claude Code** 를 띄운다(구독 로그인이 기본 - 환경에
  `ANTHROPIC_API_KEY` 가 있으면 그것으로도 돈다.
  플랫폼 설정에는 API 키가 없다, `agent/claude/sdk-agent.ts`).
  코딩은 저장소 worktree 에서 세션을 만들거나 이어 쓴다(`resume`).
- **경로 표기**: 백엔드는 `server/`, 화면 앱은 `web/` 에 있다.
  이 문서에서 `static/…` 은 `server/static/…`(고정해 둔 vendor 와 화면 앱 빌드 결과 `app/`), `test/…`, `scripts/…`,
  `release/…` 은 `server/` 아래, 그 밖의 `…/….ts` 는 `server/src/` 기준이다.
  `web/…` 은 화면 앱.
  저장소 루트의 것은 `web/`, `e2e/`, `.github/`, `docs/`, `.env.example`.

**포트-어댑터 구조**: 코어는 포트만 의존한다 - `messenger/port.ts`(`MessengerPort`: 자기 대화 받기/보내기/선택 버튼만 - 방 목록/다른 방 읽기/그룹 전송 없음.
알림 유형 켜고 끄기는 코어 `messenger/messenger-service.ts`), `agent/coding-agent.ts`(`CodingAgent`).
구현체는 메신저 없음(`NO_MESSENGER_PORT`, 기본)/`messenger/telegram/`(Telegram 봇 1:1 대화)/`agent/claude/`(Agent
SDK) 에만 있고, **조립(`boot/services.ts`) 한 곳**이 `PLATFORM_MESSENGER` 값으로 고른다(코딩 에이전트 구현체는 하나뿐이라
`PLATFORM_CODING_AGENT` 는 읽지 않는다).
**기능 코드(issue/research/workspace/maintain/command/http)에서 어댑터(`agent/claude/*`,
메신저 어댑터)를 직접 가져오지 말 것.** **메신저의 사용자/메시지 id 는 어댑터가 정하는 문자열**이다(Slack `ts`, Discord snowflake 등): 코어는 같은지만 비교한다.
`receiveSelf` 는 자기 대화의 새 글을 시간순으로 돌려주고 글마다 `cursorAfter` 를 준다(코어는 커서를 해석하지 않고
`bot_setting.messenger_cursor.<provider>` 에 저장만 한다).
새 메신저/코딩 에이전트는 포트 구현 + 조립에서 고르기.
모든 포트는 `health()`(즉시 응답, 호출 없음, `platform/port-health.ts` 의 `PortHealth`,
`CallStats`)를 구현해야 하고 코딩 에이전트 포트는 토큰 없는 `selfTest()` 도 - 설정 탭 「시스템」 구획의 "연동"
카드(`http/platform-routes.ts`: `GET /api/platform`, `POST /api/platform/test?port=`)가 이를 보여 준다.
구현체 전환/자격증명은 화면에 두지 않는다(.env + 재시작).

## 한눈에

| 구성               | 위치                                                                                                               | 역할                                                                                                                                                                                                                                                                                                                                                                                                                                                |
|--------------------|--------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 메신저 명령        | `messenger/` `command/`                                                                                            | 자기 대화 새 글 수신(`command/receiver.ts`)/알림/답 전송, 첫 단어로 `이슈 …`, `질문 …`, `작업 …` 명령 분기(`command/command-router.ts`), 버튼/답장 입력(`command/choice-router.ts`). 방 목록/다른 방 읽기/그룹 전송/요약/멘션/문서 RAG 는 없다                                                                                                                                                                                                      |
| 이슈 에이전트      | `issue/`, `http/issue-routes.ts`                                                                                   | 라벨(`ai-fix`) 이슈를 분석->설계 확인->수정->검증(봇 검사+독립 리뷰, 자동 재수정)->리뷰 확인->컨벤션 브랜치(`fix/12`) 푸시->Draft PR(-> 개발 브랜치, hotfix 는 배포 브랜치). 설계/리뷰 확인은 설정으로 자동 통과 가능. PR 뒤 자동화를 켜면 일반 PR -> CI 확인(실패면 같은 세션이 고쳐 커밋을 더함) -> PR 리뷰(`/code-review`, 중요 지적이면 같은 세션이 고침) -> 병합 대기 -> 사람 병합(head SHA 확인) -> 이슈 닫기/브랜치 정리. 자기방 대화형 확인 |
| 에이전트 대시보드  | `web/src/screens/agent/`, `http/issue-routes.ts`(`/api/agent/*`, `/api/issues-merge`)                              | 스테퍼/실시간 활동 로그(SSE)/설계안/변경요약/diff/PR 탭/진행/병합/중단/피드백                                                                                                                                                                                                                                                                                                                                                                       |
| 질의(리서치)       | `research/`, `http/research-routes.ts`, `web/src/screens/research/`                                                | 「리서치」 탭/`질문 batch: …`: 대상 프로젝트 읽기 전용 worktree 에서 소스를 훑어 마크다운 문서로 답(수정/빌드 없음). 후속 질문은 같은 세션을 이어 쓴다. 이슈 작업 줄과 분리된 단일 실행 줄                                                                                                                                                                                                                                                          |
| 루틴(예약 질의)    | `routine/`, `http/routine-routes.ts`                                                                               | 요일/시각마다 같은 질문을 질의에 접수(1분 틱). 리서치 탭 "예약", 루틴 목록                                                                                                                                                                                                                                                                                                                                                                          |
| 작업 공간          | `workspace/`, `http/workspace-routes.ts`, `web/src/screens/workspace/`                                             | 「작업 공간」 탭(Alt+4): 사용자가 등록한 폴더를 작업 디렉터리로 한 Claude 세션과 대화하며 파일 수정/명령 실행(이슈/GitHub 없이 바로, 코드 저장소가 아니어도 됨). 메신저 `작업 …`                                                                                                                                                                                                                                                                    |
| 플랫폼 관리        | `maintain/`, `http/maintain-routes.ts`, `web/src/ui/Maintain.tsx`                                                  | 상단 렌치 버튼(Alt+M) 채팅 창: 이 저장소를 작업 디렉터리로 한 Claude 세션이 플랫폼 자체의 버그 확인/수정/시험/커밋/스킬 등록. 푸시/재시작은 창의 버튼                                                                                                                                                                                                                                                                                               |
| 스킬/MCP/구성 묶음 | `skill/` `mcp/` `bundle/`, `http/skill-routes.ts`, `mcp-routes.ts`, `bundle-routes.ts`, `agent-settings-routes.ts` | 설정 탭: 단계별 지침(스킬), 사용자 정의 MCP 서버, 에이전트 설정(모델/서브/팀 에이전트), 구성 내보내기/가져오기. 이슈 에이전트의 프로젝트 설정/이슈 자동화는 `http/issue-settings-routes.ts`(아래 이슈 에이전트 항목)                                                                                                                                                                                                                                |
| 알림함             | `notify/`, `http/notification-routes.ts`, `web/src/lib/notices.ts`, `web/src/ui/TopBar.tsx`                        | 상단 종 버튼(Alt+N): 화면 토스트 기록(localStorage) + 플랫폼 알림(이슈/질의/작업 공간/플랫폼 관리/시스템, `notification` 테이블)을 합쳐 보여 준다. 메신저와 독립                                                                                                                                                                                                                                                                                    |
| 사용량/연동 카드   | `usage/`, `platform/port-health.ts`, `http/usage-routes.ts`, `platform-routes.ts`                                  | 토큰 사용량 기록/구독 사용률(상단바 배터리)/한도 상태, 포트별 연동 상태                                                                                                                                                                                                                                                                                                                                                                             |
| 기동/운영          | `main.ts` `boot/` `ops/` `importer/`, `http/system-routes.ts`, `doctor-routes.ts`                                  | `.env` 틀/DB 열기/조립, 설치 점검/재시작/종료, 옛 판 데이터 이전(`--import`)                                                                                                                                                                                                                                                                                                                                                                        |
| 공통               | `http/` `platform/` `config/` `db/` `setting/`                                                                     | 접근 보호/라우트, OS/자식 프로세스, 설정 읽기, SQLite, `bot_setting`                                                                                                                                                                                                                                                                                                                                                                                |
| 화면 앱            | `web/`, `api/`(서버와 함께 쓰는 응답 타입/화면 목록), `http/screens.ts`                                            | React/Vite. 상단바/알림함/토스트/테마/플랫폼 관리 창/탭 셸, 여섯 화면(아래 줄)                                                                                                                                                                                                                                                                                                                                                                      |
| React 화면         | `web/src/screens/`(`home/`, `agent/`, `research/`, `workspace/`, `Messenger.tsx`, `settings/`)                     | 「홈」(Alt+1, 전체 현황), 「에이전트」(Alt+2, 이슈 세션 목록/진행 단계/확인/활동 로그/문서/Diff), 「리서치」(Alt+3, 새 질문/루틴/스레드/결과/실시간 활동 로그), 「작업 공간」(Alt+4, 등록한 폴더의 대화/확인 카드/파일 패널/되돌리기), 「메신저」(Alt+5, 연결 상태/알림 유형 켜기/끄기/명령 안내), 「설정」(Alt+6, 구획 시스템(설치 점검/구성 묶음/재시작/연동)/에이전트/대상 프로젝트/스킬/MCP)                                                    |

## Git 작업 규칙 (이 저장소)

이 저장소 자체를 고칠 때의 규칙은 `.claude/skills/git-workflow/SKILL.md` 에 있다.

## 버전

- `server/package.json` 의 `version` 한 곳(major.minor.patch) -> 상태 API(`/api/system/status`) -> 상단바
  배터리 왼쪽 `v3.0.0`/설정 탭 시스템 카드.
  릴리스 태그도 이 번호다(`v<버전>`).
- 1.x~2.x 는 Java 판, 3.0.0 부터 TypeScript 판(실행 파일 배포)이다.
  3.0.0~3.1.6 은 태그/릴리스 없이 지나간 전환 중 버전이다(PR #4~#24).
  첫 `v3.*` 태그는 3.2.0 에 단다.
- 올리는 기준: **major** = 기존 설치가 그대로는 안 도는 변경(설정 키/DB 스키마 비호환,
  실행 방식 변경) / **minor** = 기능 추가(화면/API/설정 추가, 하위 호환) / **patch** = 버그 수정/문구/내부 정리.
  사용자에게 보이는 변경을 커밋할 때 같이 올린다(문서만 고친 커밋은 그대로).

## 이 환경에서 확인된 함정 (다시 겪지 말 것)

- 봇이 보낸 글을 거르는 것은 어댑터 책임이다(`MessengerPort.receiveSelf` 규약 - 코어는 접두어로 거르지 않는다).
  사용자 계정의 자기방을 쓰던 예전 메신저는 봇 메시지 접두어(`[이슈]`, `[질의]`, `[봇]` …)로 걸렀다.
  Telegram 은 봇이 보낸 글을 돌려주지 않고 보낸 이(`is_bot`/봇 id)로 거르므로 접두어를 보지 않는다 - 접두어로 거르면 사용자가 붙여 넣은 글까지 버린다.
- **도구 금지는 `server/src/agent/claude/tools.ts` 의 `disallowedTools` 한 곳**(T-023): 금지가 허용보다 우선이라 플랫폼
  관리가 아닌 세션은 `*-tools` 설정에 curl 을 넣어도 막힌다(로컬 API 는 플랫폼 관리 세션만).
  검증 리뷰어는 Edit/Write 류 금지, 모든 세션은 `.env` 읽기 금지.
- Claude Code 허용 도구의 Bash 패턴에 **URL(`http://…:8777`)을 넣으면 ':' 때문에 매칭이 깨져 거부**된다 -> `Bash(curl -s -G:*)` 처럼 접두만.
- Windows 에서 Claude 의 Bash->curl **인자에 한글을 넣으면 서버가 깨진 바이트를 받는다** -> 검색어는 heredoc 으로 stdin(`--data-urlencode "q@-"`).
  응답의 한글은 정상.
- Claude Code WebFetch 는 localhost 를 거부하고 세션에 따라 도구 자체가 없을 수 있다 -> 로컬 API 는 curl.
- MCP 설정의 `${ENV}` 는 Claude Code 가 치환한다(토큰은 설정에 쓰지 말고 환경으로 - 위 MCP 항목).
  Windows 에서 npx 기반 MCP 는 `cmd /c npx …` 로 감싼다.
- 로컬 API 시간을 잴 때 `localhost` 로 재면 IPv6 시도 때문에 2초가 더 붙는다(서버는 127.0.0.1 에만 붙는다) - `127.0.0.1` 로 잴 것(파일
  조회 0.09초를 3.9초로 오판함).
- 디버그 출력에서 `python -I` 로 한글을 print 하면 깨져 보인다 -> 바이트로 확인하거나 파일로 저장해 UTF-8 로 읽는다.
- Git Bash `curl` 로 한글 폼을 보내면 깨진다(테스트 클라이언트 문제).
  API 검증은 Python urllib 로.
- Claude Code 의 Bash 도구에서 heredoc 으로 Python/sed 를 돌려 **소스의 문자열 리터럴에 `\n`,
  `\\` 를 써 넣으면 이스케이프가 한 단계 벗겨져** 실제 개행/단일 백슬래시가 소스에 들어간다(따옴표 친 heredoc/이중 백슬래시여도 같다, 여러 번 실측).
  또 **작은따옴표가 든 따옴표 친 heredoc(`<<'EOF'`)은 "unexpected EOF" 로 깨진다**(두 번 실측).
  문자열 리터럴이 든 줄은 Edit/Write 도구로 넣고, 여러 파일을 스크립트로 고칠 때는 스크립트를 Write 도구로 파일에 쓴 뒤 실행한다.
- **에이전트 작업 디렉터리는 이 저장소 밖에 둔다**(`.env` 의 `ISSUE_WORK_DIR` - 기본 `work` 는 홈 기준이라 `bun run dev` 면 `server/work`, 저장소 안이다).
  저장소 안에 두면 Claude Code 가 상위 디렉터리의 이 CLAUDE.md 를 대상 저장소 세션에도 읽어 들여 토큰이 들고 무관한 규칙이 섞인다(실측 후 이동, 설치 점검의 workdir 항목이 알린다).
  옮길 때는 플랫폼을 내리고 -> 디렉터리 이동 -> 기준 clone 마다 `git worktree repair <worktree 경로…>` ->
  `~/.claude/projects/` 의 세션 폴더 이름(경로를 `-` 로 바꾼 것)도 새 경로에 맞춰 바꾸면 기존 세션 이어 쓰기가 유지된다.
  이 문서의 `work/…` 표기는 이 작업 디렉터리 기준 상대 경로다.
- **Claude Code `/code-review` 를 SDK 로 부를 때**(2.1.337 실측 - 위 엔진 절의 PR 리뷰 항목): 인자는
  `<수준> <merge-base 전체 SHA>...HEAD` 다(SHA 하나만 주면 그 커밋 자체를 리뷰한다).
  medium 은 `git diff origin/HEAD...HEAD` 도 돌려서, 기준이 개발 브랜치면 **범위 밖 파일의 지적이 섞인다**(low 는 준 범위만 읽는다).
  격리는 `settingSources: []` 여야 한다 - `['user']` 만 줘도 사용자 설정의 allow 규칙이 `dontAsk` 에서 통해 허용 목록에 없는 `git add -A` 가 돌았다.
  허용 목록은 Read/Grep/Glob + 읽기 전용 git 으로 두고 넓히지 않는다(`cat`, `ls`, `wc`, `… | sort | uniq -c` 는 허용 없이도 읽기 전용으로 통과한다.
  `Bash(sort:*)`, `Bash(git branch:*)` 를 더하면 `sort -o 파일`, `git branch -m` 이 열린다).
  `high` 는 쓰지 않는다(diff 명령이 거부되자 범위 diff 를 읽지 않고 파일 내용으로 리뷰했다).
  `Read` 는 이름으로 허용하면 작업트리 밖(홈)도 읽는다 - 리뷰 세션은 홈의 비밀 자리를 `Read(~/…)` 로 따로 금지한다(권한 규칙의 `~/` 는 홈 기준,
  `//` 는 파일 시스템 루트 기준).
- Claude Code 서브 에이전트를 작업트리 격리로 띄우면 `.claude/worktrees/agent-*` 에 작업트리가 생기고 **`main` 에서 시작한다**(작업
  브랜치가 아니다 - 지시에 기준 커밋을 적어 그 커밋으로 맞추게 한다).
  이 폴더는 `.gitignore` 에 넣었다: 없을 때 `git add -A` 가 그 작업트리들을 저장소 안의 저장소로 커밋에 넣었다(실측).
  커밋할 때는 경로를 지정해 올린다.
