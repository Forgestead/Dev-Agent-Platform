---
paths:
  - "server/src/research/**"
  - "server/src/routine/**"
  - "server/src/http/research-routes.ts"
  - "server/src/http/routine-routes.ts"
  - "server/test/research-*.ts"
  - "server/test/routine.test.ts"
  - "server/test/support/research-harness.ts"
  - "server/scripts/research-smoke.ts"
---

# 질의/루틴 (`research/`, `routine/`)

- 구성: `research/service.ts`(`ResearchService` - 접수/실행/2차 검증/중단/첨부 정리/조회) +
  `job-store.ts`(`research_job`), `job.ts`(상태/화면용 모양 `jobView`), `attachments.ts`(첨부 이미지),
  `prompts.ts`, `texts.ts`(순수 함수), `scheduler.ts`(주기 작업).
  루틴은 `routine/routine.ts`(순수 함수 `isDue`, `nextRun`, `normalize`), `routine-store.ts`, `routine-service.ts`.
  화면 API 는 `http/research-routes.ts`, `http/routine-routes.ts`(고정 경로 `options`, `branches`,
  `attach` 를 `/api/research/:id` 보다 먼저 건다).
  설정은 `config/research.ts`(`RESEARCH_*`).
- 이슈 에이전트의 GitHub 연결/`GitRunner.prepareReference`(읽기 전용 worktree)/대상 프로젝트(`IssueProjects`)/이벤트 버스(세션
  id = `EVENT_BASE` 10억 + 질의 id, 대시보드 SSE 와 같다)를 함께 쓴다(조립은 `boot/services.ts`).
  켜지는 조건은 `RESEARCH_ENABLED` 와 `ISSUE_ENABLED` 둘 다.
- 실행은 한 번에 하나(`kick()` 이 Promise 줄에 잇는다).
  첫 질문은 새 세션, 후속 질문(`research_job.root_id`)은 같은 세션을 이어 쓴다.
  첨부는 작업 디렉터리(`ISSUE_WORK_DIR`) 아래 `research-attach/`.
- **브랜치 선택**: `research_job.projects` 항목은 `owner/repo` 또는 `owner/repo@branch`(첫 `@` 기준, `texts.ts` 의 `splitEntry`).
  접수 때 `normalizeProjects` 가 브랜치 존재를 확인하고 기본 브랜치는 표기를 생략한다.
  같은 프로젝트의 다른 브랜치를 함께 넣을 수 있다(worktree 가 브랜치별 `work/<grp__repo>__ref/<branch>`).
  화면은 `GET /api/research/branches?project=`(기본 브랜치를 맨 앞에, 100개까지)로 선택지를 채운다.
  화면에서 프로젝트 항목을 표시할 때 `/` 로 자르면 브랜치의 `/` 때문에 깨지니 `shortEntry` 를 쓴다.
- **2차 검증**(`#verifyAndRevise`, 기본 켜짐 `RESEARCH_VERIFY`, 질의마다 `verify` 파라미터): 독립 검증자(새 세션, 테스트 모델,
  `prompts.ts` 의 `verifierPrompt`)가 수치 재계산/누락/과잉/근거 표본 확인 후 `## 판정 PASS|FAIL`(`parseVerdict`).
  FAIL 이면 `## 문제` 를 작성 세션에 돌려 1회 수정.
  결과 `verify_state`(PASS/FIXED/FAIL/SKIPPED)/`verify_md`.
  검증 실행이 실패해도 원 문서는 살린다.
- **이슈 초안**: `research_job.kind`(`doc` 기본 / `issue`, 항목마다 따로 - 후속 질문이 물려받지 않음).
  `issue` 면 `issueDraftPrompt` 가 출력 틀만 이슈 본문(`# 제목` + 배경/현재 동작/요구 사항/수정 방향/확인 방법/참고)으로 바꾸고,
  검증 지적 반영은 `reviseIssuePrompt`(본문에 검증 메모가 섞이지 않게).
  화면 「이슈로 등록」은 첫 `# ` 줄을 제목으로 잘라 `/api/issues-create` 로 보낸다 - **자동 등록은 하지 않는다**(사람이 확인).
  등록 여부는 서버가 모른다(localStorage `research.issued`).
  루틴/메신저 접수는 `doc` 고정.
- **이미지 첨부**(`attachments.ts` 의 `ResearchAttachments`): 화면이 `POST /api/research/attach`(본문 = 파일
  바이트)로 올리면 `research-attach/tmp/<uuid>.<확장자>` 에 받아 두고,
  접수 때 `attachments`(임시 이름 쉼표 구분)를 받아 `research-attach/<질의 id>/<순번>.<확장자>` 로 옮긴다(`research_job.attachments`).
  모델에는 **절대 경로를 프롬프트에 적어 Read 도구로 열게** 한다(`promptNote`, 실측 OK - 코딩 에이전트 포트에 이미지 입력을 따로 두지 않았다).
  형식은 내용 앞머리로 판별(png/jpg/gif/webp, 10MB/6장), 이름은 서버가 정한다(올린 쪽 이름/경로 불신).
  항목마다 따로라 후속 질문이 물려받지 않고, 루틴/메신저 접수에는 없다.
- 메신저: `ResearchChannel` 에 조립이 `researchChannel`(유형 `research`)을 끼우고, `질문 …` 명령은 명령 라우터가 `submitFromMessenger` 로 넘긴다.
  메신저로 접수한 질문은 끝나면 자기방 `[질의]` 알림.
  알림함 기록(`research` 종류)은 메신저와 무관하게 남는다.
- 주기 작업(`research/scheduler.ts`): 질의 대기열 1분(사용량 한도가 풀리면 다시 시작), 첨부 정리 기동 3분 뒤/6시간마다, 루틴 기동 45초 뒤/1분마다.
- **루틴**: `routine.ts` 의 `isDue` - 오늘이 대상 요일 && 예약 시각 지남 && 그 시각 이후 실행/수정된 적 없음(수정 시각을 보는 이유: 오후에 만든
  09:00 루틴이 바로 돌지 않게).
  놓친 실행은 같은 날 안에 켜지면 한 번 따라잡고, 날이 바뀌면 건너뛴다.
  루틴 시각은 **이 PC 의 시간대**로 읽는다.
- **지킬 동작**(PR #8 리뷰 등에서 고친 것):
  - 실행 중에 사용량 한도에 닿으면 질의를 NEW 로 되돌린 뒤 실행 줄을 멈추고 주기 작업이 다시 시작한다(곧바로 다음을 집으면 한도 기록이 늦을 때 같은 질의를 되풀이할 수 있다).
  - 중단하면 2차 검증 세션도 끝내고, 지적 반영 세션을 띄우지 않는다.
  - 현황의 `running` 은 검증 중에도 나온다(검증자 세션의 모델).
  - 첨부 올리기는 알려 준 크기가 10MB 를 넘으면 본문을 읽기 전에 거른다.
  - 첨부를 옮기지 못하면 방금 넣은 질의를 지운다(오류를 돌려준 뒤 질의가 첨부 없이 돌지 않게).
  - 꺼진 채 기동해도 실행 중이던 질의를 실패로 닫고, 이 프로세스가 돌리지 않는 RUNNING 질의는 중단하면 바로 닫는다.
  - 이어 쓸 세션이 없는 후속 질문(첫 질문이 저장소 준비 실패 등으로 Claude 에 닿지 못했다)은 새 세션으로 처음부터 묻고 첫 질문에 그 세션을 적는다(판별은 포트의
    `isSessionMissing`).
  - 루틴의 예약 실행이 접수에 실패하면 알림함에 남긴다.
- **시험**: `test/support/research-harness.ts` 의 `researchHarness()`(질의 저장소/이벤트/알림함/대상 프로젝트/첨부는 진짜,
  GitHub/git/에이전트만 가짜 - 이슈의 `FakeGitHub`, `FakeGit`, `FakeAgent` 를 함께 쓴다).
  `research-service`, `research-texts`, `routine` 시험.
  루틴 시험은 시각을 `new Date(연, 월, 일, …)`(이 PC 의 시간대)로 만들어 어느 시간대에서도 같게 돈다.
- **`bun run research:smoke`**: 임시 폴더에서 질의를 실제로 돌린다(첫 질문 + 2차 검증, 후속 질문의 세션 이어 쓰기, 다른 브랜치,
  `.md` 내려받기, 루틴 즉시 실행) - 조립/HTTP API/git/Claude Code(haiku)는 진짜, GitHub API 와 원격 저장소(bare)만 가짜다.
  토큰을 쓰므로 CI 에는 없다(2~5분).
  `--serve` 로 끝난 뒤 리서치 화면을 볼 수 있다.
  질의 흐름(서비스/프롬프트/조립)을 고쳤으면 돌린다.
