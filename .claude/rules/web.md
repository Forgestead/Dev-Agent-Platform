---
paths:
  - "web/**"
---

# 화면 (`web/` 화면 앱)

- **화면 앱**(`web/`, React 19, Vite 8, Bun 으로 설치/빌드/시험): 한 창의 바탕 문서다.
  상단바(탭/상태 칩/버전/사용량 배터리/알림함/플랫폼 관리 창/테마)/토스트/탭 전환/단축키를 맡고, 여섯 화면을 그린다(홈/에이전트/리서치/작업 공간/메신저/설정).
  공통 디자인은 `web/src/styles/ui.css`(옛 화면에서 그대로 옮긴 것),
  화면 공통 스타일은 `web/src/styles/screens.css`(옛 `admin.css`), 화면마다의 스타일은 그 화면 폴더의 CSS(`.scr-<id>` 아래).
  id/클래스는 옛 화면과 같게 둔다 - e2e 가 같은 선택자로 본다.
  빌드 결과는 `server/static/app`(주소 `/app/…`, git 제외).
  - 개발: `web/` 에서 `bun run dev`(http://127.0.0.1:5173/home) - 화면 주소는 이 앱,
    그 밖(API/`/vendor/…`)은 실행 중인 서버(`DEV_AGENT_URL`, 기본 8777)로 넘긴다.
    POST 를 보내려면 서버 `.env` 에 `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:5173`(다른 출처 막기는 그대로 걸린다).
  - 확인: `bun test`(순수 함수 - 주소 풀기/알림함 합치기/배터리/상태 칩/작은 마크다운의 이스케이프), `bun run typecheck`, `bun run build`.
    화면 동작은 e2e 가 본다.
  - **서버와 함께 쓰는 것은 `server/src/api/`** 한 곳: 화면이 부르는 API 의 응답 타입(서버 라우트가 `satisfies` 로 따른다 - 응답을 바꾸면
    화면 타입 검사가 깨진다 - `common.ts`, `agent.ts`(상단바/홈/에이전트 화면 - 현황/세션 상세/diff/이슈 목록/시작/등록)/`usage.ts`,
    `platform.ts`, `maintain.ts`, `settings.ts`(설정 탭)/`lists.ts`(질의/루틴/작업 공간 목록)/`research.ts`(리서치
    탭 - 선택지/브랜치/스레드 상세/접수/첨부/루틴 실행, 이벤트 세션 id 의 `RESEARCH_EVENT_BASE`)/`workspace.ts`(작업 공간 탭 - 대화
    상세/차례/확인 대기/폴더 찾아보기/파일 패널/접수/저장 결과, 보기 API 의 400 `{error}`))과 화면 목록(`screens.ts` - 화면마다 주소
    `path` 와 넘길 옛 주소 `pages`).
    이슈 세션 보기에 DB 열을 더하면 `api/agent.ts` 의 `IssueSessionView` 에도,
    질의 항목에 더하면 `api/research.ts` 의 `ResearchJobView` 에도 더한다(`issue/session-store.ts`, `research/job.ts` 의 형 확인이 잡는다).
    이 폴더는 같은 폴더 밖을 가져오지 않는다(화면 빌드가 그대로 묶는다 - `test/api-contract.test.ts`).
    화면은 `@api/…` 로 가져온다.
    API 호출은 `web/src/lib/api.ts` 의 `api` 한 곳.
  - 주기 갱신은 `useEvery(fn, ms)`(`web/src/lib/awake.tsx` - 처음 한 번,
    가려진 브라우저 탭/가려진 화면에서는 쉬고 깨어나면 밀린 것을 한 번 - 「가려짐」은 셸이 화면마다 두르는 `Shown` 이 정한다.
    플랫폼 관리 창은 어느 화면에서나 뜨는 모달이라 화면 칸 밖(셸 바탕)에 둔다 - 화면이 가려져도 조회를 쉬지 않게).
  - 상단바와 React 화면은 오류 울타리(`ui/Guard.tsx`)로 감싼다 - 잡지 않은 그리기 오류는 바탕 문서 전체를 내린다.
    저장해 둔 값(sessionStorage/localStorage)은 모양을 확인하고 쓴다(옛 판이 오류 응답을 저장해 두었을 수 있다 - `isUsageSummary`).
    저장 키는 옛 화면과 같다(`web/src/lib/storage.ts` 의 `KEYS` - 테마 `mb-theme`, 알림함 `da-notices` … - 올린 뒤에도 사용자의 설정이 이어진다).
    다른 브라우저 탭/작업 공간의 별도 창과는 `storage` 이벤트로 맞춘다.
- **화면 앱의 공통 동작**: 검색 가능한 선택 상자(`ui/select-popup.ts` - 문서의 모든 `<select>` 에 걸린다, 항목 8개 이상이면 검색칸.
  React 의 onChange 가 그대로 돈다), 화면 사이 변경 신호(`lib/changes.ts` - `changed(kind)`, `useOnChange`,
  `useOnShow`, 둘을 함께 걸 때는 `useRefresh(kinds, fn)` - 가려진 동안의 신호와 다시 보임을 한 번으로 합친다.
  저장 키 `da-changed` - 다른 브라우저 탭에도 간다.
  대상 프로젝트를 바꾸면 `changed('projects')` 를 알린다), 실시간 이벤트(`lib/stream.ts` 의 `useAgentStream` -
  `/api/agent/stream` 에 **그 화면이 보이는 동안만** 붙고, 다시 붙을 때 놓친 것을 화면이 조회로 채운다.
  연결 상태는 상단바의 「실시간」 칩 `#live`), 목록 폭 조절(`ui/SplitBody.tsx` - `.body`, `--side-w`/저장 키 `da-side-<key>`.
  끄는 동안은 React 를 다시 그리지 않고 CSS 변수만 바꾼다).
- **여섯 화면이 한 문서를 쓴다**: 화면을 숨길 때 셸이 그 안의 열린 창(모달 dialog)을 닫고(`Shell.tsx` 의 `ScreenBox` - 모달은 문서 전체를
  막는다), 떠 있는 선택 상자 목록도 닫는다.
  화면 내용의 CSS 는 `.scr-<id>` 아래에만 둔다.
  입력칸의 Enter 처리는 `e.nativeEvent.isComposing` 을 본다(한글 조합을 끝내는 Enter 가 한 번 더 와서 두 번 보낸다).
- **화면 주소**: `http://127.0.0.1:8777/` -> `/home`(Alt+1, 전체 현황), `/agent`(Alt+2, 에이전트 대시보드),
  `/research`(Alt+3, 탭 이름 「리서치」), `/workspace`(Alt+4), `/messenger`(Alt+5), `/settings`(Alt+6,
  탭 이름 「설정」 - 구획 `#s=system|agent|projects|automation|skills|mcp`, 프로젝트 설정 `#s=projects&p=owner%2Frepo`).
  상단바의 알림함(Alt+N)/플랫폼 관리(Alt+M)/테마(Alt+T).
  서버(`http/screens.ts`)는 화면 주소에 화면 앱의 첫 문서를 내고, 옛 주소(`SCREENS` 의 `pages` - `/home.html`,
  `/agent.html`, `/research.html`, `/workspace.html`, `/messenger.html`,
  3.3.0 에 이름이 바뀐 「플랫폼」 탭의 `/platform`, `/platform.html` -> `/settings`)/`/index.html`,
  `/admin.html` 은 새 주소로 넘긴다(화면 앱도 같은 화면으로 푼다)(`#…` 는 브라우저가 잇는다 - 3.1.6 전에 만든 알림/메신저 글의
  `/agent.html#ref=…`, `/agent.html#s=…`, `/research.html#r=…`, `/workspace.html#w=…&t=…` 도 그대로 열린다).
- **탭 셸**(`web/src/shell/shell.ts`, `Shell.tsx`): 한 번 연 화면은 지우지 않고 가려 둔다(입력/스크롤이 남는다).
  주소는 보이는 탭을 따른다(뒤로 가기/새로고침/주소 복사).
  탭 사이 이동은 `<a href="/agent#…">`(문서의 링크 클릭을 셸이 가로챈다) 또는 `shell.go(url)`,
  `shell.open(target)` 로 - `location.href` 로 옮기면 문서를 통째로 새로 읽는다.
  알림 링크/메신저 글의 옛 주소 `/agent.html#…` 도 같은 화면으로 푼다(`routes.ts` 의 `targetOf`).
  화면은 주소의 `#…` 를 `hash` 로 받고, 자기가 고른 것(에이전트의 `#s=<세션 id>`,
  리서치의 `#r=<질의 id>`)은 `shell.setHash(id, hash)` 로 알린다 - 셸이 기억했다가 `#` 없는 탭 링크/단축키로 돌아와도 주소에 남긴다.
  `history.replaceState` 를 화면에서 직접 부르지 말 것(셸이 모르는 `#` 는 탭을 오가면 사라진다).
  - **화면을 더할 때**: `server/src/api/screens.ts` 의 `SCREENS` 에 주소/옛 주소(`pages`)/단축키/이름을,
    `web/src/shell/screen-views.tsx` 의 `SCREEN_VIEWS`, `SUBTITLES` 에 화면 부품을,
    `web/src/ui/icons.tsx` 의 `TAB_ICONS` 에 탭 아이콘을 더한다(빠지면 `web/test/screens.test.ts` 가 실패한다).
    화면 내용의 CSS 는 화면 뿌리 클래스(`.scr-<id>`) 아래로 둔다(같은 문서에 여러 화면이 함께 있다).
    화면의 주소/id 를 바꿀 때는 예전 주소를 `pages` 에 남긴다(알림 링크/즐겨찾기 - `settings` 가 `/platform` 을 받는 것처럼).
- 화면 앱을 고쳤으면 `web/` 에서 다시 빌드한다(서버는 다시 띄우지 않아도 된다 - 소스 실행은 요청마다 폴더의 파일을 읽는다, `http/static.ts` 의 `no-cache` + ETag).
  화면 확인은 헤드리스 Playwright 스크립트로 할 수 있다(실측).
- 사이드바 폭 조절: `ui/SplitBody.tsx` 가 `.body` 에 손잡이를 넣고 `--side-w` 를 바꾼다(localStorage `da-side-<key>`, 더블클릭 = 기본).
  손잡이 위치(`ui.css .splitter`)는 `.body` 의 padding 22px/gap 18px 을 전제로 하니 그 값을 바꾸면 같이 고친다.
- **알림함**(`web/src/lib/notices.ts`, `ui/TopBar.tsx`): 서버는 읽음 상태를 모른다 - 화면이 1분마다 `/api/notifications`
  를 부르고, 읽음/비우기 시각은 브라우저 localStorage `da-notices`(`seen`/`cleared`/토스트 `items`)가 기억한다.
  `ui/toast.tsx` 의 `toast()` 는 자동으로 기록되므로 화면 코드는 할 일이 없다.
  **알림함 안의 링크는 패널 클릭 처리에서 직접 탭 이동**한다(전파를 막아 문서의 링크 가로채기가 못 본다 - 안 하면 바탕 문서가 통째로 새로 읽힌다).
- **플랫폼 관리 창**(`web/src/ui/Maintain.tsx`, `dialog.maint`): **SSE 를 쓰지 않고** 창이 열린 동안만 폴링한다(진행 중 2초,
  저장소 상태 10초) - 브라우저 탭마다 오래 붙는 연결이 늘면 호스트당 6개 제한에 닿는다(실시간 이벤트가 이미 하나를 쓴다).
  창(dialog)이 떠 있으면 토스트가 가려지므로 안내는 창 안 한 줄(`.mnote`).
  알림함 항목의 link `#maintain` 은 창을 여는 신호.
  답변 마크다운은 `web/src/lib/md-lite.ts`(모든 글을 먼저 이스케이프).
  「재시작 적용」 뒤 다시 열린 화면 앱이 창을 다시 연다(sessionStorage `da-maint-reopen`).
- **설정 화면**(`web/src/screens/settings/` - `Settings.tsx` 가 왼쪽 구획 목록과 고른 구획,
  `sections.ts`(`SECTIONS`, `sectionOf`, `sectionHash`, `projectOf`, `projectHash`,
  시험은 `web/test/settings.test.ts`), 카드는 `SystemCard.tsx`(실행 정보/설치 점검/구성
  묶음/재시작)/`PortsCard.tsx`(연동)/`AgentCard.tsx`(모델 - 기획/개발/테스트/리뷰(PR 리뷰, `reviewModel`, `reviewEffort`) 줄/서브/팀 에이전트.
  저장은 리뷰 모델/노력을 **불러온 값과 다르게 골랐을 때만** 보낸다(`modelsToSave` - 서버가 주는 리뷰 값은 정한 적이 없으면 테스트 값을 따라간 것이라,
  그대로 되보내면 그 값으로 굳어 테스트 모델을 따라가지 않는다.
  빠진 칸은 서버가 그대로 둔다))/`ProjectsCard.tsx`(대상 프로젝트 - 칩/「GitHub에서 고르기」 `RepoDialog.tsx`,
  칩의 톱니 `a.gear` 가 `projectHash` 로 그 프로젝트의 설정 칸을 연다)/`ProjectSettings.tsx`(`#s=projects&p=` 로 연
  프로젝트의 개발/배포 브랜치/검사 명령 - 빈 칸으로 저장하면 지움, 개발 브랜치를 정하지 않았는데 develop/dev 가 있으면 「개발 브랜치로 쓰기」
  제안(`suggestDev`), 저장이 거부되면 입력칸을 두고 지금 값만 다시 읽는다, 병합 방식 선택(auto/merge/squash/rebase - auto 는 저장값을
  지운다), 「배포 브랜치로도 자동 병합」 체크 상자(3.7.0, `#psAutoMergeDeploy` - 「저장」에 싣되 불러온 값과 다를 때만 보낸다(`formValues`), 켜는 것은 정책 시각을 옮긴다.
  아래 안내 `#psAmNotes`(`auto-merge.ts` 의 `autoMergeDeployNotes` - 개발 브랜치를 정하지 않음, 개발 = 배포,
  배포 브랜치가 추측한 값)), 「닫기」는 `#s=projects`)/`AutomationCard.tsx`(「이슈 자동화」 - 설계/리뷰 확인 자동 체크 상자,
  누르면 바로 저장, 검증/독립 리뷰어가 꺼진 설치는 리뷰 확인 자동이 돌지 않는다는 안내 `reviewNote`, 다시 보일 때 다시 읽는다 - 조회마다 순번,
  바꾸는 동안 나간 조회의 응답은 버린다, PR 뒤 자동화 켜기/병합 뒤 브랜치 지우기(바로 저장)와 CI 대기 상한/CI 수정 반복 상한(숫자 칸은 「숫자 저장」/Enter
  로 - 바뀐 것만 보낸다, 범위는 화면 `rangeValue` 와 서버가 함께 본다, 숫자 칸은 고치지 않았을 때만 서버 값으로 채운다),
  PR 을 만들지 않는 설치(`ISSUE_CREATE_PR=false`)면 자동화가 적용되지 않는다는 안내 `prAutomationNote`,
  PR 리뷰(3.6.0): 「리뷰 수준」 선택 상자(끔/low/medium - 고르면 바로 저장 `api.setIssueReviewLevel`,
  고른 수준의 안내 `reviewLevelNote`)와 「리뷰 수정 반복 상한」(0~5 - 「숫자 저장」의 세 번째 숫자),
  자동 병합(3.7.0): 카드 아래의 절 `AutoMerge.tsx` 의 `AutoMergeSection`(`#autoMergeSec`,
  글 함수는 `auto-merge.ts` - `rangeValue` 도 그리로 옮겼고 `AutomationCard.tsx` 가 다시 내보낸다, 저장은 카드의 `act`(바쁨/조회 순번/저장 뒤 다시 읽기)로).
  모드 `#amMode`(끔/관찰/켬 - 고르면 바로 저장, 켬은 멈춘 저장소 목록을 실은 확인 창 `autoMergeOnConfirm` 을 거친다,
  취소하면 서버 값으로 돌아간다), 숫자 셋 `#amDailyCap`, `#amMaxLines`,
  `#amMaxFiles`(「숫자 저장」 `#amNumSave`/Enter - 바뀐 것만, 범위는 `AUTO_MERGE_RANGES`),
  위험 경로(고정 목록 `#amRiskBuiltin` 은 접어서 읽기 전용, 사용자 줄 `#amRiskPaths` 는 「위험 경로 저장」 `#amRiskSave` - 거부되면
  입력을 두고 서버의 답(몇 번째 줄)을 `#amRiskErr` 에.
  안내 `RISK_GUIDE` 는 서버(`normalizeRiskPattern`)가 거부하는 글자 - 줄 머리의 `!`, `?`, `+`, `[]`, `{}`, `\`,
  조각을 다 차지하지 않는 `**` - 를 적는다(빈/`.`/`..` 조각은 적지 않았다 - 거부 답이 줄 번호와 까닭을 준다)),
  멈춘 저장소 `#amPaused` 마다 「다시 켜기」(`resumeConfirm`), 통계 `#amStats`(펼칠 때마다 30일을 읽는다 - `statsView`),
  자동 병합이 돌지 못하는 까닭 `#autoMergeNote`(경고색 한 줄 - 서버의 `autoMergeNote`).
  입력칸은 고치지 않았을 때만 서버 값으로 채우고 저장에 성공한 칸만 서버 값으로 덮는다.
  390px 에서 이슈 자동화의 숫자 칸이 카드 밖으로 밀리던 것을 이때 고쳤다)/`SkillsCard.tsx`(단계 이름표 `STAGE_NAMES` - `review` 는
  「PR 리뷰 규칙」이고 **고른 스킬만** 적용된다: 「전 단계」는 리뷰를 뺀 나머지(`generalStages`, `stageBadges`),
  고치기 폼은 스킬이 가진 단계를 그대로 켠 채 연다(`formStages` - 「전 단계」 스킬도 일반 여섯 칸을 켠 채: 모두 끈 채 열면 「PR 리뷰 규칙」 한 칸만 켜고
  저장했을 때 `stages=review` 가 되어 다른 단계에서 조용히 빠진다.
  모두 끄고 저장하면 지금처럼 전 단계다).
  서버가 `review` 단계를 주지 않으면 지금까지와 같게 보인다)/`McpCard.tsx`): 3.3.0 에 「플랫폼」 탭(`/platform`)에서 이름을 바꿨다.
  - 구획은 주소 `#s=<구획>`(system/agent/projects/automation/skills/mcp, 없거나 모르는 값이면 system)이 고른다.
    `#` 뒤는 질의 문자열로 읽는다(`sectionOf`) - 구획 안에서 더 고른 것을 `&` 로 함께 싣는다.
    대상 프로젝트 구획은 `&p=<경로>`(`projectOf`, `projectHash`)로 그 프로젝트의 설정 칸(`ProjectSettings`)을 연다, 프로젝트가 바뀌면 칸을 새로 그린다(`key`).
    구획 목록은 보통 링크(`<a href="/settings#s=mcp">`)라 셸이 같은 화면의 `#` 만 바꾸고(기록을 남기지 않는다), 다른 탭에 갔다 와도 고른 구획이 남는다.
  - **한 번 연 구획은 지우지 않고 가려 둔다**(탭 셸과 같은 규칙 - 다른 구획을 보고 와도 쓰던 스킬/MCP 폼, 저장 전 모델 선택이 남는다).
    처음 여는 구획은 그때 그린다(카드가 그때 서버에서 읽는다).
    구획마다 `Shown` 으로 감싸 가려진 구획의 주기 조회(연동 카드 20초)가 쉬고, `SectionBox` 가 가려질 때 그 안의 열린 창(dialog)을 닫는다.
    구성 묶음을 가져오면 `reload` 를 올려 그려 둔 카드가 모두 다시 읽고, MCP 서버를 바꾸면 연동 카드만 다시 읽는다(`ports` - MCP 카드는 스스로 다시 읽으니 두 번 부르지 않게).
    연동 카드는 `reload` 가 그린 뒤에 바뀔 때만 다시 읽는다(처음 그릴 때는 주기 실행이 읽는다).
    e2e 는 `openScreen(page, '/settings#s=<구획>')` 으로 열고, 한 시험 안에서 구획을 옮길 때는 `.snav a[data-sec="<구획>"]` 을 누른다.
    390px 가로 넘침 시험(TC-024)은 여섯 구획을 모두 돈다 - 구획을 더하면 `e2e/core/narrow-topbar.spec.ts` 의 `SETTINGS_SECTIONS` 에도 더한다.
  - 화면 링크로 이 탭을 가리킬 때는 구획까지 적는다(알림 링크 `/settings#s=system`, 작업 공간 창의 스킬 안내 `/settings#s=skills`).
- **에이전트 화면**(`web/src/screens/agent/` - `Agent.tsx` 가 세션 목록/고른 세션/실시간 이벤트/보기 설정,
  `Detail.tsx`(머리/진행 단계/모델 아바타/확인 카드/탭)/`Diff.tsx`, `Timeline.tsx`(타임라인/서브 에이전트)/`IssueList.tsx`,
  `NewIssue.tsx`, 순수 함수 `view.ts`, `md.ts`, `diff.ts` 는 `web/test/agent.test.ts`.
  활동 로그는 리서치의 `ActivityLog` 를 함께 쓴다):
  - 주소 `#s=<세션 id>` 가 고른 세션이고, 알림 링크의 `#ref=<owner/repo#번호>` 는 목록에서 그 이슈의 세션으로 푼다(`hashSession`).
    처음에는 목록을 받은 뒤 주소의 세션(목록에 없으면 대표 세션 -> 맨 위, `initialSession`)을 고른다.
    열어 보니 없는 세션이면 대표 세션으로 옮긴다.
  - **PR 뒤 자동화(3.5.0)**: 스테퍼는 세션별이다(`view.ts` 의 `stepsFor` - `prAutomation` 이거나 PR 단계 상태면 `PR_STEPS`
    열 칸: … 푸시, PR -> CI -> 리뷰(3.6.0) -> 병합 확인 -> 완료, 순서는 `PR_ORDER`, 칸 수는 `.steps` 의 `--n`).
    PR_FIXING 은 CI 칸, PR_REVIEWING 은 리뷰 칸, MERGING 은 병합 확인 칸에 든다.
    리뷰 없이 지나간 리뷰 칸(리뷰 기록도 리뷰에 머문 시간도 없다 - CI 수정 상한/충돌/리뷰 끔/설정 파일/크기 …)은 ✓ 가 아니라 「–」다(`done skip`,
    title 「리뷰하지 않고 지나감」 - ✓ 는 「리뷰 통과」로 읽힌다).
    걸린 시간 아래의 「n회차」(`.rnd` - 노드 위는 아바타가 서는 자리)는 CI 칸이 자동 PR 수정 전체(`ciFixRounds` +
    `reviewFixRounds` - PR 탭 옆의 수와 같다), 리뷰 칸이 리뷰 회차(`reviewRound` - 리뷰 기록의 가장 큰 회차와 활동 줄
    「▶ PR 리뷰 n회차 시작」 중 큰 쪽: 도는 중인 회차는 기록이 아직 없다).
    활동 줄의 실행 이름은 **앞머리로만** 매긴다(`stepOfLabel`): 「PR 리뷰」로 시작하면 리뷰 칸,
    「CI 수정·리뷰 지적·PR 피드백·PR 검사」로 시작하면 CI 칸의 모델, 재설계의 「설계 수정 n」은 분석 칸 - 「리뷰」(-> 검증)/「수정」(-> 코드 수정) 낱말 규칙보다 먼저 본다.
    실행 단계 `REVIEW`(`STAGE_KO`, `STAGE_STEP`, `STAGE_TAU`)의 아바타는 리뷰 칸에 선다.
    「PR」 탭(`PrPane.tsx`, 순수 함수 `prView` - PR/head/CI 체크/검사 명령 결과/실패 로그 끝/까닭/병합 기록,
    링크는 http(s) 만)은 PR 뒤 자동화 세션에만 - 자동화를 끈 세션은 머리의 PR 링크 그대로다.
    병합 기록의 종류 `auto` 는 「자동 병합」.
    자동 병합 요청의 결과를 모른 채 남은 세션(시도 종류 auto, 시도 SHA = 지금 head,
    MERGE_WAIT 나 CI_WAIT)은 머리/까닭 아래에 경고 `#prAutoAttempt`(`autoAttemptNote` - 「병합하기 전에 GitHub 에서 PR 을 확인하세요」).
    「병합 관문」 절(3.7.0, `#prGate` - `mergeGateView`: 마지막 관문 평가 `mergeGate` 를 읽어(`parseMergeGate` - 못
    읽거나 모양이 다르면 절을 숨긴다) 머리 `#prGateVerdict`(관찰 모드면 「자동이었다면 병합/보류」, 켬이면 「자동 병합 조건 통과/보류」,
    실제로 자동 병합했으면 「· 자동 병합함」)/평가한 head 7자/평가 시각, 평가한 head 가 지금 head 가 아니면 「앞 커밋」,
    그대로인데 CI 표시가 통과가 아니면 「평가 뒤 CI 가 바뀜」과 그 풀이 `#prGateNote`,
    첫 평가가 지금과 다르면(다른 head/다른 결론) `#prGateFirst` 한 줄,
    항목 표 `#prGateItems`(이름/통과/걸림/근거 - 모르는 `ok` 값은 걸림으로, 이름이 없으면 `GATE_ITEM_NAMES`)).
    항목의 이름/근거는 서버가 만든 글(브랜치 이름/경로/체크 이름이 든다)이라 글 노드로만 그린다.
    그 아래 「리뷰」 절(3.6.0, `reviewsView` - 세션 상세의 `reviews` 를 `SessionData.reviews` 에 조회마다 통째로 바꿔 둔다):
    회차마다 접히는 묶음(최근 위, 가장 최근만 펼침) - 머리(판정 배지/엔진/수준/SHA 7자/지금 head 가 아니면 「앞 커밋」/지적 수),
    `ranOk` 가 아니면 「온전히 돌지 못함 — 까닭」 경고(온전한 회차의 `why` 는 덧붙임 한 줄), 지적 표(심각도 배지, 위치 `파일:줄`+요약+시나리오,
    처리 「고침」/「반박」 - 범위 안을 심각도 순으로 먼저, 범위 밖은 뒤에 흐리게 「세지 않음」, 맞춤 규칙이 낸 지적은 이름표), 수정 세션의 반박, 원문 접기.
    **요약/시나리오/까닭/반박/원문/파일 이름은 모델이 쓴 글이다 - `reviewsView` 는 글자를 그대로 넘기고 `PrPane.tsx` 는 글 노드로만
    그린다(`dangerouslySetInnerHTML`/링크 금지 - 시험이 파일에 그 낱말이 없는지 본다).** 끝나지 않은 세션에 기록이 없으면 안내(병합 대기/병합
    중이면 「이 PR 은 리뷰하지 않았습니다 — 까닭은 위의 병합 대기 까닭을 보세요…」, 그 앞 단계면 「아직 리뷰 기록이 없습니다…」), 리뷰가 도는 동안은 「새 회차를 리뷰하는 중」.
    PR 탭 CI 배지의 「CI 수정 n회」는 CI 수정만 센다(`ciFixRounds` - 스테퍼 CI 칸의 「n회차」와 달리 리뷰 지적 수정은 넣지 않는다).
    CI 기록(`ciDetail`)의 head 가 지금 head 와 다르면 체크를 보여 주지 않고 「이 커밋의 CI 결과 없음」 - 「병합 상태」 줄과 BLOCKED/DIRTY
    판단도 지금 head 의 기록에서만 읽는다(없으면 줄을 비우고 「병합」 버튼을 둔다 - 못 합치면 서버가 까닭과 함께 거부한다).
    머리의 「커밋」 칩(`#dCommit`)은 지금 head 의 7자다(`sha7(headSha || commitSha)`, 전체 값은 title - CI 수정 뒤에도 첫 커밋을 가리키지 않게).
    병합 대기 카드(`mergeCardView`)는 「병합 (SHA 7자)」 버튼(확인 창 `mergeConfirm` ->
    `api.issues.merge(id, headSha)`, 보낸 뒤 목록을 다시 읽을 때까지 막는다)과 피드백/중단,
    「진행」 없음 - 관문 평가가 있으면 그 한 줄 `#aGate`(`mergeGateSummary` - 「병합 관문: 관찰 모드 — 자동이었다면 보류(위험 규칙)」 꼴, 앞 커밋의 평가면 그렇다고).
    홈 카드에는 관문 줄이 없다(목록 `overview` 의 `mergeGate` 는 null - 세션 상세에만 싣는다).
    병합 중(MERGING)의 안내는 시도 종류가 auto 면 「자동 병합 중」.
    실패한 체크 목록은 필수에 「(필수)」를 단다.
    중단 확인 글은 `abortConfirm` 하나다(PR 단계면 「PR 과 브랜치는 남고 세션만 닫는다」, 그 밖에는 작업트리의 변경이 버려진다 - 홈 카드도 같은 함수).
    지금 head 의 기록이 BLOCKED 면 「GitHub 에서 병합」 링크(봇의 호출은 어차피 거부된다 - GitHub 에서 병합하면 다음 확인이 정리한다).
    리뷰 확인 안내는 현황의 `prAutomation` 이면 「PR 을 올린 뒤 CI 와 리뷰를 지켜봅니다…」.
    시험은 `web/test/agent.test.ts`/e2e TC-047/TC-048/TC-051/TC-054(`e2e/core/pr-flow.spec.ts` - 목 API.
    TC-047 이 리뷰 절에 넣은 `<script>`, `<img onerror>` 가 글자로만 보이는지(`window.__pwned`)와 회차를 모두 펼친 390px 가로
    넘침을, TC-051 이 PR_REVIEWING 세션을, TC-054 가 병합 관문(관찰/켬/보류, 앞 커밋/평가 뒤 CI 변화/첫 평가, 병합 대기 카드의 한 줄,
    자동 병합 기록 - 관문 근거에 넣은 `<img onerror>` 가 글자로만 보이는지)을 본다),
    설정은 TC-049(리뷰 수준/상한)/TC-050(리뷰 모델 줄/스킬의 리뷰 규칙 단계)/TC-052(자동 병합 절 - 모드/숫자/위험 경로의 거부 답/다시 켜기/통계,
    390px 넘침)/TC-053(프로젝트 설정의 「배포 브랜치로도 자동 병합」)(`e2e/core/auto-merge.spec.ts`).
  - 홈(`home/view.ts` 의 `kpis`)의 「진행 중 이슈」는 칸을 쥔 세션(현황의 `slotIds`)만 세고 **칸을 쥐지 않는 PR 단계**(`prIds` -
    CI_WAIT/MERGE_WAIT. 리뷰/수정/병합 중인 PR 은 칸 쪽에만 든다, `session.ts` 의 `waitsOnPr`)는 「PR 진행 M」으로 따로 적는다.
    카드의 「동시 N/M건 진행 중」도 `slotIds` 만 세고 칸을 쥐지 않는 PR 단계는 「· PR 진행 k건」으로 덧붙인다(`concurrencyHint`).
    `이슈 상태` 명령의 글(`statusText` - 「진행 중 N/M건 · PR 진행 k건」)도 같게 센다.
    병합 대기도 확인 대기로 센다(홈 카드에서는 「진행」 대신 「병합 검토하기」 링크).
  - 목록 15초 주기(`/api/agent/overview?limit=80`).
    고른 세션은 목록의 상태/고친 시각이 바뀔 때만 이벤트 증분(`afterId`)으로 다시 읽고, 끝난 세션이 다시 시작됐으면 처음부터(`reloadNeed` - 서버가 앞 회차의 이벤트를 지운다).
    조회는 순번으로 늦게 온 옛 응답을 버리고, 받은 이벤트가 한 번에 2,000건(서버 상한)이면 이어서 읽는다(커서가 나아갈 때만, 열 쪽까지).
  - 실시간 이벤트는 고른 세션의 것만 로그에 붙이고(조회 커서는 옮기지 않는다 - `mergeSession`, `addLiveEvent` 가 id 순으로 합친다),
    상태/오류/답변이면 목록/세션을 다시 읽고 상태면 토스트.
    다른 이슈 세션의 상태/안내는 목록만 다시 읽는다(몰려와도 한 번).
    이슈 세션 이벤트는 세션 id 가 10억 미만이다(`ISSUE_EVENT_MAX`).
  - 대상 프로젝트는 처음 한 번 + `useRefresh(['projects'])`(실패하면 이전 목록 - T-034), 「새 이슈」 창을 열 때도 먼저 다시 읽는다.
    확인 카드의 진행/피드백은 보낸 뒤 목록을 다시 읽을 때까지 막는다(연타/한글 Enter).
    입력칸은 세션마다 새로.
  - 저장 키는 옛 화면과 같다: `agent.projFilter`(목록 거르기)/`agent.ilRepo`(이슈 목록에서 고른 저장소)/`agent.fz`,
    `agent.focus`, `da-side-agent`(목록 폭).
- **에이전트 화면의 문서/Diff**(`agent/md.ts` 의 `md`, `verifyMd`, `agent/Diff.tsx`,
  `diff.ts`): 서버가 주는 글(설계안/변경 요약/검증 보고/git diff)은 그대로 두고 **화면에서만** 구조를 입힌다 - 절(`#`,
  `##`)마다 카드(`.msec`, 「확인 필요」/「위험」/「수정 요청」은 강조), 들여쓴 목록은 중첩, `[OK]/[SKIP]/[FAIL]`,
  `PASS/FAIL`/첫 줄 `✅/❌` 는 배지, 「커밋 메시지」 절은 줄바꿈 그대로, 검증 보고의 리뷰어 절은 「독립 리뷰」 카드 안 소제목(`verifyMd`).
  글 안의 꾸밈은 리서치의 `inline`(모든 글을 먼저 이스케이프 - 시험의 「태그·속성을 끼워 넣지 못한다」).
  PR 단계의 diff 는 `origin/<base>...<head>` 범위이고 응답의 `head` 를 탭 머리에 「head 7자 기준」(`#diffHead`)으로 보여 준다 -
  「병합」 버튼의 SHA 와 눈으로 맞춰 보게.
  그 head 의 변경을 이 PC 에 받지 못했으면(`missing`) 다른 커밋의 diff 로 대신하지 않고 안내와 PR 링크(`#diffMissing`),
  받은 `head` 가 세션의 지금 head 와 다르면 두 번까지 다시 읽고 그래도 다르면 경고(`#diffMismatch`)와 함께 보인다(조회 열쇠에 head 가 든다).
  Diff 는 파일별 `<details>` 이고 **줄은 펼칠 때 그린다**(`fileBodyHtml` 을 처음 펼칠 때 `.dfb` 에 한 번 넣는다,
  전체 400줄 이하면 처음부터 펼침) - 70개 파일/3천 줄 diff 가 처음엔 파일 목록만 DOM 에 있다(첫 그림 80ms 안팎, 실측).
  `.dfb` 에는 React 자식을 두지 않는다 - 다시 그려도(거르기/트리/목록 주기) 넣은 줄이 남는다.
  프롬프트의 출력 틀(절 제목)을 바꾸면 이 강조 규칙도 본다.
  새 클래스 이름은 `ui.css` 와 겹치지 않게(`.sec` 는 이미 사이드바 제목용 - 겹쳐서 카드가 가로로 깨진 적 있음).
  리서치(`web/src/screens/research/md.ts`)/플랫폼 관리(`web/src/lib/md-lite.ts`)/작업 공간(`mdDoc`)의 마크다운 변환기는 별개다.
- **Diff 문법 강조**: highlight.js 11.12.0 공식 배포본을 `static/vendor/highlight/` 에 고정(LICENSE/VERSION.md -
  실행 파일 옆 THIRD_PARTY_NOTICES 에 실린다).
  화면 앱에 묶지 않고 Diff 탭을 처음 열 때 `/vendor/highlight/` 에서 읽는다(`agent/highlight.ts` - 본체 다음 groovy/properties, 못 읽으면 평문).
  확장자로 언어를 정하고 hunk 마다 수정 전/후 쪽을 이어 칠한 뒤 줄로 나눈다(`diff.ts` 의 `hlPrepare` -> `hlFile` -> `hlSplit`).
  결과에 `hljs-`, `language-` span 외 태그/짝 불일치가 보이면 그 파일은 평문, 2,000줄/200,000자 초과도 평문,
  색은 CSS 변수 `--hl-*`(Dark+/Light+ - 테마 전환에 다시 그리지 않는다).
- **에이전트 화면 보기 설정**(`Agent.tsx` 의 `setFz`, `toggleFocus`,
  `diff.ts` 의 `diffTree`): 글자 크기는 본문(`.content`)의 `--pz` 로 `.pane` 전체를 `zoom` 한다 - 그래서 **pane 안에서
  `vh` 로 높이를 잡을 때는 `/ var(--pz, 1)` 로 나눈다**(안 나누면 크게 볼 때 화면을 넘는다).
  집중 보기는 화면 뿌리의 `.scr-agent.focus`(Alt+W - 화면이 보일 때만)로 사이드바/스테퍼/통계를 CSS 로만 숨긴다(확인 대기 `.act.wait` 는 남김).
  둘 다 localStorage(`agent.fz`, `agent.focus`).
  Diff 파일 트리는 파일 4개 이상일 때만, 변경된 파일만 - 저장소 전체 탐색기는 작업 공간 탭의 파일 패널 소관이다.
- **기능 사이의 넘겨주기**는 **localStorage `ws.draft`**(`{text, from, at}`) 하나로 한다:
  리서치(`research/Research.tsx` 의 `toWorkspace`)/에이전트(`agent/Agent.tsx` 의 `toWorkspace` - 글은 `view.ts`
  의 `workspaceDraft`)가 쓰고 `shell.go('/workspace')` 로 옮기면,
  작업 공간의 `takeDraft`(`workspace/Workspace.tsx`, 해석은 `view.ts` 의 `readDraft`)가 입력칸에
  넣는다(`(여기에 할 일을 적으세요)` 를 고른 채, 10분 지난 것은 버림, 보내는 것은 사용자).
  **같은 문서의 화면이 쓴 값에는 `storage` 이벤트가 오지 않으므로** 처음 그릴 때(목록을 받은 뒤)와 다시 보일 때(`useOnShow`) 읽는 것이 본 길이고,
  `storage` 이벤트는 다른 브라우저 탭이 썼을 때뿐이다.
  반대 방향은 답변의 「이슈로 등록」-> `/api/issues-create`(리서치와 같은 흐름).
- **작업 공간 화면**(`web/src/screens/workspace/` - `Workspace.tsx` 가 목록/고른 대화/입력칸/배치/단축키,
  `FilePanel.tsx`(`useFilePanel` 상태 + 트리/보기)/`Turns.tsx`(차례)/`Asks.tsx`(확인
  카드)/`WorkspaceDialog.tsx`(등록/설정/폴더 찾아보기)/`RegisterIssue.tsx`,
  `Finder.tsx`(Ctrl+P)/`SelAsk.tsx`(긁어서 질문)/`Pop.tsx`(별도 창), 순수 함수 `view.ts`,
  `md-doc.ts` 는 `web/test/workspace.test.ts`): 왼쪽 작업 공간(고른 것 아래에 대화 목록), 오른쪽 대화 | 파일 패널.
  - SSE 없이 폴링: 진행 중이면 2초마다 그 대화만(활동 로그 증분 `afterId`), 목록 15초(`useEvery`).
    대화 조회는 순번으로 늦게 온 옛 응답을 버리고, 처음부터 읽는 동안에는 증분 조회를 보내지도 받지도 않는다(`fullPending`).
    답한 확인은 늦게 온 응답으로 되살아나지 않게 뺀다(`mergeConv` 의 `decided` - 보내지 못한 답(오류/`ok:false`)은 빼지 않아 다음 조회에 카드가 다시 뜬다).
    처음 읽기를 마치지 못한 대화(연결 오류)는 작업 중이 아니어도 2초 주기가 다시 읽는다.
  - 주소 `#w=<작업 공간>&t=<대화>`(알림함/메신저 링크도 이 형식 - 옛 `/workspace.html#…` 는 서버가 넘긴다)는 `shell.setHash`.
    처음에는 목록을 받은 뒤 주소 -> `ws.sel` -> 맨 위(`pickWorkspace`).
    주소의 작업 공간이 목록에 없으면 목록을 새로 받아 한 번 더 보고 알린다.
    주소의 대화가 최근 목록에 없어도 열어 보고, 없거나 다른 작업 공간의 것이면 알리고 새 대화로.
    처음 읽는 동안 밖에서 바뀐 주소(이 화면이 쓴 것 `ownHash` 제외)는 기억했다가 처음 읽기가 끝나면 그것으로 옮긴다.
    저장 키는 옛 화면과 같다(`web/src/lib/storage.ts` 의 `KEYS.ws*` - `ws.sel`, `ws.thread.<id>`, `ws.model`,
    `ws.side`, `ws.files`, `ws.tree`, `ws.mdmode`, `ws.file.<id>`, `ws.recent.<id>`, `ws.split(.<id>)`).
    답변 마크다운은 `lib/md-lite.ts`.
  - 버튼은 바쁜 동안 막는다(보내기/확인/중단/되돌리기/저장/등록 - 연타/한글 Enter).
    등록 창은 고치던 작업 공간이 목록에서 사라지면 닫고, 이슈 등록 창은 고른 프로젝트가 빠지면 첫 프로젝트로.
  - 파일 패널: 화면은 경로를 `data-*` 에 싣고 위임 클릭으로 받는다(트리 `data-dir`, `data-file`, 바뀐 파일 `data-open`,
    `data-turn`, `data-revert`, 미리보기의 링크 `data-open`).
    열어 둔 파일은 3초마다 `ifMtime` 으로 수정 시각만 확인하고(처음부터 읽는 중이면 보내지 않는다, 읽기가 연결 오류로 실패했으면 다시 읽는다), 작업 중이면 펼친 폴더를 6초마다 다시 읽는다.
    조회마다 순번(폴더는 폴더마다).
    패널은 작업 공간의 폴더도 받아(`useFilePanel` 의 `root`), 같은 작업 공간의 폴더가 바뀌면(`folderMoved` - 등록 창에서 바꾼 경우) 그 폴더
    기준의 기억(`ws.file.<id>`, `ws.recent.<id>`/파일 찾기 목록)을 버리고 처음부터 읽는다.
  - **문서 미리보기 `md-doc.ts` 의 `mdDoc`** 은 에이전트 화면 `md`, `md-lite` 와 별개다: 문단 줄 잇기/중첩 목록/인용/표/그림/문서 사이 링크.
    수식은 글자 그대로, 구문 강조 없음.
    **이 함수의 결과만 `dangerouslySetInnerHTML` 로 넣는다** - 모든 글을 이스케이프하고,
    만드는 속성은 `a href="http(s)://…" target rel`, `a href="#" data-open`,
    `img src="/api/workspaces/<id>/raw?path=…" alt`, `ol start` 뿐이다.
    주소는 **원래 글자(이스케이프 전)에서** 판단해 속성에 넣기 직전에 한 번 이스케이프한다(옛 화면은 이스케이프한 글에서 뽑아 `joinPath` 가 `%22` 를
    따옴표로 되돌려 속성을 끼워 넣을 수 있었다 -> 이 화면에서 스크립트가 돌면 곧 작업 공간 API 로 임의 명령 실행이다).
    `javascript:`, `data:`, `vbscript:` 등 스킴과 `#…` 는 글만,
    그림은 작업 공간 안의 png/jpg/gif/webp 만 `/raw`(svg 등은 그 파일을 여는 링크, 바깥 주소의 그림은 그림으로 읽지 않고 링크 - 문서를 여는 것만으로 바깥에 요청이 나가지 않게).
    꾸밈 규칙을 바꾸면 시험의 「태그·속성을 끼워 넣지 못한다」와 e2e TC-044(`window.__pwned`)를 함께 돌린다.
    끝을 떼는 일(맨 주소 끝의 문장 부호/제목의 닫는 `#`)은 `[…]+$` 같은 정규식 대신 뒤에서 세는 반복으로 한다 - 긴 줄에서 되짚기가 제곱으로 늘어 탭이
    멈춘다(8만 자에 6.7초였다, 시험의 「긴 표 줄도 금방 끝난다」).
  - **배치**(클래스는 모두 화면 뿌리/본문에 - 옛 `body.*`, `#main` 은 없다): 칸을 넷(작업 목록/대화/트리/파일)으로 나누면 칸마다 좁다 -> 평소에는
    대화와 파일 두 칸, 나머지는 겹쳐 띄운다.
    `.scr-workspace.sideoff`(목록 접기, Alt+B - 머리줄 이름을 누르면 `.sidepop` 으로 같은 `.wside` 가 fixed 로 겹쳐 뜬다.
    고른 작업 공간이 없으면 접지 않는다), `.wfiles.treeopen`/`.pin`(트리 겹침/고정 - 파일을 고르거나 바깥을 누르면 닫힘),
    `.wmain.files`(파일 패널, Alt+P), `.wmain.fmax`(파일만 크게, Alt+Shift+P),
    `.wmain.narrow`(본문 폭 760px 미만이면 파일을 열 때 대화를 접는다 - **화면 폭이 아니라 본문 폭 기준**이라 ResizeObserver 가 붙인다),
    `--chat-w`(대화 | 파일 경계, `.wsplit` 을 끌어 %로 저장 `ws.split.<id>`).
    격자 폭과 손잡이 위치가 같은 `clamp()` 식을 쓰니 한쪽을 바꾸면 같이 바꿀 것.
  - **단축키는 화면이 보이는 동안만**(`useAsleep`): Alt+B, Alt+P, Alt+Shift+P,
    Ctrl+P(`preventDefault` - 인쇄 창이 뜨지 않게), Esc(파일 찾기/겹쳐 뜬 목록/트리/「이 부분 물어보기」 닫기).
    Mac 의 Alt 조합은 `e.key` 가 다른 글자라 `e.code` 도 본다.
    가려지면 파일 찾기/겹쳐 뜬 목록을 닫는다.
  - **별도 창**(`/workspace#w=<id>&pop=1`): `main.tsx` 가 셸 대신 `Pop.tsx` 만 그린다(상단바/탭/알림함/다른 화면의 조회 없음, 토스트만).
    창 사이 신호는 localStorage 의 `storage` 이벤트 - 대화 창 -> 파일 창 `ws.popopen`(연 파일),
    파일 창 -> 대화 창 `ws.quote`(긁은 인용/경로, 대화 창이 보일 때만 받는다).
    두 창은 다른 문서라 이벤트가 간다.
    떼어 둔 동안(`window.open` 의 창이 살아 있는 동안) 대화 창의 파일 열기는 자기 패널을 열지 않는다.
    대화 창을 새로 읽으면 창 참조를 잃어 다시 자기 패널에 연다(그때는 다시 떼면 된다).
    파일 창은 대화를 스스로 조회한다(`followThread` - 돌고 있는 대화, 없으면 대화 창이 마지막으로 연 대화 `ws.thread.<id>`.
    작업 중 2초/아니면 10초, 활동 로그는 받지 않는다): 작업 중이면 펼친 폴더를 다시 읽고, 끝나면 트리/연 파일을 새로 읽고, 바뀐 파일 표시를 단다.
    대화 창의 `storage` 처리는 처음 한 번 걸고 부르는 함수는 ref 로 지금 그린 것을 쓴다(처음 그린 함수는 처음의 배치를 본다).
  - **파일 찾기**(Ctrl+P, 입력칸에서 낱말 첫 글자로 친 `@`): `GET …/:id/names` 를 한 번 받아 30초 기억하고 화면에서 거른다(`view.ts`
    의 `qoScore`, `finderList`: 이름에 포함 > 경로에 포함 > 글자 순서만 맞음, 빈 찾기는 최근 -> 바뀐 파일 -> 앞쪽).
    타자마다 서버를 부르지 않는다.
  - **긁어서 질문**(`SelAsk.tsx`): 파일 보기(`.fview`)/답변(`.wa .md`)에서 글을 긁으면 버튼이 뜬다.
    줄 번호는 원문 보기에서만(`pre.cd` 앞부분의 줄 수 - `quoteLines`) - 미리보기/변경분은 경로만 싣는다.
- **리서치 화면**(`web/src/screens/research/` - `Research.tsx` 가 목록/고른 스레드/실시간 이벤트,
  `ask-state.ts` 새 질문 폼 상태(루틴 「수정」이 폼을 채우므로 화면이 갖는다), `AskForm.tsx`,
  `Lists.tsx`(루틴/스레드)/`Detail.tsx`(머리/결과/이어서 질문)/`ActivityLog.tsx`, `IssueDialog.tsx`,
  `attachments.tsx`, 순수 함수 `view.ts`, `md.ts` 는 `web/test/research.test.ts`):
  - 주소 `#r=<질의 id>` 가 고른 스레드다.
    처음에는 목록을 받은 뒤 주소의 스레드(목록에 없으면 맨 위)를 고른다.
    목록 15초/루틴 60초 주기, 고른 스레드는 목록의 상태/고친 시각이 바뀔 때만 이벤트 증분(`afterId`)으로 다시 읽는다.
    실시간 이벤트는 고른 스레드의 것만 로그에 붙이고(상태가 바뀌면 다시 읽고 토스트), 다른 리서치의 상태 변화는 목록만 다시 읽는다.
  - 대상 프로젝트는 처음 한 번 + `useRefresh(['projects'])`(다시 보일 때/변경 신호 - 프로젝트 목록과 켜짐만,
    모델/노력/검증/입력 중인 질문/첨부는 그대로, 빠진 프로젝트의 칩만 뺀다, 실패하면 이전 목록 유지 - T-034).
  - 첨부는 붙여넣기/끌어놓기/버튼(`attachments.tsx` 의 `useAttachments` - 새 질문/이어서 질문이 따로),
    프로젝트 선택은 「프로젝트 추가」 드롭다운 + `번호 이름 | 브랜치 ▾ | ×` 칩(보이지 않는 선택 상자를 칩 위에 덮어 공통 선택 목록을 띄운다).
  - 저장 키는 옛 화면과 같다: `research.entries`(고른 칩)/`research.issued`(등록한 이슈
    주소)/`research.fold.ask|routines`(접기)/`da-side-research`(목록 폭).
  - **문서 마크다운 `md.ts`**: 옛 `md()` 의 규칙(제목 1~4/표/코드/인용/가로줄/2단계 목록/문단 줄 잇기,
    글 안의 코드/굵게/기울임/`[글](주소)`/맨 주소)을 따르되 모든 글을 먼저 이스케이프하고,
    코드/링크를 자리표시로 빼 두었다가 마지막에 넣는다 - 만든 `<a href>` 안의 주소를 다시 링크로 바꾸지 않게(옛 것은 `[x](https://a/https://b)` 에서 속성이 깨졌다).
    링크는 `http(s)://` 만.
    꾸밈 규칙을 바꾸면 시험의 「태그·속성을 끼워 넣지 못한다」를 함께 돌린다.
