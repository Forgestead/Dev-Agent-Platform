---
title: 사용자 동작에 따른 로직은 이벤트 핸들러에 둔다
impact: MEDIUM
impactDescription: effect 가 다시 실행되거나 부수 효과가 중복되는 것을 막는다
tags: rerender, useEffect, events, side-effects, dependencies
---

# 사용자 동작에 따른 로직은 이벤트 핸들러에 둔다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-move-effect-to-event.md`][source]
> (커밋 `fc5320f`, MIT License)

부수 효과가 특정 사용자 동작(제출, 클릭, 드래그)으로 일어난다면 그 동작의 이벤트 핸들러에서 실행한다. 동작을 state 와
effect 로 표현하지 않는다. 그렇게 하면 관계없는 값이 바뀔 때도 effect 가 다시 실행되고, 동작이 중복될 수 있다.

**나쁜 예 (이벤트를 state 와 effect 로 표현한다):**

```tsx
function Form() {
  const [submitted, setSubmitted] = useState(false)
  const theme = useContext(ThemeContext)

  useEffect(() => {
    if (submitted) {
      post('/api/register')
      showToast('Registered', theme)
    }
  }, [submitted, theme])

  return <button onClick={() => setSubmitted(true)}>Submit</button>
}
```

**좋은 예 (핸들러에서 처리한다):**

```tsx
function Form() {
  const theme = useContext(ThemeContext)

  function handleSubmit() {
    post('/api/register')
    showToast('Registered', theme)
  }

  return <button onClick={handleSubmit}>Submit</button>
}
```

참고: [Should this code move to an event handler?][event-handler]

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-move-effect-to-event.md
[event-handler]:
  https://react.dev/learn/removing-effect-dependencies#should-this-code-move-to-an-event-handler
