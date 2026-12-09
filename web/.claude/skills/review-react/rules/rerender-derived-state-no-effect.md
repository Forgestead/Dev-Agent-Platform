---
title: 파생 상태는 렌더 중에 계산한다
impact: MEDIUM
impactDescription: 쓸데없는 렌더와 상태 어긋남을 막는다
tags: rerender, derived-state, useEffect, state
---

# 파생 상태는 렌더 중에 계산한다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-derived-state-no-effect.md`][source]
> (커밋 `fc5320f`, MIT License)

현재 props/state 로 계산할 수 있는 값이면 state 에 담지 않고, effect 에서 갱신하지도 않는다. 렌더 중에 계산해야
추가 렌더와 상태 어긋남이 생기지 않는다. props 가 바뀌었다는 이유만으로 effect 에서 state 를 바꾸지 않는다. 대신
파생 값을 쓰거나 key 로 초기화한다.

**나쁜 예 (필요 없는 state 와 effect):**

```tsx
function Form() {
  const [firstName, setFirstName] = useState('First')
  const [lastName, setLastName] = useState('Last')
  const [fullName, setFullName] = useState('')

  useEffect(() => {
    setFullName(firstName + ' ' + lastName)
  }, [firstName, lastName])

  return <p>{fullName}</p>
}
```

**좋은 예 (렌더 중에 계산한다):**

```tsx
function Form() {
  const [firstName, setFirstName] = useState('First')
  const [lastName, setLastName] = useState('Last')
  const fullName = firstName + ' ' + lastName

  return <p>{fullName}</p>
}
```

참고 자료: [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-derived-state-no-effect.md
