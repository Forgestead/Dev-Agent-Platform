---
title: 컴포넌트와 Hook 은 순수해야 한다
impact: CRITICAL
impactDescription: 렌더 결과가 들쭉날쭉해서 생기는 버그를 막는다
tags: react-rules, purity, side-effects, immutability
---

# 컴포넌트와 Hook 은 순수해야 한다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/react-rules-purity.md`][source]
> (커밋 `fc5320f`, MIT License)

**영향: CRITICAL (렌더 결과가 들쭉날쭉해서 생기는 버그를 막는다)**

React 는 컴포넌트가 순수 함수라고 가정한다. 같은 입력이면 같은 출력이 나온다. 렌더 중에 부수 효과를 내면 다시
재현하기 어려운 버그가 생기고, 동시성 기능과 Strict Mode 에서 특히 그렇다.

## 규칙 1: 컴포넌트는 멱등(idempotent, 여러 번 실행해도 결과가 같음)해야 한다

**나쁜 예 (렌더 중에 바깥 변수를 바꾼다):**

```tsx
let count = 0

function Counter() {
  count++ // 렌더 중의 부수 효과
  return <p>{count}</p>
}
```

**좋은 예 (바뀌는 값은 state 에 둔다):**

```tsx
function Counter() {
  const [count, setCount] = useState(0)
  return <p>{count}</p>
}
```

## 규칙 2: 부수 효과는 렌더 밖에서 실행한다

**나쁜 예 (렌더 안의 부수 효과):**

```tsx
function ProductList({ items }) {
  analytics.track('viewed', items.length) // 렌더할 때마다 실행된다
  return <ul>{items.map(i => <li key={i.id}>{i.name}</li>)}</ul>
}
```

**좋은 예 (부수 효과는 effect 나 이벤트 핸들러에 둔다):**

```tsx
function ProductList({ items }) {
  useEffect(() => {
    analytics.track('viewed', items.length)
  }, [items.length])
  return <ul>{items.map(i => <li key={i.id}>{i.name}</li>)}</ul>
}
```

## 규칙 3: props 와 state 는 바꾸지 않는다

**나쁜 예 (props 를 바꾼다):**

```tsx
function List({ items }) {
  items.push({ id: 'last' }) // prop 을 바꾼다
  return <ul>{items.map(i => <li key={i.id}>{i.name}</li>)}</ul>
}
```

**좋은 예 (새 값을 만든다):**

```tsx
function List({ items }) {
  const allItems = [...items, { id: 'last', name: 'Last' }]
  return <ul>{allItems.map(i => <li key={i.id}>{i.name}</li>)}</ul>
}
```

## 규칙 4: Hook 의 반환값과 인자는 바꾸지 않는다

**나쁜 예 (hook 반환값을 바꾼다):**

```tsx
function useItems() {
  const items = useContext(ItemsContext)
  items.sort() // context 값을 바꾼다
  return items
}
```

**좋은 예 (바꾸기 전에 복사한다):**

```tsx
function useItems() {
  const items = useContext(ItemsContext)
  return [...items].sort()
}
```

## 규칙 5: JSX 에 넘긴 값은 바꾸지 않는다

**나쁜 예 (JSX 에 쓴 뒤에 바꾼다):**

```tsx
function Page({ title }) {
  const config = { title }
  const element = <Header config={config} />
  config.title = 'changed' // JSX 에 쓴 뒤에 바꾼다
  return element
}
```

**좋은 예 (JSX 에 넘긴 뒤에는 바꾸지 않는다):**

```tsx
function Page({ title }) {
  const config = { title }
  return <Header config={config} />
}
```

## 규칙 6: React 밖의 코드가 ref 를 동기로 읽으면 렌더 중에 ref 를 쓰지 않는다

렌더 단계에서 ref 에 값을 쓰는 일(`ref.current = value`)은, **React 밖의 코드**(store 구독자, 이벤트 버스 리스너,
프레임워크 생명주기 hook)가 렌더와 렌더 사이에 그 ref 를 동기로 읽을 수 있을 때 위험하다.

Concurrent Mode(동시성 모드)에서 React 는 렌더를 **버리고** 다른 props 로 새 렌더를 시작할 수 있다. 버려진 렌더 중에
ref 에 값을 썼다면, 밖에서 읽는 코드는 커밋되지 않은 렌더의 값을 보게 된다. 커밋된 어떤 UI 상태와도 맞지 않는 값이다.

값을 쓰는 일이 "멱등"하다고 해서 이 문제가 줄어들지는 **않는다**. 문제는 Strict Mode 가 두 번 쓰는 것이 아니라,
통째로 버려지는 렌더가 값을 쓰는 것이다.

**나쁜 예 (밖에서 읽는 코드가 있는데 렌더 단계에서 ref 에 쓴다):**

```tsx
function useEventBusHandler(bus: EventBus, event: string, handler: () => void) {
  const handlerRef = useRef(handler)
  handlerRef.current = handler // <- 렌더 단계에서 쓴다

  useEffect(() => {
    // 바깥 구독자가 이벤트마다 handlerRef 를 읽는다
    return bus.on(event, () => handlerRef.current())
  }, [bus, event])
}

// 한편 React 밖에서는:
// bus.emit() 이 상태가 바뀔 때 동기로 실행된다. 이때 React 가 나중에 버린
// 렌더가 쓴 ref 를 읽을 수 있다
```

**좋은 예 (ref 는 useEffect 안에서만 고쳐 쓴다):**

```tsx
function useEventBusHandler(bus: EventBus, event: string, handler: () => void) {
  const handlerRef = useRef(handler)
  useEffect(() => {
    handlerRef.current = handler // <- 커밋 단계에서만 쓴다
  })

  useEffect(() => {
    return bus.on(event, () => handlerRef.current())
  }, [bus, event])
}
```

맞바꾸는 것: 렌더와 커밋 사이에 구독자가 한 단계 이전의 핸들러를 읽을 수 있다. 하지만 늦더라도 커밋된 값이 커밋되지
않은 렌더의 값보다 언제나 안전하다.

**핵심 원칙:** React 의 스케줄링을 짐작하지 않는다. Concurrent Mode 에서 "이 렌더는 다른 일이 일어나기 전에 커밋된다"는
절대 보장되지 않는다. 그런 가정에 기댄 최적화는 깨진다.

참고: [Components and Hooks must be pure](https://react.dev/reference/rules/components-and-hooks-must-be-pure)

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/react-rules-purity.md
