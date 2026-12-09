---
title: Hook 규칙
impact: CRITICAL
impactDescription: 어기면 런타임 오류가 나고 상태가 망가진다
tags: react-rules, hooks, top-level
---

# Hook 규칙

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/react-rules-hooks.md`][source]
> (커밋 `fc5320f`, MIT License)

**영향: CRITICAL (어기면 런타임 오류가 나고 상태가 망가진다)**

Hook 은 호출 순서가 늘 같다는 것에 기댄다. 조건문이나 반복문 안에서 호출하면 React 가 상태를 제대로 추적하지 못한다.

## 규칙 1: Hook 은 최상위에서만 호출한다

**나쁜 예 (조건문 안의 hook):**

```tsx
function Form({ showName }) {
  if (showName) {
    const [name, setName] = useState('') // 조건에 따라 호출되는 hook
  }
  const [email, setEmail] = useState('')
  return <input value={email} onChange={e => setEmail(e.target.value)} />
}
```

**좋은 예 (hook 은 늘 호출하고, 값을 조건에 따라 쓴다):**

```tsx
function Form({ showName }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  return (
    <>
      {showName && <input value={name} onChange={e => setName(e.target.value)} />}
      <input value={email} onChange={e => setEmail(e.target.value)} />
    </>
  )
}
```

**나쁜 예 (반복문 안의 hook):**

```tsx
function Filters({ filters }) {
  const values = []
  for (const f of filters) {
    values.push(useState(f.default)) // 반복문 안의 Hook
  }
  return <>{/* ... */}</>
}
```

**좋은 예 (자식 컴포넌트로 빼거나 state 하나로 합친다):**

```tsx
function Filters({ filters }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(filters.map(f => [f.id, f.default]))
  )
  return <>{/* ... */}</>
}
```

## 규칙 2: Hook 은 React 함수 안에서만 호출한다

**나쁜 예 (일반 함수 안의 hook):**

```tsx
function getUser() {
  const [user, setUser] = useState(null) // React 컴포넌트가 아니다
  return user
}
```

**좋은 예 (컴포넌트나 커스텀 hook 안의 hook):**

```tsx
function useUser() {
  const [user, setUser] = useState(null)
  return user
}

function Profile() {
  const user = useUser()
  return <p>{user?.name}</p>
}
```

참고: [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks)

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/react-rules-hooks.md
