---
title: state 초기값은 지연 초기화로 만든다
impact: MEDIUM
impactDescription: 렌더할 때마다 계산을 헛되이 한다
tags: react, hooks, useState, performance, initialization
---

# state 초기값은 지연 초기화로 만든다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-lazy-state-init.md`][source]
> (커밋 `fc5320f`, MIT License)

계산 비용이 큰 초기값은 `useState` 에 함수로 넘긴다. 함수 형태로 넘기지 않으면 값은 한 번만 쓰는데도 초기값 계산이 렌더할
때마다 실행된다.

**나쁜 예 (렌더할 때마다 실행된다):**

```tsx
function FilteredList({ items }: { items: Item[] }) {
  // buildSearchIndex() 가 초기화가 끝난 뒤에도 렌더할 때마다 실행된다
  const [searchIndex, setSearchIndex] = useState(buildSearchIndex(items))
  const [query, setQuery] = useState('')

  // query 가 바뀌면 buildSearchIndex 가 쓸데없이 다시 실행된다
  return <SearchResults index={searchIndex} query={query} />
}

function UserProfile() {
  // JSON.parse 가 렌더할 때마다 실행된다
  const [settings, setSettings] = useState(
    JSON.parse(localStorage.getItem('settings') || '{}')
  )

  return <SettingsForm settings={settings} onChange={setSettings} />
}
```

**좋은 예 (한 번만 실행된다):**

```tsx
function FilteredList({ items }: { items: Item[] }) {
  // buildSearchIndex() 가 첫 렌더에서만 실행된다
  const [searchIndex, setSearchIndex] = useState(() => buildSearchIndex(items))
  const [query, setQuery] = useState('')

  return <SearchResults index={searchIndex} query={query} />
}

function UserProfile() {
  // JSON.parse 가 첫 렌더에서만 실행된다
  const [settings, setSettings] = useState(() => {
    const stored = localStorage.getItem('settings')
    return stored ? JSON.parse(stored) : {}
  })

  return <SettingsForm settings={settings} onChange={setSettings} />
}
```

localStorage/sessionStorage 에서 초기값을 계산할 때, 자료 구조(인덱스, 맵)를 만들 때, DOM 에서 값을 읽을 때, 무거운 변환을
할 때 지연 초기화를 쓴다.

단순한 원시값(`useState(0)`), 값을 그대로 참조할 때(`useState(props.value)`), 만드는 비용이 적은 리터럴(`useState({})`)에는
함수 형태가 필요 없다.

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-lazy-state-init.md
