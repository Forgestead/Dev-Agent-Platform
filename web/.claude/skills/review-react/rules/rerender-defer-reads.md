---
title: 상태는 쓰는 곳에서 읽는다
impact: MEDIUM
impactDescription: 쓸데없는 구독을 피한다
tags: rerender, searchParams, localStorage, optimization
---

# 상태는 쓰는 곳에서 읽는다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-defer-reads.md`][source]
> (커밋 `fc5320f`, MIT License)

동적 상태(searchParams, localStorage)를 콜백 안에서만 읽는다면 구독하지 않는다.

**나쁜 예 (searchParams 가 바뀔 때마다 반응하도록 구독한다):**

```tsx
function ShareButton({ chatId }: { chatId: string }) {
  const searchParams = useSearchParams()

  const handleShare = () => {
    const ref = searchParams.get('ref')
    shareChat(chatId, { ref })
  }

  return <button onClick={handleShare}>Share</button>
}
```

**좋은 예 (필요할 때 읽고, 구독하지 않는다):**

```tsx
function ShareButton({ chatId }: { chatId: string }) {
  const handleShare = () => {
    const params = new URLSearchParams(window.location.search)
    const ref = params.get('ref')
    shareChat(chatId, { ref })
  }

  return <button onClick={handleShare}>Share</button>
}
```

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-defer-reads.md
