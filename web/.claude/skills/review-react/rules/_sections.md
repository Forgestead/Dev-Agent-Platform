# 절 목록

> 원문: [daangn/stackflow 의 `.agents/skills/review-react/rules/_sections.md`][source]
> (커밋 `fc5320f`, MIT License)

이 파일은 모든 절과 그 순서, 영향 수준, 설명을 정의한다.
괄호 안의 절 ID 는 규칙을 묶는 데 쓰는 파일 이름 접두어다.

---

## 1. React 규칙 - Rules of React (react-rules)

**영향:** CRITICAL
**설명:** 정확성을 보장하는 react.dev 의 기본 규칙. 컴포넌트는 순수해야 하고, Hook 은 호출 규칙을 따라야 하며,
컴포넌트를 함수처럼 호출하면 안 된다.

## 2. 리렌더 최적화 (rerender)

**영향:** MEDIUM
**설명:** 필요 없는 리렌더를 줄이는 패턴. 알맞은 메모이제이션, 파생 상태, 함수형 setState, effect 의존성 관리를
다룬다.

## 3. 렌더링 성능 (rendering)

**영향:** MEDIUM
**설명:** React 가 무엇을 어떻게 렌더할지 최적화하는 기법. 정적 JSX(JavaScript XML) 끌어올리기, 조건부 렌더 패턴,
content-visibility, transition 을 다룬다.

## 4. 고급 패턴 (advanced)

**영향:** LOW
**설명:** 경계 상황을 위한 특수한 기법. 콜백을 안정적으로 유지하려고 핸들러를 ref 에 담는 패턴과 한 번만 초기화하는
패턴을 다룬다.

[source]: https://github.com/daangn/stackflow/blob/fc5320f/.agents/skills/review-react/rules/_sections.md
