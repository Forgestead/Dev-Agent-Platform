---
title: effect 의존성을 좁힌다
impact: LOW
impactDescription: effect 재실행을 최소로 줄인다
tags: rerender, useEffect, dependencies, optimization
---

# effect 의존성을 좁힌다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-dependencies.md`][source]
> (커밋 `fc5320f`, MIT License)

effect 재실행을 줄이려면 객체 대신 원시값을 의존성으로 쓴다.

**나쁜 예 (user 의 어떤 필드가 바뀌어도 다시 실행된다):**

```tsx
useEffect(() => {
  console.log(user.id)
}, [user])
```

**좋은 예 (id 가 바뀔 때만 다시 실행된다):**

```tsx
useEffect(() => {
  console.log(user.id)
}, [user.id])
```

**파생 상태는 effect 바깥에서 계산한다:**

```tsx
// 나쁜 예: width=767, 766, 765... 마다 실행된다
useEffect(() => {
  if (width < 768) {
    enableMobileMode()
  }
}, [width])

// 좋은 예: boolean 값이 바뀔 때만 실행된다
const isMobile = width < 768
useEffect(() => {
  if (isMobile) {
    enableMobileMode()
  }
}, [isMobile])
```

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-dependencies.md
