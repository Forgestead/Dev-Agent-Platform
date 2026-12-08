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

# 이슈 에이전트: PR 뒤 자동화

- **PR 뒤 자동화**(3.5.0, `issue/automation.ts` 의 `IssueAutomation`,
  `bot_setting` 의 `issue_pr_automation`(기본 꺼짐 - 값 `true` 만 켜짐)/`issue_ci_timeout_min`(60,
  5~1440)/`issue_ci_fix_max`(2, 0~10 - 0 이면 CI 실패는 늘 사람에게)/`issue_delete_branch`(기본 켬 - 값 `false` 만
  꺼짐), `.env` 키 없음/구성 묶음에 넣지 않음, 화면 「설정 → 이슈 자동화」, `POST /api/issue-automation` 의
  `which=pr|deleteBranch` + `on` / `which=ciTimeoutMin|ciFixMax` + `value`(정수가 아니면 400,
  범위 밖이면 저장하지 않고 `ok:false`)):
  - **열**: `issue_session` 에 마이그레이션 `0001_pr_flow`(`pr_number`, `head_sha`,
    `pushed_shas`(기본 `'[]'`)/`pr_automation`, `ci_state`, `ci_since`, `ci_detail`, `ci_fix_rounds`,
    `merge_manual`, `wait_reason`, `merged_at`, `merge_sha`,
    `merge_kind`)과 `0002_pr_merge_attempt`(`merge_attempt_sha`, `merge_attempt_at`,
    `merge_wait_since`), `0003_pr_review`(`review_fix_rounds` 와 새 테이블 `pr_review` - 아래 「PR 리뷰」),
    `0004_auto_merge`(`merge_gate`, `merge_attempt_kind`, `pr_opened_at` 과 `pr_review.denials` - 아래 「자동 병합」).
    `ci_state` 값은 pending/success/failure/local_success/local_failure/timeout/no_run/none,
    `merge_kind` 는 auto/human_button/human_github/unexpected(`MERGE_KINDS` - auto 는 3.7.0 의 자동 병합).
    `merge_manual`(MERGE_WAIT 에 한 번이라도 갔다)은 자동 병합 관문의 「자동 병합 대상」 항목이 읽는다(켜져 있으면 걸림).
  - **PR 올리기**: PUSHING 에 들어갈 때 설정을 세션에 떠 둔다(`pr_automation` = `prAutomationOn()` =
    `ISSUE_CREATE_PR` && 설정 - 진행 중에 바꿔도 그 세션은 그대로).
    켜졌으면 Draft 가 아닌 PR(`GitHubClient.openPullRequest` - 번호를 돌려준다)을 올리고 전체 head SHA 를 `head_sha`,
    `pushed_shas`(봇이 올린 SHA 목록 - 남이 넣은 커밋을 가르는 기준)에 남긴 채 작업트리를 두고 CI_WAIT(`#toCiWait`).
    PR 을 만든 뒤 `pr_opened_at` 을 한 번 적는다(자동 병합 관문의 정책 시각과 견주는 값 - 아래 「자동 병합」).
    PR 본문 끝과 PR 올림 알림의 안내는 자동 병합 모드를 따른다(on 이면
    「CI 와 리뷰를 확인하고 조건을 모두 지나면 봇이 병합합니다(아니면 병합 대기로 알립니다).」, off/observe 면 3.6.x 의 글 - 병합 대기로 알리고 사람이 병합).
    꺼진 세션은 지금처럼 Draft PR -> DONE. PR 을 만들지 못하면(실패/번호를 못 읽음) 그 세션의 `pr_automation` 을 끄고 DONE 으로 끝낸다(지켜볼 PR 이 없다).
    푸시가 실패해 리뷰 확인으로 돌아갈 때도 끈다(PR 이 없는 세션이 화면에서 PR 단계로 보이지 않게 - 다시 올릴 때 그때의 설정을 뜬다).
    설정을 나중에 끄면 이미 PR 단계인 세션은 계속 확인하되 고치지 않고 CI 결과(통과/실패)가 나오면 한 번 사람에게(`REASON_AUTOMATION_OFF`
    「PR 뒤 자동화 꺼짐」 - CI 까닭이 아니라 그 뒤의 결과 변화로 고쳐 쓰지 않는다).
  - **확인**(`checkPrs` - `IssueScheduler` 의 `repeat('PR 확인')`, 첫 20초 뒤 60초마다 `PR_CHECK_MS`,
    MERGE_WAIT 는 10분마다): `PR_POLL_STATES` 세션마다 `queue.submit` 으로 GraphQL 한
    번(`GitHubClient.pullStatus` - `ci.ts` 의 `PULL_STATUS_QUERY`, `parsePullStatusPage`,
    체크 contexts 는 5쪽까지)으로 병합/닫힘/head/`mergeStateStatus`/rollup 을 읽는다(CheckRun 은
    `checkSuite{status workflowRun{id}}` 도 - 아래 CI 판정의 `suiteRunning`).
    응답에 `errors` 가 있어도 PR 자체(`state`, `headRefOid`)가 읽혔으면 던지지 않고 `PullStatus.checksError` 에 첫 오류 글을
    싣는다(GraphQL 부분 오류 - 병합/닫힘/head 는 그대로 보고 체크 판정만 믿지 않는다), 쪽을 넘기는 사이 head 가 바뀌면 던진다(두 커밋의 체크를 섞지 않는다 - 다음 주기에 다시).
    판정(`#evaluate`)은 병합 -> 닫힘 -> (PR_FIXING 은 여기까지) -> head 비교 -> (PR_REVIEWING 은 여기까지 - 리뷰 중에는
    병합/닫힘/남의 커밋만 본다) -> 체크를 읽지 못한 응답(`checksError` -> `#checksUnreadable`: 판정하지 않고 CI 기록도 건드리지 않는다,
    CI_WAIT 에서 같은 head 로 10분(`NO_RUN_MS`) 넘게 이어지면 MERGE_WAIT `reasonChecksUnreadable`) ->
    (MERGE_WAIT 는 `#mergeWaitCi` - 체크/mergeState 를 새로 적고,
    CI 에서 나온 표시(`ci_state`)와 까닭(`isCiReason`)을 지금 체크로 다시 정한다: 통과 <-> 실패로 뒤집히면 같은 상태로 다시 들어가 대기 세대를
    올리고 한 번 다시 알린다(`reasonCiChanged` - 앞 판정을 보고 누른 버튼이 나가지 않게),
    도는 중/실패 이름만 바뀐 것은 조용히 - 병합을 시도한 커밋의 실패 까닭(`isTriedFailedReason`)은 그 꼴 그대로 실패한 체크 이름만 고친다.
    수정을 시작하거나 병합 대기를 떠나지는 않는다.
    **통과로 알린 까닭**(`texts.ts` 의 `PASSED_REASONS`, `isPassedReason` -
    「CI·리뷰 통과」/「리뷰 꺼짐」/「CI 통과(늦게 끝남) — 리뷰 안 함」/「CI 통과 — 병합을 시도한 커밋이라 …」)도 CI 까닭이다(늦게 끝난 작업이 실패하면 다시 알린다).
    판정이 통과이고 까닭이 통과로 알린 까닭이면 그대로 둔다 - 「CI·리뷰 통과」가 덮이지 않게.
    **그 밖의 CI 까닭(실패/도는 중/시간 초과/체크/PR 상태를 읽지 못함)이 통과로 읽히면 고쳐 쓰고 한 번 알린다 - 표시가 이미 success 여도**(통과 상태로
    리뷰 차례를 기다리던 세션이 「읽지 못함」으로 병합 대기에 왔다가 다시 읽힌 경우 - 그대로 두면 「CI 결과를 읽지 못했습니다」가 남는다).
    그때의 까닭(`#latePassReason`): 이 head 의 리뷰 행이 있으면 그 판정대로(「CI·리뷰 통과」/「리뷰 지적 n건 — 이미 리뷰한 커밋」 …),
    없으면 `REASON_CI_PASSED` 「CI 통과(늦게 끝남) — 리뷰 안 함, 사람 확인」 - 병합 대기에서는 리뷰를 돌리지 않으니 리뷰하지 않았다고 적는다.
    **CI 에서 나오지 않은 까닭**(다른 커밋/반박/리뷰를 건너뜀 - 설정 파일/크기/빈 범위/작업트리/리뷰 실패, 리뷰 지적 - 반복/상한 …)은 CI 가 바뀌어도 글을 그대로 둔다.
    다만 **통과에서 실패로 뒤집히면**(통과 -> 실패, 통과 -> 다시 도는 중 -> 실패 - 뒤쪽의 기억 `#rerunAfterPass` 는 메모리에만) 까닭 그대로 같은
    상태로 다시 들어가 대기 세대를 올리고, 알림 둘째 줄에 `ciTurnedFailedNote`
    「⚠️ 앞 알림 뒤 CI 가 실패로 바뀌었습니다: … — 앞 알림의 병합 버튼은 더 받지 않습니다.」를 실어 한 번 다시 알린다(「CI: 통과」가 실린 앞 알림의 [병합]
    버튼/확인 카드가 실패한 PR 에 먹지 않게).
    통과한 적 없이 도는 중 -> 실패(충돌로 넘어온 세션 등)/이미 실패인 표시/실패 -> 통과는 표시만 조용히 고친다) -> DIRTY -> CI. 결과를 쓰는
    `#apply` 는 다시 읽기 + 상태/`head_sha` 비교 + 전이를 await 없는 한 구간에서 하고, 그 사이 바뀌었으면 버린다.
    같은 세션은 한 번에 하나(`#checking`), 읽기 실패는 세션을 그대로 두고 같은 오류를 한 번만 남긴다 - 실패가 `issue_ci_timeout_min` 넘게
    이어지면(토큰 만료/저장소 이동 …, `#readKeepsFailing`) CI_WAIT 는 MERGE_WAIT(`reasonReadFailed`),
    MERGE_WAIT 는 상태를 두고 한 번 알린다(그동안 GitHub 쪽 병합/닫힘을 알아채지 못한다).
    읽히면 다시 잰다.
    `ci_detail` 은 바뀌었을 때만 쓴다(`updated_at` 이 1분마다 바뀌지 않게).
  - **head 비교**: GitHub 의 head 가 `head_sha` 와 다르고 `pushed_shas` 에도 없으면 남의 커밋 -> `head_sha` 를 바꾸고 새
    head 의 체크로 `ci_detail` 을 적어 MERGE_WAIT(`reasonForeign` - MERGE_WAIT 였으면 같은 상태로 다시 들어가 대기 세대가 오르고 앞 버튼은 먹지 않는다).
    `pushed_shas` 안에서 `head_sha` 보다 **뒤에 적힌** SHA 면 봇의 뒤따르는 커밋이다(C7 - 아래 PR_FIXING: 푸시 전에 적어 두므로,
    푸시한 뒤 `head_sha` 를 옮기기 전에 재기동했거나 푸시 응답만 잃은 경우) -> CI_WAIT/MERGE_WAIT 에서만 `botHead`: `head_sha` 를
    옮기고 CI 를 처음부터(pending).
    MERGE_WAIT 였으면 CI_WAIT 로 돌아가지 않고 같은 상태로 다시 들어가 대기 세대를 올리고 `reasonBotHeadMoved`
    「봇의 커밋(sha7)이 올라가 있음 — CI 를 다시 봅니다」(CI 까닭 - 다음 확인이 이 head 의 체크로 고쳐 쓴다)로 다시 알린다.
    봇이 앞에 올린 SHA 거나 빈 값이면 GitHub 이 새 푸시를 아직 반영하지 않은 것이라 판정하지 않고,
    10분(`NO_RUN_MS`) 넘게 이어지면 MERGE_WAIT(`reasonHeadBehind`).
    화면/알림은 `ci_detail.headSha` 가 지금 head 와 다르면 그 체크를 보여 주지 않는다.
  - **CI 가 있는지**(`#ciPresence`, head 마다 답을 얻을 때까지 - `ci_detail.presence`): 필수 체크(`requiredChecks` -
    rulesets `rules/branches/<branch>` 를 쪽을 넘겨 + 고전 보호, 읽지 못하면 던진다 -> 「있음」.
    「규칙 없음」으로 읽는 것은 둘뿐이다: 규칙 API 가 없는 GHES 의 404, 규칙을 둘 수 없는 요금제의 403 - 무료 요금제의 비공개 저장소는
    `Upgrade to GitHub Pro or make this repository public to enable this feature.` 를
    낸다(`planLacksRules`, 실측 - 이것을 읽지 못함으로 보면 그 저장소는 CI 유무를 끝내 기록하지 못해 검사 명령으로 가는 길이 막힌다)) -> 이 PR 에서
    도는 워크플로(`ci.ts` 의 `workflowsApplying` - head 의 `pull_request`(base 로 거름)/`push`(PR 브랜치로 거름,
    태그만 받는 것은 빼고, paths 는 PR 전체 diff 로 어림)와 base 의 `pull_request_target`,
    꺼진 워크플로만 뺀다(`disabledWorkflows` - 쪽 끝까지, 못 읽으면 아무것도 빼지 않는다) - 그래서 이 PR 이 처음 더한 워크플로도 「있음」, 읽지 못한 YAML 도 「있음」.
    `branches`, `paths` 거르기(`matchList`)는 `Bun.Glob` 으로 보되 GitHub 의 문법과 뜻이 갈리는 패턴(`?`, `+`, `{}`,
    `**.js` 처럼 조각을 통째로 차지하지 않는 `**` …)은 「모름」이고 모름은 「돈다」로 읽는다.
    워크플로 YAML 이 100개(`MAX_REF_FILES`)를 넘으면 `filesAt` 이 일부만 주지 않고 던진다 -> 확인 실패 = 「있음」) -> 다른 CI
    파일(`OTHER_CI_FILES` - Jenkinsfile/`.circleci/config.yml`, `.travis.yml`, `azure-pipelines.yml`) -> 없음.
    확인이 실패하면 그 판정만 「있음」(`PRESENCE_UNKNOWN` - 못 읽었는데 「없음」이면 로컬 검사의 통과로 보일 수 있다)으로 보고 기록하지 않는다 - 다음
    확인이 다시 묻는다(한 번의 502 가 그 head 내내 굳지 않게).
    브랜치 이름이 든 REST 경로는 `branchPath`(`/` 는 두고 조각마다 인코딩 - GitHub 문서에 `%2F` 를 쓰라는 곳이 없다).
    판정 앞에서 `origin/<base>` 를 받고(`fetchBase` - 실패하면 이번 판정만 건너뛰고 다음 확인에서 다시, CI 상한을 넘게 이어지면 사람에게).
  - **CI 판정**(`ci.ts` 의 `rollupVerdict`): 필수 체크가 있으면 그것만, 없으면 전부.
    **통과한 체크라도 그 워크플로 실행이 끝나지 않았으면 pending**(`suiteRunning` - Actions 는 작업이 시작될 때 체크를 만들어,
    `needs:` 로 이어진 뒤 작업의 체크가 아직 없는 틈에는 「있는 체크가 모두 통과」로 보인다.
    워크플로 실행이 딸린 suite 만 본다 - 앱의 suite 는 QUEUED 로 남기도 한다).
    failure -> 실패한 Actions 체크 앞 셋의 로그 끝 200줄(`jobLogTail` - 작업 id 는 체크 주소 `…/job/<id>` 에서 먼저
    읽고(`jobIdOf` - GraphQL `databaseId` 는 32비트) 302 로 받은 서명 주소를 https(시험은 127.0.0.1 http)만,
    **토큰 없이**, 끝 2MB. 받는 양이 64MB 를 넘으면 로그 없음 - 거기까지의 끝은 로그의 끝이 아니다) -> 수정 차례(같은 head/같은 실패 이름이면 앞에서 받은 로그를 그대로 쓴다).
    실패가 모두 취소(CANCELLED)/낡음(STALE)이면 고칠 코드가 없으니 회차를 쓰지 않고 MERGE_WAIT(`reasonCancelled` - `ci.ts` 의 `cancelledOnly`).
    success -> 리뷰 차례(`#onPass` - 아래 「PR 리뷰」: 통과 상태로 CI_WAIT 에 머물다 칸이 나면 PR_REVIEWING. 리뷰 수준이 off 면
    MERGE_WAIT `REASON_REVIEW_OFF` 「CI 통과 — 리뷰 꺼짐, 사람 확인」).
    pending 이 `issue_ci_timeout_min` 을 넘으면 MERGE_WAIT(시간 초과).
    CI 가 있는데 체크가 10분 안에 안 생기면 MERGE_WAIT(`REASON_NO_RUN`).
    DIRTY 는 판정보다 먼저 MERGE_WAIT(`REASON_DIRTY` - 봇의 충돌 해결은 4b(3.8.0) 몫이다.
    글은 「…(봇의 충돌 해결은 다음 판)」).
    **CI 가 없으면** 2분 유예(`NO_CI_GRACE_MS`) 뒤 **명시한 검사 명령만**(프로젝트 설정 `verifyCommand` -> `.env` 의
    `ISSUE_VERIFY_COMMANDS` - `VerifyService.configuredCommand`,
    빌드 도구 자동 감지는 쓰지 않는다)을 로컬 검사 줄(`submitSerial('pr-local-check')` - 한 번에 하나)에서 기준 브랜치를
    받고(`fetchBase`) 충돌을 본 뒤(`mergeTreeConflicts`) 임시 검사 작업트리(`checkTree` - PR head 에 `origin/<base>`
    를 커밋 없이 합친 detached worktree. `conflicted` 는 합치지 못한 경로가 남은 진짜 충돌뿐이고 다른 실패는 던진다)에서 돌린다.
    명령이 없으면 MERGE_WAIT(`REASON_NO_CHECKS`), 통과면 CI 통과와 같이 리뷰 차례(`ci_state` 는 local_success - 리뷰 수준이
    off 면 MERGE_WAIT `REASON_LOCAL_REVIEW_OFF`), 실패면 수정 차례.
    명령이 시작조차 못 했으면(셸을 띄우지 못함 - 검사의 「실행 불가 — 건너뜀」) 실패로 읽지 않고 MERGE_WAIT(`reasonLocalNotRun` - 돌지도 않은
    명령을 고치라며 수정 회차를 쓰지 않게).
    판정이 예외로 끝나면(작업트리/검사 준비 등) 활동 로그에 ERROR 한 번 남기고 MERGE_WAIT(`reasonCheckError` - CI_WAIT 에 1분마다
    오류만 쌓이며 남지 않게, `#judgeFailed`).
  - **PR_FIXING**(`#prFix` - 일감 `PrFixJob` 은 CI 실패 `ci`, 리뷰 지적 `review`(그 리뷰 행의 id),
    사람 피드백 `human`): CI 실패 세션은 칸이 나면 NEW/READY 보다 먼저(`#startNextIfIdle`, 오래된 순 - 그다음이 PR 리뷰) 집고,
    회차는 집을 때 센다(`ci_fix_rounds` - 상한이면 MERGE_WAIT `reasonFixMax`).
    작업트리(없으면 PR 브랜치에서 다시) -> 원격과 맞춤(`GitRunner.syncToRemote` - CI 수정은 ff 만,
    안 올린 변경이 있거나 갈라졌으면 MERGE_WAIT `reasonSyncFailed`,
    맞춘 뒤 남의 커밋이 보이면 MERGE_WAIT. 사람 피드백은 작업트리가 지금 head 위면 안 올린 변경을 그대로 잇고,
    아니면 `known`(지금 head/`pushed_shas`)을 넘겨 hard 로 맞추되 원격 머리가 그 밖이면 아무것도 건드리지 않고 `foreign` ->
    MERGE_WAIT 「다른 커밋이 PR 에 또 들어옴」, 버린 변경은 활동 로그/프롬프트에.
    사람의 피드백은 지금 보이는 head 를 받아들인 것으로 `pushed_shas` 에 더한다) -> 같은 수정 세션을 잇는다(없으면 새 세션 + 범위 diff 2만 자,
    `isSessionMissing`) -> 바뀐 것이 없으면 `## 반박` 과 함께 MERGE_WAIT(`reasonRebuttal`).
    앞 회차가 남긴 안 올린 변경이 있으면 회차 전후의 작업트리 diff 를 견준다 - 이번 회차에 바꾼 것이 없고 `## 반박` 을 적었으면 남은 변경을 「반영」으로 올리지
    않고 MERGE_WAIT(`reasonRebuttalLeft` - 반박 + 남은 파일),
    반박이 없으면 「이어서 진행」으로 보고 올린다(프롬프트에 남은 파일을 알린다 - `leftoverNote`) -> 봇 검사(실패면 「PR 검사 반영」으로 한 번 더) ->
    **C7(가)**: `GitRunner.commitFollowUp`(같은 브랜치에 커밋 만들기) -> `#stillFixing` 으로 다시 읽은 새 객체에 그 SHA 를
    `pushed_shas` 에 **먼저** 적고 -> `pushFollowUp`(강제 푸시 없음,
    실패면 커밋을 풀어 변경을 작업트리에 돌려놓는다 - 적은 SHA 는 빼지 않는다: 원격이 받았는데 응답만 잃었으면 그 head 를 봇의 것으로 읽어야 한다.
    `commitAndPushFollowUp` 은 둘을 잇는 감싸개로 남았다) -> 새 head 로 CI_WAIT(`#toCiWait` 는 이미 적힌 SHA 를 겹쳐 적지 않는다).
    실행 이름(활동 로그 `▶ <이름> 시작` - 화면 스테퍼가 CI 칸으로 묶는다)은 「CI 수정 N회차」/「리뷰 지적 반영 N회차」/「PR 피드백 반영」/「PR 검사 반영」.
    실패(시간 초과/오류/한도/커밋 실패 `reasonCommitFailed`/푸시 실패 `reasonPushFailed`)는 실패로 닫지 않고 MERGE_WAIT(까닭은 `wait_reason`).
    모든 `await` 뒤에 `#stillFixing` 으로 다시 읽는다(중단/GitHub 쪽 끝맺음이 상태를 가져간다 - 자리를 기다리던 수정은 차례가 오면 버린다).
  - **MERGE_WAIT 의 답**(`#mergeWaitReply`): 「병합」(`병합`, `머지`, `merge`,
    `texts.ts` 의 `MERGE`)은 **보여 준 head SHA 로만** 병합한다 - 메신저 글 「병합」은 바로 병합하지 않고 지금 head 를 실은 확인
    카드(`notifier.sendConfirm` - 알림함에는 남기지 않는다)를 보내고 카드의 [병합]이 그 SHA 를 실어 온다.
    화면은 `POST /api/issues-merge {sessionId, sha}`(`mergeFromPage` - MERGE_WAIT 이고 SHA 가 지금 head 일 때만, 아니면 `ok:false`).
    이 라우트는 `fromPage` 만 받는다(Origin 없는 호출은 200 `{ok:false, result:'병합은 화면의 「병합」 버튼으로만 합니다.'}`,
    `MAINTAIN_DENIED_APIS` 에도 있다).
    화면 입력칸(`injectReply`)의 「병합」은 버튼 안내와 함께 거부한다.
    「진행」/「검증」은 병합이 아니다 - 화면은 `MERGE_WAIT_INPUT_ONLY`(「전달했습니다」가 없어 화면이 오류로 보이고 입력을 남긴다),
    메신저는 받지 않고(`IGNORED`) 메신저의 답 꼴과 화면 버튼을 함께 안내한다(`#refuseInMergeWait`).
    그 밖의 글은 피드백 -> PR_FIXING(사람이 부른 수정 - `feedbackRounds` 만 올리고 자동 회차는 세지 않는다, 칸을 기다린다).
    병합/상태/diff/중단 답은 칸을 기다리지 않는다(`submitFor(…, { slot: false })`).
    diff 는 범위 diff(`origin/<base>...<head>`, `rangeDiff` - `diffFor` 가 `{diff, head, missing}` 를 준다.
    PR 단계에서 head 커밋이 기준 clone 에 없으면(남의 커밋 - PR 확인은 GitHub API 만 읽는다) PR 브랜치를
    받아(`fetchBase(기준 clone, 브랜치)`) 다시 해 보고, 그래도 없으면 `missing` - 봇의 첫 커밋 diff 로 대신하지 않는다.
    끝난 세션만 첫 커밋으로 물러선다).
  - **사람 병합**(`#humanMerge`, Claude 를 쓰지 않아 사용량 한도와 무관 - 몸통은 자동 병합과 함께 쓰는
    `#mergeCore(id, sha, {kind: 'human', from: MERGE_WAIT, method})`,
    아래 「자동 병합」): MERGING 으로 옮기고 -> 병합 방식(프로젝트 설정 `mergeMethod` -> 저장소가 허용하는 것 중 merge -> squash ->
    rebase, `pickMethod`) -> 다시 읽어 중단이면 병합 요청을 보내지 않고 닫는다 -> 시도 SHA/시각/종류를 DB 에
    남긴다(`merge_attempt_sha`, `merge_attempt_at`, `merge_attempt_kind='human'` - 응답을 못 받거나 재시작해도 그
    head 로 병합된 것을 보면 `human_button`.
    시도 기록 셋은 `clearAttempt` 하나로 지운다) -> `mergePullRequest`(그 SHA 로 - 사이에 들어온 커밋은 GitHub 이 409 로 거부).
    병합되지 않았으면 PR 을 다시 읽어 병합돼 있으면 끝맺음(병합된 head 가 시도한 SHA 면 `human_button`,
    아니면 `#mergeKindOf` - 그 사이 들어온 커밋째 GitHub 에서 병합된 것을 버튼의 병합으로 적지 않는다),
    409(HEAD_CHANGED - 시도 기록을 지운다)/응답 모름(5xx/연결 끊김)은 CI_WAIT 로(⚠️ 알림 - 다음 확인이 다시 본다.
    응답 모름은 시도 기록이 남아, 같은 head 면 CI 가 통과든 실패든 리뷰/자동 수정 없이 병합 대기로 돌아온다 - 아래 PR 리뷰의 `#mergeTried`),
    405/422/403 은 까닭과 함께 MERGE_WAIT(`reasonMergeFailed` - GitHub 의 문구를 싣고,
    405 면 「병합 방식(설정 → 대상 프로젝트)·브랜치 보호·승인 조건을 확인하세요」, 다른 방식으로 저절로 다시 시도하지 않는다).
    예상하지 못한 예외는 MERGE_WAIT(`reasonMergeError`).
    어떻게 끝나든 중단 표시를 지운다(`#mergeGuarded` 의 finally).
  - **병합 뒤**(`#afterMerge` - 봇/사람/GitHub 쪽 병합 모두): 이슈에 「`<기준 브랜치>` 에 병합됨 (#PR, SHA7)」 코멘트 + 닫기,
    브랜치 지우기(`issue_delete_branch` 이고 저장소의 `delete_branch_on_merge` 가 꺼졌을 때 - 켜졌으면 GitHub 이 지운다),
    작업트리 정리 -> DONE(`merged_at`, `merge_sha`, `merge_kind`).
    각 바깥 호출의 실패는 ERROR 이벤트만 남기고 DONE 으로 간다.
    끝맺다가 재기동으로 끊긴 세션(MERGING -> 재기동 -> 병합 대기 -> 다음 확인이 다시 여기로)은 이미 적은 `merge_kind`/시각을 두고 이슈 코멘트를 다시
    달지 않는다(`#mergeKindOf` 도 적힌 판정을 먼저 쓴다 - `unexpected` 가 `human_github` 로 덮이지 않게).
    기준이 개발 브랜치가 아니면(hotfix) 완료 알림에 「개발 브랜치에도 반영이 필요한지」를 단다.
  - **GitHub 쪽 끝맺음**(`#githubEnded`): 확인이 병합을 보면(`#mergeKindOf`) 시도 기록과 같은 head 면 시도한
    쪽(`merge_attempt_kind` 가 auto 면 `auto` - 다만 GitHub 의 병합 시각(`PullStatus.mergedAt`)이 시도 뒤
    2분(`AUTO_ATTEMPT_WINDOW_MS`)보다 늦으면 응답을 못 받은 자동 병합이 아니라 그동안 사람이 GitHub 에서 한 병합으로 본다(PR #33 리뷰),
    human/NULL(옛 행)이면 `human_button`), MERGE_WAIT 였으면 `human_github`,
    CI_WAIT/PR_FIXING/PR_REVIEWING 이었으면 `unexpected`(⚠️ 「예상하지 못한 병합」 - 자동 병합 모드가 on 이면 그 저장소의 자동 병합을
    멈춘다, 아래 「자동 병합」) - 상태를 동기로 MERGING 으로 바꾼 뒤 끝맺음을 그 세션 줄(`slot:false`,
    돌던 작업이 없으면 바로)에 - 칸을 기다리던 피드백 수정 뒤에 밀리지 않고, 그 수정은 차례가 오면 버린다.
    병합 없이 닫혔으면 ABORTED(브랜치는 남긴다).
  - **중단**(`#requestAbortPr` -> `#abortPr`): ABORTED 로 먼저 옮기고 -> PR 에
    「:robot: 자동 처리 중단 (까닭) — PR·브랜치는 그대로 둡니다.」 코멘트 -> 작업트리만 지운다(원격에 맞추지 않는다,
    이슈는 닫지 않는다) -> 「중단됨 … PR·브랜치는 남겼습니다: (PR 주소) / 다시 시작: 이슈 …」.
    돌고 있는 작업이 없으면(CI_WAIT/MERGE_WAIT/자리를 기다리는 피드백) 줄을 기다리지 않고 바로,
    이 세션의 작업이 돌고 있으면 표시 + Claude 를 끝내고 그 작업이 물러난 뒤(`submitFor(#abort, { slot: false })`),
    MERGING 이면 표시만(「병합 호출 중입니다. 호출이 끝나면 병합되지 않았을 때만 중단합니다.」) - 병합됐으면 DONE(활동 로그 「중단 요청이 늦어 이미 병합됨」),
    GitHub 이 거부했으면 ABORTED, 응답을 못 받았으면(UNKNOWN) 다시 읽어 「아직 병합 전」이어도 적용하지 않고(GitHub 이 늦게 병합을 끝낼 수 있다 -
    시도 기록을 둔다) ⚠️ 알림 뒤 CI_WAIT(`#abortNotApplied`).
    푸시 직후(PUSHING -> CI_WAIT 사이)에 온 중단은 `#push` 가 CI_WAIT 로 옮긴 바로 뒤에 닫는다.
  - **재촉**: 병합 대기는 대기마다 재촉하지 않고 하루 한 번 묶음(`#mergeDigest` - `merge_wait_since` 부터 6시간 넘게 기다린 것,
    `ISSUE_WAIT_REMIND_MS=0` 이면 없음, 알림함 수준은 wait).
    `merge_wait_since` 는 병합 대기에 들어갈 때(`#toMergeWait`/남의 커밋으로 다시 들어갈 때)만 적는다 - `updated_at` 은 10분 확인이 바꾼다.
