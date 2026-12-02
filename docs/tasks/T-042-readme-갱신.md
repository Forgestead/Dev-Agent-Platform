# T-042. README 갱신 — 2.4.0~2.7.4 변경 반영·정확성 점검

```
id: T-042
담당: backend-dev (backend-dev)
상태: 완료
depends: [T-041]
병렬: 불가 (2.7.4 Diff 문법 강조를 T-041 실제 구현대로 적는다 — T-041 PM 검수 통과 뒤 착수)
충돌: 없음 (`README.md`만)
관련 제안: -
Redmine 일감: 없음
Figma 반영: 아니오
유형: 문서
QA 확인: 아니오
DB 접속: 없음
대상: -
대상 저장소: -
클러스터 접속: 없음
수집 자료: -
작성: 2026-12-01
```

## 목적
사용자 요청(2026-12-01, "지금 수정한 사항들이 README에도 수정해 줄 수 있을까"). `README.md`가 2.4.0~2.7.3과 2.7.4(T-041)의 사용자에게 보이는 변경을 정확히 담도록 점검하고 빠진 것만 채운다. 이미 들어간 내용은 **중복해서 쓰지 않고 코드와 맞는지만** 확인한다.

QA 확인은 아니오다(문서만 — 동작 변화 없음). 버전은 올리지 않는다(CLAUDE.md 「버전」 — 문서만 고친 커밋은 그대로).

## 근거
- 요청: 사용자 2026-12-01(메인 세션 전달)
- 변경 내역(정답 기준 — 코드와 이 문서가 다르면 코드가 맞다, 다르면 설명서에 보고):
  - 2.4.0 내 저장소 이슈 시작: [06 §3.3 S-02](../06-functional-specification.md#33-s-02-에이전트) 「내 저장소에서 바로 고르기」, T-032·T-033
  - 2.4.1 다른 탭에서 바꾼 대상 프로젝트 반영(탭 복귀 때 다시 읽기): 06 §3.3 같은 절, §3.7, T-034
  - 2.5.0 Telegram 연동·페어링 코드·설정 키: [06 §3.5](../06-functional-specification.md#35-s-04-메신저) Phase 4, T-013
  - 2.6.0 `/` 명령 메뉴: [06 §4.2](../06-functional-specification.md#42-메신저-명령-체계-phase-2-이후-자기-대화) 「Telegram `/` 명령 메뉴」, T-035
  - 2.7.0~2.7.1 선택 버튼(인자 없는 `/ask`·`/issue`·`/project_remove`, 확인 대기 알림 버튼): 06 §4.2 「메신저 선택 버튼」, T-036·T-037·T-038
  - 2.7.2 대기열 세션 중단(`이슈 중단`·`/stop`이 NEW·PREPARING·READY도): 06 §4.2 「세션 중단 대상」, T-039
  - 2.7.3 GitHub 토큰 `toString` 가림·Telegram 응답 본문 전체 제한 시간: T-040
  - 2.7.4 Diff 문법 강조: 06 §3.3 「Diff 문법 강조」, T-041 설명서
  - GitHub 토큰 권한(비공개 저장소 포함): fine-grained PAT, Repository access "All repositories", 권한 Issues·Contents·Pull requests **Read and write**, Metadata **Read**
- PM 점검(HEAD a5b8eec, 키워드 확인만): README에 `페어링`·`TELEGRAM_`·`/stop`·`/ask`·`/project_remove`·`All repositories`·`Metadata` 언급은 있다. `issues-start`·「내 저장소」 이슈 시작·탭 복귀 다시 읽기·토큰 가림·Diff 문법 강조는 언급이 없다. `## 설치 & 실행` 제목이 289·290행에 **두 번** 연달아 있다(중복 제거). `## 라이선스`는 MIT 한 줄뿐(서드파티 highlight.js BSD-3 표기 없음).

## 관련 코드 경로
- 수정: `README.md`
- 읽기(정확성 확인): `build.gradle`(버전), `src/main/resources/application.yml`·`.env.example`(설정 키), `messenger/telegram/`, `command/`, `issue/IssueAgentService`(`startIssue`·중단), `admin/IssueController` 류(`/api/issues-list`·`/api/issues-start`), `static/agent.html`, `static/vendor/highlight/`(T-041 결과), `docs/06`·T-032~T-041 설명서

## 범위
1. **점검 표 작성**(설명서): 위 근거의 항목마다 README의 해당 위치(절·행) / 상태(있음·정확 / 있음·고침 / 없음·추가) / 고친 내용. 표에 없는 README 절은 손대지 않는다.
2. **빠진 것 추가** — 사용자 관점으로 짧게(기능별 1~4줄, 기존 절에 붙인다. 새 큰 절을 만들지 않는다):
   - `## 화면`(에이전트 탭): 「이슈 목록」 창의 내 저장소 고르기 → 시작하면 대상 프로젝트 자동 추가(확인 1회), 보관 저장소는 시작 불가(2.4.0). 다른 탭에서 바꾼 대상 프로젝트가 탭 복귀 때 반영(2.4.1). Diff 탭 문법 강조(VS Code Dark+/Light+, 테마 따라, 큰 파일 평문, 외부망 불필요 — 2.7.4).
   - `## 메신저`/Telegram 절: 선택 버튼(인자 없는 `/ask`·`/issue`·`/project_remove`에 고르기 버튼, 확인 대기 알림의 [진행]·[diff]·[검증]·[피드백]·[중단], 한 번만 쓰는 버튼·만료)이 없거나 부족하면 보완. `/` 명령 표가 06 §4.2의 실제 명령 목록·인자와 맞는지 확인. `/stop`·`이슈 중단`이 대기열 세션(NEW·PREPARING·READY)도 멈추고, 인자 없이 쓰면 대상이 1건일 때만 동작함(2.7.2).
   - Telegram 연결 절: 페어링 코드 흐름과 설정 키(`TELEGRAM_*`)가 `.env.example`·`application.yml`과 맞는지. `## 환경변수` 표에도 같은 키가 있는지.
   - `## 유지보수 · 보안`: 토큰은 설정 객체 문자열에서도 가려진다(`GitHubProperties`·`TelegramProperties`), Telegram 응답은 요청 시작부터 제한 시간 안에 다 받지 못하면 끊는다(2.7.3) — 한두 줄.
   - GitHub 토큰 안내(준비 절 285행 근처·환경변수 표): 비공개 저장소 포함을 명시하고 권한 이름을 GitHub 화면 표기대로(`Issues`·`Contents`·`Pull requests`: Read and write, `Metadata`: Read, Repository access: All repositories) 맞춘다. 이미 있는 위험 안내(토큰이 새면 개인 저장소 전부 노출)는 유지.
   - `## 라이선스`: 본 저장소 MIT 유지 + 서드파티 표기 한 줄(highlight.js — BSD-3-Clause, `src/main/resources/static/vendor/highlight/LICENSE`, 버전은 T-041 기록대로).
3. **정확성 고침**: README에 있는 버전 언급·기능 설명이 코드와 다르면 고친다(예: 옛 GitLab·MR 표기 잔재, 없어진 명령). 중복 제목 `## 설치 & 실행` 하나 제거.
4. 금지: 서버 주소·IP·호스트 이름·계정·봇 이름·토큰·chat id·실제 저장소 이름 예시(예시는 `owner/repo`). 공개 저장소다.

## 범위 밖
- 코드·설정·`build.gradle`·`CLAUDE.md`·`docs/`(01~07·BOARD) 수정.
- README 전체 재구성·문체 통일·스크린샷 추가.
- `deploy/README.md` 등 다른 README.

## 완료 조건
- [ ] 설명서 점검 표에 근거의 9개 항목(2.4.0·2.4.1·2.5.0·2.6.0·2.7.0~1·2.7.2·2.7.3·2.7.4·토큰 권한)이 모두 있고 상태·위치가 적혀 있다
- [ ] `## 설치 & 실행` 제목이 한 번만 있다
- [ ] `## 라이선스`에 highlight.js BSD-3-Clause 표기
- [ ] 추가한 설정 키·명령·API 이름이 코드(`application.yml`·`.env.example`·명령 표 소스)와 같다(설명서에 대조한 파일·행)
- [ ] 금지 항목(주소·계정·봇 이름·토큰·chat id)이 없다 — 검증 명령 출력 첨부
- [ ] 변경 파일이 `README.md`뿐(`git status --porcelain`, 설명서 파일 지도)
- [ ] 변경 설명서(`docs/tasks/results/T-042-readme-갱신.md`) — 그림은 "그림 없음 — 문서만 수정"으로 둬도 된다

## 변경 설명서
개발 에이전트가 작성: [results/T-042-readme-갱신.md](./results/T-042-readme-갱신.md)

## 검증 명령
```bash
grep -c "^## 설치 & 실행" README.md
grep -nE "highlight\.js|BSD-3" README.md
grep -nE "[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}|ghp_|github_pat_|[0-9]{8,}:[A-Za-z0-9_-]{30,}" README.md || echo "NO-SECRET-PATTERN"
git status --porcelain
```

## 검증 증거
- 일시: 2026-12-01 (재작업 R1)
- 명령: 검증 명령 4개 그대로 + grep -n "MR" README.md(grep -c / grep highlight / 비밀 패턴 grep / git status --porcelain)
- 결과: README MR 0건(358행 PR로 정정), 설치 & 실행 제목 1개, highlight.js·BSD-3 2건(73·413행), 비밀 패턴 0건(IP 패턴은 기존 루프백 127.0.0.1 2건만 걸려 NO-SECRET-PATTERN 미출력), 변경은 README.md + 설명서
- 변경 설명서: [results/T-042-readme-갱신.md](./results/T-042-readme-갱신.md)

## 이력
| 일자 | 상태 | 내용 |
|---|---|---|
| 2026-12-01 | 대기 | 발행(사용자 요청 2026-12-01). T-041 검수 통과 뒤 착수. 리뷰 에이전트 호출 없음(PM 검수) |
| 2026-12-01 | 반려 | PM 검수. 확인한 것: 지시서 변조 없음(상태·검증 증거만 바뀜), BOARD·01~07 변경 없음, 검증 명령 PM 재실행 — 제목 1개, highlight.js·BSD-3 73·413행, IP 패턴은 `127.0.0.1` 2건뿐이고 HEAD에도 296·334행에 있던 루프백(비밀 아님, 인정), `git status`의 README 외 변경(CLAUDE.md·build.gradle·agent.html·vendor/)은 T-041 것. 점검 표 9항목·라이선스 표기·무응답 45분(`application.yml:104`)·버튼 수명 30분/72시간(06 §4.2 규칙 2)·버전 2.7.4 대조 일치. **반려 사유 R1**: 범위 3 「옛 MR 표기 잔재 고침」이 덜 됐다 — `README.md` 358행 환경변수 표 `ISSUE_GIT_USER_NAME`… 행에 `커밋 작성자(MR·코멘트 서명 동일)`이 남아 있다(같은 칸 끝은 `Draft PR`로 고쳐져 앞뒤가 어긋남). 설명서의 「MR 6곳 → PR」 주장과도 다르다. **재작업**: 그 한 곳을 `PR·코멘트 서명 동일`로 고치고 `grep -n "MR" README.md`가 0건인지 확인해 `## 검증 증거`·설명서 `## 검증`·점검 표 아래 「기타 정확성 고침」(7곳)을 갱신한 뒤 `검수 요청`. 그 외 README 내용은 손대지 않는다. 설명서 제안 처리: ① 비밀 패턴에서 루프백 제외 — 채택, 다음 README 류 지시서부터 적용(이 지시서 검증 명령은 그대로) ② CLAUDE.md 「Draft MR」·develop 기준 표기 잔재 → OI-59 등록(범위 밖) |
| 2026-12-01 | 완료 | PM 재검수(R1). 지시서 변조 없음(상태·검증 증거만), BOARD·01~07 변경 없음. PM 재실행: `grep -n "MR" README.md` 0건(358행 `PR·코멘트 서명 동일`), `## 설치 & 실행` 1개, highlight.js·BSD-3 73·413행, README diff는 R1 한 줄 외 1차 검수본과 같음. 설명서 `## 검증`·「기타 정확성 고침」(7곳)·`## 재작업 이력` 갱신 확인. `git status`의 README·설명서 외 변경은 T-041 것 |
