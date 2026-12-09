---
title: 정적 JSX 요소는 컴포넌트 밖으로 뺀다
impact: LOW
impactDescription: 요소를 다시 만들지 않는다
tags: rendering, jsx, static, optimization
---

# 정적 JSX 요소는 컴포넌트 밖으로 뺀다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rendering-hoist-jsx.md`][source]
> (커밋 `fc5320f`, MIT License)

바뀌지 않는 JSX(JavaScript XML)는 컴포넌트 밖으로 빼서 매번 다시 만들지 않게 한다.

**나쁜 예 (렌더마다 요소를 다시 만든다):**

```tsx
function LoadingSkeleton() {
  return <div className="animate-pulse h-20 bg-gray-200" />
}

function Container() {
  return (
    <div>
      {loading && <LoadingSkeleton />}
    </div>
  )
}
```

**좋은 예 (같은 요소를 다시 쓴다):**

```tsx
const loadingSkeleton = (
  <div className="animate-pulse h-20 bg-gray-200" />
)

function Container() {
  return (
    <div>
      {loading && loadingSkeleton}
    </div>
  )
}
```

크고 바뀌지 않는 SVG 노드에 특히 도움이 된다. 이런 노드는 렌더마다 다시 만들면 비용이 크다.

**참고:** 프로젝트에 [React Compiler](https://react.dev/learn/react-compiler)가 켜져 있으면 컴파일러가 정적 JSX
요소를 알아서 밖으로 빼고 컴포넌트 리렌더도 최적화한다. 그러면 손으로 뺄 필요가 없다.

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rendering-hoist-jsx.md
