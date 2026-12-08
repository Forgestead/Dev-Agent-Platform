---
paths:
  - "server/src/maintain/**"
  - "server/src/http/maintain-routes.ts"
  - "server/src/platform/running-build.ts"
  - "server/test/maintain*.test.ts"
  - "server/scripts/maintain-smoke.ts"
---

# 플랫폼 관리 (`maintain/`)

- 목적: 플랫폼 자체를 고치려고 터미널에서 Claude Code 를 켜는 일을 화면 안으로.
  `MaintainService` 가 **이 소스 저장소를 작업 디렉터리로** 수정 단계/출처 `maintain` 의 세션을 돌린다(그래서 이 CLAUDE.md 가 그 세션에도 읽힌다).
  worktree 없음 -> 한 번에 한 요청, 대화(`maintain_turn.thread_id`)마다 세션 하나를 이어 쓴다.
  이벤트 버스 공유(세션 id = 20억 + 차례 id).
  화면 API 는 `http/maintain-routes.ts`, 설정은 `config/maintain.ts`(`MAINTAIN_*`).
- **세션은 push/재시작을 하지 않는다.** 세션은 플랫폼의 자식 프로세스라 재시작하면 같이 죽고(재기동 때 진행 중 요청은 실패로 닫고 「이어서 진행해 줘」로 같은 세션
  재개 - 꺼진 채 기동해도 닫는다), 푸시는 사람이 본 뒤 올린다.
  엔진이 출처 `maintain` 이면 `git push`/로컬 API 일부(`MAINTAIN_DENIED_APIS`) 호출을 막고 사용자 MCP 를 싣지 않는다(`agent/claude/tools.ts`).
  창의 「푸시」 = `MaintainService.push()`(`git push -u origin <현재 브랜치>`, 강제 없음),
  「재시작 적용」 = `/api/system/restart`(`busy` 에 플랫폼 관리 요청 포함).
- 켜지는 조건: 소스 저장소 판별은 `.git` + `server/src/main.ts`(`maintain/maintain.ts` 의 `isSourceRepo`).
  `MAINTAIN_REPO_DIR` 가 비면 **홈과 그 위 폴더**에서 찾는다(`bun run dev` 는 `server/` 에서 돈다 - 실행 파일만 받은 설치는 꺼지고
  버튼도 숨는다, `GET /api/maintain` 의 `enabled`).
- 허용 도구는 `MAINTAIN_TOOLS`.
  기본 허용 도구에 `bun test --no-env-file --cwd server|web`,
  `bun run --no-env-file --cwd server|web typecheck|build` **여섯만** 더했다(화면 앱을 다시 빌드하면 떠 있는 플랫폼이 다음
  요청부터 새 화면을 내준다) - 세션은 저장소 루트에서 돌고, 명령 앞에 `cd` 를 붙이면 허용 규칙의 접두가 달라져 거부된다.
  **`--no-env-file` 없이 bun 을 허용하지 말 것**: Bun 은 실행한 폴더의 `.env` 를 읽어
  `bun --cwd server -e 'console.log(process.env.GITHUB_TOKEN)'` 로 토큰이 세션에 들어온다(실측, PR #10 리뷰).
  `bun run` 에 붙여도 스크립트 안에서 다시 띄운 bun 은 `.env` 를 읽는다.
  `bun --no-env-file --cwd server test` 는 시험 실행기가 아니라 package.json 의 `test` 스크립트를 돌리므로(실측,
  PR #23 검수) 시험은 실행기를 바로 부르고, 두 `test` 스크립트에도 `--no-env-file` 을 붙였다(`test/child-env.test.ts` 가 확인한다).
- **금지 목록(`MAINTAIN_DENIED_APIS`)은 명령 글자를 맞추는 것이라 완전하지 않다** - 퍼센트 인코딩(`/api/mcp%2Dservers` 를 Hono 가
  풀어 라우팅한다), `/./` 조각(curl 이 보내기 전에 정리한다), Origin 머리글 붙이기로 빠져나갈 수 있다.
  플랫폼 관리 세션은 소스를 고치고 시험을 돌리는 세션이라 원래 임의 코드를 돌릴 수 있다 - 막아야 할 것을 세션 출처로 서버에서 가리는 방법은 아직 없다.
- 프롬프트(`maintain/prompts.ts`)는 떠 있는 플랫폼 = `server/` 를 Bun 으로 실행한 것,
  확인 명령 = `server/` 는 `bun test --no-env-file --cwd server`,
  `bun run --no-env-file --cwd server typecheck`, 화면 앱은 `bun test --no-env-file --cwd web`,
  `bun run --no-env-file --cwd web typecheck` 뒤 `bun run --no-env-file --cwd web build`(떠 있는 플랫폼이 다음
  요청부터 새 화면을 내준다) 로 안내한다.
- 「재시작 적용」 판정은 `/api/maintain/status` 의 `builtAt`, `restartNeeded`(`platform/running-build.ts`):
  감시자가 있고(`DEV_AGENT_RUN_MODE=systemd` - 없으면 「재시작」이 거부되니 띄우지 않는다) 띄운 뒤 프로그램이 바뀌었는가 - 실행 파일로 돌면 그 파일의
  번호/크기/고친 시각이 띄울 때와 다른가(시각만 보면 `mv`, `cp -p` 로 넣은 옛 시각의 새 파일을 놓친다),
  소스로 돌면 `server/src` 의 코드/글로 불러오는 파일(`.ts`, `.sql`, `.template`, `.json`) 중 가장 늦게 고친 것이 띄운 뒤인가.
- 상태 조회 git 은 `GIT_OPTIONAL_LOCKS=0`(세션의 git 작업과 인덱스 잠금을 다투지 않게).
  사용자의 저장소라 이슈 에이전트의 실행 차단 설정(`HARDENING`)은 쓰지 않는다(푸시가 사용자의 훅/ssh 를 써야 한다).
- 상태를 바꾸는 API(`POST /api/maintain`, `…/:id/abort`, `/push`)는 공통 Origin 확인을 받는다 - 요청이 코드 수정 세션으로
  이어지므로 다른 사이트 페이지가 지시를 밀어 넣지 못하게.
- 스킬 단계 키 `maintain`.
  예전에 "전 단계"로 저장된 스킬은 네 단계가 명시돼 있어 플랫폼 관리 세션에는 실리지 않는다(대상 프로젝트용 지침이 섞이지 않게 - 의도된 동작).
- **지킬 동작**: 이 프로세스가 돌리지 않는 진행 중 요청과 시작 전 요청은 중단하면 바로 닫는다.
  중단한 요청의 답도 길이 상한으로 자른다.
- **시험**: `maintain`(실제 git 저장소/bare 원격).
  **`bun run maintain:smoke`**: 임시 소스 저장소(작은 git 저장소 + bare 원격)에서 실제로 돌린다 - haiku 로 고치고 커밋,
  세션의 `git push` 가 막히는지, 플랫폼 관리 단계 스킬이 실려 지켜지는지, 창의 「푸시」 버튼, 중단.
  토큰을 쓰므로 CI 에는 없다(1~3분).
  엔진의 출처 규칙/스킬 주입을 고쳤으면 돌린다.
