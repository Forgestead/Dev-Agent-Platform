---
paths:
  - "**/CLAUDE.md"
  - "**/CLAUDE.local.md"
  - ".claude/rules/**/*.md"
name: claude-md-rules
description: >-
  CLAUDE.md 와 `.claude/rules/` 의 규칙 파일을 쓰고 고칠 때 지키는 규칙과 그 근거.
  절마다 규칙을 먼저 적고, 이어서 Claude Code 공식 문서의 근거와 출처를 적는다.
  "CLAUDE.md 수정", "에이전트 지침", "지침 파일", "규칙 추가", "지침이 길다", "지침을 안 지킨다" 요청에도 사용한다.
---

# CLAUDE.md 작성 규칙

사람과 에이전트 모두 `CLAUDE.md` 와 `.claude/rules/` 의 파일을 쓰거나 고치거나 리뷰하기 전에 이 문서를 먼저 읽는다.

## 둘 곳

모든 작업에 필요한 사실만 `CLAUDE.md` 에 쓴다. 나머지는 아래 표의 자리에 쓴다.

| 내용                                     | 둘 곳                                        |
|------------------------------------------|----------------------------------------------|
| 모든 작업에 필요한 명령, 관례, 함정      | 저장소 루트 `CLAUDE.md`                      |
| 특정 디렉터리나 파일 종류에만 해당하는 것 | `.claude/rules/<주제>.md` + `paths:` 필터    |
| 여러 단계 절차, 팀의 작업 방법           | `.claude/skills/<이름>/SKILL.md`             |
| 예외 없이 매번 지켜야 하는 것            | hook, 권한 deny 규칙 (`.claude/settings.json`) |
| 개인 취향, 내 환경에만 맞는 값           | `CLAUDE.local.md` (`.gitignore` 에 넣는다)   |

- 근거
  - 모든 세션에 필요한 사실(build 명령, 관례, 저장소 배치)만 `CLAUDE.md` 에 둔다. 여러 단계 절차나 코드 일부에만
    해당하는 내용은 skill 이나 경로 규칙으로 옮긴다.
    - 출처: [Claude Code: When to add to CLAUDE.md][claude-when]
  - 경로 규칙은 `paths:` 와 맞는 파일을 읽거나 고칠 때만 컨텍스트에 실린다. `paths:` 가 없는 규칙 파일은
    `.claude/CLAUDE.md` 와 같이 시작할 때 실린다.
    - 출처: [Claude Code: Organize rules with .claude/rules/][claude-rules]
  - skill 은 이름과 설명만 매 세션 보이고, 본문은 작업에 필요할 때 읽힌다. 그래서 긴 절차는 `CLAUDE.md` 보다
    skill 에 두는 편이 컨텍스트를 덜 쓴다.
    - 출처: [Claude Code: Put team procedures in skills][claude-skills]

## 분량

`CLAUDE.md` 파일 하나는 200줄 미만으로 쓴다. 넘으면 일부를 경로 규칙이나 skill 로 옮긴다. `@path` import 로
나누는 것은 줄이는 방법이 아니다.

- 근거
  - 파일 하나는 200줄 미만을 목표로 한다. 파일이 길수록 컨텍스트를 더 쓰고 지침을 덜 따른다.
    - 출처: [Claude Code: Write effective instructions][claude-write]
  - `@path` 로 가져온 파일은 가져온 `CLAUDE.md` 와 함께 실리므로 컨텍스트 비용이 줄지 않는다. 200줄을 넘는
    파일은 시작할 때와 `/status` 에서 경고가 나온다. 4 MiB 를 넘는 파일은 읽지 않는다.
    - 출처: [Claude Code: My CLAUDE.md is too large][claude-large]
  - 하위 디렉터리의 `CLAUDE.md` 와 경로 규칙 파일은 파일당 글자 수 한도(200K 컨텍스트에서 40,000자)를 넘으면
    앞부분만 실린다. 크기는 `wc -m <파일>` 로 확인한다.
    - 출처: [Claude Code: Claude ignores the end of my subdirectory CLAUDE.md][claude-truncate]

## 넣는 내용

저장소 파일을 읽어서는 알 수 없는 것만 쓴다.

- 작업을 확인하는 정확한 명령: 설치, test, typecheck, lint, 테스트 파일 하나만 돌리는 법
- 코드가 오해를 부르는 곳: 곳곳에 있지만 새 코드에서 따라 하면 안 되는 옛 방식, 안 쓰는 것 같지만 쓰는 디렉터리
- 저장소에 적히지 않은 결정: 정한 오류 처리 방식, 배포 방법, 따로 리뷰를 받아야 하는 변경
- 두 번 이상 바로잡은 것

에이전트가 같은 실수를 두 번 한 뒤에 그 규칙을 더한다. 처음부터 규칙을 많이 적지 않는다.

- 근거
  - Claude 는 작업마다 코드를 먼저 읽고 파일 배치, 관례, 테스트 도구를 스스로 찾는다. 저장소에 없는 정보와
    매 세션 다시 찾아야 하는 정보만 적는다. 코드를 읽어 알 수 있고 실제로 찾아볼 내용이면 뺀다.
    - 출처: [Claude Code: Tell Claude what it can't see][claude-cant-see]
  - 위 네 항목은 공식 문서가 `CLAUDE.md` 에 남기라고 한 목록이다.
    - 출처: [Claude Code: Keep CLAUDE.md short][claude-short]
  - 같은 실수를 두 번 했을 때, 리뷰에서 알았어야 할 내용이 나왔을 때, 지난 세션과 같은 정정을 다시 할 때 더한다.
    - 출처: [Claude Code: When to add to CLAUDE.md][claude-when]

## 넣지 않는 내용

- 검사 도구가 오류로 알려 주는 규칙은 설명하지 않는다. 검사하는 설정 파일의 경로만 적는다.
- 디렉터리와 파일의 전체 목록, 의존성 목록, 구조 개요는 옮겨 적지 않는다.
- 라이브러리 버전, 변경 이력, 작업 진행 상황은 적지 않는다.
- 실행하지 않은 명령과 확인하지 않은 경로는 적지 않는다.
- 사람에게만 남기는 메모는 블록 HTML 주석(`<!-- ... -->`)으로 쓴다. 컨텍스트에 실리지 않는다.

- 근거
  - 지침 파일의 모든 줄은 관련 없는 작업에서도 주의를 조금씩 가져간다.
    - 출처: [Claude Code: Keep CLAUDE.md short][claude-short]
  - 코드에서 알아낼 수 있는 내용(디렉터리 배치, 의존성 목록, 구조 개요)은 줄이는 대상이다. 함정, 이유, 도구
    기본값과 다른 관례는 남긴다.
    - 출처: [Claude Code: My CLAUDE.md is too large][claude-large]
  - 블록 HTML 주석은 컨텍스트에 넣기 전에 지워진다. 코드 블록 안의 주석은 남는다.
    - 출처: [Claude Code: How CLAUDE.md files load][claude-load]
  - 없는 파일이나 명령을 가리키는 지침은 `/doctor prompt-audit` 에서 문제로 잡힌다.
    - 출처: [Claude Code: Audit your instruction files][claude-audit]

## 강제할 것

예외 없이 매번 일어나야 하는 일은 `CLAUDE.md` 에 쓰지 않고 hook 이나 권한 deny 규칙으로 옮긴다.
`CLAUDE.md` 에는 명령만 적고, 그 명령을 끝나기 전에 꼭 돌리게 하려면 `Stop` hook 을 쓴다.

- 근거
  - `CLAUDE.md` 는 지침이고 Claude 는 지침이 이번에는 맞지 않는다고 판단할 수 있다. 매번 일어나야 하는 일은
    hook, deny 규칙, managed 설정에 둔다.
    - 출처: [Claude Code: Enforce the rules that can't have exceptions][claude-enforce]
  - 실제로 막으려면 `command`, `http`, `mcp_tool` hook 을 쓴다. `prompt`, `agent` hook 은 다른 모델이 판단하므로
    강제가 아니다.
    - 출처: [Claude Code: Enforce steps with hooks][claude-hooks]
  - `Always typecheck before you finish` 같은 줄은 대부분 지켜지지만 매번은 아니다. 강제는 `Stop` hook 이 한다.
    - 출처: [Claude Code: Keep CLAUDE.md short][claude-short]

## 문장

- 첫 문장에 "무엇을 한다" 또는 "무엇을 하지 않는다" 를 쓴다.
- 이유나 확인 방법이 필요하면 둘째 문장에 쓴다.
- 읽은 사람이 지켰는지 확인할 수 있게 명령, 경로, 숫자로 쓴다.
- "적절히", "가능하면", "깔끔하게" 처럼 기준이 없는 말은 쓰지 않는다.
- 문체는 `한다`체로 통일한다.
- 굵은 글씨, "반드시", "절대", IMPORTANT 로 강조하지 않는다. 자주 어겨지는 규칙은 hook 이나 검사 도구로 옮긴다.
- 같은 규칙을 두 곳에 쓰지 않는다. `CLAUDE.md`, 하위 `CLAUDE.md`, `.claude/rules/` 사이에서 어긋나면 하나를 지운다.

```text
나쁨: 테스트를 잘 돌린다.
좋음: 고친 파일 옆의 테스트를 `<테스트 명령> <테스트 파일>` 로 돌린다.
```

- 근거
  - 지켰는지 확인할 수 있을 만큼 구체적으로 쓴다. 예: "Format code properly" 대신 "Use 2-space indentation".
    - 출처: [Claude Code: Write effective instructions][claude-write]
  - 두 지침이 서로 어긋나면 Claude 가 하나를 임의로 고를 수 있다. `CLAUDE.md`, 하위 `CLAUDE.md`,
    `.claude/rules/` 를 함께 점검한다.
    - 출처: [Claude Code: Write effective instructions][claude-write]
  - 계속 무시되는 줄에 IMPORTANT 를 붙여도 대개 고쳐지지 않는다. 파일이 길어 그 줄이 묻혔거나, 예외가 없어야
    하는 규칙이라 hook 에 둘 것이다.
    - 출처: [Claude Code: Keep CLAUDE.md short][claude-short]
  - 강조를 쌓으면 Claude 가 그 규칙을 지나치게 적용한다.
    - 출처: [Claude Code: What you can stop doing][claude-stop]

## 형식

- 첫 줄은 H1 하나로 시작하고, heading 단계를 건너뛰지 않는다. 경로 규칙 파일은 frontmatter 다음 줄이 H1 이다.
- heading, 목록, 코드 블록의 앞뒤에는 빈 줄 하나를 둔다.
- 표를 제외한 모든 줄은 120자 이하로 쓴다.
- 순서가 없는 항목은 `-` 로, 순서가 있는 항목은 `1.` 로 쓴다.
- 명령, 경로, 식별자는 backtick 으로 감싼다. backtick 밖의 `@경로` 는 import 로 처리되어 그 파일을 싣는다.
- 가운데점, 긴 대시, 곡선 따옴표, 화살표 문자는 쓰지 않는다. 방향은 `->` 로 쓴다.
- `.claude/rules/` 파일은 하나에 주제 하나를 담고, 파일 이름은 `testing.md` 처럼 주제로 짓는다.

- 근거
  - 관련된 지침은 heading 과 bullet 로 묶는다. 빽빽한 문단보다 따르기 쉽다.
    - 출처: [Claude Code: Write effective instructions][claude-write]
  - import 처리는 Markdown 코드 span 과 코드 블록을 건너뛴다. backtick 으로 감싸면 경로를 글자로만 남긴다.
    - 출처: [Claude Code: Import additional files][claude-import]
  - 규칙 파일은 하나에 주제 하나를 담고 `testing.md`, `api-design.md` 처럼 이름 짓는다.
    - 출처: [Claude Code: Organize rules with .claude/rules/][claude-rules]

## 검증

`CLAUDE.md` 나 규칙 파일을 고친 뒤 저장소 루트에서 아래 명령을 실행한다. `<파일>` 은 고친 파일이다. 첫 명령은
200 미만의 숫자를 출력하고, 나머지는 아무것도 출력하지 않아야 한다.

```bash
wc -l < <파일>
perl -CSD -Mutf8 -ne 'chomp; print "$.: ", length($_), "\n" if length($_) > 120 && !/^\s*\|/' <파일>
grep -nP '[\x{00B7}\x{2013}\x{2014}\x{2018}\x{2019}\x{201C}\x{201D}\x{2190}-\x{21FF}]' <파일>
git diff --check
```

- 적은 명령은 한 번 실행해 종료 코드를 확인한다.
- 적은 경로와 링크 대상은 실제로 있는지 확인한다.
- Claude Code 세션에서 `/doctor prompt-audit` 로 없는 파일, 서로 어긋나는 지침을 점검한다.
- `/context all` 의 Memory files 목록에서 파일이 실렸는지 확인한다.

[claude-write]: https://code.claude.com/docs/en/memory#write-effective-instructions
[claude-when]: https://code.claude.com/docs/en/memory#when-to-add-to-claude-md
[claude-audit]: https://code.claude.com/docs/en/memory#audit-your-instruction-files
[claude-load]: https://code.claude.com/docs/en/memory#how-claude-md-files-load
[claude-import]: https://code.claude.com/docs/en/memory#import-additional-files
[claude-rules]: https://code.claude.com/docs/en/memory#organize-rules-with-claude/rules/
[claude-large]: https://code.claude.com/docs/en/memory#my-claude-md-is-too-large
[claude-truncate]: https://code.claude.com/docs/en/memory#claude-ignores-the-end-of-my-subdirectory-claude-md
[claude-cant-see]: https://code.claude.com/docs/en/best-practices#tell-claude-what-it-cant-see
[claude-short]: https://code.claude.com/docs/en/best-practices#keep-claude-md-short
[claude-skills]: https://code.claude.com/docs/en/best-practices#put-team-procedures-in-skills
[claude-enforce]: https://code.claude.com/docs/en/best-practices#enforce-the-rules-that-cant-have-exceptions
[claude-hooks]: https://code.claude.com/docs/en/best-practices#enforce-steps-with-hooks
[claude-stop]: https://code.claude.com/docs/en/best-practices#what-you-can-stop-doing
