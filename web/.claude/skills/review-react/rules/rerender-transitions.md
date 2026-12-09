---
title: 급하지 않은 업데이트에는 transition 을 쓴다
impact: MEDIUM
impactDescription: UI 가 계속 빠르게 반응하게 한다
tags: rerender, transitions, startTransition, performance
---

# 급하지 않은 업데이트에는 transition 을 쓴다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-transitions.md`][source]
> (커밋 `fc5320f`, MIT License)

자주 일어나지만 급하지 않은 state 업데이트는 transition 으로 표시해 UI 가 계속 빠르게 반응하게 한다.

**나쁜 예 (스크롤할 때마다 UI 를 막는다):**

```tsx
function ScrollTracker() {
  const [scrollY, setScrollY] = useState(0)
  useEffect(() => {
    const handler = () => setScrollY(window.scrollY)
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])
}
```

**좋은 예 (UI 를 막지 않는 업데이트):**

```tsx
import { startTransition } from 'react'

function ScrollTracker() {
  const [scrollY, setScrollY] = useState(0)
  useEffect(() => {
    const handler = () => {
      startTransition(() => setScrollY(window.scrollY))
    }
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])
}
```

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-transitions.md
