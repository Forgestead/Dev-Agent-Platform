---
name: predictability
description: >-
  `getX()` 나 `fetchX()` 에 숨은 부수 효과가 있거나, 같은 종류의 함수들이 서로 다른 반환 타입을 갖거나,
  함수 이름과 실제 동작이 다를 때 사용한다.
---

# 예측 가능성

> 출처: [toss/frontend-fundamentals 의 `frontend-fundamentals-plugin/skills/predictability/SKILL.md`][source]
> (커밋 `161d3d6`), MIT License (Copyright (c) 2024 Viva Republica, Inc), 전문은 [LICENSE.md](../../LICENSE.md)<br>
> 원문을 한국어로 옮겼다. 원본과 자동으로 동기화되지 않는다.

함수는 이름이 암시하는 대로 동작해야 한다. 숨겨진 동작이 없어야 한다.

## 핵심 패턴

### 숨은 로직 드러내기

❌ fetch 함수에 숨은 부수 효과가 있다.

```tsx
async function fetchBalance(): Promise<number> {
  const balance = await http.get<number>("...");
  logging.log("balance_fetched"); // 숨은 부수 효과!
  return balance;
}
```

✅ 부수 효과는 호출하는 쪽에서 드러나게 둔다.

```tsx
async function fetchBalance(): Promise<number> {
  return await http.get<number>("...");
}

const balance = await fetchBalance();
logging.log("balance_fetched");
```

### 반환 타입 통일

❌ 같은 종류인데 반환 타입이 다르다.

```tsx
function checkIsNameValid(name: string) {
  return name.length > 0; // boolean
}
function checkIsAgeValid(age: number) {
  if (age < 18) return { ok: false, reason: "18세 이상" };
  return { ok: true }; // 객체
}
```

✅ Discriminated Union 으로 통일한다.

```tsx
type ValidationResult = { ok: true } | { ok: false; reason: string };

function checkIsNameValid(name: string): ValidationResult {
  if (name.length === 0) return { ok: false, reason: "이름 필수" };
  return { ok: true };
}
function checkIsAgeValid(age: number): ValidationResult {
  if (age < 18) return { ok: false, reason: "18세 이상" };
  return { ok: true };
}
```

## 빠른 참조

| 코드 냄새                        | 고치는 방법                                                  |
|----------------------------------|--------------------------------------------------------------|
| `getX()` 에 부수 효과가 있다     | 순수한 getter 와 동작(action)을 나눈다                       |
| `calculateX()` 가 저장까지 한다  | `calculateAndSaveX()` 로 이름을 바꾸거나 둘로 나눈다         |
| 같은 종류인데 반환 타입이 다르다 | Discriminated Union: `{ ok: true } \| { ok: false; reason }` |
| 라이브러리 이름과 겹친다         | 구분되는 이름을 쓴다: `http` -> `httpService`                |

## 주의사항

- 부수 효과를 없애지 말고, 드러나는 자리로 옮긴다.
- 지나치게 복잡한 타입은 피한다.
- 기존 API 계약은 유지한다.

참고: https://frontend-fundamentals.com/code-quality/predictable/

[source]: https://github.com/toss/frontend-fundamentals/blob/161d3d6/frontend-fundamentals-plugin/skills/predictability/SKILL.md
