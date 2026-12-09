---
title: 로딩 상태는 직접 관리하지 말고 useTransition 을 쓴다
impact: LOW
impactDescription: 리렌더가 줄고 코드가 읽기 쉬워진다
tags: rendering, transitions, useTransition, loading, state
---

# 로딩 상태는 직접 관리하지 말고 useTransition 을 쓴다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rendering-usetransition-loading.md`][source]
> (커밋 `fc5320f`, MIT License)

로딩 상태를 `useState` 로 직접 관리하지 말고 `useTransition` 을 쓴다. `isPending` 상태가 기본으로 주어지고, 전환도
알아서 관리한다.

**나쁜 예 (로딩 상태를 직접 관리한다):**

```tsx
function SearchResults() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [isLoading, setIsLoading] = useState(false)

  const handleSearch = async (value: string) => {
    setIsLoading(true)
    setQuery(value)
    const data = await fetchResults(value)
    setResults(data)
    setIsLoading(false)
  }

  return (
    <>
      <input onChange={(e) => handleSearch(e.target.value)} />
      {isLoading && <Spinner />}
      <ResultsList results={results} />
    </>
  )
}
```

**좋은 예 (pending 상태가 기본으로 있는 useTransition):**

```tsx
import { useTransition, useState } from 'react'

function SearchResults() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [isPending, startTransition] = useTransition()

  const handleSearch = (value: string) => {
    setQuery(value) // 입력값은 바로 갱신한다

    startTransition(async () => {
      // 결과를 가져와 갱신한다
      const data = await fetchResults(value)
      setResults(data)
    })
  }

  return (
    <>
      <input onChange={(e) => handleSearch(e.target.value)} />
      {isPending && <Spinner />}
      <ResultsList results={results} />
    </>
  )
}
```

**장점:**

- **pending 상태를 알아서 관리한다**: `setIsLoading(true/false)` 를 직접 다룰 필요가 없다.
- **오류에 강하다**: 전환 중에 오류가 던져져도 pending 상태가 제대로 돌아온다.
- **반응성이 좋다**: 갱신하는 동안에도 UI(User Interface)가 계속 반응한다.
- **중단을 처리한다**: 새 전환이 시작되면 진행 중인 전환을 알아서 취소한다.

참고 자료: [useTransition](https://react.dev/reference/react/useTransition)

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rendering-usetransition-loading.md
