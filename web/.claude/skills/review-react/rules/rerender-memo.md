---
title: 메모이제이션한 컴포넌트로 분리한다
impact: MEDIUM
impactDescription: 일찍 반환할 수 있게 한다
tags: rerender, memo, useMemo, optimization
---

# 메모이제이션한 컴포넌트로 분리한다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-memo.md`][source]
> (커밋 `fc5320f`, MIT License)

비용이 큰 작업은 메모이제이션(memoization, 계산 결과를 저장해 다시 쓰는 것)한 컴포넌트로 분리한다. 그러면 계산하기 전에
일찍 반환(early return)할 수 있다.

**나쁜 예 (로딩 중에도 avatar 를 계산한다):**

```tsx
function Profile({ user, loading }: Props) {
  const avatar = useMemo(() => {
    const id = computeAvatarId(user)
    return <Avatar id={id} />
  }, [user])

  if (loading) return <Skeleton />
  return <div>{avatar}</div>
}
```

**좋은 예 (로딩 중에는 계산을 건너뛴다):**

```tsx
const UserAvatar = memo(function UserAvatar({ user }: { user: User }) {
  const id = useMemo(() => computeAvatarId(user), [user])
  return <Avatar id={id} />
})

function Profile({ user, loading }: Props) {
  if (loading) return <Skeleton />
  return (
    <div>
      <UserAvatar user={user} />
    </div>
  )
}
```

**참고:** 프로젝트에 [React Compiler](https://react.dev/learn/react-compiler) 가 켜져 있으면 `memo()` 와 `useMemo()` 로
직접 메모이제이션할 필요가 없다. 컴파일러가 리렌더를 알아서 최적화한다.

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-memo.md
