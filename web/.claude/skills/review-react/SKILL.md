---
name: review-react
description: >
  React 규칙(Rules of React), 리렌더 최적화, 렌더링 성능, 고급 패턴을 다루는 React 코드 리뷰 지침.
  React 컴포넌트, hook, 상태 관리 코드를 쓰거나 리뷰하거나 리팩터링할 때 적용된다.
---

# React 코드 리뷰 지침

> 출처: [daangn/stackflow 의 `.agents/skills/review-react/SKILL.md`][source] (커밋 `fc5320f`),
> MIT License, 전문은 [LICENSE](LICENSE)<br>
> 원문을 한국어로 옮겼다. 원본과 자동으로 동기화되지 않는다.

React 애플리케이션의 성능 최적화와 정확성을 위한 안내서다. 4개 분류에 걸친 23개 규칙을 담고, 영향이 큰 순서로
우선순위를 매겼다.

## 언제 적용하나

다음 경우에 이 지침을 참고한다.

- React 컴포넌트와 hook 을 쓰거나 리뷰할 때
- 리렌더 성능을 최적화할 때
- 상태 관리나 effect 로직을 리팩터링할 때
- React 코드를 건드리는 풀 리퀘스트를 리뷰할 때

## 우선순위별 규칙 분류

| 우선순위 | 분류          | 영향     | 접두어         | 규칙 수 |
|----------|---------------|----------|----------------|---------|
| 1        | React 규칙    | CRITICAL | `react-rules-` | 3       |
| 2        | 리렌더 최적화 | MEDIUM   | `rerender-`    | 13      |
| 3        | 렌더링 성능   | MEDIUM   | `rendering-`   | 5       |
| 4        | 고급 패턴     | LOW      | `advanced-`    | 2       |

## 빠른 참조

### 1. React 규칙 (CRITICAL)

- `react-rules-purity` - 컴포넌트와 Hook 은 순수해야 한다. 렌더 중에 부수 효과를 내지 않는다
- `react-rules-hooks` - Hook 은 최상위에서, 그리고 React 함수 안에서만 호출한다
- `react-rules-calling` - 컴포넌트를 함수처럼 호출하거나 Hook 을 값으로 넘기지 않는다

### 2. 리렌더 최적화 (MEDIUM)

- `rerender-no-inline-components` - 컴포넌트 안에서 다른 컴포넌트를 정의하지 않는다
- `rerender-derived-state-no-effect` - 상태는 effect 가 아니라 렌더 중에 계산해 낸다
- `rerender-memo` - 메모이제이션한 자식 컴포넌트로 빼서 리렌더를 피한다
- `rerender-memo-with-default-value` - 원시값이 아닌 기본 props 값은 memo 밖으로 올린다
- `rerender-simple-expression-in-memo` - 간단한 원시값 표현식에는 useMemo 를 쓰지 않는다
- `rerender-defer-reads` - 콜백에서만 쓰는 상태는 구독하지 않는다
- `rerender-dependencies` - effect 의존성에는 원시값을 쓴다
- `rerender-derived-state` - 원래 객체가 아니라 계산해 낸 boolean 을 구독한다
- `rerender-functional-setstate` - 콜백을 안정적으로 유지하려면 함수형 setState 를 쓴다
- `rerender-lazy-state-init` - 비싼 값은 useState 에 초기화 함수로 넘긴다
- `rerender-move-effect-to-event` - 사용자 동작 로직을 effect 에서 이벤트 핸들러로 옮긴다
- `rerender-transitions` - 급하지 않은 상태 업데이트에는 startTransition 을 쓴다
- `rerender-use-ref-transient-values` - 자주 바뀌는 일시적인 값에는 ref 를 쓴다

### 3. 렌더링 성능 (MEDIUM)

- `rendering-hoist-jsx` - 바뀌지 않는 JSX 는 컴포넌트 함수 밖으로 올린다
- `rendering-conditional-render` - 조건부 렌더링에는 && 대신 삼항 연산자를 쓴다
- `rendering-usetransition-loading` - 로딩 상태를 직접 관리하기보다 useTransition 을 먼저 쓴다
- `rendering-content-visibility` - 긴 목록에는 CSS content-visibility: auto 를 쓴다
- `rendering-activity` - 숨긴 UI 의 상태를 보존하려면 Activity 컴포넌트를 쓴다

### 4. 고급 패턴 (LOW)

- `advanced-event-handler-refs` - 콜백을 안정적으로 유지하려면 최신 이벤트 핸들러를 ref 에 담는다
- `advanced-init-once` - 앱 전체에 하나뿐인 객체는 마운트마다가 아니라 한 번만 초기화한다

## 리뷰 원칙

### CRITICAL 위반의 등급을 낮추지 않는다

CRITICAL 규칙 위반(예: `react-rules-purity`)을 찾으면 **고친다. 예외를 합리화하지 않는다**. 받아들이지 말아야 할
흔한 합리화는 다음과 같다.

- "멱등(idempotent)하니 Strict Mode 의 이중 렌더는 괜찮다" - Strict Mode 만 문제가 아니다. 진짜 위험은 Concurrent
  Mode 에서 React 가 렌더를 버리는 것이다.
- "실제로는 잘 돈다" - 동시성 기능이 지금은 켜져 있지 않을 수 있지만, 켜졌을 때도 코드는 맞아야 한다.
- "의도를 설명하는 주석을 다는 것으로 충분하다" - 주석은 버그를 막지 못한다. 규칙이 "X 를 하지 말라"고 하면, 고치는
  방법은 X 를 그만두는 것이다.

위반을 찾으면 "심각도 판단"으로 넘어가기 전에 "고치기"로 넘어간다. 거짓 양성(필요 없는 리팩터링)의 비용은 거짓
음성(Concurrent Mode 버그를 배포하는 것)의 비용보다 훨씬 낮다.

### 리팩터링 뒤에는 다시 점검한다

한 문제를 고치다 코드 구조가 바뀌면(예: useEffect 의존성에 `callback` 을 더함), 바뀐 코드에 **규칙 점검 전체를
다시 돌린다**. 한 규칙을 고치면 다른 규칙이 다시 깨질 수 있다. 예를 들어 `rerender-dependencies` 를 고치다 코드를
렌더 단계로 되돌리면 `react-rules-purity` 위반이 다시 생길 수 있다.

## 쓰는 법

자세한 설명과 코드 예시는 규칙 파일을 하나씩 읽는다.

```text
rules/react-rules-purity.md
rules/rerender-no-inline-components.md
```

규칙 파일마다 다음이 들어 있다.

- 왜 중요한지 짧은 설명
- 틀린 코드 예시
- 맞는 코드 예시
- 참고 링크

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/SKILL.md
