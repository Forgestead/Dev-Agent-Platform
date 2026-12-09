# Frontend Fundamentals 플러그인

> 출처: [toss/frontend-fundamentals 의 `frontend-fundamentals-plugin/README.md`][source] (커밋 `161d3d6`),
> MIT License (Copyright (c) 2024 Viva Republica, Inc), 전문은 [LICENSE.md](LICENSE.md)<br>
> 원문을 한국어로 옮겼다. 원본과 자동으로 동기화되지 않는다. 원본의 `eval/` 과 `.claude-plugin/plugin.json` 은
> 옮기지 않았다.

> 코드 품질을 자동으로 리뷰하는 Claude Code 플러그인

**Frontend Fundamentals 플러그인**은 [Frontend Fundamentals](https://frontend-fundamentals.com) 의 코드 품질 원칙을
Claude Code 작업 흐름에 바로 가져온다. 네 가지 핵심 원칙에 비추어 코드를 자동으로 리뷰하고 고칠 점을 제안한다.

## 🧭 언제 쓰나

- 🔍 코드를 다 쓰고 품질을 빠르게 점검하고 싶을 때
- 🔄 기준을 만족할 때까지 Claude 가 코드를 되풀이해 고치게 하고 싶을 때
- 👥 PR 을 리뷰하면서 일관된 품질 기준을 쓰고 싶을 때
- 🛠️ 팀이 함께 쓰는 코드 품질 기준을 지키게 하고 싶을 때

## 📦 설치

### GitHub 에서 (권장)

**1단계:** 마켓플레이스를 추가한다.

```bash
/plugin marketplace add toss/frontend-fundamentals
```

**2단계:** 플러그인을 설치한다.

```bash
/plugin install frontend-fundamentals@toss-frontend-fundamentals
```

또는 대화형 화면을 쓴다: `/plugin` 을 실행하고 **Discover** 탭에서 플러그인을 고른다.

### 로컬 복제본에서

```bash
git clone https://github.com/toss/frontend-fundamentals.git
claude --plugin ./frontend-fundamentals/frontend-fundamentals-plugin
```

## 🚀 사용법

### 코드를 쓴 뒤 리뷰하기

```text
/frontend-fundamentals:review
```

지금 브랜치를 `main` 과 비교한 diff 를 리뷰하고, 찾은 것을 Critical / Warnings / Suggestions 로 나눠 보여 준다.

### 되풀이해 고치기 (권장)

리뷰를 통과할 때까지 계속 고치라고 Claude 에게 요청한다.

```text
/frontend-fundamentals:review 로 내 코드를 리뷰하고 찾은 문제를 고쳐 줘.
Critical 문제가 남지 않을 때까지 되풀이해 줘.
```

리뷰 -> 고치기 -> 다시 리뷰 를 문제가 없을 때까지 되풀이하는 흐름이 만들어진다.

### 특정 파일만 리뷰하기

```text
/frontend-fundamentals:review src/components/UserForm.tsx
```

## 📚 코드 품질 원칙

| 원칙            | 점검하는 것                                                    |
|-----------------|----------------------------------------------------------------|
| **응집도**      | 관련된 것이 함께 있는가? (흩어진 파일, 매직 넘버)              |
| **결합도**      | 바꿨을 때 영향이 작은가? (props drilling, 모든 일을 하는 hook) |
| **예측 가능성** | 이름이 말하는 대로 동작하는가? (숨은 부수 효과)                |
| **가독성**      | 따라 읽기 쉬운가? (중첩된 삼항 연산자, 복잡한 조건)            |

더 알아보기: [frontend-fundamentals.com/code-quality](https://frontend-fundamentals.com/code-quality/)

## 📝 출력 예시

```markdown
# 코드 리뷰: feature/user-form

## 요약
props 가 3개 계층을 통과하고, 검증 함수의 반환 타입이 제각각이다.

## Critical (꼭 고칠 것)
- **결합도** `UserForm.tsx:L42` - props 가 쓰이지 않은 채 3개 계층을 통과한다
  -> children 을 쓰는 조합 패턴으로 바꾼다

## Warnings (고치는 게 좋은 것)
- **예측 가능성** `validators.ts:L15` - 반환 타입이 제각각이다
  -> 모든 검증 함수가 ValidationResult 타입을 쓰게 한다
```

## 🧪 기여하는 사람을 위한 평가 체계

`/eval` 디렉터리에는 스킬이 제대로 동작하는지 확인하는 시험 과제와 채점 기준이 있다.

### 언제 평가를 돌리나

- 📝 스킬 파일을 고친 뒤
- 🆕 찾아낼 코드 패턴을 새로 더할 때
- 🐛 리뷰의 거짓 양성/거짓 음성을 고칠 때

### 구조

```text
eval/
├── tasks/           # 문제를 일부러 심어 둔 시험 코드
│   ├── cohesion/
│   ├── coupling/
│   ├── predictability/
│   └── readability/
├── graders/         # 채점 기준 (PASS/PARTIAL/FAIL)
│   └── grader.md
├── results/         # 날짜별 평가 결과
└── run-eval.md      # 평가를 돌리는 방법
```

### 빠른 시작

1. 비교 기준을 잡으려고 스킬 없이 먼저 돌린다
2. 스킬을 불러온 상태로 돌린다
3. `eval/graders/grader.md` 기준으로 채점한다
4. 시도 3번 중 2번 이상 PASS 면 스킬이 통과한다

자세한 방법은 `eval/run-eval.md` 를 본다.

## 라이선스

MIT © Viva Republica, Inc. 자세한 내용은 [LICENSE](LICENSE.md) 를 본다.

<a title="Toss" href="https://toss.im">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://static.toss.im/logos/png/4x/logo-toss-reverse.png">
    <img alt="Toss" src="https://static.toss.im/logos/png/4x/logo-toss.png" width="100">
  </picture>
</a>

[source]: https://github.com/toss/frontend-fundamentals/blob/161d3d6/frontend-fundamentals-plugin/README.md
