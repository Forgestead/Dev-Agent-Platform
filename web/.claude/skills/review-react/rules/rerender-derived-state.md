---
title: 파생 상태를 구독한다
impact: MEDIUM
impactDescription: 리렌더 횟수를 줄인다
tags: rerender, derived-state, media-query, optimization
---

# 파생 상태를 구독한다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-derived-state.md`][source]
> (커밋 `fc5320f`, MIT License)

계속 바뀌는 값 대신 그 값에서 나온 boolean 파생 상태를 구독해 리렌더 횟수를 줄인다.

**나쁜 예 (픽셀이 바뀔 때마다 리렌더한다):**

```tsx
function Sidebar() {
  const width = useWindowWidth()  // 계속 갱신된다
  const isMobile = width < 768
  return <nav className={isMobile ? 'mobile' : 'desktop'} />
}
```

**좋은 예 (boolean 이 바뀔 때만 리렌더한다):**

```tsx
function Sidebar() {
  const isMobile = useMediaQuery('(max-width: 767px)')
  return <nav className={isMobile ? 'mobile' : 'desktop'} />
}
```

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-derived-state.md
