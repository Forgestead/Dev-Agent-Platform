---
title: 이벤트 핸들러를 ref 에 담는다
impact: LOW
impactDescription: 구독이 안정된다
tags: advanced, hooks, refs, event-handlers, optimization
---

# 이벤트 핸들러를 ref 에 담는다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/advanced-event-handler-refs.md`][source]
> (커밋 `fc5320f`, MIT License)

콜백이 바뀔 때마다 다시 구독하면 안 되는 effect 에서 쓰는 콜백은 ref 에 담는다.

**나쁜 예 (렌더할 때마다 다시 구독한다):**

```tsx
function useWindowEvent(event: string, handler: (e) => void) {
  useEffect(() => {
    window.addEventListener(event, handler)
    return () => window.removeEventListener(event, handler)
  }, [event, handler])
}
```

**좋은 예 (구독이 안정된다):**

```tsx
function useWindowEvent(event: string, handler: (e) => void) {
  const handlerRef = useRef(handler)
  useEffect(() => {
    handlerRef.current = handler
  }, [handler])

  useEffect(() => {
    const listener = (e) => handlerRef.current(e)
    window.addEventListener(event, listener)
    return () => window.removeEventListener(event, listener)
  }, [event])
}
```

**다른 방법: 최신 React 를 쓴다면 `useEffectEvent` 를 쓴다:**

```tsx
import { useEffectEvent } from 'react'

function useWindowEvent(event: string, handler: (e) => void) {
  const onEvent = useEffectEvent(handler)

  useEffect(() => {
    window.addEventListener(event, onEvent)
    return () => window.removeEventListener(event, onEvent)
  }, [event])
}
```

`useEffectEvent` 는 같은 패턴을 더 깔끔한 API 로 제공한다. 참조가 바뀌지 않는 함수를 만들고, 이 함수는 언제나
가장 최신 핸들러를 호출한다.

## React 밖의 코드가 ref 를 읽으면 useEffect 에서 고쳐 써야 한다

위의 "좋은 예" 패턴(ref 를 `useEffect` 안에서 고쳐 씀)은 단순한 최적화가 아니다. React 밖의 코드가 ref 를 동기로
읽을 때는 **정확성을 위해 반드시 지켜야 하는 조건**이 된다.

React 밖에서 ref 를 읽는 코드의 예:

- store/상태 관리자의 구독자(예: `store.subscribe()`, Zustand/Redux 미들웨어)
- 이벤트 버스 리스너(예: `EventEmitter.on()`)
- React 의 렌더 주기 밖에서 실행되는 프레임워크 생명주기 hook

ref 를 useEffect 가 아니라 렌더 중에 고쳐 쓰면, Concurrent Mode(동시성 모드)에서 React 가 그 렌더를 버릴 수 있다.
그러면 밖에서 읽는 코드는 커밋되지 않은 렌더의 콜백을 보게 된다. 실제 어떤 UI 상태와도 맞지 않는 값이다.

**경험칙:** React 트리 밖의 무언가가 `ref.current` 를 호출할 수 있다면, ref 는 `useEffect` 안에서만 써야 한다. 렌더와
커밋 사이에 한 번의 렌더만큼 값이 늦는 것은 올바른 맞바꿈이다. 늦더라도 커밋된 콜백이 커밋되지 않은 콜백보다 언제나
안전하다.

함께 볼 것: 자세한 근거와 예시는 `react-rules-purity` 의 규칙 6 을 본다.

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/advanced-event-handler-refs.md
