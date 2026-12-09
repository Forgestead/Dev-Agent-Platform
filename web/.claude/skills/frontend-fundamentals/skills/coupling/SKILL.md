---
name: coupling
description: >-
  props 가 3개 이상의 컴포넌트 계층을 통과하거나, Hook 하나가 5개 이상의 값을 반환하거나,
  A 를 고쳤는데 관련 없는 B 가 깨질 때 사용한다.
---

# 결합도

> 출처: [toss/frontend-fundamentals 의 `frontend-fundamentals-plugin/skills/coupling/SKILL.md`][source]
> (커밋 `161d3d6`), MIT License (Copyright (c) 2024 Viva Republica, Inc), 전문은 [LICENSE.md](../../LICENSE.md)<br>
> 원문을 한국어로 옮겼다. 원본과 자동으로 동기화되지 않는다.

코드를 바꿨을 때 영향이 미치는 범위를 줄인다. 한 기능을 바꿨다고 다른 기능이 깨지면 안 된다.

## 핵심 패턴

### Props Drilling 없애기 (조합 패턴)

❌ props 가 여러 계층을 통과한다.

```tsx
function ItemEditModal({ items, onConfirm, onClose }) {
  return (
    <Modal onClose={onClose}>
      <ItemEditBody items={items} onConfirm={onConfirm} onClose={onClose} />
    </Modal>
  );
}
function ItemEditBody({ items, onConfirm, onClose }) {
  return (
    <>
      <Button onClick={onClose}>닫기</Button>
      <ItemEditList items={items} onConfirm={onConfirm} />
    </>
  );
}
```

✅ `children` 으로 조합한다.

```tsx
function ItemEditModal({ items, onConfirm, onClose }) {
  return (
    <Modal onClose={onClose}>
      <ItemEditBody onClose={onClose}>
        <ItemEditList items={items} onConfirm={onConfirm} />
      </ItemEditBody>
    </Modal>
  );
}
function ItemEditBody({ children, onClose }) {
  return <><Button onClick={onClose}>닫기</Button>{children}</>;
}
```

### 책임 나누기

❌ Hook 하나가 모든 것을 관리한다.

```tsx
function usePageState() {
  const [query] = useQueryParams({
    cardId: NumberParam, dateFrom: DateParam, dateTo: DateParam, statusList: ArrayParam
  });
}
```

✅ Hook 하나가 책임 하나만 갖는다.

```tsx
function useCardIdQueryParam() {
  const [cardId, setCardId] = useQueryParam("cardId", NumberParam);
  return [cardId ?? undefined, setCardId] as const;
}
```

## 빠른 참조

| 코드 냄새                            | 고치는 방법                          |
|--------------------------------------|--------------------------------------|
| props 가 3개 이상의 계층을 통과한다  | 조합 패턴: `children` 을 쓴다        |
| Hook 이 5개 이상의 값을 반환한다     | 책임 하나짜리 Hook 으로 나눈다       |
| A 를 고치면 관련 없는 B 가 깨진다    | 맞물린 지점을 찾아 인터페이스를 둔다 |
| 모든 곳에서 import 하는 util 이 있다 | 쓰는 곳 가까이로 옮긴다              |

## Context 가 알맞은 경우

정말 전역인 관심사에만 쓴다: 테마, 로케일, 인증 상태, 10개 이상의 컴포넌트가 필요로 하는 데이터.

조합 패턴을 피하려고 Context 를 남용하지 않는다.

## 예외: 중복이 나은 경우

- 페이지마다 동작이 달라질 여지가 있을 때
- 공통 코드를 고칠 때 그 코드에 기대는 곳을 모두 테스트하는 부담이 클 때

참고: https://frontend-fundamentals.com/code-quality/loosely-coupled/

[source]: https://github.com/toss/frontend-fundamentals/blob/161d3d6/frontend-fundamentals-plugin/skills/coupling/SKILL.md
