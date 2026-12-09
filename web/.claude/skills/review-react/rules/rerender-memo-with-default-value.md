---

title: 메모이제이션한 컴포넌트의 원시값이 아닌 기본 매개변수 값은 상수로 뺀다
impact: MEDIUM
impactDescription: 기본값을 상수로 두어 메모이제이션이 다시 동작하게 한다
tags: rerender, memo, optimization

---

# 메모이제이션한 컴포넌트의 원시값이 아닌 기본 매개변수 값은 상수로 뺀다

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/rerender-memo-with-default-value.md`][source]
> (커밋 `fc5320f`, MIT License)

메모이제이션한 컴포넌트에서 선택 매개변수에 배열, 함수, 객체처럼 원시값이 아닌 기본값을 주면, 그 매개변수 없이 컴포넌트를
부를 때 메모이제이션이 깨진다. 리렌더할 때마다 새 값 인스턴스가 만들어지고, 이 값은 `memo()` 의 엄격한 동등 비교(`===`)를
통과하지 못하기 때문이다.

이 문제를 고치려면 기본값을 상수로 뺀다.

**나쁜 예 (리렌더할 때마다 `onClick` 값이 달라진다):**

```tsx
const UserAvatar = memo(function UserAvatar({ onClick = () => {} }: { onClick?: () => void }) {
  // ...
})

// 선택 매개변수 onClick 없이 쓴다
<UserAvatar />
```

**좋은 예 (기본값이 바뀌지 않는다):**

```tsx
const NOOP = () => {};

const UserAvatar = memo(function UserAvatar({ onClick = NOOP }: { onClick?: () => void }) {
  // ...
})

// 선택 매개변수 onClick 없이 쓴다
<UserAvatar />
```

[source]:
  https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/rerender-memo-with-default-value.md
