---
title: 긴 목록에는 CSS content-visibility 를 쓴다
impact: HIGH
impactDescription: 첫 렌더가 빨라진다
tags: rendering, css, content-visibility, long-lists
---

# 긴 목록에는 CSS content-visibility 를 쓴다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rendering-content-visibility.md`][source]
> (커밋 `fc5320f`, MIT License)

`content-visibility: auto` 를 적용해 화면 밖 항목의 렌더를 뒤로 미룬다.

**CSS:**

```css
.message-item {
  content-visibility: auto;
  contain-intrinsic-size: 0 80px;
}
```

**예시:**

```tsx
function MessageList({ messages }: { messages: Message[] }) {
  return (
    <div className="overflow-y-auto h-screen">
      {messages.map(msg => (
        <div key={msg.id} className="message-item">
          <Avatar user={msg.author} />
          <div>{msg.content}</div>
        </div>
      ))}
    </div>
  )
}
```

메시지가 1000개면 브라우저는 화면 밖 약 990개 항목의 레이아웃/페인트를 건너뛴다(첫 렌더가 10배 빨라진다).

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rendering-content-visibility.md
