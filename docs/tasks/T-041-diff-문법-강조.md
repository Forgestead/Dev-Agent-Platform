# T-041. 에이전트 화면 Diff 문법 강조 (VS Code Dark+/Light+ 색)

```
id: T-041
담당: frontend-dev (frontend-dev)
상태: 완료
depends: []
병렬: 가능 (T-042는 이 작업 완료 뒤 착수 — README에 2.7.4 내용을 실제 구현대로 적기 위해)
충돌: 없음 (`build.gradle`은 이 작업만 고친다)
관련 제안: -
Redmine 일감: 없음
Figma 반영: 아니오
유형: 구현
QA 확인: 예
DB 접속: 없음
대상: -
대상 저장소: -
클러스터 접속: 없음
수집 자료: -
작성: 2026-12-01
```

## 목적
에이전트 화면(S-02) 「Diff」 탭의 코드 줄이 지금은 평문 + 추가/삭제 배경색뿐이다. 사용자 결정(2026-12-01)대로 **배경색(추가 초록·삭제 빨강)은 그대로 두고 글자만 IDE처럼 문법 색**을 입힌다. 색 계열은 VS Code 기본 테마 — 다크 테마는 **Dark+**, 라이트 테마는 **Light+**.

서버·API·설정은 바꾸지 않는다(화면 정적 파일만). 버전 2.7.4(메인 세션이 사용자에게 제시해 승인받은 값 — 그대로 쓴다).

## 근거
- 결정: 사용자 결정 2026-12-01(메인 세션 전달 — highlight.js vendoring·확장자 매핑·hunk 단위 이어 칠하기·Dark+/Light+·큰 파일 평문·2.7.4)
- 화면: [06 §3.3 S-02](../06-functional-specification.md#33-s-02-에이전트) 「Diff 문법 강조」(0.23 신규 — 업무 규칙 ①~⑨, 모바일 동작)
- 요구사항: `FR-601` ([01 §4](../01-requirements.md))
- 테스트: `TC-039` ①~⑨(신규), 회귀 `TC-010`·핵심 묶음 `@core` ([07 §4·§8](../07-test-plan.md))
- 진단(PM 코드 확인, HEAD a5b8eec):
  - `static/agent.html` `loadDiff()`(1077행): diff API → `parseDiff` → 파일별 `<details class="df" ontoggle="dfFill(this)">`. 전체 400줄 이하면 처음부터 펼침.
  - `parseDiff(text)`(1103행): 파일마다 `lines`(hunk 머리 `@@`·`+`·`-`·` `·`\` 줄 원문), `add`/`del` 수, `tag`(신규·삭제·이름 변경·바이너리).
  - `dfFill(el)`(1123행): 처음 펼칠 때 한 번 그린다(`dataset.done`). 줄마다 `esc(l)` 평문 + `.l.add`/`.l.del`/`.l.hunk`/`.l.meta`, 왼쪽 `<i>` 두 칸 = 수정 전/후 줄 번호. 줄 스타일은 같은 파일 `<style>` 207행 근처(`.dfb .l { white-space: pre; … }`).
  - 테마: `ui.js`가 `document.documentElement.dataset.theme`(`dark`/`light`)를 바꾸고, 다른 문서는 `storage` 이벤트로 맞춘다(45~59행). CSS 변수가 `[data-theme=…]`에 따라 바뀌게 하면 다시 그리지 않아도 색이 따라간다.

## 관련 코드 경로
- 수정: `src/main/resources/static/agent.html`(`dfFill` 및 보조 함수, Diff 줄 CSS — `loadDiff`·`parseDiff`의 기존 동작은 유지)
- 신규: `src/main/resources/static/vendor/highlight/`(highlight.js 묶음 `*.min.js`, `LICENSE`(BSD-3-Clause 원문), 출처·버전·SHA-256을 적은 `README.md` 또는 `VERSION` — 이름은 구현 결정)
- 수정(필요하면): `src/main/resources/static/ui.css`(토큰 색 CSS 변수를 공통 테마 변수 옆에 둘 경우만 — `agent.html` `<style>` 안에 둬도 된다)
- 수정: `build.gradle` `version = '2.7.4'`
- 수정: `CLAUDE.md` 「에이전트 화면의 문서·Diff」 항목에 **한 줄** 추가(아래 범위 6)
- 시험: `e2e/`는 qa가 쓴다(이 작업은 고치지 않는다)

## 범위
1. **highlight.js vendoring**: 공식 배포본(11.x 최신 안정판, 버전 고정)을 `static/vendor/highlight/`에 넣는다. CDN·외부 주소를 부르지 않는다(외부망 없는 서버에서도 동작). 묶음은 자주 쓰는 언어만(대략 100KB 안팎 — 공식 common 묶음 + 필요한 언어 파일 몇 개 정도). 받은 출처(npm 패키지 이름·버전)와 파일별 SHA-256을 vendor 폴더 안 기록 파일과 설명서에 적는다. `LICENSE`는 원문 그대로. `agent.html`에서만 `<script src="/vendor/highlight/…">`로 읽는다(다른 화면에는 넣지 않는다). 테마 CSS(`styles/*.css`)는 쓰지 않는다 — 색은 범위 4의 CSS 변수로.
2. **확장자 → 언어**: 파일 경로의 확장자(마지막 경로 조각 기준, 대소문자 무시)로 고른다. 최소 `.java` `.kt`/`.kts` `.ts`/`.tsx` `.js`/`.mjs`/`.cjs`/`.jsx` `.py` `.sql` `.yml`/`.yaml` `.xml` `.html`/`.htm` `.css` `.md` `.gradle`(groovy가 묶음에 없으면 평문이나 가까운 언어 — 설명서에 결정) `.sh`/`.bash` `.json` `.properties`(가능하면). 모르는 확장자·확장자 없음·`hljs.getLanguage()`가 없는 언어는 **평문**(지금과 같음). `highlightAuto`(자동 감지)는 쓰지 않는다.
3. **여러 줄 문법 깨짐 방지**: hunk마다 **수정 전 쪽**(공통 줄 + `-` 줄)과 **수정 후 쪽**(공통 줄 + `+` 줄)을 각각 `+`/`-`/공백 접두 문자를 뗀 원문으로 이어 붙여 한 번씩 강조한 뒤, 결과 HTML을 줄 단위로 다시 나눈다. 줄 경계에서 열린 `<span>`은 그 줄 끝에서 닫고 다음 줄 앞에서 같은 class로 다시 연다. 공통 줄은 수정 후 쪽 결과를, `-` 줄은 수정 전 쪽 결과를, `+` 줄은 수정 후 쪽 결과를 쓴다. `\ No newline at end of file`(`\` 줄)·hunk 머리는 지금처럼 평문(강조 입력에 넣지 않는다). hunk가 블록 주석 중간에서 시작하는 경우처럼 hunk 밖 문맥을 모르는 것은 받아들인다(색이 일부 다를 수 있음 — 설명서에 한 줄).
4. **색 = Dark+/Light+ 토큰 색을 CSS 변수로**: `[data-theme=dark]`는 Dark+, `[data-theme=light]`(기본)는 Light+. 아래는 기준값이다(highlight.js class → VS Code 토큰). 매핑 세부(예: `hljs-attr`·`hljs-meta`·`hljs-built_in`)는 구현 결정, 설명서에 표로.

   | 토큰 | hljs class(예) | Dark+ | Light+ |
   |---|---|---|---|
   | 키워드·리터럴(`true`·`null`) | `keyword`, `literal` | `#569CD6` | `#0000FF` |
   | 제어 흐름·전처리·`meta` | (`keyword` 중 제어는 구분 안 해도 됨), `meta` | `#C586C0` | `#AF00DB` |
   | 문자열 | `string` | `#CE9178` | `#A31515` |
   | 주석 | `comment`, `quote` | `#6A9955` | `#008000` |
   | 숫자 | `number` | `#B5CEA8` | `#098658` |
   | 타입·클래스 | `type`, `title.class`, `built_in` | `#4EC9B0` | `#267F99` |
   | 함수 이름 | `title.function` | `#DCDCAA` | `#795E26` |
   | 변수·속성·매개변수 | `variable`, `attr`, `params`, `property` | `#9CDCFE` | `#001080` |
   | 태그 이름 | `name`, `tag` | `#569CD6` | `#800000` |
   | 정규식 | `regexp` | `#D16969` | `#811F3F` |
   | 기본 글자 | (span 없음) | `#D4D4D4` 계열(또는 지금 글자색) | `#000000` 계열(또는 지금 글자색) |

   **가독성**: 추가·삭제 줄 배경 위에서 일반 글자 대비 4.5:1 이상을 목표로 한다. 미달인 토큰은 같은 색상 계열 안에서 명도만 조정하고, 조정한 값과 대비 수치를 설명서 표에 적는다. 배경색 값 자체는 바꾸지 않는다(필요하면 설명서 `제안`으로).
   테마 전환 때 다시 그리지 않고 CSS 변수만으로 색이 바뀌어야 한다(다른 탭에서 테마를 바꿔도 `storage` 이벤트로 맞춰지는 기존 동작 그대로).
5. **보안(필수)**: 서버가 준 diff 글은 신뢰하지 않는다.
   - 강조는 반드시 `hljs.highlight(code, { language, ignoreIllegals: true }).value`만 쓴다(이 결과는 텍스트를 이스케이프한 HTML). `innerHTML`로 원문을 넣는 다른 경로를 만들지 않는다.
   - 줄 나누기 단계는 결과 HTML에서 **정확히 `<span class="hljs-…">`(class 값은 `[a-z0-9_. -]` 만), `<span class="language-…">`(class 값은 `language-` 뒤 `[a-z0-9-]+` 만 — hljs 하위 언어 출력: JSX, HTML 속 script·style. 06 0.24 ⑥, 2026-12-01 검수에서 추가)과 `</span>`만** 태그로 인식한다. 그 밖의 `<`가 하나라도 나오거나 열고 닫기 짝이 맞지 않으면 그 파일 전체를 평문(`esc`) 경로로 되돌린다. 다시 여는 span의 class는 인식한 값만 쓴다(원문에서 복사한 속성을 그대로 붙이지 않는다).
   - 강조 실패(예외)·라이브러리 미로딩(`window.hljs` 없음)은 평문으로 그리고 콘솔 오류를 내지 않는다(`console.warn` 한 줄 이하).
   - 파일 경로(`f.path`)·`summary` 표시는 지금처럼 `esc`.
6. **성능**: 펼칠 때만 칠한다(`dfFill` 지연 그리기 유지 — 접힌 파일은 강조 계산 0). 한 파일의 `lines`가 **2,000줄을 넘거나** 강조 입력 글자 수가 **200,000자를 넘으면** 평문(문턱값은 상수로). 평문으로 그린 경우 파일 머리나 첫 줄에 「큰 파일 — 문법 강조 생략」 같은 작은 표시를 둔다(문구 구현 결정).
7. **그대로 둘 것**: `+`/`-` 접두 문자 표시 방식, 줄 번호 두 칸, `.l.add`/`.l.del`/`.l.hunk`/`.l.meta` 배경, 파일별 접기·「모두 펼치기/접기」·거르기, 400줄 이하 자동 펼침, 가로 스크롤(줄바꿈 없음).
8. **CLAUDE.md 한 줄**: 「에이전트 화면의 문서·Diff」 항목 끝에 문법 강조 요지를 한 줄로 — vendor 경로와 버전 고정, hunk 단위 전/후 쪽 이어 칠한 뒤 줄 나누기, span 외 태그가 보이면 평문 되돌림, 2,000줄·200,000자 초과 평문, 색은 CSS 변수(Dark+/Light+). CLAUDE.md 「버전」 절은 고치지 않는다.
9. `build.gradle` 2.7.4. README는 T-042가 고친다(이 작업에서 고치지 않는다 — 단, `## 라이선스` 절의 서드파티 표기도 T-042에서).

## 범위 밖
- 서버 코드·API(`/api/agent/sessions/{id}/diff`)·설정 키·DB.
- 다른 화면(리서치·플랫폼 관리)의 마크다운 코드 블록 강조, 설계안·변경 요약 문서의 코드 블록 — 필요해 보이면 설명서 `제안`.
- 좌우 나란히 보기(split view), 단어 단위 변경 강조, 줄 접기.
- 추가·삭제 배경색 값 변경, 디자인 시스템 전체 색 정리.

## 완료 조건
- [ ] `TC-039` ①~⑨를 설명서에서 직접 확인한 결과(헤드리스 스크립트나 수동, 방법 구현 결정)가 있다. qa 확인은 PM이 따로 부른다
- [ ] (재작업 R1) JSX가 든 `.tsx`·`.jsx`와 `<script>`·`<style>`이 든 `.html`이 평문으로 떨어지지 않고 칠해진다(브라우저 확인 + 논리 시험). `language-` 뒤에 `[a-z0-9-]` 밖 문자·추가 속성이 붙은 span은 여전히 평문 되돌림(논리 시험)
- [ ] `node --check`로 `agent.html` 안 스크립트(추출본)와 수정한 `ui.js`(고쳤다면) 문법 통과
- [ ] 강조 결과 줄 나누기에서 span 외 태그·짝 불일치 시 평문으로 되돌리는 경로가 있고, 악성 문자열(`<img src=x onerror=alert(1)>`, `</span><script>`, `"><svg onload=…>`)이 든 줄이 글자 그대로 보이고 실행되지 않음을 확인한 기록
- [ ] vendor 폴더에 `LICENSE`(BSD-3-Clause 원문)·버전·SHA-256 기록, 외부 주소 호출 0(설명서에 `agent.html`의 새 `<script src>`가 `/vendor/` 상대 경로뿐임을 명시)
- [ ] 다크·라이트 각각 390·1440 폭 스크린샷(문법 색이 보이는 diff 화면) — 390·768·1440 세 장 규칙은 라이트 기준으로 맞추고, 다크는 390·1440 두 장. inspect FAIL 0
- [ ] `./gradlew test bootJar` 통과(서버 코드 변경 없음 — 전체 시험 회귀 확인), jar 안에 `static/vendor/highlight/` 포함
- [ ] `build.gradle` 2.7.4, `CLAUDE.md` 한 줄 추가
- [ ] 변경 파일이 관련 코드 경로의 파일뿐(설명서 파일 지도). 바뀐 함수 50줄 이하
- [ ] 변경 설명서(`docs/tasks/results/T-041-diff-문법-강조.md`)에 `dfFill` 강조 흐름 그림(Mermaid `flowchart` — 크기 문턱 → 언어 결정 → hunk 전/후 쪽 강조 → 줄 나누기·검사 → 실패 시 평문)과 설명, 토큰 색 매핑·대비 표, 확장자 매핑 표

## 변경 설명서
개발 에이전트가 작성: [results/T-041-diff-문법-강조.md](./results/T-041-diff-문법-강조.md)

## 검증 명령
```bash
./gradlew test bootJar
```
(추가: `agent.html`의 `<script>` 본문을 추출해 `node --check` — 방법은 설명서에)

## 검증 증거
- 일시: 2026-12-01 (재작업 R1~R6)
- 명령: `./gradlew.bat test bootJar -q` + `agent.html` 인라인 스크립트 추출 `node --check` + Node `vm` 논리 시험 45건 + Playwright 브라우저 확인(8778 하나만, 합성 데이터·route 고정, 라이트 1440·768·390 / 다크 1440·390) + taste lint·inspect
- 결과: gradle test·bootJar 통과(exit 0), node --check 통과, 논리 시험 45/45(R1: `.tsx`·`.html`이 `language-` span으로 칠해짐, `language-` 허용 밖 class·속성은 평문 되돌림), 브라우저에서 `.tsx`(52 span)·`.html`(60 span) 칠해짐 + 악성 문자열 3종이 강조된 채 글자 그대로(img·script·svg 요소 0, `window.__x`·`__y` 미정의, 대화상자 0, 경고 0), 390·1440 넘침 없음(768은 기존 상단바 넘침 932), inspect 5 FAIL은 기존 화면 전반(Diff 무관, FAIL 0 미달성 — 설명서 제안 1·2, OI-56), 수정한 줄 lint 지적 0, 앱 종료·8778 닫힘 확인. 스크린샷 `results/T-041/{1440,768,390,dark-1440,dark-390}.png` 재촬영
- 변경 설명서: [results/T-041-diff-문법-강조.md](./results/T-041-diff-문법-강조.md)

## 이력
| 일자 | 상태 | 내용 |
|---|---|---|
| 2026-12-01 | 대기 | 발행(사용자 결정 2026-12-01). QA 확인: 예 — qa는 이슈 세션 시드(`e2e/seed/IssueSessions.java`) + diff API 응답을 Playwright `route`로 고정 diff로 바꿔 확인(07 TC-039 사전 조건). 리뷰: `typescript-reviewer` 1회(줄 나누기·이스케이프 중심) |
| 2026-12-01 | 반려 | PM 검수(1차). **통과한 것**: PM 재실행 `./gradlew.bat test bootJar` exit 0, jar에 `static/vendor/highlight/` 5개, `agent.html` 428~1305행 스크립트 `node --check` 통과, 변경 파일 = 파일 지도(untracked `vendor/`·`results/` 포함), 지시서 검증 증거·상태 외 변경 없음, 01~07·BOARD 변경 없음, 390 스크린샷 넘침·깨짐 없음, typescript-reviewer CRITICAL·HIGH 0(vendor 바이트 일치·이스케이프 실측). inspect 6 FAIL·1440 상단바 넘침은 기존 것으로 인정(이 변경으로 생긴 FAIL 0 — T-025 선례, OI-35·OI-40·OI-56). **반려 사유**: 사용자 요구는 "IDE처럼 읽히는 색"인데 흔한 대상인 `.tsx`·`.jsx`(JSX)와 `.html`(script·style)이 hljs 하위 언어 span(`language-xml`·`language-javascript`·`language-css`) 때문에 파일 전체가 평문이 된다(리뷰 M1, 설명서 제안 4). 06 ⑥·범위 5를 PM이 고쳤다(0.24 — `language-[a-z0-9-]+` 허용). **재작업**: R1 `HL_TOKEN`의 열기 span class 패턴을 정확히 `hljs-[a-z0-9_. -]*` 또는 `language-[a-z0-9-]+`로(다시 여는 span도 인식한 값만). 완료 조건 R1 항목 확인(브라우저 + 논리 시험 — 기존 28건 유지, 악성 문자열 ⑦ 결과는 이제 평문 되돌림이 아니라 강조된 채 글자 그대로여야 함 — img·script·svg 요소 0, `window.__x` 미정의 다시 확인). R2(L1) `.dfb .hljs-title.class_` 중복 규칙 하나 제거. R3(L2) 쓰지 않는 `catch (e)` → `catch {}`. R4(L3) 경고 문구를 원인별로 구분(허용 밖 마크업 / 줄 수 불일치)하고, 페이지당 한 번만 낸다(「모두 펼치기」 때 파일마다 쌓이지 않게 — 06 ⑥ "화면 오류 없음" 유지). R5(L4) 새 주석(214행 CSS 주석, 1141행 구분선 주석 등 이번에 추가한 영어 주석) 한국어로. R6 `CLAUDE.md`에 이번에 넣은 한 줄의 "`hljs-` span 외 태그"를 "`hljs-`·`language-` span 외 태그"로(한 줄 유지). 설명서의 주요 결정 표(language-* 행)·확장자 표·그림 1 판단 노드·검증 절을 갱신하고, 스크린샷은 Diff가 바뀌므로 다시 찍는다(라이트 390·768·1440, 다크 390·1440 — `.tsx`·`.html`이 보이게). 리뷰 M2(「모두 펼치기」 강조 총량 상한 없음)는 이번 범위 밖 — OI-57. typescript-reviewer는 다시 부르지 않는다(PM 검수로 확인) |
| 2026-12-01 | 검수 요청 | PM 검수(2차, 재작업 R1~R6) **PM 확인 통과 → qa 확인 대기**. PM 재실행 `./gradlew.bat test bootJar` exit 0, jar 안 `agent.html`이 소스와 바이트 일치(재작업 뒤 주석 수정분 포함 — 개발 측이 생략한 gradle 재실행을 PM이 대신 확인), jar에 `static/vendor/highlight/` 5개. 인라인 스크립트(428~1309행) 추출 `node --check` 통과. 코드 대조: R1 `HL_TOKEN` = `hljs-[a-z0-9_. -]*` 또는 `language-[a-z0-9-]+`(문자 집합에 `"`·`>`·공백 외 속성이 들어갈 수 없음), 다시 여는 span은 캡처값 `m[1]`만 사용 / R2 `.hljs-title.class_` 규칙 1개 / R3 이번 추가분 `catch {}`(나머지 `catch (e)`는 기존 코드) / R4 `hlBad`(unexpected markup·unbalanced span·line count mismatch)·`exception`, `hlWarn` 페이지당 1회 / R5 새 주석 한국어 / R6 CLAUDE.md 한 줄 "`hljs-`·`language-` span 외 태그". 바뀐 함수 모두 50줄 이하. 지시서는 검증 증거·상태만 변경, 01~07·BOARD·proposals 개발 측 변경 없음, `git status`(untracked 포함) = 파일 지도. 설명서 그림 1 판단 노드·주요 결정·확장자 표·재작업 이력 갱신 확인. 390 스크린샷: `.tsx`(JSX)·`.html`(script·style) 칠해짐, 화면 넘침 없음(코드 줄은 의도된 가로 스크롤). inspect 5 FAIL·768 상단바 넘침은 기존 것으로 인정(1차와 같음, OI-56·OI-40/41). 다음: qa TC-039 확인 |
| 2026-12-01 | 완료 | qa 판정(PM). [qa 보고서](./results/T-041-diff-문법-강조-qa.md) QA FAIL(변경 오류 0, 회귀 1, 기존 결함 1)을 PM이 가름: `report.json` task 7통과·2실패, core 12통과·1실패로 보고서 표·`## 검증` 마지막 줄과 일치. **TC-039** ①~⑧·⑨ 390(라이트·다크) 통과 — Diff 색·배경 유지·같은 노드 테마 전환·JSX/script/style·평문 되돌림·2,001줄 생략·악성 문자열 비실행·지연 그리기. ⑨ 1440 페이지 폭 1442는 `#diff` 안 넘침 0이고 Diff를 열지 않은 화면도 1442라 **기존 결함(OI-56)** — 07 0.51에서 ⑨ 기대를 Diff 블록 단위로 좁힘. **TC-024 390 홈 404**(qa 분류 회귀)는 원인을 PM이 확인: 홈 연동 이상 callout에 들어간 `NoMessengerAdapter` 상태 문구의 끊을 곳 없는 긴 낱말(T-013 2.5.0 `3b3ee4c`) + callout 줄바꿈 없음. qa 기준 기록(11-30 11:14)이 T-013 이전이라 회귀로 잡혔을 뿐, T-041은 `home.html`·`ui.*`를 바꾸지 않았다 → T-041 판정과 무관한 기존 결함, **OI-58** 등록(지시서는 사용자가 정한 뒤). qa 제안 ③ Pretendard vendoring → OI-56에 합침, ④ 시드 명령 → 04 0.24 §8 |
