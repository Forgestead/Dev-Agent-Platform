---
title: 컴포넌트 안에서 컴포넌트를 정의하지 않는다
impact: HIGH
impactDescription: 렌더할 때마다 다시 마운트되는 것을 막는다
tags: rerender, components, remount, performance
---

# 컴포넌트 안에서 컴포넌트를 정의하지 않는다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-no-inline-components.md`][source]
> (커밋 `fc5320f`, MIT License)

**영향: HIGH (렌더할 때마다 다시 마운트되는 것을 막는다)**

컴포넌트 안에서 다른 컴포넌트를 정의하면 렌더할 때마다 새 컴포넌트 타입이 생긴다. React 는 매번 다른 컴포넌트로 보고 통째로
다시 마운트한다. 그러면 state 와 DOM 이 모두 사라진다.

개발자가 흔히 이렇게 하는 이유는 props 를 넘기지 않고 부모의 변수를 쓰고 싶어서다. 그럴 때도 항상 props 로 넘긴다.

**나쁜 예 (렌더할 때마다 다시 마운트된다):**

```tsx
function UserProfile({ user, theme }) {
  // `theme` 을 쓰려고 안에서 정의했다 - 나쁨
  const Avatar = () => (
    <img
      src={user.avatarUrl}
      className={theme === 'dark' ? 'avatar-dark' : 'avatar-light'}
    />
  )

  // `user` 를 쓰려고 안에서 정의했다 - 나쁨
  const Stats = () => (
    <div>
      <span>{user.followers} followers</span>
      <span>{user.posts} posts</span>
    </div>
  )

  return (
    <div>
      <Avatar />
      <Stats />
    </div>
  )
}
```

`UserProfile` 이 렌더될 때마다 `Avatar` 와 `Stats` 는 새 컴포넌트 타입이 된다. React 는 예전 인스턴스를 언마운트하고 새
인스턴스를 마운트한다. 그래서 내부 state 가 사라지고, effect 가 다시 실행되고, DOM 노드가 다시 만들어진다.

**좋은 예 (props 로 넘긴다):**

```tsx
function Avatar({ src, theme }: { src: string; theme: string }) {
  return (
    <img
      src={src}
      className={theme === 'dark' ? 'avatar-dark' : 'avatar-light'}
    />
  )
}

function Stats({ followers, posts }: { followers: number; posts: number }) {
  return (
    <div>
      <span>{followers} followers</span>
      <span>{posts} posts</span>
    </div>
  )
}

function UserProfile({ user, theme }) {
  return (
    <div>
      <Avatar src={user.avatarUrl} theme={theme} />
      <Stats followers={user.followers} posts={user.posts} />
    </div>
  )
}
```

**이 버그의 증상:**

- 입력 칸이 글자를 칠 때마다 포커스를 잃는다.
- 애니메이션이 예상치 못하게 처음부터 다시 시작한다.
- 부모가 렌더할 때마다 `useEffect` 의 정리(cleanup)와 설정(setup)이 실행된다.
- 컴포넌트 안의 스크롤 위치가 처음으로 돌아간다.

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-no-inline-components.md
