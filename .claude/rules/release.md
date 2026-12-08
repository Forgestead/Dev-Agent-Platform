---
paths:
  - "server/scripts/build.ts"
  - "server/scripts/notices.ts"
  - "server/release/**"
  - ".github/workflows/release.yml"
  - "server/src/http/embedded-static.ts"
  - "server/test/notices.test.ts"
  - "server/test/embedded-static.test.ts"
---

# 릴리스 (`scripts/build.ts`, `scripts/notices.ts`, `release/`, `.github/workflows/release.yml`)

- 빌드(`bun run build [--target=<Bun 대상>] [--outfile=…]`)는 `Bun.build({compile})` 를 같은 프로세스에서 부른다(Bun
  을 자식으로 띄우지 않는다, 자동 `.env`/bunfig 읽기 끔).
  **화면 파일을 실행 파일에 넣는다**: 화면 폴더(`server/static`, `scripts/build.ts` 의 `STATIC_SOURCE`)의 파일마다
  `import … with { type: 'file' }` 를 쓴 모듈(`.build/static-assets.ts`,
  git 제외)과 그것을 `registerEmbeddedStatic` 으로 등록한 뒤 `main.ts` 를 동적으로 불러오는 진입점(`.build/entry.ts`)을 만들어 컴파일한다.
  파일을 진입점으로 그냥 넘기면 Bun 이 HTML/JS 를 묶어 내용이 바뀐다(실측).
  화면을 내주는 순서(`http/app.ts`): 화면 폴더(소스 실행/`DEV_AGENT_STATIC_DIR`) -> 넣은
  화면(`http/embedded-static.ts` - 목록에 있는 이름만, ETag 는 내용 해시).
  **화면 앱 빌드(`app/index.html`)가 없으면 실행 파일을 만들지 않는다**(`embeddedFiles`), 빌드 부산물 `app/.vite/` 는 넣지 않는다.
- 빌드는 실행 파일 옆에 `THIRD_PARTY_NOTICES.md` 를 쓴다: **빌드 메타 정보의 입력에서 실제로 묶은 패키지만**(지금
  hono/drizzle-orm/claude-agent-sdk - 설치만 된 선택 의존성은 넣지 않는다) + 화면 앱이 묶은 패키지(React 등 - 화면 빌드가 남긴
  `app/.vite/license.json`, `webNotices`) + 화면에 넣은 외부 파일(`vendor/*` 의 LICENSE/VERSION.md) + Bun
  런타임(구성 요소 라이선스와 LGPL 소스 주소).
  새 의존성을 묶으면 저절로 들어간다.
- 대상: Linux x64(`bun-linux-x64-baseline` - AVX2 없는 CPU 도)/arm64, macOS arm64/x64, Windows x64(baseline).
  다섯 다 이 PC 에서 교차 빌드되고, macOS 것은 ad-hoc 서명이 붙는다(실측).
  릴리스 파일 이름은 버전을 붙이지 않는다(`dev-agent-linux-x64` 등 - `releases/latest/download/…` 주소가 바뀌지 않게).
- **릴리스 워크플로**(`release.yml`): `v3.*` 태그(v2.* 는 옛 판)에 다섯
  실행기(ubuntu-latest/ubuntu-24.04-arm/macos-latest/macos-15-intel/windows-latest)가 각자 시험/빌드/`--check`
  를 하고, Linux x64 는 `release/check-systemd.sh` 로 유닛을 실제로 띄워 화면/재시작(코드 10 -> 다시 뜸)/종료(0 -> 안 뜸)를 본다.
  태그가 `server/package.json` 버전과 같아야 하고, 릴리스가 없으면 **초안**으로 만들어 올린다(노트는 사람이 PR 의 요약/변경/주의를 옮겨 적고 공개한다).
  실행 파일 다섯/`SHA256SUMS.txt`, `INSTALL.md`, `dev-agent.service`, `THIRD_PARTY_NOTICES.md`,
  `LICENSE.txt`, `NOTICE.txt`(이 제품은 Apache-2.0 - 배포할 때 함께 준다)를 올린다.
  릴리스 파일을 바꾸는 PR 과 손으로 돌릴 때(`workflow_dispatch`)는 빌드/확인까지만.
- 설치 안내 `release/INSTALL.md`(사용자용 - 받기/SHA256/Claude Code 로그인/실행/macOS 격리 표시/Windows PC 보호/설정/옛 판에서
  옮기기/systemd/새 버전으로 바꾸기).
  **서명/공증은 하지 않기로 했다**(12-05 - 인증서 비용이 연 $400 안팎이고, 사용자가 Claude Code 를 쓰는 개발자라 첫 실행 한 단계는 안내로 넘긴다).
  macOS 는 `xattr -d com.apple.quarantine` 또는 터미널(`curl`)로 받기(격리 표시가 붙지 않는다), Windows 는 「추가 정보 → 실행」을 안내한다.
  나중에 서명한다면: 하드닝 런타임(`--options runtime`, 공증 조건)에서 엔타이틀먼트 `com.apple.security.cs.allow-jit` 이 빠지면 앱은
  뜨지만 JIT 이 조용히 꺼져 약 17배 느려진다 - `--check` 로는 안 잡힌다(실측: `bun:jsc` 의 `numberOfDFGCompiles` 가 1000000).
  맨 실행 파일은 공증 티켓을 스테이플할 수 없다.
  macOS/Windows 의 서비스 등록 파일은 아직 없다.
- **실행 파일 크기**: Claude Code 실행 파일을 내장하면 456MB 가 된다(그 파일 하나가 410MB, 실측).
  내장하지 않고 사용자가 설치한 Claude Code 를 가리킨다(`pathToClaudeCodeExecutable`) - 62~95MB.
