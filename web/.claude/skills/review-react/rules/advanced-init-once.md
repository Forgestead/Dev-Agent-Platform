---
title: 앱 초기화는 마운트마다가 아니라 한 번만 한다
impact: LOW-MEDIUM
impactDescription: 개발 환경에서 초기화가 두 번 도는 것을 막는다
tags: initialization, useEffect, app-startup, side-effects
---

# 앱 초기화는 마운트마다가 아니라 한 번만 한다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/advanced-init-once.md`][source]
> (커밋 `fc5320f`, MIT License)

앱을 실을 때 한 번만 돌아야 하는 앱 전체 초기화를 컴포넌트의 `useEffect([])` 안에 두지 않는다. 컴포넌트는 다시
마운트될 수 있고, 그때 effect 도 다시 돈다. 대신 모듈 수준의 가드 변수를 두거나 진입 모듈의 최상위에서 초기화한다.

**나쁜 예 (개발 환경에서 두 번 돌고, 다시 마운트되면 또 돈다):**

```tsx
function Comp() {
  useEffect(() => {
    loadFromStorage()
    checkAuthToken()
  }, [])

  // ...
}
```

**좋은 예 (앱을 실을 때 한 번만 돈다):**

```tsx
let didInit = false

function Comp() {
  useEffect(() => {
    if (didInit) return
    didInit = true
    loadFromStorage()
    checkAuthToken()
  }, [])

  // ...
}
```

참고: [Initializing the application](https://react.dev/learn/you-might-not-need-an-effect#initializing-the-application)

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/advanced-init-once.md
