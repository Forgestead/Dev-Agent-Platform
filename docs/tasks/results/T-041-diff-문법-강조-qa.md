# T-041 QA 보고서 — 에이전트 화면 Diff 문법 강조
> 담당: qa (qa) · 2026-12-01 · 지시서: [T-041](../T-041-diff-문법-강조.md) · 설명서: [T-041-diff-문법-강조.md](./T-041-diff-문법-강조.md)

## 판정
**QA FAIL** — 변경 오류 0, 회귀 1, 기존 결함 1(추정). 기준 기록: qa-baseline.md 2026-11-30 11:14 (핵심 묶음 전부 통과 — 이번에는 전부 통과하지 못해 기록 행을 더하지 않음).

- 이번 변경 TC-039: ①~⑨ 모두 기대대로 동작했다. 7개 테스트 통과, 2개 실패(⑨ 1440px 라이트·다크)이며 실패 원인은 Diff가 아니라 **페이지 전체 가로 2px 넘침**이다(아래 실패 2).
- 핵심 묶음: 13개 중 12 통과, TC-024 390px 1개 실패(아래 실패 1).
- 두 실패 모두 실패 위치가 지시서 `관련 코드 경로` 밖이다. 분류 규칙(§5)을 기계적으로 적용한 결과가 위 표기이며, **T-041 변경과 무관해 보인다는 근거**를 각 행에 적었다. 최종 판정은 PM.

## 요약
- 합성 Diff(고정 응답, `.java`·`.ts`·`.sql`·`.yml`·`.css`·`.md`·`.tsx`·`.html`·확장자 없음·`.xyz`·2,001줄·악성 문자열 `.js`)를 실제 앱(8778, 내장 DB, 세션 시드)의 에이전트 화면에서 펼쳐 라이트·다크·390·1440으로 확인했다.
- 문법 색(키워드·문자열·주석 색 상이), 추가·삭제 배경·`+`/`-`·줄 번호 유지, 테마 전환 시 같은 DOM 노드에서 색만 변경, 여러 줄 주석, JSX·script/style 칠해짐, 평문 되돌림·큰 파일 표시, 악성 문자열 비실행, 지연 그리기가 모두 확인됐다.
- Diff 때문에 생긴 실패는 없다. 실패 2건은 상단바·홈의 기존 가로 넘침이다.

## 화면 흐름
증거 디렉터리: `T-041-qa/task/artifacts/`(이하 `A/`). 이번 변경 실행.

### TC-039 ①②③ java 색·배경·테마 전환·여러 줄 주석 — 통과
1. [Diff 탭(전부 접힘)](./T-041-qa/task/artifacts/tasks-T-041-TC-039-1-2-3-j-dcc55--nodes-comment-across-lines-chromium/01-diff-collapsed.png) — 파일 12개, 2,035줄이라 자동 펼침 없음
2. [라이트에서 Demo.java 펼침](./T-041-qa/task/artifacts/tasks-T-041-TC-039-1-2-3-j-dcc55--nodes-comment-across-lines-chromium/02-java-light.png)
3. [다크로 전환 뒤](./T-041-qa/task/artifacts/tasks-T-041-TC-039-1-2-3-j-dcc55--nodes-comment-across-lines-chromium/03-java-dark.png) — 최종 결과 화면
- 기대 결과: `hljs-` span, 키워드·문자열·주석 색이 서로 다름, 추가·삭제 배경·접두·줄 번호 두 칸 유지, 다크 전환 때 같은 노드에서 Dark+ 계열(파랑)로 변경, 블록 주석 세 줄이 모두 주석 span / 실제: 단언 전부 통과(키워드 색 파랑 계열, 주석 span이 줄마다 닫히고 열려 `.l` 밖으로 새지 않음, 줄마다 span 열기·닫기 수 일치). 다크 최종 화면에서 `/* … */` 세 줄이 같은 초록, 텍스트 블록(`"""`)이 문자열 색으로 보임(스크린샷 1장 열람).

### TC-039 ④ ts·sql·yml·css·md·tsx·html — 통과
1. [tsx·html 펼친 화면](./T-041-qa/task/artifacts/tasks-T-041-TC-039-4-ts-sq-56c9b-md-tsx-html-are-highlighted-chromium/01-tsx-html-highlighted.png) — 최종 결과 화면(스크린샷 1장 열람)
- 기대: 파일마다 `hljs-` span 존재, `.tsx`·`.html`도 평문으로 떨어지지 않음 / 실제: 7개 파일 모두 span 존재, `.tsx`에 JSX 태그 span, `.html`에 `language-javascript`·`language-css` 안 `hljs-` span 존재. 화면에서 JSX 태그·script·style 안 코드에 색이 보인다.

### TC-039 ⑤ 확장자 없음·`.xyz` — 통과
1. [평문 파일](./T-041-qa/task/artifacts/tasks-T-041-TC-039-5-no-ex-a448b-nknown-extension-stay-plain-chromium/01-plain-files.png)
- 기대: span 없이 평문, 오류 없음 / 실제: `Makefile`·`blob.xyz` 모두 `hljs-` 요소 0, 추가 줄 정상, 콘솔 오류·경고 0.

### TC-039 ⑥⑧ 2,001줄·지연 그리기 — 통과
1. [큰 파일](./T-041-qa/task/artifacts/tasks-T-041-TC-039-6-8-200-714f7-llapsed-files-are-not-drawn-chromium/01-big-file-plain.png)
- 기대: 펼치기 전 `.dfb` 비어 있음, 펼친 뒤 span 없이 평문 + 「문법 강조 생략」 / 실제: 접힌 파일 `.dfb` innerHTML 빈 문자열, 페이지 전체 `hljs-` 0, 펼친 뒤 「큰 파일 — 문법 강조 생략」 표시, 추가 줄 2,000개 그대로.

### TC-039 ⑦ 악성 문자열 — 통과
1. [악성 문자열 `.js`](./T-041-qa/task/artifacts/tasks-T-041-TC-039-7-malic-7aac0--literal-text-and-never-run-chromium/01-evil-literal.png)
- 기대: 글자 그대로, 요소·실행 없음 / 실제: 세 문자열이 본문 텍스트로 보임, `#diff` 안 `img`·`script`·`svg` 0, `window.__x`·`__y` 미정의, 대화상자 0, 콘솔 오류·경고 0.

### TC-039 ⑨ 390·1440(라이트·다크) — 390 통과 2, 1440 실패 2
1. [라이트 390](./T-041-qa/task/artifacts/tasks-T-041-TC-039-9-light-9c017-w-code-scrolls-inside-block-chromium/01-java-light-390.png) · [다크 390](./T-041-qa/task/artifacts/tasks-T-041-TC-039-9-dark--1ebf1-w-code-scrolls-inside-block-chromium/01-java-dark-390.png) — 페이지 `scrollWidth` 390(넘침 0), `.dfb`가 가로 스크롤(`overflow-x:auto`, 내용 폭 > 보이는 폭), `hljs-` span 존재
2. [라이트 1440](./T-041-qa/task/artifacts/tasks-T-041-TC-039-9-light-71ef4-w-code-scrolls-inside-block-chromium/01-java-light-1440.png) · [다크 1440](./T-041-qa/task/artifacts/tasks-T-041-TC-039-9-dark--3489c-w-code-scrolls-inside-block-chromium/01-java-dark-1440.png)
- 기대: 페이지 가로 넘침 0 / 실제: 390은 0. 1440은 `scrollWidth` 1442(2px). `#diff` 안 요소가 화면을 넘긴 것은 0이고(단언 통과), 넘침은 Diff 밖이다(실패 2 참조).
- 모든 TC-039 테스트: 콘솔 오류·경고 0, 새 외부 요청 0(`/vendor/highlight/` 정적 파일은 같은 출처). 단 이 페이지가 기존부터 부르는 Pretendard 웹폰트 CDN 요청은 제외했다(아래 `제안`).

## 실패
| TC | 단계 | 기대 | 실제 | 분류·근거 | 재현 단계 | 증거 |
|---|---|---|---|---|---|---|
| TC-024 (핵심) 390px | `/home.html` 가로 넘침 | `scrollWidth` ≤ 390 | 404 | **회귀(기준 기록 11-30 11:14에 TC-024 통과)** — 단 T-041 무관 근거: ① T-041이 건드린 파일은 `agent.html`·`vendor/`뿐(`home.html`·`ui.js`·`ui.css` 변경 없음, `git status`) ② 넘친 요소는 `home.html:141`의 연동 이상 알림(callout) 오른쪽 「연동 확인」 링크(right=404, 프로브) ③ 알림 문구는 서버 응답에서 오므로 기준 기록 이후 T-035~T-040 서버 변경이나 실행 환경(내장 DB·Claude CLI 상태) 차이일 수 있음. `ISSUE_ENABLED` 없이도 같은 결과(재실행 확인). 위치 미확정(어느 서버 변경 때문인지는 보지 않음) | 앱 기동 → 390px로 `/home.html` 열기 | `T-041-qa/core/` 의 TC-024 실패 스크린샷·`error-context.md` |
| TC-039 ⑨ 라이트 1440 · 다크 1440 | 페이지 가로 넘침 | 0 | `scrollWidth` 1442 | **기존 결함(추정)** — Diff와 무관: Diff를 열지 않은 에이전트 화면(로그 탭)도 1440에서 1442(프로브), 홈도 1440에서 1449(상단바 오른쪽 아이콘 버튼). `#diff` 안 넘침 요소 0. PM이 1·2차 검수에서 이미 "1440 상단바 넘침은 기존(OI-35·40·56)"으로 인정한 것과 같은 계열 | 1440px로 `/agent.html` 열기(Diff 불필요) | `T-041-qa/task/artifacts/*TC-039-9-light-71ef4*`, `*TC-039-9-dark--3489c*` 의 `test-failed-1.png` |

변경 오류(지시서 근거 TC의 기대 자체가 틀린 것)는 없다. ⑨ 기대의 "페이지 가로 넘침 0"은 기존 상단바 결함 때문에 1440에서 통과할 수 없는 기대이므로 07 TC-039 ⑨ 문구를 「Diff 블록이 페이지를 넘기지 않음」으로 좁힐지 PM이 정해야 한다(`제안`).

## 핵심 TC 묶음 결과
핵심 묶음은 04 §8대로 세션 시드 없이(빈 DB), 이슈 연동 없이 따로 실행했다(TC-010이 "세션 없음"을 단언).

| TC | 결과 | 비고 |
|---|---|---|
| TC-006 홈→다섯 탭 | 통과 | |
| TC-007 스킬 등록·삭제 | 통과 | |
| TC-008 루틴 등록·삭제 | 통과 | |
| TC-009 알림함 | 통과 | |
| TC-010 에이전트·리서치 빈 상태 | 통과 | |
| TC-023 다른 출처 POST 403 | 통과 | |
| TC-013 제거 기능 회귀(+TC-014) | 통과 | |
| TC-025 묶음 가져오기 ×3 | 통과 | |
| TC-024 390px | **실패** | 홈 가로 404(위 실패 1) |
| TC-024 768px·1440px | 통과 | |

전체 실행 시간: 핵심 묶음 33.8초, TC-039 49.0초(앱 기동 제외, 각각 10분 상한 안). 07 §8 목록(TC-006·007·008·009·010·023·013·025·024)과 `e2e/core/` `@core` 태그 일치(테스트 13개). `report.json`: TC-039 9개 실행, skipped 0.

## 데이터
- 규모 가정 출처: 07 §3(이슈 세션 수백 건, Diff 71파일·2,485줄). 세션은 `e2e/seed/IssueSessions.java`의 기존 시드(600행 + 세션당 이벤트 2,000행 한 건, 경계값 2건, 고정 난수)를 그대로 썼다. 주입 경로: 내장 DB(54329)에 SQL(JDBC 드라이버는 jar에서 꺼내 `-cp`). 세션 상태는 작업자가 집지 않는 것만.
- Diff 규모: fixture 12파일·2,035줄(2배 규모 71파일·2,485줄에는 못 미침 — 이번 변경은 파일당 강조 로직이라 단일 파일 2,001줄 경계와 형식별 파일로 대신 확인). 경계값: 2,001줄(문턱 초과), 가로로 긴 줄(약 260자), 악성 문자열 3종, 확장자 없음·모르는 확장자.
- Diff API 응답만 Playwright `route`로 고정 diff로 바꿨다. 나머지는 실제 앱·DB.
- 정리한 테스트(`e2e/tasks/`에서 지운 파일): 없음. 단, 이번 실행 중 만든 임시 프로브 2개(`probe-home`, `probe-agent`)는 지웠다. `T-033`·`T-034` 테스트는 둘 다 07 묶음에 없지만 TC-031 ⑥-b·TC-032의 768px 실패가 기존 결함 OI-40에 걸려 있어 지우지 않았다.
- 새 파일: `e2e/tasks/T-041.spec.ts`(`@task:T-041`, 9개 테스트). 앱 코드·개발 쪽 테스트·설정은 수정하지 않았다.

## 묶음 제안
- 추가 후보: 없음(Diff 화면 TC는 세션 시드가 필요해 핵심 묶음의 "세션 없음" 전제와 양립하지 않는다 — 04 §8 기존 결정과 동일).
- 제거 후보: 없음.

## 제안
- **07 TC-039 ⑨**: 「페이지 가로 넘침 0」은 1440에서 기존 상단바 넘침(OI-35·40·56 계열, 1442px)으로 통과할 수 없다. 「Diff 블록이 페이지를 넘기지 않음 + 블록 안 가로 스크롤」로 좁히거나, 상단바 결함을 고치는 지시서 뒤로 미루는 것을 권한다. qa 테스트는 Diff 전용 단언(통과)과 페이지 전체 단언(`expect.soft`)을 나눠 두었다.
- **TC-024 390px 홈 404px**: 홈의 연동 이상 알림 줄이 390px를 넘긴다. 기준 기록 이후 서버 쪽 연동 상태 문구가 길어졌을 가능성이 있다. 별도 결함 지시서(frontend-dev)가 필요하다. T-041 반려 사유로 쓸지는 PM 판단.
- **외부 폰트 CDN**: 모든 화면(`agent.html` 9행 등)이 `cdn.jsdelivr.net`의 Pretendard를 부른다(T-041 이전부터 있음). 외부망 없는 서버에서는 폰트가 시스템 글꼴로 대체될 뿐 기능 영향은 없으나, 지시서의 "외부 주소 호출 0" 원칙과 맞지 않으므로 vendoring 여부를 정할 것.
- 04 §8: 세션 시드 실행 명령(`--seed "java -cp <jar에서 꺼낸 postgresql.jar> e2e/seed/IssueSessions.java"`)과 JDBC 드라이버 꺼내는 방법을 한 줄 적어 두면 재실행이 쉽다.

## 검증
- 로그(이번 변경 TC-039): `/c/Users/Public/Documents/ESTsoft/CreatorTemp/qa-run-20261201-105408-6434.log`
```
    ..\docs\tasks\results\T-041-qa\task\artifacts\tasks-T-041-TC-039-9-dark--3489c-w-code-scrolls-inside-block-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: ..\docs\tasks\results\T-041-qa\task\artifacts\tasks-T-041-TC-039-9-dark--3489c-w-code-scrolls-inside-block-chromium\error-context.md

    attachment #3: trace (application/zip) ─────────────────────────────────────────────────────────
    ..\docs\tasks\results\T-041-qa\task\artifacts\tasks-T-041-TC-039-9-dark--3489c-w-code-scrolls-inside-block-chromium\trace.zip
    Usage:

        npx playwright show-trace ..\docs\tasks\results\T-041-qa\task\artifacts\tasks-T-041-TC-039-9-dark--3489c-w-code-scrolls-inside-block-chromium\trace.zip

    ────────────────────────────────────────────────────────────────────────────────────────────────

  2 failed
    [chromium] › tasks\T-041.spec.ts:257:5 › TC-039 (9) light 1440px no page overflow, code scrolls inside block @task:T-041 
    [chromium] › tasks\T-041.spec.ts:257:5 › TC-039 (9) dark 1440px no page overflow, code scrolls inside block @task:T-041 
  7 passed (49.0s)
playwright exited with code 1
== down
QA FAIL: test
```
- 로그(핵심 묶음): `/c/Users/Public/Documents/ESTsoft/CreatorTemp/qa-run-20261201-105842-6571.log`
```
    attachment #1: screenshot (image/png) ──────────────────────────────────────────────────────────
    ..\docs\tasks\results\T-041-qa\core\artifacts\core-narrow-topbar-TC-024--cbd4c--가로-넘침-없음-탭-아이콘-이동-종-버튼-알림함-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: ..\docs\tasks\results\T-041-qa\core\artifacts\core-narrow-topbar-TC-024--cbd4c--가로-넘침-없음-탭-아이콘-이동-종-버튼-알림함-chromium\error-context.md

    attachment #3: trace (application/zip) ─────────────────────────────────────────────────────────
    ..\docs\tasks\results\T-041-qa\core\artifacts\core-narrow-topbar-TC-024--cbd4c--가로-넘침-없음-탭-아이콘-이동-종-버튼-알림함-chromium\trace.zip
    Usage:

        npx playwright show-trace ..\docs\tasks\results\T-041-qa\core\artifacts\core-narrow-topbar-TC-024--cbd4c--가로-넘침-없음-탭-아이콘-이동-종-버튼-알림함-chromium\trace.zip

    ────────────────────────────────────────────────────────────────────────────────────────────────

  1 failed
    [chromium] › core\narrow-topbar.spec.ts:22:1 › TC-024 390px: 다섯 화면 가로 넘침 없음, 탭 아이콘 이동, 종 버튼 알림함 @core 
  12 passed (33.8s)
playwright exited with code 1
== down
QA FAIL: test
```
- 정리 확인: 마지막 실행 뒤 `http://127.0.0.1:8778/api/system/status` 응답 없음, 8778·54329 리슨 0, 프로세스 종료 거부 없음. 사용자의 8777 인스턴스는 건드리지 않음. 로그인 값 없음(인증 없는 앱), 보고서·`e2e/`·증거 텍스트 파일에 `QA_LOGIN` 문자열 없음. 커밋 없음. 작업 트리의 qa 산출물은 `docs/tasks/results/T-041-qa/`·이 보고서·`e2e/tasks/T-041.spec.ts`뿐이다(`trace.zip`·`app.log`는 `.gitignore` 처리됨).
- 실행 요약: 첫 실행에서 TC-039가 6개 실패했으나 원인은 테스트(기존 Pretendard CDN 요청을 새 외부 요청으로 센 것, 페이지 전체 폭과 Diff 폭을 한 단언에 둔 것)였다. 단언을 약화하지 않고 범위를 분리했다(새 외부 요청 0 유지, Diff 안 넘침 0 유지, 페이지 폭은 `expect.soft`로 별도 기록).
