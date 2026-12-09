---
name: cohesion
description: >-
  한 기능을 고칠 때 여러 디렉터리를 건드리거나, 같은 숫자나 상수가 여러 파일에 흩어져 있거나,
  import 경로가 `../../..` 처럼 길어질 때 사용한다.
---

# 응집도

> 출처: [toss/frontend-fundamentals 의 `frontend-fundamentals-plugin/skills/cohesion/SKILL.md`][source]
> (커밋 `161d3d6`), MIT License (Copyright (c) 2024 Viva Republica, Inc), 전문은 [LICENSE.md](../../LICENSE.md)<br>
> 원문을 한국어로 옮겼다. 원본과 자동으로 동기화되지 않는다.

함께 고쳐지는 코드는 함께 있어야 한다.

## 핵심 패턴

### 함께 고쳐지는 파일을 같은 디렉터리에 두기

❌ 종류별로 나눴다 (어떤 파일이 서로 기대는지 알기 어렵다).

```text
src/
├── components/UserForm.tsx
├── hooks/useUserValidation.ts
├── types/userTypes.ts
└── api/userApi.ts
```

✅ 도메인별로 둔다.

```text
src/
├── components/   # 전역에서 함께 쓰는 것
└── domains/User/ # User 관련 코드 모음
    ├── UserForm.tsx
    ├── useUserValidation.ts
    ├── types.ts
    └── api.ts
```

### 매직 넘버 없애기

같은 숫자가 여러 곳에 있으면 한쪽만 고쳐져 버그가 생긴다.

❌ 흩어져 있다.

```tsx
// Pagination.tsx
const pages = Math.ceil(total / 20);
// useItems.ts
const offset = (page - 1) * 20;
```

✅ 상수 하나로 모은다.

```tsx
export const PAGE_SIZE = 20;
import { PAGE_SIZE } from './constants';
```

## 빠른 참조

| 코드 냄새                                                    | 고치는 방법                         |
|--------------------------------------------------------------|-------------------------------------|
| 같은 매직 넘버가 3곳 이상에 있다                             | 함께 쓰는 상수로 뺀다               |
| 기능 하나가 `components/`, `hooks/`, `types/` 를 모두 고친다 | `domains/featureName/` 에 모아 둔다 |
| 상대 경로가 `../../..` 처럼 길다                             | 파일들을 가까이 둔다                |
| 타입 정의가 쓰는 곳과 멀리 떨어져 있다                       | 쓰는 코드와 함께 둔다               |

## 예외: 중복이 나은 경우

- 두 기능이 서로 다르게 바뀌어 갈 가능성이 높을 때
- 함께 쓰면 원치 않는 의존성이 생길 때
- 함께 쓸 코드가 5줄 미만으로 단순할 때

참고: https://frontend-fundamentals.com/code-quality/cohesive/

[source]: https://github.com/toss/frontend-fundamentals/blob/161d3d6/frontend-fundamentals-plugin/skills/cohesion/SKILL.md
