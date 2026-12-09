---
title: setState 는 함수형 업데이트로 쓴다
impact: MEDIUM
impactDescription: 오래된 클로저와 쓸데없는 콜백 재생성을 막는다
tags: react, hooks, useState, useCallback, callbacks, closures
---

# setState 는 함수형 업데이트로 쓴다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-functional-setstate.md`][source]
> (커밋 `fc5320f`, MIT License)

현재 상태 값을 바탕으로 상태를 바꿀 때는 상태 변수를 직접 참조하지 말고 setState 의 함수형 업데이트를 쓴다. 그러면
오래된 클로저(stale closure)가 생기지 않고, 쓸데없는 의존성이 없어지고, 콜백 참조가 안정된다.

**나쁜 예 (상태를 의존성으로 넣어야 한다):**

```tsx
function TodoList() {
  const [items, setItems] = useState(initialItems)

  // 콜백이 items 에 의존해야 해서, items 가 바뀔 때마다 다시 만들어진다
  const addItems = useCallback((newItems: Item[]) => {
    setItems([...items, ...newItems])
  }, [items])  // 나쁨: items 의존성 때문에 다시 만들어진다

  // 의존성을 빠뜨리면 오래된 클로저가 생길 위험이 있다
  const removeItem = useCallback((id: string) => {
    setItems(items.filter(item => item.id !== id))
  }, [])  // 나쁨: items 의존성이 빠졌다. 오래된 items 를 쓴다!

  return <ItemsEditor items={items} onAdd={addItems} onRemove={removeItem} />
}
```

첫 번째 콜백은 `items` 가 바뀔 때마다 다시 만들어져서 자식 컴포넌트가 쓸데없이 리렌더될 수 있다. 두 번째 콜백에는
오래된 클로저 버그가 있다. 언제나 처음 `items` 값을 참조한다.

**좋은 예 (콜백이 안정되고, 오래된 클로저가 없다):**

```tsx
function TodoList() {
  const [items, setItems] = useState(initialItems)

  // 안정된 콜백이라 다시 만들어지지 않는다
  const addItems = useCallback((newItems: Item[]) => {
    setItems(curr => [...curr, ...newItems])
  }, [])  // 좋음: 의존성이 필요 없다

  // 언제나 최신 상태를 쓰므로 오래된 클로저 위험이 없다
  const removeItem = useCallback((id: string) => {
    setItems(curr => curr.filter(item => item.id !== id))
  }, [])  // 좋음: 안전하고 안정적이다

  return <ItemsEditor items={items} onAdd={addItems} onRemove={removeItem} />
}
```

**장점:**

1. **콜백 참조가 안정된다**: 상태가 바뀌어도 콜백을 다시 만들 필요가 없다.
2. **오래된 클로저가 없다**: 언제나 최신 상태 값으로 동작한다.
3. **의존성이 줄어든다**: 의존성 배열이 단순해지고 메모리 누수가 줄어든다.
4. **버그를 막는다**: React 클로저 버그의 가장 흔한 원인을 없앤다.

**함수형 업데이트를 쓸 때:**

- 현재 상태 값에 기대는 모든 setState
- 상태가 필요한 useCallback/useMemo 안
- 상태를 참조하는 이벤트 핸들러
- 상태를 갱신하는 비동기 작업

**직접 갱신해도 되는 때:**

- 상태를 고정 값으로 정할 때: `setCount(0)`
- props/인자만으로 상태를 정할 때: `setName(newName)`
- 상태가 이전 값에 기대지 않을 때

**참고:** 프로젝트에 [React Compiler](https://react.dev/learn/react-compiler)가 켜져 있으면 컴파일러가 일부 경우를
알아서 최적화한다. 그래도 정확성을 지키고 오래된 클로저 버그를 막으려면 함수형 업데이트를 쓰는 편이 좋다.

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-functional-setstate.md
