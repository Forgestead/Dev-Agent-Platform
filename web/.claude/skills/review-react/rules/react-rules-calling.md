---
title: 컴포넌트와 Hook 은 React 가 호출한다
impact: CRITICAL
impactDescription: React 의 렌더링 모델과 최적화를 깨뜨린다
tags: react-rules, components, hooks, calling-convention
---

# 컴포넌트와 Hook 은 React 가 호출한다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/react-rules-calling.md`][source]
> (커밋 `fc5320f`, MIT License)

**영향: CRITICAL (React 의 렌더링 모델과 최적화를 깨뜨린다)**

컴포넌트가 언제 렌더되고 hook 이 언제 실행될지는 React 가 정해야 한다. 이를 직접 호출하면 재조정(reconciliation),
상태 관리, 최적화를 모두 건너뛴다.

## 규칙 1: 컴포넌트 함수를 직접 호출하지 않는다

**나쁜 예 (컴포넌트를 함수처럼 호출한다):**

```tsx
function Parent() {
  // React 의 렌더링을 건너뛰어서, 제대로 된 생명주기도 상태 분리도 없다
  return <div>{Profile({ name: 'Alice' })}</div>
}
```

**좋은 예 (JSX 를 쓴다):**

```tsx
function Parent() {
  return <div><Profile name="Alice" /></div>
}
```

컴포넌트를 함수처럼 호출하면 React 는 그것을 부모 렌더의 일부로 다룬다. 그 결과는 다음과 같다.

- 재조정에 쓸 별도의 fiber 노드가 생기지 않는다
- 상태와 effect 가 부모에 묶인다
- key 와 ref 가 기대대로 동작하지 않는다

## 규칙 2: Hook 을 일반 값처럼 넘기지 않는다

**나쁜 예 (hook 을 prop 으로 넘긴다):**

```tsx
function ChatRoom({ useStatus }) {
  const status = useStatus() // 값으로 넘겨받은 Hook
  return <p>{status}</p>
}

<ChatRoom useStatus={useOnlineStatus} />
```

**좋은 예 (hook 을 직접 호출하고, 결과를 prop 으로 넘긴다):**

```tsx
function ChatRoom({ status }) {
  return <p>{status}</p>
}

function ChatRoomWrapper() {
  const status = useOnlineStatus()
  return <ChatRoom status={status} />
}
```

hook 을 값으로 넘기면 React 의 정적 분석이 그 hook 을 알아볼 수 없고, Hook 규칙(Rules of Hooks)이 깨지며, 컴파일러가
제대로 최적화하지 못한다.

참고: [React calls Components and Hooks](https://react.dev/reference/rules/react-calls-components-and-hooks)

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/react-rules-calling.md
