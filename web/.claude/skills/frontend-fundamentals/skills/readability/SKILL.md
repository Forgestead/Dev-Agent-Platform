---
name: readability
description: >-
  삼항 연산자가 중첩되거나, 복잡한 조건식 `a && !b || c` 가 이름 없이 쓰이거나, 동시에 실행되지 않는 코드가
  한 컴포넌트에 섞여 있을 때 사용한다.
---

# 가독성

> 출처: [toss/frontend-fundamentals 의 `frontend-fundamentals-plugin/skills/readability/SKILL.md`][source]
> (커밋 `161d3d6`), MIT License (Copyright (c) 2024 Viva Republica, Inc), 전문은 [LICENSE.md](../../LICENSE.md)<br>
> 원문을 한국어로 옮겼다. 원본과 자동으로 동기화되지 않는다.

코드는 읽기 쉬워야 한다. 읽는 사람이 코드의 의도를 빠르게 파악할 수 있어야 한다.

## 핵심 패턴

### 동시에 실행되지 않는 코드 분리

❌ viewer 와 admin 로직이 한 컴포넌트에 섞여 있다.

```tsx
function SubmitButton() {
  const isViewer = useRole() === "viewer";
  useEffect(() => {
    if (isViewer) return;
    showButtonAnimation();
  }, [isViewer]);
  return isViewer ? (
    <TextButton disabled>Submit</TextButton>
  ) : (
    <Button type="submit">Submit</Button>
  );
}
```

✅ 분기별로 나눈다.

```tsx
function SubmitButton() {
  const isViewer = useRole() === "viewer";
  return isViewer ? <ViewerSubmitButton /> : <AdminSubmitButton />;
}
function ViewerSubmitButton() {
  return <TextButton disabled>Submit</TextButton>;
}
function AdminSubmitButton() {
  useEffect(() => { showButtonAnimation(); }, []);
  return <Button type="submit">Submit</Button>;
}
```

### 복잡한 조건에 이름 붙이기

❌ 조건이 무슨 뜻인지 바로 보이지 않는다.

```tsx
if (user.age >= 18 && !user.isBanned && user.emailVerified) { ... }
```

✅ 의도를 이름으로 드러낸다.

```tsx
const canPurchase = user.age >= 18 && !user.isBanned && user.emailVerified;
if (canPurchase) { ... }
```

## 빠른 참조

| 코드 냄새                     | 고치는 방법                                       |
|-------------------------------|---------------------------------------------------|
| 중첩된 삼항 연산자            | `if` 문이나 early return 을 쓴다                  |
| 복잡한 조건 `a && !b \|\| c`  | 의미 있는 이름을 붙인다: `const canProceed = ...` |
| 여러 분기가 교차한다          | 분기마다 별도 컴포넌트로 나눈다                   |
| 코드를 위아래로 오가며 읽는다 | 조건을 한눈에 볼 수 있는 객체로 관리한다          |

## 주의사항

- 간단한 로직까지 지나치게 추상화하지 않는다.
- 나쁜 코드에 주석을 다는 대신 코드 자체를 고친다.
- "미래의 유연성"을 위해 깊은 계층을 만들지 않는다.

참고: https://frontend-fundamentals.com/code-quality/readable/

[source]: https://github.com/toss/frontend-fundamentals/blob/161d3d6/frontend-fundamentals-plugin/skills/readability/SKILL.md
