---
paths:
  - "server/src/agent/**"
  - "server/src/platform/credential-block.ts"
  - "server/src/platform/process-tree.ts"
  - "server/test/agent-*.ts"
  - "server/test/credential-block.test.ts"
  - "server/test/fixtures/review/**"
  - "server/test/support/engine-harness.ts"
  - "server/scripts/engine-smoke.ts"
---

# 에이전트 엔진 (Claude Agent SDK)

- 코어는 포트 `agent/coding-agent.ts`(`CodingAgent`: `run`, `kill`, `runInfo`, `health`, `selfTest`,
  PR 리뷰의 `review`, `reviewSupport`)만 의존한다.
  구현체는 `agent/claude/` 에만 있다 - `sdk-agent.ts`(`ClaudeSdkAgent`, provider `claude-agent-sdk`),
  `tools.ts`(도구 허용/금지/권한 방식), `stream.ts`(메시지 -> 활동 이벤트/결과), `session-env.ts`(세션 환경), `locator.ts`,
  `probe.ts`(Claude Code 찾기/버전 확인), PR 리뷰의 `review.ts`(차례 잇기)/`review-detect.ts`(온전히 돌았는지
  가리기)/`review-parse.ts`(원문 풀기)/`review-prompts.ts`.
  기능 코드에서 `agent/claude/*` 를 직접 가져오지 말 것.
- Claude Code 경로는 박아 두지 않는다: `CLAUDE_EXE_COMMAND` 를 비우면 `locator.ts` 의 `locateClaude` 가 PATH ->
  (Windows) npm 전역 설치 위치 / (그 외) Homebrew/`/usr/local/bin`, `~/.claude/local` -> `~/.local/bin` 순서로 찾는다.
- **SDK 버전은 `package.json` 에 정확한 번호로 고정한다**(`0.3.N` <-> Claude Code `2.1.N`, `expectedClaudeCodeVersion`).
  올릴 때는 `bun run engine:smoke` 를 돌린다 - 아래 계약은 공식 문서에 없고 0.3.336 에서 실측한 것이다.
- **권한 방식**(`tools.ts` 의 `permissionMode`): 「바로 실행」 = `bypassPermissions` / 「확인 후 실행」 = `default` +
  아래의 확인 구조 / 수정 단계(FIX)/플랫폼 관리 = `acceptEdits` / **읽기 전용 단계(분석/검증/질의/PR 리뷰) = `dontAsk`**.
  `dontAsk` 는 허용 목록 밖의 것을 전부 거부한다(읽기 전용 셸 명령과 `Bash(git log:*)` 같은 허용 규칙은 그대로 돈다).
  `acceptEdits` 면 편집 도구를 금지해도 `touch`, `rm` 같은 파일 명령이 돈다(실측) - 읽기 전용 단계를 `acceptEdits` 로 돌리지 말 것.
- **「확인 후 실행」의 구조**: `Permission` 이 `{mode:'ask', decide}` 면 엔진이 `decide(도구 이름, 입력, {signal, toolUseId})` 를 불러 답을 기다린다.
  묻지 않을 도구는 요청의 `allowedTools` 중 이름만 있는 것(`askFreeNames`)이다.
  구현은 PreToolUse 훅이 `permissionDecision: 'ask'` 를 돌려주고 `canUseTool` 이 `decide` 를 부르는 두 겹이다 -
  **`canUseTool` 만으로는 읽기 전용 셸 명령(`ls`, `cat`, `git status`)이 묻지 않고 돈다**(실측).
  SDK 의 `allowedTools` 는 비워 둔다(이름을 넣으면 그 도구는 콜백을 건너뛴다 - 경고 `CLAUDE_SDK_CAN_USE_TOOL_SHADOWED`).
  금지 목록은 확인보다 먼저 적용된다.
  세션 안에서만 도는 도구(`tools.ts` 의 `ASK_INTERNAL_TOOLS` - 할 일 목록/도구 찾기/서브 에이전트)는 훅이 손대지 않아 묻지 않는다 - 여기 없는
  도구는 모르는 도구까지 전부 묻으니, Claude Code 에 내부 도구가 새로 생겨 확인 창이 뜨면 이 목록에 더한다.
  답을 기다리는 동안은 무응답 상한을 세지 않는다(`stream.waiting`, 전체 상한은 그대로 센다).
- **도구 금지는 `tools.ts` 의 `disallowedTools` 한 곳**(금지가 허용보다 우선한다 - 아래 함정 절): 모든 세션 `PowerShell`(Bash 권한
  패턴을 우회한다)/`.env` 읽기 금지, 수정 단계/플랫폼 관리가 아니면 편집 도구 금지(검증 리뷰어 포함),
  플랫폼 관리는 `git push`/로컬 API 일부(`MAINTAIN_DENIED_APIS`) 금지, 그 밖의 세션은 `curl`, `wget` 금지,
  서브 에이전트를 끄면 `Agent`, `Task`, `Workflow`, 팀 에이전트를 끄면 `SendMessage`, `TeamCreate`, `TeamDelete`,
  그리고 플랫폼 세션에 쓸 일이 없는 도구(`OUT_OF_SCOPE_TOOLS` - 예약/원격 실행/알림/게시/worktree 이동/`AskUserQuestion`)는 항상 금지.
  PR 리뷰(REVIEW)는 여기에 `WebFetch`, `WebSearch`, `Bash(gh:*)`, `Bash(git push|fetch|pull:*)`,
  `git diff --no-index`/홈의 흔한 비밀 자리의 `Read`(`REVIEW_DENIED` - 아래 PR 리뷰의 격리)를 더 금지하고, 서브/팀 에이전트 도구는 **설정 토글과 무관하게** 금지한다.
  Claude Code 에 새 도구가 생기면 이 목록을 본다.
- **실패의 모양(실측)**: 오류로 끝나면 SDK 가 result 메시지를 준 **다음에 예외를 던진다** -> result 가 있으면 그 예외는 무시한다.
  없는 세션을 이으면 result `error_during_execution` +
  `errors: ["No conversation found with session ID: …"]` - 부르는 쪽이 알아보도록
  `AgentError("claude(agent) 실패 (exit=1): No conversation found …")` 로 바꾼다(판별은 `isSessionMissing`).
  이미 있는 세션 id 로 새로 시작하면 result 없이 exit 1(stderr `Session ID … is already in use`).
  모델을 쓸 수 없으면 `assistant.error: 'model_not_found'` + `is_error` result - 같은 세션을 `resume` 으로 opus 에
  다시 돌린다(세션 파일이 이미 만들어져 있어 같은 id 로 새로 시작할 수 없다).
- **사용량 한도**: `rate_limit_event` 의 `status: 'rejected'`(리셋 시각 `resetsAt` 은 초 단위),
  `assistant.error: 'rate_limit'`, 한도 안내 문구(`usage/limit-text.ts` 의 `isLimitText`) 중 하나를 보고 결과가 오류/빈
  글/0턴이면 `UsageLimitError`.
  잘못 읽지 않게: 추가 사용량으로 계속 쓰는 중(`isUsingOverage`)의 거부는 한도가 아니고, 거부 뒤에 허용 이벤트가 오면 풀고,
  안내 문구는 **실행의 마지막 글일 때만** 본다(대상 코드를 설명하다 나온 문구 뒤로 실행이 이어지면 푼다),
  서브 에이전트 안의 글/모델 오류(`parent_tool_use_id` 가 있는 메시지)는 본 실행의 신호로 보지 않는다.
  추가 사용량 중의 이벤트 모양은 SDK 타입 선언을 보고 넣은 것이고 실측하지 못했다.
  리셋 시각을 모르면 30분 뒤로 본다.
  문구의 시각은 이 PC 의 시간대로 읽는다.
  한도 정보는 `UsageLog.plan()` 에 남는다 - 사용량 화면이 구독 사용률로 쓴다(아래 사용량 항목).
- **중단과 상한**: `kill()` 은 먼저 `interrupt` 를 보내고(토큰 수가 든 result 가 온다) 5초 안에 끝나지 않으면 프로세스 트리를 죽인다.
  전체 상한/무응답 상한은 바로 죽인다.
  **프로세스 그룹째 죽이는 것으로는 도구가 띄운 명령에 닿지 않는다**(Claude Code 가 다른 그룹에 띄운다,
  실측: 그룹에 SIGKILL 을 보내도 `ping` 이 남았다) -> `platform/process-tree.ts` 가 부모 번호를 따라 자손을 찾는다.
  유닉스는 부모가 죽으면 자손의 부모 번호가 바뀌므로 **죽이기 전에** 목록을 뜬다.
  Windows 는 반대로 부모가 죽어도 부모 번호가 남고 pid 를 다시 쓰므로, 만들어진 시각(`CreationDate`)을 함께 읽어 부모보다(끝난 세션이면 띄운 시각보다)
  먼저 만들어진 프로세스는 자손으로 보지 않는다 - 빼면 무관한 프로세스를 죽일 수 있다.
  목록 조회에는 상한(10초)이 있다.
  **결과(result)를 받은 뒤에는 상한을 세지 않는다**: 프로세스가 늦게 끝나도 결과와 토큰 기록을 살리고, 30초 안에 끝나지 않으면 정리만 한다.
  사용자가 중단한 실행과 사용량 한도는 연동의 실패로 세지 않는다.
- **시스템 프롬프트**는 `systemPrompt: {type:'preset', preset:'claude_code', append, snapshot:false}` 로 넘긴다(파일/명령행 인자가 아니다).
  `snapshot:false` 여야 이어 쓴 세션이 새 덧붙임(단계 안내/스킬)을 쓴다(실측).
  스킬 안내와 MCP 구성은 `ClaudeAgentDeps.skillNote`, `mcpFor` 로 받는다(조립에서 `SkillService.promptNote`,
  `McpService.forSession` 을 넘긴다 - 아래 스킬/MCP 항목).
  Claude Code 의 네이티브 스킬/슬래시 명령은 끈다(`disable-slash-commands`) - 예외는 `/code-review` 를 부르는 PR 리뷰 차례 하나다(아래 PR 리뷰 항목).
  **사용자 MCP 는 판정을 내는 세션(검증 리뷰어 VERIFY/PR 리뷰 REVIEW)과 플랫폼 관리 세션에는 싣지 않는다**(`mcpFor` 를 부르지 않는다 - 허용 목록/환경/안내에도 안 들어간다.
  판정이 바깥 서버의 답에 흔들리지 않게, 3.6.0).
- **세션 환경**은 `cleanEnv()` 위에 `session-env.ts` 가 얹는다(`DEV_AGENT_PORT`, Gradle 데몬 끄기,
  Bash 도구 상한 - 실행 상한에 맞춰 10~50분, 팀 기능 끄기).
  SDK 는 `env` 를 주지 않으면 `process.env` 를 통째로 넘기니 반드시 준다.
- **자격 차단**(`platform/credential-block.ts` 의 `blockCredentials`): 이슈 에이전트/질의 세션과 봇의 검증
  명령(`VerifyService` - 빌드/`node --check`/프로젝트 검사 명령)이 사용자의 git/gh 인증을 **실수로** 쓰지 않게 하는 환경이다(세션이 고친
  빌드 스크립트를 봇이 돌린다).
  - 얹는 값(`credentialBlock`): 빈 `credential.helper`, `core.askPass`(`GIT_CONFIG_COUNT=2`),
    `GIT_TERMINAL_PROMPT=0`, `GIT_SSH_COMMAND=false`, 빈 임시 `GH_CONFIG_DIR`(`emptyGhConfigDir`).
  - 지우는 변수(대소문자 무시): 물려받은 `GIT_ASKPASS`, `SSH_ASKPASS`,
    `GIT_CONFIG_KEY_n`/`VALUE_n`/`PARAMETERS`(git 은 터미널 묻기를 꺼도 askpass 는 부른다 - VS Code 터미널에서 띄우면
    GitHub 로그인을 주는 askpass 를 물려받는다), ssh-agent(`SSH_AUTH_SOCK`, `SSH_AGENT_PID`), gh 토큰(`GH_TOKEN`,
    `GH_ENTERPRISE_TOKEN`, `GITHUB_ENTERPRISE_TOKEN`).
  - 세션 환경에서는 MCP 값을 얹은 **뒤 마지막에** 건다 - MCP 의 `${GH_TOKEN}` 으로 토큰이 이슈/질의 세션에 되살아나지 않게.
  - gh 토큰은 앱 비밀(`SECRET_KEYS`)이 아니다 - 사용자의 것이라 작업 공간/플랫폼 관리 세션(차단을 걸지 않는다,
    고르는 곳은 `sdk-agent.ts` 의 `blockCredentials:` 인자)과 플랫폼 관리의 「푸시」는 그대로 쓴다.
    봇의 git(`GitRunner`)은 영향이 없다.
  - 그래서 `GH_TOKEN`/ssh-agent 가 있어야 하는 빌드는 검증 단계에서 실패한다(검사 명령을 그런 것 없이 도는 것으로 정한다).
  - **보안 경계가 아니다** - 사고 막기다.
    같은 사용자로 도는 프로세스는 돌아갈 수 있다: `~/.netrc`(git 의 https 가 스스로 읽는다), `git -c credential.helper=…`,
    키체인 도우미를 직접 부르거나 `~/.config/gh` 를 직접 읽기, 코드 안에서 환경변수를 다시 넣기.
    그래서 자동 병합(3.7.0)은 이 차단을 믿지 않고 「봇이 하지 않은 병합」을 찾아내는 쪽으로 지킨다(`unexpected` - 모드 on 이면 그 저장소를 멈춘다,
    아래 이슈 에이전트의 「자동 병합」).
  - 시험: 값과 실제 git(`git credential fill` - 세션 환경, 검증 명령 안)은 `test/credential-block.test.ts`,
    세션 출처별은 `agent-engine`, `agent-port`.
- 사용자의 Claude Code 설정(`~/.claude` 의 훅/플러그인)이 플랫폼 세션에도 실린다(`settingSources` 기본값).
  줄일지는 아직 정하지 않았다.
  **PR 리뷰 세션만 싣지 않는다**(`settingSources: []` - 아래).
- **PR 리뷰(REVIEW 단계, 3.6.0)** - 포트 `review(ReviewRequest)`, `reviewSupport()`.
  계약은 공식 문서에 없고 Claude Code 2.1.337(SDK 0.3.336)에서 실측한 것이라,
  **Claude Code 를 올리면 `bun run engine:smoke review` 를 돌린다**.
  - **차례**(`review.ts` 의 `runReview`): 주 차례 = `/code-review`(`reviewSupport()` 가 false 면 처음부터 **내장 리뷰어** `builtin`.
    돌렸는데 온전하지 않게 끝나면 - init 에 `Skill` 도구/`code-review` 명령이 없든,
    범위 diff 를 읽지 못했든 - 한도 신호가 없는 한 같은 호출 안에서 내장 리뷰어로 한 번 더,
    새 세션) -> 규칙이 있고 주 차례가 온전했으면 **맞춤 규칙 차례** `rules`(새 세션, `SkillService.reviewRules()` 의 글에만 비추어 본다).
    차례마다 `ReviewPass{engine, ran, why, raw, findings, capped, denials, toolErrors}`(`denials` = 권한
    거부 - 거부 기록 `system/permission_denied`/result 의 `permission_denials` 가 있거나 결과 글에 `denied` 가 든 것,
    `toolErrors` = 그 밖에 실패한 도구 호출(돌았다가 실패한 명령), 3.7.1. 실측 2.1.337: `Read(~/…)` 규칙 거부는
    `system/permission_denied` 없이 result 의 `permission_denials` 와 결과 글
    `File is in a directory that is denied by your permission settings.` 에만 남는다 - 포크 안의 규칙 거부가 바깥
    result 에 오는지는 재지 않아 글로도 알아본다(`review-detect.ts` 의 `DENIED_TEXT`, 닫힌 쪽)).
    온전하지 않게 끝난 것은 예외가 아니라 `ran=false`(다시 시킬지는 부르는 쪽이 정한다).
  - **부르는 길은 `Skill` 도구**: 바깥 세션에
    「Skill 도구로 `code-review` 를 args `<수준> <merge-base 전체 SHA>...HEAD` 로 한 번 부르고 그 출력만 답하라」(`review-prompts.ts`).
    원문은 그 결과 메시지의 `tool_use_result.result`(포크 실행의 출력)에서 읽는다 - 바깥 세션의 마지막 답은 원문을 줄여 옮기기도 한다(실측: `(none)` 을 빼고 산문만 답함).
    프롬프트를 `/code-review …` 로 주면 CLI 가 결과를 사람용 목록으로 바꿔 원문 형식이 사라진다.
  - **격리**(`sdk-agent.ts` 의 `#reviewIsolation` - REVIEW 단계의 모든 세션): `settingSources: []`(사용자/프로젝트의
    settings.json/훅/플러그인 스킬/CLAUDE.md 자동 읽기 없음 - 구독 로그인과 내장 명령은 그대로),
    `settings: { autoMemoryEnabled: false }`(작업트리는 기준 저장소의 메모리 폴더를 함께 쓴다), MCP/스킬 안내 없음,
    허용 목록은 요청과 무관하게 `REVIEW_TOOLS`(Read/Grep/Glob + 읽기 전용 git 일곱)뿐, 팀 기능 환경값 0, 자격 차단.
    리뷰 세션에만 더 금지하는 것(`tools.ts` 의 `REVIEW_DENIED`): 웹/`gh`/원격 git,
    `git diff --no-index`(저장소와 무관한 두 파일을 견준다), 홈의 흔한 비밀 자리의 `Read`(`REVIEW_SECRET_READS` -
    `~/.ssh/**`, `~/.config/gh/**`, `~/.git-credentials`, `~/.netrc`, `~/.aws/**`,
    `~/.claude/.credentials.json`, `~/.npmrc`, `~/.docker/config.json`).
    2.1.337 실측: `Read(~/…)` 금지는 Read/Grep 과 셸의 `cat` 에 걸린다.
    작업트리 밖 경로의 셸 읽기(`cat`, `git diff --no-index`)는 금지 없이도 `dontAsk` 가 거부하지만 **`Read`, `Grep`,
    `Glob` 도구는 작업트리 밖도 읽는다**(아래 남는 위험).
    `/code-review` 차례만 `skills: ['code-review']` 로 `Skill` 도구를 켜고(`--disable-slash-commands` 가 있으면
    `Skill` 도구가 없다), 내장/규칙 차례는 다른 단계처럼 슬래시 명령을 끈다.
    모델은 설정의 리뷰 모델(정하지 않았으면 테스트 모델 - `agent_review_model`, `agent_review_effort`),
    상한은 차례마다 리뷰어 상한(`ISSUE_VERIFY_REVIEWER_TIMEOUT_MS`).
    `settingSources: []` 는 사용자 settings.json 의 `env`,
    `apiKeyHelper`/프록시 설정도 싣지 않는다 - 인증/백엔드를 그 파일로 잡은 설치는 다른 단계는 도는데 리뷰 세션만 인증 오류로 끝날 수 있다(판정 없음으로 사람에게 간다).
    그런 값은 OS 환경변수로 준다.
    설치 점검의 PR 리뷰 항목은 명령 목록만 물어 이것을 잡지 못한다.
  - **온전히 돌았는가**(`review-detect.ts` - 순수 함수, 고정 자료 `test/fixtures/review/*.json` 은 실제 스트림을 줄인 것):
    `/code-review` 차례는 ① init 에 `Skill` 도구/`code-review` 명령 ② 최상위 `Skill(code-review)` 호출이 정확히 하나이고
    인자가 그대로 ③ 그 결과가 오류가 아닌 포크 결과(`success`, `commandName`,
    `status:'forked'`/글 `result` - 오류면 `tool_use_result` 가 객체가 아니라 글이다) ④ 그 호출에 묶인
    `task_started`(프롬프트가 ``Review target: `<base>...HEAD` `` 로 시작)와 `task_notification(completed)` ⑤
    **포크 안에서 이 범위의 diff 를 실제로 읽었다**(`readRangeDiff`) ⑥ 원문이 읽힌다 - 가 모두 맞아야 `ran=true`.
    내장/규칙 차례는 오류 없는 결과 + ⑤(최상위) + ⑥. 실패한 첫 조건이 `why`(사람에게 보이는 한 줄).
  - **범위 diff 의 증거**(`readRangeDiff`): 결과에 `diff --git ` 줄이 있는 Bash 호출 중 (a) 한 토막이 기준 SHA(전체 또는 앞
    12자 이상)를 담은 `git diff` 전문이거나 (b) 기준을 담은 `--stat` 결과(`N files changed`)가 있고 다른 토막/호출이
    `git diff <ref>...HEAD` 전문을 읽었다.
    (b) 는 실측 때문이다 - medium 이 `git diff main...HEAD; git diff <base>...HEAD --stat` 로 읽기도 한다(medium 6번 중 1번).
    (b) 의 `<ref>` 는 이름 있는 참조(`main`, `origin/HEAD`, `origin/develop` …)여야 한다(`fromNamedRef`) -
    `HEAD~1...HEAD`, `HEAD^..HEAD`, `ORIG_HEAD`/다른 SHA/셸 변수에서 시작한 diff 는 이 PR 의 뒤쪽 커밋만 보여 인정하지
    않는다(16진 글자만으로 된 7자 이상의 브랜치 이름도 SHA 와 가를 수 없어 받지 않는다).
    **완독 여부는 보지 않는다**: `git diff <base>...HEAD -- one.js`(한 파일만)도, 넘친 출력의 미리보기만 본 것도 「읽었다」로 친다.
    같은 호출의 다른 토막이 낸 `diff --git` 줄도 범위 토막의 증거로 센다(`git diff <base>...HEAD -- src; git show HEAD~3`
    에서 앞 토막이 비어도 참 - 드문 꼴).
    참이 아닌 것: 통계만 읽음, `origin/HEAD` 가 `fatal` 로 끝나고 통계만 나옴, diff 명령이 거부돼 파일 내용만 읽음,
    시험 파일을 빼고 읽은 빈 diff(low 는 시험 파일을 뺀다 - 시험 파일만 바뀐 범위는 low 로 온전히 돌 수 없다),
    큰 출력의 미리보기(`<persisted-output>`)는 그 줄이 보이면 참.
  - **원문 풀기**(`review-parse.ts`): low = 줄마다 `path:line — important|pre_existing|nit — 설명`/없으면
    `(none)`, medium/내장/규칙 = `json` 코드 블록 안의 배열(`file`, `line`, `summary`, `failure_scenario`,
    `severity`)/없으면 `[]`(앞 산문은 버린다).
    절대 경로는 작업트리의 두 표기(원래/링크를 푼 것) 기준 상대 경로로, 밖의 경로는 그대로.
    JSON 지적의 `file` 에 줄이 붙어 오면(`stats.js:10`, `stats.js:10-14`) 파서가 경로와 줄로 나눈다(`splitLocation` - `line` 칸이 있으면 그 값이 먼저).
    diff 머리의 `a/`, `b/` 와 앞의 `/` 는 파서가 떼지 않는다 - 범위 목록과 맞추는 것은 판정(`judgeReview`)이다.
    **항목 하나라도 읽지 못하면(모르는 심각도/파일 없음) 전체가 null** - 조용히 버린 항목이 important 였으면 판정이 통과로 뒤집힌다.
    `capped` = 출력 상한에 닿음(`/code-review` low 4/medium 10, 내장/규칙 10).
  - **오류 규약**: 주 차례의 실행 상한 `AgentTimeoutError`, 한도 신호를 봤고 주 차례가 온전하지 않으면 `UsageLimitError`.
    **규칙 차례의 상한/엔진 오류/한도는 던지지 않는다** - 그 차례만 `ran=false`(`why` 에 까닭 한 줄)로 돌려 온전했던 주 차례의 결과를 살린다(한도는 적어 둔다, 중단은 던진다).
    **리뷰 차례의 한도 판정**: 구조화된 신호(`rate_limit_event` 거부/`assistant.error: 'rate_limit'`)는 그대로 넘기고,
    글이 한도 문구와 닮았다는 것(`isLimitText`)은 `run()` 처럼 답 없이 끝났을 때(오류/빈 글/0턴)만 한도로 본다 - 리뷰의 답은 대상 코드를 설명하는
    글이라 한도 문구를 다루는 코드를 리뷰하면 그 문구를 인용한다(인용한 `resets 2:20pm` 을 리셋 시각으로 읽어 전체 작업이 멈췄다).
    `kill(요청의 sessionId)` 로 끊겼으면 `AgentError`(남은 차례를 시작하지 않는다 - 요청의 id 하나가 모든 차례에 닿고 `runInfo` 도 그
    id 로 본다, 대체/규칙 세션의 id 는 엔진이 만든다).
    리뷰 모델을 쓸 수 없으면 opus 로 **새 세션**에서 다시 돌린다(리뷰는 세션을 이어 쓰지 않는다).
  - **토큰**: 리뷰 차례는 result 의 `modelUsage` 합으로 센다(`stream.ts` 의 `withModelUsage`) - `usage` 는 본 실행의
    호출만 세서(SDK 문서) 포크 안의 일이 빠진다(실측: 출력 258 대 984).
    다른 단계는 지금도 `usage` 만 센다(서브 에이전트의 토큰이 빠진다 - 알려진 차이).
    사용량 기록의 단계는 `REVIEW`, 차례마다 한 줄.
  - **`reviewSupport()`**: 입력을 보내지 않는 세션(리뷰와 같은 옵션/환경)에 `supportedCommands()` 만 묻고 끊는다 -
    `code-review` 가 `builtin: true` 로 있으면 true(이름만 같은 사용자/플러그인 명령은 세지 않는다).
    토큰 없음(실측 1.1초), 상한 15초.
    **true 만** 프로세스 동안 기억한다.
    false/null 은 부를 때마다 다시 묻는다(리뷰 한 번/설치 점검 한 번에 1초 안팎) - false 를 기억하면 Claude Code 를 올려도 플랫폼을 다시 띄울 때까지 내장 리뷰어만 돈다.
    모르면(null) `review` 는 돌려 보고 가리고, 기억한 true 뒤에 명령이 사라진 경우도 `review` 가 init 을 보고 내장 리뷰어로 대신한다.
  - **알려진 흔들림**(실측): 포크가 고르는 명령은 돌 때마다 다르다.
    권한에 걸리는 꼴 - 괄호로 묶은 `(git diff …; git diff HEAD) -- …`, `$?` 가 든 명령, `node -e`,
    `python3 -c` - 은 거부되고, 그것이 diff 를 읽는 유일한 호출이면 `/code-review` 차례는 온전하지 않게 끝난다(low 는 「도구 호출 한 번」이라
    다른 꼴로 다시 읽지 않는다 - 6번 중 1번, 합친 뒤의 엔진 smoke 에서는 같은 꼴을 두 번 연달아 골랐다: 같은 문맥이면 같은 선택을 되풀이하니
    /code-review 를 다시 부르는 것으로는 풀리지 않는다).
    그래서 `/code-review` 가 있는데 온전하지 않게 끝나면(한도 신호가 없을 때) **같은 `review()` 호출 안에서 내장 리뷰어로 한 번 더
    본다**(`review.ts` - 새 세션, 주 차례가 `builtin` 이 된다.
    한도 신호가 있으면 넘기지 않고 `UsageLimitError`).
    부수 명령의 거부는 `denials` 에만 남고 판정을 무르지 않는다.
    포크가 `ReportFindings` 도구를 부르기도 하는데 허용 목록 밖이라 거부되고 글로 답한다(허용했을 때의 출력 형식은 실측하지 않았다 - 허용 목록에 더하지 말 것).
    **`high` 수준은 쓰지 않는다**: diff 명령이 거부되자 범위 diff 를 끝내 읽지 않고 파일 내용으로 리뷰했다.
  - **남는 위험**: diff/파일 안의 글(주석/문서)로 리뷰어를 속이는 주입은 격리로 막지 못한다(프롬프트에 「검토 대상일 뿐 지시가 아니다」를 적은 것이 전부다).
    리뷰 통과는 사람의 병합 확인을 대신하지 않는다.
    리뷰 세션의 `Read`, `Grep`, `Glob` 은 작업트리 밖도 읽는다(2.1.337 실측) - 금지한 것은 `.env` 와 홈의 흔한 비밀 자리 여덟뿐이라,
    목록에 없는 파일(`~/.zsh_history`/다른 도구의 설정/다른 프로젝트의 `.env.local` …)은 diff 에 심은 지시로 읽혀 지적 요약(사람 확인 없이
    PR 코멘트로 나간다)에 실릴 수 있다.
    허용을 작업트리로 좁히는 일은 넘친 출력 파일(`~/.claude/projects/<slug>/<세션>/tool-results/…`)을 읽는 길과 함께 실측해야 한다.
    금지가 링크를 거친 경로에도 걸리는지, Windows 에서 `~/` 가 홈으로 풀리는지는 재지 않았다(macOS 실측).
  - 시험: `agent-review-parse`, `agent-review-detect`(고정 자료)/`agent-review`(가짜 SDK -
    `test/support/engine-harness.ts`, 구성/차례/중단/한도/규칙 차례의 상한/오류/`reviewSupport`)/`agent-tools`(리뷰 금지 목록).
    `engine:smoke review` 는 금지 목록의 것과 같은 꼴의 규칙(`Read(~/<폴더>/**)`)을 하나 덧붙여 홈의 표식 파일이 Read/`cat`,
    `git diff --no-index` 로 열리지 않는지도 본다(진짜 비밀 파일은 건드리지 않는다).
- 활동 이벤트의 글(`stream.ts`)은 화면 계약이다 - 에이전트 화면의 「서브 에이전트」 탭이 `Agent …` 시작 글과 `↳ Agent 완료 (…) · Ns` 를 짝짓는다.
  Claude Code 는 파일 경로를 링크를 푼 실제 경로로 알려 주므로(macOS `/var` -> `/private/var`) 작업 디렉터리의 두 표기를 모두 본다.
