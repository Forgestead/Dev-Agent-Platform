---
title: 결과가 원시값인 단순한 식은 useMemo 로 감싸지 않는다
impact: LOW-MEDIUM
impactDescription: 렌더할 때마다 계산을 헛되이 한다
tags: rerender, useMemo, optimization
---

# 결과가 원시값인 단순한 식은 useMemo 로 감싸지 않는다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-simple-expression-in-memo.md`][source]
> (커밋 `fc5320f`, MIT License)

식이 단순하고(논리 연산자나 산술 연산자가 몇 개뿐이고) 결과가 원시값(boolean, number, string)이면 `useMemo` 로 감싸지 않는다.
`useMemo` 를 부르고 hook 의존성을 비교하는 비용이 식 자체를 계산하는 비용보다 클 수 있다.

**나쁜 예:**

```tsx
function Header({ user, notifications }: Props) {
  const isLoading = useMemo(() => {
    return user.isLoading || notifications.isLoading
  }, [user.isLoading, notifications.isLoading])

  if (isLoading) return <Skeleton />
  // 마크업을 반환한다
}
```

**좋은 예:**

```tsx
function Header({ user, notifications }: Props) {
  const isLoading = user.isLoading || notifications.isLoading

  if (isLoading) return <Skeleton />
  // 마크업을 반환한다
}
```

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-simple-expression-in-memo.md
