---
paths:
  - "server/src/workspace/**"
  - "server/src/http/workspace-routes.ts"
  - "server/test/workspace-*.ts"
  - "server/test/support/workspace-harness.ts"
  - "server/scripts/workspace-smoke.ts"
---

# 작업 공간 (`workspace/`)

- 목적: 이슈로 등록할 만큼은 아닌 수정/인프라 확인/논문/문서/실험 폴더 작업을 **바로 소통하며** 처리(터미널/VSCode 의 Claude Code 를 켜던 일).
  GitHub 이슈를 쓰지 않는 사용자도 일을 시작할 수 있는 길이다.
  대화 = 세션 하나를 이어 쓴다.
- 구성: `service.ts`(`WorkspaceService` - 등록/접수/실행/확인 후 실행/중단/되돌리기/메신저 명령/조회) +
  `store.ts`(`workspace`, `workspace_turn`), `workspace.ts`(상태/경로 확인 `checkPath`/메신저 글 해석/화면용 모양
  `turnView`), `approvals.ts`(확인 대기열), `files.ts`(폴더 보기/스냅샷/변경분, 모든 경로는 `resolveInside`),
  `checkpoints.ts`(요청별 되돌리기 지점), `prompts.ts`.
  화면 API 는 `http/workspace-routes.ts`.
  설정은 `config/workspace.ts`(`WORKSPACE_*`).
- 작업 공간 = 등록한 폴더 하나(`workspace` 테이블), worktree 없음 -> **같은 작업 공간은 한 번에 한 요청**(`findActiveIn`),
  다른 작업 공간끼리는 `WORKSPACE_CONCURRENCY`(기본 2)까지(`WorkQueue.submitFor(작업 공간 id)`).
  `checkPath` 가 절대 경로/실제 디렉터리만 받고 드라이브 루트/사용자 홈 자체는 거부한다.
  이벤트 버스만 이슈 에이전트와 함께 쓴다(세션 id = `EVENT_BASE` 30억 + 차례 id).
  되돌리기 지점은 작업 디렉터리(`ISSUE_WORK_DIR`) 아래 `workspace-ckpt/`.
- **실행 방식은 작업 공간의 `mode` 둘 중 하나다**(`MODES`): `bypass` = 「바로 실행」(묻지 않고 전부 - 되돌리기 어려운 일/push 는 프롬프트로
  "요청받았을 때만") / `ask` = 「확인 후 실행」.
  옛 판의 read/edit/full 은 데이터 이전이 바꾼다(`VALUE_CHANGES`).
- **「확인 후 실행」의 구조**: 차례마다 엔진에 `Permission {mode:'ask', decide}` 를 넘기고,
  엔진이 도구마다 `decide` -> `#askUser` -> `WorkspaceApprovals.wait` 로 화면(또는 메신저)의 답을 기다린다 -> 화면이 대화의
  `pending` 을 카드로 띄우고 `POST /api/workspaces/approvals/:id`(allow/remember/message - 거부 사유가 세션에 그대로 전달된다).
  답이 없으면 40분 뒤 거부(`ASK_WAIT_MS`).
  묻지 않을 도구는 `READ_TOOLS`(Read/Grep/Glob/LS) - 엔진의 훅 덕에 읽기 전용 셸 명령(`ls`)도 묻는다(smoke 실측).
  확인 id 는 2^52 아래 무작위 수(16자리) - `http/params.ts` 의 `pathId` 가 안전한 정수까지 받는다.
- **「확인 후 실행」이 스스로 뚫리지 않게 지킬 것**: ① ask 세션에는 묻지 않고 도는 셸이 하나도 없어야 한다(있으면 세션이 로컬 API 로 자기 확인을 허용한다) -
  묻지 않는 도구는 `READ_TOOLS` 뿐이고 웹 접근도 확인을 거친다.
  curl 은 금지 목록으로도 막힌다.
  ② 허용/거부 API 와 되돌리기 API 는 `fromPage`(Origin 없는 호출 = 세션이 돌리는 명령은 받지 않는다) + 확인 id 는 무작위.
  MCP 도구도 ask 세션에서는 허용 목록에 넣지 않는다(`agent/claude/tools.ts` 의 `allowList` - 넣으면 DB 쓰기 같은 MCP 호출이 묻지 않고 돈다).
  플랫폼 관리 세션은 작업 공간 API 전체(`api/workspaces`)를 curl 로 부르지 못한다(`MAINTAIN_DENIED_APIS` - Origin 을 붙여 화면인
  척할 수 있고, 등록 수정으로 확인 후 -> 바로 실행/MCP 추가도 된다.
  작업 중인지는 `/api/system/status` 의 busy).
  ③ 한 차례에 동시에 기다리는 확인은 4건까지(`MAX_PENDING_PER_TURN`).
- MCP/스킬: MCP 는 **작업 공간에서 고른 서버만** 싣는다(`workspace.mcp_servers` 쉼표 이름 -> `workspace.ts` 의 `mcpList`.
  옛 판에서 온 행은 `mcp_servers` 가 NULL 이라 `ops_mcp` 가 켜져 있으면 등록된 서버 전부, 아니면 없음).
  스킬은 단계 키 `workspace` 인 것 + 작업 공간마다 고른 것(fix 단계용 대상 프로젝트 지침이 논문 폴더 세션에 섞이지 않게).
  선택지는 조립에서 `WorkspaceCatalog`(`McpService.choices`, `serverNames`, 스킬 목록 - `auto` = 적용 단계가 `workspace`)로 끼운다.
  이것이 null 이면(시험) 고를 것이 없고, 저장해도 기존 선택을 그대로 둔다.
  금지 목록(curl/wget/`.env` 읽기)은 「바로 실행」이어도 그대로 걸린다(세션이 로컬 API 를 부르거나 비밀을 읽지 못하게).
- 폴더 찾아보기(`GET /api/workspaces/browse`): 브라우저는 폴더의 절대 경로를 알려 주지 않으므로(`showDirectoryPicker`) 서버가 이 PC
  의 폴더를 한 단계씩 보여 준다(하위 폴더 이름만, 숨김 제외).
  시작 위치 `WORKSPACE_BASE_DIR` -> 홈.
  네이티브 폴더 창은 쓰지 않는다(서비스로 뜬 앱은 화면이 없을 수 있고 원격에서는 뜻이 없다).
- 파일 조회(읽기 전용 GET): `…/:id/tree?dir=`(한 단계, `.git` 숨김), `/file?path=&ifMtime=`(글 1.5MB 까지,
  그림/바이너리/큰 파일은 표시만), `/raw?path=`(png/jpg/gif/webp 만 - **svg 는 스크립트를 담을 수 있어 그림으로 내보내지 않는다**),
  `/diff?path=`(`git diff HEAD`), `/names`(파일 찾기용 전체 경로 2만 개까지).
  모든 경로는 `files.ts` 의 `resolveInside` 를 거친다(.., 절대 경로, 바깥을 가리키는 링크 거부) - 새 조회를 추가할 때도 반드시.
- 이번 차례에 바뀐 파일(`workspace_turn.changed`, 줄마다 `A|M|D 경로`): **git 이 아니라 실행 전후 폴더 스냅샷 비교**다(`files.ts`
  의 `snapshot`/`changes` - git 저장소가 아닌 논문 폴더/셸로 바꾼 파일도 잡으려고).
  의존성/빌드 폴더(`SNAPSHOT_SKIP`)는 보지 않고 파일 3만 개를 넘으면 생략(null).
- **Windows 에서는 git 실행이 건당 1초를 넘기도 한다**(실측) -> 변경분 조회는 git 을 한 번만 부르고(`git diff HEAD` 실패 = 저장소 아님/커밋
  없음), 화면은 「변경분」을 눌렀을 때만 부른다.
  주기 갱신에 git 을 넣지 말 것.
- **요청별 되돌리기**(`checkpoints.ts` 의 `WorkspaceCheckpoints`): 작업 디렉터리 `workspace-ckpt/<작업 공간 id>/` 에 폴더
  사본(`mirror/`)을 두고 요청 직전에 달라진 파일만 맞춘 뒤(`sync` - 통째로 다시 뜨지 않는다),
  끝나면 바뀐 파일의 요청 전 내용(사본에서 옮김)과 요청 후 내용을 `t<차례 id>/before|after` 로 떼어 둔다(`capture`,
  `manifest` = 잘리지 않은 변경 목록, 작업 공간마다 최근 30건 `KEEP_TURNS`).
  되돌리기(`revert`)는 **그 요청이 남긴 상태 그대로인 파일만** 건드린다(지금 내용 = after 일 때만 before 로) - 이후의 다른 요청/손 편집을 덮어쓰지
  않으려는 것이니 이 조건을 느슨하게 하지 말 것.
  대상 밖: 파일 8천 개/300MB 초과 폴더(지점 없음), 2MB 초과 파일(건너뜀), 폴더 밖 부작용.
  차례의 `checkpoint`(조회 때 채움)/`reverted_at`.
  되돌린 뒤 같은 대화의 다음 요청 앞에 "되돌렸다"는 참고를 붙인다(`#revertedSince` - 세션은 모르므로).
  되돌려 놓은 파일은 지금 시각을 단다(옛 수정 시각이면 make 같은 도구가 다시 빌드하지 않는다).
  작업 공간의 폴더를 바꾸면 그 작업 공간의 지점을 모두 버린다(`drop`).
  요청별 변경분은 `files.ts` 의 `fileDiff`(`git diff --no-index` - 저장소 불필요) - **머리줄에 보관 폴더의 절대 경로가 들어 있어 첫 `@@` 부터만 내보낸다**.
- **메신저 명령**(`command/command-router.ts` -> `WorkspaceService.messengerCommand`): 자기 대화
  `작업 <작업 공간>: <요청>`(마지막 대화에 이어서), `새작업 …`, `작업 상태|허용|거부 <이유>|중단|목록`(Telegram 메뉴 `/work`, `/work_new`).
  명령의 답은 `[작업]` 접두어로 항상 보낸다(알림이 아니다).
  `작업 허용|거부` 는 **메신저로 시킨 차례(origin=messenger)의 확인에만** 답한다(`WorkspaceApprovals.oldestIn` - 화면에서 시작한
  요청의 확인을 메신저가 대신 허용하지 않게).
  명령 낱말(허용/거부/중단/상태/목록)로 시작하는 요청은 `작업 <이름>: …` 로 보내야 한다(이름이 없으면 명령으로 읽힌다).
  메신저로 들어온 차례는 끝나면 답 앞부분(1,800자)과 화면 주소를, 「확인 후 실행」의 확인 요청은 건마다 자기방으로 보낸다(조립이 `WorkspaceChannel` 에
  `workspaceChannel`(유형 `workspace`)을 끼운다 - 메신저 탭에서 끌 수 있다).
  이름은 정확히 -> 유일한 앞부분 -> 유일한 포함 순으로 찾고, 둘에 걸리면 고르지 않는다(엉뚱한 폴더에서 일하지 않게).
- 구성 묶음에는 넣지 않았다(경로가 PC 마다 다르다).
  아직 없는 것: 화면에서 직접 편집, 수식 렌더링/구문 강조, 긴 실험의 백그라운드 실행, 자주 쓰는 요청 저장, 루틴으로 예약 실행.
- **지킬 동작**(PR #9 리뷰 등에서 고친 것):
  - 중단 재시도 루프가 없다 - 엔진이 `run` 을 부르는 즉시 세션을 등록하므로, 중단 확인과 `run` 사이에 `await` 가 없으면 중단이 빠지지 않는다.
  - 실패를 가를 때 중단을 사용량 한도/시간 초과보다 먼저 본다.
  - 폴더 스냅샷은 비동기(3만 개 stat 동안 서버가 멈추지 않게), 되돌리기 지점의 맞춤/떼어 두기/되돌리기/지우기는 작업 공간마다 차례로 돈다.
  - 폴더/변경분의 git 은 `cleanEnv` + 실행 차단 설정(`HARDENING`, `DIFF_SAFE`)으로 돌린다.
  - 꺼진 채 기동해도 진행 중이던 차례를 실패로 닫는다.
    이 프로세스가 돌리지 않는 진행 중 차례는 중단하면 바로 닫는다.
    빈자리를 기다리며 줄 서 있는 요청을 중단하면 바로 닫는다(NEW 로 남아 그 작업 공간을 막지 않게).
  - 되돌리기/지점 지우기가 도는 동안 같은 작업 공간의 새 요청/다른 되돌리기/저장/해제를 받지 않는다(`#fileWork`).
  - 되돌리기가 쓸 자리를 **실제 경로**로 확인한다(가장 가까운 있는 상위 폴더의 링크를 푼다) - 글자로만 비교하면 세션이 하위 폴더를 바깥 폴더 링크로 바꿔 둔 경우 되돌리기가 작업 공간 밖에 파일을 쓴다.
    되돌릴 자리의 깨진 링크는 지우고 일반 파일로 되살린다.
  - 떼어 두기는 D -> M -> A, 되돌리기는 A -> M -> D 순서로 처리한다 - 다른 순서로는 대소문자를 가리지 않는 파일 시스템(macOS/Windows)에서
    대소문자만 바꾼 이름(`a.md` -> `A.md`)의 옛 내용을 잃고, 폴더가 파일로 바뀐 차례는 떼어 두기가 실패한다(순서를 바꾸면 그 시험이 실패한다).
  - 되돌리기 사본을 맞추다 읽지 못한 파일(다른 프로그램이 잠근 문서 등)은 그 파일만 사본에서 뺀다(사본 전체를 지우면 매 요청이 폴더 전체를 다시 복사하고 지점이 끝내 생기지 않는다).
  - 확인 창의 경로 줄이기는 Windows/macOS 에서만 대소문자를 무시한다(Linux 에서 대소문자만 다른 바깥 폴더가 안쪽 경로로 보이지 않게).
  - 「되돌렸다」 참고의 기준 시각은 실제로 시작한 차례의 끝난 시각이다(시작 전에 끝난 차례를 넣으면 그 앞의 되돌리기 참고가 빠진다).
  - 중단한 차례의 답도 `WORKSPACE_MAX_ANSWER_CHARS` 에서 자른다.
  - 요청에서 상한(2MB) 넘게 커진 파일은 「이후에 다시 바뀜」이 아니라 「큰 파일이라 보관하지 않음」으로 건너뛴다.
- **시험**: `test/support/workspace-harness.ts` 의 `workspaceHarness()`(저장소/이벤트/알림함/확인 대기열/되돌리기 지점/폴더는 진짜, 에이전트만 가짜).
  `workspace-service`, `workspace`, `workspace-files`, `workspace-checkpoints` 시험.
- **`bun run workspace:smoke`**: 임시 폴더 둘(바로 실행/확인 후 실행)을 등록해 HTTP API 로 실제로 돌린다(파일 고치기, 같은 세션 잇기,
  차례 변경분, 되돌리기 - 화면 밖 요청 거부 포함, 확인 허용/거부, 중단) - 조립/HTTP API/Claude Code(haiku)는 진짜, 가짜는 없다.
  토큰을 쓰므로 CI 에는 없다(1~3분).
  `--serve` 로 끝난 뒤 작업 공간 화면을 볼 수 있다.
