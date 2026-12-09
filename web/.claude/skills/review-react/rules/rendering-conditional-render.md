---
title: 조건부 렌더링을 명시적으로 쓴다
impact: LOW
impactDescription: 0 이나 NaN 이 화면에 렌더되는 것을 막는다
tags: rendering, conditional, jsx, falsy-values
---

# 조건부 렌더링을 명시적으로 쓴다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rendering-conditional-render.md`][source]
> (커밋 `fc5320f`, MIT License)

조건이 `0`, `NaN` 처럼 화면에 렌더되는 falsy 값일 수 있으면, 조건부 렌더링에 `&&` 대신 삼항 연산자(`? :`)를
명시적으로 쓴다.

**나쁜 예 (count 가 0 이면 "0" 이 렌더된다):**

```tsx
function Badge({ count }: { count: number }) {
  return (
    <div>
      {count && <span className="badge">{count}</span>}
    </div>
  )
}

// count = 0 이면 렌더 결과: <div>0</div>
// count = 5 이면 렌더 결과: <div><span class="badge">5</span></div>
```

**좋은 예 (count 가 0 이면 아무것도 렌더하지 않는다):**

```tsx
function Badge({ count }: { count: number }) {
  return (
    <div>
      {count > 0 ? <span className="badge">{count}</span> : null}
    </div>
  )
}

// count = 0 이면 렌더 결과: <div></div>
// count = 5 이면 렌더 결과: <div><span class="badge">5</span></div>
```

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rendering-conditional-render.md
