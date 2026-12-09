---
title: 보이기/숨기기에는 Activity 컴포넌트를 쓴다
impact: MEDIUM
impactDescription: 상태와 DOM 을 유지한다
tags: rendering, activity, visibility, state-preservation
---

# 보이기/숨기기에는 Activity 컴포넌트를 쓴다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rendering-activity.md`][source]
> (커밋 `fc5320f`, MIT License)

보였다 숨었다를 자주 되풀이하는 무거운 컴포넌트는 React 의 `<Activity>` 로 감싸 상태와 DOM(Document Object Model)을
유지한다.

**사용법:**

```tsx
import { Activity } from 'react'

function Dropdown({ isOpen }: Props) {
  return (
    <Activity mode={isOpen ? 'visible' : 'hidden'}>
      <ExpensiveMenu />
    </Activity>
  )
}
```

비용이 큰 리렌더와 상태 유실을 피한다.

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rendering-activity.md
