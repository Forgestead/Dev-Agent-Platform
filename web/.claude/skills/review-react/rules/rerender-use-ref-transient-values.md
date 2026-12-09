---
title: 잠깐 쓰는 값은 useRef 에 둔다
impact: MEDIUM
impactDescription: 자주 바뀌는 값 때문에 생기는 불필요한 리렌더를 막는다
tags: rerender, useref, state, performance
---

# 잠깐 쓰는 값은 useRef 에 둔다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-use-ref-transient-values.md`][source]
> (커밋 `fc5320f`, MIT License)

값이 자주 바뀌는데 바뀔 때마다 리렌더하고 싶지 않다면(예: 마우스 위치 추적, interval, 잠깐 쓰는 플래그) `useState` 대신
`useRef` 에 둔다. 컴포넌트 state 는 UI 에 쓰고, DOM 과 가까운 임시 값에는 ref 를 쓴다. ref 를 바꿔도 리렌더가 일어나지 않는다.

**나쁜 예 (바뀔 때마다 렌더한다):**

```tsx
function Tracker() {
  const [lastX, setLastX] = useState(0)

  useEffect(() => {
    const onMove = (e: MouseEvent) => setLastX(e.clientX)
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: lastX,
        width: 8,
        height: 8,
        background: 'black',
      }}
    />
  )
}
```

**좋은 예 (위치를 추적해도 리렌더하지 않는다):**

```tsx
function Tracker() {
  const lastXRef = useRef(0)
  const dotRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      lastXRef.current = e.clientX
      const node = dotRef.current
      if (node) {
        node.style.transform = `translateX(${e.clientX}px)`
      }
    }
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  return (
    <div
      ref={dotRef}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: 8,
        height: 8,
        background: 'black',
        transform: 'translateX(0px)',
      }}
    />
  )
}
```

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-use-ref-transient-values.md
