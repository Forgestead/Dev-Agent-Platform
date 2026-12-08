---
paths:
  - "server/src/issue/**"
  - "server/src/http/issue-routes.ts"
  - "server/src/http/issue-settings-routes.ts"
  - "server/test/issue-*.ts"
  - "server/test/project-settings.test.ts"
  - "server/test/support/issue-harness.ts"
  - "server/scripts/issue-smoke.ts"
---

# 이슈 에이전트 (`issue/`)

- 흐름: NEW -> ANALYZING -> DESIGN_WAIT -> FIXING -> **VERIFYING** -> REVIEW_WAIT -> PUSHING -> DONE.
  선분석: NEW -> PREPARING -> READY(앞 건 종료 후 제시).
  PR 뒤 자동화를 켠 세션(아래 「PR 뒤 자동화」): PUSHING -> **CI_WAIT** <-> **PR_FIXING** -> **MERGE_WAIT** ->
  **MERGING** -> DONE, CI 가 통과하면 CI_WAIT -> **PR_REVIEWING**(PR 리뷰,
  3.6.0 - 아래 「PR 리뷰」) -> MERGE_WAIT 또는 PR_FIXING(리뷰 지적 수정).
  동시 처리 칸은 CI_WAIT/MERGE_WAIT 만 쥐지 않는다(`session.ts` 의 `holdsSlot` - PR_REVIEWING/PR_FIXING/MERGING 은 쥔다).
  상태 묶음: `WAITING` = DESIGN_WAIT/REVIEW_WAIT/MERGE_WAIT, `PR_STATES` = PR 뒤 다섯,
  `PR_POLL_STATES` = MERGING 을 뺀 넷(확인 주기가 읽고 PR 작업트리를 쓰는 상태 - `#prWorktree`).
- 구성: 상태 기계 `agent-service.ts`(`IssueAgentService` - 상태/전이/문구/대화 처리) + 협력 객체 `work-queue.ts`(작업 줄),
  `session-store.ts`(`issue_session`), `session.ts`(상태 묶음/판정), `event-bus.ts`(활동 로그/구독),
  `github-client.ts`, `git-runner.ts`, `projects.ts`(대상 프로젝트), `references.ts`(참고 저장소),
  `prompts.ts`, `notifier.ts`(자기방/알림함), `verify.ts`(검사 명령/리뷰어 프롬프트/판정), `automation.ts`(이슈 자동화 설정),
  `ci.ts`(순수 함수: PR 상태 GraphQL 질의/응답 풀기/rollup 판정/워크플로 판정/CI 기록 `CiDetail`),
  `texts.ts`(순수 함수: 답변 해석/작업 유형/커밋 제목/절 추출/병합 대기 까닭과 알림 글/리뷰의 경로 판정과 PR 코멘트에 싣는 글),
  `review.ts`(순수 함수: 리뷰 판정 `judgeReview`/같은 지적 판별 `sameFinding`/PR 코멘트 글),
  `review-store.ts`(`pr_review`), `merge-gate.ts`(순수 함수: 자동 병합 관문 판정 `judgeGate`/위험 경로
  `normalizeRiskPattern`/범위 모양 `parseRangeShape`/관문 까닭과 알림 줄), `stats.ts`(이슈 자동화 통계 - 읽기 전용 질의),
  `scheduler.ts`(스캔/확인 재촉/PR 확인).
  새 순수 함수는 `texts.ts` 에, 상태 전이는 서비스에 둔다.
  화면 API 는 `http/issue-routes.ts`, 조립은 `boot/services.ts`.
- **겹침을 다루는 규칙**: DB 연산(`bun:sqlite`)은 동기라 `await` 없는 구간은 끼어들 수 없다.
  겹침은 `await`(git/GitHub/에이전트/검사) 뒤에만 생긴다 -> **`await` 뒤에는 세션을 다시 읽거나 조건부 쓰기(`claimState`,
  `updateIf`, `restartIfFinished`)로 쓴다.** 작업 줄은 `WorkQueue` 다(`submitFor(세션 id)` = 같은 세션은 순서대로/다른
  세션은 `ISSUE_CONCURRENCY`(기본 2)까지 - `{ slot: false }` 면 같은 세션 순서만 지키고 칸을 기다리지 않는다,
  `submitSerial('issue-prefetch')` = 선분석 한 줄, `submitSerial('pr-local-check')` = CI 없는 PR 의 로컬 검사 한
  줄, `submit` = 바로).
- **git 은 저장소마다 차례로**: `GitRunner` 가 기준 clone 을 건드리는 작업(`prepare`, `prepareReference`, `cleanup`,
  `referenceChanges`, `resetReference`, `commitAndPush`, PR 단계의 `prepareFromBranch`,
  `commitFollowUp`, `pushFollowUp`, `syncToRemote`, `fetchBase`, `checkTree`,
  `rangeShape`)을 기준 clone 경로를 열쇠로 하나씩 돌린다(`#serial`) - 이슈 세션 여럿과 질의가 같은 clone 을 쓴다.
  처음 준비가 겹치면 clone 이 같은 폴더에 두 번 돌아 실패했다(실측).
  차례를 지키는 메서드 안에서 다른 차례 메서드를 부르지 말 것(같은 열쇠면 서로 기다려 멈춘다 - 안에서는 `#cleanup`, `#commitAndPush` 같은 잠금 없는 쪽을 부른다).
  남은 것: 질의가 참고 worktree 를 읽는 동안 같은 저장소/브랜치의 이슈 참고 준비가 그 worktree 를 새 커밋으로 옮길 수 있다(읽는 중의 파일이 바뀐다 - 차례는 git 명령 단위다).
- 메모리에만 있는 것(다시 띄우면 사라진다): 확인 대기 세대(`#waitGenerations` - 피드백 처리 뒤 같은 대기 상태로 돌아왔을 때 그 전에 접수된 「진행」을
  버린다), 중단 요청 표시, 한도로 멈춘 세션의 자동 재개 목록(`#limitPaused`), 재촉 시각,
  PR 확인 시각(`#lastPrCheck` - 다시 띄우면 첫 확인이 MERGE_WAIT 도 곧바로 읽는다)/확인 중 표시(`#checking`)/같은 읽기 오류를 한 번만
  남기는 기록, 병합 대기 묶음 재촉 시각(`#lastDigestAt`), 돌고 있는 PR 리뷰 세션의 id(`#reviewSessions`),
  병합 대기에서 통과였다가 다시 돌기 시작한 head(`#rerunAfterPass` - 다시 띄우면 그 한 번의 「통과 → 실패」 재알림은 조용히 지나간다).
  자동 병합 관문이 UNKNOWN 을 다시 읽으려고 기다리는 것(`#gateWaits` - 중단이 깨운다)도 메모리다.
  병합 시도(`merge_attempt_sha`, `merge_attempt_at`, `merge_attempt_kind`)/관문 평가(`merge_gate`)/PR 을 올린
  시각(`pr_opened_at`)과 병합 대기에 들어간 시각(`merge_wait_since`)은 DB 다.
- **대상과 시작**: 자동 = 대상 프로젝트의 열린 이슈 중 라벨 `ai-fix`(`ISSUE_LABEL`,
  스캔 2분 주기 `ISSUE_SCAN_INTERVAL_MS`; `이슈 스캔`/에이전트 화면 「가져오기」(`/api/issues-command?cmd=스캔`)는 즉시).
  수동 = 자기방 `이슈 owner/repo#12` 또는 이슈 URL. 대상 프로젝트는 설정 탭 「대상 프로젝트」 구획의 「GitHub에서 고르기」(T-029,
  `GET /api/issues-repos`, `POST /api/issues-projects/set`, 상한 50개 `MAX_PROJECTS`), 그 구획의 칩,
  `이슈 프로젝트 추가|삭제 owner/repo` 로 바꾼다 - `bot_setting.projects` 가 `ISSUE_PROJECTS`(초기값)보다 우선, 재시작 불필요.
  프로젝트를 추가하면(화면/명령/일괄 저장/구성 묶음) 스캔을 걸기 전에 `develop` -> `dev` 를 찾아 개발 브랜치로 적어
  둔다(`IssueProjects.#detectDevBranch`, `DEV_BRANCH_CANDIDATES` - 기본 브랜치에 닿거나 못 찾으면 적지 않는다, GitHub 실패는 경고만).
  저장소 정보(`project()`)는 10분 기억한다(`PROJECT_CACHE_MS`, 다시 읽기가 실패하면 지난 값).
- **동시 처리/상한**: 확인 대기 세션이 2건 이상이면 자기방 답변 앞에 `shop#1`/`#7` 대상 필수(`splitSessionRef`) - 대기가 둘 이상이면 대상
  없는 답(진행/중단/피드백/병합 모두)은 어느 세션에도 보내지 않고 대상을 요청한다(병합 대기 알림에 답한 「중단」이 함께 기다리던 설계/리뷰 확인 세션을 닫거나 재설계를
  돌리지 않게, `deliverReply`).
  병합 대기 알림은 세 답 모두 대상을 붙여 안내한다(「병합 shop#1」 / 「shop#1 피드백: …」 / 「shop#1 중단」 - `mergeWaitText`).
  대기가 하나면 대상 없이 그것으로.
  참조가 있으면 대기가 하나여도 떼고 읽는다(「병합 shop#1」 꼴은 `normalizeMergeReply` 가 「shop#1 병합」으로 돌린다).
  에이전트 실행 상한은 단계별: 분석 60분/80턴(`ISSUE_AGENT_TIMEOUT_MS`),
  **개발 4시간/600턴**(`ISSUE_AGENT_FIX_TIMEOUT_MS`), 리뷰어 60분(`ISSUE_VERIFY_REVIEWER_TIMEOUT_MS`),
  무응답 45분(`ISSUE_AGENT_IDLE_TIMEOUT_MS`, 출력이 없으면 중단 - 긴 빌드가 20분을 넘겨 끊긴 실측).
  초과하면 `AgentTimeoutError` - 개발 단계는 `#interruptedToReview` 가 변경을 보존한 채 REVIEW_WAIT 로 넘기고 「피드백: 이어서 진행」으로 같은 세션을 잇는다.
  Bash 도구 상한은 단계 상한에 맞춰 최대 50분.
- **사용량 한도**(`UsageLimitError`): 분석 -> NEW 로 되돌림, 수정 -> `#interruptedToReview`(변경이 없으면 DESIGN_WAIT,
  있으면 리셋 뒤 자동으로 「이어서 진행」), 리뷰어 -> 생략(판정 없이 리뷰 확인, 리셋 뒤 검증을 다시 돌린다).
  `#startNextIfIdle`/선분석은 `usage.isLimited()` 동안 보류, 자기방 알림은 한 번(`notifier.ts` 의 `notifyLimit`).
  `usage.isLimited()` 는 실행 중에 받은 한도 신호만 본다 - 구독 사용률은 화면 표시에만 쓴다(아래 사용량 항목).
- **참고 저장소**: 이슈 본문 `## 참고 저장소` 절의 `owner/repo`(+`@branch`/`**branch**`/`branch 브랜치`)를 `texts.ts` 의
  `parseReferenceRepos` 가 뽑고, `references.ts` 의 `ensureReferences`(분석/수정 시작 때)가
  `GitRunner.prepareReference` 로 `work/<grp__repo>__ref/<branch>` detached worktree 를 만들어 시스템 프롬프트에
  경로+읽기 전용을 안내한다(`referenceNote`).
  매 실행 뒤 `guardReferences` 가 변경을 되돌리고 ERROR 이벤트를 남긴다.
  다른 서비스 코드를 참고하는 마이그레이션 이슈용.
  git 은 모든 호출에 `-c core.longpaths=true`(깊은 경로 저장소가 Windows 260자 제한으로 checkout 실패하던 문제).
- 저장소는 프로젝트당 기준 clone(`work/<grp__repo>`) + 세션별 worktree(`work/<grp__repo>__wt/issue-<n>`).
  종료 시 worktree 제거.
  PR 뒤 자동화 세션은 PR 을 올린 뒤에도 worktree 를 두고(PR 수정이 쓴다, 지워졌으면 `prepareFromBranch` 로 PR 브랜치에서 다시),
  로컬 검사는 옆의 임시 worktree(`issue-<n>__check`)에서 돈다(`cleanup` 이 함께 지운다).
- **브랜치/커밋 컨벤션**: `{feature|fix|refactor|doc|hotfix}/{이슈번호}`(유형은 설계의 `## 작업 유형`, 피드백 `작업 유형: …` 로 바꿀 수 있다).
  보통 작업은 **개발 브랜치**(`IssueProjects.devBranch` - 프로젝트 설정, 없으면 저장소 기본 브랜치)에서 갈라지고 그리로,
  **hotfix 는 배포 브랜치**(`deployBranch` - 설정, 없으면 기본 브랜치가 `main`, `master` 면 그것,
  아니면 `main` -> `master` -> 기본 브랜치(`DEPLOY_BRANCH_CANDIDATES` - 기본 브랜치가 master 인 저장소에 옛 main 이 남아
  있어도 master), 찾은 값 10분 기억)에서 갈라지고 그리로 PR 을 올린다(PR 뒤 자동화가 꺼진 세션은 Draft PR - 제목 `Draft: …`, 켠 세션은 일반 PR).
  세션 기준(`issue_session.base_branch`)은 분석을 시작할 때 개발 브랜치로 정해 끝까지 쓴다(진행 중에 설정을 바꿔도 그대로 - `#analyzeCore`).
  hotfix 는 유형이 정해진 뒤 첫 수정 때 배포 브랜치로 작업트리를 다시 받는다(`#fix` 의 `#plannedBase` - 다시 받는 것은 hotfix 이거나 기준이
  비었을 때뿐, 보통 작업은 분석 뒤 저장소 기본 브랜치가 바뀌어도 다시 받지 않는다).
  hotfix 수정이 한도로 변경 없이 설계 확인으로 돌아가면 기준을 비운다(유형을 바꿔 다시 진행할 때 맞는 기준에서 받게).
  PR 대상은 `base_branch`(`#push`).
  커밋 메시지의 `Resolves #번호` 는 GitHub 이 기본 브랜치로 병합될 때만 이슈를 닫는다 - 그래서 PR 뒤 자동화 세션은 PR 이 병합되면(봇의 병합이든 사람이
  GitHub 에서 한 병합이든) 봇이 이슈에 「`<기준 브랜치>` 에 병합됨」 코멘트를 달고 닫는다(`#afterMerge`).
  자동화가 꺼진 세션의 개발 브랜치 PR 은 병합해도 이슈가 열린 채 남는다(사람이 닫는다).
  커밋 첫 줄 `feat|fix|docs|…: 제목`.
  푸시는 컨벤션 접두어 브랜치만, 기준 브랜치 금지, 강제 푸시 없음(같은 이름이 있으면 `-ai`, 또 있으면 `-ai-r<MMddHHmm>`).
- **검증(VERIFYING)**: 봇이 직접 검사를 돌리고(`verify.ts` 의 `VerifyService` - 바뀐 `.js` 는 `node --check`,
  바뀐 JSP 는 검사 도구가 없어 SKIP, 빌드는 프로젝트 설정의 검사 명령(`verifyCommand`,
  `VerifyService` 의 `projectCommand` 옵션) -> `.env` 의 `ISSUE_VERIFY_COMMANDS`(`envCommand`) -> pom ->
  `mvn -o -q compile`/gradle -> `gradlew compileJava` - 모두 자격 차단 환경에서 돈다, 위 엔진 항목),
  독립 리뷰어 Claude 세션(새 세션, 읽기 전용)이 PASS/FAIL. FAIL 이면 같은 수정 세션에 자동 재수정 최대
  2회(`ISSUE_VERIFY_MAX_RETRIES`), 그래도 FAIL 이면 실패 내역과 함께 REVIEW_WAIT. 결과는
  `issue_session.verify_result` -> 에이전트 화면 검증 탭.
- **PR 전 확인 자동**(`issue/automation.ts` 의 `IssueAutomation`, `bot_setting` 의 `issue_auto_design`,
  `issue_auto_review` - 값 `true` 만 켜짐, 기본 꺼짐, `.env` 키 없음, 화면 「설정 → 이슈 자동화」, `/api/issue-automation`):
  - 설계 확인 자동은 설계안에 `## 확인 필요` 절이 **있고** 비었거나 「없음」일 때만(`texts.ts` 의 `designNeedsNoConfirm` -
    `section()` 은 절이 없으면 글 전체를 주므로 쓰지 않는다), hotfix/재설계(`#reviseDesign`)는 제외.
    분석(`#analyze`)과 선분석 제시(`#present` -> `#presentAuto`)에만.
    **DESIGN_WAIT 를 거치지 않고** ANALYZING/READY -> FIXING 으로 간다 - 거치면 확인 대기 세대가 오르고 답변 버튼이 달린 대기 알림이 남는다.
    그래서 대기 세대가 오르지 않고 그동안 답변을 받지 않으며, 설계안은 버튼 없는 「설계안(자동 진행) …」(info)로 알린다.
    분석 중에 온 중단은 그 안내를 보내기 **전에** 본다(중단 표시와 DB 상태 - 중단된 세션은 「바로 수정을 시작합니다」를 받지 않는다),
    선분석 제시는 READY -> FIXING 조건부 쓰기가 대기열 즉시 중단과 겨룬다.
    수정 시작 알림은 「설계 승인 —」 대신 「설계 확인 자동 —」.
  - 리뷰 확인 자동은 `#verify` 에서 봇 검사 OK **그리고** 실제로 돌아 통과한 검사가 하나 이상(`verify.ts` 의 `anyCheckPassed` -
    건너뜀/「실행 불가」는 세지 않는다, `node` 가 없어 JS 검사를 못 돌리면 그 검사도 건너뜀) **그리고** 리뷰어 `PASS` 일 때만(`UNKNOWN`/리뷰어
    꺼짐/검증 꺼짐/`#afterFix` 의 판정 없는 리뷰 대기는 사람이 본다.
    검사가 모두 건너뜀이면 「봇 검사가 돌지 않아 자동으로 올리지 않았습니다」를 달고 리뷰 확인) -> `#autoPush`(「수정 완료(자동 진행) …」 요약(info) 뒤 `#push`).
    **모든 검증 회차에 같다** - 자동 재수정 뒤의 검증, 피드백 수정 뒤의 검증, 사람이 리뷰 확인에서 시킨 「검증」,
    한도가 풀려 자동으로 다시 돈 검증(`#limitPaused` VERIFY)도 통과/PASS 면 묻지 않고 올린다(의도된 동작 - 켜 둔 설정과 같게).
    올릴 변경이 없으면(`hasChanges`) 요약을 보내지 않고 리뷰 확인으로 간다.
    그 사이 온 중단은 `#autoPush`(변경 확인 뒤)와 `#push`(커밋/푸시 전)가 본다.
    푸시가 실패하면 평소처럼 리뷰 확인 대기로 돌아간다.
- **프로젝트 설정**(`issue/project-settings.ts`, `bot_setting.project_settings` - 경로 ->
  `{devBranch?, deployBranch?, verifyCommand?, mergeMethod?, autoMergeDeploy?}` JSON -
  `autoMergeDeploy` 는 켰을 때만 `true` 로 남는다, 경로 비교는 `trimProjectPath`,
  `sameProject`): 쓰기는 `IssueProjects.saveSettings`(대상만,
  브랜치는 저장된 값과 다를 때만 이름 검사 + 원격에 있는지 확인 - 화면은 칸을 모두 보내므로 GitHub 가 안 될 때도 검사 명령만 바꿀 수 있다,
  명령은 한 줄 500자 `VERIFY_COMMAND_MAX`, 보내지 않은 값은 그대로/빈 값은 지움)/`#detectDevBranch`, `mergeBranchSettings` 만 한다.
  대상에서 빼도 남는다.
  조회 `settingsView` 는 저장값/지금 쓰는 값/`develop`/`dev` 제안(`suggestDev` - 개발 브랜치를 정하지 않았을 때)/`.env` 의 검사
  명령과 3.7.0 의 `autoMergeDeploy`, `devBranchSaved`(개발 브랜치를 사람이 정했는가)/`deployGuessed`(배포 브랜치가 추측한 값인가)를 준다.
  **병합 방식** `mergeMethod`(merge/squash/rebase, 화면의 auto 나 빈 값은 저장값을 지움 - 그러면 저장소가 허용하는 것 중 merge ->
  squash -> rebase, `pickMethod`)는 사람 병합/자동 병합이 쓰고 구성 묶음에 실린다(`branchSettings`).
  **「배포 브랜치로도 자동 병합」** `autoMergeDeploy`(3.7.0, 기본 꺼짐)를 켜면 자동 병합 관문의 「자동 병합 대상」이 개발 브랜치를 정했는지/배포
  브랜치와 다른지를 보지 않는다(`IssueProjects.autoMergeDeploy`, `branchBasis` - 위 「자동 병합」).
  이 칸은 `fromPage` 만 받고 구성 묶음에 싣지 않는다(`ProjectBranchSettings` 밖의 칸).
  관문에 닿는 변경(개발/배포 브랜치/검사 명령/`autoMergeDeploy` 켬)은 저장하는 곳과 무관하게 정책 시각을 옮긴다(`setOnPolicyChange`).
  화면 API `GET|POST /api/project-settings`(`http/issue-settings-routes.ts` - 이슈 자동화 API 도 여기).
  둘 다 `MAINTAIN_DENIED_APIS`.
  시험은 `project-settings`, `issue-projects`, `issue-branch-rules`, `issue-automation`,
  `issue-automation-settings`, `issue-settings-routes`,
  화면은 e2e TC-045(이슈 자동화)/TC-046(프로젝트 설정 칸)/TC-049(PR 뒤 자동화/숫자 두 칸/병합 방식)/TC-052(자동 병합
  절)/TC-053(「배포 브랜치로도 자동 병합」 체크 상자).
- **확인 대기 답변**: 자기방 답변은 명령(진행/승인/중단/diff/상태)과 `피드백: …` 만 인정하고 그 외(스티커/잡담)는 무시한다(`texts.ts` 의 `parseSelfReply`).
  화면 입력은 접두어 없이 전부 피드백.
  「진행」+ 입력칸 글(`/api/issues-reply` 의 `note`): DESIGN_WAIT 는 설계대로 고치되 수정 프롬프트에 추가 지시로 덧붙이고,
  REVIEW_WAIT 는 **푸시하지 않고** 그 내용부터 고친다(반영 안 된 요청을 둔 채 올리지 않기 위해).
  자기방 「진행」은 코멘트를 받지 않는다.
  MERGE_WAIT 는 위 「PR 뒤 자동화」의 답 규칙을 따른다(`parseSelfReply` 가 병합 낱말 `MERGE` 를 받는다).
  화면의 병합 대기 피드백도 `/api/issues-reply` 로 보내고, 화면은 답의 「전달했습니다」로 성공을 본다(`web/src/screens/agent/view.ts`
  의 `replyDelivered` - 에이전트 화면과 홈 카드가 함께 쓴다.
  없으면 오류 토스트를 띄우고 입력을 남긴다.
  문구를 바꾸면 화면도 함께).
- **화면에서 등록/시작**: 「새 이슈」 = `POST /api/issues-create` -> `IssueAgentService.createIssue` ->
  `GitHubClient.createIssue`(대상 프로젝트만, `start=true` 면 스캔 라벨을 붙여 만든 뒤 바로 큐에 넣는다).
  「이슈 목록」(`web/src/screens/agent/IssueList.tsx`, 창을 열 때만 조회): `GET /api/issues-list` 는 대상이 아닌 내 소유
  저장소(`IssueProjects.repoList` 60초 캐시)도 조회하고(`target`, `archived`/항목 `blocked`),
  `POST /api/issues-start`(`startIssue`)는 검사(보관/이슈 없음/닫힘/PR/신뢰 작성자/진행 중) 통과 뒤에만
  `addProjectChecked(path, false)` 로 대상에 추가하고 시작한 다음 스캔을 건다(추가 -> 수동 시작 -> 스캔 - 스캔이 먼저 집으면 시작이 「이미 진행 중」으로 실패하므로).
  닫힌 이슈 재실행은 `이슈 owner/repo#n` 명령으로만 한다.
  이 API 들은 플랫폼 관리 세션이 부르지 못한다(`MAINTAIN_DENIED_APIS`).
- **모델/서브/팀 에이전트**: 설정 탭 「에이전트」 구획에서 기획=ANALYZE/개발=FIX/테스트=VERIFY 모델을 따로
  고른다(`setting/agent-settings.ts`, DB 우선, `/api/agent-models`, 허용 fable/opus/sonnet/haiku).
  `.env` 값은 초기값.
  쓸 수 없는 모델은 엔진이 opus 로 다시 돌린다(위 엔진 항목).
  실행 중 모델은 `runInfo()` -> overview `running` -> 대시보드 아바타.
  서브/팀 에이전트 토글(둘 다 기본 허용, `bot_setting` 의 `agent_subagents`, `agent_teams`): 끄면 해당 도구를 금지하고,
  팀은 세션 환경 `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=0` 도 넣는다.
  **env 0 만으로는 팀 도구가 안 사라진다**(사용자 settings.json 의 env 가 1 이라 우선, 실측) -> 도구 금지가 실제 효과다.
  한 이슈에서 토큰이 급증한 건 팀 기능이 켜진 채 Agent 15회/SendMessage 4회였다.
- 수정 단계에서 Claude 가 쓸 수 있는 것: 파일 편집, 지정 명령(`ISSUE_AGENT_FIX_TOOLS` - `gradlew`, `mvn`, `npm test` 등), 사용자 정의 MCP 도구.
  git commit/push 는 Claude 가 아니라 봇이 한다.
- 메신저: `notifier.ts` 의 `SelfChannel`(자기방 보내기 - 확인 대기 알림에는 `WaitTarget{세션·상태·세대}` 가 실린다)에 조립이
  `command/channels.ts` 의 `issueChannel`(유형 `issue` 끄기를 따르고, 확인 대기 알림의 마지막 조각에 답변 버튼을 붙인다)을 끼운다.
  받은 글은 명령 라우터가 `deliverReply`, `command` 로, 버튼은 선택지 라우터가 `replyFromChoice`, `staleWaitState`,
  `openIssuesForPick` 으로 넘긴다(아래 메신저 항목).
  병합 대기 알림은 `WaitTarget` 에 `sha`(보여 준 head)/`base`,
  `blocked`(mergeState 가 BLOCKED)가 더 실리고 버튼은 [병합]/[피드백]/[중단]이다(병합 대기에는 [진행] 을 등록하지 않는다).
  [병합](`WAIT_MERGE`)은 「(대상) (SHA 7자) 를 (기준 브랜치) 에 병합할까요?」 확인 글([병합] `WAIT_MERGE_CONFIRM`/[취소]
  `WAIT_MERGE_CANCEL` - 30분 `MENU_TTL_MS`, 한 번만, 먼저 누른 쪽만)을 띄우고,
  확인은 `replyFromChoice(…, '병합', sha)` - 대기 세대와 SHA 가 그대로일 때만 병합한다.
  메신저 글 「병합」의 확인 카드(`WaitTarget.confirmMerge`)도 같은 [병합]/[취소] 짝이다.
  BLOCKED 면 [병합] 없이 [피드백]/[중단](알림 글의 PR 링크로 GitHub 에서 병합).
  확인 카드도 이슈 알림이라 유형 `issue` 를 끄면 가지 않고, 버튼을 못 다는 메신저면 카드 대신 「…화면의 「병합」 버튼으로 병합하세요」 안내다(확인 없이 병합하지 않는다).
- **지킬 동작**(PR #7 리뷰 등에서 고친 것):
  - 리뷰 확인 알림의 「리뷰어 근거」는 검증 결과의 `## 근거` 절에서 찾는다.
  - 검증 중 중단하면 돌던 검사 명령을 바로 죽인다.
  - 푸시가 실패하면 방금 만든 커밋을 풀어 변경을 작업트리에 돌려놓는다(커밋이 남으면 「진행」으로 다시 시도해도 "푸시할 내용이 없습니다").
  - 독립 리뷰어가 상한을 넘기거나 오류로 끝나면 판정 없이 리뷰 확인으로 올린다(세션을 실패로 닫으면 끝난 수정이 작업트리째 지워진다).
  - 푸시 단계의 중단: 요약을 만드는 세션을 끝내고 커밋/푸시 전에 멈춘다 - 푸시한 뒤에는 PR/코멘트까지 마친다.
  - 「검증만 다시」 판별(`texts.ts` 의 `isVerifyOnly`)은 잘못을 짚는 말(틀렸/빠졌/버그 …)이 든 글과 「피드백:」 을 붙인 글을 피드백으로
    본다(「검증 로직이 틀렸어요」를 검증 재실행으로 읽어 피드백을 버리지 않게).
  - 끝난 세션을 다시 시작할 때 검증 회차/결과/작업 유형/기준 브랜치도 비운다(회차가 남으면 새 실행의 자동 재수정이 돌지 않는다).
  - 스캔 라벨이 비어 있어도 주기가 큐의 세션을 시작한다(한도로 되돌아간 세션이 멈추지 않게).
  - GitHub 응답은 2xx 만 성공이다(이름이 바뀐 저장소의 301 을 결과로 읽지 않는다).
  - 바뀐 파일 목록을 `git status -z` 로 읽는다(한글 이름 파일이 검사에서 빠지지 않게).
  - PR 단계(3.5.0 리뷰/검수에서 정한 것):
    - PR_FIXING 의 첫 알림 줄에 「실패」를 넣지 않는다(`issueLevel` 이 err 로 읽는다 - 실패한 체크 이름은 둘째 줄).
    - 칸 고르기(`#startNextIfIdle`) 안/기동 정리 안에서 부르는 `#toMergeWait` 는 `{ next: false }`(되부름/칸 넘침 방지).
    - 봇의 뒤따르는 커밋은 푸시 **전에** `pushed_shas` 에 적는다(C7(가), 3.7.0 - 푸시 실패에도 빼지 않는다).
      푸시한 뒤 중단/끝맺음이 들어왔으면 상태는 바꾸지 않고 그 SHA 만 남는다.
      남의 커밋을 `head_sha` 로 받아들일 때도 `pushed_shas` 에는 넣지 않는다(사람의 피드백으로 받아들인 head 만 더한다).
    - `#prWorktree` 는 await 뒤 상태를 다시 읽어, 끝났거나 중단된 세션이면 다시 만든 작업트리를 치운다.
    - GitHub 쪽 병합/닫힘의 끝맺음은 자리를 기다리는 피드백 수정 뒤에 줄 서지 않는다(그 수정은 버리고 활동 로그에 남긴다).
    - 사람 병합의 중단 확인은 `mergePullRequest` 바로 앞에서 한다(그 앞의 `mergeOptions` 를 기다리는 사이 온 중단이면 병합 요청을 보내지 않는다).
    - 중단 표시는 병합/PR 수정의 모든 끝에서 지운다(finally - 남은 표시가 다음 피드백 수정을 「중단됨」으로 읽게 하지 않게).
      병합 중에 온 중단이 병합으로 끝났으면 표시는 DONE 으로 옮긴 뒤에 지운다.
    - 병합 결과를 모르는데(응답 없음/재시작) 세션을 닫지 않는다 - 닫으면 끝난 세션이라 병합된 PR 을 더 보지 않는다.
  - PR 리뷰(3.6.0 계획 검수에서 정한 것):
    - 이미 리뷰한 head/사람이 병합을 시도한 head 는 리뷰/자동 수정하지 않는다(위 「같은 head 를 다시 리뷰하지 않는다」) - 리뷰를 시작하는 길을 더할 때
      `#passWithoutReview` 를, PR 에 봇 커밋을 더하는 길(CI/리뷰 지적 수정)을 더할 때 `#mergeTried` 를 지난다(사람이 시킨 피드백 수정만 예외).
    - 리뷰의 실패(시간 초과/오류)를 CI_WAIT 로 되돌리지 않는다(1분마다 재리뷰).
      사용량 한도만 CI_WAIT 로.
    - 병합 대기의 통과 계열 까닭(`isPassedReason`)은 판정이 여전히 통과면 고쳐 쓰지 않는다(`#mergeWaitCi`),
      `isCiReason` 에서 빼지도 않는다(늦은 실패를 다시 알리지 못한다).
      「그대로 둔다」를 표시(`ci_state`)로 가르지 않는다 - 표시가 success 여도 까닭이 「읽지 못함」이면 통과로 고쳐 쓴다.
      CI 에서 나오지 않은 까닭도 통과 -> 실패로 뒤집히면 대기 세대를 올려 다시 알린다(앞 알림의 병합 버튼이 실패한 PR 에 먹지 않게).
    - 리뷰 중에 상태를 가져가는 길(중단/끝맺음/남의 커밋)을 더하면 `#killReview` 도 부른다.
      `#prReviewSteps` 에 `await` 를 더하면 그 뒤에 `#stillReviewing` 을 본다.
    - PR 코멘트에 모델이 쓴 글을 실을 때는 `commentSafe`, `commentPath` 를 거친다(무름 + 비밀 꼴 가리기).
      원문(`raw`)/시나리오는 화면에만.
    - 리뷰 관련 알림의 첫 줄에 「실패」/「중단」/「한도」를 넣지 않는다(병합 대기 알림은 첫 줄 머리 「병합 대기」가 수준을 정한다).
  - 자동 병합(3.7.0 계획 검수에서 정한 것):
    - 관문은 리뷰 통과 가지(`#afterReviewPass`) 한 곳에서만 연다.
      병합 대기를 거친 세션(`merge_manual`)/병합을 시도한 head/이미 평가한 head 는 다시 열지 않는다 - 자동 병합으로 가는 길을 더하면 관문
      전체(`#mergeGate`)를 지나게 한다.
    - 판정에 쓸 것을 읽지 못하면(예외/모름/깨진 저장값) 걸림이다 - 기본값으로 대신 채우지 않는다(위험 경로/멈춘 목록/정책 시각 모두).
      관문의 예외는 「관문 평가 오류」 보류이지 병합이 아니다.
    - `#mergeGate` 에 `await` 를 더하면 그 뒤에 `#stillGating` 을 보고,
      판정과 전이(`merge_gate`/시도 기록/MERGING)는 await 없는 한 구간에서 새로 읽은 객체에 쓴다.
      기다림을 더하면 중단이 깨울 수 있게 한다(`#gateWaits`).
    - 자동 병합 요청 바로 앞에서 모드/자동화/멈춤을 다시 본다(`#autoMergeWithdrawn`).
      자동 병합의 실패(409/응답 모름/거부/예외)는 늘 병합 대기로 - CI_WAIT 로 돌려 다시 병합하지 않는다.
      결과를 모를 때만 시도 기록을 둔다.
    - 관문을 약하게 만드는 쓰기를 더하면 정책 시각을 옮기고 알린다(`mergePolicyLog`).
      자동 병합 설정 쓰기를 더하면 `fromPage` 만 받고 구성 묶음에 넣지 않는다.
    - 멈춤은 `merge_kind` 를 처음 `unexpected` 로 적는 자리 한 곳에서, 모드 on 일 때만.
      깨진 멈춘 목록은 덮어쓰지 않는다(덮어쓰면 그동안의 「모두 보류」가 풀린다).
    - 관문 줄/항목 이름은 알림의 둘째 줄부터(첫 줄의 낱말이 알림 수준을 바꾼다).
      detail 에는 고정 문구 + 값만 - 절대 경로/GitHub 의 오류 문구/검사 명령의 글을 싣지 않는다.
- **시험**: 상태 기계는 `test/support/issue-harness.ts` 의 `harness()` 로 돌린다 - 저장소/이벤트/알림함/대상 프로젝트는 진짜(메모리
  DB), GitHub/git/에이전트/검사만 가짜.
  겹침은 가짜의 Promise 를 밖에서 풀어 주는 식으로 만든다(`FakeGit.before`, `FakeAgent.script` 의 함수 단계).
  중단/시작/답변 전달은 `issue-abort-queued`, `issue-start`, `issue-reply-delivery` 시험.
  PR 리뷰는 `issue-pr-review` 시험(`FakeAgent.reviewScript`, `reviewRequests`, `FakeGit` 의 `rangeFiles`,
  `rangeLines`, `treeHead`, `pushCleans` - 리뷰는 깨끗한 작업트리만 리뷰하므로 푸시가 작업트리를 비우게 켠다, 하네스의 `reviews`, `rules`.
  병합을 시도한 커밋(리뷰/자동 수정 없음), 병합 대기의 늦은 통과/늦은 실패도 여기)과 순수 함수의 `issue-review`, `issue-review-store`,
  PR 뒤 흐름은 `issue-pr-flow` 시험(리뷰 수준 off 로 둔다 - `toCiWait`, `toMergeWait` 도우미,
  `FakeGitHub` 의 `setPr`, `mergeResults`, `beforeMerge`, `beforeMergeOptions`, `logs`,
  `FakeGit` 의 `syncResult`, `lastSha`, `ciRun`, `fakeSha`), CI 판정의 순수 함수는 `issue-ci`,
  PR 수정 프롬프트는 `issue-prompts`, GitHub 호출(`pullStatus`, `requiredChecks`, `jobLogTail`,
  `mergePullRequest`, `branchPath`)은 `github-client`.
  자동 병합(3.7.0)은 `issue-auto-merge` 시험(`harness({ autoMerge })` - 기본 off 라 앞 시험들은 그대로 돈다,
  null 이면 설정을 적지 않아 기본값 observe. `FakeGit.shapeValue`(범위 모양 - 없으면 `rangeFiles`, `rangeLines` 로 만든다),
  `FakeGitHub.setPr` 의 `baseRef`, 하네스의 `sleeps`(관문의 UNKNOWN 기다림 - 기다리지 않고 `calls` 에 적는다, `hook` 으로 사이에 끼어든다).
  관문~요청 사이 설정 변경/두 세션 동시 통과와 하루 상한/몸통 예외/409 뒤 다른 head 로 병합/재기동의 MERGING(auto)/옛 행/자정 경계/UNKNOWN 기다림 중의 중단 등.
  C7(가)의 재기동/푸시 실패는 `issue-pr-flow`), 순수 함수의 `issue-merge-gate`(위험 경로 꼴/범위 모양/항목별 판정),
  통계 `issue-stats`, 설정 쓰기는 `issue-automation-settings`,
  `issue-settings-routes`(`fromPage`/거부 답/정책 시각), 묶음이 자동 병합 계열을 싣지도 받지도 않는 것은 `bundle`, 기다림은 `sleep`.
- **`bun run issue:smoke`**: 임시 폴더에서 이슈 두 건을 실제로 돌린다 - 조립/HTTP API/상태 기계/git/Claude Code(haiku)/PR
  확인 주기는 진짜, GitHub API(REST/GraphQL/CI 결과/작업 로그)와 원격 저장소(bare)만 가짜다.
  첫 이슈는 자동화를 끈 채 스캔부터 푸시/Draft PR 까지, 둘째 이슈는 「PR 뒤 자동화」를 켜고 Draft 가 아닌 PR -> CI 확인 -> CI 실패 -> 같은
  세션의 CI 수정(커밋 더하기) -> CI 통과 -> **PR 리뷰**(실제 `/code-review`, 수준 low - 통과하면 병합 대기,
  지적하면 리뷰 지적 반영 -> CI -> 리뷰를 더 돌고(CI 수정이 한 번 더 돌 수 있다), 끝까지 지적해 상한/반박으로 사람에게 넘어간 실행도 통과로 본다.
  haiku 의 판정은 실행마다 달라 셋 다 받는다) -> 병합 대기(재시작해도 남는지/리뷰를 다시 돌리지 않는지) -> 화면의 「병합」(Origin 없는 요청/다른 SHA
  거부) -> 이슈 닫기/브랜치 지우기/작업트리 정리까지.
  기본 실행은 자동 병합 관찰 모드(observe - 설정의 기본값)라 리뷰가 통과하면 관문 기록(`merge_gate`)이 이 head 의 것이고 항목이 일곱인지,
  병합하지 않았는지(시도 기록 없음), 가짜 저장소에는 `main` 하나뿐이라 「자동 병합 대상」이 「개발 브랜치를 프로젝트 설정에 정하세요」로 걸렸는지(관문이 실제 값을 읽었다는 표시)를 본다.
  **`--auto` 를 붙이면 사람 없이 병합까지 간다**(3.7.0, 리뷰를 켠 실행에만 - `--no-review` 와 함께면 뜻이 없어 무시): 화면 API
  로(Origin 을 붙여) 자동 병합 모드 on 과 그 저장소의 「배포 브랜치로도 자동 병합」을 켜고, Origin 없는 같은 요청이 거부되는지 본 뒤,
  리뷰가 통과하면 관문을 지나 병합 대기 없이 DONE(`merge_kind` auto - 관문의 head 로 병합 방식 merge, 시도 종류 auto)인지 본다.
  리뷰의 거부/내장 리뷰어로 대신함/모델이 더한 위험 경로 파일처럼 실행마다 다른 항목(리뷰/위험 규칙)에만 걸렸으면 보류를 받고 사람 병합으로 잇는다.
  관문/자동 병합/C7 을 고쳤으면 기본 실행과 `--auto` 를 돌린다.
  리뷰에서 보는 것: `pr_review` 행이 온전히 돈 리뷰(`/code-review` 또는 엔진이 대신 돌린 내장 리뷰어)의 것인가,
  PR 코멘트가 회차마다 하나이고 원문/시나리오/이 PC 의 경로가 없는가, 같은 head 를 두 번 리뷰하지 않는가.
  `--no-review` 를 붙이면 리뷰 수준을 off 로 두고 돈다(CI 통과가 곧 병합 대기 - 리뷰 엔진을 고치지 않았을 때의 회귀 확인).
  **`--rule` 을 붙이면 「리뷰 지적 → 수정 → CI → 리뷰」 경로가 실제로 돈다**: 둘째 이슈의 변경이 어기기 쉬운 PR 리뷰 규칙 스킬(단계 `review`)을
  등록해 규칙 차례가 지적하게 한다 - 평소 실행은 변경이 작아 리뷰가 처음부터 통과하므로 이 경로를 보지 못한다(리뷰 지적 수정/규칙 차례/리뷰 프롬프트를 고쳤으면 `--rule` 로 돌린다.
  3~4분).
  가짜 GitHub 의 PR 번호는 101 부터다(이슈 번호와 겹치면 이슈 코멘트와 PR 코멘트가 같은 경로로 온다).
  **가짜 CI 의 규칙은 저장소에 적지 않는다**: 실행마다 꼬리가 다른 머리글을 바꾼 `.js` 파일 첫 줄에 요구하고 실패 로그에만 적는다 - 저장소에서 읽을 수 있는
  규칙(CHANGELOG 항목, 워크플로에 적힌 lint 규칙)은 haiku 가 미리 지켜 처음 head 가 통과했고, 그러면 CI 수정 경로가 돌지 않는다(실측 두 번).
  토큰을 쓰므로 CI 에는 없다(PR 확인이 1분 주기라 3~8분, 리뷰 지적 경로가 돌면 더 - 병합 대기까지의 상한 20분).
  `--serve` 를 붙이면 끝난 뒤 서버를 띄워 둔다 - 돌린 결과를 에이전트 화면(스테퍼/활동 로그/검증/Diff)으로 볼 수 있다.
  **실제 GitHub 실측**(2026-12-07, v3.6.0/3.6.1, 무료 요금제 조직의 비공개 시험 저장소 - 개발 브랜치 `develop`,
  PR 마다 도는 Actions 워크플로 하나, 필수 체크/브랜치 보호 없음, 리뷰 수준 low,
  haiku): 이슈 등록(스캔 라벨) -> Draft 가 아닌 PR -> 실제 Actions 의 실패를 읽고 같은 세션이 고쳐 커밋을 더함(작업 로그 끝을 받아 원인을 맞혔다)
  -> CI 통과 -> `/code-review` 리뷰와 PR 코멘트 -> 병합 대기 -> 화면의 「병합」(Origin 없는 요청/다른 SHA 거부) -> 이슈 코멘트/닫기 ->
  브랜치 지우기까지 돌았다(병합 대기까지 2~3분).
  PR 브랜치에 사람이 더한 커밋은 재기동 직후의 첫 확인이 「다른 커밋이 들어옴」으로 잡았고,
  GitHub 에서 직접 한 병합은 병합 대기의 10분 확인이 `human_github` 로 끝맺었다(이슈 닫기/브랜치 지우기 포함).
  병합 대기의 「중단」은 PR 에 중단 코멘트를 남기고 PR/브랜치/이슈를 그대로 뒀다.
  이 실측이 찾은 것: 규칙 API 의 요금제 403(위 「CI 가 있는지」 - 3.6.1).
  **자동 병합 실측**(2026-12-07, v3.7.0/3.7.1, 같은 시험 저장소, haiku - 개발 브랜치 `develop` 저장,
  배포 `main`): ① 관찰 - 관문 일곱 항목을 기록하고 병합하지 않았다.
  이때 low `/code-review` 의 pathspec 오류(`':!__tests__'` -> git `Unimplemented pathspec magic '_'`,
  리뷰어는 다른 꼴로 다시 읽음)를 거부로 세어 「리뷰 통과」에 걸렸다 -> 3.7.1 에서 거부만 센다.
  화면의 「병합」은 `human_button`.
  ② 켬 + medium - `/code-review` 가 `origin/HEAD...HEAD`(기본 브랜치 `main` 기준)만 읽어 내장 리뷰어로 넘어갔고 관문은
  「내장 리뷰어의 통과」로 보류(의도된 동작 - 켬에는 low 를 권한다).
  ③ 켬 + low(3.7.1) - 관문 일곱 항목 통과 -> 봇이 관문이 본 head 로 병합(`auto`,
  `mergeStateStatus` 는 `CLEAN`) -> 이슈 코멘트/닫기/브랜치 지우기, 이슈 등록부터 병합까지 90초.
  ④ 켬에서 CI_WAIT 중에 GitHub 에서 직접 병합 -> `unexpected` 로 끝맺고 그 저장소의 자동 병합을 멈춤 + ⚠️ 알림,
  「다시 켜기」는 Origin 없는 요청을 거부하고 화면 요청은 받아 정책 시각을 올렸다.
  정책 시각은 모드 -> 켬/medium -> low/재개에서 올랐다.
  통계(30일)가 auto 1/human_button 2/unexpected 1/관찰 보류 1(review)을 셌다.
  **아직 보지 않은 것**: 필수 체크/브랜치 보호가 있는 저장소(`BLOCKED`, `BEHIND`),
  병합 요청의 405/409/422(자동 병합의 409/결과 모름 포함), fine-grained PAT, 리뷰가 지적하는 경로, CI 가 없는 저장소의 검사 명령 경로,
  GHES. 실제 GitHub 에서 돌려 볼 때는 **새로 만든 비공개 시험 저장소 하나만** 대상 프로젝트로 두고(스캔 라벨도 그 저장소 전용 이름으로),
  끝나면 인스턴스를 내리고 토큰이 든 `.env` 를 지운다.
