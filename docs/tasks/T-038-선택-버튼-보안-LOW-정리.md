# T-038. 선택 버튼 보안 LOW 정리 — 이슈 버튼 글자·`/` 입력 분기·답장 연결 꺼내기

```
id: T-038
담당: backend-dev (backend-dev)
상태: 완료
depends: [T-037]
병렬: 불가
충돌: [T-036, T-037]
관련 제안: -
Redmine 일감: 없음
Figma 반영: 아니오
유형: 구현
QA 확인: 아니오
DB 접속: 없음
대상: -
대상 저장소: -
클러스터 접속: 없음
수집 자료: -
작성: 2026-11-30
```

## 목적
T-037 security-reviewer(T-036+T-037 diff)가 낸 LOW 중 작고 바로 고칠 수 있는 넷을 서버 반영 전에 정리한다. 가장 중요한 것은 LOW-1이다: 공개 저장소에서 남이 이모지가 든 긴 제목의 이슈를 열면 `/issue` 이슈 버튼 글자가 서로게이트 쌍 가운데서 잘려 Jackson 직렬화가 실패하고, 그 저장소의 이슈 목록이 휴대폰에 뜨지 않는다(가용성).

QA 확인은 아니오다. 코어 순수 함수와 Telegram 어댑터 내부 정리라 qa가 앱으로 확인할 경로가 없다(T-036·T-037 선례).

## 근거
- 리뷰: T-037 security-reviewer 결과(판정 승인, LOW 6) — LOW-1·LOW-2(Cc·Cf 제거 부분)·LOW-4·LOW-5. 나머지 LOW-2 후단·LOW-3은 00-INDEX `OI-53`(기록), LOW-6은 조치 없음. T-037 지시서 `## 이력` 2026-11-30 완료 행
- 기능·규칙: [06 §4.2](../06-functional-specification.md) 「메신저 선택 버튼」 ②(0.21 — 이슈 버튼 글자 제어·서식 문자 제거, 코드 포인트 단위 32자 줄임), 규칙 5(답장 입력 — `/`로 시작하는 글은 입력이 아니다)
- 구조: [02 §2.3](../02-architecture.md) 「메신저」 선택지 규약(어댑터가 `/` 답장을 명령으로 변환하고 `choiceId`를 붙이지 않는다)
- 요구사항: `FR-203`, `FR-204`, `FR-401` ([01 §4](../01-requirements.md))
- 테스트: `TC-035` ⑫·⑬(신규), 회귀 `TC-035` ①~⑪·`TC-036`·`TC-012`·`TC-018`·`TC-019`·`TC-033`·`TC-034` ([07 §4](../07-test-plan.md))
- 진단(PM 코드 확인, 작업 트리 = c6fa324 + T-037):
  - `command/MessengerChoiceRouter.issueLabel`(199~202행 부근): `label.substring(0, LABEL_MAX - 1) + "…"` — `char` 단위라 서로게이트 쌍을 가를 수 있고, 제목의 제어·서식 문자(개행·RLO 등)를 그대로 싣는다.
  - `command/MessengerChoiceRouter.handleInput`(75~80행 부근): `choiceId`가 붙은 글의 본문이 `/`로 시작하면 원문을 `commandRouter.route(body)`로 넘긴다. Telegram 어댑터는 `/` 답장에 `choiceId`를 붙이지 않으므로 지금은 타지 않는 경로지만, 변환되지 않은 원문(`/ask` 등)을 코어 라우터에 넘기는 것은 규약에 어긋난다.
  - `messenger/MessengerPort.promptSelf`(74~77행) javadoc에 `/` 답장 규약이 없다.
  - `messenger/telegram/TelegramMessengerAdapter.acceptInputReply`(575~579행): `choices.peek(...)` 뒤 `choices.unlink(...)` 두 번 호출(수신 스레드 하나라 지금은 무해).
  - 같은 패키지 `TelegramMessengerAdapter.sanitize`가 코드 포인트·`Character.getType`(CONTROL·FORMAT·LINE/PARAGRAPH_SEPARATOR)으로 제어·서식 문자를 빼는 선례다(어댑터 클래스라 코어에서 참조 금지 — 같은 방식을 코어에 둔다).

## 관련 코드 경로
- 수정: `src/main/java/io/github/lib0823/devagent/command/MessengerChoiceRouter.java`
- 수정(javadoc만): `src/main/java/io/github/lib0823/devagent/messenger/MessengerPort.java`
- 수정: `src/main/java/io/github/lib0823/devagent/messenger/telegram/TelegramChoices.java`, `TelegramMessengerAdapter.java`
- 시험: `src/test/java/.../command/MessengerChoiceRouterTest.java`(⑫·⑬ 추가), Telegram 시험은 기존 것이 그대로 통과(`take` 시험 추가는 구현 결정)
- 수정: `build.gradle` `version = '2.7.1'`(버그 수정 = patch)

## 범위
1. **LOW-1·LOW-2 이슈 버튼 글자**(`issueLabel`): 제목에서 제어·서식 문자(`Character.CONTROL`·`FORMAT`·`LINE_SEPARATOR`·`PARAGRAPH_SEPARATOR`)를 빼고 앞뒤 공백을 정리한 뒤, `#<n> <제목>`이 32자(코드 포인트)를 넘으면 31자(코드 포인트) + `…`로 줄인다. 결과에 짝 없는 서로게이트가 없어야 한다. 제목이 비거나 모두 제거되면 `#<n>`만. 이슈를 시작하는 인자(`owner/repo`, 번호)는 바뀌지 않는다.
2. **LOW-4 `/` 입력 분기**(`handleInput`): `choiceId`가 붙은 채 `/`로 시작하는 글은 **명령 라우터로 넘기지 않고** 입력도 소모하지 않는다(등록부 그대로). DEBUG 한 줄(종류만, 본문 없음)만 남긴다. `MessengerPort.promptSelf` javadoc에 "어댑터는 `/`로 시작하는 답장을 입력으로 넘기지 않는다 — 자기 명령 변환을 적용하고 `choiceId`를 붙이지 않는다"를 적는다.
3. **LOW-5 답장 연결 꺼내기**: `TelegramChoices`에 `take(messageId, now)`(정리 → 꺼내면서 지움, 원자적, 없으면 null)를 두고 `acceptInputReply`가 `peek`+`unlink` 대신 이것 하나를 쓴다. `/` 답장은 지금처럼 연결을 남긴다(꺼내기 전에 판정). 쓰지 않게 된 메서드는 지운다.
4. `build.gradle` 2.7.1. CLAUDE.md 버전 절·README는 patch라 그대로.

## 범위 밖
- OI-53(신뢰하지 않는 작성자 이슈 표시, 등록부 상한에서 대기 버튼 밀림) — 사용자 결정 전 변경 금지.
- 버튼 목록·뜻·만료·등록부 상한, 대기 상태 판정, 다른 고르기 흐름의 글자(프로젝트 이름 등).
- `/` 명령 표·변환(T-035), 화면(`static/`), `issue/`·`research/`.

## 완료 조건
- [ ] `TC-035` ⑫: 32자 경계에 이모지가 걸린 제목·이모지만 있는 긴 제목에서 버튼 글자에 짝 없는 서로게이트가 없고 코드 포인트 32 이하·끝 `…`. 개행·RLO(U+202E)·영폭 문자가 든 제목에서 그 문자가 없다. 그 목록을 실제 Jackson `ObjectMapper`로 직렬화해도 예외가 없다(시험으로 확인)
- [ ] `TC-035` ⑬: `choiceId`가 붙은 `/` 글에서 `commandRouter.route` 호출 0, 등록부 항목이 그대로(이후 정상 답장이 입력으로 접수됨)
- [ ] Telegram 답장 입력이 `take` 하나로 동작하고 `TC-036` ⑤(정상 답장·`/` 답장 연결 유지·모르는 글 답장·10분 지난 답장)가 그대로 통과
- [ ] 기존 `TC-035` ①~⑪·`TC-036`·`TC-012`·`TC-018`·`TC-019`·`TC-033`·`TC-034` 시험이 그대로 통과(기존 시험의 기대값을 바꿨다면 설명서에 이유)
- [ ] 변경 파일이 관련 코드 경로의 파일뿐(설명서 파일 지도). 바뀐 함수 50줄 이하
- [ ] 앱이 기동한다(8778 등에서 `/api/system/status` 200, 로그에 `No default constructor` 없음)
- [ ] `build.gradle` 2.7.1
- [ ] 변경 설명서(`docs/tasks/results/T-038-선택-버튼-보안-LOW-정리.md`)가 있다. 작은 작업이라 그림은 "그림 없음 — 사유"로 둬도 된다

## 변경 설명서
개발 에이전트가 작성: [results/T-038-선택-버튼-보안-LOW-정리.md](./results/T-038-선택-버튼-보안-LOW-정리.md)

## 검증 명령
```bash
./gradlew test bootJar
```

## 검증 증거
- 일시: 2026-11-30 16:45
- 명령: `./gradlew test bootJar` + 8778 기동 확인(임시 디렉터리 build/t038-run, 내장 DB, 가짜 토큰, TELEGRAM_API_URL=http://127.0.0.1:1, PLATFORM_MESSENGER=telegram)
- 결과: 테스트 421건 통과·실패 0, bootJar 성공(2.7.1). `/api/system/status` 200, `No default constructor` 0건, `/api/system/shutdown` 200 후 8778·54329 닫힘 확인, 임시 디렉터리 삭제 성공
- 변경 설명서: [results/T-038-선택-버튼-보안-LOW-정리.md](./results/T-038-선택-버튼-보안-LOW-정리.md)

## 이력
| 일자 | 상태 | 내용 |
|---|---|---|
| 2026-11-30 | 대기 | PM 작성(T-037 검수, 메인 세션이 처리 방식을 PM 판단에 맡김). security-reviewer LOW-1·2(제어 문자)·4·5. 코어(`command/`·`MessengerPort` javadoc) 변경을 이 작업에서 허용. 2.7.1. 리뷰 재호출 없음(지시서당 1회 규칙 — T-037 리뷰의 후속), PM 검수로 확인. 서버 반영은 이 작업 뒤 2.7.1로 한 번 |
| 2026-11-30 | 완료 | PM 검수: 지시서 변조 없음(HEAD 대비 상태·검증 증거만), 01~07·BOARD·proposals 변경 없음. PM 재실행 `./gradlew test bootJar` 성공 — test 실제 실행 421건 실패 0, jar 2.7.1. 파일 지도 = `git status` 변경 파일(코드 7 + 지시서·설명서) 일치, 지시서 밖 추가 없음. 코드 확인: `issueLabel`이 코드 포인트로 거르고(CONTROL·FORMAT·LINE/PARAGRAPH_SEPARATOR·SURROGATE) `offsetByCodePoints`로 31자+`…`, 빈 제목 `#n` / `handleInput` `/` 분기는 DEBUG 한 줄(본문 없음)만, 등록부 claim 전 반환 / `TelegramChoices.take`(synchronized remove), `peek`·`unlink` 참조 0 / `promptSelf` javadoc 규약. ⑫ 시험 문자열에 U+202E·U+200B·U+2028 실제 바이트 확인, 실제 `ObjectMapper` 직렬화. 기존 tc035_10 → ⑬ 기대값 변경은 지시서 범위 2가 바꾼 동작이라 타당(설명서 주요 결정). 기동 확인은 개발 에이전트 증거(8778 200, `No default constructor` 0)로 인정. 리뷰 재호출 없음 |
