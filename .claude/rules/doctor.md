---
paths:
  - "server/src/ops/**"
  - "server/src/http/doctor-routes.ts"
  - "server/test/doctor*.test.ts"
  - "server/test/github-check.test.ts"
---

# 설치 점검 (`ops/doctor.ts`, `ops/github-check.ts`, `http/doctor-routes.ts`)

- `GET /api/system/doctor`(60초 캐시 `DOCTOR_TTL_MS`, 토큰 없음).
  응답은 `status·fail·warn·total·checks·envFile`, 항목 `key·name·status·detail·hint?` - 고칠 것이 없으면 `hint`
  키를 넣지 않는다(화면이 그것으로 한 줄 접기를 정한다).
  항목 순서: runtime/db/agent/login/git/messenger/github/review/legacyEnv/workdir/node, Windows 는 bash.
- 항목: 실행 환경 = Bun 버전, DB = 내장 SQLite(파일까지 실제로 닿는지 본다), 로그인 파일 = `USAGE_CREDENTIALS_FILE`,
  옛 설정 키 = `boot/legacy-env.ts`, 코딩 에이전트 = 포트의 `selfTest()`(`claude --version` - `agent/claude/*` 를
  가져오지 않는다), PR 리뷰 = 포트의 `reviewSupport()`(`reviewCheck` - 의존 `reviewWanted()`(`issue/automation.ts`
  의 `prReviewWanted`: 이슈 에이전트 켬 `ISSUE_ENABLED` && PR 만들기 `ISSUE_CREATE_PR` && PR 뒤 자동화 && 수준 ≠
  off)가 false 면 **부르지 않고** off 「PR 뒤 자동화의 리뷰가 꺼져 있음」,
  true -> ok 「/code-review 사용 가능」 / false -> warn 「없음 — 내장 리뷰어로 대신합니다」 / null -> warn 「확인하지 못함」.
  포트 상태의 `details.cliVersion`(`selfTest()` 가 답한 버전도 구현체가 기억한다)과 `details.expectedCliVersion`(SDK 의 짝
  버전 = 감지기의 기준)의 **major/minor 가 다르면** 설명에 알린다(Claude Code 는 스스로 자주 올라가 patch 는 거의 늘 다르다 - 같은 `2.1.x` 안의 차이는 알리지 않는다).
  `--version` 은 코딩 에이전트 항목과 함께 한 번만 돌린다), 작업 디렉터리 = 그 폴더 자신과 위 폴더에 CLAUDE.md 가 있는지(아래 함정 절).
  저장소마다 401 이어도 재발급 안내는 한 번만, Git 설치 안내는 OS 마다.
  GitHub 항목은 PR 뒤 자동화를 켰으면 읽기에 성공한 첫 대상 저장소 하나로 CI 읽기 권한(Actions/Commit statuses/Checks)을
  탐침한다(`ops/github-check.ts` 의 `ciPermissions`, `CI_PROBES` - 403/404 면 읽지 못하는 것으로 보고 warn, 한도/연결 실패는 부족으로 치지 않는다.
  Actions/Commit statuses 는 응답의 `X-Accepted-GitHub-Permissions` 권한 이름을 괄호에 달아 「더하세요」로 안내하고,
  **Checks 는 fine-grained PAT 에 고를 권한이 없어**(GitHub 문서 기준 - `CI_PROBES` 의 `grantable: false`) 「더하세요」
  대신 `CHECKS_HINT`(더할 수 없다, 읽지 못하면 세션을 사람에게 넘긴다, classic 토큰의 `repo` 범위는 읽는다)로 안내한다.
  실측(2026-12-07): `repo` 범위의 OAuth 토큰(`gh auth token`)은 비공개 저장소에서 셋 다 읽혀
  「CI 읽기 권한 확인됨(Actions · Commit statuses · Checks)」 - fine-grained PAT 의 응답은 아직 실측 전).
- 항목은 함께 재고(도구 실행은 `platform/capture.ts` - `cleanEnv` + 10초 상한) 재는 중의 요청은 같은 결과를 기다린다.
  **짧은 명령의 상한은 `capture` 로 건다**: 자식만 죽이고 출력 파이프가 닫히기를 기다리면,
  래퍼가 띄운 손자(Windows 의 `Git\cmd\git.exe`/Volta 심/셸 스크립트)가 파이프를 붙잡는 동안 끝나지 않는다(실측: 300ms 상한에 20초) -
  `capture` 는 상한에서 바로 돌아오고 자손까지 죽인다.
- **새 외부 의존(도구/서버)을 더하면 `Doctor` 의 항목 목록에 항목과 "고치는 방법" 한 줄을 더한다.** `/api/system/status` 는 화면이 자주 부르므로 외부 호출 금지.
