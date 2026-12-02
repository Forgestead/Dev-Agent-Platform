# T-041 변경 설명서 — 에이전트 화면 Diff 문법 강조 (VS Code Dark+/Light+)

> 담당: frontend-dev (frontend-dev) · 2026-12-01 · 지시서: [T-041](../T-041-diff-문법-강조.md)

## 요약
S-02 「Diff」 탭의 코드 글자에 IDE처럼 문법 색을 입혔다(FR-601, 06 §3.3 「Diff 문법 강조」 ①~⑨). 추가·삭제 배경, `+`/`-`, 줄 번호 두 칸, 접기·거르기·400줄 이하 자동 펼침은 그대로다.
highlight.js 11.12.0 공식 배포본을 `static/vendor/highlight/`에 고정하고, hunk마다 수정 전/후 쪽을 이어 칠한 뒤 줄로 나눈다. `hljs-`·`language-` span 외 태그가 보이면 그 파일은 평문으로 돌아간다(`.tsx`·`.html` 속 JSX·script·style은 `language-*` span이 허용돼 칠해진다). 색은 CSS 변수라 테마를 바꿔도 다시 그리지 않는다. 서버·API 변경 없음, 버전 2.7.4.

## 그림
### 그림 1. `dfFill` 강조 흐름
```mermaid
flowchart TD
  A["dfFill(el) 처음 펼침"] --> B["hlPrepare(f)"]
  B --> C{"hlLang: 확장자 매핑 + hljs 있음?"}
  C -- 아니오 --> P["평문 esc()"]
  C -- 예 --> D{"2000줄 이하 + 200000자 이하?"}
  D -- 아니오 --> P2["평문 + 큰 파일 표시"]
  D -- 예 --> E["hlFile: hunk마다 hlHunk"]
  E --> F["수정 전 쪽(공통+삭제) / 수정 후 쪽(공통+추가) 각각 hljs.highlight"]
  F --> G["hlSplit: 줄 나누기 + span 닫고 다시 열기"]
  G --> H{"hljs-·language- span 외 태그 또는 짝 불일치 또는 줄 수 불일치?"}
  H -- 예 --> P
  H -- 아니오 --> R["줄별 HTML 사용 + / - 접두는 esc"]
  F -. 예외 .-> P
```
접힌 파일은 `dfFill`이 불리지 않으므로 강조 계산이 0이다(지연 그리기 유지). 공통 줄은 수정 후 쪽, `-` 줄은 수정 전 쪽, `+` 줄은 수정 후 쪽 결과를 쓴다. `@@` 머리와 `\ No newline…` 줄은 강조 입력에 넣지 않는다. 한 hunk라도 실패하면 파일 전체가 평문이다(색이 줄마다 섞이지 않게). 실패 때 `console.warn`은 페이지당 한 번만 내고(`hlWarn`), 문구는 원인별로 `unexpected markup`·`unbalanced span`·`line count mismatch`·`exception`으로 나뉜다(`hlBad`가 원인을 기록). 판단 노드의 인식 대상은 class가 `hljs-[a-z0-9_. -]*`이거나 `language-[a-z0-9-]+`인 span 열기와 `</span>`뿐이다. `language-` 뒤에 대문자·밑줄·추가 속성이 붙은 span은 허용 밖이라 평문으로 돌아간다.

### 그림 2. 컴포넌트·파일 구조
```mermaid
flowchart LR
  AH["agent.html"] --> LD["loadDiff / parseDiff (기존)"]
  LD --> DF["dfFill (수정)"]
  DF --> HP["hlPrepare / hlFile / hlHunk / hlRun / hlSplit / hlLang (신규)"]
  HP --> V["vendor/highlight/highlight.min.js, groovy, properties :::common"]
  AH --> CSS["--hl-* 변수 + .dfb .hljs-* (data-theme별)"]
  UI["ui.js 테마 전환 + storage 이벤트 (기존)"] --> CSS
  classDef common fill:#eef,stroke:#88a
  class V common
```
vendor 묶음은 이 화면에서만 `<script src="/vendor/highlight/…">`로 읽는다. 테마 전환은 `ui.js`가 `data-theme`만 바꾸고 CSS 변수가 색을 바꾼다.

### 그림 3. 데이터 요청 순서
```mermaid
sequenceDiagram
  participant U as 사용자
  participant P as agent.html
  participant S as 서버
  U->>P: Diff 탭
  P->>S: GET /api/agent/sessions/{id}/diff (기존 1회)
  S-->>P: diff 텍스트
  P->>P: parseDiff, 접힌 파일은 그리지 않음
  U->>P: 파일 펼침
  P->>P: dfFill → 강조 (네트워크 요청 없음)
```
새 요청은 없다. 라이브러리는 페이지 로드 때 정적 파일 3개(`/vendor/…`)만 더 받는다.

## 파일 지도
| 파일 | 추가/수정 | 역할 (한 줄) |
|---|---|---|
| `src/main/resources/static/agent.html` | 수정 | 강조 함수 8개 신규(`hlBad`·`hlWarn` 포함), `dfFill` 개편, `--hl-*` 색 CSS, vendor `<script>` 3줄 |
| `src/main/resources/static/vendor/highlight/highlight.min.js` | 추가 | highlight.js 11.12.0 common 묶음(원본 그대로) |
| `…/vendor/highlight/groovy.min.js`, `properties.min.js` | 추가 | `.gradle`, `.properties`용 언어(원본 그대로) |
| `…/vendor/highlight/LICENSE` | 추가 | BSD-3-Clause 원문 |
| `…/vendor/highlight/VERSION.md` | 추가 | 출처·버전·SHA-256 |
| `build.gradle` | 수정 | `version = '2.7.4'` |
| `CLAUDE.md` | 수정 | 「에이전트 화면의 문서·Diff」 항목 끝에 한 줄 |
| `docs/tasks/results/T-041/*.png` | 추가 | 스크린샷 5장 |

## 주요 결정
| 결정 | 이유 | 검토한 대안 |
|---|---|---|
| 출처: npm `@highlightjs/cdn-assets@11.12.0` (npm 본 패키지 `highlight.js`는 CommonJS라 브라우저용이 아님) | 공식 브라우저 빌드, 버전 고정 | CDN 직접 링크(외부망 금지) |
| 별도 빈 디렉터리에 받아 확인: 외부 주소는 주석 속 문서 URL뿐, `fetch`/`XMLHttpRequest`/`eval` 0 | 지시서 요구 | - |
| 묶음 = common(120KB급) + `groovy`(`.gradle`) + `properties` | `.gradle`은 groovy가 가장 가까움, `.properties`는 전용 언어 있음 | `.gradle`을 평문으로 |
| 스크립트 로드 `agent.html`만, 테마 CSS 미사용 | 범위 1 | - |
| 확장 매핑은 `Map`(프로토타입 키 `constructor`·`__proto__` 확장자 방어) | 보안 | 객체 리터럴 |
| 줄 나누기 정규식(`HL_TOKEN`)은 span 열기를 class가 정확히 `hljs-[a-z0-9_. -]*` 또는 `language-[a-z0-9-]+`인 것만 인정(+`</span>`·텍스트·개행). 다시 여는 span도 인식한 class 값만 쓴다 | 범위 5, 06 0.24 ⑥ | DOMParser(더 느리고 허용 범위가 넓음) |
| (재작업 R1) hljs가 JSX·HTML 속 script·style 등에서 내는 `<span class="language-xml">`·`language-javascript`·`language-css`를 허용(`language-[a-z0-9-]+` 한정, 속성 추가·대문자·밑줄은 거부). `.tsx`·`.jsx`·`.html`이 평문으로 떨어지지 않는다 | 06 0.24 ⑥ 개정, PM 반려 사유 | 1차 구현(허용 안 함 → 파일 전체 평문)은 흔한 파일이 색 없이 보여 사용자 요구에 미달 |
| (재작업 R4) 경고 문구를 원인별로 구분하고 페이지당 한 번만 낸다(`hlWarned`) | 「모두 펼치기」 때 파일마다 경고가 쌓이지 않게, 06 ⑥ "화면 오류 없음" 유지 | 파일마다 경고 |
| (재작업 R2·R3·R5) `.dfb .hljs-title.class_` 중복 규칙 삭제(타입 줄 규칙이 이미 포함·특이성도 더 높음), 안 쓰는 `catch (e)` → `catch {}`, 이번에 넣은 영어 주석 한국어로 | 검수 L1·L2·L4 | - |
| 기본 글자색은 지금 그대로(추가 줄 초록, 삭제 줄 빨강, 공통 줄 기본색) | 지시서가 "또는 지금 글자색" 허용, 추가/삭제 식별 유지 | `#D4D4D4`/`#000` 고정 |
| 큰 파일 표시는 `.l.meta` 한 줄(언어를 알 수 있을 때만) | 모르는 확장자에는 무의미 | 모든 평문에 표시 |
| 06 외 hunk 밖 문맥: hunk가 블록 주석 한가운데서 시작하면 그 구간 색이 일부 다를 수 있음(허용된 한계) | 범위 3 | - |
| DESIGN-SYSTEM.md는 만들지 않음 | 이 프로젝트는 React가 아니라 `ui.css`·`ui.js` 정적 화면이고 지시서가 파일을 지정함 | - |

### 토큰 색 매핑과 대비 (배경: 공통 줄 / 추가 줄 / 삭제 줄 중 최저)
`ui.css` 기준 배경(다크 `#1a2030`, 라이트 `#f7f8fb`, 추가·삭제는 13% 혼합)에서 계산한 WCAG 대비. 4.5 미달 값은 같은 계열에서 명도만 조정했다. 배경색은 바꾸지 않았다.

| 토큰 | hljs class | Dark+ 기준 → 사용값 (최저 대비) | Light+ 기준 → 사용값 (최저 대비) |
|---|---|---|---|
| 키워드·리터럴·section | `keyword` `literal` `section` | `#569CD6` → `#6CAEE2` (5.27, 기준값 4.27) | `#0000FF` (6.64) |
| 메타·doctag | `meta` `doctag` | `#C586C0` (4.52) | `#AF00DB` → `#9B00BD` (5.18, 기준값 4.22) |
| 문자열·심볼·링크 | `string` `symbol` `link` `code` | `#CE9178` (4.76) | `#A31515` (6.06) |
| 주석·인용 | `comment` `quote` | `#6A9955` → `#7DB06A` (4.97, 기준값 3.78) | `#008000` → `#006A00` (5.30, 기준값 3.97) |
| 숫자·불릿 | `number` `bullet` | `#B5CEA8` (7.41) | `#098658` → `#06704A` (4.74, 기준값 3.55) |
| 타입·클래스 | `type` `built_in` `class` `title.class_` `selector-class/id` | `#4EC9B0` (6.18) | `#267F99` → `#1B6C82` (4.62, 기준값 3.54) |
| 함수 이름 | `title` `title.function_` | `#DCDCAA` (8.91) | `#795E26` (4.71) |
| 변수·속성·매개변수 | `variable` `attr` `attribute` `params` `property` `selector-attr/pseudo` | `#9CDCFE` (8.44) | `#001080` (11.70) |
| 태그 이름 | `tag` `name` | `#569CD6` → `#6CAEE2` (5.27) | `#800000` (8.46) |
| 정규식 | `regexp` | `#D16969` → `#E27F7F` (4.54, 기준값 3.56) | `#811F3F` (7.37) |
| 기본 글자 | span 없음 | 현재 글자색 유지 | 현재 글자색 유지 |

주의: 기본 글자(추가 줄 초록 `--ok`, 삭제 줄 빨강 `--err`)는 기존 값 그대로이며 이번에 측정·조정하지 않았다.

### 확장자 매핑
| 확장자 | 언어 | 확장자 | 언어 |
|---|---|---|---|
| `.java` | java | `.css` | css |
| `.kt` `.kts` | kotlin | `.md` | markdown |
| `.ts` `.tsx` | typescript | `.gradle` | groovy (별도 파일 로드) |
| `.js` `.mjs` `.cjs` `.jsx` | javascript | `.sh` `.bash` | bash |
| `.py` | python | `.json` | json |
| `.sql` | sql | `.properties` | properties (별도 파일 로드) |
| `.yml` `.yaml` | yaml | 그 외·확장자 없음 | 평문(자동 감지 안 함) |
| `.xml` `.html` `.htm` | xml (html의 script·style은 `language-javascript`·`language-css` span으로 칠해짐) | `.tsx` `.jsx` | JSX 부분이 `language-xml` span으로 칠해짐 |

### vendor 파일 (SHA-256)
| 파일 | SHA-256 |
|---|---|
| highlight.min.js | `8ab71eb09c51f501e5e25157d9cff100e46cc29bcbfc744d0b746d451fca7f53` |
| groovy.min.js | `55b81d783372ed6c8c99d5c3568113845dceb93ea454c54f61582ef8d2970a17` |
| properties.min.js | `8a987022cc566fa5bfcd79058ec4ba010920d576fff809b92317295827402590` |
| LICENSE | `6c081431591d9df696c82dc598fe1423765b8a299b200ed00b281afd0f64c490` |

npm 무결성(`@highlightjs/cdn-assets@11.12.0`): `sha512-KvOKXODaiFmId9xaq3xc5xCL66wVLUuOngDbO9B/kewbFTqdGbn2nJxNhN3H5R1cgDTVj6R8vH0zgiNDEGjpDw==`.
`agent.html`에 새로 생긴 `<script src>`는 `/vendor/highlight/…` 상대 경로 3개뿐이다(외부 주소 추가 0).

## 지시서 밖 추가
없음. (검증용 스크립트는 저장소에 넣지 않고 임시 폴더에서만 썼다.)

## 제안
1. **사전 존재 — 1440 폭 상단바 가로 넘침**: Pretendard CDN을 못 받는 환경(외부망 없는 서버 포함)에서는 폰트 대체로 상단바(`.right`·`.notice-wrap`)가 1440에서 약 45px 넘친다(`scrollWidth` 1485). CDN을 받아도 1442(2px)다. 이 작업과 무관하며(Diff 파일을 펼쳐도 폭이 늘지 않음을 확인) 고치지 않았다. 별도 지시서 후보.
2. **사전 존재 — inspect FAIL 6건**: 상단바 이모지·그라디언트 버튼·10px 단축키 표시·그림자·768 가로 넘침(`#verTag` 등)·고대비 문구 등 기존 화면 전반의 것이며 Diff 영역과 무관하다. 이 작업 범위(색만)에서는 FAIL 0을 만들 수 없다.
3. 06 모바일 동작은 §3.3에 해당 줄이 있어 그대로 따랐다(누락 없음). 06에는 "세션 목록→상세 2단계"로 적혀 있지만 현재 구현은 980px 이하에서 사이드바가 본문 위로 쌓이는 방식이다(06 현행 항목 "4단계까지: 현행"과는 일치). 모바일 스크린샷 때문에 확인한 사실만 기록한다.
4. (처리됨, 재작업 R1) JSX·HTML이 섞인 파일의 `language-*` span은 06 0.24 ⑥에 따라 `language-[a-z0-9-]+` 한정으로 허용했다. 더 제안할 것 없음. 리뷰 M2(「모두 펼치기」 강조 총량 상한 없음)는 OI-57로 이미 올라가 있어 이번 범위 밖이다.
5. `.taste-skill/` 산출물은 임시 폴더에 쓰도록 해서 저장소에 남기지 않았다.

## 검증
- 검증 명령: `./gradlew.bat test bootJar -q` → 통과(exit 0, 전체 시험 회귀 없음). 재작업 후 다시 실행했다.
- 문법 검사: `agent.html`의 마지막 인라인 `<script>` 본문을 추출해 `node --check` → 통과(`ui.js`는 수정하지 않음).
- 논리 시험(Node `vm`에서 `agent.html`의 강조 함수 구간과 vendor 파일을 그대로 실행): **45건 전부 통과**. 1차에 쓴 스크립트는 임시 폴더라 남아 있지 않아 같은 항목을 다시 짰고 R1 항목을 더했다. 범위: (R1) `.tsx` JSX·`.html` script·style이 `language-` span으로 칠해짐, `language-Xml`·`language-x_y`·`language-`(빈 값)·`language-xml` + `onclick` 속성·`hljs-a` + `id` 속성·`hljs-A`는 평문 되돌림(`hlSplit` null), 여러 줄 `language-xml` span이 줄마다 닫고 다시 열림, 악성 문자열 3종이 `.tsx`·`.html`·`.java` 모두 강조된 채 글자 그대로(`<img|script|svg` 태그 0). 유지: 줄 나누기 닫고 다시 열기, `<img>`·짝 없는 `</span>`·미닫힘 거부, 확장자 매핑(대문자·`constructor`·`__proto__`·없음·`.xyz`), 블록 주석 hunk 모든 줄 주석색, `\ No newline` 평문, 2,000줄(강조)·2,001줄(평문+큰 파일)·200,000자 초과 평문, 경고 페이지당 1회와 원인별 문구 3종(`unexpected markup`·`unbalanced span`·`line count mismatch`)·예외 시 평문, `hljs` 없음 시 평문.
- 브라우저 확인(8778 앱 + Playwright `playwright-core`·시스템 Chrome, 합성 데이터만: 세션·diff API·시스템 API를 `route`로 고정, 실제 경로·계정 정보 없음):
  - R1: 합성 diff의 `OrderList.tsx`(JSX, `language-` span 2개 포함 `hljs-`·`language-` span 52개), `index.html`(script·style, `language-` span 3개 포함 60개)이 칠해진다. `.java` 11개·`.yml` 5개도 그대로다. 1440 스크린샷에서 `.tsx`의 JSX 태그·속성·문자열·주석, `.html`의 `<script>` 안 키워드·문자열·주석, `<style>` 안 속성이 각각 다른 색으로 보인다.
  - ⑦(악성 문자열 `<img src=x onerror=alert(1)>`, `</span><script>window.__x=1</script>`, `"><svg onload=window.__y=1>`를 `.tsx`·`.html`·`.java` 줄에 넣음): 이제 평문 되돌림이 아니라 **강조된 채 글자 그대로** 표시된다(파일 3개 모두 span 수 28~54개, 표시 글자에 세 문자열 전부 포함). `#diff` 안 `img`·`script`·`svg` 요소 0, `window.__x`·`window.__y` `undefined`, 대화상자 0, 경고 0.
  - 이전 확인 항목(①~⑤·⑧·⑨: 배경·접두·줄 번호 유지, 테마 전환 시 같은 DOM에서 색만 변경, 모르는 확장자 평문, 접힌 파일 비어 있음, 2,001줄 평문 표시, 가로 스크롤)은 코드 경로가 바뀌지 않았고 위 논리 시험 + 스크린샷으로 다시 확인했다. 이번에 브라우저로 직접 다시 돌리지 않은 것: 테마 전환 DOM 동일성·2,001줄 표시(1차 확인 결과 유지, 변경 부위 밖).
- 넘침: 390·1440 `scrollWidth` = `innerWidth`(라이트·다크). 768은 `scrollWidth` 932로 넘친다 — 원인은 기존 상단바(`#topRight`·`.notice-wrap`·`#usageBattery`, 오른쪽 끝 944px)이며 Diff 영역이 아니다(1차 보고의 사전 존재 항목과 같다, 제안 1·2).
- 터치 영역: 이번 변경은 색만 바꾸며 버튼·링크·입력의 크기는 건드리지 않았다. 측정에서 44px 미만은 기존 요소(상단바·탭·「모두 펼치기」 등, 390에서 15개)이며 이번 변경 요소가 아니다.
- inspect(`--app`, `http://127.0.0.1:8778/agent.html#s=1`, 세션 없는 빈 화면): 5 FAIL — 버튼 효과·그림자·10px 단축키 표시·h1 없음·768 상단바 넘침으로 모두 기존 화면 전반이며 Diff와 무관하다(제안 2). 이번에 고친 줄(214~225, 1141~1215행)에 대한 lint 지적 0. **FAIL 0 미달성(사전 존재, T-025 선례·OI-35·OI-40·OI-56)**.
- 앱: 8778 한 개만 띄웠고(8777 미사용) `stop-app.sh`로 종료, 포트 닫힘(HTTP 000) 확인.
- 스크린샷(`docs/tasks/results/T-041/`, 재작업으로 다시 찍음, `.tsx`·`.html` 포함): `1440.png`(라이트, 전체 페이지), `768.png`·`390.png`(라이트), `dark-1440.png`, `dark-390.png`. 768·390은 목록 때문에 전체 페이지가 매우 길어 Diff 영역(`#p-diff`)만 잘랐고, 고정 상단바가 겹치지 않게 캡처 직전에 `.top`만 `position: static`으로 바꿨다(저장소 코드 변경 아님).
- Figma: 반영 안 함(지시서 기본값).

## 재작업 이력
- 2026-12-01 (PM 반려 R1~R6): R1 `HL_TOKEN`이 `language-[a-z0-9-]+` span을 인식(다시 여는 span도 인식한 값만) — `.tsx`·`.jsx`·`.html`이 칠해짐, 허용 밖 class·속성은 여전히 평문. R2 `.hljs-title.class_` 중복 규칙 1개 삭제. R3 `catch (e)` → `catch {}`. R4 경고 원인별 구분(`hlBad`)·페이지당 한 번(`hlWarn`). R5 영어 주석(CSS 214행, 줄 나누기 구분선 주석 등) 한국어로. R6 `CLAUDE.md` 한 줄의 "`hljs-` span 외 태그"를 "`hljs-`·`language-` span 외 태그"로. 설명서의 요약·그림 1·주요 결정·확장자 표·제안 4·검증·스크린샷 5장을 갱신. 리뷰 M2는 OI-57로 범위 밖.
