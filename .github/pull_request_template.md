<!-- 제목: type(scope): 한국어 제목 (T-번호, 버전) — 규칙은 CLAUDE.md 「Git 작업 규칙」. 비는 절은 "없음"이라고 적는다. -->

## 요약

<!-- 무엇을 왜 바꿨는지 1~3줄 -->

## 변경 내용

<!-- 사용자에게 보이는 변화를 먼저, 그다음 내부 변경 -->
-

## 확인

<!-- 돌린 것과 결과. 실패가 있으면 무엇인지, main 에서도 실패하는지 -->
- [ ] `server/`: `SLOW_TESTS=1 bun test`·`bun run typecheck`·`bun run build`·`dist/dev-agent --check`:
- [ ] `web/`(화면 앱이나 응답 타입 `server/src/api` 를 바꿨을 때): `bun test`·`bun run typecheck`·`bun run build`:
- [ ] e2e(화면·API 를 바꿨을 때 — core·T-034 빈 DB, T-033·T-041 시드, `e2e/scripts/run-group.sh`):
- [ ] 문서: 바꾼 이름·동작에 맞춰 `CLAUDE.md`·README 를 고쳤다(해당 없음이면 그렇게 적는다)
- [ ] 코드 리뷰(코드를 바꿨을 때): 결과는 PR 코멘트로 남긴다
- 직접 확인한 것:

## 주의·남은 일

<!-- 버전(올렸으면 번호), 설정 키·DB 스키마·실행 방식 변경, 재시작 필요, 이번에 하지 않은 것 -->
- 없음

## 관련

<!-- Closes #번호, 지시서(T-번호), 관련 PR -->
- 없음
