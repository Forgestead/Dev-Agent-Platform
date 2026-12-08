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

# 이슈 에이전트: PR 뒤 자동화의 자동 병합

- **자동 병합**(3.7.0 - `issue/merge-gate.ts`(순수 함수: 위험 경로/범위 모양/관문 판정/까닭/알림 줄),
  `agent-service.ts` 의 `#afterReviewPass`, `#mergeGate`, `#autoMerge`, `#mergeCore`,
  설정 `issue/automation.ts`, 통계 `issue/stats.ts`.
  설정은 `bot_setting` 의 `issue_auto_merge`(off/observe/on,
  기본 **observe** - 모르는 글은 기본값)/`issue_merge_daily_cap`(10,
  0~100 - 0 이면 관문은 평가하지만 병합하지 않는다)/`issue_max_diff_lines`(500, 1~20000)/`issue_max_diff_files`(30,
  1~500) - 이 셋은 비었으면 기본값, 손으로 고친 이상한 값이면 가장 엄한 값(`min` - `gateNum`,
  PR #33 리뷰)/`issue_risk_paths`(사용자가 **더하는** 위험 경로 줄,
  기본 빈 글 - 고정 목록 `RISK_PATHS_BUILTIN` 은 코드에 있고 지울 수 없다)/`issue_auto_merge_paused`(멈춘 저장소 JSON
  `[{project, at, reason}]`)/`issue_merge_policy_at`(정책 시각, 밀리초 글)과 프로젝트 설정의 `autoMergeDeploy`.
  `.env` 키 없음, 구성 묶음에 넣지 않는다(내보내지도 받지도 지우지도 않는다)):
  - **쓰기**: `POST /api/issue-automation` 의 `which=autoMerge` + `value`(off/observe/on,
    그 밖 400) / `which=mergeDailyCap|maxDiffLines|maxDiffFiles` + `value`(정수가 아니면 400,
    범위 밖이면 저장하지 않고 `ok:false`) / `which=riskPaths` + `value`(글 전체 - 빈 글 = 사용자 줄 없음.
    한 줄이라도 받을 수 없으면 아무것도 저장하지 않고 `ok:false` 「위험 경로를 저장하지 않았습니다(n번째 줄): …」,
    끝에 `/` 가 없는 줄이 있으면 답에 「그 이름의 파일에만 맞습니다」) / `which=mergeResume` + `project`(멈춘 저장소가 아니거나 멈춘 목록이 깨졌으면 `ok:false`).
    프로젝트 설정은 `POST /api/project-settings` 의 `autoMergeDeploy=true|false`(빈 값 = 보내지 않음, 그 밖 400 - 켰을 때만 저장값에 남는다.
    화면은 체크 상자를 바꿨을 때만 싣는다).
    **모두 `fromPage` 만 받는다**: 아니면 200
    `{ok:false, result:'자동 병합 설정은 화면에서만 바꿉니다.'}`(`AUTO_MERGE_PAGE_ONLY` - 형이 틀린 입력의 400 이 먼저다.
    프로젝트 설정은 `autoMergeDeploy` 가 실린 요청 전체를 거부하고, 브랜치/검사 명령만 바꾸는 요청은 Origin 없이도 지금처럼 받는다).
    두 경로는 `MAINTAIN_DENIED_APIS` 에도 든다(`agent-tools` 시험).
    조회 `GET /api/issue-automation` 은 모드/숫자 셋/`riskPaths`, `riskPathsBuiltin`, `mergePaused`,
    `autoMergeNote`(`automation.ts` 의 `autoMergeNote` - 자동 병합이 돌지 않거나 모든 PR 을 보류하는 까닭 한 줄,
    모드 off 면 null. 순서: `ISSUE_ENABLED` -> `ISSUE_CREATE_PR` -> PR 뒤 자동화 -> 리뷰 수준 off -> 위험 경로 저장값 깨짐
    -> 멈춘 목록 깨짐 -> 정책 시각 깨짐 -> on 인데 하루 상한 0)를 더 준다.
    모드가 off 가 아닐 때 PR 뒤 자동화를 끄거나 리뷰 수준을 off 로 저장하면 답에 「 — 자동 병합 관문도 돌지 않습니다」를 붙인다.
  - **정책 시각**(`issue_merge_policy_at`): 관문을 약하게 만든 저장마다 `mergePolicyLog` 의 `weakened` 가
    `touchPolicy(now)` 를 먼저 쓰고 알린다 - 알림함(system/warn, 제목 「자동 병합 설정이 바뀜: 무엇 → 무엇」,
    본문 「이 시각 전에 PR 을 올린 세션은 자동 병합하지 않고 사람에게 넘깁니다.」, 링크 `/settings#s=automation`,
    프로젝트 설정이면 `#s=projects&p=…`) + 메신저 `[봇] …`(시스템 알림 유형, 600자).
    글에는 고정 문구 + 값(모드/수/저장소/브랜치 이름)만 - 검사 명령의 글/토큰/경로는 싣지 않는다.
    **약하게 만드는 것**: 모드 on 이 아님 -> on, 숫자 셋 올림, 사용자 위험 경로 줄 빠짐(받을 수 없던 저장값을 고친 것도 - `setRiskPaths` 의
    `removed`, `repaired`), `mergeResume`, 프로젝트의 개발/배포 브랜치 변경/**검사 명령 정함/바꿈/지움**(CI 없는 PR 의
    「검사 명령 통과」를 만든다 - 계획에 없던 것)/`autoMergeDeploy` 켬(`projects.ts` 의 `projectPolicyChanges` - 화면
    API(Origin 없는 요청 포함)/구성 묶음 가져오기(알림 머리 「구성 묶음 가져오기 — 」) 어디서 저장하든 `IssueProjects.setOnPolicyChange` 가 부른다.
    프로젝트를 더할 때의 개발 브랜치 자동 감지는 시각만 옮기고 알리지 않는다), 리뷰 수준 medium -> low 와 off ->
    low/medium(`which=reviewLevel` - off 동안 CI 를 기다리던 세션도 관문을 받게 된다.
    medium -> off -> low 로 나눠 바꿔도 오른다, PR #33 리뷰.
    off 로 내리는 것은 관문이 돌지 않아 약해지지 않는다), PR 리뷰 모델/노력의 실효값이 약해짐(`AgentSettings.setOnReviewWeakened` - 모델
    급이 내려가거나(fable/opus > sonnet > haiku, 목록에 없는 모델로 바뀌면 약해짐) 노력이 낮아짐(`reviewWeakened`).
    리뷰 칸을 정하지 않았으면 테스트 모델을 따르므로 테스트 모델을 바꿔도 걸린다.
    화면 저장과 구성 묶음 가져오기, 알림 링크 `#s=agent`), PR 리뷰 규칙(`SkillService.reviewRules()` 에 싣던 절 `## 이름` +
    본문)이 하나라도 그대로 남지 않음 - 고침/끔/지움/단계 뺌, 새 규칙이 상한(6,000자)을 채워 앞의 규칙을
    밀어냄(`SkillService.setOnReviewRulesChange` - 화면 저장/삭제와 구성 묶음 가져오기, 알림 링크 `#s=skills`.
    규칙을 새로 더하기만 한 것은 아니다).
    끄는 쪽(모드 내림/숫자 내림/`autoMergeDeploy` 끔)은 옮기지 않는다.
    관문은 `pr_opened_at` 이 이 시각보다 뒤인 세션만 받는다 - 자기 PR 을 위해 설정을 풀어도 그 PR 은 사람에게 간다.
    적힌 적이 없으면 null(걸지 않음), 손으로 고친 이상한 값은 무한대(모두 걸림).
  - **언제**: 리뷰 통과 가지 한 곳(`#prReview` -> `#afterReviewPass`).
    PR 뒤 자동화가 꺼졌으면(설정/세션 - `#gateSkipped`) `REASON_AUTOMATION_OFF`, 모드 off 면 `REASON_REVIEW_PASSED` 로 평가 없이 병합 대기.
    그 밖의 길(이미 리뷰한 head 로 돌아옴/늦은 통과/병합 대기를 거침/병합을 시도함)은 관문을 다시 열지 않는다(`#reviewedReason` 이 적힌
    `merge_gate` 로 까닭만 다시 만든다 - 기록이 없으면 「관문 평가 없음」 보류).
    관문 전체를 감싸 예외(PR 상태를 읽지 못함 포함)는 「관문 평가 오류」 보류(on 은 `reasonGateHeld`,
    observe 는 `reasonObserveHold` - 「리뷰가 온전히 돌지 않음」으로 적지 않는다.
    이때는 `merge_gate` 를 쓰지 않는다).
  - **순서**(`#mergeGate`): ① 느린 것 - 범위 모양(`GitRunner.rangeShape(dir, mb)` - 리뷰 전 확인이 고정한 merge-base 로
    `--raw -z --no-renames`, `--numstat -z` 와 diff 바이트 수, 2MB(`RANGE_BYTES_MAX`)에서 끊고 null),
    개발/배포 브랜치(`IssueProjects.branchBasis` -> `{dev, devSaved, deploy, deployGuessed}`),
    이슈(`github.issue`), 병합 방식(`mergeOptions` + `pickMethod`).
    읽기 실패는 그 항목의 걸림(오류 종류 이름만 남긴다), await 뒤마다 `#stillGating`(리뷰 중/같은 head - 아니면 아무것도 쓰지 않고 물러난다) ->
    ② **맨 마지막에 `pullStatus`** - mergeState 가 UNKNOWN 이면 10초(`GATE_UNKNOWN_WAIT_MS`) 뒤 다시, 두 번까지(판정은 마지막 응답 하나로.
    기다림은 `#gateWaits` 의 AbortController 라 중단/`#killReview` 가 깨운다.
    `sleep` 은 의존으로 받는 `platform/sleep.ts` - 보통 타이머, 끊기면 조용히 풀린다) -> ③ await 없는 한 구간: 다시 읽어 리뷰 중/같은
    head 인지 보고, 응답이 이미 병합/닫힘이면 `#githubEnded`(PR_REVIEWING 에서 본 병합은 `unexpected`),
    `#gateSkipped` 를 한 번 더, 동기 항목(모드/`merge_manual`/병합 시도/정책 시각/멈춤/하루 수)을 여기서 읽어 `judgeGate` ->
    `merge_gate` 와 전이를 함께 쓴다 - on/모두 통과면 시도 기록(`merge_attempt_sha`, `_at`,
    `_kind='auto'`) + MERGING -> `#autoMerge`, 아니면 `#toMergeWait(gateWaitReason(…))`.
    병합 요청에는 관문이 본 head SHA 를 보낸다(사이에 든 커밋은 GitHub 이 409 로 거부).
  - **항목**(`judgeGate` - 앞에서 걸려도 일곱을 모두 본다(관찰 통계가 항목별로 센다).
    detail 은 고정 문구 + 값(브랜치/수/SHA 7자/체크 이름/경로, 앞 다섯)만): ① `target` 「자동 병합 대상」 - PR 의
    base(`PullStatus.baseRef`) = 세션 `base_branch` = 지금의 개발 브랜치,
    `autoMergeDeploy` 가 꺼졌으면 개발 브랜치가 프로젝트 설정에 **저장돼 있고**(추측/기본 브랜치면 「개발 브랜치를 프로젝트 설정에 정하세요」) 배포 브랜치와
    다르다, 아직 대상 프로젝트(`targetProject` - 대상에서 뺀 저장소의 진행 중인 PR 은 걸린다, PR #33 리뷰), hotfix 아님,
    `merge_manual` 아님(「병합 대기를 거친 세션」), `#mergeTried` 아님, 이슈가 열려 있음(읽지 못하면 걸림, 라벨은 보지 않는다),
    `pr_opened_at` 이 있고 정책 시각보다 뒤 ② `same` 「같은 변경」 - head 가 `pushed_shas` 에 있음,
    `ci_detail.headSha` = head 이고 `ci_state` 가 success/local_success, 이 head 의 리뷰 행이 pass,
    응답이 OPEN/병합 안 됨, 응답의 head = head ③ `ci` 「CI 통과」 - `checksError` 면 걸림,
    필수 체크(`ci_detail.presence`)로 본 `rollupVerdict` 가 success,
    체크가 하나도 없으면 `ci_state` 가 local_success 일 때만(검사 명령 통과 뒤 체크가 생겨 도는 중이면 걸림) ④ `review` 「리뷰 통과」 -
    pass, `engine === 'code-review'`(내장 리뷰어의 통과는 걸림 - 관찰 통계로 본 뒤 푼다.
    실제 GitHub 실측(2026-12-07): 개발 브랜치(`develop`)로 가는 PR 에서 medium `/code-review` 가
    `git diff origin/HEAD...HEAD`(기본 브랜치 `main` 기준)만 읽고 범위 diff 를 읽지 않아 내장 리뷰어로 넘어갔고 관문은 보류했다 - 켬에는
    준 범위만 읽는 low 를 권한다), `denials === 0`(권한 거부만 - 돌았다가 실패한 명령(`toolErrors`)은 보지 않는다, 3.7.1),
    low 면 범위에 시험 파일이 없음 ⑤ `risk` 「위험 규칙」 - 이진 파일, 서브모듈(gitlink), 심볼릭 링크, 모드 변경(새 실행 파일 포함),
    줄 수 > `maxDiffLines`, 파일 수 > `maxDiffFiles`, diff 바이트 > `maxDiffLines × 200`(`BYTES_PER_LINE` -
    한 줄짜리 큰 파일) 또는 2MB 넘침, 위험 경로 규칙을 읽지 못함, 위험 경로에 맞는 파일 ⑥ `state` 「병합 가능 상태」 - `mergeStateStatus` 가
    CLEAN/HAS_HOOKS 만(`MERGEABLE_STATES` - BEHIND/BLOCKED/DIRTY/UNSTABLE/UNKNOWN/null 은 걸림.
    BEHIND 따라잡기/DIRTY 충돌 해결은 4b(3.8.0)) ⑦ `brake` 「브레이크」 - 멈춘 목록이 깨졌거나 이 저장소가 멈춤,
    오늘 자동 병합 수(`#todayAutoMerges` - 이 PC 시간대의 자정 뒤 `merge_kind='auto'` 로 DONE 된 세션 + 결과를 아직 모르는 다른
    세션의 자동 병합 시도: 시도 종류 auto 로 MERGING 이거나, 오늘 시도해 응답을 받지 못하고(UNKNOWN) 시도 기록을 남긴 채 PR 단계에 있는 세션 -
    GitHub 이 늦게 병합할 수 있다)가 하루 상한 이상.
  - **위험 경로**(`normalizeRiskPattern` - 저장 때와 판정 때 같은 함수): 줄마다 앞뒤 공백을 떼고 빈 줄/`#` 줄은 무시,
    `/` 로 시작하면 저장소 루트 기준(앞 `/` 를 뗀다), 아니면 `**/` 를 붙인다, 끝이 `/` 면 `**`(폴더째), 소문자로 견준다(`*` 는 점 파일에도 맞는다).
    끝에 `/` 가 없는 이름은 그 이름의 **파일**에만 맞는다.
    거부(저장하지 않고 줄 번호): `!` 로 시작(빼기 없음 - 더하기만), `?`, `+`, `{}`, `[]`, `\`, 빈 조각/`.`, `..` 조각,
    조각을 통째로 차지하지 않는 `**`, 200자 초과(`RISK_PATTERN_MAX_CHARS`), 100줄 초과(`RISK_LINES_MAX`).
    저장된 줄이 규칙에 맞지 않으면(옛 값/손으로 고친 값) 관문은 그 항목을 걸림으로 본다(한 줄만 빼고 보면 그 줄이 지키던 경로가 조용히 빠진다).
    고정 목록: DB(마이그레이션/`*.sql`, `db/schema*`), CI/훅, 빌드/작업 실행기,
    시험 실행기/번들러/린트 설정(`vite.config*` 도 - Vitest 가 그 안의 `test` 블록을 읽는다, PR #33 리뷰), 여러 생태계의 의존성/lock,
    에이전트 지침(`CLAUDE.md`, `AGENTS.md`, `.claude/**`), 비밀/키(`.env*`, `*.pem` …), 배포 설정(Dockerfile/compose/tf/k8s/helm …).
    `scripts/**` 는 넣지 않았다(걸리는 PR 이 너무 많다).
  - **까닭**(`texts.ts` - 첫 줄에 항목 이름/detail 을 넣지 않는다): observe 통과 `REASON_OBSERVE_WOULD_MERGE`
    「CI·리뷰 통과 — 관찰 모드: 자동이었다면 병합, 사람 확인」, observe 걸림 `reasonObserveHold(이름들)`
    「… 관찰 모드: 자동이었다면 보류(…), 사람 확인」, on 걸림 `reasonGateHeld(이름들)` 「CI·리뷰 통과 — 자동 병합 보류(…), 사람 확인」(이름
    다섯까지), 자동 병합을 시도한 커밋 `REASON_AUTO_TRIED_PASSED` 「CI 통과 — 자동 병합을 시도한 커밋이라 다시 하지 않음, 사람 확인」(검사 명령
    쪽은 `REASON_LOCAL_…` - 시도 기록이 지금 head 일 때만 `#reviewedReason` 이 적는다.
    켬인데 관문을 모두 지난 기록으로 까닭을 다시 만들 때(요청 직전 설정 철회/GitHub 거부로 시도 기록이 지워짐)는 `gateWaitReason` 이
    「자동 병합 보류(관문은 지났으나 병합하지 않음)」로 적는다 - 「시도했다」고 적지 않는다, PR #33 리뷰).
    모두 통과 계열(`isPassedReason` 의 `PASSED_PREFIXES`)이라 병합 대기의 늦은 CI 실패를 다시 알린다.
    병합 대기 알림(`#announceMergeWait`)은 통과 계열 까닭이고 관문의 head 가 지금 head 일 때만 둘째 줄부터 관문 줄(`gateLines` -
    「자동 병합 관문(관찰 모드): 자동이었다면 보류」 + 「· 위험 규칙 — 위험 경로: package.json」)을 싣는다.
  - **병합 몸통**(`#mergeCore` - 사람 병합과 함께 쓴다): 사람 병합인데 응답을 못 받은 자동 병합의 시도 기록(auto)이 남아 있으면 먼저 PR 을 한 번
    읽어, 이미 병합돼 있으면 요청을 보내지 않고 그 병합으로 끝맺는다(`#mergeKindOf` - 시도 기록을 사람 것으로 덮은 뒤 405 를 받으면 자동 병합이 사람의
    버튼으로 적히고 하루 상한에서 빠졌다, PR #33 리뷰) -> 다시 읽어 중단이면 보내지 않고 `#abortPr` -> 자동이면 요청 바로 앞에서 모드 on/PR 뒤
    자동화/멈춤을 한 번 더 본다(`#autoMergeWithdrawn` - 바뀌었으면 시도 기록을 지우고 `reasonGateHeld(['설정이 바뀜'])`) ->
    `mergePullRequest(sha, method)` -> 병합됨이면 `#afterMerge(kind 'auto')`.
    실패면 PR 을 다시 읽어 병합돼 있으면 `#mergeKindOf`(시도한 head 면 auto, 아니면 출발이 PR_REVIEWING 이라 `unexpected`).
    **자동 병합의 실패는 늘 사람에게**(사람 병합의 409/응답 모름처럼 CI_WAIT 로 돌리지 않는다 - 계획과 다르게 정한 것): 응답 모름 -> MERGE_WAIT
    `REASON_AUTO_MERGE_UNKNOWN` 「자동 병합의 결과를 모름 — 사람 확인」(시도 기록을 둔다 - 다음 확인이 그 head 로 병합된 것을 보면
    `auto`), 409 -> 기록 지움 + `REASON_AUTO_MERGE_HEAD` 「자동 병합 직전에 PR 이 바뀜 — 사람 확인」,
    405/422/403 등 -> 기록 지움 + `reasonAutoMergeFailed` 「자동 병합을 GitHub 이 거부함(상태: 문구) — 사람 확인」(405 면
    「(병합 방식·브랜치 보호·승인 조건)」).
    `#autoMerge` 는 예상하지 못한 예외를 `reasonAutoMergeError` 「자동 병합 처리 중 오류: … — 사람 확인(병합됐는지는 다음 확인이 봅니다)」로
    MERGE_WAIT(시도 기록은 둔다, 중단 표시는 finally 에서 지운다 - MERGING 에 갇히지 않게).
    완료 알림은 「완료 <대상> 자동 병합 → <기준> (sha7)」 하나(시작 알림 없음).
    Claude 를 쓰지 않으니 사용량 한도와 무관.
    재기동 때의 MERGING 은 사람 병합과 같이 `REASON_MERGE_UNKNOWN` 으로 병합 대기 - 끝맺음의 종류는 시도 종류가 정한다.
  - **예상하지 못한 병합의 멈춤**: `#afterMerge` 가 `merge_kind` 를 처음 `unexpected` 로 적는 자리 한
    곳(`#pauseAfterUnexpected`)에서, 모드가 on 이면 그 저장소를 `issue_auto_merge_paused` 에 넣고(`pauseMerge` - 같은
    저장소는 한 항목(`sameProject`), 목록이 깨져 있으면 덮어쓰지 않는다 - 덮어쓰면 깨진 동안의 모두 보류가 풀린다) 알림 끝에
    「⚠️ 이 저장소의 자동 병합을 멈췄습니다 — 사람이 직접 병합했다면 설정 → 이슈 자동화에서 다시 켜면 됩니다.」를 단다.
    off/observe 는 경고만(멈추지 않는다 - 계획 9-5 가 3-5 를 고쳤다).
    끝맺음 재진입은 다시 걸지 않는다.
    푸는 것은 화면의 「다시 켜기」(`mergeResume` - 정책 시각을 옮기므로 그 전에 PR 을 올린 세션은 사람에게).
  - **통계**(`GET /api/issue-automation/stats?days=` - 1~365,
    숫자가 아니면 30. `issue/stats.ts` 의 `automationStats`,
    읽기만): `pr_opened_at` 이 기간 안인 PR 뒤 자동화 세션 최근 500행으로 `prs`,
    `merged`(auto/humanButton/humanGithub/unexpected),
    `observe`(최상위 평가의 mode 가 observe 인 세션만 - `merge_gate.first` 가 있으면 그것,
    없으면 지금 평가로 `wouldMerge`/그중 사람이 병합(human_button/human_github/unexpected)한 수 `humanMerged`,
    `wouldHold`, `held` 는 걸린 항목 key 별), `reviews`(그 세션들의 `pr_review` 회차/범위 안 important/그 밖/고침/반박),
    `waiting`(기간과 무관하게 **지금** MERGE_WAIT 인 세션 전부의 까닭을 첫 구절로 묶은 상위 10 - 괄호를 벗기고 첫 「 — 」/「:」/「(」에서 자르고
    숫자는 N. 첫 구절이 「…통과」면 둘째 구절의 쉼표 앞까지 남긴다 - 「CI·리뷰 통과 — 자동 병합 꺼짐 / 관찰 모드: 자동이었다면 병합·보류 / 자동 병합 보류」가 한 묶음이 되지 않게).
  - **열**(`0004_auto_merge`): `issue_session.merge_gate`(관문 평가 JSON `MergeGateView` -
    `{headSha, mode, wouldMerge, items[{key, name, ok, detail}], at, first?}`.
    `first` 는 다시 평가했을 때만 붙고 앞 평가의 `first`(없으면 앞 평가 자신)의 `{headSha, wouldMerge, at}` 를 잇는다,
    읽기는 `parseMergeGate`)/`merge_attempt_kind`(auto/human, NULL = 옛 행 = 사람)/`pr_opened_at`, `pr_review.denials`.
    끝난 세션을 다시 시작하면(`restartIfFinished`) 세션의 세 열을 비운다.
    목록(overview)의 가벼운 보기(`recentLight`)는 `mergeGate` 를 null 로 준다(세션 상세에만 - 홈 카드에는 관문이 없다).
  - **C7(가)** 는 위 PR_FIXING/head 비교에 적었다 - 관문의 「같은 변경」이 `pushed_shas` 를 믿으므로 봇의 커밋을 푸시 **전에** 적는다.
  - **남는 위험**: ① 리뷰 주입 - diff/파일 안의 글로 리뷰어를 속이면 on 에서는 그대로 병합된다(관문은 리뷰의 판정을 믿는다).
    그래서 on 은 관찰 통계를 본 뒤에 켠다(모드는 설치 전체에 하나다 - 저장소별로 좁히는 길은 개발 브랜치를 정한 저장소만 대상이 되는 「자동 병합 대상」 항목뿐이다).
    실제 GitHub 에서는 보호 규칙 없는 시험 저장소의 관찰/켬/예상하지 못한 병합의 멈춤까지 봤고(아래 「실제 GitHub 실측」 - 2026-12-07),
    병합 응답(405/409/422)/BLOCKED/BEHIND 는 아직 보지 않았다(`issue:smoke --auto` 는 가짜 GitHub).
    C7 은 가짜 git 으로만 시험했다.
    ② `CLEAN` 은 GitHub 이 합칠 수 있다는 뜻이지 지금의 기준 브랜치와 합친 코드로 CI 가 돌았다는 뜻이 아니다.
    ③ 검사 명령/워크플로가 부르는 스크립트(`scripts/**` 등)는 위험 경로로 다 잡지 못한다.
    ④ 이슈 라벨은 보지 않는다(라벨을 떼도 열린 이슈면 대상).
    ⑤ 정책 시각이 보지 않는 변경: `.env` 의 `ISSUE_VERIFY_COMMANDS`(재시작으로 바뀐다) - 그 전에 올린 PR 도 새 설정으로 관문을 지난다.
    프로젝트를 더할 때의 개발 브랜치 자동 감지는 시각을 옮기므로(알리지 않는다) 다른 저장소의 그 전 PR 까지 보류된다(정책 시각이 설치에 하나라서 - 보류 쪽으로만 틀린다).
    PR 뒤 자동화/리뷰 수준/CI/리뷰 상한 쓰기는 `fromPage` 를 보지 않는다(3.6.x 그대로).
    ⑥ `autoMergeDeploy` 를 켜면 개발 브랜치를 정했는지(`devSaved`)도 보지 않아,
    개발 브랜치를 정하지 않은 저장소는 기본 브랜치(배포 브랜치일 수 있다)로 올린 PR 이 자동 병합된다(화면 안내가 알린다).
    ⑦ 멈춘 목록(`issue_auto_merge_paused`)이 깨지면 화면에서 고칠 수 없다(`mergeResume` 이 덮어쓰지 않는다 - `bot_setting` 을
    손으로 고치거나 지운다) - 그동안 관문은 모든 PR 을 보류한다.
    ⑧ 하루 수는 평가마다 DONE/PR 단계 세션 전부를 읽는다(`findInStates` - 세션이 많아지면 전용 질의가 필요).
    ⑨ 통계의 알려진 차이: `first` 에 항목이 없어 `held` 는 첫 평가가 곧 지금 평가인 세션만 센다,
    관찰 수는 최상위 mode 가 observe 인 세션만(나중에 on 으로 다시 평가된 세션은 빠진다), 관문 평가 오류는 `merge_gate` 가 없어 빠진다,
    자동 병합이 결과를 모른 채 끝난 head 를 사람이 시도 뒤 2분 안에 GitHub 에서 병합하면 `auto` 로 적힌다(그 뒤면 `human_github` - 이 PC
    와 GitHub 의 시계가 2분 넘게 어긋나면 갈림이 틀린다), 끝난 세션을 다시 시작하면 그 세션의 병합 기록이 통계와 오늘 수에서 빠진다.
    ⑩ 「화면에서만」(`fromPage`)은 Origin 머리글로 가리는 것이라 보안 경계가 아니다 - 같은 PC 의 프로그램은 머리글을 꾸밀 수 있고,
    세션의 `curl` 을 막는 금지 목록(`MAINTAIN_DENIED_APIS`/curl 금지)도 명령 글자를 맞추는 것이다(아래 플랫폼 관리 항목).
    ⑪ 리뷰 행의 `denials` 는 권한 거부와 **도구 오류**를 함께 센다(`review-detect.ts` 의 `countDenials` -
    `ReportFindings` 거부만 뺀다) - low `/code-review` 가 시험 파일을 빼려고 쓴 pathspec(`':!__tests__'`)이 git 에서
    실패한 뒤 다른 꼴로 diff 를 다시 읽어도 1 이 되어 리뷰 항목이 걸렸다(`engine:smoke review` 실측, 2026-12-07).
    병합 쪽이 아니라 보류 쪽 흔들림이라 그대로 두고, 관찰 통계의 `review` 보류 수로 얼마나 잦은지 본 뒤 권한 거부만 세도록 좁힐지 정한다.
    ⑫ 관문은 리뷰 전 확인이 고정한 merge-base 로 위험/크기를 본다 - 그 뒤 기준 브랜치가 강제 푸시로 되감기면 GitHub 의 병합에는 관문이 보지 않은 커밋이
    함께 들어간다(드물다, PR #33 리뷰).
    ⑬ 「시험 경로」(`isTestPath` - 관문의 리뷰 항목과 low -> medium 올리기가 쓴다)는 `/code-review` low 가 실제로 빼는 목록을 몰라
    넓게 잡았다(`__mocks__`, `__snapshots__`, `*.snap` 까지) - 그래도 low 가 빼는 파일이 목록 밖이면 관문은 low 가 그 파일을 읽었다고 본다.
