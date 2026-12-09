# 화면 앱(`web/`) 코드 리뷰 보고서

화면 앱 `web/src/` 전체를 리뷰한 결과다.  
고쳐야 할 점만 173건 적었다.

- 대상: 커밋 `8cb6f9b`(origin/main) 의 `web/src/`.  
  `파일:줄` 은 이 커밋 기준이다.
- 방법: `web/src/` 를 10개 영역으로 나눠 리뷰어 10명이 동시에 읽었다.  
  맡은 파일은 처음부터 끝까지 읽었다.  
  백엔드 응답 타입은 `server/src/api/*.ts` 와 대조했다.  
  일부 지적은 코드를 직접 실행해 확인했다.
- 검증: 지적마다 코드를 다시 읽어 재현 순서와 실제 값을 확인했다.  
  처음 글에서 사실과 다른 곳은 고쳐 썼다.
- 코드는 고치지 않았다.

## 먼저 읽을 것

173건을 다 읽을 시간이 없으면 이 절만 읽는다.  
지적 대부분은 아래 여섯 가지 문제 중 하나다.

### 1. 화면이 틀린 내용을 보여 준다

사용자가 바로 겪는 문제다.

- 한글이나 공백이 든 파일 이름이 Diff 탭에서 깨진다.  
  거르기, 색칠, 파일 트리도 함께 틀린다.  
  실행해서 확인했다(지적 3).
- 서버에 닿지 못했을 뿐인데 「대상 프로젝트가 없습니다」, 「파일이 없습니다」라고 안내한다(지적 28, 43).
- 홈에서 서버 조회가 실패하면 「0건」, 「정상」으로 보인다.  
  사용자는 확인할 일이 없다고 믿는다(지적 54).

### 2. 실패해도 알리지 않는다

조회나 저장이 실패해도 화면에 아무 표시가 없거나, 옛 값을 계속 보여 준다.  
사용자는 실패를 모르고, 개발자는 원인을 찾을 단서가 없다.

- 대표 지적: 27, 37, 38, 44, 49, 56, 58, 61, 65, 66

### 3. 같은 요청이 겹치면 결과가 뒤집힌다

- 보내기 버튼은 막혀 있는데 Enter 로는 보내진다(지적 29, 41).
- 리서치의 새 질문은 단축키로 보내면 같은 질문이 두 번 접수된다(지적 46).
- 목록을 두 번 조회하면 늦게 온 옛 응답이 새 목록을 덮는다(지적 48, 55, 105, 108, 109, 111).

### 4. 같은 규칙이 여러 곳에 따로 적혀 있다

「확인 대기 상태인가」 같은 판단, 상태 이름과 색, 숫자 칸의 허용 범위가 두세 곳에 복사돼 있다.  
일부는 이미 서로 달라졌다.  
한 곳만 고치면 화면마다 다르게 보이는데, 컴파일 오류가 나지 않아 빠뜨린 줄도 모른다.

- 대표 지적: 7, 9, 12, 14, 15, 16, 18

### 5. 키보드만으로는 쓸 수 없는 곳이 있다

세션 목록, 파일 트리, 스레드 목록처럼 누르는 곳 여럿이 마우스로만 동작한다.  
화면 읽기 프로그램은 선택 상자와 토스트를 읽지 못한다.

- 대표 지적: 31, 33, 42, 45, 52, 63, 64, 137

### 6. React 가 모르는 곳에서 화면과 값을 바꾼다

화면을 그리는 도중에 값을 바꾸거나(지적 1, 2, 4, 5), React 를 거치지 않고 화면 요소를 직접 바꾼다(지적 21~26).  
지금은 대부분 드러나지 않는다.  
하지만 버그가 나면 오류 없이 값만 어긋나서 원인을 찾기 가장 어려운 종류다.  
지적 1 은 여섯 영역에 같은 방식이 퍼져 있어 한 번에 고치는 것이 낫다.


## 한눈에

| 영역                    | Critical | Warning | Suggestion |    합계 |
|-------------------------|---------:|--------:|-----------:|--------:|
| 여러 영역 공통          |        1 |       0 |          0 |       1 |
| 에이전트 화면 1         |        0 |      12 |          9 |      21 |
| 에이전트 화면 2         |        1 |      10 |          6 |      17 |
| 에이전트 화면 표시 계산 |        0 |       9 |          3 |      12 |
| 작업 공간 1             |        0 |      13 |          9 |      22 |
| 작업 공간 2             |        0 |      11 |          9 |      20 |
| 리서치 화면             |        0 |      12 |          8 |      20 |
| 홈, 메신저, 설정 1      |        0 |      11 |          2 |      13 |
| 설정 2                  |        0 |      11 |          7 |      18 |
| 셸과 공용 UI            |        1 |       9 |          7 |      17 |
| lib                     |        0 |      10 |          2 |      12 |
| **합계**                |    **3** | **108** |     **62** | **173** |

「여러 영역 공통」은 여섯 영역에서 같은 문제로 따로 올라온 지적 여섯 개를 하나로 합친 것이다.

## 지적

### Critical (3건)

#### 1. 화면을 그리는 도중에 ref 에 값을 써 넣어, 화면에 나가지 않은 값을 타이머/키보드/실시간 연결이 읽을 수 있다

- 축: A-react-rules-purity(규칙 6)
- 심각도: Critical
- 확신: 중간
- 영역: 여러 영역 공통
- 위치: 아래 표.  
  여섯 영역에 같은 방식이 있다.

| 영역            | 위치                                                                                                                            | React 밖에서 읽는 곳                                   |
|-----------------|---------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------|
| lib             | `web/src/lib/awake.tsx:42`, `:44`, `web/src/lib/changes.ts:41`, `:70`, `:72`, `:103`, `:105`, `web/src/lib/stream.ts:76`, `:78` | 모든 화면의 주기 타이머, 실시간 연결(SSE), 저장소 알림 |
| 에이전트 화면 1 | `web/src/screens/agent/Agent.tsx:93`, `:248`, `:403`, `:457`                                                                    | 15초 타이머, Alt+W 키보드 처리                         |
| 에이전트 화면 2 | `web/src/screens/agent/Diff.tsx:211-212`(ref 상자를 자식에게 그대로 넘김: `:260`, `:308-310`)                                   | 파일을 펼칠 때 줄을 채우는 처리                        |
| 작업 공간 1     | `web/src/screens/workspace/Workspace.tsx:88`, `:113`, `:153`, `:156`, `:456-475`, `:667-676`, `:836-870`                        | 문서 keydown, 창 storage 이벤트                        |
| 작업 공간 2     | `web/src/screens/workspace/FilePanel.tsx:92`, `:94`, `Pop.tsx:39`, `SelAsk.tsx:30`                                              | 별도 창 storage 이벤트, 3초 주기 확인                  |
| 리서치 화면     | `web/src/screens/research/Research.tsx:67`, `:268`, `Detail.tsx:189-195`, `ActivityLog.tsx:99`                                  | 15초 타이머, 중단 뒤 `setTimeout`                      |

**한 줄 요약**: 다른 작업 공간이나 세션을 고르는 순간, 타이머/키보드/실시간 연결이 화면에 아직 나오지 않은 값을 기준으로 움직일 수 있다.  
화면을 그리는 계산 도중에 "최신 값 보관함"(ref)을 덮어쓰기 때문이다.

**지금 코드**: `fn.current = onEvent;`, `keyRef.current = ...` 처럼 그리는 도중에 보관함을 바꿔 끼우는 줄이 문제다.

```tsx
// web/src/lib/stream.ts:75-78 — 모든 화면의 실시간 연결이 거쳐 간다
const fn = useRef(onEvent);
fn.current = onEvent;        // 그리는 도중에 바꿔 끼운다
const open = useRef(onOpen);
open.current = onOpen;

// web/src/screens/workspace/Workspace.tsx
keyRef.current = (e) => { ... };   // :836 — document 'keydown' 리스너가 부른다
```

**무슨 일이 생기나**: 그리기(React 가 컴포넌트 함수를 불러 화면 모양을 계산하는 일)는 화면에 반영되지 않고 버려질 수 있다.  
동시성 렌더링(React 가 급한 일을 먼저 하려고 하던 계산을 버리고 다시 하는 방식)에서 그렇다.  
작업 공간 파일 패널로 예를 들면 이렇다.

1. 사용자가 작업 공간 A 를 보다가 왼쪽 목록에서 B 를 고른다.  
   React 가 B 를 그리는 계산을 시작한다.
2. 이 계산이 `FilePanel.tsx:92` 의 `wsRef.current = ws` 를 지나며 보관함을 B 의 번호로 바꿔 놓는다.
3. React 가 이 계산을 버리고, 화면은 A 의 파일 트리로 남는다.
4. 사용자가 A 의 트리에서 파일을 누른다.  
   `openFile` 은 보관함에서 작업 공간 번호를 읽으므로 B 의 번호를 얻는다(`FilePanel.tsx:214`).
5. A 의 파일 경로가 B 의 "마지막으로 연 파일" 칸에 저장된다(`FilePanel.tsx:218`).  
   그 사이 도착한 A 의 폴더 조회 응답은 "다른 작업 공간 것"으로 버려진다(`FilePanel.tsx:122`).

다른 화면도 같다.  
에이전트 화면은 그리는 도중에 바꾼 주소 보관함(`Agent.tsx:93`)을 15초 타이머의 목록 조회가 읽어, 화면에 나오지 않은 주소로 세션을 고른다(`Agent.tsx:278`).  
작업 공간의 Alt 키 처리(`Workspace.tsx:836`)도 화면에 없는 상태를 보고 동작한다.

지금은 `web/src` 어디에도 `startTransition`, `useTransition`, `useDeferredValue`, Suspense 가 없다.  
그래서 계산이 버려지는 일이 드물고, 당장 재현되지 않는다.  
`main.tsx:33` 의 StrictMode 가 개발 모드에서 그리기를 두 번 하지만, 두 번 모두 같은 값을 쓰므로 이것으로는 어긋나지 않는다.  
하지만 이 동시성 기능을 한 곳에만 들여도 표의 모든 곳이 한꺼번에 위험해진다.  
그때는 오류 없이 값만 어긋나서, 원인을 이 줄들에서 찾기 어렵다.

**왜 문제인가**: ref(값을 기억하지만 바뀌어도 화면을 다시 그리지 않는 칸)는 React 밖 코드가 언제든 읽을 수 있다.  
React 는 그리기가 순수하다고(같은 입력이면 같은 결과를 내고 바깥을 바꾸지 않는다고) 가정한다.  
그리는 도중에 ref 에 쓰면 확정되지 않은 값이 밖으로 샌다.  
규칙 원문은 "같은 값을 다시 쓰니(멱등하니) 괜찮다"는 이유로 등급을 낮추지 말라고 한다.  
확신을 중간으로 둔 것은 지금 실제로 깨지는 것을 실행으로 보이지 못했기 때문이다.

**고치는 방향**: 공용 hook(`useEvery`, `useOnChange`, `useAgentStream`)부터 고친다.  
이 셋만 고쳐도 이것을 쓰는 모든 화면의 타이머와 실시간 연결이 함께 고쳐진다.

- 리스너나 타이머가 부를 함수는 `useEffectEvent`(항상 마지막으로 화면에 나간 값을 보는 함수를 만드는 hook)로 바꾼다.  
  React 19.2 부터 정식이고, 이 앱은 19.3.1 이다.
- 값 보관함이 꼭 필요하면 쓰는 시점을 화면 반영 뒤로 옮긴다: `useLayoutEffect(() => { wsRef.current = ws; })`.
- `Diff.tsx` 의 `fill` 은 바뀌지 않는 값만 쓰므로 `useCallback` 으로 고정하면 ref 가 필요 없다.  
  자식에게는 상자 `{ current }` 대신 함수를 넘긴다.

```tsx
const onEventFn = useEffectEvent(onEvent);
useEffect(() => {
  const es = new EventSource(url);
  es.onmessage = (e) => onEventFn(e);   // 의존성 배열에 넣지 않는다
  return () => es.close();
}, [url]);
```

**근거**: `web/.claude/skills/review-react/rules/react-rules-purity.md`(규칙 6),
`web/.claude/skills/review-react/rules/advanced-event-handler-refs.md`,
https://react.dev/reference/react/useRef#caveats, https://react.dev/reference/react/useEffectEvent

#### 2. 플랫폼 관리 창이 화면을 그리는 도중에 「최신 대화」 보관함을 덮어쓴다

- 축: A-react-rules-purity
- 심각도: Critical
- 확신: 중간
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/Maintain.tsx:70-71`, `:122-124`, `:134-136`, `:221-223` (같은 방식:
  `web/src/lib/awake.tsx:41-44`)

**한 줄 요약**: 플랫폼 관리 창에서 대화를 바꾼 직후 옛 대화의 로그가 다시 붙어 보일 수 있다.  
보이는 대화와 그 사본을 두 곳에 들고, 사본을 그리는 도중에 손으로 맞추기 때문이다.

**지금 코드**: 사본(`convRef`)을 쓰는 곳이 그리는 중(`:71`)과 이벤트 처리(`:123`, `:135`, `:222`)로 네 군데다.

```tsx
const [conv, setConv] = useState<Conversation>(EMPTY);
const convRef = useRef(conv);
convRef.current = conv;          // 그리는 중에 덮어쓴다
...
const next = mergeThread(convRef.current, d, inc);
convRef.current = next;          // 이벤트 쪽에서도 따로 덮어쓴다
setConv(next);
```

**무슨 일이 생기나**: 지금은 동작한다.  
이벤트 쪽이 사본과 원본을 같은 값으로 함께 바꾸기 때문이다.  
대화를 바꾸는 갱신을 급하지 않은 일로 미루는 동시성 기능(`startTransition`)을 쓰게 되면 이렇게 된다.

1. 사용자가 진행 중인 대화 #7 을 보다가 대화 #12 를 고른다.  
   `select`(`:134-136`)가 사본을 #12 로 바꾸고, 원본 바꾸기는 뒤로 미룬다.
2. 진행 중이면 창은 1초마다 시계(`useNow(1000, open && live)`, `:79`)로 다시 그린다.  
   이 급한 그리기는 아직 원본에 남은 #7 로 계산한다.
3. 그 그리기가 `:71` 을 지나며 사본을 #7 로 되돌린다.
4. 2초 주기 조회(`:170-184`)가 사본을 읽고, #7 의 대화 번호와 마지막 이벤트 번호로 서버에 묻는다.
5. #7 의 로그가 다시 화면을 차지한다.  
   사용자는 #12 를 골랐는데 #7 을 보게 된다.

어긋나도 오류가 나지 않아 원인을 찾기 어렵다.  
지금 이 앱에는 동시성 기능이 없어서 실제로는 겪지 않는다.

**왜 문제인가**: state(화면에 보이는 값을 React 가 기억하는 칸.  
바뀌면 화면을 다시 그린다)와 ref(화면과 상관없이 값을 담아 두는 상자.  
바꿔도 다시 그리지 않는다)에 같은 값을 둘 들고 있다.  
React 는 컴포넌트 함수(화면을 그리는 함수)가 순수하다고 본다.  
즉 같은 입력이면 같은 결과를 내고 바깥을 바꾸지 않는다고 본다.  
그리는 중에 ref 를 바꾸면 이 약속을 어긴다.  
React 공식 문서도 "렌더(화면을 그리는 계산) 중에는 ref.current 를 읽거나 쓰지 말라"고 한다.

**고치는 방향**: 원본을 하나로 정한다.  
조회 함수가 최신 값을 알아야 하면 `setConv(prev => mergeThread(prev, d, inc))` 처럼 함수형 갱신을 쓴다.  
대화 번호와 마지막 이벤트 번호만 따로 쓰려면 ref 를 원본으로 두고, 그리는 중에는 건드리지 않는다(바꾸는 곳은 이벤트 처리와 조회 응답 처리뿐).  
그리는 중의 `convRef.current = conv` 줄은 지운다.  
고칠 곳은 이 파일 하나이고, 사본을 쓰는 네 군데를 한 규칙으로 맞추면 된다.

**근거**: `web/.claude/skills/review-react/rules/react-rules-purity.md`,
https://react.dev/reference/react/useRef#caveats

#### 3. 한글이나 공백이 든 경로의 파일이 Diff 탭에서 엉뚱한 이름으로 나온다

- 축: E-버그(git 출력 해석)
- 심각도: Critical
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/diff.ts:37-39`, (원인 쪽) `server/src/issue/git-runner.ts:282`

**한 줄 요약**: 에이전트가 한글 이름의 파일을 고치면 Diff 탭에 깨진 이름이 나오고, 이름 거르기/색칠/트리가 모두 틀린다.  
git 이 한글 파일 이름을 `"\355\225\234…"` 처럼 따옴표와 숫자로 바꿔 적는데, 화면이 이것을 풀지 않기 때문이다.

**지금 코드**: `diff --git` 줄을 정규식 하나로 잘라 경로를 얻는 줄이 문제다.

```ts
if (l.startsWith('diff --git ')) {
  const m = /^diff --git a\/(.*) b\/(.*)$/.exec(l);
  f = { path: m !== null ? (m[2] ?? '') : l.slice(11), lines: [], add: 0, del: 0, tag: '' };
```

**무슨 일이 생기나**: 실제로 돌려 확인했다(git 으로 diff 를 만들어 `parseDiff` 에 넣음).

1. 에이전트가 `한글.txt` 를 고쳤다.  
   서버의 `git diff` 는 머리 줄을
   `diff --git "a/\355\225\234\352\270\200.txt" "b/\355\225\234\352\270\200.txt"` 로 준다.
2. 정규식이 맞지 않아 `path` 가 `"a/\355…txt" "b/\355…txt"` 라는 긴 글이 된다.
3. 화면에는 깨진 이름이 보이고, 「파일 이름으로 거르기」에 `한글` 을 쳐도 안 걸린다(`fileMatches` -> false).
4. 확장자가 `txt"` 로 읽혀 `.ts` 파일이어도 색칠하지 않는다(`hlLang` -> null).  
   트리도 엉뚱한 폴더에 넣는다.

폴더 이름에 ` b/` 가 들면 다른 파일 이름이 된다.  
`docs b/x.md` 를 넣으면 머리 줄이 `diff --git a/docs b/x.md b/docs b/x.md` 가 되고, 경로가 `x.md` 로 나왔다(실행 확인).  
정규식의 `(.*)` 가 가능한 한 길게 잡기 때문이다.  
영문 이름만 쓰는 저장소에서는 겪지 않지만, 한글 문서나 한글 이름 파일이 있는 저장소에서는 그 파일을 고칠 때마다 겪는다.

**왜 문제인가**: git 은 기본 설정(`core.quotepath`)에서 ASCII 밖의 글자가 든 경로를 따옴표로 싸고 8진수로 적는다.  
서버의 다른 git 호출(`server/src/maintain/service.ts:140`, `server/src/workspace/files.ts:558`)은
`-c core.quotepath=false` 를 붙이는데, 이슈 diff 를 만드는 `git-runner.ts` 의 `HARDENING`(39줄)에는 빠져 있다.  
`git-runner.ts:304-305` 주석이 같은 문제를 다른 곳에서 이미 겪었다고 적고 있다.

**고치는 방향**: 두 쪽 다 고친다.

- 서버: `HARDENING` 에 `'-c', 'core.quotepath=false'` 를 더한다.  
  한글 경로가 그대로 온다.
- 화면: 경로는 `diff --git` 줄보다 `+++ b/…`(지운 파일이면 `--- a/…`) 줄에서 읽는다.  
  이 줄에는 경로가 하나뿐이라 ` b/` 가 섞여도 갈리지 않는다.  
  따옴표로 싸인 경로면 따옴표를 벗기고 8진수를 UTF-8 로 푼다.

**근거**: https://git-scm.com/docs/git-config#Documentation/git-config.txt-corequotePath

### Warning (108건)

#### 4. 그리는 도중에 지금 시각(`Date.now()`)을 읽어 그리기 결과가 매번 달라진다

- 축: A-react-rules-purity
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Detail.tsx:320`, `Detail.tsx:348`

**한 줄 요약**: 세션 상세의 「경과」와 단계 시간이 고르게 늘지 않고 몇 초씩 건너뛴다.  
걸린 시간을 셀 때 그리는 도중에 시계를 직접 읽기 때문이다.

**지금 코드**: `useMemo` 안의 `Math.max(now, Date.now())` 가 문제다.

```tsx
const now = useNow(5000, isActive(s.state));
const t = useMemo(() => statsOf(s, events, Math.max(now, Date.now())), [s, events, now]);
...
const v = useMemo(() => stepsView(s, events, Math.max(now, Date.now()), reviews), [s, events, now, reviews]);
```

**무슨 일이 생기나**: `useMemo`(계산 결과를 기억해 두고, 목록의 값이 같으면 다시 계산하지 않는 hook)의 목록에는 `Date.now()` 가 없다.  
그래서 "언제 계산했느냐"에 따라 결과가 달라진다.

1. 진행 중인 세션을 연다.  
   `useNow(5000, …)` 의 시계는 5초마다 한 번 바뀐다.
2. 시계가 0초에 바뀌고, 3초에 새 활동 이벤트가 온다.  
   `events` 가 바뀌어 그 순간의 `Date.now()` 로 다시 계산하므로 「경과」가 3초 앞서 나간다.
3. 5초에 시계가 바뀌면 2초만 늘어난다.  
   이벤트가 없는 동안은 5초씩 늘어난다.

사용자에게는 「경과」가 3초, 2초, 5초처럼 고르지 않게 늘어 보인다.  
틀린 값은 아니고 최대 5초 안의 차이다.  
다만 "시간이 왜 튀나"를 찾을 때 코드만 보고는 재현하기 어렵다.

**왜 문제인가**: 그리기는 입력(props: 부모가 넘겨준 값, state: 컴포넌트가 기억하는 값)만으로 결과가 정해져야 한다.  
시계는 바깥 세계다.  
바깥 값은 state 로 들여와야 한다.

**고치는 방향**: 시각은 `useNow` 가 주는 `now` 하나만 쓴다.  
"이벤트가 막 왔는데 시계가 늦다"가 문제라면, 새 이벤트를 받을 때(`addLiveEvent` 를 부르는 핸들러) 시계 state 도 함께 앞당긴다.  
또는 `useNow` 가 이벤트 시각 중 가장 늦은 값을 받아 `Math.max` 를 그 안(이펙트 쪽)에서 하게 한다.  
이 파일에서는 두 줄을 고친다.

같은 방식이 다른 영역에도 있다: `web/src/screens/workspace/Turns.tsx:37`.

**근거**: `web/.claude/skills/review-react/rules/react-rules-purity.md`(규칙 1),
https://react.dev/reference/rules/components-and-hooks-must-be-pure

#### 5. 진행 시간을 그릴 때 그리는 도중에 시계를 직접 읽는다

- 축: A-react-rules-purity
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Turns.tsx:34-37`

**한 줄 요약**: 작업 공간의 「작업 중 12초」 표시가 언제 다시 그려지느냐에 따라 1초 안팎으로 달라진다.  
같은 입력으로 다시 그려도 결과가 달라지는 계산이 그리기 안에 있기 때문이다.

**지금 코드**: `Math.max(now, Date.now())` 의 `Date.now()` 가 문제다.

```tsx
const now = useNow(1000);
const started = t.startedAt !== null ? new Date(t.startedAt).getTime() : NaN;
const since = Number.isNaN(started) ? '' : dur(Math.max(0, Math.max(now, Date.now()) - started));
```

**무슨 일이 생기나**: 진행 중 차례의 「작업 중 12초」 표시가 1초마다 도는 `now` 와 그리는 순간의 `Date.now()` 중 큰 값을 쓴다.  
React 가 같은 props 로 두 번 그리면 두 결과가 다를 수 있다.  
이 앱은 `main.tsx:33` 에서 StrictMode 를 켜 두어, 개발 모드에서는 일부러 두 번 그린다.  
지금 눈에 띄는 고장은 1초 안팎의 표시 차이뿐이다.  
하지만 이 컴포넌트는 `memo`(props 가 같으면 다시 그리지 않는 포장, `Turns.tsx:21`)로 싸여 있다.  
그래서 언제 다시 그려지는지에 따라 표시가 달라지고, 그 이유를 찾기 어렵다.

**왜 문제인가**: 컴포넌트는 같은 입력이면 같은 출력을 내야 한다.  
시계 읽기는 대표적인 "그리기 중 금지" 예다.  
`Turns.tsx:36` 주석은 `Date.now()` 가 음수를 막으려고 있다고 적지만, 이미 `Math.max(0, …)` 가 음수를 막으므로 필요 없다.

**고치는 방향**: `dur(Math.max(0, now - started))` 로 `now` 만 쓴다.  
갱신 직후 잠깐 0초가 보이는 것이 싫으면 `useNow` 의 첫 값을 시작 시각 이후로 맞춘다.  
고칠 곳은 한 줄이다.

**근거**: `web/.claude/skills/review-react/rules/react-rules-purity.md` 규칙 1,
https://react.dev/reference/rules/components-and-hooks-must-be-pure

#### 6. 목록 폭 손잡이가 화면 그리는 중에 ref 를 읽고, 매번 저장소를 읽는다

- 축: A-react-rules-purity
- 심각도: Warning
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/SplitBody.tsx:29`, `:91`

**한 줄 요약**: 목록 폭을 끄는 코드를 조금만 고쳐도 끄는 도중 폭이 튈 수 있고, 지금도 다시 그릴 때마다 저장소를 헛되이 읽는다.  
그리는 중에 ref 값으로 폭을 정하고, 처음 한 번이면 될 localStorage 읽기를 다시 그릴 때마다 하기 때문이다.

**지금 코드**: `:29` 의 `readText(key)` 와 `:91` 의 `cur.current` 가 문제다.

```tsx
const want = useRef(Number(readText(key)) || def);   // 다시 그릴 때마다 readText 를 부른다
const cur = useRef(want.current);
...
<div className={`body split ${className}`} ref={body}
     style={{ '--side-w': `${cur.current}px` } as CSSProperties}>
```

**무슨 일이 생기나**: `--side-w`(목록 폭) 값의 주인이 둘이다.  
끄는 동안은 코드가 화면 요소(DOM)에 직접 쓰고(`:40`), 부모가 다시 그리면 React 가 `style` 로 다시 쓴다.  
지금은 `apply`(`:38-41`)가 `cur.current` 를 먼저 바꾸고 화면 요소에 쓰므로, 두 값이 같아 겉으로는 문제가 없다.  
누군가 이 순서를 바꾸거나 화면 요소에만 쓰게 고치면, 끄는 도중 부모가 다시 그릴 때 React 가 옛 폭을 써서 폭이 튄다.  
또 이 컴포넌트를 쓰는 에이전트/리서치/작업 공간 화면(`Agent.tsx:471`, `Research.tsx:294`, `Workspace.tsx:894`)은 자주 다시 그린다.  
예를 들어 작업 공간은 대화가 진행 중이면 2초마다 활동 로그를 받아 다시 그린다(`Workspace.tsx:413-420`).  
그때마다 localStorage 를 읽고 결과는 버린다.

**왜 문제인가**: React 는 그리는 중에 ref 를 읽지 말라고 한다.  
ref 는 바뀌어도 React 가 모르므로 화면과 값이 어긋난다.  
`useRef(값)` 의 괄호 안 식은 첫 번째에만 쓰이지만 계산은 매번 한다.

**고치는 방향**: `style` 에서 `--side-w` 를 빼고 `useLayoutEffect`(`:49-52`)가 처음 폭을 넣게 한다.  
그러면 폭의 주인은 `apply` 하나다.  
저장값 읽기는 `useState(() => Number(readText(key)) || def)` 처럼 처음 한 번만 하게 한다.  
고칠 곳은 이 파일의 두 줄이고, 세 화면이 함께 고쳐진다.

**근거**: `web/.claude/skills/review-react/rules/react-rules-purity.md`,
`web/.claude/skills/review-react/rules/rerender-lazy-state-init.md`,
https://react.dev/reference/react/useRef#caveats

#### 7. 「받은 diff 가 지금 head 의 것인가」 판단이 두 파일에 따로 있다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/Diff.tsx:92`, `Diff.tsx:104`, `web/src/screens/agent/view.ts:1035-1042`

**한 줄 요약**: 한쪽 규칙만 고치면 사용자가 이유 없이 「다시 읽는 중」을 보거나, 다른 커밋의 diff 를 경고 없이 보게 된다.  
다시 읽을지 정하는 판단과 경고를 띄울지 정하는 판단이 다른 파일에 다른 식으로 적혀 있기 때문이다.

**지금 코드**: 같은 질문을 세 줄이 따로 묻는다.

```tsx
// Diff.tsx — 다시 읽을지
if (origin.head !== null && headSha !== null && origin.head !== headSha && r.n < STALE_RETRIES) {
// Diff.tsx — 다음에 다시 읽게 비울지
if (origin.missing || (origin.head !== null && headSha !== null && origin.head !== headSha)) {
// view.ts — 경고(mismatch)를 띄울지
const full = d.head || (missing ? s.headSha : null) || null;
if (s.headSha && s.headSha !== full) {
```

**무슨 일이 생기나**: 지금은 결과가 같다.  
그러나 다음처럼 한쪽만 고치면 갈라진다.

1. 누가 `view.ts` 에서 「앞 7자만 같으면 같은 커밋」으로 바꾼다.
2. 사용자가 PR 단계 세션의 Diff 탭을 연다.  
   서버가 준 diff 의 head 는 세션 head 와 앞 7자만 같다.
3. `Diff.tsx:92` 는 여전히 다르다고 보고 `STALE_RETRIES`(2번)만큼 다시 읽는다.  
   그동안 화면에는 「PR head 가 바뀌어 다시 읽는 중…」(`Diff.tsx:134`)이 나온다.
4. 다 읽은 뒤 `view.ts` 는 같은 커밋으로 보고 경고를 띄우지 않는다.  
   `Diff.tsx:104` 는 기억을 비워, 다음에 탭을 열면 또 처음부터 읽는다.

사용자는 head 가 바뀌지 않았는데 「다시 읽는 중」을 보고, 탭을 열 때마다 기다린다.

**왜 문제인가**: 같은 질문(이 diff 는 지금 head 의 것인가)의 답이 세 군데에 있다.  
`null` 검사(`!== null`)와 빈 글 검사(`&&`)처럼 쓰는 법도 서로 다르다.

**고치는 방향**: `view.ts` 에 `diffIsStale(origin, headSha): boolean` 하나를 두고, `Diff.tsx` 의 두 곳과
`diffHeadView` 가 모두 그 함수를 부른다.  
규칙을 바꿀 때 고칠 곳이 세 곳에서 한 곳으로 준다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 8. 병합 관문 항목 이름표를 서버와 화면이 따로 들고 있다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:713-722`, `server/src/issue/merge-gate.ts:355-363`,
  `web/src/screens/settings/auto-merge.ts:103`

**한 줄 요약**: 서버에서 관문 항목 이름 하나만 바꿔도, 같은 항목이 PR 탭과 설정 탭에서 다른 이름으로 보인다.  
「CI 통과」「브레이크」 같은 이름표가 서버와 화면에 한 벌씩 있기 때문이다.

**지금 코드**: 서버 `merge-gate.ts:355` 에도 같은 이름, 같은 내용의 `GATE_ITEM_NAMES` 가 있다.

```ts
/** 관문 항목 key → 이름(서버가 준 `name` 이 없을 때, 통계의 「걸린 항목」). 서버의 이름과 같게 둔다 */
export const GATE_ITEM_NAMES: Readonly<Record<MergeGateItemView['key'], string>> = {
  target: '자동 병합 대상',
  same: '같은 변경',
  ci: 'CI 통과',
  // …
  brake: '브레이크',
};
```

**무슨 일이 생기나**:

1. 개발자가 서버 `merge-gate.ts` 에서 「브레이크」를 「일시 정지」로 바꾼다.
2. PR 탭의 관문 표는 서버가 준 `name` 을 쓰므로(`view.ts:805`) 「일시 정지」로 나온다.  
   서버가 만드는 보류 까닭 글에도 이 이름이 들어가므로(`merge-gate.ts:424`) 「일시 정지」다.
3. 설정 탭 「자동 병합」 통계의 「걸린 항목」은 화면 사본을 쓰므로(`auto-merge.ts:103`) 계속 「브레이크」로 나온다.

같은 항목이 두 화면에서 다른 이름으로 보인다.  
오류도 시험 실패도 나지 않는다.

**왜 문제인가**: 주석 「서버의 이름과 같게 둔다」가 유일한 안전장치다.  
사람이 기억해야 맞는다.  
화면 앱은 이미 `@api/…` 에서 값(`RESEARCH_EVENT_BASE`, `Research.tsx:3`)을 가져다 쓴다.  
이 표도 한 곳에 둘 수 있다.

**고치는 방향**: 표를 `server/src/api/agent.ts` 로 옮겨 서버(`merge-gate.ts`)와 화면이 같은 것을 가져다 쓴다.  
두 벌이 한 벌이 되고, 화면 사본의 주석도 필요 없어진다.

**근거**: `web/.claude/skills/frontend-fundamentals/` 응집도(함께 바뀌는 것은 한곳에)

#### 9. 「이 기록이 지금 커밋의 것인가」를 세 곳이 서로 다른 규칙으로 판단한다

- 축: B-예측 가능성
- 심각도: Warning
- 확신: 중간
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:623`, `:812`, `:948`

**한 줄 요약**: 세션의 지금 커밋(head)을 모를 때, 같은 PR 탭 안에서 CI 와 관문은 「지금 것」으로, 리뷰는 「앞 커밋 것」으로 보인다.  
같은 판단을 세 함수가 서로 다른 규칙으로 하기 때문이다.

**지금 코드**: head 가 비었을 때 앞 두 줄은 참, 마지막 줄은 거짓이 된다.

```ts
// CI 결과 (ciOfHead)
return s.headSha === null || d.headSha === s.headSha ? { fresh: d, stale: null } : { fresh: null, stale: d };
// 병합 관문 (mergeGateView)
const current = !s.headSha || g.headSha === s.headSha;
// PR 리뷰 (reviewsView)
current: !!s.headSha && r.headSha === s.headSha,
```

**무슨 일이 생기나**:

1. 세션의 `headSha` 가 비어 있는 PR 세션(옛 행, 기록 누락)을 연다.
2. PR 탭의 CI 줄과 관문 절은 「지금 커밋」 기준으로 보인다.
3. 같은 탭의 리뷰 절은 모든 회차를 「앞 커밋의 리뷰」로 흐리게 보인다.

한 화면 안에서 같은 질문에 다른 답이 나온다.  
`headSha` 가 채워진 보통 세션에서는 세 줄의 답이 같아 겪지 않는다.  
또 CI 쪽은 `=== null` 로, 관문 쪽은 `!` 로 검사해서, head 가 빈 글(`''`)이면 CI 와 관문끼리도 답이 갈린다.

**왜 문제인가**: 같은 판단을 세 함수가 한 줄씩 따로 쓴다.  
규칙을 바꿀 때 한 곳만 고치기 쉽다.  
head 를 모를 때 어느 쪽으로 볼지가 정책인데, 그 정책이 이름 붙은 곳에 없다.

**고치는 방향**: `isCurrentHead(sessionHead, recordHead)` 함수 하나를 두고 세 곳이 부른다.  
head 를 모를 때의 답을 그 함수 한 곳에서 정한다.

**근거**: `web/.claude/skills/frontend-fundamentals/` 예측 가능성(같은 종류의 판단은 같은 규칙으로)

#### 10. 같은 계산이 파일 안팎 여러 곳에 흩어져 있다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:232`, `:247` / `:821`, `:638-645`, `:758` / `:66`,
  `web/src/screens/home/view.ts:43`, `web/src/screens/home/IssueCard.tsx:162`

**한 줄 요약**: 같은 PR 탭에서 CI 줄은 「CI 실패」, 관문 안내는 「지금: CI 확인 전」으로 이미 서로 다른 말을 할 수 있다.  
「끝난 세션이 다시 시작됐나」, 「CI 상태를 어떤 글로 보이나」, 「저장소 이름」 계산이 각각 두세 벌 있기 때문이다.

**지금 코드**: 같은 일을 하는 줄이 세 묶음으로 나뉘어 있다.

```ts
// 재시작 판정 두 벌 (reloadNeed, incrementalVerdict)
return !isActive(shown.state) && isActive(row.state) ? 'full' : 'inc';
return !isActive(shown.state) && isActive(fetched.state) ? 'full' : 'apply';

// CI 상태 글 두 갈래: PR 탭 CI 줄은 ciLabel(체크 목록까지 본다), 관문 안내는 표만 본다
note = `평가한 뒤 CI 가 바뀌었습니다(지금: ${(s.ciState ? CI_STATE[s.ciState]?.[0] : undefined) ?? 'CI 확인 전'}) …`;

// 저장소 이름 세 벌
export const repoName = (path: string): string => path.split('/').pop() ?? path;  // agent/view.ts:66
const repoName = (path: string) => path.split('/').pop() ?? path;                // home/view.ts:43
{x.projectPath.split('/').pop()}#{x.issueNumber}                                   // IssueCard.tsx:162
```

**무슨 일이 생기나**:

- CI 글은 이미 갈라진다.  
  CI 상태 칸(`ciState`)이 비어 있고 체크 하나가 실패한 세션을 연다.  
  PR 탭 CI 줄은 체크 목록을 보고(`checksVerdict`, `view.ts:631-632`) 「CI 실패」를 보인다.  
  같은 탭 관문 안내는 상태 칸만 보므로 「평가한 뒤 CI 가 바뀌었습니다(지금: CI 확인 전)」을 보인다.  
  「통과로 본다」는 기준도 `CI_PASSED`(758) 와 `CI_STATE` 의 색 'ok' 로 두 번 적혀 있다.
- 재시작 판정: 서버가 재시작 때 앞 회차 이벤트를 지우지 않도록 바뀐다고 하자.  
  목록 조회 쪽(`reloadNeed`)만 고치면, 증분 조회 쪽(`incrementalVerdict`)은 여전히 처음부터 다시 읽는다.
- 저장소 이름: 하위 그룹(`group/sub/repo`) 표시 규칙을 바꾸면 세 곳을 모두 찾아야 한다.  
  하나를 빠뜨리면 홈 카드와 에이전트 목록에 같은 저장소가 다른 이름으로 나온다.

**왜 문제인가**: 한쪽만 고치면 결과가 갈라진다.  
오류가 나지 않아 갈라진 것을 알아채기 어렵다.

**고치는 방향**:

- `restarted(shown, fetched)` 하나를 두고 두 함수가 부른다.
- CI 상태 글은 `ciLabel` 하나로 만들고 관문 안내도 그것을 쓴다.  
  `CI_PASSED` 는 `CI_STATE` 에서 뽑는다.
- 홈은 `agent/view.ts` 의 `repoName` 을 가져다 쓴다.

**근거**: `web/.claude/skills/frontend-fundamentals/` 응집도

#### 11. 「읽기」라는 이름의 함수가 선택을 바꾸고 주소와 저장 값을 고친다

- 축: B-예측 가능성
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:307-348`, `:219-267`

**한 줄 요약**: "목록만 새로 받자"고 부른 함수가 사용자가 보던 작업 공간, 대화, 주소, 고른 모델을 바꿀 수 있다.  
`loadOverview` 와 `loadThread` 가 이름과 달리 받기 외의 일을 하기 때문이다.

**지금 코드**: 받은 뒤의 `if` 세 개가 선택/모델/주소를 바꾼다.

```tsx
const loadOverview = async (): Promise<void> => {
  ...
  if (modelRef.current !== '' && !d.models.includes(modelRef.current)) {
    setModel(''); // localStorage 도 지운다
  }
  if (selRef.current !== null && !all.some((w) => w.id === selRef.current)) {
    putSel(null); setThreadsState([]); putConv(emptyConv(null)); setOwnHash('');
  }
  if (selRef.current === null && all.length > 0) {
    ...
    await selectWs(pick.id, ...);   // 대화 목록 조회, 대화 열기, ws.sel 쓰기, 주소 바꾸기
  }
```

**무슨 일이 생기나**: `loadOverview` 는 이 파일에서만 열 곳 넘게 불린다.  
15초 주기(`:407-412`), 확인 답하기 뒤(`:663`), 보내기 뒤(`:575`), 등록 창 저장 뒤(`:1196`) 등이다.  
부르는 쪽은 모두 "목록만 새로 받자"는 뜻이다.  
그런데 조건에 따라 아래 일까지 한다.

- 고른 작업 공간이 없으면 하나를 골라 대화를 열고(`selectWs`), 주소를 바꾼다.
- 고른 모델이 서버 목록에 없으면 모델을 비운다.
- 고른 작업 공간이 목록에서 빠졌으면 선택을 비운다.

`loadThread` 도 같다.  
대화가 없으면 「대화 #N 를 찾을 수 없습니다 - 새 대화로 엽니다.」 토스트를 띄우고 새 대화로 옮긴다(`:241-244`).  
대화가 끝났으면 목록/패널을 다시 읽는다(`:261-266`).  
개발자가 "목록 다시 읽기"를 한 군데 더 넣으면, 사용자가 보던 대화가 바뀌는 일이 생길 수 있다.  
그 원인을 이름으로는 짐작할 수 없다.

**왜 문제인가**: 함수 이름이 하는 일을 다 말하지 않으면, 부르는 쪽이 숨은 결과를 모르고 쓴다.

**고치는 방향**: 받기만 하는 `fetchOverview` 와, 받은 결과로 선택을 맞추는 `reconcileSelection(d)` 를 나눈다.  
처음 그릴 때와 주기 조회처럼 선택을 맞춰야 하는 곳만 둘째를 부른다.  
나머지 호출은 받기만 하게 되어, 부르는 쪽에서 결과를 예상할 수 있다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 12. "선택 해제" 코드가 세 곳에 따로 있고 이미 서로 다르다

- 축: B-응집도
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:284-289`, `:328-335`, `:1204-1209`

**한 줄 요약**: 작업 공간 선택을 비울 때 무엇을 함께 비울지가 세 곳마다 달라, 고른 상태에 칸을 더하면 옛 값이 남는 버그가 생기기 쉽다.  
선택을 비우는 네 줄이 세 벌 있고, 한 벌에만 한 줄이 더 붙어 있다.

**지금 코드**: `:334` 의 `hashRef.current = ''` 가 한 벌에만 있다.

```tsx
// :330-334 (목록에서 사라졌을 때)
putSel(null); setThreadsState([]); putConv(emptyConv(null)); setOwnHash('');
hashRef.current = '';
// :1205-1208 (설정 창에서 해제했을 때)
putSel(null); setThreadsState([]); putConv(emptyConv(null)); setOwnHash('');
```

**무슨 일이 생기나**: 이미 갈라진 곳이 있다.  
`hashRef.current = ''` 는 `:334` 한 곳에만 있다.  
그 줄의 주석은 "아래에서 옛 주소를 보고 「찾을 수 없습니다」를 띄우지 않게(다음 그리기 전이다)"라고 적는다.  
`hashRef` 는 그리는 도중에 주소로 다시 채워지므로(`:113`), 다른 두 곳이 이 줄 없이 맞는지는 그 사이에 화면이 다시 그려지는지에 달려 있다.  
앞으로도 같은 일이 생긴다.

1. 고른 상태에 칸을 하나 더한다(예: 대화별 입력 초안).
2. 세 곳 중 설정 창 쪽(`:1205-1208`)만 빠뜨린다.
3. 사용자가 설정 창에서 작업 공간을 해제하면, 지운 작업 공간의 초안이 화면에 남는다.

**왜 문제인가**: 같은 판단이 여러 곳에 있으면 한쪽만 고쳐 결과가 갈라진다.

**고치는 방향**: `clearSelection()` 하나로 모으고 세 곳에서 부른다.  
`hashRef` 를 비우는 줄이 필요한지도 거기서 한 번만 정한다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 13. 「이슈로 등록」 창이 리서치 화면에 거의 같은 모양으로 하나 더 있다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/RegisterIssue.tsx:12-124`
  - 겹치는 곳(다른 영역): `web/src/screens/research/IssueDialog.tsx:13-116`

**한 줄 요약**: 리서치 화면의 「이슈로 등록」은 빠진 프로젝트로 등록 요청을 보낼 수 있다.  
같은 등록 창을 두 벌 따로 관리해서, 작업 공간 쪽에만 넣은 확인이 리서치 쪽에는 없다.

**지금 코드**: 작업 공간 쪽의 프로젝트 확인과 `busyRef` 가 리서치 쪽에는 없다.

```tsx
// RegisterIssue.tsx:68-73
if (!projects.includes(project)) {
  toast('대상 프로젝트를 골라 주세요.', 'err');
  return;
}
busyRef.current = true;
// research/IssueDialog.tsx:67 — 프로젝트 확인도, busyRef 도 없다
setBusy(true);
```

**무슨 일이 생기나**: 두 창은 제목 확인, 프로젝트 고르기, `api.issues.create` 호출, 토스트, 닫기 순서가 같다.  
그런데 작업 공간 쪽에만 아래 두 확인이 있다.

- 고른 프로젝트가 목록에서 빠지면 첫 프로젝트로 바꾼다(`RegisterIssue.tsx:52-56`).
- 목록에 없는 프로젝트는 보내지 않는다(`:68-71`).

리서치 쪽은 창을 열 때 한 번 `projects[0] ?? ''` 로 고르고 끝이다(`IssueDialog.tsx:45`).  
창을 연 채로 설정에서 그 프로젝트를 빼면, 빠진 프로젝트로 등록 요청이 나간다.  
열 때 프로젝트 목록이 비어 있었으면 빈 글로 요청이 나간다.  
앞으로 등록 규칙(예: 라벨 추가)을 바꿀 때도 두 파일을 함께 고쳐야 한다.

**왜 문제인가**: 같은 일을 하는 코드가 두 곳에 있으면 한쪽 수정이 다른 쪽에 전해지지 않는다.  
지금 이미 동작이 다르다.

**고치는 방향**: 제목/본문 초안만 받는 공용 창(예: `ui/IssueCreateDialog.tsx`)을 하나 둔다.  
두 화면은 초안 만드는 함수(`answerIssue`, `issueDraft`)와 리서치만의 "이미 등록함" 확인만 넘긴다.  
확인 규칙이 한 벌이 되어, 작업 공간 쪽에 넣은 확인이 리서치 쪽에도 그대로 적용된다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 14. 같은 저장 요청을 두 곳에서 만들어, 루틴을 고치면 "기본값 따름" 설정이 사라진다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/AskForm.tsx:127-139`, `web/src/screens/research/Lists.tsx:68-80`,
  `web/src/screens/research/ask-state.ts:181-187`

**한 줄 요약**: 루틴의 시각만 고쳐 저장해도, 설정의 기본 모델을 따르던 루틴이 그때의 모델에 묶인다.  
루틴 저장 요청을 폼과 목록이 따로 만들고, 둘이 모델/노력/검증의 "비움"을 다르게 다루기 때문이다.

**지금 코드**: 목록은 빈 값을 비운 채로 보내고, 폼은 늘 채워 보낸다.

```tsx
// Lists.tsx — 켜기/끄기: 비어 있으면 비운 채로 보낸다
model: r.model ?? '',
effort: r.effort ?? '',
...(r.verify === null ? {} : { verify: r.verify }),
// AskForm.tsx — 수정 저장: 폼에 보이는 값을 늘 채워 보낸다
model: ask.model,
effort: ask.effort,
verify: ask.verify,
// ask-state.ts — 수정할 때 비어 있으면 폼의 지금 값을 그대로 둔다
if (r.model) { setModel(r.model); }
setVerify(r.verify === null ? o?.defaultVerify !== false : r.verify);
```

**무슨 일이 생기나**:

1. 모델/검증을 비워 둔(설정의 기본값을 따르는) 루틴이 있다.
2. 사용자가 루틴 이름을 눌러 수정하고, 시각만 바꿔 「루틴 저장」을 누른다.
3. 폼의 모델 칸에는 설정의 기본 모델이 들어 있다(`ask-state.ts:96`).  
   모델 선택지에는 "기본값 따름"이 없다(`AskForm.tsx:184-191`).
4. 폼은 화면에 보이던 모델/노력/검증 값을 채워 보낸다.  
   서버(`routine/routine.ts:143-160`)는 빈 글만 null 로 바꾸므로, 그 값을 고정값으로 저장한다.
5. 나중에 설정에서 기본 모델을 바꿔도 이 루틴은 옛 모델로 돈다.  
   화면에는 아무 표시가 없다.

켜기/끄기 버튼으로 저장하면 비움이 그대로 남는다.  
어느 버튼으로 저장했느냐에 따라 결과가 갈린다.

**왜 문제인가**: 함께 바뀌어야 하는 코드(저장 요청의 모양)가 두 파일에 흩어져 있다.  
한쪽만 고치면 다른 쪽이 어긋난다.  
`api.routines.save` 의 인자도 `Record<string, …>` 라 타입 검사가 차이를 잡지 못한다.

**고치는 방향**: `view.ts` 에 `routineForm(…)` 하나를 두고 두 곳이 쓴다.  
폼은 "기본값 따름"을 고를 수 있게 하거나, 루틴의 원래 값이 null 이고 사용자가 바꾸지 않았으면 비워 보낸다.  
`api.routines.save` 의 인자는 서버 입력 모양으로 타입을 정한다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 15. 상태 이름/색/「확인 대기」 판정표가 여러 파일에 복사돼 있고 이미 글이 갈라졌다

- 축: B-응집도(같은 규칙을 한 곳에)
- 심각도: Warning
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/home/Home.tsx:22-26`, `web/src/screens/Messenger.tsx:16`,
  `web/src/screens/home/IssueCard.tsx:34`, `web/src/screens/home/view.ts:40`,
  `web/src/screens/home/view.ts:43`

**한 줄 요약**: 같은 리서치 결과의 검증 배지가 홈에서는 「검증 실패」, 리서치 탭에서는 「검증 실패(미수정)」로 이미 다르게 나온다.  
같은 뜻의 표가 4~5곳에 손으로 복사돼 있어, 한 곳만 고치면 화면마다 다른 글이 나오기 때문이다.

**지금 코드**: 홈의 표들이 리서치/에이전트 화면에 이미 있는 표의 사본이다.

```tsx
// home/Home.tsx:23-26
const R_KOR = { NEW: '대기열', RUNNING: '조사 중', DONE: '완료', FAILED: '실패', ABORTED: '중단' };
const R_CLS = { NEW: 'wait', RUNNING: 'run', DONE: 'ok', FAILED: 'err', ABORTED: 'err' };
const R_VERIFY = { PASS: '검증 통과', FIXED: '검증 후 수정', FAIL: '검증 실패', SKIPPED: '검증 생략' };
// home/IssueCard.tsx:34 와 home/view.ts:40 — 글자 하나 다르지 않은 같은 함수
const isWait = (s: IssueSessionView) => s.state === 'DESIGN_WAIT' || s.state === 'REVIEW_WAIT' || s.state === 'MERGE_WAIT';
```

**무슨 일이 생기나**:

- 리서치 결과의 검증 배지가 홈과 리서치 탭에서 이미 다르게 나온다.  
  홈은 「검증 후 수정」, 「검증 실패」이고, 리서치 탭(`research/view.ts:14-19`)은 「검증 후 수정됨」, 「검증 실패(미수정)」다.  
  사용자는 같은 결과를 두 화면에서 다른 말로 본다.
- 「확인 대기」 상태를 판정하는 같은 식이 네 곳에 있다: `home/IssueCard.tsx:34`, `home/view.ts:40`,
  `agent/view.ts:65`(`isWaiting`), `lib/format.ts:98`.  
  나중에 확인 대기 상태가 하나 늘면(예: 새 승인 단계) 네 곳을 모두 고쳐야 한다.  
  한 곳을 빠뜨리는 순간 홈 숫자 칸은 「확인 대기 0」인데 에이전트 탭은 대기로 보이는 식으로 갈라진다.
- 연동 배지표(`ok/warn/down` -> 색/글)는 `Home.tsx:22`, `Messenger.tsx:16`, `settings/PortsCard.tsx:14` 세 곳에
  있다.
- 저장소 이름 자르기 `repoName` 은 `home/view.ts:43` 과 `agent/view.ts:66` 에 따로 있고, `IssueCard.tsx:162` 는 같은
  일을 그 자리에서 또 한다.

**왜 문제인가**: 같은 판단이 여러 곳에 있으면 고칠 때 모두 찾아 고쳐야 한다.  
이미 한 번 갈라진 흔적(검증 배지 글)이 있어, 앞으로도 갈라질 가능성이 높다.

**고치는 방향**: 리서치 상태표는 `research/view.ts` 의 `STATE_KO`/`STATE_CLS`/`VERIFY` 를 가져다 쓴다.  
`isWait` 두 개는 지우고 `agent/view.ts` 의 `isWaiting` 하나를 쓴다(`format.ts:98` 도 그것을 부르게).  
연동 배지표와 `repoName` 도 한 파일(예: `lib/format.ts`)에 두고 가져다 쓴다.  
그러면 각 표가 한 벌씩만 남아, 글을 고칠 때 한 곳만 고치면 된다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 16. 숫자 칸의 허용 범위가 코드/안내 글/서버에 따로 적혀 있다

- 축: B-응집도(같은 값을 한 곳에)
- 심각도: Warning
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/settings/AutomationCard.tsx:134-138`,
  `web/src/screens/settings/AutomationCard.tsx:259`,
  `web/src/screens/settings/AutomationCard.tsx:271`,
  `web/src/screens/settings/AutomationCard.tsx:292`, `web/src/screens/settings/auto-merge.ts:29-33`,
  `web/src/screens/settings/AutoMerge.tsx:226`, `web/src/screens/settings/AutoMerge.tsx:238`,
  `web/src/screens/settings/AutoMerge.tsx:250`

**한 줄 요약**: 서버에서 「CI 대기 상한」을 늘려도, 화면이 새 값을 거부하거나 안내 글이 틀린 숫자를 보인다.  
「5~1440분」 같은 범위 하나가 화면 세 곳과 서버 한 곳에 따로 적혀 있기 때문이다.

**지금 코드**: 같은 `5`, `1440` 이 검사, 오류 글, 안내 글에 세 번 나온다.

```tsx
// AutomationCard.tsx:134-138 — 범위 숫자와 오류 글이 코드 안에 박혀 있다
const t = rangeValue(timeout, 5, 1440);
const f = rangeValue(fixMax, 0, 10);
const rv = rangeValue(reviewMax, 0, 5);
toast(t === null ? 'CI 대기 상한은 5~1440분입니다.' : f === null ? 'CI 수정 반복 상한은 0~10회입니다.' : ...);
// AutomationCard.tsx:259 — 안내 글에 같은 숫자가 또
<span className="hint">분(5~1440) · CI 가 이만큼 끝나지 않으면 병합 대기로</span>
```

**무슨 일이 생기나**:

1. 서버(`server/src/issue/automation.ts:38` 의 `CI_TIMEOUT_MIN = { def: 60, min: 5, max: 1440 }`)에서 상한을 2880 으로 늘린다.
2. 화면의 검사 숫자를 고치지 않으면, 사용자가 2000 을 넣어도 화면이 「CI 대기 상한은 5~1440분입니다.」라며 보내지 않는다.
3. 검사 숫자만 고치고 안내 글을 빠뜨리면, 안내는 1440 이라는데 2000 이 저장되는 화면이 된다.

같은 카드 안에서도 자동 병합 쪽은 범위를 `AUTO_MERGE_RANGES` 표 하나로 모았다(`auto-merge.ts:29-33`).  
위쪽 세 숫자는 표 없이 흩어져 있어, 한 화면에 방식이 둘이다.

**왜 문제인가**: 한 값이 네 곳에 있으면 고칠 때 빠뜨리기 쉽다.  
안내 글과 실제 검사가 다르면 사용자는 어느 쪽이 맞는지 알 수 없다.

**고치는 방향**: 위쪽 세 숫자(`ciTimeoutMin`, `ciFixMax`, `reviewFixMax`)도 `AUTO_MERGE_RANGES` 와 같은 표에 넣는다.  
검사, 오류 글, 안내 글(`분(${min}~${max})`)을 모두 그 표에서 만든다.  
더 나아가 서버가 `GET /api/issue-automation` 응답에 범위를 함께 실어 주면 화면이 숫자를 들 필요가 없다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 17. 스킬 본문 길이 기준과 「PR 리뷰 규칙」 단계 규칙을 화면이 서버와 따로 들고 있다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/SkillsCard.tsx:26`, `:27`, `:177`, `:224`, `:260`, `:274-276` (서버
  정본: `server/src/skill/skill.ts:20`, `:26`, `server/src/skill/skill-service.ts:11`)

**한 줄 요약**: 서버의 스킬 길이 기준만 바꾸면, 화면이 틀린 안내를 보여 사용자가 멀쩡한 스킬 본문을 줄이게 된다.  
「1,500자를 넘으면 파일 참조」와 「review 단계는 고른 스킬만」이라는 서버 규칙을 화면이 숫자와 글로 따로 베껴 두었기 때문이다.

**지금 코드**: `PICK_ONLY`, `INLINE_MAX`, 「6,000자」가 서버의 `REVIEW_STAGE`, `INLINE_MAX`, `REVIEW_RULES_MAX` 사본이다.

```tsx
const PICK_ONLY: ReadonlySet<string> = new Set(['review']);
const INLINE_MAX = 1500;
...
{x.chars.toLocaleString()}자{x.chars > INLINE_MAX ? ' · 파일 참조' : ''}
...
? ' 「PR 리뷰 규칙」 단계를 켠 스킬은 ... (여럿이면 이어 붙여 6,000자까지).'
```

**무슨 일이 생기나**:

1. 누가 서버의 `INLINE_MAX`(`skill.ts:26`)를 2,000 으로 올린다.
2. 서버는 1,800자 스킬을 프롬프트에 그대로 싣는다.
3. 화면 목록은 그 스킬에 「파일 참조」를 붙이고, 폼은 「길어서 파일 참조로 실립니다」라고 안내한다(`SkillsCard.tsx:177`, `:260`).
4. 사용자는 틀린 안내를 보고 본문을 1,500자 아래로 줄인다.

6,000자 상한 문구(`:275`)도 서버의 `REVIEW_RULES_MAX`(`skill-service.ts:11`)만 바꾸면 같은 식으로 틀린다.

**왜 문제인가**: 같은 판단이 두 곳에 있으면 한쪽만 고쳤을 때 결과가 갈라진다.  
서버는 이미 `SkillList.stages` 로 단계 목록을 내려 주듯, 판단 결과도 내려 줄 수 있다.  
화면은 받은 값을 보여 주기만 하면 된다.

**고치는 방향**: 서버 응답에 판단 결과를 싣는다.  
예: `SkillView` 에 `inline: boolean`, `SkillList` 에 `inlineMax`, `pickOnlyStages`, `reviewRulesMax` 를
더하고 `server/src/api/settings.ts` 타입에 적는다.  
화면의 `INLINE_MAX`, `PICK_ONLY`, 「6,000자」 글자를 지운다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`
#### 18. "확인 대기 상태인가" 판단이 세 파일에 따로 있다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/format.ts:98`, `web/src/screens/agent/view.ts:65`,
  `web/src/screens/home/view.ts:40`

**한 줄 요약**: 확인 대기 상태가 하나 늘면, 같은 세션을 어떤 화면은 "대기"로 보이고 어떤 화면은 놓친다.  
대기 상태 목록(설계/리뷰/병합 확인)을 화면 코드 여러 곳에 손으로 적었기 때문이다.

**지금 코드**: 세 곳 모두 같은 세 상태를 `||` 로 이어 비교한다.

```ts
// format.ts:98
if (st === 'DESIGN_WAIT' || st === 'REVIEW_WAIT' || st === 'MERGE_WAIT') {
  return 'wait';
}
// screens/agent/view.ts:65
export const isWaiting = (st) => st === 'DESIGN_WAIT' || st === 'REVIEW_WAIT' || st === 'MERGE_WAIT';
// screens/home/view.ts:40
const isWait = (s) => s.state === 'DESIGN_WAIT' || s.state === 'REVIEW_WAIT' || s.state === 'MERGE_WAIT';
```

**무슨 일이 생기나**: 목록은 이미 화면에만 네 벌이다.  
위 세 곳 말고 `web/src/screens/home/IssueCard.tsx:34` 에도 같은 `isWait` 가 있다.  
서버는 같은 목록을 `server/src/issue/session.ts:52` 의 `WAITING` 한 곳에 두고,
세션 응답마다 `waiting` 값으로 실어 보낸다(`server/src/issue/session-store.ts:41`).  
화면은 이 값을 읽지 않는다.

1. 서버에 새 확인 단계(예: 배포 확인 대기 `DEPLOY_WAIT`)를 더하고 `WAITING` 에 넣는다.  
   화면은 `format.ts` 만 고친다.
2. 그 세션의 상태 칩은 `stateClass` 가 `'wait'` 를 돌려 노란 "대기"로 보인다.
3. 에이전트 화면의 확인 카드는 `isWaiting` 이 거짓이라 「진행」 버튼과 피드백 입력칸을 그리지 않는다(`Detail.tsx:604`, `:619`).
4. 홈의 「확인 대기」 숫자와 알림 목록(`home/view.ts:63`, `:157`)에서도 빠진다.  
   홈 이슈 카드도 대기 모양이 아니다.
5. 사용자는 노란 칩을 보고도 누를 버튼이 없다.  
   서버는 답을 기다리며 멈춰 있다.

대기 상태를 바꿀 때만 생기는 일이다.  
지금 네 벌은 내용이 같아 사용자가 겪는 문제는 없다.

**왜 문제인가**: 같은 규칙이 여러 벌이면 고칠 때 하나를 빠뜨리기 쉽다.  
상태를 글자로 비교하므로, 빠뜨려도 타입 검사나 빌드에서 오류가 나지 않는다.

**고치는 방향**: `format.ts` 에 `isWaitState(st)` 하나를 두고 `stateClass` 와 두 화면이 모두 이것을 부른다.  
`home/IssueCard.tsx:34` 까지 고칠 곳은 네 군데다.  
세션 객체가 있는 곳은 서버가 보낸 `s.waiting` 을 그대로 써도 된다.  
그러면 판단의 기준이 서버 한 곳으로 줄어든다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 19. "없는 대화면 null" 처리를 같은 모양으로 세 번 적었다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/api.ts:139-148`, `web/src/lib/api.ts:176-185`, `web/src/lib/api.ts:281-290`

**한 줄 요약**: 서버가 "없는 대화"를 알리는 방식이 바뀌면, 고치다 빠뜨린 화면은 지워진 대화를 붙든 채 안내 없이 멈춘다.  
404 를 null 로 바꾸는 같은 try/catch 가 리서치, 작업 공간, 플랫폼 관리에 따로 있기 때문이다.

**지금 코드**: 아래는 리서치(`api.ts:139-148`)다.  
작업 공간(`:176-185`)과 플랫폼 관리(`:281-290`)도 주소만 다르고 같다.

```ts
thread: async (id, afterId, limit) => {
  try {
    return await getJson<ResearchThread>(`/api/research/${id}?afterId=${afterId}&limit=${limit}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      return null;
    }
    throw e;
  }
},
```

**무슨 일이 생기나**: "없음"을 알리는 방식은 이미 두 갈래다.  
같은 파일의 `agentEvent`(`api.ts:133`)는 404 가 아니라 본문 `null` 로 "없음"을 받는다(`server/src/http/issue-routes.ts:84`).  
서버가 지운 대화에 410 을 답하도록 바뀌었고, `api.ts` 에서 작업 공간 쪽만 고치는 것을 빠뜨렸다고 하자.

1. 사용자가 작업 공간 탭에서 대화를 열어 둔 사이 그 대화가 지워진다.
2. 다음 조회에서 `workspace.thread` 가 410 을 오류로 던진다.
3. `Workspace.tsx:233` 은 이것을 연결 실패로 보고 `undefined` 로 바꾼 뒤 조용히 돌아간다.
4. 원래라면 null 을 받아 「대화 #<id> 를 찾을 수 없습니다 — 새 대화로 엽니다.」를 띄우고 새 대화로 옮긴다(`Workspace.tsx:241-244`).  
   이 안내가 뜨지 않고, 화면은 지워진 대화를 붙든 채 조회를 되풀이한다.

지금은 세 곳이 같아 문제가 없다.  
리서치와 플랫폼 관리는 조회 오류와 null 을 어차피 같게 다뤄, 빠뜨려도 차이가 드러나지 않는다.

**왜 문제인가**: 같은 판단을 한 곳에 모아야 한쪽만 고쳐 결과가 갈라지는 일이 없다.  
지금은 세 벌 가운데 어느 것이 빠졌는지에 따라 증상이 다르다.

**고치는 방향**: `getJsonOrNull<T>(url)` 하나를 만들고 세 함수는 그것을 부른다.  
세 함수의 본문이 한 줄씩으로 줄고, "없음" 판단을 고칠 곳은 이 함수 하나가 된다.

```ts
async function getJsonOrNull<T>(url: string): Promise<T | null> {
  try { return await getJson<T>(url); }
  catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
}
```

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 20. 변경 신호 구독과 "뒤에서 실행" 코드가 여러 벌이다

- 축: B-응집도
- 심각도: Warning
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/changes.ts:75-96`, `web/src/lib/changes.ts:112-135`(구독 두 벌),
  `web/src/lib/awake.tsx:50-52`, `web/src/lib/changes.ts:57-59`, `web/src/lib/changes.ts:79-81`,
  `web/src/lib/changes.ts:108-110`(뒤에서 실행 네 벌)

**한 줄 요약**: 신호 받는 길을 바꿀 때 한 벌을 빠뜨리면, 다른 창에서 대상 프로젝트를 바꿔도 화면이 옛 목록을 보인다.  
`useRefresh` 와 `useOnChange` 가 같은 구독 코드를 각자 들고, 함수를 뒤에서 부르는 코드도 네 번 반복하기 때문이다.

**지금 코드**: 신호를 받는 부분이 84-95줄과 123-134줄에 글자까지 같다.

```ts
// changes.ts:84-95 와 changes.ts:123-134 가 같다
const onStorage = (e: StorageEvent) => {
  if (e.key === CHANGE_KEY) {
    hit(kindOf(e.newValue));
  }
};
const onLocal: Listener = (k) => hit(k);
window.addEventListener('storage', onStorage);
local.add(onLocal);
```

**무슨 일이 생기나**: 두 벌 중 하나는 이미 쓰이지 않는다.  
`web/src` 에서 `useOnChange` 를 부르는 화면은 하나도 없다.  
대상 프로젝트를 다시 읽는 네 화면은 모두 `useRefresh` 를 쓴다(`Agent.tsx:323`, `Research.tsx:216`, `Workspace.tsx:400`,
`ProjectsCard.tsx:38`).  
그런데 설계 문서는 `useOnChange` 로 받으라고 적었다(`.claude/rules/web.md:140`).

1. 누군가 문서를 따라 `changed()` 와 `useOnChange` 만 보고, 다른 창에 알리는 길을 `storage` 이벤트에서 다른 방식으로 바꾼다.
2. 실제로 쓰이는 `useRefresh` 는 여전히 `storage` 이벤트를 듣는다.
3. 창 A 의 설정 탭에서 대상 프로젝트를 더한다.
4. 나란히 띄운 창 B 의 에이전트, 리서치, 작업 공간 화면은 신호를 받지 못해 옛 목록을 보인다.

창을 오가며 쓰면 다시 보일 때 한 번 읽으므로(`useOnShow`) 이 차이가 가려진다.  
두 창을 나란히 띄워 둘 때 드러난다.  
뒤에서 실행하는 코드도 네 벌이라, 지적 65 의 에러 처리를 고칠 때 네 곳을 모두 찾아야 한다.

**왜 문제인가**: 같은 일을 하는 코드가 여러 벌이면 수정이 한 벌에만 들어가기 쉽다.  
고친 벌이 쓰이지 않는 쪽이면 화면에서 바로 드러나지도 않는다.

**고치는 방향**: `subscribeChange(fn)` 함수 하나가 `storage` 와 같은 문서 알림을 함께 걸고 해제 함수를 돌려주게 한다.  
뒤에서 실행은 `runQuiet(fn)` 하나로 모은다.  
부르는 곳이 없는 `useOnChange` 는 지우거나 `subscribeChange` 위에 다시 세운다.  
고칠 파일은 `changes.ts` 와 `awake.tsx` 둘이다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 21. 세션을 바꿀 때 애니메이션 클래스를 React 몰래 DOM 에 붙였다 뗀다

- 축: C-DOM 직접 제어
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:190`, `Agent.tsx:202`, `Agent.tsx:234-238`,
  `Agent.tsx:251-261`

**한 줄 요약**: 세션을 고르다 클래스 떼기를 빠뜨린 경로를 타면, 본문이 흐린 채 눌리지도 않게 멈춘다.  
애니메이션 클래스를 React 가 아닌 코드가 화면 요소에 직접 붙였다 떼서, React 의 값만 보고는 지금 상태를 알 수 없기 때문이다.

**지금 코드**: 붙이는 곳(`selectSession`), 떼는 곳 두 군데(조회 실패, 없는 세션), 다시 붙이는 effect 가 따로 있다.

```tsx
el.classList.remove('swap-in');
el.classList.add('swap-out');                 // selectSession
...
detailRef.current?.classList.remove('swap-out'); // loadDetail 실패/없는 세션
...
useLayoutEffect(() => {
  el.classList.remove('swap-out', 'swap-in');
  el.style.setProperty('--dy', swapDir.current < 0 ? '-12px' : '12px');
  void el.offsetWidth;
  el.classList.add('swap-in');
  swapDir.current = 0;
}, [swapN]);
```

**무슨 일이 생기나**: `swap-out` 은 `opacity: .45; pointer-events: none` 이다(`web/src/styles/ui.css:286`).  
붙어 있는 동안 본문은 흐리고 클릭을 받지 않는다.

1. 사용자가 왼쪽 목록에서 다른 세션을 누른다.  
   237줄이 본문에 `swap-out` 을 붙인다.
2. 조회 결과에 따라 세 길 중 하나가 이 클래스를 뗀다.  
   실패면 190줄, 없는 세션이면 202줄, 성공이면 256줄의 effect 다.
3. 누가 `loadDetail` 에 새 실패 경로(예: 권한 오류)를 더하며 떼기를 빠뜨린다.
4. 그 경로를 타면 본문은 흐린 채 멈추고 버튼도 눌리지 않는다.  
   다른 세션을 골라 읽기에 성공해야 풀린다.

이때 React 개발 도구로 봐도 state 에는 흔적이 없다.  
`swapDir` 는 ref(값을 기억하지만 바뀌어도 화면을 다시 그리지 않는 칸)이고, 클래스는 화면 요소에만 있기 때문이다.  
또 `<div className="detail">`(534줄)을 React 가 다른 className 으로 다시 그리면, 붙여 둔 클래스가 소리 없이 사라진다.  
지금 코드에서 클래스가 남는 경로는 찾지 못했다.

**왜 문제인가**: React 는 "state 가 화면을 정한다"는 전제로 돈다.  
DOM(브라우저가 실제로 그린 화면 요소)을 바깥에서 바꾸면 화면을 정하는 곳이 둘이 된다.  
같은 장치가 리서치 화면에 그대로 복사돼 있어, 고칠 때 두 곳을 맞춰야 한다.

**고치는 방향**: 바꾸기 상태를 state 하나로 든다(`const [swap, setSwap] = useState<'out' | 'in' | null>(null)`).  
className 의 `swap-out`/`swap-in` 은 이 state 로 붙이고, `--dy` 는 `style` prop 으로 그린다.  
같은 애니메이션을 다시 틀 때는 강제 재계산 대신 안쪽 요소에 `key={swapN}` 을 줘 새로 만든다.  
그러면 떼기를 빠뜨릴 곳이 없어지고, 지금 상태가 개발 도구에 보인다.

같은 방식이 다른 영역에도 있다: `web/src/screens/research/Research.tsx:107`, `Research.tsx:149-150`,
`Research.tsx:164-167`.

**근거**:
https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs

#### 22. Diff 탭이 React 를 거치지 않고 화면 요소를 직접 바꾼다

- 축: C-DOM 직접 제어
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/Diff.tsx:194-210`, `Diff.tsx:215-219`, `Diff.tsx:221-238`
- 문서가 의도로 적음(`.claude/rules/web.md:783`, `.claude/rules/web.md:787-788`)

**한 줄 요약**: 파일 숨기는 방식만 바꿔도 「모두 펼치기」가 검색으로 숨긴 파일까지 펼친다.  
줄 넣기, 펼침 여부, 숨김 여부를 React 가 아니라 화면 요소에서 직접 읽고 쓰기 때문이다.

**지금 코드**: 203, 209줄이 줄을 직접 넣고, 223줄이 숨김 여부를 style 에서 읽고, 224줄이 React 가 그린 `open` 을 덮어쓴다.

```tsx
el.dataset.done = '1';
body.innerHTML = fileBodyHtml(f, r.rows, r.big);
...
box.current?.querySelectorAll<HTMLDetailsElement>('details.df').forEach((el) => {
  if (el.style.display !== 'none') {   // 거르기 결과를 화면 요소의 style 에서 읽는다
    el.open = open;                    // React 가 open={autoOpen} 으로 그린 값을 덮어쓴다
```

**무슨 일이 생기나**:

- 「모두 펼치기」는 거르기에 걸렸는지를 `style.display` 글자로 판단한다.  
  같은 화면에 숨기는 방식이 이미 두 가지다.  
  파일 목록은 `style={{ display: 'none' }}`(316줄)이고, 트리는 `hidden` 속성(353줄)이다.

  1. 누가 목록의 숨김을 트리처럼 `hidden` 으로 맞춘다.
  2. 파일이 많은 diff 에서 검색칸에 글을 넣어 몇 개만 남긴다.
  3. 「모두 펼치기」를 누른다.  
     `style.display` 는 빈 글자라 223줄 조건을 통과한다.
  4. 숨은 파일까지 모두 펼치고 줄을 그린다.  
     검색을 지우면 그 파일들이 펼쳐진 채로 나온다.

- `<details>` 의 `open` 은 React 가 `open={autoOpen}`(316줄)으로 그린 값인데 224줄과 234줄이 손으로 바꾼다.  
  지금은 한 diff 안에서 `autoOpen` 이 바뀌지 않아 괜찮다.  
  이 값이 다시 그리는 사이에 바뀌게 고치면, React 가 새 값을 써 넣으며 사용자가 펼친 파일을 도로 접는다.
- 자동 펼침은 `useEffect`(그린 뒤에 도는 코드, 215-219줄)에서 줄을 넣는다.  
  그래서 400줄 이하 diff 는 브라우저가 빈 상자를 먼저 한 번 그린 뒤 줄이 들어온다.

지금은 숨김 방식이 그대로라 「모두 펼치기」는 맞게 돈다.

**왜 문제인가**: React 는 자기가 그린 값만 기억한다.  
직접 바꾼 값은 React 가 모르므로 다음 그리기 때 덮이거나, 반대로 React 가 바꾼 값을 직접 읽는 코드가 놓친다.  
「왜 이 파일이 펼쳐졌나」를 코드 한 곳에서 따라갈 수 없다.

**고치는 방향**: 큰 diff 성능을 위해 줄을 늦게 그리는 설계는 둔다.  
다만 판단은 React 쪽 값으로 한다.

- 「모두 펼치기」는 `style.display` 대신 같은 판단 함수 `fileMatches(files[i], q)` 로 고른다.  
  이 판단은 이미 `visible(i)`(258줄)로 있다.
- 펼친 파일은 `Set<number>` state(React 가 기억하고, 바뀌면 다시 그리는 값)로 들고 `open={opened.has(i)}` 로 그린다.
- 줄 본문은 펼친 파일만 `<FileBody>` 컴포넌트가 `dangerouslySetInnerHTML={{ __html: fileBodyHtml(...) }}` 로 그리고,
  `useMemo` 로 한 번만 만든다.  
  그러면 `innerHTML`, `dataset.done`, `querySelector` 가 모두 빠진다.
- 직접 넣기를 남긴다면 자동 펼침은 `useLayoutEffect`(화면에 그리기 전에 도는 effect)로 옮겨 빈 상자 깜빡임을 없앤다.

**근거**:
https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs

#### 23. 「이 부분 물어보기」 버튼의 위치를 React 밖에서 style 에 직접 써 넣는다

- 축: C-DOM 직접 제어
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/SelAsk.tsx:97-104`

**한 줄 요약**: 나중에 이 버튼의 위치를 JSX 쪽에서도 다루면, 버튼이 긁은 글과 동떨어진 곳에 뜰 수 있다.  
버튼 위치를 state 로 두지 않고 화면 요소의 style 을 직접 바꿔서, 어긋나도 React 쪽 값으로는 원인을 찾을 수 없기 때문이다.

**지금 코드**: 102-103줄이 `b.style.left`, `b.style.top` 을 직접 쓴다.  
버튼의 JSX(117줄부터)에는 `style` 이 없다.

```tsx
useLayoutEffect(() => {
  const b = btn.current;
  if (b === null || rect === null) {
    return;
  }
  b.style.left = `${Math.max(8, Math.min(rect.right - 60, window.innerWidth - b.offsetWidth - 12))}px`;
  b.style.top = `${rect.bottom + 8 + b.offsetHeight > window.innerHeight ? ... : rect.bottom + 8}px`;
}, [rect]);
```

**무슨 일이 생기나**:

1. 작업 공간의 파일 보기에서 글을 긁는다.  
   72줄이 긁은 자리를 `rect` state 로 둔다.
2. 버튼이 보이고, layout effect(화면에 보이기 전에 도는 effect)가 버튼 크기를 재서 `left`, `top` 을 써 넣는다.
3. 누가 JSX 의 `style` 로 버튼의 기본 자리(`left`, `top`)를 주기 시작한다.
4. 이제 React 와 effect 가 같은 속성을 쓴다.  
   React 는 자기가 마지막에 쓴 값과 달라질 때만 다시 쓰므로, 어느 값이 남을지는 그리는 순서에 달린다.
5. 버튼이 엉뚱한 곳에 떠도 개발 도구의 컴포넌트 상태에는 위치 값이 없어 원인을 찾기 어렵다.

버튼이 숨었다가 다시 뜰 때는 앞의 `left/top` 이 남아 있다가 새 값으로 덮인다.  
effect 가 화면에 보이기 전에 돌아 사용자 눈에는 보이지 않는다.  
지금은 버튼이 맞는 자리에 뜬다.

**왜 문제인가**: React 는 자기가 그린 내용만 기억한다.  
밖에서 DOM(브라우저가 그리는 화면 요소)을 바꾸면 React 가 모르는 값이 생기고, 두 쪽이 같은 속성을 만지면 마지막에 쓴 쪽이 이긴다.

**고치는 방향**: 버튼 크기를 재는 일만 layout effect 에 두고, 계산한 위치를 state 로 들고 JSX 의 `style` 로 그린다.  
위치를 정하는 곳이 한 곳이 되고, 개발 도구에서 `pos` 값을 볼 수 있다.

```tsx
const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
useLayoutEffect(() => { /* offsetWidth/Height 를 재서 */ setPos({ left, top }); }, [rect]);
<button style={pos ?? undefined} hidden={rect === null} ... />
```

**근거**:
https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs

#### 24. 구획을 숨길 때 열린 창을 문서 검색으로 찾아 닫는다 (셸에도 같은 코드)

- 축: C-React 밖 DOM 제어
- 심각도: Warning
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/Settings.tsx:92-96` (같은 코드: `web/src/shell/Shell.tsx:59-63`)
- 문서가 의도로 적음(`.claude/rules/web.md:466`, `:170`)

**한 줄 요약**: 새 창을 만들며 닫힘 연결 하나를 빠뜨리면, 설정 구획을 오간 뒤 그 창을 여는 버튼이 더는 듣지 않는다.  
창(dialog)을 여닫는 값은 각 카드가 들고 있는데, 구획을 숨길 때만 바깥에서 DOM 을 뒤져 강제로 닫기 때문이다.

**지금 코드**: 94줄이 구획 안의 열린 창을 모두 찾아 닫는다.  
창을 연 카드는 이 일을 모른다.

```tsx
useEffect(() => {
  if (!shown) {
    box.current?.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
  }
}, [shown]);
```

**무슨 일이 생기나**: 지금 설정의 두 창은 맞게 돈다.  
`RepoDialog` 는 `onClose={cancel}`(`RepoDialog.tsx:195`), `BundleDialog` 는 `onClose={onClose}`(`SystemCard.tsx:287`)로
닫힘 소식을 받는다.  
그래서 카드의 값(`picking`, `bundle`)이 되돌아간다.

1. 누가 설정 카드에 새 창을 더한다.  
   `RepoDialog` 처럼 `open` 값이 바뀔 때만 여닫게 만들고, `onClose` 연결을 빠뜨린다.
2. 사용자가 창을 연 채 다른 구획으로 옮긴다.  
   `SectionBox` 가 창을 닫는다.
3. 카드의 「열림」 값은 `true` 로 남는다.
4. 돌아와서 같은 버튼을 누른다.  
   값이 이미 `true` 라 다시 그리지 않고, 여는 effect(`RepoDialog.tsx:98-112` 의 `[open]`)도 돌지 않는다.
5. 창이 열리지 않는다.  
   화면 코드만 읽어서는 누가 창을 닫았는지 찾기 어렵다.

창을 여는 방식은 이미 두 갈래다.  
설정의 두 창은 「열림」 값과 `onClose` 를 쓴다.  
`screens/agent/NewIssue.tsx:86` 과 `screens/workspace/WorkspaceDialog.tsx:178` 은 여는 신호만 받고 `onClose` 가 없다.  
새 창을 어느 쪽을 본떠 만드느냐에 따라 위 버그가 생기기도 한다.  
또 셸(`Shell.tsx`)에 같은 코드가 한 벌 더 있어 고칠 곳이 둘이다.

**왜 문제인가**: React 는 state(화면에 보이는 값을 React 가 기억하는 칸, 바뀌면 화면을 다시 그린다)를 보고 화면을 그린다.  
바깥에서 DOM 을 직접 바꾸면 state 와 실제 화면이 어긋날 수 있다.  
effect(그린 뒤에 실행되는 코드)가 다른 컴포넌트의 창을 닫는 숨은 부수 효과도 된다.

**고치는 방향**: 두 곳의 코드를 공용 hook 하나(예: `useCloseDialogsWhenHidden(ref, shown)`)로 모은다.  
더 나아가려면 창을 연 카드가 `useAsleep()` 으로 「가려짐」을 알고 자기 state(`bundle`, `picking`)를 닫게 한다.  
그러면 창을 닫는 곳과 「열림」 값을 바꾸는 곳이 같아진다.

**근거**:
https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs

#### 25. 선택 상자, 목록 폭, 화면 숨기기가 React 밖에서 화면 요소를 직접 바꾼다

- 축: C-React 밖 DOM 제어
- 심각도: Warning
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치:
  - `web/src/ui/select-popup.ts:22-23`, `:33-68`, `:80-82`, `:118-129` - 「문서가 의도로
    적음(`.claude/rules/web.md:130-134`)」
  - `web/src/ui/SplitBody.tsx:40`, `:72-73`, `:81-82` - 「문서가 의도로 적음(`.claude/rules/web.md:158-161`)」
  - `web/src/shell/Shell.tsx:61` - 「문서가 의도로 적음(`.claude/rules/web.md:170-173`)」

**한 줄 요약**: 선택 상자, 사이드바 폭, 화면 숨기기에서 문제가 생겨도 React 개발 도구로는 원인을 찾을 수 없다.  
화면 요소를 React 를 거치지 않고 코드가 직접 만들고, 지우고, 값을 바꾸기 때문이다.

**지금 코드**: 선택 상자 목록을 직접 만들고, 사이드바 폭과 `body` 클래스를 직접 바꾸고, 셸이 창을 직접 닫는다.

```ts
// select-popup.ts
const el = document.createElement('div');
...
sel.selectedIndex = o.index;
sel.dispatchEvent(new Event('change', { bubbles: true }));
// SplitBody.tsx
body.current?.style.setProperty('--side-w', `${cur.current}px`);
document.body.classList.add('resizing');
// Shell.tsx
box.current?.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
```

**무슨 일이 생기나**: 지금은 동작한다.  
설계 문서도 세 방식을 의도로 적었다.  
다음 수정에서 생길 수 있는 일은 아래와 같다.

- 선택 상자: 고르면 `selectedIndex` 를 바꾼 뒤 가짜 `input`, `change` 이벤트를 보내 React 의 onChange 를 부른다(80-82줄).  
  onChange 가 state 를 바꾸지 않는 선택 상자(예: 조건에 맞지 않으면 거부)를 만들면, 화면에는 새 값이 보이고 React 는 옛 값을 들고 있게 된다.  
  React 가 가짜 이벤트 뒤에도 값을 되돌리는지는 실행해 확인하지 못했다.
- 사이드바 폭: 끄는 동안 40줄이 `--side-w` 를 직접 바꾸고, React 도 같은 변수를 `style` 로 그린다(`SplitBody.tsx:91`).  
  지금은 둘 다 `cur.current` 를 읽어 값이 맞는다.  
  누가 91줄을 state 로 바꾸며 `cur` 를 함께 고치지 않으면, 다음 그리기에서 폭이 끌기 전 값으로 튄다.
- 끄는 중 표시: `body.resizing` 은 `user-select: none` 이다(`web/src/styles/ui.css:111`).  
  끄는 도중 손잡이가 문서에서 빠지면 `pointerup` 을 받지 못해 이 클래스가 남고, 문서 전체에서 글 선택이 막힌다.  
  화면 전환은 화면을 숨길 뿐 지우지 않으므로(`Shell.tsx` 의 `ScreenBox`, `hidden`), 지금 이 일이 생기는 길은 찾지 못했다.
- 창 닫기: 화면을 숨길 때 닫는 dialog 는 각 화면이 연 것인데 셸이 대신 닫는다(지적 24 와 같은 코드).

**왜 문제인가**: React 는 자기가 그린 요소를 자기가 기억하는 값과 맞춰 둔다.  
바깥에서 같은 요소를 바꾸면 기억과 실제가 어긋나고, 다음 그리기에서 React 가 덮어쓰거나 반대로 어긋난 채 남는다.  
무엇이 화면을 바꿨는지 따라가기 어렵다.

**고치는 방향**: 설계 문서가 이 방식을 의도로 적었으므로 당장 바꿀 대상은 아니다.  
바꾼다면 선택 상자 목록은 React 부품(`<Select>`)으로 만들고 값은 props(부모가 넘겨 주는 값)로 받는다.  
화면 숨기기에서 창 닫기는 각 화면이 「보임」 신호(`Shown`)를 보고 자기 창을 닫게 한다.  
손잡이는 끄기가 끝나지 않고 사라질 때를 위해 정리 함수에서 `resizing` 을 뗀다.

**근거**:
https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs

#### 26. 플랫폼 관리 창의 입력칸 글을 코드가 직접 바꾼다

- 축: C-React 밖 DOM 제어
- 심각도: Warning
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/Maintain.tsx:202`, `:217-219`, `:396-398`

**한 줄 요약**: 플랫폼 관리 창은 입력칸이 비어도 「보내기」 버튼이 켜져 있고, 눌러도 아무 반응이 없다.  
입력칸의 글을 state 로 들지 않고, 보낼 때와 예시 버튼을 누를 때 요소의 `value` 를 직접 읽고 쓰기 때문이다.

**지금 코드**: 202줄이 보낼 때 글을 요소에서 읽고, 217-219줄이 지우고, 396-398줄이 예시 칩 글을 넣는다.

```tsx
const q = input.current?.value.trim() ?? '';
...
if (input.current !== null) {
  input.current.value = '';
}
...
input.current.value = h;   // 예시 칩을 누르면
```

**무슨 일이 생기나**:

1. 상단 렌치 버튼(Alt+M)으로 플랫폼 관리 창을 연다.
2. 입력칸이 빈 채로 「보내기」를 누른다.  
   버튼은 `disabled={live || sending}`(446줄)이라 켜져 있다.
3. `send` 는 빈 글을 보고 조용히 돌아간다(203줄).  
   안내도 없다.

화면이 입력칸 글을 모르므로 「글이 비었으면 보내기 버튼 끄기」를 더하려 해도 다시 요소를 직접 읽어야 한다.  
예시 칩을 눌러 글을 넣어도 React 의 입력 이벤트가 나지 않는다.  
나중에 onChange 로 글자 수 표시 같은 것을 달면 칩으로 넣은 글에는 반응하지 않는다.  
같은 앱의 이슈 확인 카드 입력칸은 이미 state 로 든다(`screens/agent/Detail.tsx:613-614` 의 `value={note}`, `onChange`).

**왜 문제인가**: 같은 입력칸의 값을 사용자 입력은 브라우저가, 지우기와 예시 넣기는 코드가 각각 바꾼다.  
값의 출처가 여럿이라 어떤 경로로 바뀌었는지 따라가기 어렵다.

**고치는 방향**: `const [text, setText] = useState('')` 로 들고 `<textarea value={text} onChange={…}>` 로 묶는다.  
보낸 뒤에는 `setText('')`, 예시 칩은 `setText(h)` 와 `focus()` 만 한다.  
그러면 보내기 버튼을 `disabled={live || sending || text.trim() === ''}` 로 끌 수 있다.

**근거**:
https://react.dev/reference/react-dom/components/textarea#controlling-a-text-area-with-a-state-variable

#### 27. 세션 목록을 처음부터 못 받으면 회색 막대만 계속 보이고 아무 안내가 없다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:266-270`, `Agent.tsx:505-510`

**한 줄 요약**: 서버가 내려간 동안 에이전트 탭을 열면 목록 자리에 회색 막대만 이어지고, 사용자는 읽는 중인지 실패인지 알 수 없다.  
목록 조회가 실패하면 오류를 버리기만 하기 때문이다.

**지금 코드**: 268-269줄의 `catch` 는 그냥 돌아가고, 505줄은 `overview` 가 `null` 이면 회색 막대를 그린다.

```tsx
try {
  d = await api.agentOverview(OVERVIEW_LIMIT);
} catch {
  return;
}
...
{overview === null ? (
  <>
    <div className="skel" />
```

**무슨 일이 생기나**:

1. 서버를 재시작하는 동안 에이전트 탭(Alt+2)을 연다.
2. 첫 목록 조회(`api.agentOverview(80)`)가 실패한다.  
   `catch` 가 그냥 돌아가 `overview` 는 `null` 로 남는다.
3. 목록 자리에는 읽는 중 표시인 회색 막대 세 줄이 그대로 있다.
4. 15초 뒤(`useEvery(loadOverview, 15_000)`, 324줄) 다시 조회한다.  
   서버가 계속 죽어 있으면 이 상태가 끝없이 이어지고, 안내는 한 번도 없다.
5. 사용자는 "느리다"고만 느끼고 원인을 모른다.

이미 목록이 있을 때 실패하면 옛 목록이 최신인 것처럼 남는다.  
서버가 몇 초 안에 살아나면 15초 뒤 저절로 풀린다.  
오래 내려가 있을 때 문제가 된다.

**왜 문제인가**: 실패를 삼키는 `catch {}` 는 문제를 숨긴다.  
같은 화면의 세션 상세 조회(191-195줄)는 실패를 토스트로 알리는데, 목록만 조용하다.

**고치는 방향**: 실패를 state(`ovError`)로 남겨 목록 자리에 「목록을 불러오지 못했습니다. 다시 시도 중…」을 보인다.  
성공하면 지운다.  
연속 실패에만 한 번 토스트를 띄워도 된다.

**근거**: 리뷰 지침 「에러를 삼키는 catch」, `web/src/screens/agent/Agent.tsx:191-195`(같은 화면의 알리는 방식)

#### 28. 네트워크 오류인데 「대상 프로젝트가 없습니다」라고 엉뚱한 안내를 띄운다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:132-144`, `Agent.tsx:434-448`

**한 줄 요약**: 프로젝트를 이미 등록한 사용자가 「새 이슈」를 눌렀는데 "설정 탭에서 먼저 등록하라"는 안내를 받는다.  
프로젝트 목록을 못 읽은 것과 프로젝트가 없는 것을 구분하지 않기 때문이다.

**지금 코드**: `loadProjects` 는 실패에 `false` 를 돌려주지만(141-142줄), `openNewIssue` 는 그 값을 보지 않고 목록 길이만 본다(444줄).

```tsx
const loadProjects = async (): Promise<boolean> => {
  const seq = ++projSeq.current;
  try { ... return true; } catch { return false; }
};
...
await loadProjects();
...
if (projRef.current.length === 0) {
  toast('대상 프로젝트가 없습니다. 설정 탭에서 먼저 등록해 주세요.', 'err');
```

**무슨 일이 생기나**:

1. 서버가 잠깐 응답하지 않는 사이 에이전트 화면을 연다.  
   첫 프로젝트 조회가 실패해, 목록(`projRef`)은 처음 값인 빈 배열로 남는다(85줄).
2. 사용자가 「새 이슈」를 누른다.  
   여는 김에 다시 읽기도 실패한다.
3. 화면은 「대상 프로젝트가 없습니다. 설정 탭에서 먼저 등록해 주세요.」를 띄운다.
4. 사용자는 설정 탭으로 가지만, 거기에는 프로젝트가 이미 있다.

다른 탭의 변경 신호로 뒤에 시작한 조회가 있으면 136줄 순번 확인에 걸려서도 `false` 가 나온다.  
첫 목록이 오기 전이면 이때도 같은 안내가 뜬다.  
코드도 이 위험을 안다.  
131줄 주석은 "빈 목록으로 바꾸면 「대상 프로젝트가 없습니다」가 잘못 뜬다"고 적었고, 실패하면 이전 목록을 둔다.  
그러나 이전 목록이 없는 첫 실패는 막지 못한다.  
서버가 정상이면 겪지 않는다.

**왜 문제인가**: 실패와 "없음"이 같은 모양(빈 배열)으로 합쳐졌다.  
함수는 `boolean` 을 돌려준다고 하지만 그 값을 보는 곳이 없다.

**고치는 방향**: `openNewIssue` 가 `loadProjects()` 의 결과를 본다.  
실패면 「대상 프로젝트를 읽지 못했습니다: <오류>」를 띄운다.  
순번에 밀린 경우는 실패가 아니므로 `'stale'` 같은 다른 값으로 돌려주거나, 진행 중인 조회의 Promise 를 기다린다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`, 리뷰 지침 「실패해도 아무
표시가 없는 처리」

#### 29. 버튼은 막혀 있는데 입력칸에서 Enter 를 치면 피드백이 나간다

- 축: E-버그
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Detail.tsx:439-441`, `Detail.tsx:498-504`, `Detail.tsx:638`

**한 줄 요약**: 「피드백 보내기」 버튼이 회색으로 막혀 있어도 Enter 를 치면 글이 서버로 나가고, 사용자는 오류 토스트를 받는다.  
버튼을 막는 조건과 Enter 처리의 조건이 다르기 때문이다.

**지금 코드**: 440줄의 `reply` 첫 조건은 `v.blocked` 를 보지 않는다.  
버튼은 504줄의 `blocked` 를 본다.

```tsx
const reply = async (text: string, withNote: string | undefined) => {
  if (sending || !ready) {   // v.blocked 를 보지 않는다
    return;
  }
...
const onKey = (e) => { if (e.key === 'Enter' && ...) { e.preventDefault(); feedback(); } };
const blocked = v.blocked || sending || !ready;
...
<button ... id="btnFb" disabled={blocked} onClick={feedback}>
```

**무슨 일이 생기나**:

1. 설계 확인을 기다리는 세션에 답을 보냈고, 에이전트가 그 답을 처리하는 중이다.  
   목록의 `busyIds` 에 이 세션이 들어 `v.blocked` 가 참이다(`view.ts:513`).
2. 「진행」과 「피드백 보내기」 버튼이 회색이고, 카드에 「이전 답변을 처리하는 중입니다…」가 보인다.
3. 입력칸에 글을 쓰고 Enter 를 친다.  
   `onKey` -> `feedback` -> `reply` 로 가고, `reply` 는 `sending` 과 `ready` 만 보므로 서버로 보낸다.
4. 서버는 「<세션> 의 이전 답변을 처리하는 중입니다. 잠시 후 다시 시도하세요.」로 거부한다(`server/src/issue/agent-service.ts:910`).
5. 화면은 오류 토스트를 띄운다.  
   사용자는 "버튼은 막아 놓고 왜 보냈지"를 겪는다.

`v.blocked` 는 대표 세션이 아닐 때(`!mine`)도 참이다.  
이때 Enter 로 보낸 글을 서버가 어떻게 처리하는지는 확인하지 못했다.

**왜 문제인가**: 같은 판단("지금 보낼 수 있나")이 두 곳(`blocked` 와 `reply` 첫 줄)에 따로 있다.  
한쪽만 고쳐져 갈라졌다.

**고치는 방향**: `reply` 의 첫 줄을 `if (blocked) return;` 으로 바꿔 한 판단만 쓴다.  
`blocked` 를 `reply` 보다 위에서 계산한다.  
그러면 버튼, Enter, 「진행」이 모두 같은 조건으로 막힌다.

**근거**: 리뷰 지침 「같은 판단이나 계산이 두 곳 이상」, `.claude/rules/web.md:723-724`

#### 30. 타임라인 본문을 한 번 못 읽으면 다시 펼쳐도 영영 「(조회 실패)」다

- 축: E-재시도 불가
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Timeline.tsx:35-45`

**한 줄 요약**: 타임라인 줄의 본문을 한 번 못 읽으면, 서버가 살아난 뒤 접었다 펴도 새로고침 전까지 「(조회 실패)」만 보인다.  
실패한 본문 조회도 "이미 물어봤다"로 기록하기 때문이다.

**지금 코드**: 39줄이 조회 전에 id 를 `asked` 에 넣고, 실패해도 빼지 않는다.

```tsx
const ensure = (id: number, known: string | null) => {
  if ((known !== null && known !== '') || asked.current.has(id)) {
    return;
  }
  asked.current.add(id);
  ...
    .catch(() => setDetails((m) => new Map(m).set(id, '(조회 실패)')));
};
```

**무슨 일이 생기나**:

1. 서버를 재시작하는 동안 에이전트 화면 「타임라인」 탭에서 본문이 있는 줄을 펼친다.
2. `api.agentEvent(id)` 가 실패해 「(조회 실패)」가 보인다.
3. 서버가 살아난 뒤 그 줄을 접고 다시 펼친다.  
   `asked` 에 id 가 남아 있어 조회하지 않고, 「(조회 실패)」가 그대로다.
4. 다른 세션을 봤다 돌아와도 같다.  
   `Timeline` 은 세션마다 새로 만들지 않는다(`Detail.tsx:190` 에 `key` 가 없다).
5. 화면을 새로고침해야만 본문이 보인다.

서브 에이전트 탭도 같은 hook(`useEventDetails`)을 써서 결과 본문이 같은 식으로 멈춘다.  
서버가 정상일 때 펼친 줄은 겪지 않는다.

**왜 문제인가**: 실패를 "끝난 일"로 다뤘다.  
실패는 다음 시도에서 풀릴 수 있다.

**고치는 방향**: `catch` 에서 `asked.current.delete(id)` 를 하고, 실패 글은 보이되 다음 펼침에서 다시 부르게 한다.  
고칠 곳은 이 hook 한 곳이고, 타임라인과 서브 에이전트 탭이 함께 고쳐진다.

**근거**: 리뷰 지침 E 축(재시도에서 깨짐)

#### 31. 세션 목록, 타임라인 줄, 서브 에이전트 줄을 키보드로 고를 수 없다

- 축: E-접근성
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:581`, `web/src/screens/agent/Timeline.tsx:62-72`,
  `Timeline.tsx:126`

**한 줄 요약**: 키보드나 화면 낭독기를 쓰는 사람은 에이전트 화면에서 세션을 고르거나 타임라인 줄을 펼칠 수 없다.  
누르는 자리를 `<div onClick>` 으로 만들었기 때문이다.

**지금 코드**: 세션 줄(`Agent.tsx:581`)과 서브 에이전트 줄(`Timeline.tsx:126`)이 `div` 에 `onClick` 만 단다.

```tsx
<div className={`sitem st-${stateClass(s.state)} ${selected ? 'sel' : ''}`} onClick={() => onSelect(s.id)}>
...
<div className={`si ${x.status}`} onClick={() => d.toggle(x.id)} title="클릭: 결과/프롬프트 보기">
```

**무슨 일이 생기나**:

1. 에이전트 탭(Alt+2)에서 Tab 키를 누른다.
2. 초점이 왼쪽 목록의 세션 줄에 멈추지 않고 건너뛴다.
3. 다른 세션으로 옮길 키도 없다.  
   이 화면의 키 처리는 Alt+W(집중 보기) 하나뿐이다(`Agent.tsx:409-414`).
4. 타임라인 줄과 서브 에이전트 줄도 같아서 본문을 펼칠 수 없다.
5. 낭독기는 이 줄들이 눌린다는 사실도 읽어 주지 않는다.

주소의 `#s=<id>` 를 손으로 고치는 것 말고는 세션을 바꿀 길이 없다.  
마우스를 쓰는 사용자는 겪지 않는다.

**왜 문제인가**: 누르는 요소는 `<button>` 이어야 포커스, Enter/Space, 역할 안내를 브라우저가 해 준다.  
같은 화면의 「이슈 목록」 창 저장소 줄은 이미 `<button>` 과 `aria-current` 를 쓴다(`IssueList.tsx:378`).

**고치는 방향**: 줄 전체를 `<button type="button" className="sitem ...">` 으로 바꾸고 CSS 에서 버튼 기본 모양을 지운다.  
고른 줄에는 `aria-current="true"` 를 단다.  
펼치는 줄에는 `aria-expanded` 를 단다.

같은 방식이 다른 영역에도 있다: `web/src/screens/research/Lists.tsx:106`, `Lists.tsx:190`,
`web/src/screens/research/ActivityLog.tsx:145`, `web/src/screens/research/AskForm.tsx:163`,
`web/src/screens/workspace/Workspace.tsx:926`, `web/src/screens/workspace/Finder.tsx:137`.

**근거**: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/button_role

#### 32. 실패 원인을 버리는 처리가 여러 곳에 있어, 강조나 조회가 안 될 때 까닭을 알 수 없다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/Diff.tsx:81`, `Diff.tsx:182`, `Diff.tsx:205-207`,
  `web/src/screens/agent/highlight.ts:41-44`, `highlight.ts:47`,
  `web/src/screens/agent/diff.ts:324-325`, `web/src/screens/agent/IssueList.tsx:250-252`

**한 줄 요약**: Diff 탭의 색칠이 사라지거나 diff 를 못 불러와도, 개발자는 콘솔에서 원인을 찾을 수 없다.  
실패를 잡아서 아무 기록 없이 넘기거나 「exception」 한 단어로 줄이기 때문이다.

**지금 코드**: 여섯 곳 모두 실패를 잡되 원인을 남기지 않는다.

```ts
api.agent.diff(sessionId).catch(() => null)             // Diff.tsx:81 — HTTP 404·500·네트워크 구분 없음
} catch { loading = null; return null; }                 // highlight.ts:42 — 라이브러리를 못 읽어도 기록 없음
await Promise.allSettled([script(...groovy), script(...properties)]);  // highlight.ts:47 — 결과를 보지 않음
return { rows: null, big: false, fail: e instanceof HlFail ? e.message : 'exception' };  // diff.ts:325
let warned = false;                                       // Diff.tsx:182 — 페이지 수명 동안 한 번만 경고
} catch { /* ★ 는 다음에 창을 열 때 */ }                  // IssueList.tsx:250
```

**무슨 일이 생기나**:

1. 서버 배포에서 `/vendor/highlight/` 파일(`highlight.ts:9` 의 `BASE`)이 빠졌다.  
   `script()` 는 「… 를 읽지 못했습니다」 오류를 만들지만(`highlight.ts:27`) 41-42줄이 버린다.  
   Diff 탭은 아무 경고 없이 평문으로만 나온다.  
   사용자는 「색칠이 원래 없나?」로 알고, 개발자는 콘솔에서도 흔적을 찾지 못한다.
2. highlight.js 가 어떤 파일에서 예외를 던졌다.  
   콘솔에는 `diff highlight skipped: exception` 만 남고 예외 내용은 없다.
3. 그 뒤로는 다른 세션의 다른 실패도 콘솔에 남지 않는다.  
   `warned` 가 모듈(파일) 전역이라 새로고침 전까지 다시 켜지지 않는다.  
   181줄 주석은 "화면당 한 번만"이라고 했지만 실제로는 페이지당 한 번이다.
4. diff 조회가 서버 500 이든 세션 없음(404)이든 네트워크 끊김이든, 화면은 같은 한 줄이다.  
   「diff 를 불러오지 못했습니다. 탭을 다시 열면 다시 시도합니다.」(`Diff.tsx:136`)
5. 이슈를 대기열에 넣은 뒤 프로젝트 목록을 다시 읽다 실패하면 기록 없이 넘어간다(`IssueList.tsx:250`).  
   창의 ★ 표시는 다음에 창을 열 때까지 옛 값이다.

색칠이 빠져도 diff 내용은 그대로 보이므로 사용자 피해는 작다.  
고장 신고를 받았을 때 원인을 찾을 길이 없다는 것이 문제다.

**왜 문제인가**: 사용자를 위한 평문 대체(fallback)는 좋다.  
그러나 대체하면서 원인까지 버리면 고장 신고를 받아도 재현 말고는 원인을 알 방법이 없다.

**고치는 방향**: 대체 동작은 두고 원인은 남긴다.

- `catch (e)` 로 받아 `console.warn('…', e)` 를 한 줄 남긴다(highlight.ts:42, IssueList.tsx:250).
- `allSettled` 결과에서 `status === 'rejected'` 인 것을 경고로 남긴다.
- `hlPrepare` 는 `fail: e instanceof Error ? e.message : String(e)` 로 내용을 넘긴다.
- `warned` 는 같은 diff 안에서만 한 번이 되도록 `DiffView` 안의 ref 로 옮긴다.
- diff 조회 실패는 `ApiError` 의 상태 번호를 화면 글에 덧붙인다(`IssueList.tsx:235` 가 이미 그렇게 한다).

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`, 지침의 「에러를 삼키는
catch」 기준

#### 33. 변경 파일 트리는 마우스로만 누를 수 있다

- 축: E-접근성
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/Diff.tsx:349-356`

**한 줄 요약**: 키보드나 화면 낭독기를 쓰는 사람은 Diff 탭 왼쪽의 변경 파일 트리로 파일을 찾아갈 수 없다.  
트리의 파일 줄이 버튼이 아니라 클릭만 받는 `div` 이기 때문이다.

**지금 코드**: 355줄의 `onClick` 이 이 줄의 유일한 입력 처리다.

```tsx
<div
  key={x.i}
  className={`dtf…`}
  data-i={x.i}
  hidden={!visible(x.i)}
  title={…}
  onClick={() => onGo(x.i)}
>
```

**무슨 일이 생기나**:

1. 변경 파일이 4개 이상(`TREE_MIN_FILES = 4`, `diff.ts:80`)인 세션의 Diff 탭을 연다.  
   왼쪽에 파일 트리가 나온다.
2. Tab 을 눌러도 트리의 파일 줄에 초점이 가지 않는다.
3. Enter 로 그 파일을 펼치고 그 자리로 갈 방법이 없다.
4. 화면 낭독기는 이 줄을 누를 수 있는 것으로 읽지 않는다.  
   고른 파일(`cur`)은 배경과 테두리 색으로만 보이고(`agent.css:254-255`), 낭독기에는 알리지 않는다.

파일이 3개 이하면 트리가 없어 겪지 않는다.  
오른쪽 목록의 파일 머리(`<summary>`)는 키보드로 펼칠 수 있어, 트리가 아니면 길이 있다.

**왜 문제인가**: `div` 는 초점을 받지 않고 키 입력에 반응하지 않는다.  
같은 영역의 「이슈 목록」 저장소 줄은 `<button>` 과 `aria-current` 를 쓴다(`IssueList.tsx:378`).  
같은 일을 하는 줄인데 방식이 다르다.

**고치는 방향**:
`<button type="button" className="dtf…" aria-current={cur === x.i ? 'true' : undefined}>` 로 바꾸고 CSS 로
버튼 기본 모양을 지운다.

**근거**:
https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/button_role#best_practices

#### 34. 「커밋 메시지」 절 안에 코드 블록이 있으면 순서가 뒤바뀐다

- 축: E-버그
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/md.ts:54-58`, `md.ts:80-81`, `md.ts:39-44`

**한 줄 요약**: 설계안의 「커밋 메시지」 절에 예시 코드가 있으면, 사용자는 코드가 커밋 메시지 제목보다 위에 놓인 문서를 본다.  
커밋 메시지 줄은 모아 두었다가 절이 끝날 때 한꺼번에 내는데, 중간의 코드 블록은 바로 내기 때문이다.

**지금 코드**: 54-58줄의 코드 블록 처리는 모아 둔 커밋 메시지(`pre`)를 보지 않는다.

```ts
if (raw.startsWith('```')) {
  closeLists();                    // 모아 둔 커밋 메시지(pre)는 내지 않는다
  inCode = !inCode;
  out += inCode ? '<pre><code>' : '</code></pre>';
```

**무슨 일이 생기나**: 실행해 확인했다.  
`md()` 에 아래 일곱 줄을 넣었다.

````text
## 커밋 메시지
fix: 제목

```
code
```
본문
````

결과는 아래와 같다.

```text
<section class="msec"><h2>커밋 메시지</h2><pre><code>code
</code></pre><pre class="commit">fix: 제목

본문</pre></section>
```

1. 에이전트가 설계안의 「커밋 메시지」 절 가운데에 예시 코드를 넣는다.
2. 화면은 코드 블록을 절 맨 위에 먼저 그린다.
3. 커밋 메시지 제목(`fix: 제목`)과 본문은 그 아래 한 덩어리로 붙는다.  
   코드가 메시지 사이에 있었다는 자리가 사라진다.

커밋 메시지 절에 코드 블록이 없으면 겪지 않는다.

**왜 문제인가**: 「커밋 메시지」 절은 줄을 모아 두는 모드(`pre`)인데, 코드 블록 처리만 그 모드를 확인하지 않는다.

**고치는 방향**: 코드 블록 시작 줄에서 `pre !== null` 이면 그 줄도 `pre.push(raw)` 로 모은다.  
커밋 메시지는 줄바꿈 그대로 보이므로 코드도 글자 그대로 보이면 된다.  
아니면 코드 블록 시작 전에 `closePre()` 를 부른다.

**근거**: 실행 결과(`node --experimental-strip-types` 로 `md()` 호출)

#### 35. 선분석이 실패하거나 대기열에서 중단된 세션은 스테퍼에 실패 표시(!)가 없다

- 축: E-버그
- 심각도: Warning
- 확신: 높음(복사본으로 실행해 확인)
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:48`, `:363`, `:369-376`

**한 줄 요약**: 선분석에서 실패한 세션을 열면 스테퍼 일곱 칸이 모두 비어 있어, 사용자는 어디서 멈췄는지 알 수 없다.  
상태 PREPARING(선분석 중)/READY(선분석 끝)를 어느 칸에 넣을지 정하는 표가 둘인데, 한 표에만 적혀 있기 때문이다.

**지금 코드**: 48줄의 `STEP_OF_STATE` 에 PREPARING 과 READY 가 없다.  
머문 시간(363줄)과 실패 칸(369-376줄)이 이 표로 칸 이름을 찾는다.

```ts
export const ORDER = { NEW: 0, PREPARING: 1, ANALYZING: 1, READY: 2, DESIGN_WAIT: 2, /* … */ };
/** 스테퍼에서 다른 칸에 함께 드는 상태 */
const STEP_OF_STATE = { PR_FIXING: 'CI_WAIT', MERGING: 'MERGE_WAIT' };   // PREPARING·READY 없음
// …
const k = STEP_OF_STATE[x.st] ?? x.st;          // 머문 시간: 'PREPARING' 칸에 쌓인다(그런 칸은 없다)
failAt = STEP_OF_STATE[st] ?? st;               // 실패 칸: 'PREPARING' (그런 칸은 없다)
```

**무슨 일이 생기나**: 서버는 선분석을 시작하며 NEW 에서 PREPARING 으로 가는 상태 이벤트를 남긴다(`server/src/issue/agent-service.ts:1474`).  
선분석이 실패하면 PREPARING 에서 FAILED 로 간다(같은 파일 `:1504`).  
대기열의 READY 세션을 중단하면 READY 에서 ABORTED 로 간다(같은 파일 `:1735`).  
import 경로만 바꾼 `view.ts` 복사본으로 `stepsView` 를 돌린 결과는 아래와 같다.

- 선분석 실패(NEW, PREPARING, FAILED): 일곱 칸 모두 번호만 있다.  
  「!」도 없고 진행선도 0 이다.  
  사용자는 어디서 실패했는지 모른다.
- 견줘 보면 분석(ANALYZING) 중 실패는 「분석」 칸에 「!」와 머문 시간 `3m 00s` 가 나온다.
- READY 에서 중단: 「분석」에 「✓」만 있고 「!」는 어디에도 없다.  
  진행선은 6분의 1 이다.
- 선분석이 5분째 도는 중: 「분석」 칸이 현재 칸인데 머문 시간이 빈 글자다.

선분석 실패나 대기열 중단에서만 생긴다.  
분석 단계부터의 실패는 맞게 보인다.

**왜 문제인가**: 「상태 → 칸」 대응이 `ORDER`(순서)와 `STEP_OF_STATE`(칸 이름) 두 표에 나뉘어 있다.  
`ORDER` 는 PREPARING 을 분석 칸으로 보는데 `STEP_OF_STATE` 는 모른다.  
표 하나만 고친 결과다.

**고치는 방향**: `STEP_OF_STATE` 에 `PREPARING: 'ANALYZING'` 과 `READY: 'DESIGN_WAIT'`(또는 의도한 칸)를 더한다.  
더 낫게는 「상태 → 칸 이름」 표 하나만 두고 `ORDER` 는 그 표와 칸 순서에서 계산한다.  
`web/test/agent.test.ts` 에 PREPARING->FAILED 경우를 더한다.

**근거**: `server/src/issue/agent-service.ts:1474`, `:1504`, `:1735`
#### 36. 같은 세션을 다시 누르면 실시간으로만 받은 오류 줄이 활동 로그에서 사라진다

- 축: E-버그
- 심각도: Warning
- 확신: 높음(복사본으로 실행해 확인)
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:208`, 부르는 곳 `web/src/screens/agent/Agent.tsx:243`

**한 줄 요약**: 사용자가 같은 세션을 한 번 더 누르면, 서버가 DB 에 남기지 못한 활동 로그 줄이 화면에서 사라지고 다시 볼 길이 없다.  
처음부터 다시 읽을 때의 합치기 규칙이 id 0 인 줄을 버리기 때문이다.

**지금 코드**: 마지막 줄의 `e.id > fetchedMax` 가 id 0 을 언제나 떨어뜨린다.

```ts
} else if (full) {
  // 가지고 있던 것 중 받은 가장 큰 id 보다 새 것만 남긴다 — id 0 은 언제나 탈락
  merged = byId([...events, ...prev.events.filter((e) => e.id > fetchedMax)]);
}
```

**무슨 일이 생기나**:

1. 서버는 이벤트를 DB 에 쓰지 못해도 실시간 알림(SSE: 서버가 연결을 열어 두고 밀어 주는 알림)으로는 보낸다.  
   이때 그 줄의 `id` 는 0 이다(`server/src/issue/event-bus.ts:53-71`).  
   DB 쓰기가 실패하는 동안 나온 줄은 종류와 상관없이 모두 id 0 이다.
2. 화면은 그 줄을 활동 로그에 붙인다.  
   `byId` 는 id 0 줄을 받은 자리(앞 줄 바로 뒤)에 둔다.
3. 사용자가 목록에서 이미 고른 같은 세션을 다시 누른다.  
   `selectSession` 은 같은 id 여도 `loadDetail(true)` 로 처음부터 읽는다(`Agent.tsx:243`).
4. 서버가 준 이벤트에는 그 줄이 없고, 합칠 때 `e.id > fetchedMax` 에서 id 0 은 언제나 떨어진다.  
   줄이 화면에서 사라지고, DB 에도 없으니 다시 불러올 수 없다.

`byId` 와 `mergeSession` 을 복사본으로 실행해 확인했다.  
DB 에 101, 102 두 줄이 있고 실시간으로만 받은 id 0 ERROR 줄이 하나 있을 때, 처음부터 다시 읽은 결과다.

```text
다시 누르기 전: 101:STATE, 102:TOOL, 0:ERROR
다시 누른 뒤(full): 101:STATE, 102:TOOL
```

DB 쓰기가 실패하는 드문 때에만 생긴다.  
그러나 그때 남은 줄이 무슨 일이 있었는지 알려 줄 유일한 기록이다.

**왜 문제인가**: 이 줄은 서버에 기록이 없는 유일한 사본이다.  
`byId` 는 주석(`view.ts:167-170`)대로 이 줄을 일부러 지키는데, 처음부터 읽는 규칙은 버린다.  
같은 파일 안의 두 규칙이 서로 다른 답을 낸다.  
문제가 생긴 순간의 단서가 클릭 한 번으로 없어진다.

**고치는 방향**: 다시 시작(재시작)이 아닌 처음부터 읽기에서는 id 0 이벤트를 남긴다.  
고칠 곳은 `view.ts:208` 한 줄이다.

```ts
merged = byId([...events, ...prev.events.filter((e) => e.id > fetchedMax || e.id === 0)]);
```

재시작 때 앞 회차 것을 지워야 하면 `mergeSession` 에 「재시작인가」를 따로 넘긴다.  
지금은 재시작도 같은 `loadDetail(true)` 로 읽는다(`Agent.tsx:185`).

**근거**: `server/src/issue/event-bus.ts:52` 주석 「기록에 실패해도 듣는 쪽에는 알린다(id 0)」

#### 37. 목록/대화 조회가 실패해도 화면에 아무 표시가 없다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:201-205`, `:230-234`, `:310-314`

**한 줄 요약**: 서버가 꺼져 있거나 응답이 깨지면, 사용자는 회색 막대와 「불러오는 중…」만 계속 보고 이유를 알 수 없다.

**지금 코드**: 두 `catch` 가 실패를 받자마자 아무것도 남기지 않고 돌아간다.

```tsx
try { d = await api.workspace.threads(id); } catch { return null; }   // :201-205
try { d = await api.workspaces(); } catch { return; }                 // :310-314
```

**무슨 일이 생기나**:

1. 서버가 내려간 채 「작업 공간」 탭(Alt+4)을 연다.
2. `api.workspaces()` 가 실패해 목록 데이터 `ov` 가 계속 `null` 이다.  
   왼쪽 목록에는 회색 막대(skeleton, `Workspace.tsx:907-910`)만 보인다.
3. 대화를 고른 상태였다면 본문은 「불러오는 중…」(`:1070`)에 머문다.  
   대화 조회(`:230-234`)도 실패를 `undefined` 로 바꾸고 조용히 돌아간다.
4. 목록은 15초마다, 대화는 2초마다 다시 시도한다(`:407-420`).  
   그러나 화면에는 실패했다는 말도, 다시 시도 중이라는 말도 없다.  
   사용자는 기다리면 되는지 고장인지 알 수 없다.

상단바의 연결 상태 칩은 리서치 화면에서만 보이므로(`web/src/ui/TopBar.tsx:93`) 이 탭에서는 기댈 곳이 없다.  
응답 모양이 바뀌어 JSON 해석이 실패한 경우도 똑같이 조용하다.  
이때는 요청 자체가 성공으로 보여, 개발자도 콘솔에서 아무 흔적을 찾지 못한다.  
서버가 정상이면 겪지 않는다.  
서버를 재시작하는 동안이나 서버가 죽은 뒤 탭을 열면 겪는다.

**왜 문제인가**: 실패를 버리는 `catch` 는 문제가 생겨도 원인이 드러나지 않게 한다.  
다시 시도하는 것은 맞지만, 다시 시도하는 중이라는 사실까지 숨긴다.  
`web.md` 의 주기 갱신 규칙(`:99-106`)은 다시 시도만 정하고 실패 표시는 정하지 않았다.

**고치는 방향**: 마지막 조회 실패를 state 로 들고 목록 위에 한 줄(「서버에 연결하지 못했습니다 — 다시 시도 중」)을 띄운다.  
성공하면 지운다.  
고칠 곳은 `loadOverview`, `loadThreads`, `loadThread` 의 `catch` 세 군데다.  
최소한 `console.warn(errorText(e))` 로 남긴다.

**근거**: `.claude/rules/web.md:99-106`(주기 갱신은 다시 시도만 정함, 실패 표시는 정하지 않음)

#### 38. 중단/되돌리기/확인 답하기가 실패하면 이유를 버린다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:602-603`, `:633-634`, `:655-656`

**한 줄 요약**: 중단/되돌리기/확인 답하기 요청이 서버에 닿지 못하면 사용자는 "실패"만 보고, 연결이 끊긴 것인지 다른 문제인지 알 수 없다.

**지금 코드**: 에러 객체를 받지 않는 `catch` 가 고정 문구만 띄운다.

```tsx
} catch {
  toast('중단 요청 실패', 'err');          // :602-603
} catch {
  toast('되돌리기 요청 실패', 'err');      // :633-634
```

**무슨 일이 생기나**:

1. 서버가 재시작하는 사이에 사용자가 지난 요청의 「되돌리기」를 누르고 확인 창에서 확인을 누른다.
2. 연결이 실패하거나 응답이 JSON 이 아니어서 `postForm` 이 예외를 던진다(`web/src/lib/api.ts:74-100`).
3. 토스트에는 「되돌리기 요청 실패」만 뜬다.  
   `errorText(e)` 가 알려 줄 수 있는 내용(연결 실패 문구, 또는 `HTTP 502` 같은 상태 번호)은 버려진다.

서버가 처리하다 오류를 내면(500) 서버는 `{ ok: false, result }` JSON 으로 답한다(`server/src/http/app.ts:82-89`).  
이 경우는 `catch` 로 오지 않고 `r.result` 가 토스트에 뜬다.  
그래서 이 `catch` 로 오는 것은 서버에 닿지 못했거나 JSON 이 아닌 응답을 받은 경우다.  
같은 파일의 `send` 는 같은 상황에서 `errorText(e)` 로 이유를 붙인다(`:578`).  
같은 화면 안에서 실패 안내가 이미 두 방식으로 갈라져 있다.

**왜 문제인가**: 에러 객체를 받지 않는 `catch` 는 원인 정보를 버린다.  
같은 화면의 다른 요청과 안내 방식이 달라, 사용자는 어떤 실패는 이유를 보고 어떤 실패는 보지 못한다.

**고치는 방향**: 세 곳 모두 이유를 붙인다.  
`send` 와 같은 모양이 되어 화면 안의 실패 안내가 한 방식으로 모인다.

```tsx
} catch (e) {
  toast(`중단 요청 실패: ${errorText(e)}`, 'err');
}
```

**근거**: `web/src/lib/api.ts:299` 의 `errorText`

#### 39. 작업 공간을 고를 때 대화 목록을 못 받으면 새 대화로 바뀌고 "마지막으로 보던 대화" 기억이 지워진다

- 축: E-경쟁 상태/실패 처리
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:291-304`, `:273`

**한 줄 요약**: 잠깐의 연결 오류 한 번으로 사용자는 보던 대화 대신 빈 새 대화를 보고, 다음에 와도 그 대화가 열리지 않는다.  
"목록을 못 받음"과 "목록에 없음"을 같은 것으로 다루기 때문이다.

**지금 코드**: 마지막 줄이 `rows` 가 `null` 이면 무조건 `selectThread(null)` 을 부른다.

```tsx
const rows = await loadThreads();          // 실패하면 null
...
const t = w?.runningThread || Number(readText(KEYS.wsThreadPrefix + id)) || rows?.[0]?.id || null;
selectThread(t !== null && (rows ?? []).some((x) => x.id === t) ? t : null);
// selectThread(null) 은 :273 에서 ws.thread.<id> 를 지운다
```

**무슨 일이 생기나**:

1. 사용자가 왼쪽에서 작업 공간 A 를 누른다.
2. 대화 목록 조회가 연결 오류로 실패해 `rows` 가 `null` 이다.
3. 실행 중인 대화나 저장해 둔 대화가 있어도 `rows` 에 없으므로 `selectThread(null)` 이 불린다.
4. 화면은 빈 「새 대화」가 되고, 주소가 `#w=A` 로 바뀌며, localStorage 의 `ws.thread.A` 값이 지워진다.
5. 연결이 돌아와도 15초 주기는 목록만 다시 읽고 대화는 다시 고르지 않는다(`:407-412`).  
   작업 중인 대화를 다시 보려면 목록에서 손으로 찾아 눌러야 한다.

탭을 처음 열 때도 같은 `selectWs` 를 거친다(`:344`).  
서버가 재시작하는 동안 새로고침하면 같은 일이 난다.  
저장해 둔 대화가 최근 100개 밖이어도 같다.  
서버의 대화 목록 기본 상한이 100개다(`server/src/http/workspace-routes.ts:133`).  
주소로 연 대화는 "목록에 없어도 열어 본다"(`:296`)는 규칙과도 어긋난다.

**왜 문제인가**: "목록을 못 받음"과 "목록에 없음"을 같은 것으로 다룬다.  
일시적인 실패가 저장 값 손실로 이어진다.

**고치는 방향**: `rows === null` 이면 대화를 바꾸지 않고 저장 값도 건드리지 않는다.  
다음 주기에 다시 고른다.  
저장된 대화는 목록 확인 없이 `selectThread(saved)` 로 연다.  
그 대화가 없으면 `loadThread` 가 알리고 새 대화로 가는 기존 길(`:241-244`)에 맡긴다.  
고칠 곳은 `selectWs` 의 마지막 두 줄이다.

**근거**: `.claude/rules/web.md:899-902`

#### 40. 파일 창에서 보낸 인용이 대화 창이 가려져 있으면 소리 없이 버려진다

- 축: E-실패 무표시
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:462-473`

**한 줄 요약**: 별도 파일 창에서 「이 부분 물어보기」를 누르면 "넣었습니다"라고 뜨지만, 대화 창이 가려져 있으면 입력칸에는 아무것도 오지 않는다.

**지금 코드**: 첫 줄의 `!asleepRef.current` 가 가려진 동안 온 인용을 그냥 지나친다.

```tsx
} else if (e.key === KEYS.wsQuote && !asleepRef.current) {
  ...
  if (q !== null && q.ws === selRef.current) {
    writeText(KEYS.wsQuote, null);
    addQuote(q.text, q.inline);
  }
}
```

**무슨 일이 생기나**:

1. 사용자가 파일 창을 떼어 내 연 뒤, 큰 창 쪽은 「리서치」 탭으로 옮긴다.  
   또는 파일 창을 크게 띄워 대화 창을 완전히 덮는다.
2. 파일 창에서 글을 긁고 「이 부분 물어보기」를 누른다.
3. 파일 창은 `ws.quote` 에 쓰자마자 「대화 창의 입력칸에 넣었습니다.」 토스트를 띄운다(`Pop.tsx:124-125`).  
   받았는지는 확인하지 않는다.
4. 대화 창은 `asleep` 상태라 이벤트를 받고도 무시한다.  
   `asleep` 은 브라우저 탭이 가려졌거나(`document.hidden`) 작업 공간 화면이 다른 탭에 덮였을 때 참이다(`web/src/lib/awake.tsx:30-33`).
5. 대화 창으로 돌아와도 인용은 없다.  
   다시 보일 때 읽는 `useOnShow` 는 `ws.draft` 만 읽는다(`:402-406`).  
   다음 인용이 오면 앞의 것은 덮인다.

다른 탭으로 옮긴 경우는 확실히 겪는다.  
크롬이 완전히 가려진 창을 `document.hidden` 으로 보는지는 OS 와 설정에 따라 달라 실행해 확인하지 못했다.

**왜 문제인가**: 받지 못한 신호를 다시 읽지도, 알리지도 않는다.  
보내는 쪽은 성공 토스트를 띄우므로 사용자는 잘못된 안내를 받는다.  
`web.md:1036` 은 "보일 때만 받는다"고만 정하고, 가려진 동안 온 것을 어떻게 할지는 정하지 않았다.

**고치는 방향**: 가려진 동안 온 인용은 지우지 않고 두었다가 `useOnShow` 에서 `ws.quote` 도 읽는다.  
또는 가려져 있어도 입력칸에 넣기만 하고, 화면 배치 바꾸기(`showChat`)만 보일 때로 미룬다.  
어느 쪽이든 고칠 곳은 `Workspace.tsx` 의 storage 처리와 `useOnShow` 두 곳이다.

**근거**: `.claude/rules/web.md:1036`, https://developer.mozilla.org/docs/Web/API/Document/hidden

#### 41. 보내기 버튼은 막히는데 Enter 로는 보내진다

- 축: E-같은 판단 두 곳
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:547-553`, `:1135`

**한 줄 요약**: 폴더가 사라진 작업 공간에서 보내기 버튼은 회색인데 Enter 를 누르면 요청이 나간다.  
"보낼 수 있는가"를 버튼과 Enter 처리가 따로 판단하고, 이미 결과가 다르기 때문이다.

**지금 코드**: 버튼은 `!cur.exists` 를 보고, `send()` 는 보지 않는다.

```tsx
// 버튼 (:1135)
disabled={live || sending || !cur.exists}
// Enter → send() (:547-553)
if (w === null || q === '' || sendingRef.current) return;
if (live) { toast(...); return; }
```

**무슨 일이 생기나**:

1. 등록해 둔 폴더를 지우거나 옮긴다.  
   목록이 `exists=false` 를 받아 보내기 버튼이 회색이 된다.
2. 입력칸에 요청을 쓰고 Enter 를 누른다.
3. `send()` 는 폴더를 보지 않으므로 요청이 서버로 나간다.
4. 서버가 「폴더가 없습니다: <경로> — 옮겼다면 작업 공간 설정에서 경로를 고치세요.」로 거부하고 토스트가 뜬다
   (`server/src/workspace/service.ts:463-465`).

사용자는 버튼이 막혀 있는데 Enter 는 왜 되는지 혼란스럽다.  
반대 방향으로도 이미 갈라져 있다.  
입력칸이 비어 있으면 버튼은 눌리지만 `send()` 는 `q === ''` 에서 아무 말 없이 돌아간다.  
앞으로 막는 조건(예: 사용량 한도 `info.limited`, 지금 `:1023` 에서 안내만 한다)을 한쪽에만 더하면 또 갈린다.

**왜 문제인가**: 같은 판단이 두 곳에 있으면 한쪽만 고쳐 결과가 갈라진다.  
이미 폴더 조건과 빈 입력 조건 두 가지가 서로 다르게 들어가 있다.

**고치는 방향**: `const canSend = cur !== null && cur.exists && !live && !sending;` 를 한 번 계산하고, 버튼의
`disabled={!canSend}` 와 `send()` 첫 줄 검사가 모두 이것을 쓴다.  
조건을 더할 곳이 한 군데로 줄어든다.

**근거**: `.claude/rules/web.md:919-920`

#### 42. 작업 공간/대화 목록과 바뀐 파일 칩을 키보드로 고를 수 없다

- 축: E-접근성
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:926`, `:946-952`, `:957-965`, `:986-994`,
  `web/src/screens/workspace/Turns.tsx:84-95`

**한 줄 요약**: 키보드만 쓰는 사용자는 다른 작업 공간이나 지난 대화로 옮길 수 없고, 바뀐 파일도 열어 볼 수 없다.  
누르는 곳이 클릭으로만 동작하는 `div`/`span` 이기 때문이다.

**지금 코드**: 세 요소 모두 `onClick` 만 있고 초점을 받지 못한다.

```tsx
<div className="wh" onClick={() => void selectWs(w.id)} title={...}>       // 작업 공간
<div className={`wth${...}`} onClick={() => { selectThread(t.id); ... }}>  // 대화
<span className={`cf ${f.kind}`} data-open={...} style={{ cursor: 'pointer' }}>  // 바뀐 파일
```

**무슨 일이 생기나**:

1. 키보드만 쓰는 사용자가 「작업 공간」 탭에서 Tab 을 누른다.
2. 초점은 작업 공간 줄 안의 설정(톱니) 버튼으로는 가지만, 작업 공간 이름 줄(`.wh`)은 건너뛴다.  
   톱니는 `<button>` 이고 그것을 감싼 줄은 `div` 이기 때문이다(`Workspace.tsx:926-943`).
3. 「새 대화」와 지난 대화 줄(`.wth`)에도 초점이 가지 않는다.  
   단축키도 Alt+B(목록 접기), Alt+P(파일 패널), Ctrl+P(파일 찾기)뿐이고 목록 이동은 없다(`:834`).
4. 답 아래 바뀐 파일 칩(`.cf`)도 눌러서 변경을 볼 수 없다.

화면 읽기 프로그램도 이 줄들을 버튼으로 읽지 않아, 누를 수 있다는 것을 알리지 않는다.  
마우스를 쓰는 사용자는 겪지 않는다.

**왜 문제인가**: 눌러서 동작하는 요소는 `button`(또는 `role="button"` + `tabIndex={0}` + Enter/Space 처리)이어야 키보드와 보조
기술이 알아본다.  
`div` 와 `span` 은 클릭 처리기를 달아도 초점을 받지 않는다.

**고치는 방향**: 각 줄을 `<button type="button">` 으로 바꾸고 CSS 에서 버튼 기본 모양만 지운다.  
고른 줄은 `aria-current="true"` 를 단다.  
e2e 선택자(클래스 이름 `.cf` 등, `e2e/core/workspace.spec.ts:266`, `:298`)는 그대로 둔다.  
`.wh` 는 안에 톱니 버튼이 있어 버튼 안에 버튼이 들어가므로, 이름 부분만 버튼으로 떼어 낸다.

**근거**: https://developer.mozilla.org/docs/Web/Accessibility/ARIA/Roles/button_role

#### 43. 파일 목록을 받지 못해도 「파일이 없습니다」라고 보인다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/Finder.tsx:50-63`, `Finder.tsx:131`

**한 줄 요약**: 사용자는 서버가 꺼졌거나 폴더를 읽지 못했는데도 "폴더가 비었다"는 안내를 본다.  
파일 찾기 창이 실패를 빈 목록으로 바꾸기 때문이다.

**지금 코드**: `'files' in d` 가 아니거나 예외가 나면 빈 목록을 넣는다.

```tsx
const d = await api.workspace.names(ws);
if ('files' in d) { ... return; }
} catch {
  // 아래에서 빈 목록
}
if (live) {
  setNames((n) => n ?? { files: [], more: false, at: 0 });
}
// 131
{names.files.length > 0 ? '맞는 파일이 없습니다.' : '파일이 없습니다.'}
```

**무슨 일이 생기나**:

1. 작업 공간으로 등록한 폴더를 탐색기에서 옮긴다.
2. 사용자가 Ctrl+P 로 파일 찾기 창을 연다.
3. 서버는 `/names` 에 400 과 함께 `{error: "폴더가 없습니다: <경로>"}` 를 돌려준다(`server/src/workspace/service.ts:1095-1097`).
4. 창에는 「파일이 없습니다.」가 뜬다.  
   서버가 보낸 이유 문장은 어디에도 보이지 않는다.
5. 사용자는 폴더가 비었다고 여긴다.

서버가 재시작 중이라 연결이 실패해도 같은 문구가 뜬다.  
실패한 결과는 기억하지 않으므로 창을 다시 열면 다시 요청한다.  
실패가 이어지면 매번 같은 거짓 안내가 뜬다.  
전에 받아 둔 목록이 있으면 그것을 그대로 보여 주므로 이 문구는 뜨지 않는다.

**왜 문제인가**: 실패를 정상 빈 값으로 바꾸면 사용자도 개발자도 원인을 볼 수 없다.  
서버는 이유를 `error` 에 담아 보내는데(`server/src/api/workspace.ts` 의 `WorkspaceViewError`) 화면이 버린다.  
같은 작업 공간의 폴더 찾아보기는 `browse.error` 를 그대로 보여 준다(`WorkspaceDialog.tsx:255`).

**고치는 방향**: 실패를 따로 들고 보여 준다.  
고칠 곳은 `Finder.tsx` 한 파일이다.

```tsx
const [failed, setFailed] = useState<string | null>(null);
// 'files' in d 가 아니면 setFailed(d.error), catch 면 setFailed('파일 목록을 읽지 못했습니다.')
{failed !== null ? <div className="qnone">{failed}</div> : ...}
```

**근거**: 리뷰 지침 「문제가 생겨도 원인이 드러나지 않는다」, `server/src/api/workspace.ts` 의 `WorkspaceViewError`

#### 44. 별도 창의 대화 조회가 실패해도 아무 표시 없이 옛 상태를 계속 보여 준다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/Pop.tsx:73-74`, `Pop.tsx:96`

**한 줄 요약**: 별도 파일 창을 보는 사용자는 서버와 연결이 끊겨도 알 수 없고, 바뀐 파일 점도 옛 것을 계속 본다.

**지금 코드**: 두 `catch` 모두 실패를 버린다.

```tsx
} catch {
  // 다음 조회에서 다시
} finally {
  polling.current = false;
}
// 96
.catch(() => {});
```

**무슨 일이 생기나**:

1. 에이전트가 일하는 중(`follow.live = true`)에 서버가 내려간다.
2. 별도 창은 2초마다 조회하고(`Pop.tsx:79`) 실패를 모두 삼킨다.  
   `follow` 는 마지막으로 받은 값(작업 중, 바뀐 파일 목록) 그대로 남는다.
3. 파일 패널은 계속 "작업 중" 기준으로 6초마다 펼친 폴더를 다시 읽으려 한다(`FilePanel.tsx:366-378`).  
   트리의 바뀐 파일 점도 옛 것이다.
4. 이 창에는 상단바가 없다(`web/src/main.tsx:22`).  
   대화 창이라면 보였을 연결 상태도 없어서, 사용자는 연결이 끊긴 것을 알 방법이 없다.

서버가 정상이면 겪지 않는다.  
별도 창을 다른 모니터에 띄워 두고 서버를 재시작하거나 서버가 죽으면 겪는다.

**왜 문제인가**: 다시 시도하는 것은 좋지만, 실패 사실까지 숨기면 "왜 파일이 안 바뀌지?"의 원인을 찾을 수 없다.  
대화 창과 달리 이 창에는 실패를 알릴 다른 자리가 없다.

**고치는 방향**: 연속 실패 횟수를 state 로 세고, 몇 번 넘으면 파일 패널 위에 한 줄 안내(「서버와 연결이 끊겼습니다 — 다시 시도 중」)를 띄운다.  
성공하면 지운다.  
고칠 곳은 `Pop.tsx` 의 `poll` 한 곳이다.

**근거**: 리뷰 지침 「실패해도 아무 표시가 없는 처리」

#### 45. 누르는 곳 여럿이 div/span 이라 키보드로 쓸 수 없다

- 축: E-접근성
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/FilePanel.tsx:419`, `:430`, `:446`, `:638`,
  `WorkspaceDialog.tsx:230`, `:236`, `:247`, `:259`, `:266`, `:351`, `:369`

**한 줄 요약**: 키보드만 쓰는 사용자는 작업 공간 설정 창에서 스킬/MCP 를 켤 수 없고, 폴더 트리와 폴더 찾아보기도 쓸 수 없다.  
누르는 곳이 `div`/`span`/`href` 없는 `a` 이기 때문이다.

**지금 코드**: 세 요소 모두 초점을 받지 못한다.

```tsx
// FilePanel.tsx:430
<div key={x.path} className={`fr${...}`} data-file={x.path} style={rowPad} title={x.path}>
// WorkspaceDialog.tsx:247 — href 없는 a 는 Tab 으로 갈 수 없다
<a data-go={c.path}>{c.name.replace(/[\\/]$/, '') || '/'}</a>
// WorkspaceDialog.tsx:351
<span ... className={`sk${sk.has(s.name) ? ' on' : ''}`} onClick={() => setSk(toggled(sk, s.name))}>
```

**무슨 일이 생기나**:

1. 키보드만 쓰는 사용자가 작업 공간 설정 창을 연다.
2. Tab 은 경로 칸, 찾아보기 버튼, 이름 칸, 라디오로만 간다.
3. 찾아보기의 바로가기 칩, 경로 조각, 하위 폴더 줄(`WorkspaceDialog.tsx:230-266`)에는 초점이 가지 않는다.  
   경로 칸에 경로를 직접 쳐서 Enter 를 누르는 길은 있다(`:197`).
4. 스킬과 MCP 칩(`:351`, `:369`)은 켤 다른 길이 없다.
5. 파일 패널의 폴더 트리 줄과 경로 표시(`FilePanel.tsx:419`, `:430`, `:638`)에도 초점이 가지 않는다.  
   파일은 Ctrl+P 파일 찾기로 열 수 있지만, 폴더를 펼쳐 둘러볼 수는 없다.

화면 읽기 프로그램은 트리 줄을 그냥 글로 읽어 누를 수 있다는 것도 알리지 않는다.  
마우스를 쓰는 사용자는 겪지 않는다.

**왜 문제인가**: 브라우저는 `button`, `a href`, `input` 만 기본으로 초점을 주고 Enter/Space 로 누르게 한다.  
`div` 와 `span` 은 클릭 처리기를 달아도 키보드로는 닿지 않는다.

**고치는 방향**: 항목을 `<button type="button" data-file=…>` 로 바꾼다.  
부모에 단 위임 클릭(`FilePanel.tsx:446`, `WorkspaceDialog.tsx:216-224`)은 그대로 둘 수 있다.  
스킬/MCP 는 `<button aria-pressed={on}>` 또는 체크 상자로 바꾼다.  
트리는 `role="tree"`/`"treeitem"` 과 `aria-expanded` 를 단다.  
고칠 곳은 두 파일, 열한 군데다.

**근거**: https://react.dev/reference/react-dom/components/common#handling-events,
https://www.w3.org/WAI/ARIA/apg/patterns/treeview/

#### 46. 단축키로 보내면 「보내는 중」 막기를 건너뛰어 같은 질문이 두 번 접수된다

- 축: E-경쟁 상태
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/AskForm.tsx:57`, `:153-157`,
  `web/src/screens/research/Detail.tsx:104`, `:134`, `:174-178`

**한 줄 요약**: Ctrl+Enter 를 두 번 누르면 같은 리서치가 두 건 대기열에 들어가 토큰이 두 배로 든다.  
버튼만 막고 보내기 함수 자체는 막지 않기 때문이다.

**지금 코드**: `submit` 과 `submitFollowup` 이 `busy`/`sending` 을 보지 않는다.

```tsx
// AskForm.tsx
const submit = async () => {          // busy 를 보지 않는다
  ...
  setBusy(true);
const onKey = (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
    e.preventDefault();
    void submit();
// Detail.tsx
const submitFollowup = async () => { if (!ready) { return; } ... setSending(true);  // sending 을 보지 않는다
const toIssueDraft = async (id: number) => { ... }                                  // 막는 상태가 없다
```

**무슨 일이 생기나**:

1. 새 질문 칸에서 Ctrl+Enter 를 누른다.  
   응답이 오기 전에 한 번 더 누른다.
2. 「질문하기」 버튼은 흐려지지만, 키 입력은 버튼을 거치지 않고 `submit()` 을 바로 부른다.  
   입력칸은 응답이 와야 비워지므로 두 번째도 같은 질문을 보낸다.
3. 서버는 새 질문의 중복을 확인하지 않는다(`server/src/research/service.ts:173-240`).  
   같은 질문으로 리서치 두 건이 대기열에 들어가고 토큰이 두 배로 든다.

이어서 질문 칸의 Enter, 「이슈 초안으로」 연타는 서버가 두 번째를 막는다.  
같은 스레드의 앞 질문이 진행 중이면 「이 스레드의 이전 질문이 아직 진행 중입니다.」로 거부한다.  
그래서 두 건이 되지는 않지만, 방금 보낸 사용자는 빨간 오류 토스트를 본다.  
「이슈 초안으로」는 버튼조차 막지 않는다.  
리서치가 꺼져 있을 때(`enabled` false)도 Ctrl+Enter 는 요청을 보내고, 서버가 비활성이라며 거부한다.

**왜 문제인가**: 막는 조건이 버튼의 `disabled` 속성에만 있다.  
같은 동작으로 가는 다른 길(키보드)은 그 조건을 모른다.  
같은 파일의 `saveRoutine` 은 함수 첫 줄에서 `savingRoutine` 을 보고(`AskForm.tsx:102`), 작업 공간의 `send` 는 `sendingRef` 로 막는다.  
같은 화면 앱 안에서 막는 방식이 이미 갈라져 있다.

**고치는 방향**: 보내는 함수 첫 줄에서 막는다.  
state(화면에 보이는 값을 React 가 기억하는 칸)는 같은 이벤트 안에서 아직 옛 값일 수 있으므로 ref(값을 기억하지만 바뀌어도 화면을 다시 그리지 않는 칸)로 막는다.  
고칠 곳은 `submit`, `submitFollowup`, `toIssueDraft` 세 함수다.

```tsx
const sendingRef = useRef(false);
const submit = async () => {
  if (sendingRef.current || !enabled) { return; }
  sendingRef.current = true;
  setBusy(true);
  try { ... } finally { sendingRef.current = false; setBusy(false); }
};
```

**근거**: https://react.dev/learn/responding-to-events , `web/.claude/skills/review-react/SKILL.md`(리뷰
원칙)

#### 47. 스레드를 잠깐 못 읽으면 「없는 스레드」로 보고 맨 위 스레드로 옮겨 버린다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:98-102`, `:114-118`

**한 줄 요약**: 알림 링크로 리서치 탭을 연 순간 연결이 한 번 끊기면, 사용자는 링크의 스레드 대신 엉뚱한 맨 위 스레드를 본다.  
"스레드가 지워졌다(404)"와 "연결이 잠깐 끊겼다"를 같은 `null` 로 합치기 때문이다.

**지금 코드**: `catch` 가 연결 실패를 404 와 같은 `null` 로 바꾸고, 아래에서 맨 위로 옮긴다.

```tsx
try {
  d = await api.research.thread(id, after, THREAD_EVENT_LIMIT);   // 404 면 null 을 준다
} catch {
  d = null;                                                       // 연결 실패도 null 로 바꾼다
}
...
toast(`리서치 #${id} 를 불러오지 못했습니다. 잠시 뒤 다시 시도합니다.`, 'err');
const first = ovRef.current?.threads?.[0];
if (dataRef.current === null && first !== undefined && first.id !== id) {
  selectThread(first.id);
}
```

**무슨 일이 생기나**:

1. 사용자가 알림의 링크(`/research#r=123`)로 탭을 연다.
2. 목록은 받았지만 스레드 조회가 서버 재시작 등으로 한 번 실패한다.
3. 토스트는 "잠시 뒤 다시 시도합니다"라고 한다.  
   그러나 바로 맨 위 스레드로 옮기고 주소도 `#r=<맨 위>` 로 바꾼다.
4. 스레드 123 은 다시 시도하지 않는다.  
   사용자는 링크가 엉뚱한 스레드를 열었다고 느낀다.

화면에 아직 스레드가 하나도 없을 때(`dataRef.current === null`), 곧 탭을 처음 열 때만 겪는다.  
다른 스레드를 보던 중에 실패하면 옮기지 않고 목록 조회가 다시 시도한다(`:191-193`).

**왜 문제인가**: 실패의 종류를 `catch` 에서 지워 버려서 뒤의 코드가 구분할 수 없다.  
다른 화면은 이미 둘을 나눈다.  
에이전트 화면은 없는 세션을 응답의 `session === null` 로 알고 대표 세션으로 옮긴다(`web/src/screens/agent/Agent.tsx:200-215`).  
연결 실패는 알림만 하고 다음 목록 조회가 다시 시도한다(`:190-198`).  
작업 공간 화면도 연결 실패를 `undefined`, 없는 대화를 `null` 로 나눈다(`web/src/screens/workspace/Workspace.tsx:233`).

**고치는 방향**: 연결 실패는 `'error'`, 404 는 `null` 처럼 다른 값으로 돌려준다.  
"맨 위로 옮기기"는 404 일 때만 한다.  
고칠 곳은 `loadThread` 의 `catch` 와 그 아래 분기 한 군데다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 48. 목록 조회가 겹치면 늦게 온 옛 응답이 새 목록을 덮는다

- 축: E-경쟁 상태
- 심각도: Warning
- 확신: 중간
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:171-180`, `:204-206`

**한 줄 요약**: 사용자는 끝난 리서치가 목록에서 잠깐 다시 "조사 중"으로 돌아가는 것을 볼 수 있다.  
스레드 목록 조회에는 "나중에 보낸 것만 반영" 장치가 없기 때문이다.

**지금 코드**: 응답이 오면 언제 보낸 것인지 보지 않고 바로 넣는다.

```tsx
const loadOverview = async () => {
  let d: ResearchOverview;
  try {
    d = await api.research.overview(OVERVIEW_LIMIT);
  } catch {
    return;
  }
  ovRef.current = d;      // 언제 보낸 응답인지 보지 않는다
  setOverview(d);
```

**무슨 일이 생기나**: `loadOverview` 는 여러 곳에서 겹쳐 불린다.  
15초 타이머(`:217`), 상태 이벤트마다의 400ms 타이머(`:243-246`, `:253`), 다시 연결(`:259`), 질문 접수와 루틴 실행 뒤(`:301`, `:312`)다.

1. 리서치가 끝나 상태 이벤트가 온다.  
   목록 조회 A 가 나간다.
2. 거의 같은 때 15초 타이머의 조회 B 가 나간다.
3. 서버 순서가 바뀌어 "조사 중"이 담긴 A 가 "완료"가 담긴 B 뒤에 도착한다.
4. 목록이 "조사 중"으로 돌아가고, 다음 주기(최대 15초)까지 그대로다.

목록과 스레드를 비교하는 코드(`:196-201`)도 옛 목록을 보고 스레드를 다시 읽는다.  
루틴 목록(`:204-206`)도 같다.  
두 응답이 거의 같은 때 나가고 순서가 뒤바뀔 때만 생기므로 드물다.  
실행해 재현하지는 않았다.

**왜 문제인가**: 같은 파일의 스레드 조회(`threadSeq`/`appliedSeq`)와 대상 프로젝트 조회(`refreshSeq`, `ask-state.ts:114-121`)는 순번으로 막는다.  
에이전트 화면의 목록 조회도 막는다(`web/src/screens/agent/Agent.tsx:264-272`).  
이 조회만 빠졌다.

**고치는 방향**: 에이전트 화면처럼 순번을 둔다.  
고칠 곳은 `loadOverview` 와 `loadRoutines` 두 함수다.

```tsx
const my = ++ovSeq.current;
...
if (my < ovApplied.current) { return; }
ovApplied.current = my;
```

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 49. 목록/루틴 조회가 실패해도 아무 표시가 없다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:173-177`, `:205-209` (같은 판단:
  `web/src/screens/agent/Agent.tsx:266-270`)

**한 줄 요약**: 서버가 오류를 내는 동안 사용자는 멈춘 목록을 최신인 줄 알고 본다.  
목록을 못 읽으면 조용히 옛 목록을 그대로 두기 때문이다.

**지금 코드**: 두 `catch` 모두 아무것도 남기지 않는다.

```tsx
try {
  d = await api.research.overview(OVERVIEW_LIMIT);
} catch {
  return;
}
...
try {
  setRoutines((await api.routines.list()).routines ?? []);
} catch {
  // 다음 주기에 다시
}
```

**무슨 일이 생기나**:

1. 서버가 목록 조회에 오류(500)를 계속 낸다.
2. 스레드 목록, 상태 배지, 「실행 중」 표시가 마지막으로 받은 값에서 멈춘다.  
   리서치가 끝나도 목록은 계속 "조사 중"이다.
3. 상단 「실시간」 칩은 SSE 연결만 보므로(`web/src/ui/TopBar.tsx:93`) 초록으로 남을 수 있다.  
   사용자는 화면이 멈췄다는 것을 알 방법이 없다.

처음부터 실패하면 목록 자리에 회색 자리표시(skeleton)만 계속 돈다.  
에이전트 화면 목록(`Agent.tsx:266-270`)도 같은 방식이다.  
서버가 정상이면 겪지 않는다.

**왜 문제인가**: 실패를 알리지 않는 `catch` 는 문제가 생겨도 원인을 숨긴다.  
같은 화면의 스레드 조회는 실패를 토스트로 알리는데(`:110-113`), 목록은 알리지 않는다.  
같은 화면 안에서 실패 안내가 이미 두 방식이다.

**고치는 방향**: 연속 실패가 처음 생길 때 한 번만 토스트를 띄우거나, 목록 머리에 "갱신 실패 - 마지막 성공 hh:mm" 한 줄을 둔다.  
스레드 조회의 `failedId` 와 같은 방법으로 반복 알림을 막는다.  
고칠 곳은 리서치 화면 두 군데, 에이전트 화면 한 군데다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 50. 스레드를 바꾸는 중에는 「이어서 질문」이 아무 말 없이 무시된다

- 축: E-실패 표시 없음
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Detail.tsx:104-107`, `:134-137`, `:151-153`, `:263`,
  `web/src/screens/research/Research.tsx:329`

**한 줄 요약**: 사용자는 이어서 질문을 보냈다고 여기지만 아무 일도 일어나지 않는다.  
버튼은 눌리는데 함수 첫 줄에서 그냥 돌아가기 때문이다.

**지금 코드**: `ready` 가 false 면 `submitFollowup` 이 말없이 돌아가는데, 버튼의 `disabled` 는 `ready` 를 보지 않는다.

```tsx
// Research.tsx
<Detail data={data} ready={data.id === selRoot} ... />
// Detail.tsx
const submitFollowup = async () => {
  if (!ready) {
    return;
  }
...
<button ... id="fuBtn" disabled={active || sending} onClick={() => void submitFollowup()}>
```

**무슨 일이 생기나**: `ready` 는 "보이는 스레드가 고른 스레드인가"다.

1. 사용자가 목록에서 다른 스레드를 누른다.  
   새 스레드를 읽는 동안 옛 스레드가 흐리게 남는다.
2. 새 스레드 조회가 실패하면 옛 스레드가 다음 목록 조회(최대 15초)까지 그대로 남는다(`Research.tsx:191-193`).
3. 사용자가 보이는 스레드에 이어서 질문을 쓰고 Enter 를 누른다.  
   아무 일도 일어나지 않는다.  
   입력도 지워지지 않고 토스트도 없다.

「중단」, 「이슈 초안으로」도 같다(`Detail.tsx:134-137`, `:151-153`).  
조회가 성공하면 1번의 흐린 상태는 짧게 지나가므로, 주로 조회가 실패하거나 느릴 때 겪는다.

**왜 문제인가**: 동작을 막는 이유가 화면에 드러나지 않는다.  
버튼이 눌리는 모양인데 결과가 없으면 사용자는 버그로 본다.

**고치는 방향**: `ready` 가 false 면 버튼을 `disabled` 로 두고 입력칸 위 안내(`#fuQ`)에 "스레드를 불러오는 중"을 쓴다.  
함수 안의 `if (!ready)` 는 지키되 토스트로 이유를 알린다.  
고칠 곳은 `Detail.tsx` 의 세 함수와 버튼 하나다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 51. 한 번 실패한 조회를 기억해 두고 다시 시도하지 않는다

- 축: E-에러 처리
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/ask-state.ts:68-81`,
  `web/src/screens/research/ActivityLog.tsx:88-95`

**한 줄 요약**: 연결이 잠깐 끊긴 사이 한 번 실패하면, 사용자는 페이지를 새로 읽기 전까지 브랜치를 고를 수 없고 로그 본문도 볼 수 없다.  
실패 결과를 "이미 읽음"과 같이 기억하기 때문이다.

**지금 코드**: 첫 줄의 `!== undefined` 와 `details.has(e.id)` 가 실패 기록도 "이미 있음"으로 본다.

```tsx
// ask-state.ts
const loadBranches = async (p: string) => {
  if (branchRef.current[p] !== undefined) {
    return;                       // 실패 기록도 "이미 있음"으로 본다
  }
  ...
  } catch (e) {
    put({ defaultBranch: null, branches: [], error: errorText(e), loading: false });
// ActivityLog.tsx
if (details.has(e.id) || (e.detail !== null && e.detail !== '')) {
  return;
}
...
.catch(() => setDetails((m) => new Map(m).set(e.id, '(조회 실패)')));
```

**무슨 일이 생기나**:

1. 서버가 잠깐 끊긴 사이 「프로젝트 추가」로 프로젝트 칩을 고른다.  
   브랜치 조회가 실패한다.
2. 칩의 브랜치 칸에는 "기본"만 보인다.  
   펼치면 「기본 브랜치」와 「＋ 다른 브랜치도 함께 조사 (비교)」만 있다(`view.ts:107-112`).  
   실패 이유(`error`)는 저장만 하고 화면 어디에도 보이지 않는다.
3. 칩을 빼고 다시 넣어도, 탭을 다시 열어도 브랜치 목록은 돌아오지 않는다.  
   `refreshProjects` 가 `loadBranches` 를 부르지만(`ask-state.ts:134`) 첫 줄에서 돌아간다.
4. 다른 브랜치를 조사하려면 페이지를 새로 읽어야 한다.

활동 로그 줄도 본문 조회가 한 번 실패하면 "(조회 실패)"가 남고, 접었다 다시 펼쳐도 다시 읽지 않는다.  
첫 조회가 성공하면 겪지 않는다.

**왜 문제인가**: "읽는 중", "읽음", "실패"를 같은 "기록 있음"으로 다룬다.  
실패는 일시적일 수 있는데 영구 결과처럼 굳는다.

**고치는 방향**: 실패한 항목은 기억에서 지우거나(`error !== null` 이면 다시 읽기), 칩/줄에 「다시 시도」를 둔다.  
고칠 곳은 `loadBranches` 첫 줄과 `ActivityLog.tsx` 의 `toggle` 두 군데다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 52. 스레드/루틴/접기 머리/로그 줄을 키보드로 누를 수 없다

- 축: E-접근성
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Lists.tsx:94`, `:106`, `:190`,
  `web/src/screens/research/AskForm.tsx:163`, `web/src/screens/research/ActivityLog.tsx:145` (같은 판단:
  `web/src/screens/agent/Agent.tsx:581`, `web/src/screens/agent/Timeline.tsx:126`)

**한 줄 요약**: 키보드만 쓰는 사용자는 리서치 스레드를 고를 수 없어 이 화면 본문을 거의 쓸 수 없다.  
누르는 목록 항목이 `<div onClick>` 이라 Tab 으로 갈 수 없고 Enter 로 고를 수 없기 때문이다.

**지금 코드**: 다섯 요소 모두 `div` 에 `onClick` 만 달았다.

```tsx
// Lists.tsx
<div className={`titem st-${...} ${selected ? 'sel' : ''}`} onClick={() => onSelect(t.id)}>
<div className="ri" onClick={() => onEdit(r)} title={r.question}>
<div className={`sec fold ${open ? '' : 'shut'}`} id="rsec" ... onClick={toggle} title="접기/펴기">
// AskForm.tsx
<div className="askhd" onClick={toggleOpen} title="접기/펴기">
// ActivityLog.tsx
<div className={`ln k-${e.kind} ${has ? 'has' : ''}`} data-id={e.id} onClick={() => has && onToggle(e)}>
```

**무슨 일이 생기나**:

1. 키보드만 쓰는 사용자가 「리서치」 탭(Alt+3)에서 Tab 을 누른다.
2. 초점은 스레드 목록 줄(`.titem`)을 건너뛴다.  
   탭을 열 때 맨 위 스레드는 저절로 열리지만(`Research.tsx:181-189`), 다른 스레드로는 옮길 수 없다.  
   이 화면의 본문은 스레드를 골라야 보이므로, 지난 리서치 결과를 거의 볼 수 없다.
3. 루틴 줄에서는 ↗, ▶, ⏸, ✕ 버튼으로는 초점이 가지만, 루틴을 고쳐 쓰는 이름 부분(`.ri`)으로는 가지 않는다(`Lists.tsx:106-126`).
4. 「새 리서치」와 「루틴」 접기 머리, 활동 로그 줄의 본문 펼치기도 마찬가지다.

화면 읽기 프로그램은 이것들을 누를 수 있는 것으로 읽지 않는다.  
에이전트 화면의 세션 목록(`Agent.tsx:581`)과 하위 작업 줄(`Timeline.tsx:126`)도 같다.  
마우스를 쓰는 사용자는 겪지 않는다.

**왜 문제인가**: `div` 는 초점을 받지 않고 Enter/Space 에 반응하지 않는다.  
같은 줄의 다른 버튼(▶, ⏸, ✕)은 `<button>` 이라 되는데 가장 중요한 "고르기"만 빠졌다.

**고치는 방향**: 누르는 영역을 `<button type="button">` 으로 바꾸고 CSS 로 모양을 맞춘다.  
고른 스레드에는 `aria-current="true"`, 접기 머리에는 `aria-expanded` 를 단다.  
바꿀 수 없으면 `role="button"`, `tabIndex={0}`, `onKeyDown` 을 함께 단다.  
고칠 곳은 리서치 화면 다섯 군데, 에이전트 화면 두 군데다.

**근거**: https://developer.mozilla.org/docs/Web/Accessibility/ARIA/Reference/Roles/button_role
#### 53. 요일을 누른 순서대로 저장돼 「평일」이 「화·수·목·금·월」로 보인다

- 축: E-틀린 표시
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/ask-state.ts:191-192`, `web/src/screens/research/view.ts:122-130`

**한 줄 요약**: 요일 하나를 껐다 다시 켠 사용자는 루틴 목록에서 「평일」 대신 「화·수·목·금·월」을 본다.  
누른 순서가 그대로 저장되고, 이름표 함수는 월요일부터 차례로 든 값만 「평일」로 알아보기 때문이다.

**지금 코드**: 16줄은 다시 켠 요일을 목록 끝에 붙이고, 18줄은 문자열이 정확히 같을 때만 「평일」로 본다.

```tsx
// ask-state.ts
const toggleDay = (d: string) =>
  setRoutine((f) => (f === null ? f : { ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] }));
// view.ts
if (days.join() === 'MON,TUE,WED,THU,FRI') {
  return '평일';
}
```

**무슨 일이 생기나**:

1. 리서치 탭에서 「예약」을 연다.  
   새 루틴의 요일은 `WEEKDAYS`(월~금)로 시작한다(`ask-state.ts:171`).
2. 「월」을 잘못 눌러 껐다가 다시 켠다.  
   값이 `['TUE','WED','THU','FRI','MON']` 가 된다.
3. 저장하면 화면은 `days.join(',')` 로 `TUE,WED,THU,FRI,MON` 을 보낸다(`AskForm.tsx:133`).  
   서버 `dayList`(`server/src/routine/routine.ts:49-55`)는 겹침과 모르는 값만 거르고 순서는 그대로 저장한다.
4. 루틴 목록(`Lists.tsx:109`)에 「평일 09:00」 대신 「화·수·목·금·월 09:00」이 뜬다.  
   수정 폼의 칩은 `DAY_KEYS` 순서로 그리므로(`AskForm.tsx:268`) 월~일로 바르게 보인다.

요일을 월요일부터 차례로 누르거나 기본값을 그대로 두면 겪지 않는다.  
실행 시각 판정(`isDue`, `nextRun`)은 `includes` 로 보므로 루틴은 제때 돈다.  
틀리는 것은 표시뿐이다.

**왜 문제인가**: 요일 목록의 순서가 사용자가 누른 순서에 달려 있다.  
그런데 `daysLabel` 은 월요일부터 차례로 들어 있다고 가정하고 문자열을 그대로 비교한다.  
서버가 돌려주는 요일 순서(`RoutineList.days`)도 있지만, 화면은 쓰지 않고 `DAY_KEYS` 를 따로 둔다.

**고치는 방향**: 켜고 끌 때 `DAY_KEYS` 순서로 다시 거른다(`toggleDay` 한 곳).

```tsx
const next = f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d];
return { ...f, days: DAY_KEYS.filter((k) => next.includes(k)) };
```

`daysLabel` 도 순서와 상관없이 집합으로 비교한다.  
그러면 이미 섞인 순서로 저장된 평일 루틴도 「평일」로 보인다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 54. 홈에서 서버 조회가 실패하면 「0건」, 「정상」, 「확인을 기다리는 작업 없음」으로 보인다

- 축: E-실패가 드러나지 않음
- 심각도: Warning
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/home/Home.tsx:37-43`, `web/src/screens/home/Home.tsx:64-78`,
  `web/src/screens/home/view.ts:60-143`

**한 줄 요약**: 서버 조회가 실패해도 홈의 숫자 칸은 「0건」과 「정상」을 보여서, 사용자는 할 일이 없다고 믿는다.  
실패한 응답을 「빈 값」으로 바꿔 계산하기 때문이다.

**지금 코드**: `quiet` 가 모든 실패를 null 로 바꾸고, `kpis` 는 그 null 을 빈 목록으로 읽는다.

```tsx
// Home.tsx:37-43 — 어떤 실패든 null 로 바꾼다
const quiet = async <T,>(call: () => Promise<T>): Promise<T | null> => {
  try { return await call(); } catch { return null; }
};
// view.ts:69-70, 119-121 — null 이면 빈 목록으로 계산한다
const ports = d.platform?.ports ?? [];
value: String(ports.length - badPorts.length),           // '0'
small: ` / ${ports.length} 정상`,                         // ' / 0 정상'
sub: badPorts.length ? ... : '메신저 · 코딩 에이전트',    // 문제없을 때의 글
```

**무슨 일이 생기나**: 서버가 잠깐 바쁘거나 한 API 가 500 을 내면 아래처럼 보인다.

1. 연동 칸: 「0 / 0 정상 · 메신저 · 코딩 에이전트」.  
   빨간 표시(hot)도 없다.
2. 확인 대기 칸(이슈 개요 첫 조회 실패 시): 「0 건 · 내 확인을 기다리는 작업 없음」.  
   실제로는 설계 확인을 기다리는 이슈가 있어도 사용자는 할 일이 없다고 믿는다.
3. 진행 중 이슈 칸(이슈 개요 첫 조회 실패 시): 「0 / 1 · 유휴」.
4. 리서치 칸: 「유휴 · 스레드 0개」.
5. 구독 사용률 칸: 「—」 아래에 「구독 API 를 못 읽어 토큰 합계로 추정」.  
   실제로는 사용량 조회 자체가 실패했다.

`loadRest` 는 일곱 조회를 모두 `quiet` 로 감싸므로 `Promise.all` 은 실패하지 않는다(`Home.tsx:65-74`).  
그래서 모든 조회가 실패해도 `rest` 는 null 로 채운 객체가 되고, 뼈대 대신 위 숫자가 그려진다(`Home.tsx:93`).  
같은 화면 아래 카드는 같은 상황에서 「상태 조회 실패」(`Home.tsx:280`), 「사용량 조회 실패」(`Home.tsx:338`)라고 쓴다.  
한 화면의 위쪽은 「정상」, 아래쪽은 「실패」로 서로 다른 말을 한다.  
또 이슈 개요는 실패하면 앞 값을 그대로 두는데(`Home.tsx:60-62`), 나머지는 실패하면 null 로 지운다(`Home.tsx:74`).  
실패를 다루는 규칙이 칸마다 다르다.  
서버가 답하는 동안은 겪지 않고, 다음 조회가 성공하면 제대로 돌아온다.

**왜 문제인가**: 「값이 없음」과 「값을 못 받음」은 다른 뜻이다.  
둘을 같은 null 로 섞으면 계산 함수(`kpis`)는 구분할 수 없어 「없음 = 0 = 정상」으로 그린다.  
실패가 화면에 남지 않으니 원인도 찾기 어렵다.

**고치는 방향**: `kpis` 가 「못 받음」을 알 수 있게 한다.  
예를 들어 받지 못한 칸은 `value: '—'`, `sub: '조회 실패'` 로 그리고 `hot` 을 켠다(사용률 칸은 이미 `'—'` 를 쓴다).  
확인 대기 칸은 이슈 개요와 작업 공간 중 하나라도 못 받았으면 「0」 대신 「—」 를 보인다.  
실패 때 앞 값을 둘지 지울지도 한 가지로 정한다.  
고칠 곳은 `Home.tsx` 의 두 조회 함수와 `view.ts` 의 `kpis` 다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`, 이 저장소 지침의 「실패해도
아무 표시가 없는 처리」

#### 55. 홈의 이슈 개요는 늦게 온 옛 응답이 새 응답을 덮을 수 있다

- 축: E-경쟁 상태
- 심각도: Warning
- 확신: 중간
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/home/Home.tsx:58-63`, `web/src/screens/home/Home.tsx:79`,
  `web/src/screens/home/IssueCard.tsx:40`

**한 줄 요약**: 홈에서 「중단」을 누른 사용자가 「중단됨」을 본 뒤 세션이 다시 「수정 중」으로 돌아가는 것을 볼 수 있다.  
10초 주기 조회와 버튼 뒤 조회가 겹치면, 먼저 보낸 요청의 답이 나중에 도착해 화면을 옛 상태로 되돌린다.

**지금 코드**: `loadOverview` 는 응답 순서를 보지 않고 `setOv` 하고, `IssueCard` 는 버튼 뒤 0.8초에 같은 함수를 또 부른다.

```tsx
// Home.tsx:58-63 — 응답이 오면 순서를 보지 않고 바로 넣는다
const loadOverview = async () => {
  const d = await quiet(() => api.agentOverview(40));
  if (d !== null) {
    setOv(d);
  }
};
// IssueCard.tsx:40 — 버튼 뒤 0.8초에 또 부른다
const later = () => setTimeout(reload, 800);
```

**무슨 일이 생기나**: `IssueCard` 의 `reload` 는 홈의 `loadOverview` 다(`Home.tsx:156`).

1. 10초 주기 조회 A 가 나간다.  
   서버가 바빠 응답이 느리다.
2. 사용자가 「중단」을 누른다.  
   0.8초 뒤 조회 B 가 나가고 빨리 돌아와 「중단됨」을 그린다.
3. 그 뒤에 A 의 응답(중단 전 상태)이 도착해 세션이 다시 「수정 중」으로 보인다.
4. 다음 10초 조회까지 사용자는 중단이 안 된 줄 알고 또 누를 수 있다.

`later()` 는 「중단」과 명령 보내기 두 곳이 부른다.  
주기 조회의 응답이 버튼 뒤 조회보다 늦게 올 때만 생기고, 다음 10초 조회가 바로잡는다.  
실제로 재현해 보지는 않았다.

**왜 문제인가**: 비동기 요청의 응답은 보낸 순서대로 온다는 보장이 없다.  
설정 탭의 `AutomationCard.tsx:68-79` 는 요청마다 번호(`seq`)를 붙여 마지막 요청의 답만 받는데, 홈에는 그 장치가 없다.

**고치는 방향**: `loadOverview` 에 요청 번호를 붙여 가장 최근 요청의 답만 `setOv` 한다.  
고칠 곳은 `loadOverview` 한 곳이다.

```tsx
const seq = useRef(0);
const loadOverview = async () => {
  const my = ++seq.current;
  const d = await quiet(() => api.agentOverview(40));
  if (d !== null && my === seq.current) setOv(d);
};
```

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data (경쟁 상태 설명)

#### 56. 에이전트 설정을 못 불러와도 아무 표시가 없고, 체크 상자는 모르는 상태에서 눌린다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/settings/AgentCard.tsx:76-85`,
  `web/src/screens/settings/AgentCard.tsx:112-117`, `web/src/screens/settings/AgentCard.tsx:161`,
  `web/src/screens/settings/AgentCard.tsx:169`

**한 줄 요약**: 첫 조회가 실패하면 사용자는 서브 에이전트와 팀 에이전트가 꺼져 있다고 잘못 믿는다.  
빈 선택 상자와 꺼진 체크 상자만 남고 오류 글이 없어서, 실패인지 설정이 꺼진 것인지 알 수 없다.

**지금 코드**: 81줄에서 실패를 조용히 끝내고, 161줄의 체크 상자는 값을 모를 때 「꺼짐」으로 그린다.

```tsx
// AgentCard.tsx:78-82 — 실패하면 조용히 끝낸다
try {
  d = await api.agentModels();
} catch {
  return;
}
// AgentCard.tsx:161 — 불러오기 전·실패 뒤에도 눌리고, '꺼짐'으로 보인다
<input type="checkbox" id="subagentsChk" checked={info?.subagents ?? false} onChange={...} />
```

**무슨 일이 생기나**: 서버가 서브 에이전트를 「허용」으로 두고 있는데 조회가 실패했다고 하자.

1. 화면은 네 단계(기획, 개발, 테스트, 리뷰)의 모델 상자가 비고, 「서브 에이전트 허용」 체크가 꺼진 채로 보인다.  
   「저장」 버튼도 까닭 없이 꺼져 있다(171줄, `edit === null`).  
   오류 글은 없다.
2. 사용자는 꺼져 있다고 믿는다.  
   실제로는 토큰을 많이 쓰는 서브 에이전트가 계속 허용 상태다.
3. 체크 상자는 `disabled` 가 없어 눌린다.  
   꺼진 칸을 누르면 「켜기」를 보내고, 뒤이은 다시 읽기가 성공해야 화면이 바뀐다(`AgentCard.tsx:104-117`).

이 카드는 주기 조회가 없다.  
탭을 다시 열거나 구성 묶음을 가져와 `reload` 가 오르기 전까지 이 상태가 그대로 남는다(`Settings.tsx:20`).

**왜 문제인가**: 실패를 삼키면 화면은 「기본값」을 진짜 값처럼 보여 준다.  
설정 탭의 `AutomationCard.tsx:208` 은 `info === null` 이면 체크 상자를 막는데, 이 카드는 막지 않는다.

**고치는 방향**: 조회 실패를 state(React 가 기억하는 값, 바뀌면 화면을 다시 그린다)로 들고 「설정을 읽지 못했습니다」를 보인다.  
`info === null` 동안 두 체크 상자를 `disabled` 로 둔다.  
고칠 곳은 `Models` 의 `load` 와 체크 상자 두 개다.

**근거**: 이 저장소 지침의 「에러를 삼키는 catch, 실패해도 아무 표시가 없는 처리」

#### 57. 메신저 알림 카드는 첫 조회가 실패하면 「불러오는 중」 모양이 계속 남고, 동시 저장을 하나만 기억한다

- 축: E-에러 삼키기, 경쟁 상태
- 심각도: Warning
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/Messenger.tsx:102-123`, `web/src/screens/Messenger.tsx:142-146`,
  `web/src/screens/Messenger.tsx:165`

**한 줄 요약**: 알림 조회가 실패하면 사용자는 끝없이 도는 회색 뼈대만 보고, 두 알림을 빨리 바꾸면 저장이 끝나기 전에 다시 누를 수 있다.  
실패와 로딩을 구분하지 않고, 「저장 중」을 한 칸만 기억하기 때문이다.

**지금 코드**: 107-109줄이 실패를 버리고, 103줄의 `saving` 은 저장 중인 칸을 하나만 든다.

```tsx
// Messenger.tsx:104-110 — 실패하면 아무것도 하지 않는다
const load = async () => {
  try {
    setD(await api.messengerNotify());
  } catch {
    // 처음 조회가 실패하면 뼈대를 그대로 둔다 ...
  }
};
// Messenger.tsx:103, 113, 120 — 저장 중인 칸을 하나만 기억한다
const [saving, setSaving] = useState<string | null>(null);
setSaving(key); ... finally { setSaving(null); }
```

**무슨 일이 생기나**:

- 서버가 이 API 에 계속 실패하면, 알림 카드는 회색 막대(뼈대) 두 줄을 끝없이 보인다.  
  바로 위의 연결 상태 카드(같은 파일 `ConnectionCard`)는 같은 상황에서 「상태 조회 실패」라고 쓴다.
- 「이슈 에이전트」 알림을 끄고 곧바로 「리서치」 알림을 끄면 `saving` 이 리서치 쪽으로 바뀐다.  
  그 순간 이슈 에이전트 체크 상자의 잠금이 먼저 풀린다.  
  이슈 에이전트 저장이 끝나면 `finally` 의 `setSaving(null)` 이 리서치 체크 상자의 잠금까지 푼다.  
  리서치 저장이 끝나기 전에 또 누를 수 있다.
- 저장마다 `await load()` 를 부르고 20초 주기 조회도 돌지만 순서 번호가 없다.  
  먼저 보낸 조회의 답이 나중에 도착하면 방금 바꾼 체크가 잠깐 옛 값으로 돌아간다(확신 중간).

두 번째 항목은 두 알림을 저장 응답이 오기 전에 연달아 바꿀 때만 생긴다.

**왜 문제인가**: 「아직 안 옴」과 「못 받음」을 같은 null 로 두면 화면이 실패를 말할 방법이 없다.  
여러 칸을 따로 저장할 수 있는 화면에서 「저장 중」 표시를 값 하나로 두면 한 칸의 완료가 다른 칸의 잠금을 푼다.

**고치는 방향**: 같은 파일의 `Loaded<T>`(로딩/실패/성공 세 상태) 모양을 이 카드에도 쓴다.  
저장 중 표시는 `Set<string>`(저장 중인 key 모음)으로 들거나, 저장 중에는 카드 전체를 잠근다.  
조회에 요청 번호를 붙여 마지막 요청의 답만 넣는다.  
고칠 곳은 `NotifyCard` 한 곳이다.

**근거**: 이 저장소 지침의 「실패해도 아무 표시가 없는 처리」,
https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 58. 불러오기에 실패해도 화면에 아무 표시가 없다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/SystemCard.tsx:44`, `:50-54`,
  `web/src/screens/settings/ProjectsCard.tsx:25-29`,
  `web/src/screens/settings/ProjectSettings.tsx:43-47`

**한 줄 요약**: 설정 탭에서 조회가 실패하면 사용자는 「불러오는 중」이나 「프로젝트 없음」을 보고, 재시작 버튼은 눌러도 아무 일이 없다.  
네 곳이 서버 오류를 버리고 끝내기 때문이다.

**지금 코드**: 네 곳 모두 `catch` 에서 아무것도 하지 않고 돌아간다.

```tsx
// SystemCard.tsx:44
api.status().then(setSt, () => {});
// SystemCard.tsx:50-54 (재시작 버튼)
try { s = await api.status(); } catch { return; }
// ProjectsCard.tsx:25-29
try { d = await api.projects.list(); } catch { return; }
// ProjectSettings.tsx:43-47
try { v = await api.projectSettings.get(path); } catch { return; }
```

**무슨 일이 생기나**:

- 시스템 카드: 상태 조회가 한 번 실패하면 실행 정보 자리에 회색 막대(불러오는 중)가 끝없이 남는다.  
  재시작 버튼은 `st?.supervised === true` 일 때만 그리므로 아예 나타나지 않는다(`SystemCard.tsx:216`).  
  상태는 처음에 한 번만 읽어서 다시 읽는 길도 없다.
- 재시작 버튼: 누른 순간 상태 조회가 실패하면 확인 창도, 안내도 없이 아무 일도 일어나지 않는다.
- 대상 프로젝트 카드: 처음 조회가 실패하면 목록이 비고 개수 자리에 「0」이 보인다(`list?.length ?? 0`).  
  사용자는 프로젝트가 없다고 믿는다.
- 프로젝트 설정 칸: 조회가 실패하면 입력칸이 빈 채로 남고 「저장」이 영영 꺼져 있다(`view === null`).  
  이유가 안 보인다.

서버가 답하는 동안은 겪지 않는다.

**왜 문제인가**: 같은 영역의 다른 카드(MCP, 스킬, 연동, 설치 점검)는 실패하면 「조회 실패」를 그린다.  
이 네 곳만 오류를 삼켜, 실패와 「빈 목록」/「아직 불러오는 중」을 구분할 수 없다.

**고치는 방향**: 다른 카드처럼 state 에 `'failed'` 를 두고 「조회 실패 · 다시 시도」를 그린다.  
대상 프로젝트는 「이전 칩을 그대로 둔다」는 지금 동작을 지키되, 처음 실패(`list === null`)일 때만 실패 문구를 낸다.  
재시작 버튼은 실패하면 `toast('상태 조회 실패', 'err')` 를 낸다.  
고칠 곳은 위 네 곳이다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 59. 재시작 뒤 다시 연결을 기다리는 코드가 두 벌이고, 판정 기준이 서로 다르다

- 축: E-경쟁 상태
- 심각도: Warning
- 확신: 중간
- 영역: 설정 2
- 위치: `web/src/screens/settings/SystemCard.tsx:75-90` (같은 일: `web/src/ui/Maintain.tsx:266-296`)

**한 줄 요약**: 설정 탭에서 「재시작」을 누른 사용자는 서버가 내려가기도 전에 새로고침된 화면을 받을 수 있다.  
「서버가 다시 떴는가」를 시스템 카드는 「가동 60초 미만 + 3초 지남」으로, 플랫폼 관리 창은 「한 번 끊겼거나 가동 40초 미만」으로 본다.

**지금 코드**: 79줄은 가동 시간과 지난 시간만 보고 새로고침한다.

```tsx
const t0 = Date.now();
const wait = setInterval(async () => {
  try {
    const x = await api.status();
    if (x.uptimeSec < 60 && Date.now() - t0 > 3000) {
      clearInterval(wait);
      location.reload();
    }
  } catch { /* 내려가 있는 동안 */ }
  ...
}, 1500);
```

**무슨 일이 생기나**: 서버는 재시작 요청 0.4초 뒤 정리를 시작한다(`server/src/http/system-routes.ts:9`, `:37`).  
정리는 서비스, HTTP 서버, DB 순서라, 서비스 정리가 도는 동안 옛 서버가 상태 조회에 계속 답한다(`server/src/main.ts:67-73`).  
서비스 정리는 최대 15초까지 기다린다(`server/src/boot/shutdown.ts:4`).

1. 사용자가 `.env` 를 고치고 서버를 켠 지 30초 만에 설정 탭에서 「재시작」을 누른다.
2. 서비스 정리가 4초 넘게 걸리면, 4.5초째 조회가 아직 옛 서버에서 「가동 34초」를 받는다.
3. 조건(60초 미만, 3초 지남)이 맞아 화면이 새로고침된다.  
   새로 연 화면은 곧 내려갈 옛 서버를 읽고, 잠시 뒤 서버가 내려가면 화면이 끊긴 채 남는다.

서버를 켠 지 60초가 넘었거나 정리가 3초 안에 끝나면 겪지 않는다.  
서비스 정리가 실제로 몇 초 걸리는지는 확인하지 못했다.

또 버튼을 두 번 누르면 기다리는 타이머가 두 개 돈다.  
서버는 두 번째 요청에도 `ok: true`(「이미 종료 중입니다.」)를 돌려주기 때문이다(`system-routes.ts:53-55`).  
앞 조회가 1.5초 안에 끝나지 않으면 조회가 겹쳐 쌓인다.  
플랫폼 관리 창(`Maintain.tsx:282-292`)은 「한 번 끊긴 것을 봤는가(`down`)」를 함께 보아 이 문제가 덜하다.  
같은 일을 하는 코드가 두 곳에서 다른 기준을 쓰니, 한쪽에서 고친 버그가 다른 쪽에 남는다.  
지적 62 가 플랫폼 관리 창 쪽에 남은 같은 종류의 버그다.

**왜 문제인가**: 「재시작이 끝났다」는 판단은 한 곳에 있어야 한다.  
가동 시간만으로는 「이번 재시작으로 뜬 서버」와 「원래 막 떠 있던 서버」를 구분할 수 없다.

**고치는 방향**: `lib/` 에 `waitForRestart(): Promise<boolean>` 하나를 두고 두 곳이 부른다.  
판정은 「한 번 끊긴 것을 봤다」 또는 「재시작 요청 전 `uptimeSec` 보다 작아졌다」로 한다.  
`setInterval` 대신 `await` 반복(Maintain 방식)으로 조회가 겹치지 않게 하고, 기다리는 동안 버튼을 끈다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 60. 「개발 브랜치로 쓰기」를 누르면 저장하지 않은 다른 칸 입력이 지워진다

- 축: E-데이터 손실
- 심각도: Warning
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/ProjectSettings.tsx:84`, `:176`, `:52-58`

**한 줄 요약**: 프로젝트 설정에 적어 둔 값이 「개발 브랜치로 쓰기」 한 번에 경고 없이 사라진다.  
제안 버튼은 개발 브랜치 하나만 저장하지만, 저장 뒤 다시 읽으며 모든 입력칸을 서버 값으로 덮어쓰기 때문이다.

**지금 코드**: 84줄의 `load(ok)` 가 저장 성공이면 `fill=true` 로 모든 칸을 다시 채운다.

```tsx
const save = async (values: Values) => {
  ...
  ok = r.ok;
  ...
  void load(ok);           // ok 면 fill=true → 모든 칸을 저장값으로 채움
};
...
onClick={() => void save({ devBranch: suggest })}
```

**무슨 일이 생기나**: 제안 줄은 개발 브랜치를 정하지 않은 프로젝트에 `develop` 이나 `dev` 가 있을 때 뜬다
(`server/src/issue/projects.ts:648-662`).

1. 사용자가 「배포 브랜치」 칸에 `release` 를, 「검사 명령」 칸에 `npm test` 를 적는다.  
   아직 「저장」은 누르지 않았다.
2. 아래 「develop 이 있습니다 [개발 브랜치로 쓰기]」 버튼을 누른다.
3. 서버는 `devBranch` 만 저장하고 보내지 않은 칸은 그대로 둔다(`projects.ts:735-739`, `:777`).  
   화면은 `load(true)` 로 `setDeploy('')`, `setCmd('')` 를 한다.
4. 적어 둔 `release`, `npm test` 가 사라진다.  
   경고도 없다.

「병합 방식」 선택과 「배포 브랜치로도 자동 병합」 체크도 같은 줄(`:56-57`)에서 저장값으로 돌아간다.  
다른 칸을 먼저 저장했거나 아무것도 적지 않았으면 잃을 것이 없다.

**왜 문제인가**: 저장한 값만 칸에 반영해야 하는데, 「다시 읽기」가 저장하지 않은 칸까지 덮는다.

**고치는 방향**: 제안 버튼은 저장 성공 뒤 `setDev(suggest)` 만 하고 `load(false)` 로 보기 정보만 다시 읽는다.  
예: `save(values, { fill: false })` 처럼 채울지 여부를 부르는 쪽이 정하게 한다.  
고칠 곳은 `save` 와 제안 버튼 두 곳이다.

**근거**: https://react.dev/learn/choosing-the-state-structure

#### 61. 조회가 실패해도 아무 표시 없이 옛 값을 그대로 보인다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/Maintain.tsx:100-104`, `:113-117`, `web/src/ui/maintain-store.ts:39-41`, `:45-46`,
  `web/src/ui/TopBar.tsx:117`, `:160-164`

**한 줄 요약**: 플랫폼 관리 창에서 서버 연결이 끊겨도 사용자는 작업이 아직 도는 줄 알고 기다린다.  
서버에 묻다 실패하면 오류를 버리고 오래된 값을 그대로 보이기 때문이다.

**지금 코드**: `loadStatus` 와 `loadThread` 둘 다 `catch` 에서 아무 표시 없이 끝낸다.

```tsx
try {
  setStatus(await api.maintain.status());
} catch {
  // 다음 조회에서 다시
}
...
try {
  d = await api.maintain.thread(id, inc ? convRef.current.lastEv : 0);
} catch {
  return;
}
```

**무슨 일이 생기나**: 창이 열려 있는 동안 활동 로그는 2초, 저장소 상태는 10초마다 읽는다(`Maintain.tsx:169-185`).

1. 플랫폼 관리 창에서 작업이 도는 중에 서버 연결이 끊긴다.
2. 활동 로그 조회가 계속 실패하지만 창은 「3m 12s」 같은 경과 시간만 올라가고 로그는 멈춘다.
3. 아래 저장소 줄은 마지막으로 받은 브랜치와 「변경 없음」을 그대로 보인다.  
   사용자는 끊긴 줄 모르고 기다린다.

`maintainDialog.refresh` 는 실패하면 이전 정보를 돌려준다.  
처음 열 때 실패하면 이전 정보가 없어 `open()` 이 「플랫폼 관리를 쓸 수 없습니다.」라고 알린다.  
실제 원인(네트워크 오류)과 다른 말이다.  
상단바의 버전 표시와 알림함 조회도 실패를 버린다.  
연결이 살아 있는 동안은 겪지 않는다.

**왜 문제인가**: 실패를 버리면 화면이 틀린 상태를 사실처럼 보인다.  
문제가 생겨도 콘솔에도 화면에도 흔적이 없어 원인을 찾기 어렵다.  
같은 상단바의 에이전트 칩과 배터리는 실패를 「조회 실패」로 보이는데, 이 곳들만 다르다.

**고치는 방향**: 실패 횟수나 마지막 성공 시각을 state 로 든다.  
연속으로 실패하면 창 안 한 줄(`.mnote`)이나 저장소 줄에 「연결이 끊겼습니다 · 다시 시도 중」을 보인다.  
`refresh` 는 실패를 돌려주어(`{ ok: false, error }`) `open()` 이 네트워크 오류와 「쓸 수 없는 설치」를 나눠 알리게 한다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 62. 띄운 지 40초 안에 재시작하면 옛 서버에 붙은 채 화면을 새로 연다

- 축: E-경쟁 상태
- 심각도: Warning
- 확신: 중간
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/Maintain.tsx:282-291`

**한 줄 요약**: 플랫폼을 띄우고 곧바로 「재시작 적용」을 누른 사용자는 끊긴 화면을 받을 수 있다.  
「서버가 새로 떴다」를 「가동 시간이 40초 미만이다」로 판단해, 막 띄운 서버면 내려가기 전에 새로고침하기 때문이다.

**지금 코드**: 287줄은 한 번도 끊기지 않았어도 가동 40초 미만이면 새로고침한다.

```tsx
let down = false;
for (let i = 0; i < 80; i++) {
  await new Promise((ok) => setTimeout(ok, 1500));
  try {
    const st = await api.status();
    if (down || st.uptimeSec < 40) {
      writeText(KEYS.maintReopen, '1', 'session');
      location.reload();
```

**무슨 일이 생기나**:

1. 플랫폼을 띄우고 20초 만에 「재시작 적용」을 누른다.
2. 서버는 0.4초 뒤 종료 정리를 시작한다(`server/src/http/system-routes.ts:9`, `:37`).  
   정리는 서비스를 먼저 멈추고 HTTP 서버를 나중에 닫으므로, 그동안 옛 서버가 계속 답한다(`server/src/main.ts:67-73`).
3. 정리가 1.5초보다 오래 걸리면, 첫 확인(1.5초 뒤)에 옛 서버가 가동 21초로 답한다.  
   화면은 곧바로 새로고침한다.
4. 새로 연 화면은 곧 내려가는 옛 서버에 붙어 있다가 연결이 끊기고, 상단바와 창이 오류 상태로 남는다.

띄운 지 40초가 지났거나 정리가 1.5초 안에 끝나면 겪지 않는다.  
정리가 실제로 몇 초 걸리는지는 확인하지 못했다(최대 15초, `server/src/boot/shutdown.ts:4`).

**왜 문제인가**: 가동 시간은 「다시 떴다」의 증거가 아니다.  
재시작 전 가동 시간이 기준보다 짧으면 판단이 틀린다.

**고치는 방향**: 재시작을 누르기 전에 `api.status()` 로 서버가 뜬 시각(또는 가동 시간에서 계산한 시작 시각)을 받아 둔다.  
그 값이 바뀌었을 때만 새로 연다.  
또는 한 번이라도 연결이 끊긴 뒤(`down`)에만 새로 연다.  
지적 59 의 `waitForRestart` 로 모으면 시스템 카드도 함께 고쳐진다.

**근거**: 코드 경로 확인 `server/src/http/system-routes.ts:31-55`, `server/src/system/status.ts:34`

#### 63. 모든 선택 상자를 바꾼 목록이 화면 읽기 프로그램에 보이지 않는다

- 축: E-접근성
- 심각도: Warning
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/select-popup.ts:33-68`, `:130`, `:140-178`

**한 줄 요약**: 화면 읽기 프로그램을 쓰는 사람은 앱의 어느 선택 상자에서도 지금 고른 항목을 들을 수 없다.  
브라우저 기본 펼침 목록 대신 띄우는 목록에 「목록」「항목」「고른 항목」 표시가 없기 때문이다.

**지금 코드**: 목록과 항목을 역할 표시 없는 `div` 로 만들고, 고른 항목은 CSS 클래스로만 나타낸다.

```ts
const list = document.createElement('div');
list.className = 'sl';
list.tabIndex = -1;
...
const d = document.createElement('div');
d.className = `so${o.index === sel.selectedIndex ? ' sel' : ''}${o.disabled ? ' dis' : ''}`;
```

**무슨 일이 생기나**: 화면 읽기 프로그램은 시각 장애인이 쓰는 음성 안내다.

1. 사용자가 선택 상자에서 Enter, Space, 위/아래 화살표 중 하나를 누른다(`select-popup.ts:172`).
2. 초점이 이름 없는 `div` 로 간다.  
   항목이 8개 이상이면 이름 없는 「검색」 입력칸으로 간다(`:35`, `:130`).
3. 화살표로 움직여도 지금 어느 항목에 있는지 읽어 주지 않는다(표시가 CSS 클래스 `cur` 뿐이다).

이 목록은 문서의 모든 단일 `<select>` 에 걸린다.  
화면 코드의 `<select>` 17개 가운데 `data-native` 로 뺀 것은 없어서, 앱 전체의 선택이 그렇다.  
마우스로 쓰는 사람은 겪지 않는다.

**왜 문제인가**: 기본 `<select>` 는 브라우저가 역할과 고른 항목을 알려 준다.  
직접 만든 목록은 `role="listbox"`, `role="option"`, `aria-selected`, `aria-activedescendant` 같은 표시를 달아야
같은 정보가 전해진다.

**고치는 방향**: 목록에 `role="listbox"`, 항목에 `role="option"` 과 `id`, 고른 항목에 `aria-selected="true"` 를 단다.  
움직일 때(`mark`) 초점 요소에 `aria-activedescendant` 를 지금 항목 id 로 바꾼다.  
검색칸에는 `aria-label` 과 `aria-controls` 를 단다.  
고칠 곳은 `select-popup.ts` 의 `open` 한 함수다.

**근거**: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/

#### 64. 토스트, 알림함, 폭 손잡이가 키보드/화면 읽기 사용자에게 전달되지 않는다

- 축: E-접근성
- 심각도: Warning
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/toast.tsx:50-55`, `web/src/ui/TopBar.tsx:210-223`,
  `web/src/ui/SplitBody.tsx:93-102`

**한 줄 요약**: 화면 읽기 프로그램을 쓰는 사람은 「저장했습니다」 같은 결과를 듣지 못하고, 키보드만 쓰는 사람은 목록 폭을 바꿀 수 없다.  
토스트는 읽어 주지 않고, 알림함 버튼은 열림 여부를 알리지 않으며, 폭 손잡이는 마우스로만 쓸 수 있기 때문이다.

**지금 코드**: 세 요소 모두 상태를 알리는 속성이 없다.

```tsx
<div className="toasts" id="toasts">            // aria-live 없음
...
<button type="button" className="icon-btn" id="noticeBtn" ...>   // aria-expanded 없음
...
<div className="splitter" ref={handle} onPointerDown={onPointerDown} ... />   // role·tabIndex 없음
```

**무슨 일이 생기나**:

- 「저장했습니다」, 「요청 실패」 같은 토스트는 4.2초 뒤 사라진다(`toast.tsx:16`).  
  화면 읽기 프로그램은 이를 읽지 않아, 사용자는 저장이 됐는지 모른다.  
  토스트는 알림함에도 남으므로(`toast.tsx:37`) 알림함을 열어 확인할 수는 있다.
- 알림함 버튼을 눌러도 「펼쳐짐」을 알리지 않는다.
- 폭 손잡이는 리서치, 에이전트, 작업 공간 세 화면에 있다.  
  키보드만 쓰는 사람은 목록 폭을 바꿀 수 없다.

**왜 문제인가**: 화면에 잠깐 나타나는 글은 `role="status"`(또는 `aria-live="polite"`) 영역 안에 있어야 읽힌다.  
펼침 버튼은 `aria-expanded` 로 상태를 알린다.  
끌기 손잡이는 `role="separator"` 와 초점, 화살표 키 처리가 있어야 한다.

**고치는 방향**: 토스트 묶음에 `role="status"` 를 단다(오류 토스트는 `role="alert"`).  
알림함 버튼에 `aria-expanded={st.open}` 과 `aria-controls="noticePanel"` 을 단다.  
손잡이에 `role="separator"`, `aria-orientation="vertical"`, `tabIndex={0}`, 좌우 화살표로 `choose(cur ± 20)`
하는 `onKeyDown` 을 단다.

**근거**: https://developer.mozilla.org/docs/Web/Accessibility/ARIA/Roles/status_role,
https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/

#### 65. 주기 작업과 변경 신호가 부른 함수의 오류를 모두 버린다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/awake.tsx:50-52`, `web/src/lib/changes.ts:57-59`, `web/src/lib/changes.ts:79-81`,
  `web/src/lib/changes.ts:108-110`

**한 줄 요약**: 화면의 읽기 함수에 코드 실수가 있어도 개발자는 콘솔에서 아무것도 보지 못하고, 화면은 옛 숫자를 그대로 보인다.  
주기 실행과 변경 신호가 부른 함수의 오류를 `.catch(() => {})` 로 모두 버리기 때문이다.

**지금 코드**: 52줄이 어떤 오류든 받아서 버린다.

```ts
// awake.tsx:50-52
Promise.resolve()
  .then(() => fnRef.current())
  .catch(() => {});
```

**무슨 일이 생기나**:

1. 개발자가 홈 화면 `loadRest` 에서 서버 응답의 칸 이름을 잘못 적어 `TypeError` 가 난다.
2. `useEvery` 가 이 오류를 버리므로 콘솔에는 아무것도 없다.
3. 화면은 옛 숫자를 그대로 보인다.  
   개발자는 서버가 안 답하는지 화면이 안 그리는지부터 다시 찾아야 한다.

홈, 에이전트, 리서치, 상단바 등 `useEvery` 를 쓰는 10개 파일, 17곳이 모두 같다.  
`useOnShow`, `useRefresh`, `useOnChange` 도 같은 방식으로 버린다.  
코드에 실수가 없으면 겪지 않는다.

**왜 문제인가**: 주석은 "실패 표시는 각 함수가 한다"고 하지만, 각 함수는 예상한 실패(서버 오류)만 처리한다.  
예상 못 한 실패(코드 실수)는 어디에도 표시되지 않는다.

**고치는 방향**: 버리지 말고 콘솔에 남긴다.  
지적 20 의 `runQuiet` 한 곳에서 처리하면 네 곳이 함께 바뀐다.

```ts
.catch((e: unknown) => console.error('[useEvery]', e));
```

**근거**: 이 문서의 리뷰 지침 「심각도」(에러를 삼키는 catch)

#### 66. 브라우저 저장소에 못 써도 아무 표시가 없다

- 축: E-에러 삼키기
- 심각도: Warning
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/storage.ts:32-34`, `web/src/lib/changes.ts:21-25`

**한 줄 요약**: 테마를 바꿔도 새로 고침하면 되돌아가는데, 사용자도 개발자도 까닭을 알 수 없다.  
저장소가 가득 차서 쓰기가 실패해도 흔적 없이 버리기 때문이다.

**지금 코드**: 32-34줄의 `catch` 가 실패를 받고 아무것도 남기지 않는다.

```ts
// storage.ts:24-34
export function writeText(key: string, value: string | null, area: Area = 'local'): void {
  try {
    const s = store(area);
    if (value === null) {
      s?.removeItem(key);
    } else {
      s?.setItem(key, value);
    }
  } catch {
    // 저장소가 가득 찼거나 막혀 있다 — 이 화면의 메모리 값만 쓴다
  }
}
```

**무슨 일이 생기나**: 같은 주소의 다른 앱이 localStorage 를 가득 채웠다고 하자.

1. 사용자가 밝은 테마로 바꾼다.  
   `setTheme` 은 화면에 바로 적용하고 `writeText(KEYS.theme, t)` 로 저장을 시도한다(`theme.ts:19-22`).
2. 저장이 조용히 실패한다.
3. 새로 고침하면 다시 어두운 테마가 된다.

다른 탭에서 대상 프로젝트를 바꿔도(`changed('projects')`) 이 탭은 바로 다시 읽지 않는다.  
그 탭이 가려졌다 다시 보일 때에야 읽는다(`changes.ts:24` 주석, `useOnShow`).  
어느 경우에도 콘솔에 흔적이 없어 "설정이 저장되지 않는다"는 신고의 원인을 찾을 수 없다.  
저장소에 여유가 있으면 겪지 않는다.

**왜 문제인가**: 저장 실패를 화면이 멈추지 않게 받는 것은 맞다.  
그러나 흔적까지 지우면 원인이 드러나지 않는다.

**고치는 방향**: 앱이 멈추지 않게 받는 것은 그대로 두고, 처음 실패할 때 한 번 `console.warn` 으로 키와 오류를 남긴다.  
고칠 곳은 `writeText` 와 `changed` 두 곳이다.

**근거**: 이 문서의 리뷰 지침 「심각도」(실패해도 아무 표시가 없는 처리),
https://developer.mozilla.org/en-US/docs/Web/API/Storage/setItem#exceptions

#### 67. 답변 속 주소 링크가 따옴표, 꺾쇠, 마침표, 붙은 한글까지 주소로 삼는다

- 축: E-그 밖의 버그
- 심각도: Warning
- 확신: 높음(실행해서 확인)
- 영역: lib
- 위치: `web/src/lib/md-lite.ts:16`

**한 줄 요약**: 작업 공간과 플랫폼 관리 답변의 PR 링크를 누른 사용자가 GitHub 404 를 본다.  
주소 바로 뒤의 글자까지 링크에 붙기 때문이다.

**지금 코드**: 이 정규식은 이미 이스케이프한 글에 돌아서, `<` 앞에서 멈추라는 조건이 맞을 일이 없다.

```ts
.replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
```

**무슨 일이 생기나**: 실제로 돌린 결과다.

| 답변 글                                | 만들어진 링크 주소                  |
|----------------------------------------|-------------------------------------|
| `"https://a.com/x" 참고`               | `https://a.com/x"`                  |
| `<https://a.com/x>`                    | `https://a.com/x>`                  |
| `주소는 https://a.com/x. 다음`         | `https://a.com/x.`                  |
| `PR https://github.com/o/r/pull/3에서` | `https://github.com/o/r/pull/3에서` |

`mdLite` 를 Node 로 다시 실행해 확인했다.  
`href` 값은 첫째 줄이 `https://a.com/x&quot;`, 둘째 줄이 `https://a.com/x&gt;` 이고, 브라우저는 이를 위 표의 주소로 읽는다.  
이 함수를 쓰는 곳은 작업 공간(`Turns.tsx`)과 플랫폼 관리 창(`Maintain.tsx`)이다.  
Claude 는 주소를 `<…>` 로 감싸거나 한국어 조사를 붙여 쓰는 일이 잦다.  
주소 뒤에 공백이나 `)` 가 오면 겪지 않는다.

**왜 문제인가**: 주소를 찾기 전에 먼저 `"`, `<`, `>` 를 `&quot;`, `&lt;`, `&gt;` 로 바꾼다(이스케이프).  
그래서 "`<` 앞에서 멈춘다"는 정규식 조건이 이미 바뀐 `&gt;` 를 알아보지 못한다.  
마침표와 한글도 멈출 조건에 없다.

**고치는 방향**: 이스케이프 전 원문에서 주소를 먼저 찾는다.  
주소는 ASCII 만 받고 `"`, `<`, `>` 앞에서 멈추며, 끝의 문장 부호(`.,;:!?`)는 링크 밖으로 뺀다.  
주소 조각과 나머지 글을 각각 이스케이프해 이어 붙인다.  
고친 뒤 위 표의 네 줄을 시험으로 남긴다.

**근거**: https://url.spec.whatwg.org/#url-code-points

#### 68. 서버가 이미 준 「끝나지 않았다」「확인 대기다」 판정을 화면이 상태 이름으로 다시 계산한다

- 축: F-백엔드와 같은 판단 중복
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Detail.tsx:318`, `Detail.tsx:346`, `Detail.tsx:431`(`actionView` ->
  `web/src/screens/agent/view.ts:64-65`, `view.ts:505-511`)

**한 줄 요약**: 서버에 확인 대기 상태를 하나 더하면, 에이전트 화면의 확인 카드에 답할 입력칸과 「진행」 버튼이 나오지 않는다.  
같은 판정을 서버와 화면이 따로 하기 때문이다.

**지금 코드**: 화면은 서버가 준 `active`, `waiting` 대신 상태 이름 목록을 다시 비교한다.

```tsx
const now = useNow(5000, isActive(s.state));            // Detail.tsx:318
...
export const isActive = (st) => !(st === 'DONE' || st === 'FAILED' || st === 'ABORTED');   // view.ts:64
export const isWaiting = (st) => st === 'DESIGN_WAIT' || st === 'REVIEW_WAIT' || st === 'MERGE_WAIT';
```

**무슨 일이 생기나**: 응답 타입 `IssueSessionView` 에는 서버가 계산한 `active`, `waiting`, `pending` 이 이미 있다
(`server/src/api/agent.ts:63-68`, 계산은 `server/src/issue/session-store.ts:41-43`).

1. 누가 서버 `WAITING` 목록(`server/src/issue/session.ts:52`)에 새 확인 대기 상태를 더한다.
2. 서버의 `waiting` 은 바로 맞는다.
3. 화면의 `isWaiting` 은 그대로라, 확인 카드에 입력칸과 「진행」이 안 나온다.

같은 화면의 `PrPane.tsx:14` 는 `s.active` 를 쓰고 `Detail.tsx` 는 `isActive(s.state)` 를 써서, 한 화면 안에서도 기준이 둘이다.  
「확인 대기」 목록은 홈에도 두 벌 더 있다(`home/view.ts:40`, `home/IssueCard.tsx:34` 의 `isWait`).  
서버까지 합치면 같은 목록이 네 곳에 적혀 있다.  
상태 목록을 바꾸지 않는 동안은 겪지 않는다.

**왜 문제인가**: 판단의 원본이 서버와 화면 두 곳이다.  
한쪽만 고치면 결과가 갈라진다.

**고치는 방향**: 세션 행에는 `s.active`, `s.waiting` 을 쓴다.  
`isActive(st)` 는 상태 글자만 있는 곳(실시간 이벤트의 `detail` 등)에만 남긴다.  
`actionView` 의 매개변수도 `Pick<IssueSessionView, 'active' | 'waiting' | ...>` 로 바꾼다.

**근거**: `server/src/api/agent.ts:63-68`, 리뷰 지침 F 축

#### 69. 「자동 PR 수정 횟수」를 세 곳에서 따로 더한다

- 축: F-같은 계산 중복
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Detail.tsx:91`, `Detail.tsx:437`, `web/src/screens/agent/view.ts:379`

**한 줄 요약**: 계산 규칙을 바꿀 때 한 곳을 빠뜨리면, 한 세션의 PR 탭과 진행 막대가 서로 다른 수정 횟수를 보인다.  
PR 탭 옆 숫자, 확인 카드 문구, 진행 막대 CI 칸의 숫자가 같아야 하는데 계산이 세 벌이다.

**지금 코드**: 세 줄이 같은 덧셈을 따로 하고, 셋째 줄만 `?? 0` 을 하나 더 붙였다.

```tsx
const prFixes = s.ciFixRounds + (s.reviewFixRounds ?? 0);           // Detail.tsx:91
const prFixes = s.ciFixRounds + (s.reviewFixRounds ?? 0);           // Detail.tsx:437
const fixRounds = (s.ciFixRounds ?? 0) + (s.reviewFixRounds ?? 0);  // view.ts:379
```

**무슨 일이 생기나**: 셋째 줄은 이미 다른 두 줄과 모양이 갈라졌다.

1. 다음에 "충돌 해결 회차"를 더하기로 했다고 하자.
2. 한 곳만 고치면 PR 탭에는 「3회」, 진행 막대에는 「2회차」가 나온다.

주석(90줄)과 문서(`.claude/rules/web.md:529-530`)가 "같은 수"라고 약속하는데 코드는 그것을 지켜 주지 않는다.  
또 `reviewFixRounds` 는 서버 타입에서 `number`(null 아님, `server/src/api/agent.ts:42`)라 `?? 0` 은 필요 없다.  
지금은 세 곳이 같은 값을 내므로 사용자가 겪는 일은 없다.

**왜 문제인가**: 같은 값을 여러 곳에서 계산하면 고칠 때 빠뜨리기 쉽다.

**고치는 방향**: `view.ts` 에 `export const prFixRounds = (s) => s.ciFixRounds + s.reviewFixRounds;` 하나를 두고 세 곳이 부른다.  
`?? 0` 은 지운다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`(매직 넘버/계산 모으기)
#### 70. 작업 공간으로 넘기는 글의 모양 `{text, from, at}` 을 두 화면이 각자 만들고, 받는 쪽은 타입 없이 푼다

- 축: F-경계의 데이터 모양
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:63-72`

**한 줄 요약**: 넘겨줄 글의 모양을 한쪽만 바꾸면, 사용자가 「작업 공간으로」를 눌러도 작업 공간 입력칸이 빈 채로 열린다.  
화면 사이 약속(넘겨줄 글의 모양)이 코드에 타입으로 없고, 같은 함수가 두 벌이기 때문이다.

**지금 코드**: `JSON.stringify({ text: d.text, from: d.from, at: Date.now() })` 줄이 모양을 손으로 만든다.

```tsx
function toWorkspace(s: IssueSessionView): void {
  const d = workspaceDraft(s);
  try {
    localStorage.setItem(KEYS.wsDraft, JSON.stringify({ text: d.text, from: d.from, at: Date.now() }));
  } catch {
    toast('넘겨줄 글을 저장하지 못했습니다', 'err');
```

**무슨 일이 생기나**: 리서치 화면에 거의 같은 함수가 있다(`web/src/screens/research/Research.tsx:42-53`).  
받는 쪽은 `unknown` 으로 읽어 하나씩 검사한다(`web/src/screens/workspace/view.ts:393-405`).  
다음 수정 때 이렇게 깨진다.

1. 누가 이 함수에서 `at` 을 ISO 문자열(`new Date().toISOString()`)로 바꾼다.  
   `JSON.stringify` 는 아무 값이나 받으므로 타입 검사기는 아무 말이 없다.
2. 사용자가 에이전트 화면에서 「작업 공간으로」를 누른다.  
   화면은 작업 공간으로 넘어간다.
3. 작업 공간의 `readDraft` 는 `at` 이 숫자가 아니면 0 으로 본다.  
   지금 시각에서 0 을 빼면 `DRAFT_MAX_AGE_MS`(10분)보다 크므로 "10분 지났다"며 글을 버린다.
4. 사용자는 「작업 공간으로」를 눌렀는데 입력칸이 비어 있는 것을 본다.  
   오류 알림도 없다.

이미 갈라진 곳도 있다.  
같은 이름의 `workspaceDraft` 가 에이전트 쪽(`agent/view.ts:1116`)은 `{ text, from }` 을, 리서치 쪽(`research/view.ts:159`)은 글만 돌려준다.  
그래서 `from` 글을 만드는 곳도 에이전트는 `view.ts`, 리서치는 `Research.tsx` 로 나뉘었다.  
지금은 두 화면이 같은 모양을 쓰므로 사용자가 겪지 않는다.  
모양을 바꾸는 수정 때 생긴다.

**왜 문제인가**: 경계를 지나는 값은 이름과 모양이 한 곳에 정해져야 한다.  
지금은 쓰는 곳 두 군데와 읽는 곳 한 군데가 각자 모양을 안다.  
같은 저장 코드가 두 벌이면 한쪽만 고쳐진다(에이전트 쪽은 `writeText` 를 안 쓰고 `localStorage` 를 직접 부른다).

**고치는 방향**: `lib/storage.ts` 나 `workspace/view.ts` 에 `type WsDraft = { text: string; from: string; at: number }` 와
`writeDraft(text, from)` 을 두고 두 화면이 부른다.  
`readDraft` 도 그 타입을 돌려준다.  
고칠 곳은 `Agent.tsx`, `Research.tsx`, `workspace/view.ts` 세 군데다.  
그러면 모양을 바꿀 때 타입 검사기가 쓰는 쪽과 읽는 쪽을 함께 짚어 준다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`,
`.claude/rules/web.md:836-850`

#### 71. 「세션이 끝나지 않았나」를 서버 값과 화면 계산 두 가지로 본다

- 축: F-백엔드와 다른 판단
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/PrPane.tsx:14`, `PrPane.tsx:138`, `PrPane.tsx:204`,
  `web/src/screens/agent/view.ts:64`

**한 줄 요약**: 서버에 끝 상태가 하나 늘면, 끝난 세션의 PR 탭에 「CI 가 통과하면 리뷰합니다」 안내가 남는다.  
같은 PR 탭에서 시계는 서버가 준 `s.active` 로, 리뷰 안내는 화면이 다시 계산한 `isActive(s.state)` 로
「진행 중」을 정하기 때문이다.

**지금 코드**: 첫 줄은 서버 값을, 마지막 줄은 화면 계산을 쓴다.

```tsx
const now = useNow(30_000, s.active);           // 서버가 계산한 값
...
<Reviews rounds={rounds} state={s.state} />
...
return isActive(state) ? ( … 「아직 리뷰 기록이 없습니다」 … ) : null;   // 화면이 다시 계산
```

**무슨 일이 생기나**: 지금은 결과가 같다.  
서버 `isActive`(`server/src/issue/session.ts:66`)는 상태가 `FINISHED`(`DONE`, `ABORTED`, `FAILED`)에 없으면 참이다.  
화면 `isActive`(`view.ts:64`)도 같은 글자 세 개를 비교한다.  
다음 수정 때 이렇게 갈라진다.

1. 서버 개발자가 끝 상태 `CLOSED` 를 더하고 `session.ts` 의 `FINISHED` 목록에 넣는다.
2. 그 상태의 세션은 응답에서 `active: false` 로 온다.  
   PR 탭의 시계(`useNow(30_000, s.active)`)는 맞게 멈춘다.
3. 화면 `isActive('CLOSED')` 는 true 다.  
   리뷰 기록이 없으면 `Reviews` 가 「아직 리뷰 기록이 없습니다. CI 가 통과하면 이 PR 의 변경을 리뷰합니다」를 그린다.
4. 사용자는 끝난 세션에서 곧 리뷰가 돈다는 안내를 본다.

이 어긋남은 끝 상태를 더하는 수정 때만 생긴다.

**왜 문제인가**: 서버는 `IssueSessionView.active`(`server/src/api/agent.ts:67`)로 답을 이미 준다.  
화면이 상태 글로 다시 계산하면 같은 규칙의 원본이 둘이 된다.  
화면 `isActive` 는 `view.ts:232`, `247`, `439`, `487`, `511` 에서도 쓴다.  
그래서 끝 상태 하나를 더할 때 고칠 곳이 서버 한 곳이 아니라 화면 여러 곳으로 늘어난다.

**고치는 방향**: `Reviews` 에 `active={s.active}` 를 넘겨 서버 값만 쓴다.  
`view.ts` 의 다른 쓰임도 `IssueSessionView` 를 받는 곳이면 `s.active` 로 바꾸고, 상태 글만 있는 곳(목록 줄 비교)만 남긴다.  
PR 탭 안에서는 `PrPane.tsx:138` 과 `:204` 두 줄만 고치면 된다.

**근거**: `server/src/api/agent.ts:66-67`,
`web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 72. 서버가 계산해 보내는 「끝나지 않음」「확인 대기」를 화면이 상태 글자로 다시 판정한다

- 축: F-불필요한 로직
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:49`, `:64-65`, `web/src/screens/home/view.ts:40`,
  `web/src/screens/home/IssueCard.tsx:34`, `web/src/screens/agent/PrPane.tsx:14`, `:204`

**한 줄 요약**: 서버에 상태를 하나 더하면, 끝난 세션에 「진행」「중단」 카드가 남고 걸린 시간이 계속 늘어난다.  
세션 응답에 이미 `active`/`waiting` 값이 있는데, 화면이 상태 이름 목록을 따로 들고 같은 판정을 네 벌로 다시 하기 때문이다.

**지금 코드**: `PR_STATES`, `isActive`, `isWaiting` 세 줄이 서버 목록의 사본이다.

```ts
// web: agent/view.ts
const PR_STATES = new Set(['CI_WAIT', 'PR_REVIEWING', 'PR_FIXING', 'MERGE_WAIT', 'MERGING']);
export const isActive = (st) => !(st === 'DONE' || st === 'FAILED' || st === 'ABORTED');
export const isWaiting = (st) => st === 'DESIGN_WAIT' || st === 'REVIEW_WAIT' || st === 'MERGE_WAIT';
// web: home/view.ts:40, IssueCard.tsx:34 에 isWait 사본이 또 있다
// server: session-store.ts:41-43 이 응답에 넣는다
waiting: isWaiting(s), active: isActive(s), pending: isPending(s),
```

**무슨 일이 생기나**: 서버에 끝난 상태 `SKIPPED` 를 하나 더한다고 하자.

1. 서버 `session.ts` 의 `FINISHED` 목록만 고치면 응답의 `active` 는 false 로 맞게 온다.
2. 화면의 사본들은 모른다.
3. 확인 카드를 정하는 `actionView`(`agent/view.ts:505-511`)는 `show: isActive(s.state)` 다.  
   끝난 세션에 「진행」「중단」 카드가 계속 보인다.
4. 합계 칸(`agent/Detail.tsx:318`)은 `useNow(5000, isActive(s.state))` 다.  
   5초마다 시계가 돌고, 끝난 세션의 걸린 시간이 계속 늘어난다.
5. 같은 PR 탭 안에서도 `PrPane.tsx:14` 는 `s.active` 를, `:204` 는 `isActive(state)` 를 써서 답이 갈린다.

확인 대기 상태를 더할 때도 같다.  
`isWaiting` 과 같은 판정이 화면에 세 벌 있다: `agent/view.ts:65`, `home/view.ts:40`, `home/IssueCard.tsx:34`.  
`PR_STATES` 도 서버 `session.ts:54` 의 같은 이름 목록을 그대로 옮겨 적은 것이다.  
지금은 서버와 화면의 목록이 같아 사용자가 겪지 않는다.

**왜 문제인가**: 서버가 이미 경계 너머로 답을 보내고 있다.  
화면이 같은 답을 다시 계산하면 진실의 원본이 둘이 된다.  
상태 목록은 서버(`server/src/issue/session.ts:48-55`)가 정한다.

**고치는 방향**: 세션 객체를 가진 곳은 `s.active`, `s.waiting` 을 그대로 쓴다.  
`PR_STATES` 처럼 응답에 없는 판정이 필요하면 서버가 `prStage` 값을 더해 보내거나,
상태 목록을 `server/src/api/agent.ts` 로 옮겨 서버와 화면이 같은 것을 가져다 쓴다.  
그러면 상태를 더할 때 고칠 곳이 서버 한 곳이 된다.

**근거**: `server/src/api/agent.ts:64-69`, `server/src/issue/session.ts:47-78`

#### 73. CI 결과와 관문 평가를 JSON 글로 받아 화면이 서버와 다른 규칙으로 다시 해석한다

- 축: F-경계에서 모양이 바뀜
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:602-612`, `:761-779`, `:799-811`, 서버
  `server/src/issue/ci.ts:455-469`, `server/src/issue/merge-gate.ts:676-699`

**한 줄 요약**: 저장된 관문 평가가 조금 깨지면, 서버는 사람에게 넘기는데 PR 탭은 관문 표와 「자동 병합 보류」를 보여 준다.  
서버는 해석 함수를 가지고도 `ciDetail`/`mergeGate` 를 글로 보내고, 화면은 더 느슨한 사본으로 다시 읽어 같은 값에 다른 결론을 내기
때문이다.

**지금 코드**: 화면 검사(위)는 `items` 가 배열인지만 보고, 서버 검사(아래)는 항목 하나하나와 `at` 까지 본다.

```ts
// 화면: 항목 하나가 깨져도 받아들이고, 나중에 깨진 항목만 걸러 낸다
if (typeof g.headSha !== 'string' || /* mode */ || typeof g.wouldMerge !== 'boolean' || !Array.isArray(g.items)) {
  return null;
}
// 서버: 항목이 모두 key·ok 를 갖춰야 하고 at 도 글이어야 한다. 아니면 「평가 없음」(null)
g.items.every((i) => … typeof x.key === 'string' && GATE_KEYS.has(x.key) && typeof x.ok === 'boolean');
```

**무슨 일이 생기나**: 관문 평가는 이렇게 갈린다.

1. 저장된 관문 평가의 항목 하나가 모양이 어긋났다(옛 판의 값, 손으로 고친 값).
2. 서버 `parseMergeGate` 는 null 을 낸다.  
   서버는 「평가가 없다」로 보고, 그 head 를 다시 판정하지 않고 사람에게 넘긴다.
3. 화면의 같은 이름 함수는 이것을 받아들인다.  
   PR 탭은 관문 표와 「자동 병합 보류」를 보여 준다.
4. 사용자는 봇이 관문을 평가해 보류했다고 읽는다.  
   서버에는 그 평가가 없다.

복사본으로 두 함수를 돌려 이 결과를 확인했다.  
CI 결과도 같다.  
서버 `parseCiDetail` 은 `headSha` 가 글인지 보는데, 화면의 같은 이름 함수(`view.ts:602-612`)는 보지 않는다.  
`headSha` 가 없는 CI 결과가 오면 화면은 그것을 앞 커밋의 것으로 본다.  
그리고 `view.ts:693` 의 안내 「… 저장된 체크는 앞 커밋(—)의 것이라 보여 주지 않습니다.」를 낸다.  
깨진 값은 평소에 생기지 않는다.  
옛 판 데이터나 손으로 고친 값에서만 겪는다.

**왜 문제인가**: 모양 검사가 경계 양쪽에 따로 있고 이미 서로 다르다.  
응답 타입(`IssueSessionView`)은 `ciDetail: string | null` 이라 화면이 받은 뒤 `as CiDetail` 로 덮어써야 한다.  
그 뒤 `str()`, `it.ok === true` 같은 재검사가 다시 붙는다(799-811).

**고치는 방향**: 상세 응답을 만들 때 서버가 자기 `parseCiDetail`/`parseMergeGate` 로 해석해 `ciDetail: CiDetail | null`,
`mergeGate: MergeGateView | null` 객체로 보낸다.  
화면의 해석 함수 두 개와 그 뒤의 방어 코드를 지운다.  
그러면 「평가가 있나」를 서버 한 곳이 정하고, 화면은 서버가 본 그대로 그린다.

**근거**: `server/src/api/agent.ts:38`, `:57`, `server/src/issue/ci.ts:455-469`,
`server/src/issue/merge-gate.ts:676-699`

#### 74. 모델/토큰/회차/답변 성공 여부를 활동 로그 문장에서 정규식으로 뽑는다

- 축: F-경계에서 모양이 바뀜
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:292`, `:302`, `:333`, `:358`, `:476-485`, `:534`, `:1085-1089`

**한 줄 요약**: 서버의 로그 문구를 다듬기만 해도, 화면에서 모델과 토큰 표시가 오류 없이 사라지고 성공한 답변이 실패로 보인다.  
서버가 사람용 문장으로 쓴 로그를 화면이 글자 모양으로 다시 쪼개 숫자와 이름을 얻기 때문이다.

**지금 코드**: 다섯 줄 모두 서버 문장의 글자 모양에 기대는 정규식이다.

```ts
const m = /^▶\s*(.+?)\s*시작\s*\(([a-z0-9.-]+)\/([a-z]+)/.exec(msg);   // 단계·모델·노력
const f = /→\s*'([a-z0-9.-]+)'\s*로 대체 실행/.exec(msg);               // 대체 모델
const m = /토큰 in=(\d+) out=(\d+)/.exec(e.message ?? '');               // 토큰
export const replyDelivered = (result) => /전달했습니다/.test(result ?? '');  // 답변 성공
const mm = /완료 \((.*)\) · (\d+)s( · 오류)?/.exec(m);                    // 서브 에이전트 결과
```

**무슨 일이 생기나**: 문구 하나를 다듬는 수정으로 이렇게 된다.

1. 서버 개발자가 `agent-service.ts:2470` 의 `▶ 코드 수정 시작 (opus/high, …)` 문구를 `▶ 코드 수정 — opus/high` 로 다듬는다.
2. 서버 시험은 바뀐 문구로 고쳐 통과한다.
3. 화면 시험(`web/test/agent.test.ts:269-270`)은 `▶ 분석 시작 (sonnet/high, 새 세션)` 같은 옛 문구를 직접 넣으므로 역시 통과한다.
4. 실제 화면에서는 스테퍼의 모델 툴팁과 아바타의 모델이 사라진다.  
   실행 정보가 없을 때 아바타는 기본값 「opus」로 돌아간다(`view.ts:450`).

다른 문구도 같다.

- `답변을 전달했습니다` 문구를 바꾸면 답변이 성공해도 오류 토스트가 뜨고 입력칸이 남는다.
- 완료 줄의 `토큰 in=N out=M`(`server/src/agent/coding-agent.ts:101`) 모양을 바꾸면 합계 칸의 토큰이 0 으로 계산된다.

어느 경우에도 콘솔 오류가 없어 원인을 찾기 어렵다.

**왜 문제인가**: 서버는 이 값들을 구조로 가지고 있다(`RunResult` 의 토큰, 실행의 모델/노력, 리뷰 회차, 답변 처리 결과).  
그런데 문장으로 바꿔 보내고 화면이 문장을 되돌린다.  
형식은 서버 주석의 「화면 계약」(`server/src/issue/agent-service.ts:934`, `:5086`,
`server/src/agent/claude/stream.ts:9`)으로만 지켜진다.  
양쪽을 함께 묶는 시험이 없다.

**고치는 방향**:

- 답변 결과는 `ActionResult` 처럼 `{ ok, result }` 로 보낸다.  
  화면은 `ok` 만 본다.
- 실행 시작/완료 이벤트에 구조 필드(예: `meta: { stage, model, effort, tokensIn, tokensOut, round }`)를 더한다.  
  화면은 그 필드를 읽고, 문장은 보여 주기만 한다.
- 당장 못 바꾸면 정규식과 문구 틀을 `server/src/api/` 한 곳에 두고 서버가 그 틀로 문장을 만든다.

**근거**: `server/src/agent/coding-agent.ts:102`, `server/src/agent/claude/sdk-agent.ts:417`,
`server/src/issue/agent-service.ts:2470`, `:4430`

#### 75. 이벤트 본문(detail)이 받은 길에 따라 있거나 없어서, 다시 읽으면 서브 에이전트 요약이 사라진다

- 축: F-경계에서 모양이 바뀜
- 심각도: Warning
- 확신: 높음(복사본으로 실행해 확인)
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:1103`, `:358`, 서버 `server/src/issue/event-bus.ts:143`

**한 줄 요약**: 세션을 다시 누르거나 화면을 새로 열면, 서브 에이전트 탭의 결과 요약이 모두 사라진다.  
같은 이벤트가 실시간으로 오면 본문이 있고 조회로 오면 본문이 없는데, 계산 함수가 본문을 기대하기 때문이다.

**지금 코드**: 서버 조회는 `detail: null` 로 비우고, 화면 요약은 `d?.ev.detail` 이 있을 때만 만든다.

```ts
// 서버 조회: 본문을 늘 비운다
return rows.map((r) => ({ ...r, detail: null, hasDetail: Boolean(r.hasDetail), … }));
// 화면: 본문이 있을 때만 요약
summary: d?.ev.detail ? String(d.ev.detail).replace(/\s+/g, ' ').slice(0, 140) : '',
```

**무슨 일이 생기나**: 실시간 길(`event-bus.ts:53-71` 의 `emit`)은 본문을 그대로 싣는다.

1. 서브 에이전트 탭을 열어 둔 채 작업을 본다.
2. 실시간으로 받은 결과에는 「· 결과 앞부분…」 요약이 붙는다.
3. 사용자가 목록에서 같은 세션을 다시 누르거나 화면을 새로 연다.
4. 조회로 다시 받은 이벤트에는 본문이 없어 요약이 모두 사라진다.

복사본으로 실행해 확인했다: 요약은 실시간일 때 `"결과 본문"`, 다시 읽은 뒤 `""` 였다.  
스테퍼의 상태 이벤트도 두 길이 다르다.  
`view.ts:358` 은 본문(`detail`)이 있으면 그것을, 없으면 문장 `A → B` 를 쪼개 쓴다.  
이미 두 길의 값이 갈리는 문장이 있다: `agent-service.ts:1500` 은 `PREPARING → NEW (사용량 한도, 리셋 후 재시도)` 를 남긴다.  
실시간이면 상태가 `NEW` 이고, 다시 읽으면 `NEW (사용량 한도, 리셋 후 재시도)` 다.  
`NEW` 는 스테퍼 칸이 아니어서 지금 화면에 보이는 차이는 없다.

**왜 문제인가**: 응답 타입 하나(`IssueEventView`)가 두 모양(본문 있음/없음)을 실어 나른다.  
어느 쪽인지는 받은 길이 정한다.  
화면 결과가 데이터가 아니라 「어떻게 받았나」에 따라 바뀌면 사용자가 재현하기 어렵다.

**고치는 방향**: 실시간 이벤트도 조회와 같은 모양(본문 없음, `hasDetail` 만)으로 보낸다.  
요약이 필요하면 서버가 짧은 `summary` 필드를 두 길 모두에 넣는다.  
상태 이벤트는 새 상태를 `message` 가 아닌 고정 필드로 보낸다.  
그러면 화면 결과가 받은 길과 상관없이 같다.

**근거**: `server/src/api/common.ts:9`(「목록에서는 `detail` 이 null」), `server/src/issue/event-bus.ts:53-71`

#### 76. 서버가 준 "진행 중" 값을 두고 화면이 상태 글자로 다시 판단한다

- 축: F-백엔드와 다른 판단
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/view.ts:27`, `:116`(이 영역이 부르는 곳: `Workspace.tsx:149`, `:247`,
  `:261`, `:409`, `:415`, `:614`, `:1113`, `Turns.tsx:43`)

**한 줄 요약**: 서버가 진행 상태를 하나 더하면, 작업 중인 차례가 화면에서 끝난 것처럼 보이고 새 요청을 보낼 수 있게 된다.  
서버 타입에 `active`(끝나지 않았음)가 있는데, 화면은 `'NEW' || 'RUNNING'` 을 따로 비교하기 때문이다.

**지금 코드**: 마지막 줄의 `isLiveTurn` 이 서버의 `active` 를 두고 상태 글자를 다시 비교한다.

```ts
// server/src/api/workspace.ts:45-46
/** 끝나지 않았다(NEW·RUNNING) */
readonly active: boolean;
// web/src/screens/workspace/view.ts:27
export const isLiveTurn = (t) => t !== undefined && (t.state === 'NEW' || t.state === 'RUNNING');
```

**무슨 일이 생기나**: 서버에 진행 상태 `WAITING` 을 더한다고 하자.

1. 서버의 `isActive`(`server/src/workspace/workspace.ts:41-43`)만 고쳐도 `active` 는 맞게 온다.
2. 화면 `isLiveTurn` 은 그 차례를 끝난 것으로 본다.
3. 2초마다 차례를 다시 읽는 폴링(`Workspace.tsx:413-420`)이 멈춘다.
4. 차례 자리에는 중단 버튼이 있는 진행 칸 대신 빈 답변 칸(`DoneTurn`, `Workspace.tsx:1113`)이 그려진다.
5. 보내기가 열려 사용자가 같은 대화에 새 요청을 보낼 수 있다.

상태 글자도 `string` 이라 오타를 타입 검사가 잡지 못한다.  
같은 비교가 다른 영역에도 있다: `Pop.tsx:71`(같은 함수), `web/src/ui/Maintain.tsx:25`, `:338`,
`web/src/screens/research/view.ts:24`.  
실행 방식도 같다: `mode` 가 `string` 이라 `MODE_KO[cur.mode] ?? cur.mode`(`Workspace.tsx:998-999`, `:1081`)처럼
모르는 값에 대비한 보조 처리가 붙는다.  
지금은 상태 목록이 서버와 같아 사용자가 겪지 않는다.

**왜 문제인가**: 같은 판단이 서버와 화면 두 곳에 있으면 한쪽만 고쳐 결과가 갈라진다.  
서버가 이미 답을 준다.

**고치는 방향**: `isLiveTurn` 을 `t?.active === true` 로 바꾼다.  
`WorkspaceTurnView.state` 와 `WorkspaceRow.mode` 는 서버 타입에서 `'NEW' | 'RUNNING' | 'DONE' | 'FAILED' | 'ABORTED'`,
`'bypass' | 'ask'` 로 좁힌다.  
그러면 `STATE_KO`, `MODE_KO` 의 `?? 원래 값` 보조 처리도 필요 없다.  
`isLiveTurn` 한 곳을 고치면 부르는 여덟 곳(`Workspace.tsx` 일곱 곳, `Pop.tsx` 한 곳)이 함께 바뀐다.

**근거**: `server/src/api/workspace.ts:23-46`, `server/src/api/lists.ts:84-98`

#### 77. "서버가 거절했나"를 가리는 판단이 파일마다 다르게 쓰여 있다

- 축: F-백엔드 타입과 경계
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/FilePanel.tsx:39`, `Finder.tsx:50`, `WorkspaceDialog.tsx:101`,
  `:175`, `:254`

**한 줄 요약**: 서버 응답 모양이 조금만 바뀌어도, 같은 응답이 파일 패널에서는 정상으로, 폴더 등록 창에서는 오류로 보인다.  
같은 `WorkspaceViewError` 응답을 세 가지 다른 방법으로 알아보기 때문이다.

**지금 코드**: 세 줄이 같은 질문("오류 응답인가")에 다른 기준으로 답한다.

```tsx
// FilePanel.tsx:39 — error 가 글자인가
const isErr = (r: unknown): r is WorkspaceViewError => typeof (r as { error?: unknown } | null)?.error === 'string';
// WorkspaceDialog.tsx:101 — error 칸이 있는가
if (browse === null || 'error' in browse) {
// Finder.tsx:50 — files 칸이 있는가
if ('files' in d) {
```

**무슨 일이 생기나**: `TurnDiffResult` 는 정상 응답인데도 `error?: string` 칸을 가질 수 있다(`server/src/api/workspace.ts` 의
`FileDiffResult`).  
서버는 지금도 이 칸에 「파일이 커서 변경분을 비교하지 않습니다.」 같은 글을 넣는다(`server/src/workspace/files.ts:491`).  
그래서 `error` 칸이 정상 응답과 오류 응답 양쪽에 있다.  
다음 수정 때 이렇게 갈린다.

1. 서버가 정상 응답에 `error: null` 을 넣게 바뀐다.
2. `isErr` 는 글자가 아니므로 정상으로 본다.
3. `'error' in` 은 칸이 있으므로 실패로 본다.
4. 같은 서버 응답이 파일 패널에서는 보이고 등록 창에서는 오류로 뜬다.

지금은 서버가 `error: null` 을 보내지 않아 사용자가 겪지 않는다.

**왜 문제인가**: 경계(서버 응답을 받는 곳)에서 같은 판단을 한 번만 해야 고칠 곳이 하나다.  
지금은 `isErr` 가 `FilePanel.tsx` 안에만 있어 다른 파일이 쓸 수 없다.

**고치는 방향**: `lib/api.ts` 의 `getView` 옆에 `isViewError(r): r is WorkspaceViewError` 하나를 두고 세 파일이 모두 그것을 쓴다.  
고칠 곳은 `FilePanel.tsx`, `Finder.tsx`, `WorkspaceDialog.tsx` 세 파일의 다섯 곳이다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`,
`web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 78. 「작업 공간으로 넘기기」 글의 모양을 세 파일이 각자 안다

- 축: F-경계의 모양
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:42-53` (같은 판단: `web/src/screens/agent/Agent.tsx:63-72`,
  읽는 쪽 `web/src/screens/workspace/view.ts:393-405`)

**한 줄 요약**: 넘기는 글의 필드 이름을 한 파일에서만 바꾸면, 리서치에서 「작업 공간으로」를 눌러도 작업 공간 입력칸이 비어 있다.  
localStorage `ws.draft` 에 쓰는 `{ text, from, at }` 를 리서치와 에이전트가 손으로 만들고, 작업 공간이 따로 해석하기 때문이다.

**지금 코드**: `JSON.stringify({ text: …, from: …, at: Date.now() })` 줄이 에이전트 화면과 같은 모양을 따로 만든다.

```tsx
// Research.tsx
function toWorkspace(j: ResearchJobView): void {
  ...
  try {
    localStorage.setItem(KEYS.wsDraft, JSON.stringify({ text: workspaceDraft(j), from: `리서치 #${j.id}`, at: Date.now() }));
  } catch {
    toast('넘겨줄 글을 저장하지 못했습니다', 'err');
    return;
  }
  shell.go('/workspace');
}
```

**무슨 일이 생기나**: 작업 공간이 넘겨받는 글에 필드를 더하거나 이름을 바꾼다고 하자(예: `at` -> `createdAt`).

1. 세 파일을 같이 고쳐야 하는데, `Research.tsx` 를 빠뜨린다.
2. `localStorage.setItem` 은 문자열을 받으므로 타입 검사가 잡지 않는다.
3. 사용자가 리서치 결과에서 「작업 공간으로」를 누른다.
4. `readDraft` 는 `at` 이 없으면 0 으로 보고, 10분(`DRAFT_MAX_AGE_MS`)이 지난 "오래된 글"로 버린다.
5. 넘기기 버튼은 눌리고 화면도 넘어가는데, 작업 공간 입력칸이 비어 있는 증상만 남는다.

지금은 세 파일의 모양이 같아 사용자가 겪지 않는다.

**왜 문제인가**: 화면 사이 경계(localStorage)를 지나는 값의 모양이 한 곳에 정의되지 않았다.  
쓰는 함수 두 개(`toWorkspace`)는 줄까지 거의 같다.

**고치는 방향**: `lib/` 에 `sendToWorkspace(text, from)` 하나와 그 모양의 타입, `readDraft` 를 함께 둔다.  
리서치/에이전트는 그 함수만 부른다.  
저장 실패를 알아야 하므로 `writeJson` 을 성공 여부를 돌려주게 하거나, 이 함수 안에서 처리한다.  
지금 `writeJson` 은 실패를 조용히 버리므로(`lib/storage.ts` 의 `writeText`) 그대로 쓰면 「저장하지 못했습니다」 알림이 사라진다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`,
`.claude/rules/web.md:841-842`

#### 79. 저장이 성공했는지를 서버가 보낸 한국어 문구에 든 낱말로 판정한다

- 축: F-경계에서 데이터 모양이 바뀜
- 심각도: Warning
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/settings/AgentCard.tsx:97`, `web/src/screens/home/IssueCard.tsx:194` (판정 함수는
  `web/src/screens/agent/view.ts:534`)

**한 줄 요약**: 서버 문구를 다듬기만 해도, 모델 저장은 성공할 때마다 빨간 실패 알림이 뜨고 보낸 피드백은 입력칸에 남는다.  
서버가 성공/실패를 값으로 주지 않아, 화면이 「저장했습니다」/「전달했습니다」라는 글자를 찾아 성공을 가리기 때문이다.

**지금 코드**: 두 줄 모두 정규식으로 문장 안의 낱말을 찾는다.

```tsx
// AgentCard.tsx:97
toast(r.result, /저장했습니다/.test(r.result) ? 'ok' : 'err');
// IssueCard.tsx:194 → agent/view.ts:534
ok = replyDelivered(r.result);   // /전달했습니다/.test(result)
```

**무슨 일이 생기나**: 서버는 저장 뒤 「저장했습니다: 기획 … (다음 실행부터 적용, …)」를 보낸다(`server/src/http/agent-settings-routes.ts:77`).  
누군가 이 문구를 「저장 완료: …」로 다듬으면 아래가 생긴다.  
컴파일 오류도 시험 실패도 없이 동작만 바뀐다.

1. 에이전트 모델을 저장할 때마다 빨간 「실패」 알림이 뜬다.  
   실제로는 저장됐다.
2. 홈 이슈 카드에서 피드백을 보내면 성공해도 입력칸이 지워지지 않아(`IssueCard.tsx:199-201`),
   사용자가 같은 피드백을 다시 보낼 수 있다.

서버도 이 의존을 알고 주석에 「화면 계약」이라고 적어 두었다(`server/src/issue/agent-service.ts:934`,
`server/src/issue/texts.ts:71`).  
반대로 실패 응답도 문장이다.  
모델 이름이 틀리면 서버는 같은 `ResultText` 모양으로 「모델은 [...] 중 하나여야 합니다」를 보낸다(`agent-settings-routes.ts:56`).

**왜 문제인가**: 화면과 서버가 주고받는 타입은 `server/src/api/` 가 정본이다.  
그런데 성공 여부가 타입(`ResultText { result: string }`)에 없고 문장 안에 숨어 있다.  
같은 설정 탭의 다른 API 는 `ActionResult { ok: boolean; result: string }` 로 성공을 값으로 준다.

**고치는 방향**: `POST /api/agent-models` 와 `POST /api/issues-reply` 의 응답을 `ActionResult` 로 바꾸고 화면은 `r.ok` 로 판정한다.  
그러면 문구는 자유롭게 고칠 수 있다.  
고칠 곳은 서버 라우트 두 개와 화면 두 줄(`AgentCard.tsx:97`, `agent/view.ts:534`)이다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`,
`server/src/api/common.ts:4-7`

#### 80. 자동 병합 쪽은 서버 타입이 보장하는 값을 다시 의심하고, 깨진 응답을 0 과 빈칸으로 바꿔 숨긴다

- 축: F-불필요한 형변환/검사
- 심각도: Warning
- 확신: 중간
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/settings/AutoMerge.tsx:26-36`, `web/src/screens/settings/AutoMerge.tsx:89`,
  `web/src/screens/settings/auto-merge.ts:50-53`, `web/src/screens/settings/auto-merge.ts:77-79`,
  `web/src/screens/settings/auto-merge.ts:97-107`

**한 줄 요약**: 서버 통계가 진짜로 고장 나도, 운영자는 자동 병합 통계에서 「0」만 보고 아무 일도 없었다고 읽는다.  
서버와 화면이 한 실행 파일로 같이 배포되는데도 「옛 서버」를 대비한 검사를 두어, 빠진 값을 0 과 빈칸으로 채우기 때문이다.

**지금 코드**: `?? { auto: 0, … }`, `numText`, `Array.isArray(…) ? … : []` 가 모두 빠진 값을 조용히 0 이나 빈 값으로 바꾼다.

```tsx
// auto-merge.ts:98-107 — 타입상 늘 있는 칸인데 없으면 0 으로 채운다
const merged = st.merged ?? { auto: 0, humanButton: 0, humanGithub: 0, unexpected: 0 };
const heldRaw = Array.isArray(obs.held) ? obs.held.filter((h) => h !== null && typeof h === 'object') : [];
name: GATE_ITEM_NAMES[h.key as keyof typeof GATE_ITEM_NAMES] ?? String(h.key ?? '?'),
// AutoMerge.tsx:26, 34, 89
const numText = (v: unknown): string => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
riskPaths: typeof info.riskPaths === 'string' ? info.riskPaths : '',
const builtin = Array.isArray(info?.riskPathsBuiltin) ? info.riskPathsBuiltin : [];
```

**무슨 일이 생기나**: 서버 쪽 통계 코드가 바뀌어 `merged` 칸 이름이 달라졌다고 하자.

1. 화면 `statsView` 는 `st.merged` 가 없으므로 0 으로 채운다.
2. 설정 탭 「병합」 줄은 「자동 0 · 사람(병합 버튼) 0 · 사람(GitHub) 0 · 예상하지 못한 병합 0」을 보여 준다.
3. 오류도 콘솔 경고도 없다.
4. 운영자는 「아직 병합이 없었다」고 읽고, 버그를 몇 주 뒤에야 알아챈다.

위험 경로 고정 목록이 빠지면 「고정 목록 0줄 — 지울 수 없음」으로 보인다(`AutoMerge.tsx:267`).  
운영자는 보호 장치가 없는 줄 알게 된다.

**왜 문제인가**: `server/src/api/settings.ts:223-284` 의 `IssueAutomationView`, `IssueAutomationStats` 는 이 칸들을 모두 필수로 적는다.  
화면 빌드는 서버 실행 파일 안(`server/static/app`)에 같이 들어가므로 「옛 서버 + 새 화면」 조합은 생기지 않는다.  
타입이 이미 보장하는 것을 다시 검사하면 코드가 길어지고, 검사가 실패했을 때 그 사실을 0 과 빈칸 뒤로 숨긴다.  
`h.key as keyof …` 는 `string` 을 다른 타입으로 우기는 형변환이고, `h.key ?? '?'` 의 `??` 는 일어날 수 없는 경우다.

**고치는 방향**: 타입대로 바로 읽는다(`info.riskPaths`, `info.riskPathsBuiltin`, `st.merged.auto`).  
`GATE_ITEM_NAMES` 를 `Readonly<Record<string, string>>` 로 두면 형변환 없이 `GATE_ITEM_NAMES[h.key] ?? h.key` 로 쓸 수 있다.  
정말 깨진 응답이 걱정되면 `api` 층 한 곳에서 검사하고, 실패하면 「응답 모양이 다릅니다」를 보이게 한다.  
그러면 고장은 0 이 아니라 오류로 드러난다.

**근거**: `server/src/api/settings.ts:223-284`,
`web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 81. 프로젝트 추가/빼기의 성공 여부를 서버 문구로 판정한다

- 축: F-경계 데이터 흐름
- 심각도: Warning
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/ProjectsCard.tsx:48`, `:68` (같은 방식의 다른 영역:
  `web/src/screens/settings/AgentCard.tsx:97`, `web/src/screens/agent/view.ts:534`)

**한 줄 요약**: 서버 안내 문장을 고치기만 해도, 프로젝트를 추가했는데 화면은 실패라고 하고 입력칸도 비우지 않는다.  
서버가 돌려준 안내 문장에 「추가했습니다」/「뺐습니다」가 들었는지로 성공을 가리기 때문이다.

**지금 코드**: `const ok = /…/.test(r.result)` 두 줄이 문장으로 성공을 가린다.

```tsx
const r = await api.projects.add(t);
const ok = /추가했습니다/.test(r.result);
...
const r = await api.projects.remove(path);
const ok = /뺐습니다/.test(r.result);
```

**무슨 일이 생기나**: 서버의 성공 문장은 「owner/repo 를 대상 프로젝트에 추가했습니다. …」다(`server/src/issue/projects.ts:364`).

1. 누가 이 문장을 「추가 완료」로 바꾼다.
2. 사용자가 설정에서 저장소를 추가한다.  
   서버에는 추가된다.
3. 화면은 빨간 실패 토스트를 띄우고 입력칸도 비우지 않는다.
4. 사용자는 다시 누르고 「이미 대상 프로젝트입니다」를 받는다.

빼기(`projects.ts:406`, 「… 를 대상 프로젝트에서 뺐습니다.」)도 같다.  
반대로 실패 문장에 「추가했습니다」가 들어가면 실패를 성공으로 본다.  
서버의 GitHub 오류 글이 그대로 붙는 실패 문장(`projects.ts:339`)도 있어 막을 수 없다.

**왜 문제인가**: 성공 여부는 데이터인데 사람이 읽는 문장 안에 숨어 있다.  
서버 안에는 이미 `AddResult.added` 라는 참/거짓 값이 있다(`projects.ts:329-366`).  
경계에서 그 값을 버리고 문장만 보내서, 화면이 문장을 다시 해석한다.

**고치는 방향**: 두 라우트가 `ResultText` 대신 `ActionResult`(`{ ok, result }`, `server/src/api/common.ts:4`)를 돌려주게 하고
화면은 `r.ok` 를 본다.  
`AgentCard.tsx:97`, `agent/view.ts:534` 도 같은 방식으로 옮긴다.  
추가 쪽은 서버에 이미 있는 `added` 를 그대로 `ok` 로 넘기면 된다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 82. 오류 메시지 글을 쪼개 HTTP 상태를 읽는다

- 축: F-경계 데이터 흐름
- 심각도: Warning
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/SystemCard.tsx:279` (메시지를 만드는 곳: `web/src/lib/api.ts:55`, `:98`)

**한 줄 요약**: `api.ts` 의 오류 문구를 바꾸면, 구성 묶음 가져오기가 실패했을 때 「서버 응답을 읽지 못했습니다 ()」처럼 빈 괄호가 보인다.  
`ApiError` 에 상태 번호(`status`)가 있는데, 메시지 문자열에서 「HTTP」와 「— 」를 찾아 잘라 쓰기 때문이다.

**지금 코드**: `e.message.split('— ')[1]` 이 `api.ts` 가 만든 문장의 모양에 기댄다.

```tsx
} catch (e) {
  toast(e instanceof Error && /HTTP/.test(e.message)
    ? `서버 응답을 읽지 못했습니다 (${e.message.split('— ')[1] ?? ''})`
    : '가져오기 실패', 'err');
```

**무슨 일이 생기나**: 지금 `api.ts:98` 은 `${url} — HTTP ${res.status}` 모양으로 메시지를 만든다.  
그래서 지금은 「서버 응답을 읽지 못했습니다 (HTTP 502)」처럼 맞게 나온다.

1. 누가 `api.ts` 의 메시지 모양을 `${url}: HTTP ${status}` 로 바꾼다.
2. 서버가 JSON 이 아닌 답을 보내 구성 묶음 가져오기가 실패한다.
3. `split('— ')[1]` 이 없어서 토스트가 「서버 응답을 읽지 못했습니다 ()」로 빈 괄호를 보인다.

컴파일러는 아무 경고도 주지 않는다.

**왜 문제인가**: 메시지를 만드는 곳(`api.ts`)과 읽는 곳(여기)이 문자열 모양을 몰래 약속하고 있다.  
값은 이미 `ApiError.status` 에 숫자로 있다.

**고치는 방향**: `ApiError` 인지 보고 `status` 를 바로 쓴다.  
한 줄만 고치면 되고, 메시지 문구와 상관없어진다.

```tsx
toast(e instanceof ApiError ? `서버 응답을 읽지 못했습니다 (HTTP ${e.status})` : '가져오기 실패', 'err');
```

**근거**: `web/.claude/skills/frontend-fundamentals/skills/coupling/SKILL.md`

#### 83. 구성 묶음 미리보기의 공백 떼기가 서버와 다르다

- 축: F-불필요한 로직
- 심각도: Warning
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/bundle.ts:2-4`, `:27-54`, `:57-60`, `:85` (서버:
  `server/src/mcp/mcp-server.ts:146`, `:68`, `:194`)

**한 줄 요약**: 구성 묶음을 가져올 때 확인 창이 보여 준 MCP 목록과 실제로 저장되는 목록이 다를 수 있다.  
화면은 옛 Java 판 `strip()` 의 공백 집합을 손으로 옮겨 쓰는데, 지금 서버는 JS `trim()` 을 써서 두 결과가 다르다.  
파일 머리의 「서버와 같은 기준」 설명이 사실과 다르다.

**지금 코드**: `WS` 표가 옛 Java 판 규칙이고, `isRemote` 가 그 표로 유형을 가른다.

```ts
// Java String.strip() 이 지우는 공백(... U+001C~U+001F 포함, NBSP·U+2007·U+202F 제외)과 같은 집합
const WS = [[9, 13], [32, 32], [0x1c, 0x1f], ...];
export function isRemote(t: unknown): boolean {
  const k = strip(text(t)).toLowerCase();
  return k === 'http' || k === 'sse';
}
```

**무슨 일이 생기나**: 서버는 `(input.type ?? '').trim().toLowerCase()` 로 유형을 읽는다(`mcp-server.ts:146`).  
JS `trim()` 은 NBSP(U+00A0), U+FEFF 를 지우고 U+001C~U+001F 는 지우지 않는다.  
화면은 그 반대다.  
node 로 `trim()` 을 실행해 확인했다: `"\u00a0http"` 는 `"http"` 가 되고, `"x\u001c"` 는 그대로다.

- `type: "\u00a0http"` 인 묶음: 서버는 원격(http)으로 저장한다.  
  화면은 실행 명령으로 보고 경고와 체크를 요구한다.
- 실행 명령 끝에 U+001C 가 붙은 묶음: 화면은 떼고 보여 주고, 서버는 붙은 채 저장한다.  
  확인 창이 보여 준 명령과 실제 저장된 명령이 한 글자 다르다.

지금은 서버가 이상한 유형을 거부하므로 「경고 없이 실행 명령이 들어가는」 쪽으로는 깨지지 않는다.  
그러나 「보인 목록과 저장되는 목록이 같다」는 이 파일의 목적이 지켜지지 않는다.  
보통 사람이 만든 묶음에는 이런 문자가 없으므로 흔히 겪지는 않는다.

**왜 문제인가**: 서버를 TypeScript 로 옮기며 서버 쪽 규칙이 바뀌었는데, 화면의 손수 만든 공백 표가 옛 규칙에 남았다.  
같은 판단을 두 곳에 두면 이렇게 갈라진다.

**고치는 방향**: `strip` 과 `WS` 를 지우고 서버와 같이 `trim()` 을 쓴다.  
더 좋게는 판별 함수(`isRemote`, `argLines`)를 `server/src/api/` 처럼 서버와 함께 쓰는 곳에 두고 두 쪽이 같은 함수를 부른다.  
그러면 서버 규칙이 바뀔 때 화면이 따로 남지 않는다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 84. 서버의 오류 응답을 요청 함수마다 다르게 다루고, 타입에 없는 모양이 화면까지 간다

- 축: F-백엔드와 다른 타입
- 심각도: Warning
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/api.ts:52-58`, `web/src/lib/api.ts:64-66`, `web/src/lib/api.ts:96-101`,
  `web/src/screens/settings/PortsCard.tsx:80-81`, `web/src/screens/settings/PortsCard.tsx:148`,
  `web/src/screens/workspace/FilePanel.tsx:39`

**한 줄 요약**: 서버 안에서 오류가 나면, 사용자는 「연결 실패: undefined」나 빈 파일 패널을 보고 이유를 알 수 없다.  
서버는 모든 오류를 `{ok:false, result}` 로 답하는데, 화면 코드는 그 모양을 "정상 응답"으로 믿기 때문이다.

**지금 코드**: 마지막 줄의 `as T` 가 받은 JSON 을 검사 없이 원하는 타입으로 본다.

```ts
// api.ts:96-101 (postForm·getView 가 쓴다)
async function readResult<T>(url: string, res: Response): Promise<T> {
  if (!(res.headers.get('content-type') ?? '').includes('json')) {
    throw new ApiError(res.status, `${url} — HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}
```

서버 쪽(`server/src/http/app.ts:82-89`)은 예상 못 한 오류를 500 `{ ok: false, result: '요청을 처리하지 못했습니다.' }` 로,
잘못된 입력을 400 `{ ok: false, result }` 로 답한다.

**무슨 일이 생기나**:

- 「설정 -> 연동」에서 시험을 누르고 서버 안에서 오류가 나면 답은 `{ok:false, result}` 다.  
  화면은 이것을 `TestResult`(`ok, message, elapsedMs`)로 믿고 토스트에 "연결 실패: undefined" 를
  띄운다.  
  카드의 결과 줄은 값이 비어 「✖  · ms」 로 보인다(`PortsCard.tsx:148`).
- 작업 공간 파일 패널은 `{error}` 가 있는지로만 오류를 가린다(`FilePanel.tsx:39`).  
  400 `{ok:false, result}` 나 500 이 오면 오류가 아닌 파일/폴더 자료로 보고 그대로 담는다.  
  내용 칸이 없어 빈 화면이 된다.
- 반대로 `getJson` 은 2xx 가 아니면 본문을 버리고 "`/api/… — HTTP 400`" 만 던진다.  
  서버가 보낸 한국어 이유가 사라진다.

서버 안 오류는 드물지만, 생기면 사용자는 원인을 화면에서 알 길이 없다.

**왜 문제인가**: 경계(서버와 화면 사이)에서 실제 오는 모양과 타입이 다르다.  
`as T` 는 검사가 아니라 "그렇다고 치자"는 선언이라, TypeScript 가 잘못을 잡지 못한다.

**고치는 방향**: 오류 응답 처리를 한 곳에 모은다.  
2xx 가 아니고 본문이 `{ok:false, result}` 면 `ApiError(status, result)` 를 던진다.  
보기 API 의 400 `{error}` 만 예외로 값으로 돌려준다.  
그러면 화면은 "정상 값" 또는 "던진 오류" 두 가지만 본다.  
고칠 곳은 `api.ts` 의 `getJson` 과 `readResult` 두 함수다.

**근거**: `server/src/http/app.ts:51-89`, `server/src/http/workspace-routes.ts:39-48`, 이 문서의 리뷰 지침 F 축

#### 85. 같은 값을 state 와 ref 에 함께 들고 손으로 맞춘다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:80-91`, `Agent.tsx:114-115`, `Agent.tsx:122-129`,
  `Agent.tsx:203-205`, `Agent.tsx:239-240`, `Agent.tsx:275-276`, `Agent.tsx:396-401`

**한 줄 요약**: 세션을 고르는 새 길을 더하다 한 줄을 빠뜨리면, 화면은 새 세션을 강조하는데 활동 로그는 옛 세션 것만 쌓인다.  
목록, 프로젝트, 고른 세션, 세션 내용, 집중 보기를 각각 두 칸에 나눠 들고, 바꿀 때마다 둘 다 손으로 바꾸기 때문이다.

**지금 코드**: `selRef.current = id;` 와 `setSelId(id);` 처럼 같은 값을 두 줄로 바꾼다.

```tsx
const [overview, setOverview] = useState<AgentOverview | null>(null);
const ovRef = useRef<AgentOverview | null>(null);
...
const [selId, setSelId] = useState<number | null>(null);
const selRef = useRef<number | null>(null);
...
selRef.current = id;
setSelId(id);
...
const toggleFocus = () => {
  const on = !focusRef.current;
  focusRef.current = on;
  setFocusState(on);
```

**무슨 일이 생기나**: 이 컴포넌트에는 `useRef` 가 22개 있다.  
다섯 쌍은 같은 값을 state(바뀌면 화면을 다시 그리는 값)와 ref(값을 기억하지만 바뀌어도 화면을 다시 그리지 않는 칸)에 둔다.  
고른 세션은 지금 `Agent.tsx:203-204` 와 `:239-240` 두 곳에서 두 칸을 함께 바꾼다.

1. 누가 세션을 고르는 새 길을 더하면서 `setSelId` 만 부르고 `selRef` 를 빠뜨린다.
2. 화면은 새 세션을 강조한다.
3. 실시간 이벤트를 받는 `onEvent`(353줄)는 `e.sessionId === selRef.current` 로 비교한다.  
   그래서 옛 세션의 이벤트만 로그에 붙이고, 새 세션의 이벤트는 버린다.
4. 사용자는 고른 세션의 활동 로그가 멈춘 것을 본다.

이런 어긋남은 화면만 봐서는 원인을 찾기 어렵다.  
`focusRef` 는 특히 필요가 없다.  
`toggleFocus` 는 매 그리기마다 새로 만들어지므로(402-403줄) `focus` state 를 바로 읽어도 된다.

**왜 문제인가**: state 는 화면을 그리는 값, ref 는 그리기와 상관없는 값이다.  
한 값을 두 곳에 두면 원본이 둘이 된다.  
비동기 콜백이 "지금 값"을 읽어야 해서 생긴 구조지만, 손으로 맞추는 것은 깨지기 쉽다.

**고치는 방향**: 조회 순번, 고른 세션, 세션 데이터, 목록을 화면 밖의 작은 저장소(모듈 객체 + `useSyncExternalStore`) 하나로 옮긴다.  
콜백은 `store.get()` 으로 지금 값을 읽고, 화면은 구독해서 그린다.  
그러면 state/ref 쌍이 사라진다.  
먼저 `focusRef` 를 지우고 `setFocusState((f) => !f)` 와 저장 쓰기를 나누는 것부터 할 수 있다.

같은 방식이 다른 영역에도 있다: `web/src/screens/research/Research.tsx:58-80`, `Research.tsx:127`,
`Research.tsx:152`, `Research.tsx:178`.

**근거**: 리뷰 지침 「같은 값을 state 와 ref 에 함께 들고 손으로 맞추는 코드」,
https://react.dev/reference/react/useSyncExternalStore

#### 86. 「이슈 목록」 창이 같은 값을 state 와 ref 에 함께 들고 손으로 맞춘다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/IssueList.tsx:60`, `IssueList.tsx:73-74`, `IssueList.tsx:106-107`,
  `IssueList.tsx:131-132`, `IssueList.tsx:172`, `IssueList.tsx:183`, `IssueList.tsx:239`,
  `IssueList.tsx:261`

**한 줄 요약**: 저장소를 고르는 새 길을 더하다 한 줄을 빠뜨리면, 다른 저장소의 「큐에 넣었습니다」 안내가 지금 저장소 칸에 뜬다.  
고른 저장소는 `sel`(state)과 `selRef`(ref)에, 창이 열렸는지는 `open`(props)과 `openRef`(ref)에 따로 들고 있기 때문이다.

**지금 코드**: `selRef.current = path;` 와 `setSel(path);` 두 줄이 같은 값을 따로 바꾸고, 안내는 `selRef` 만 본다.

```tsx
const [sel, setSel] = useState('');
const selRef = useRef('');
const openRef = useRef(false);
...
selRef.current = path;   // pick
setSel(path);
...
if (openRef.current && selRef.current.toLowerCase() === d.project.toLowerCase()) {
  setMsg({ text: line, err: !ok });
}
```

**무슨 일이 생기나**: 이슈를 「시작」하면 서버 답이 올 때 `selRef` 로 지금 저장소를 확인해 안내를 띄울지 정한다.  
지금은 저장소를 바꾸는 두 곳(`pick` 106-107줄, `start` 131-132줄)이 두 칸을 함께 바꾼다.

1. 누가 저장소를 바꾸는 새 길(예: 키보드 화살표)을 더하면서 `setSel` 만 부른다.
2. 사용자가 저장소 A 의 이슈를 「시작」하고, 답을 기다리는 동안 새 길로 저장소 B 를 고른다.
3. 화면은 B 를 보여 주지만 `selRef` 는 아직 A 다.
4. A 의 답이 오면 「큐에 넣었습니다」가 B 의 칸에 뜬다.

`openRef` 도 `useEffect`(172줄)와 `onClosed`(183줄) 두 곳에서 따로 고친다.

**왜 문제인가**: state 는 화면에 쓰는 값, ref 는 기다린 뒤(비동기) 최신 값을 읽으려고 둔 사본이다.  
사본은 원본이 바뀌는 모든 곳에서 같이 고쳐야 한다.  
이런 코드가 늘면 「왜 이 안내가 여기 떴나」를 따라가기 어렵다.

**고치는 방향**: 사본이 필요 없게 만든다.

- 안내에 저장소를 같이 담는다: `setMsg({ text, err, project: d.project })`.  
  그리고 그릴 때 `msg !== null && samePath(msg.project, sel)` 일 때만 보인다.  
  기다린 뒤 `sel` 을 볼 필요가 없어진다.
- 700ms 뒤 다시 읽기는 타이머를 ref 하나에 두고 `onClosed` 에서 `clearTimeout` 한다.  
  그러면 `openRef` 확인이 필요 없다.  
  지금은 창을 닫아도 타이머가 남아, 닫힌 뒤에도 `reloadOverview` 를 부른다(`IssueList.tsx:260-262`).

**근거**: 지침의 「같은 값을 state 와 ref 에 함께 들고 손으로 맞추는 코드」,
https://react.dev/learn/choosing-the-state-structure#avoid-duplication-in-state
#### 87. 대상 프로젝트 목록을 창과 부모 화면이 따로 들고, 같은 조회를 세 곳에서 한다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/IssueList.tsx:59`, `IssueList.tsx:116-119`, `IssueList.tsx:130`,
  `IssueList.tsx:142-150`, `IssueList.tsx:244-249`, (겹침) `web/src/screens/agent/Agent.tsx:84`,
  `Agent.tsx:126-139`

**한 줄 요약**: 「이슈 목록」 창을 연 채 다른 브라우저 탭에서 대상 프로젝트를 빼면, 창에는 뺀 저장소가 ★ 를 단 채 남는다.  
대상 프로젝트 목록을 부모의 `projects` 와 창의 `targets` 두 곳에 따로 들기 때문이다.

**지금 코드**: 창은 열 때 `setTargets(projects)` 로 부모 값을 복사하고, 그 뒤로는 `applyTargets` 로 두 곳을 함께 고친다.

```tsx
const [targets, setTargets] = useState<readonly string[]>([]);
const applyTargets = (paths: readonly string[]) => {
  setTargets(paths);
  onTargets(paths);          // 부모의 projects 도 같은 값으로
};
...
setTargets(projects);        // 열 때 부모 값으로 덮는다
```

**무슨 일이 생기나**:

1. 에이전트 화면에서 「이슈 목록」 창을 연다.  
   창은 부모의 `projects` 를 `targets` 로 복사한다(`IssueList.tsx:130`).
2. 다른 브라우저 탭의 설정 화면에서 대상 프로젝트 하나를 뺀다.  
   설정 화면은 `changed('projects')` 로 알린다(`settings/ProjectsCard.tsx:71`).
3. 부모는 `useRefresh(['projects'], loadProjects)` 로 새 목록을 받는다(`Agent.tsx:323`).  
   창의 `targets` 는 아무도 고치지 않는다.
4. 창 왼쪽 목록 맨 위에 뺀 저장소가 ★ 를 단 채 그대로 있다.  
   창을 닫았다 다시 열어야 맞는다.

이미 같은 조회가 갈라져 있다.  
「대상 목록 읽기 -> 경로만 뽑기」가 `Agent.tsx:139`, `IssueList.tsx:147`, `IssueList.tsx:248` 세 곳에 있다.  
부모의 `loadProjects` 는 순번(`projSeq`)으로 늦게 온 옛 응답을 버린다.  
창의 `IssueList.tsx:246` 조회는 순번도 취소도 없다.  
또 창에서 이슈를 시작해 대상 프로젝트가 늘면 `changed('projects')`(`:244`)가 부모의 조회를 부르고, 창도 `:246` 에서 따로 조회한다.  
같은 목록을 한 번에 두 번 읽는다.  
창이 열려 있지 않을 때나 이 창에서만 목록을 바꿀 때는 겪지 않는다.

**왜 문제인가**: 부모가 이미 이 목록의 주인이다.  
자식이 복사본을 들면 어느 쪽이 맞는지 정할 규칙이 없다.  
부모 쪽도 `projects` state(화면에 보이는 값을 React 가 기억하는 칸)와
`projRef` ref(값을 기억하지만 바뀌어도 화면을 다시 그리지 않는 칸)를 함께 든다(`Agent.tsx:126-128`).  
그래서 사본이 셋이다.

**고치는 방향**: 창은 `targets` state 를 지우고 `projects` props 를 그대로 쓴다.  
창에서 새로 읽어야 하면 부모의 `loadProjects` 를 props 로 받아 부른다.  
경로 뽑기는 부모 한 곳(`Agent.tsx:139`)에만 남고, 창의 두 곳(`:147`, `:248`)과 `applyTargets` 가 빠진다.

**근거**: https://react.dev/learn/sharing-state-between-components

#### 88. 같은 값을 state 와 ref 에 함께 들고 손으로 맞춘다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:70-71`, `:73-74`, `:77-78`, `:86-88`, `:92-93`,
  `:94-95`, `:96-97`

**한 줄 요약**: 다음에 누가 두 칸 중 한 칸만 바꾸면, 작업 공간 화면에 고른 대화 대신 옛 대화가 다시 그려질 수 있다.  
목록, 고른 작업 공간, 대화, 입력 글, 모델, 보내는 중, 바쁜 차례 일곱 값을 모두 두 벌로 들기 때문이다.

**지금 코드**: 값마다 `useState` 한 줄과 `useRef` 한 줄이 짝을 이룬다.

```tsx
const [ov, setOvState] = useState<WorkspaceOverview | null>(null);
const ovRef = useRef<WorkspaceOverview | null>(null);
const [sel, setSelState] = useState<number | null>(null);
const selRef = useRef<number | null>(null);
const [conv, setConvState] = useState<Conv>(() => emptyConv(null));
const convRef = useRef(conv);
const putConv = (c: Conv) => { convRef.current = c; setConvState(c); };
```

state 는 화면에 보이는 값을 React 가 기억하는 칸이다.  
바뀌면 화면을 다시 그린다.  
ref 는 값을 기억하지만 바꿔도 다시 그리지 않는 칸이다.

**무슨 일이 생기나**: 비동기 함수가 "지금 값"을 보려고 ref 를 두었다.  
그래서 값을 바꿀 때마다 두 칸을 함께 바꿔야 한다.  
맞추는 방식이 이미 세 갈래다.

- `putConv`, `putSel`, `setModel`, `markBusy` 는 감싼 함수로 맞춘다.
- `setOvState` 는 `:318-319` 에서, `setSending` 은 `:554-555`, `:580-581` 에서 손으로 두 줄을 쓴다.
- `textRef` 는 그리기 중에 맞춘다(지적 1).

다음 수정 때 생길 버그는 이렇다.

1. 누가 새 코드에서 `putConv` 대신 `setConvState` 를 바로 부른다.  
   화면은 새 대화를 그리지만 `convRef` 는 옛 대화를 가리킨다.
2. 2초마다 도는 폴링(`:413-420`)이 `convRef.current` 를 보고 옛 대화를 읽는다(`loadThread`, `:220`).
3. 응답 확인(`:238`)도 `convRef.current.thread` 와 견주므로 통과한다.  
   옛 대화가 `putConv` 로 화면을 덮는다.

사용자에게는 "고른 대화가 잠깐 뒤 다른 대화로 바뀐다"로만 보이고, 어느 줄에서 갈렸는지 찾기 어렵다.  
`busyTurns` 는 `busyRef` 의 복사본이라 `new Set(busyRef.current)` 로 매번 다시 만든다(`:189`).  
지금은 모든 길이 짝을 맞추고 있어 사용자가 겪지는 않는다.

**왜 문제인가**: 원본이 둘이면 손으로 맞추는 모든 곳이 버그 후보다.  
맞추는 방식이 세 갈래라, 새 코드를 쓰는 사람이 어느 방식을 따라야 하는지 코드만 보고 알 수 없다.

**고치는 방향**: 화면 상태를 `useReducer`(상태 바꾸는 규칙을 한 함수에 모은 hook) 하나로 모으고, 비동기 함수는 `dispatch` 만 부른다.  
오래된 응답 거르기는 지금처럼 순번으로 하되 reducer 안에서 비교한다.  
단계적으로는 set 함수를 감싼 것만 남기고 `setConvState` 같은 원래 setter 를 이름으로 숨긴다.  
그러면 두 칸 중 한 칸만 바꾸는 길이 사라진다.

**근거**: `web/.claude/skills/review-react/rules/rerender-use-ref-transient-values.md`,
https://react.dev/learn/choosing-the-state-structure#avoid-redundant-state

#### 89. 파일 패널 상태를 state 와 ref 두 곳에 들고 손으로 맞춘다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/FilePanel.tsx:89-90`, `:104-107`, `:384`, `Pop.tsx:32-33`, `:41-53`

**한 줄 요약**: 다음에 누가 한쪽만 바꾸는 코드를 넣으면, 파일 패널은 B 파일을 보여 주는데 수정 확인과 「새 창으로」는 A 파일을 다룬다.  
패널 상태의 원본이 화면용 state 와 이벤트용 ref 두 벌이기 때문이다.

**지금 코드**: `update` 가 `stRef` 를 먼저 바꾸고 같은 값을 `setSt` 에 넣어 두 칸을 맞춘다.

```tsx
const [st, setSt] = useState<PanelState>(() => fresh(...));
const stRef = useRef(st);
const update = (f: (s: PanelState) => PanelState) => {
  stRef.current = f(stRef.current);
  setSt(stRef.current);
};
return { st, now: () => stRef.current, ... };
```

**무슨 일이 생기나**: 지금은 `setSt` 를 부르는 곳이 `update` 안(`:106`) 하나뿐이라 맞는다.  
다음 수정 때 생길 버그는 이렇다.

1. 누가 `setSt(...)` 를 바로 부르거나 함수형 갱신(`setSt(s => ...)`)을 쓴다.  
   화면은 B 파일을 그리고, `stRef` 는 A 파일에 머문다.
2. 3초마다 도는 수정 확인(`:370`)이 `stRef.current` 를 보고 A 파일을 다시 읽는다.
3. `now()` 를 쓰는 곳도 모두 A 파일을 본다.
   - 「새 창으로」(`Workspace.tsx:709`)는 A 파일을 열어 둔 채 새 창을 띄운다.
   - 선택한 글을 인용할 때 붙는 파일 이름(`Workspace.tsx:1188`, `Pop.tsx:173`)이 A 가 된다.
   - Esc 로 트리를 닫는 판단(`Workspace.tsx:863`, `Pop.tsx:135`)이 A 의 상태로 이뤄진다.

`Pop.tsx` 의 `follow`/`followRef` 도 같은 짝이고, `applyFollow`(`:41-53`)가 손으로 맞춘다.

**왜 문제인가**: state(화면에 보이는 값을 React 가 기억하는 칸, 바뀌면 화면을 다시 그린다)와 ref(다시 그리지 않는 메모 칸)에 같은 값을 두면,
둘을 맞추는 책임이 사람에게 넘어온다.  
어긋나면 어느 쪽이 맞는지 알 수 없다.

**고치는 방향**: 원본을 하나로 둔다.  
비동기 조회가 결과를 넣을 때 필요한 확인(같은 파일인가, 같은 순번인가)을 `useReducer` 의 동작 안에서 한다.  
예: `dispatch({ type: 'fileLoaded', path, seq, data })` 에서 reducer 가
`s.file === path && s.fileSeq === seq` 일 때만 반영한다.  
그러면 비동기 코드가 최신 상태를 미리 읽을 필요가 없다.

**근거**: 리뷰 지침 「같은 값을 state 와 ref 에 함께 들고 손으로 맞추는 코드」,
https://react.dev/learn/choosing-the-state-structure#avoid-redundant-state

#### 90. "보내는 중" 표시를 state 와 ref 에 같이 들고 있다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/RegisterIssue.tsx:30-31`, `:72-73`, `:83-84`,
  `WorkspaceDialog.tsx:48-49`, `:119-123`, `:136-137`, `:143`, `:149-150`, `:163-164`

**한 줄 요약**: 다음에 누가 두 칸 중 한쪽만 되돌리면, 작업 공간 창의 버튼이 영영 잠기거나 같은 저장 요청이 두 번 나간다.  
`busy` 와 `busyRef` 가 "보내는 중"이라는 같은 사실을 두 번 적기 때문이다.

**지금 코드**: 시작할 때 두 줄, 끝날 때 두 줄을 짝지어 쓴다.

```tsx
const [busy, setBusy] = useState(false);
const busyRef = useRef(false);
...
busyRef.current = true;
setBusy(true);
...
} finally {
  busyRef.current = false;
  setBusy(false);
}
```

**무슨 일이 생기나**: 지금은 세 함수(`register`, `save`, `remove`)가 모두 둘을 함께 바꾼다.  
다음 수정 때 생길 버그는 이렇다.

1. 누가 작업 공간 창에 새 동작을 더하면서 `setBusy(true)` 만 쓴다.
2. 버튼은 회색으로 막힌다.  
   그러나 경로 칸과 이름 칸의 Enter 키(`WorkspaceDialog.tsx:197`, `:317`)는 `save` 를 부르고,
   `save` 는 `busyRef` 만 본다(`:119`).
3. 새 동작이 끝나기 전에 Enter 를 누르면 저장 요청이 그대로 나간다.

반대로 `finally` 에서 ref 만 되돌리면 버튼이 회색으로 남는다.  
같은 화면 앱의 플랫폼 관리 창은 이미 ref 없이 `sending` state 하나로 막는다(`ui/Maintain.tsx:203`).

**왜 문제인가**: React 18 부터 클릭/키 입력 같은 사용자 이벤트에서 바꾼 state 는 다음 이벤트 전에 화면에 반영된다.  
그래서 다음 Enter 처리기는 이미 `busy === true` 를 본다.  
ref 짝이 없어도 연타가 막힌다.

**고치는 방향**: `busyRef` 를 지우고 함수 첫 줄을 `if (busy) return;` 으로 바꾼다.  
고칠 곳은 `RegisterIssue.tsx` 의 `register` 하나와 `WorkspaceDialog.tsx` 의 `save`, `remove` 둘이다.  
확인하려면 개발 서버에서 저장 버튼을 빠르게 두 번 누르고 Enter 를 연타해 요청이 하나만 나가는지 본다.

**근거**: https://react.dev/blog/2022/03/29/react-v18#new-feature-automatic-batching,
`web/.claude/skills/review-react/rules/rerender-use-ref-transient-values.md`

#### 91. 같은 값을 state 와 ref 에 함께 들고 손으로 맞춘다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:57-63`, `:79-82`, `:127-128`, `:152-153`, `:178-179`,
  `web/src/screens/research/ask-state.ts:36-53`, `:72-75`,
  `web/src/screens/research/attachments.tsx:47-54` (같은 판단: `web/src/screens/agent/Agent.tsx:88-93`,
  `:120-128`)

**한 줄 요약**: 다음에 누가 짝 중 한 줄을 빠뜨리면, 리서치 화면 목록에서 고른 스레드와 오른쪽 내용이 서로 다른 스레드가 된다.  
목록/고른 스레드/스레드 내용/선택지/칩/브랜치/첨부를 모두 "화면용 칸"과 "최신값 상자" 두 군데에 두기 때문이다.

**지금 코드**: 값마다 `useState` 와 `useRef` 가 짝이고,
바꿀 때도 `selRef.current = root;` 와 `setSelRoot(root);` 두 줄을 짝지어 쓴다.

```tsx
// Research.tsx
const [overview, setOverview] = useState<ResearchOverview | null>(null);
const ovRef = useRef<ResearchOverview | null>(null);
const [selRoot, setSelRoot] = useState<number | null>(null);
const selRef = useRef<number | null>(null);
const [data, setData] = useState<ThreadData | null>(null);
const dataRef = useRef<ThreadData | null>(null);
...
selRef.current = root;
setSelRoot(root);
```

**무슨 일이 생기나**: 비동기 함수가 "지금 값"을 읽으려고 ref(값을 기억하지만 바뀌어도 화면을 다시 그리지 않는 칸)를 둔 것이다.  
대신 값을 바꿀 때마다 두 줄을 짝지어 써야 한다.  
맞추는 방식은 이미 값마다 다르다.

- 스레드 내용, 선택지, 칩, 첨부는 감싼 함수(`putData`, `setOptions`, `setEntries`, `update`)로 맞춘다.
- 고른 스레드는 감싼 함수 없이 `:127-128`, `:152-153` 두 곳에서 손으로 두 줄을 쓴다.
- 목록은 `:178-179` 에서 손으로, 브랜치는 `loadBranches` 안의 `put`(`ask-state.ts:72-75`)으로 맞춘다.

다음 수정 때 생길 버그는 이렇다.

1. 누가 새 길(예: 후속 질문 뒤 스레드 바꾸기)에서 `setSelRoot(x)` 만 부르고 `selRef` 를 빠뜨린다.
2. 목록 강조는 state 를 따라 x 로 옮긴다.
3. 조회는 ref 를 따라 옛 스레드를 읽어 오른쪽에 그린다.

사용자에게는 "목록에서 고른 스레드와 오른쪽 내용이 다르다"로만 보인다.  
일곱 쌍이 세 파일에 있어 빠뜨리기 쉽다.  
에이전트 화면(`Agent.tsx:88-93`, `:120-128`)도 같은 방식이다.  
지금은 모든 길이 짝을 맞추고 있어 사용자가 겪지는 않는다.

**왜 문제인가**: 한 값의 원본은 하나여야 한다.  
원본이 둘이면 언제 어긋났는지 추적하기 어렵다.

**고치는 방향**: 원본을 하나로 줄인다.  
아래 둘 중 하나를 쓴다.

- 스레드 조회 상태(목록, 고른 id, 내용, 순번)를 `useReducer` 하나나 작은 외부 저장소(`useSyncExternalStore`)로 모은다.  
  비동기 함수는 저장소의 `get()` 으로 지금 값을 읽는다.
- 칩/첨부처럼 "지금 값으로 다음 값을 만드는" 곳은 함수형 갱신 `setEntries((prev) => ...)` 으로 바꿔 ref 를 없앤다.

**근거**: https://react.dev/learn/choosing-the-state-structure#avoid-redundant-state ,
`web/.claude/skills/review-react/rules/rerender-functional-setstate.md`

#### 92. 이슈 자동화 카드의 숫자 칸은 같은 값을 state 3개와 ref 로 들고 손으로 맞춘다

- 축: H-원본이 둘인 상태
- 심각도: Warning
- 확신: 중간
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/settings/AutomationCard.tsx:63-67`,
  `web/src/screens/settings/AutomationCard.tsx:71-88`,
  `web/src/screens/settings/AutomationCard.tsx:163`

**한 줄 요약**: 설정 화면에서 숫자를 고쳤다가 원래 값으로 되돌리면, 다른 탭에서 바꾼 서버 값이 사용자의 입력을 덮는다.  
「사용자가 고친 칸은 두고, 안 고친 칸만 서버 값으로」라는 규칙을 state/ref/인자로 손수 맞추기 때문이다.  
자동 병합 절은 같은 규칙을 다른 방식으로 또 구현했다.

**지금 코드**: 입력 글이 `filled` 에 적어 둔 지난 서버 값과 같으면 "안 고쳤다"로 보고 새 서버 값으로 바꾼다(`:84`).

```tsx
// AutomationCard.tsx:63-67
const [timeout, setTimeoutText] = useState('');
const [fixMax, setFixMax] = useState('');
const [reviewMax, setReviewMax] = useState('');
const filled = useRef<{ timeout: string; fixMax: string; reviewMax: string } | null>(null);
// AutomationCard.tsx:80-86
const prev = filled.current;
filled.current = next;
setTimeoutText((t) => (force || prev === null || t === prev.timeout ? next.timeout : t));
```

**무슨 일이 생기나**: 서버 값이 `info`(state) 안에도, `filled`(ref: 화면을 다시 그리지 않고 값만 기억하는 칸) 안에도,
세 입력 state 안에도 있다.  
「사용자가 고쳤는가」는 「입력 글이 지난번 채운 서버 값과 같은가」로 추측한다.

1. CI 대기 상한 칸에 서버 값 60 이 채워져 있다.
2. 사용자가 61 로 바꿨다가 다시 60 으로 되돌린다.  
   사용자는 60 을 골랐지만, 코드는 「안 고침」으로 판정한다.
3. 다른 브라우저 탭에서 같은 값을 90 으로 저장한다.
4. 이 탭이 다시 보이면 `useOnShow(load)`(`:92`)가 서버 값을 다시 읽는다.  
   칸이 90 으로 바뀌고, 사용자는 이를 모른 채 「숫자 저장」을 누를 수 있다.

두 탭에서 같은 칸을 동시에 고칠 때만 겪으므로 드물다.  
새 숫자 칸을 하나 더하려면 state 하나, `filled` 의 칸 하나, `load` 의 줄 하나, 저장 목록 한 줄을 모두 맞춰야 한다.  
자동 병합 절(`AutoMerge.tsx:54-83`)은 같은 규칙을 effect 와 `force` ref 로 따로 구현했다(지적 104).  
이 카드는 `force` 를 `load` 의 인자로 받아 세 칸을 한꺼번에 덮고, 자동 병합 절은 `force` ref 를 숫자 묶음과 위험 경로로 나눠 든다.  
같은 규칙이 두 모양이라, 한쪽을 고칠 때 다른 쪽을 같이 고쳐야 하는지 알기 어렵다.

**왜 문제인가**: 같은 값의 원본이 여럿이면 어느 것이 맞는지 손으로 맞춰야 하고, 하나를 빠뜨리면 화면이 어긋난다.  
버그가 나도 어느 칸이 틀렸는지 추적하기 어렵다.

**고치는 방향**: 「사용자가 고친 칸만」 따로 들고, 보여 줄 값은 그릴 때 계산한다.

```tsx
const [edits, setEdits] = useState<Partial<Record<'ciTimeoutMin' | 'ciFixMax' | 'reviewFixMax', string>>>({});
const shown = (k) => edits[k] ?? String(info?.[k] ?? '');
// 저장에 성공한 칸은 edits 에서 지운다 → 다음 서버 값이 그대로 보인다
```

이러면 `filled` ref, `force` 인자, 세 입력 state 가 모두 필요 없다.  
사용자가 한 번이라도 고친 칸은 `edits` 에 남으므로, 원래 값으로 되돌려도 서버 값에 덮이지 않는다.  
자동 병합 절도 같은 방식으로 맞춘다.

**근거**: `web/.claude/skills/review-react/rules/rerender-derived-state-no-effect.md`,
https://react.dev/learn/choosing-the-state-structure#avoid-duplication-in-state

#### 93. 모델 선택 상자는 「기본」을 보이는데 보낼 때는 저장해 둔 다른 모델을 보낸다

- 축: H-원본이 둘
- 심각도: Warning
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/Maintain.tsx:76`, `:212`, `:310`, `:360-364`

**한 줄 요약**: 플랫폼 관리 창에서 「기본」 모델이 골라진 것으로 보이는데, 요청을 보내면 서버가 모델 오류로 거부한다.  
화면에 보이는 모델(`shownModel`)과 서버로 보내는 모델(`model`)이 다른 값이기 때문이다.

**지금 코드**: 선택 상자는 `shownModel` 을 그리고, 요청은 `model` 을 보낸다(`:212`).

```tsx
const [model, setModel] = useState(() => readText(KEYS.maintModel) ?? '');
...
const shownModel = models.includes(model) ? model : '';
...
const r = await api.maintain.submit(q, conv.thread, model);   // shownModel 이 아니라 model
```

**무슨 일이 생기나**:

1. 예전 판에서 모델 `opus-x` 를 골라 두었다(localStorage `da-maint-model`).
2. 새 판의 모델 목록은 `fable`, `opus`, `sonnet`, `haiku` 이고,
   그 이름이 없다(`server/src/maintain/maintain.ts:18`).  
   선택 상자는 목록에 없으니 「기본 (…)」을 보인다.
3. 사용자가 요청을 보내면 화면은 `opus-x` 를 보낸다.  
   서버가 「모델은 [fable, opus, sonnet, haiku] 중 하나여야 합니다: opus-x」로 거부한다
   (`server/src/maintain/service.ts:273-281`).  
   창에는 이 글이 오류 안내로 뜨고 요청은 접수되지 않는다.
4. 사용자는 이미 「기본」이 골라져 있어 다시 「기본」을 골라도 change 이벤트가 나지 않는다.  
   다른 모델을 골랐다가 「기본」으로 돌아와야 풀린다.

저장해 둔 모델이 목록에 있으면 겪지 않는다.  
작업 공간 화면은 같은 경우를 이미 처리한다.  
목록을 받으면 고를 수 없게 된 저장값을 지운다(`screens/workspace/Workspace.tsx:325-327`).  
같은 "저장해 둔 모델" 문제를 두 창이 다르게 다룬다.

**왜 문제인가**: 같은 「고른 모델」을 두 값이 나눠 들고 있다.  
보이는 값과 보내는 값이 갈라지면 사용자가 본 대로 동작하지 않는다.

**고치는 방향**: 보낼 때도 `shownModel` 을 쓰거나, 처음 정보를 받았을 때 목록에 없는 저장값을 지운다.  
계산한 값 하나(`shownModel`)만 화면과 요청에 함께 쓰는 쪽이 단순하다.  
고칠 곳은 `:212` 한 줄이다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`,
https://react.dev/learn/choosing-the-state-structure#avoid-redundant-state

#### 94. 알림함 저장 값을 두 벌 들고 손으로 맞춘다, 읽는 함수가 몰래 쓴다

- 축: H-같은 값의 원본이 둘
- 심각도: Warning
- 확신: 중간
- 영역: lib
- 위치: `web/src/lib/notices.ts:125-132`, `web/src/lib/notices.ts:134-141`

**한 줄 요약**: 다음에 누가 `persist` 없이 알림 기록을 바꾸면, 저장소가 막힌 브라우저에서 지운 알림이나 읽음 표시가 되살아난다.  
알림 기록이 `state.local` 과 `mem` 두 칸에 있고, 이름이 "읽기"인 `readLocal` 이 `mem` 을 바꾸기 때문이다.

**지금 코드**: `readLocal` 은 읽으면서 `mem` 을 쓰고, `set` 은 `persist` 일 때만 `mem` 을 맞춘다.

```ts
let mem: NoticeStore = EMPTY;
function readLocal(): NoticeStore {
  const v = readJson(KEYS.notices);
  if (isStore(v)) {
    mem = parseStore(v);
  }
  return mem;
}

function set(next: Partial<State>, persist = false): void {
  state = { ...state, ...next };
  if (persist) {
    mem = state.local;
```

**무슨 일이 생기나**: 지금은 맞게 돈다.  
`persist` 없이 `local` 을 넣는 두 곳(`:148`, `:183`)이 모두 `readLocal()` 이 돌려준 값을 넣기 때문이다.  
다음 수정 때 생길 버그는 이렇다.

1. 누가 `set({ local: ... })` 를 `persist` 없이, `readLocal()` 이 아닌 값으로 부르는 코드를 더한다.  
   `state.local` 과 `mem` 이 갈라진다.
2. 저장소(localStorage)가 막힌 브라우저에서는 `readJson` 이 값을 못 읽어 `readLocal()` 이 `mem` 을 돌려준다.
3. 다음 `notices.add`(`:162`)가 `mem` 의 옛 값에 한 건을 더해 `state.local` 을 덮는다.  
   방금 바꾼 읽음 시각이나 지운 기록이 되살아난다.

저장소를 쓸 수 있는 브라우저에서는 저장소 값이 원본 노릇을 해 겪지 않는다.  
두 칸을 함께 챙겨야 하는 부담은 이미 보인다.  
시험용 초기화(`resetNoticesForTest`, `:193-196`)도 `mem` 과 `state` 를 따로 비워야 한다.  
원인을 찾으려면 두 칸이 언제 맞춰지는지 모든 호출을 따라가야 한다.

**왜 문제인가**: 같은 값의 원본이 둘이면 둘을 맞추는 일이 사람 몫이 된다.  
또 `readLocal` 은 이름과 달리 값을 바꾸는 숨은 부수 효과가 있어, 호출 순서에 따라 결과가 달라진다.

**고치는 방향**: 원본을 `state.local` 하나로 둔다.  
`readLocal()` 은 저장소 값이 있으면 그것을, 없으면 `state.local` 을 돌려주기만 한다.

```ts
function readLocal(): NoticeStore {
  const v = readJson(KEYS.notices);
  return isStore(v) ? parseStore(v) : state.local;
}
```

`mem` 변수와 `set` 의 `mem = state.local` 한 줄이 빠진다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`, 이 문서의 리뷰 지침 H 축

#### 95. 고른 세션의 원본이 주소(`#s=`)와 state 둘이라, effect 로 둘을 맞춘다

- 축: I3-prop 이 바뀌면 effect 로 state 맞추기
- 심각도: Warning
- 확신: 중간
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:327-347`, `Agent.tsx:88-89`, `Agent.tsx:241`

**한 줄 요약**: 알림 링크로 다른 세션을 열면 에이전트 화면이 한 번은 주소와 다른 세션을 강조한 채 그려진다.  
주소가 바뀌면 effect 가 뒤늦게 state 를 따라 바꾸고, state 가 바뀌면 다시 주소를 바꾸는 왕복 구조이기 때문이다.

**지금 코드**: 주소(`hash`)가 바뀐 뒤에 effect 가 `selectSession(h)` 을 불러 state 를 맞춘다.

```tsx
useEffect(() => {
  const ov = ovRef.current;
  if (ov === null) {
    return;
  }
  const h = hashSession(hash, ov.sessions);
  if (h !== null) {
    pendingRef.current = null;
    if (h !== selRef.current) {
      selectSession(h);      // setSelId + shell.setHash + 조회
    }
    return;
  }
```

**무슨 일이 생기나**: effect(그리기를 화면에 반영한 뒤 실행하는 코드)는 그린 뒤에 돈다.

1. 세션 5 를 보는 중에 알림함에서 다른 이슈의 알림을 누른다.  
   주소가 그 이슈의 세션(예: 7)을 가리키는 `#ref=<owner/repo#번호>` 로 바뀐다.
2. 한 번은 주소가 세션 7 을 가리키는데 세션 5 가 강조된 채 그려진다.
3. 그다음 effect 가 `selectSession(7)` 을 불러 다시 그린다.

반대 방향도 돈다.  
세션을 고르면 `selectSession` 이 `shell.setHash` 로 주소를 바꾸고(`:241`), 그 변화가 다시 이 effect 를 부른다.  
`h !== selRef.current` 확인 하나가 이 왕복을 끊는다.  
의존성 목록(effect 를 다시 돌릴 계기 값의 목록) 경고도 주석으로 껐다(`:346`).  
이 흐름을 고칠 사람은 effect, `selectSession`, `loadOverview`(277-302줄) 셋을 함께 읽어야 한다.  
어긋난 그림은 한 번 그리는 동안만 보이므로 사용자가 알아채기는 어렵다.

**왜 문제인가**: 다른 값으로 계산할 수 있는 값을 state 로 따로 들면, 맞추는 effect 가 필요해지고 한 박자 늦는다.

**고치는 방향**: 주소를 고른 세션의 원본으로 삼는다.  
`const selId = resolveSelection(hash, overview)` 처럼 그리기 중에 계산한다
(`#ref=` 풀이, 대표 세션 대체는 `view.ts` 의 순수 함수로).  
세션을 고르는 핸들러는 `shell.setHash` 만 부른다.  
상세 조회는 "고른 id 가 바뀌면 읽기"라는 바깥 동기화 effect 하나로 모은다.  
그러면 `selId` state, `selRef`, 왕복을 끊는 확인이 모두 빠진다.

**근거**:
https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes,
`web/.claude/skills/review-react/rules/rerender-derived-state-no-effect.md`

#### 96. 창을 열 때 effect 가 state 열 개를 손으로 초기화한다

- 축: I3-prop 이 바뀌면 effect 로 state 초기화
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/IssueList.tsx:122-137`, `IssueList.tsx:167-180`

**한 줄 요약**: 이슈를 시작하고 곧바로 「이슈 목록」 창을 닫았다 다시 열면, 그 이슈의 버튼이 잠긴 채 보인다.  
창이 열릴 때마다 `start()` 가 state 를 하나하나 처음 값으로 되돌리는데, `starting` 이 그 목록에서 빠졌기 때문이다.

**지금 코드**: `start()` 의 초기화 목록에 `setStarting` 이 없다.

```tsx
useEffect(() => {
  ...
  if (open && !d.open) {
    d.showModal();
    void start();      // setOff(null), setRepos(…), setTargets(…), setSel(''), setFilter(''), setStep(…),
  } …                  // setIssues(…), setMsg(null), setReloading(false) — setStarting 은 없다
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때만
}, [open]);
```

**무슨 일이 생기나**: effect(화면을 그린 뒤 React 가 부르는 함수, 바깥 시스템과 맞출 때 쓴다)가 `open` props 를 보고 state 를 지운다.

1. 「이슈 목록」 창에서 이슈 하나를 「시작」한다.  
   `starting` 에 그 이슈 번호가 들어가고 버튼이 바쁨 표시로 바뀐다(`:224`, `:363`).
2. 700ms(`AFTER_START_MS`, `:20`) 안에 창을 닫고 다시 연다.
3. `start()` 는 다른 state 를 모두 비우지만 `starting` 은 그대로 둔다.  
   다시 연 창에서 그 이슈 버튼이 잠긴 채 보인다.
4. 700ms 타이머가 끝나야 풀린다(`:254-264`).

700ms 안에 다시 열어야 하므로 드물고, 잠기는 시간도 짧다.  
문제는 다음 수정이다.  
앞으로 state 를 하나 더하는 사람도 `start()` 에 초기화를 같이 적어야 하고, 빠뜨리면 같은 일이 생긴다.  
의존성 배열(effect 를 다시 부를 조건 값 목록)의 경고도 주석으로 꺼 두었다.  
그래서 `start` 가 쓰는 `projects`, `projFilter`(`:130`, `:147`, `:162`)가 빠진 것을 도구가 알려 주지 않는다.

**왜 문제인가**: React 는 「값을 처음부터 다시」가 필요할 때 컴포넌트를 새로 만드는 `key` 를 권한다.  
그러면 모든 state 가 빠짐없이 처음 값이 된다.

**고치는 방향**: `<dialog>` 를 여닫는 껍데기와 내용을 나눈다.  
부모가 열 때마다 `openCount` 를 올리고 `<IssueListBody key={openCount} … />` 로 그린다.  
처음 읽기는 내용 컴포넌트가 붙을 때 한 번 한다.  
`showModal()`/`close()` 는 브라우저 창과 맞추는 일이라 effect 에 남긴다.  
그러면 `start()` 의 초기화 열 줄이 빠지고, 새 state 를 더해도 초기화를 따로 적지 않는다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes

#### 97. Diff 조회 effect 가 타이머로 자기 자신을 다시 부른다

- 축: I5-effect 사슬
- 심각도: Warning
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/Diff.tsx:56-60`, `Diff.tsx:65-113`, `Diff.tsx:115-123`

**한 줄 요약**: 다음에 누가 Diff 탭의 다시 읽기 조건을 고치면, 탭을 열어도 diff 를 읽지 않거나 같은 diff 를 계속 읽는 버그가 나기 쉽다.  
받은 diff 가 묵었으면 타이머가 `again` 값을 올려 같은 effect 를 다시 돌게 하는데,
이 흐름을 ref 세 개(`loaded`, `seq`, `retry`)로 손으로 맞추기 때문이다.

**지금 코드**: 다시 읽기 신호만을 위한 state `again` 이 effect 의 의존성 목록에 들어 있다.

```tsx
const [again, setAgain] = useState(0);   // 다시 읽으라는 신호만을 위한 state
const loaded = useRef<string | null>(null);
const seq = useRef(0);
const retry = useRef<{ key: string; n: number; timer: … }>(…);
...
r.timer = setTimeout(() => {
  if (my === seq.current) { loaded.current = null; setAgain((n) => n + 1); }
}, STALE_RETRY_MS);
...
}, [shown, key, sessionId, headSha, again]);
```

**무슨 일이 생기나**: 지금은 맞게 돈다.  
받은 diff 의 커밋이 세션의 지금 head 와 다르면, 1.5초(`STALE_RETRY_MS`) 뒤 최대 2번(`STALE_RETRIES`) 다시 읽는다(`:51-52`).  
다시 읽을 조건을 고치려면 아래를 함께 봐야 한다.

- `loaded.current = null` 을 넣는 세 곳(86, 98, 105줄)
- `r.n` 을 바꾸는 두 곳(73, 93줄)
- 타이머를 지우는 두 곳(75, 118줄)

하나를 빠뜨리면 탭을 다시 열어도 읽지 않거나, 같은 diff 를 계속 읽는다.  
또 effect 에 정리 함수가 없어 요청을 끊지 못한다.  
다른 세션으로 바꾸면 `seq` 비교(`:82`)로 결과만 버리고, 요청은 끝까지 간다.

**왜 문제인가**: effect 가 state 를 바꾸고, 그 state 가 다시 같은 effect 를 부르는 사슬이다.  
한 번의 「읽기」가 여러 번의 그리기에 흩어져, 지금 몇 번째 시도인지가 ref 에만 있다.

**고치는 방향**: 다시 읽기를 effect 하나 안의 반복으로 모으고, 정리 함수로 끊는다.

```tsx
useEffect(() => {
  if (!shown || (st?.key === key && st.status !== 'error')) return;
  let cancelled = false;
  void (async () => {
    for (let n = 0; ; n++) {
      setSt({ key, status: 'loading', again: n > 0 });
      const [d, hl] = await Promise.all([…]);
      if (cancelled) return;
      if (!isStale(d, headSha) || n >= STALE_RETRIES) { setSt(…); return; }
      await sleep(STALE_RETRY_MS);
      if (cancelled) return;
    }
  })();
  return () => { cancelled = true; };
}, [shown, key]);
```

`again`, `loaded`, `seq`, `retry`, 두 번째 effect 가 모두 빠진다.  
몇 번째 시도인지는 반복 변수 `n` 하나가 들고, 다시 읽기 조건은 `if` 한 줄에 모인다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#chains-of-computations,
https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 98. 주소(#w=…&t=…)와 "고른 것" state 가 두 원본이라, 이를 맞추는 effect 와 ref 다섯 개가 얽혀 있다

- 축: I3-prop 변화를 effect 로 state 에 맞춤
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:444-451`, `:100-118`, `:385-399`, `:423-443`

**한 줄 요약**: 다음에 누가 작업 공간 주소에 새 항목을 더하면, 알림 링크를 눌렀는데 다른 대화가 열리는 버그가 나기 쉽다.  
주소가 바뀌면 effect 로 선택을 바꾸고 선택이 바뀌면 손으로 주소를 바꾸는데, 서로 되먹지 않게 막는 장치가 다섯 개이기 때문이다.

**지금 코드**: 첫 목록을 받기 전과 후에 주소를 다르게 다루고, 자기가 쓴 주소(`ownHash`)는 빼야 한다.

```tsx
useEffect(() => {
  if (firstLoaded.current) {
    followHash(hash);
  } else if (hash !== mountHash.current && hash !== ownHash.current) {
    pendingHash.current = hash;
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소가 바뀔 때만
}, [hash]);
```

**무슨 일이 생기나**: 고른 작업 공간과 대화는 `sel`/`conv.thread` state 와 주소 `hash` 두 곳에 있다.  
둘이 서로를 따라가게 하려고 장치 다섯 개를 둔다.

- `firstLoaded`, `ready`(약속 객체): 처음 읽는 중에 알림 링크를 누르는 경우
- `pendingHash`, `mountHash`: 처음 읽기가 고른 것이 주소를 덮어써도 알림 링크를 따르게
- `ownHash`: 이 화면이 쓴 주소가 되돌아오는 경우

작업 공간이 사라진 경우에는 `hashRef.current = ''` 를 손으로 넣는다(`:334`).  
그대로 두면 옛 주소를 보고 「작업 공간 #N 을(를) 찾을 수 없습니다.」를 잘못 띄우기 때문이다.  
새 길(예: 주소에 파일 경로 추가)을 더하면 다섯 장치를 모두 이해해야 한다.  
하나를 빠뜨리면 "알림 링크를 눌렀는데 다른 대화가 열림" 같은 버그가 나고, 재현이 타이밍에 달려 있다.  
의존성 배열(effect 를 다시 실행할 조건 목록) 검사를 끈 것도 같은 이유다(`:398`, `:450`).

**왜 문제인가**: effect 로 prop 을 state 에 옮겨 담으면 원본이 둘이 되고, 둘을 맞추는 코드가 계속 늘어난다.

**고치는 방향**: 주소를 유일한 원본으로 둔다.  
`const { w, t } = parseHash(hash)` 로 고른 것을 그리기 중에 계산하고, 고르는 이벤트는 `shell.setHash` 만 부른다.  
대화 읽기는 `[w, t]` 에 맞춰 도는 조회 하나(취소 가능)로 둔다.  
목록을 아직 못 받았으면 그리기에서 "고를 것 없음"으로 보일 뿐이라 `pendingHash`, `ready` 가 필요 없다.

**근거**:
https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes,
`.claude/rules/web.md:894-904`

#### 99. "입력칸에 글을 넣은 뒤 커서 옮기기"를 effect 에 맡겨, 같은 글을 넣으면 안 되고 나중에 엉뚱하게 실행된다

- 축: I4-이벤트 로직을 effect 에 둠
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:484-494`(실행), `:372-380`, `:513-519`, `:524-529`,
  `:1097-1098`(예약)

**한 줄 요약**: 같은 글을 작업 공간 입력칸에 두 번 넘기면 커서가 옮겨지지 않고, 나중에 글을 고치는 순간 입력칸이 맨 위로 튄다.  
버튼 처리기가 할 일을 `afterText` 에 넣어 두면, `text` 가 바뀌어야만 effect 가 꺼내 실행하기 때문이다.

**지금 코드**: 예약한 일(`afterText.current`)은 `text` 나 `cur?.id` 가 바뀔 때만 실행된다(`:494`).

```tsx
useLayoutEffect(() => {
  const el = inputRef.current;
  if (el === null) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(240, Math.max(56, el.scrollHeight + 2))}px`;
  const fn = afterText.current;
  afterText.current = null;
  fn?.(el);
}, [text, cur?.id]);
```

**무슨 일이 생기나**:

1. 리서치 화면에서 「작업 공간으로」를 눌러 글을 넘긴다.  
   입력칸에 들어가고 `(여기에 할 일을 적으세요)` 가 골라진다.  
   「리서치 #N 을 입력칸에 넣었습니다」 안내가 뜬다(`:382`).
2. 고치지 않고 리서치로 돌아가 같은 글을 다시 넘긴다.  
   안내는 다시 뜬다.  
   그러나 `setText` 가 같은 값이라 effect 가 돌지 않는다.  
   커서도, 고른 자리도, 맨 위 스크롤도 적용되지 않는다.
3. 예약한 함수는 `afterText` 에 남는다.  
   사용자가 다른 곳을 고쳐 글이 바뀌는 순간 실행된다.  
   입력칸이 갑자기 맨 위로 튀고, 자리표시가 남아 있으면 그 부분이 골라져 다음 타자가 그것을 덮는다.

힌트 칩을 같은 것으로 두 번 눌러도 2번과 같다(`:1097`).  
이 경우 두 번째 누름에 입력칸으로 커서가 가지 않는다.  
글을 넘기기 전에 입력칸을 고쳤다면 `text` 가 바뀌므로 겪지 않는다.

**왜 문제인가**: 사용자 동작 하나에 딸린 일은 그 동작의 처리기에서 끝내야 한다.  
effect 는 "값이 바뀌었다"에만 반응하므로, 값이 그대로인 동작을 놓친다.

**고치는 방향**: 처리기에서 `flushSync(() => setText(v))`(이 state 를 바로 화면에 반영하게 하는 React 함수)를 부른 뒤
`inputRef.current` 에 바로 focus/선택을 건다.  
effect 에는 높이 맞추기만 남긴다.  
고칠 곳은 `afterText` 를 예약하는 네 곳(`:373`, `:515`, `:526`, `:1098`)이다.

```tsx
flushSync(() => setText(v));
const el = inputRef.current;
el?.focus();
el?.setSelectionRange(v.length, v.length);
```

입력칸이 아직 없을 때(작업 공간을 고르기 전)만 남겨 둘 일이 있으면 그 경우만 따로 기억한다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers,
https://react.dev/reference/react-dom/flushSync,
`web/.claude/skills/review-react/rules/rerender-move-effect-to-event.md`

#### 100. 작업 공간을 바꾸면 한 순간 앞 작업 공간의 트리와 파일이 새 작업 공간 이름으로 그려진다

- 축: I3-prop 이 바뀌면 effect 로 state 초기화
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/FilePanel.tsx:319-364` (특히 `:329-334`, `:363`)

**한 줄 요약**: 작업 공간을 바꾸면 새 작업 공간 화면에 앞 작업 공간의 트리와 파일이 한 순간 보이고, 서버로 엉뚱한 파일 요청이 나간다.  
작업 공간이 바뀐 뒤 화면을 한 번 그리고 나서야 패널을 비우기 때문이다.

**지금 코드**: 패널을 비우는 `update((s) => ({ ...fresh(s.treePin) }))` 가 effect 안(`:334`)에 있다.

```tsx
useEffect(() => {
  const moved = folderMoved(shownWs.current, shownRoot.current, ws, root);
  ...
  if (shownWs.current !== ws || moved) {
    shownWs.current = ws;
    ...
    update((s) => ({ ...fresh(s.treePin) }));
  ...
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 작업 공간·폴더·열림이 바뀔 때만
}, [ws, open, root]);
```

**무슨 일이 생기나**: 작업 공간 A 에서 `docs/a.png` 를 보고 있다.  
왼쪽 목록에서 B 를 누른다.

1. `FilePanel` 이 `ws = B` 로 그려지지만 패널 상태는 아직 A 의 것이다.
2. `View` 가 `<img src="/api/workspaces/B/raw?path=docs%2Fa.png&v=…">` 를 만든다(`:556`).  
   마크다운 미리보기면 문서 안 그림도 B 주소로 만든다(`:571`).  
   브라우저는 이 요소를 넣는 순간 요청을 보낸다.
3. 그 뒤에 effect(화면을 그린 다음 React 가 부르는 함수)가 돌아 상태를 비운다.

사용자는 B 화면에서 A 의 트리와 파일을 한 순간 보고, 서버에는 B 에 없는 파일 요청이 남는다.  
파일 패널이 열려 있고 파일을 보던 중에 작업 공간을 바꿀 때마다 겪는다.  
한 번 그리는 동안만 보이므로 눈으로는 깜빡임 정도다.

**왜 문제인가**: "어떤 값이 바뀌면 상태를 처음으로"를 effect 로 하면, 바뀐 값과 옛 상태가 섞인 화면이 꼭 한 번 그려진다.  
의존성 배열(어떤 값이 바뀔 때 effect 를 다시 돌릴지 적는 목록)의 경고도 꺼 두었다.  
그래서 이 effect 가 다른 값에 기대게 바뀌어도 도구가 알려 주지 않는다.

**고치는 방향**: 상태에 "어느 작업 공간/폴더의 것인가"(`st.ws`, `st.root`)를 같이 담고, 그리기 중에 비교한다.

```tsx
const [st, setSt] = useState(...);
if (st.ws !== ws || folderMoved(...)) {
  setSt(fresh(st.treePin, ws, root)); // 렌더 중 조정 — React 가 바로 다시 그린다
}
```

마지막 파일 다시 열기/폴더 읽기/localStorage 비우기 같은 부수 효과만 effect 에 남긴다.  
또는 부모에서 `key={ws}` 로 패널 상태를 통째로 새로 만든다.  
어느 쪽이든 섞인 화면이 그려지기 전에 상태가 바뀌어, 엉뚱한 파일 요청도 나가지 않는다.

**근거**:
https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes,
https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes

#### 101. 창을 열 때 effect 가 입력칸 값들을 하나씩 다시 채운다

- 축: I3-prop 이 바뀌면 effect 로 state 초기화
- 심각도: Warning
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/WorkspaceDialog.tsx:65-90`, `RegisterIssue.tsx:33-50`
  - 같은 방식(다른 영역): `web/src/screens/research/IssueDialog.tsx:36-52`

**한 줄 요약**: 다음에 누가 작업 공간 창에 칸을 하나 더하고 초기화를 빠뜨리면, 작업 공간 B 의 설정 창에 A 의 값이 남는다.  
"창 열기" 신호가 들어오면 effect 가 칸 9개를 손으로 초기화하기 때문이다.

**지금 코드**: 칸마다 `set…` 한 줄씩, 열 줄을 손으로 적는다.

```tsx
useEffect(() => {
  ...
  setEditId(w?.id ?? null);
  setPath(w?.path ?? '');
  setName(w?.name ?? '');
  autoName.current = w === null;
  setMode(w?.mode ?? 'bypass');
  setSk(new Set(w?.skills ?? []));
  setMcp(new Set(w?.mcp ?? []));
  setErr('');
  setShowBrowse(w === null);
  setBrowse(null);
  ...
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때만
}, [open]);
```

**무슨 일이 생기나**: 부모는 버튼을 누를 때 `{ editId, n: Date.now() }` 라는 새 객체를 내려
"열어라"를 알린다(`Workspace.tsx:897`, `:938`).  
창은 한 번 옛 값으로 그려진 뒤 effect 에서 값을 바꾸고 다시 그려진다.  
다음 수정 때 생길 버그는 이렇다.

1. 개발자가 새 칸(예: 모델)을 state 로 더하고 여기에 초기화를 넣지 않는다.
2. 사용자가 작업 공간 A 의 설정을 열어 모델을 본 뒤 닫는다.
3. 작업 공간 B 의 설정을 연다.  
   모델 칸에 A 의 값이 남아 있고, 저장하면 B 에 A 의 모델이 들어간다.

`RegisterIssue` 도 `turn` 이 들어오면 effect 에서 제목/본문/프로젝트를 채운다.  
여기서 이미 「등록 후 에이전트가 바로 시작」 체크(`start`, `RegisterIssue.tsx:29`)는 초기화 목록에 없다.  
사용자가 한 번 끄면 다음에 열 때도 꺼져 있다.  
의도한 것인지 빠뜨린 것인지 코드로는 알 수 없다.  
리서치의 `IssueDialog.tsx` 도 같은 모양이다.

**왜 문제인가**: 이벤트(버튼 누름)를 prop 값으로 바꿔 내려보내고 effect 로 다시 이벤트처럼 받는 구조다.  
초기값이 여러 곳에 흩어지고, 의존성 경고를 꺼서 `list`, `projects` 를 읽는다는 사실도 숨겨진다.

**고치는 방향**: 열 때마다 창 안의 입력 부분을 새로 만든다.  
부모가 `<WorkspaceDialogBody key={open.n} initial={w} />` 처럼 `key` 를 바꿔 주면 React 가 state 를 모두 새로 만든다.  
초기값은 `useState(() => initial?.path ?? '')` 처럼 한 곳에 적는다.  
`showModal()` 호출만 effect(또는 ref 콜백)에 남긴다.  
그러면 새 칸을 더할 때 초기값을 `useState` 한 곳에만 적으면 되고, 빠뜨릴 초기화 목록이 사라진다.

**근거**:
https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes,
`web/.claude/skills/review-react/rules/rerender-derived-state-no-effect.md`
#### 102. 파일 찾기 창이 떠 있는 동안 작업 공간이 바뀌면 앞 작업 공간의 파일 목록을 보여 준다

- 축: I3-prop 이 바뀌면 effect 로 state 초기화
- 심각도: Warning
- 확신: 중간
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/Finder.tsx:36`, `:40-68`, `:70`
  - 부르는 곳: `Workspace.tsx:1166`(작업 공간을 바꿀 때 `selectWs` 가 찾기 창을 닫지 않는다: `Workspace.tsx:283-305`)

**한 줄 요약**: 찾기 창이 떠 있는 동안 작업 공간이 바뀌면, 사용자는 앞 작업 공간의 파일 목록을 보고 없는 파일을 고른다.  
창의 파일 목록(`names`)은 처음 열 때의 작업 공간으로만 채워지고, `ws` 가 바뀌어도 비워지지 않기 때문이다.

**지금 코드**

36줄의 처음 값, 43-45줄의 일찍 돌아가기, 62줄의 실패 처리가 모두 앞 목록을 그대로 둔다.

```tsx
const [names, setNames] = useState(() => cache.get(ws) ?? null);

useEffect(() => {
  input.current?.focus();
  const c = cache.get(ws);
  if (c !== undefined && Date.now() - c.at < CACHE_MS) {
    return;              // B 의 기억이 있으면 setNames 를 부르지 않는다
  }
  ...
      setNames((n) => n ?? { files: [], more: false, at: 0 }); // 실패면 A 의 목록을 그대로 둔다
}, [ws]);
```

**무슨 일이 생기나**: 찾기 창이 떠 있는 동안 작업 공간이 바뀌는 길을 코드에서 하나 확인했다.  
15초마다 도는 목록 조회(`Workspace.tsx:407-412`)가 고른 작업 공간이 사라진 것을 보면 다른 작업 공간을 고른다(`:327-345`).

1. 브라우저 탭 1 에서 작업 공간 A 를 고르고 Ctrl+P 로 찾기 창을 연다.
2. 브라우저 탭 2 에서 A 를 해제한다.
3. 15초 안에 탭 1 의 목록 조회가 A 가 없어진 것을 보고 B 를 고른다(`selectWs`).  
   찾기 창은 닫히지 않고, `ws` 만 B 로 바뀐다.
4. B 의 목록이 올 때까지 창은 A 의 파일 목록을 그대로 보인다.  
   B 를 30초 안에 찾아본 적이 있으면 43-45줄에서 돌아가므로 A 의 목록이 계속 남는다.  
   B 의 목록 조회가 실패해도 62줄의 `n ?? …` 때문에 A 의 목록이 남는다.
5. 사용자가 A 에만 있는 파일(예: `src/a.ts`)을 Enter 로 고르면 B 에서 그 경로를 연다.  
   서버는 「파일이 없습니다: src/a.ts」로 답한다(`server/src/workspace/files.ts:304`).  
   Shift+Enter 로 골랐으면 B 의 입력칸에 B 에 없는 경로가 들어간다.

자주 겪지는 않는다.  
찾기 창은 화면 전체를 덮어(`workspace.css:193`, `z-index: 80`) 알림함이나 왼쪽 목록을 누를 수 없고,
다른 화면으로 옮기면 창이 닫힌다(`Workspace.tsx:879-885`).  
그래서 지금 확인한 길은 다른 탭에서의 해제 하나다.

**왜 문제인가**: `names` 는 `ws` 에 딸린 값인데, state(React 가 기억하고 바뀌면 화면을 다시 그리는 값)의 처음 값으로 한 번만 채운다.  
`ws` 가 바뀌어도 처음 값은 다시 계산되지 않는다.  
effect(그린 뒤에 도는 코드)는 새 목록을 받았을 때만 `setNames` 를 부르고, 기억이 있거나 실패하면 옛 값을 둔다.  
70줄의 `readJson(...)` 은 최근 목록을 그릴 때마다(글자 하나 칠 때마다) localStorage 에서 다시 읽는데, 같은 까닭으로 열 때 한 번이면 된다.

**고치는 방향**: 부르는 쪽에서 `<Finder key={sel} … />` 로 작업 공간마다 새로 만든다.  
`key` 는 React 가 같은 컴포넌트인지 가리는 이름이라, 값이 바뀌면 state 를 모두 처음부터 만든다.  
고칠 곳은 `Workspace.tsx:1166` 한 줄이다.  
또는 `names` 에 `ws` 를 함께 저장해 `names?.ws === ws` 일 때만 쓴다.  
최근 목록은 `useState(() => recentList(readJson(...)))` 로 열 때 한 번 읽는다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes

#### 103. 스레드 전환 애니메이션을 React 밖에서 클래스를 붙였다 뗐다 하며 돌린다

- 축: I4-이벤트 로직을 effect 에 둠
- 심각도: Warning
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:69-71`, `:107`, `:132-134`, `:147-151`, `:159-169` (같은
  판단: `web/src/screens/agent/Agent.tsx:190`, `:202`, `:233-238`, `:251-261`)

**한 줄 요약**: 떼는 줄을 하나만 빠뜨려도 본문이 흐린 채 눌리지 않게 남는다.  
스레드를 바꿀 때 본문을 흐리게 하는 클래스를 React 밖에서 붙이고, 떼는 일을 여러 곳에 나눠 두었기 때문이다.

**지금 코드**

클릭(`selectThread`)에서 `swap-out` 을 붙이고, 조회 실패(`:107`)와 effect(`:164`)에서 뗀다.  
effect 는 화면에 쓰이지 않는 숫자 `swapN` 을 올려서 깨운다.

```tsx
// selectThread (클릭)
el.classList.remove('swap-in');
el.classList.add('swap-out');
// loadThread (응답)
if (swapDir.current !== 0) {
  setSwapN((n) => n + 1);
}
useLayoutEffect(() => {
  ...
  el.classList.remove('swap-out', 'swap-in');
  el.style.setProperty('--dy', swapDir.current < 0 ? '-12px' : '12px');
  void el.offsetWidth; // 같은 애니메이션을 다시 시작시키기 위한 강제 재계산
  el.classList.add('swap-in');
  swapDir.current = 0;
}, [swapN]);
```

**무슨 일이 생기나**: 지금 사용자에게 보이는 고장은 확인하지 못했다.  
대신 다음 수정 때 아래처럼 고장 난다.

- `swap-out` 은 `opacity: .45; pointer-events: none` 이다(`web/src/styles/ui.css:286`).  
  떼지 못하면 본문이 흐리고, 본문의 버튼과 링크를 누를 수 없다.
- 떼는 곳이 이미 두 화면에서 다르다.  
  리서치는 실패(`:107`)와 effect(`:164`) 두 곳이다.  
  에이전트는 실패(`Agent.tsx:190`), 없는 세션(`:202`), effect(`:256`) 세 곳이다.  
  조회 결과를 처리하는 갈래를 하나 더하면서 떼는 줄을 빠뜨리면, 그 갈래로 끝난 조회 뒤에 본문이 멈춘다.
- React 는 `className` 값이 바뀌는 그리기에서 클래스 속성을 통째로 다시 쓴다.  
  에이전트 화면의 본문은 이미 `<div className="detail">`(`Agent.tsx:534`)이다.  
  누가 여기에 조건부 클래스를 더하면, 그 값이 바뀌는 순간 손으로 붙인 `swap-out`/`swap-in` 이 지워져 애니메이션이 끊긴다.
- 원인을 찾는 개발자는 JSX(React 가 그리는 화면 코드)에 없는 클래스를 보고, 클릭, 실패 처리, effect 세 곳을 따라가야 한다.

스레드나 세션을 바꿀 때마다 이 코드를 지난다.

**왜 문제인가**: `swapN` 은 화면에 쓰이지 않는다.  
effect(화면 반영 뒤 실행되는 코드)를 깨우는 신호로만 쓰인다.  
state 를 신호로 effect 를 부르는 것은 이벤트 로직을 effect 에 둔 패턴이다.  
그리고 React 가 관리하는 요소의 클래스를 밖에서 바꾸면, 클래스의 원본이 JSX 와 손 코드 둘이 된다.

**고치는 방향**: 단계를 state 로 들고 클래스를 렌더에서 계산한다.

```tsx
const [swap, setSwap] = useState<{ phase: '' | 'out' | 'in'; dir: 1 | -1; n: number }>(...);
<div id="detail" className={swap.phase ? `swap-${swap.phase}${swap.n % 2}` : ''} style={{ '--dy': ... }}>
```

애니메이션을 다시 시작하려면 같은 keyframes 를 이름만 다르게 두 벌(`swap-in0`/`swap-in1`) 두고 번갈아 쓴다.  
강제 재계산(`offsetWidth`)이 필요 없다.  
리서치/에이전트가 함께 쓰는 `useSwap()` 하나로 묶으면, 떼는 줄 다섯 곳(리서치 둘, 에이전트 셋)이 사라진다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers ,
https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs

#### 104. 자동 병합 절은 부모가 준 값이 바뀔 때마다 effect 로 입력칸을 다시 맞추고, 그 판단을 ref 로 부모 저장과 엮는다

- 축: I3-prop 이 바뀌면 effect 로 state 조정
- 심각도: Warning
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/settings/AutoMerge.tsx:58-60`,
  `web/src/screens/settings/AutoMerge.tsx:65-83`, `web/src/screens/settings/AutoMerge.tsx:133`,
  `web/src/screens/settings/AutoMerge.tsx:158`

**한 줄 요약**: 숫자 저장 뒤의 다시 읽기가 한 번 실패하면, 나중에 고쳐 쓰던 숫자가 저장도 하지 않았는데 서버 값으로 지워진다.  
입력칸을 서버 값에 맞추는 일을 effect 와 손으로 켜고 끄는 `force` 표시에 맡겼기 때문이다.

**지금 코드**

`force` 를 켜는 곳(133줄, 저장 함수)과 끄는 곳(73줄, effect)이 다른 함수에 있다.

```tsx
// AutoMerge.tsx:65-83
useEffect(() => {
  if (info === null) return;
  const prev = filled.current;
  const next = fieldsOf(info);
  filled.current = next;
  const f = force.current;
  force.current = { nums: false, risk: false };
  setFields((cur) => { ... forced || prev === null || cur[k] === prev[k] ? next[k] : cur[k] ... });
}, [info]);
// AutoMerge.tsx:133 — 저장 함수 안에서 켠다(부모가 다음에 info 를 바꾸면 위 effect 가 끈다)
force.current.nums = true;
```

**무슨 일이 생기나**:

1. 설정 > 「이슈 자동화」의 「하루 자동 병합 상한」을 고치고 「숫자 저장」을 누른다.  
   저장은 성공하고 133줄이 `force.current.nums = true` 로 켠다.
2. 부모의 `act` 가 이어서 다시 읽는다(`AutomationCard.tsx:179`).  
   이 조회가 네트워크 오류로 실패하면 `load` 는 조용히 끝난다(`AutomationCard.tsx:76-77`).  
   `info` 가 바뀌지 않아 effect 가 돌지 않으므로 `force` 는 켜진 채 남는다.
3. 사용자가 같은 칸에 새 숫자를 적고, 아직 저장하지 않는다.
4. 같은 카드의 「설계 확인 자동」을 켜거나(`AutomationCard.tsx:108`), 다른 화면에 갔다 온다(`useOnShow`, `:92`).  
   이 조회가 성공해 `info` 가 바뀐다.
5. effect 가 남아 있던 `force` 를 보고, 방금 적은 숫자를 서버 값으로 덮는다.  
   사용자는 입력이 사라진 까닭을 알 수 없다.

조회 실패가 끼어야 하므로 드물다.  
하지만 코드의 판단은 이미 주석과 어긋나 있다.

- 파일 머리 주석(42줄)은 「저장에 성공한 칸은 서버 값으로」라고 적었다.  
  그런데 133줄은 서버가 저장을 거부해도(`r.ok` 가 false) `force` 를 켠다.  
  그래서 거부된 숫자를 고쳐 다시 보내려던 입력도 다음 조회에서 서버 값으로 바뀐다.
- 같은 카드의 CI 숫자 칸 셋은 같은 일을 effect 없이 `load(true)` 인자로 한다(`AutomationCard.tsx:71-87`, `:163`).  
  인자라서 조회가 실패하면 표시가 남지 않는다.  
  한 카드 안에 같은 규칙이 두 방식으로 있다.
- effect 는 화면을 그린 뒤에 돈다.  
  처음 열 때 `info` 가 오면 빈 입력칸이 켜진 채로 한 번 그려지고, effect 가 채운 뒤 다시 그린다.
- 이 흐름은 자식(`AutoMerge`)의 ref 와 부모(`AutomationCard`)의 `act`/`load` 를 함께 읽어야 이해된다.

**왜 문제인가**: React 는 「prop(부모가 자식에게 넘기는 값)이 바뀌어 state 를 맞춰야 하면 effect 를 쓰지 말라」고 권한다.  
그릴 때 계산하면 한 번에 맞는 값이 나온다.  
ref(값을 기억하지만 바뀌어도 다시 그리지 않는 칸)로 다른 컴포넌트의 비동기 흐름과 맞추면, 그 흐름이 한 번 어긋날 때 표시가 남는다.  
이 저장소 지침은 이것을 「state 와 ref 에 같은 값을 들고 손으로 맞추는 코드」로 보고 Warning 으로 다룬다.

**고치는 방향**: 지적 92 와 같이 `edits`(사용자가 고친 칸만)를 state 로 들고, 보여 줄 값은 `edits[k] ?? fieldsOf(info)[k]` 로 그릴
때 계산한다.  
저장에 성공하면 `act` 안에서 `setEdits` 로 그 칸을 지운다.  
effect, `filled`, `force` 가 모두 사라지고, 성공했을 때만 지우는 판단이 저장 코드 한 곳에 모인다.

**근거**:
https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes,
`web/.claude/skills/review-react/rules/rerender-derived-state-no-effect.md`

#### 105. 에이전트 설정 카드는 effect 로 데이터를 가져오면서 늦게 온 응답을 버리지 않는다

- 축: I8-정리 없는 데이터 가져오기
- 심각도: Warning
- 확신: 중간
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/settings/AgentCard.tsx:76-88`, `web/src/screens/settings/AgentCard.tsx:102`,
  `web/src/screens/settings/AgentCard.tsx:112-114`

**한 줄 요약**: 체크 상자가 방금 켠 값에서 옛 값으로 돌아가거나, 저장 중에 고른 모델이 되돌아갈 수 있다.  
같은 설정을 세 길(처음 열 때, 저장 뒤, 체크 뒤)로 읽는데 응답 순서를 보지 않고, 읽을 때마다 편집 중인 값을 덮기 때문이다.

**지금 코드**

`load` 는 응답을 받으면 순서를 보지 않고 `setInfo` 와 `setEdit` 를 부른다.  
체크 뒤 조회(112-114줄)는 `load` 와 다른 길이다.

```tsx
// AgentCard.tsx:76-88
const load = useCallback(async () => {
  let d: AgentModelsInfo;
  try { d = await api.agentModels(); } catch { return; }
  setInfo(d);
  setEdit(pick(d));
}, []);
useEffect(() => {
  void load();
}, [load, reload]);
// AgentCard.tsx:112-114 — 체크 뒤에는 따로 읽는다
const d = await api.agentModels();
setInfo(d);
```

**무슨 일이 생기나**: 체크 상자 둘과 모델 선택 칸은 저장 중에도 막히지 않는다(161줄, 169줄, 138줄).

1. 설정 > 「에이전트」에서 「서브 에이전트 허용」을 켠다.  
   켜기 요청이 끝나면 조회 X 가 나간다.
2. 바로 「팀 에이전트 허용」을 켠다.  
   켜기 요청이 끝나면 조회 Y 가 나간다.
3. X 가 팀 켜기보다 먼저 서버에서 읽혔고, Y 보다 늦게 오면 X 가 Y 를 덮는다.  
   「팀 에이전트 허용」은 서버에서 켜졌는데 체크 상자는 꺼진 채 보인다.
4. 「저장」을 누르고 그 응답을 기다리는 동안 다른 단계의 모델을 바꾼다.  
   저장 뒤 `load()`(102줄)가 `setEdit(pick(d))` 로 편집 중인 선택을 서버 값으로 되돌린다.

3번은 응답 순서가 뒤집혀야 하므로 드물다.  
4번은 저장 중에 모델을 고치면 매번 생긴다.

**왜 문제인가**: effect 로 데이터를 가져올 때는 정리 함수(effect 가 다시 돌거나 화면이 닫힐 때 부르는 함수)로 옛 요청의 답을 무시해야 한다.  
같은 설정 화면의 `AutomationCard.tsx:68-79` 는 요청 번호(`seq`)로 이것을 막는데, 이 카드는 없다.  
그래서 설정 화면의 카드마다 늦은 응답을 다루는 방식이 다르다.

**고치는 방향**: `AutomationCard` 처럼 요청 번호를 붙여 마지막 요청의 답만 반영하고, 체크 뒤 조회도 같은 `load` 를 쓰게 한다.  
편집 중인 모델 선택을 지키려면 `setEdit` 는 처음과 저장 성공 뒤에만 부른다.  
고칠 곳은 `AgentCard.tsx` 의 `load`, `save`, `toggle` 세 함수다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 106. 폼 초점을 「표시 ref + 매번 도는 layout effect」로 준다 (두 카드에 같은 코드)

- 축: I-I4 이벤트 로직을 effect 에 둠
- 심각도: Warning
- 확신: 중간
- 영역: 설정 2
- 위치: `web/src/screens/settings/McpCard.tsx:43-49`, `:63`,
  `web/src/screens/settings/SkillsCard.tsx:67-73`, `:95`

**한 줄 요약**: `edit` 함수만 읽는 개발자는 「수정」을 누르면 초점이 어디서 옮겨 가는지 찾지 못한다.  
버튼을 누를 때 할 일(초점 주기)을 버튼 처리 함수에 두지 않고, 표시를 남겨 두었다가 그릴 때마다 도는 코드가 처리하기 때문이다.

**지금 코드**

의존성 배열이 없는 `useLayoutEffect`(45-49줄)가 매번 그린 뒤 `focusNext` 를 확인한다.

```tsx
const focusNext = useRef<{ readonly current: HTMLElement | null } | null>(null);
useLayoutEffect(() => {          // 의존성 배열이 없어 매번 그린 뒤 실행
  const target = focusNext.current;
  focusNext.current = null;
  target?.current?.focus();
});
...
const edit = (x: McpServerView | null) => {
  setForm(fromServer(x));
  focusNext.current = x === null ? nameRef : urlRef;
};
```

**무슨 일이 생기나**: 지금은 맞게 돈다.  
`focusNext` 를 채우는 곳은 두 파일 모두 `edit` 한 곳이다(`McpCard.tsx:63`, `SkillsCard.tsx:95`).  
문제는 다음 수정 때 생긴다.

- 이 장치를 고른 까닭은 주석에만 있다(`McpCard.tsx:44`): 초점을 다음 그리기 틀로 미루면 그 사이 시작한 입력이 엉뚱한 칸으로 갔다(e2e 실측).  
  이 까닭을 모르는 사람이 「effect 가 매번 돈다」며 의존성 배열을 붙이거나 `useEffect` 로 바꾸면, 그 버그가 돌아온다.
- 누가 다른 곳(예: 저장 실패 처리)에서 `focusNext` 를 채우면, 그 뒤 아무 그리기(글자 하나 입력)에서 초점이 옮겨 간다.
- 폼에 글자를 칠 때마다 이 코드가 돌아 표시를 확인한다.
- 같은 장치가 두 파일에 복사돼 있어, 한쪽을 고치면 다른 쪽과 갈라진다.

**왜 문제인가**: ref(그려도 바뀌지 않고 값을 담아 두는 상자)를 「할 일 표시」로 쓰고, layout effect (화면에 보이기 직전에 실행되는 코드)가 그 표시를
확인하는 구조다.  
사용자 동작에 딸린 일은 그 동작의 처리 함수에서 하는 것이 React 권장이다.  
그려진 뒤에 초점을 줘야 하면 `flushSync`(state 변경을 그 자리에서 바로 그리게 하는 함수)를 쓴다.  
`flushSync` 는 같은 흐름 안에서 초점을 주므로 주석이 말한 요구(다음 틀로 미루지 않기)도 지킨다.

**고치는 방향**: 두 카드의 `edit` 를 아래처럼 바꾸고 `focusNext` 와 layout effect 를 지운다.

```tsx
const edit = (x: McpServerView | null) => {
  flushSync(() => setForm(fromServer(x)));
  (x === null ? nameRef : urlRef).current?.focus();
};
```

또는 지적 124처럼 폼을 열 때만 그리는 컴포넌트로 나누고 첫 칸에 `autoFocus` 를 준다.

**근거**: `web/.claude/skills/review-react/rules/rerender-move-effect-to-event.md`,
https://react.dev/reference/react-dom/flushSync

#### 107. 「GitHub에서 고르기」 창이 열림 값의 변화를 effect 로 받아 입력 초기화와 조회까지 한다

- 축: I-I3 prop 이 바뀌면 effect 로 state 초기화
- 심각도: Warning
- 확신: 중간
- 영역: 설정 2
- 위치: `web/src/screens/settings/RepoDialog.tsx:98-112`, `:44-57`, `:114-118`, `ProjectsCard.tsx:147`

**한 줄 요약**: 창에 state 를 하나 더할 때 비우는 줄을 빠뜨리면, 창을 다시 열었을 때 지난번 값이 남는다.  
창을 늘 그려 두고, 열 때마다 필터와 안내 글을 effect 안에서 손으로 비우기 때문이다.

**지금 코드**

104-105줄이 열 때 비우는 줄이고, 111줄이 의존성 경고를 끈다.

```tsx
useEffect(() => {
  ...
  if (open && !d.open) {
    setFilter('');
    setMsg(null);
    d.showModal();
    void load(false);
  } else if (!open && d.open) {
    d.close();
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때만
}, [open]);
```

**무슨 일이 생기나**: 창은 `ProjectsCard.tsx:147` 에서 늘 그려져 있고 `open` 값만 바뀐다.  
그래서 「새 상태로 시작」을 손으로 맞춘다.  
지금은 빠진 칸이 없지만, 비우는 곳이 세 군데로 흩어져 있다.

- effect 의 `setFilter('')`, `setMsg(null)`(104-105줄)
- `load` 의 `setLoaded(null)`(55줄)
- `load` 가 끝난 뒤의 `setChecked`, `setLoaded`(94-95줄)

다음에 누가 state 를 하나 더하면(예: 정렬 순서) 세 곳 중 어디에 비우는 줄을 넣을지 정해야 하고, 빠뜨리면 지난번 값이 남은 채 창이 열린다.  
`load` 를 의존성에서 빼려고 린트 경고를 꺼서, `load` 가 새 값을 읽게 바뀌어도 도구가 알려 주지 않는다.  
늦은 응답을 버리려는 `seq`, `abort`(44-45줄)와 닫을 때 그것을 올리는 `cancel`(114-118줄)도 직접 관리한다.

**왜 문제인가**: props(부모가 넘겨 주는 값)가 바뀔 때 effect 로 state 를 되돌리는 것은 React 가 피하라는 모양이다.  
창을 열 때만 그리면 React 가 state 를 새로 만들어 주므로, 비우는 줄이 필요 없다.

**고치는 방향**: 부모가 `{picking ? <RepoDialog onClose={...} /> : null}` 로 열 때만 그린다.  
창은 처음 그린 뒤 한 번 `showModal()` 하고, 목록 조회는 같은 effect 에서 `AbortController` 정리 함수와 함께 한다.  
`open` prop, 초기화 줄, `seq`, 린트 끄기가 모두 사라진다.  
고칠 곳은 `RepoDialog.tsx` 와 `ProjectsCard.tsx:147` 두 파일이다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes

#### 108. 목록 조회가 늦게 온 옛 응답으로 새 목록을 덮을 수 있다

- 축: I-I8 정리 없는 데이터 가져오기
- 심각도: Warning
- 확신: 중간
- 영역: 설정 2
- 위치: `web/src/screens/settings/McpCard.tsx:50-59`, `web/src/screens/settings/SkillsCard.tsx:74-83`,
  `web/src/screens/settings/SystemCard.tsx:43-46`, `web/src/screens/settings/PortsCard.tsx:59-66`,
  `:92`

**한 줄 요약**: 지운 스킬이나 방금 시험한 연동 상태가 옛 값으로 다시 보일 수 있다.  
같은 목록을 여러 번 겹쳐 부를 때 응답 순서를 따지지 않아, 먼저 보낸 요청의 응답이 나중에 오면 그것이 화면에 남기 때문이다.

**지금 코드**

`load` 는 응답이 언제 보낸 요청의 것인지 보지 않고 `setData` 한다.

```tsx
const load = useCallback(async () => {
  try {
    setData(await api.mcp.list());
  } catch {
    setData('failed');
  }
}, []);
useEffect(() => {
  void load();
}, [load, reload]);
```

**무슨 일이 생기나**: 겹치는 길은 카드마다 다르다.

1. 스킬 카드에서 「기본 스킬 넣기」를 누른다(`SkillsCard.tsx:118-126`).  
   응답을 기다리는 동안 스킬 X 를 삭제한다(`:127-138`).
2. 기본 스킬 넣기가 끝나 조회 1 이 나가고, 삭제가 끝나 조회 2 가 나간다.
3. 조회 1 이 삭제보다 먼저 서버에서 읽혔고 조회 2 보다 늦게 오면, 지운 X 가 목록에 다시 보인다.
4. 사용자는 X 가 안 지워졌다고 보고 한 번 더 지우려다 실패 알림을 받는다.

연동 카드는 20초 주기 조회(`PortsCard.tsx:66`)와 「테스트」 뒤 조회(`:92`)가 겹친다.  
주기 조회가 테스트 전에 읽은 상태를 늦게 가져오면, 방금 테스트한 결과가 옛 상태로 돌아간다.  
연동 상태 API 는 즉시 답하도록 만들어져 있어(`GET /api/platform`, 포트의 `health()`) 순서가 뒤집히는 일은 드물다.  
MCP 카드의 삭제는 확인 창(`confirm`)을 거치므로, 확인을 누르는 동안 앞 조회가 대개 끝나 겹치기 어렵다.  
`SystemCard.tsx:43-46` 의 첫 조회 effect 는 한 번만 돌고, 다시 점검 버튼은 점검 중에 막힌다(158줄).

**왜 문제인가**: effect 로 데이터를 가져올 때는 정리 함수(다음 실행이나 사라질 때 부르는 함수)로 옛 요청을 무시해야 한다.  
같은 설정 화면의 `ProjectsCard`, `ProjectSettings`, `AutomationCard` 는 `seq` 로 늦은 응답을 버리는데,
이 네 카드는 버리지 않는다.  
같은 화면 안에서 카드마다 동작이 달라, 새 카드를 만드는 사람이 어느 쪽을 따라야 할지 알 수 없다.

**고치는 방향**: `ProjectsCard.tsx:22-34` 처럼 요청 번호를 두고 마지막 요청의 응답만 반영한다.  
공용 hook(예: `useLatestLoad(fetcher)`)으로 모으면 여섯 카드가 같은 규칙을 쓴다.  
`SystemCard.tsx:43` 의 첫 조회 effect 에는 `let ignore = false; return () => { ignore = true; }` 를 단다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 109. 창을 연 직후 다른 대화를 고르면 늦게 온 응답이 고른 것을 되돌린다

- 축: I-I8 정리 없는 데이터 가져오기
- 심각도: Warning
- 확신: 중간
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/Maintain.tsx:146-161`

**한 줄 요약**: 플랫폼 관리 창을 연 직후 사용자가 고른 대화가, 늦게 온 서버 응답 때문에 다른 대화로 바뀐다.  
창이 열리면 effect 가 서버에 묻고 그 답으로 대화를 고르는데, 그 사이 사용자가 고른 것을 보지 않기 때문이다.

**지금 코드**

157줄의 `select(...)` 가 응답이 올 때의 사정을 보지 않고 대화를 바꾼다.  
이 effect 에는 정리 함수가 없다.

```tsx
useEffect(() => {
  const d = dlg.current;
  if (!open || d === null || d.open) {
    return;
  }
  d.showModal();
  tick.current = 0;
  void (async () => {
    const fresh = (await maintainDialog.refresh()) ?? info;
    ...
    select(threads.some((t) => t.id === want) ? want : null);
    void loadStatus();
  })();
```

**무슨 일이 생기나**:

1. Alt+M 으로 창을 연다.  
   서버가 바빠 `refresh`(`api.maintain.info(30)`, `maintain-store.ts:35`) 답이 2초 걸린다.
2. 그 사이 사용자가 위 「대화 선택」(`#mtThread`, 334줄)에서 다른 대화를 고르거나 「새 대화」를 누른다.
3. 답이 오면 `select(want)` 가 실행 중이던(또는 마지막으로 본) 대화로 바꿔 버린다.  
   사용자가 고른 대화가 사라지고, 쓰던 입력은 다른 대화에 보내질 수 있다.
4. 창을 열었다 바로 닫아도 답이 오면 대화를 다시 고르고 읽는다(`select` 가 localStorage 의 마지막 대화도 바꾼다, 137줄).

서버 답이 사용자의 첫 선택보다 늦을 때만 겪는다.  
보통은 답이 먼저 와서 겪지 않는다.

**왜 문제인가**: effect(화면을 그린 뒤 React 가 실행하는 부수 작업)에서 데이터를 가져올 때는 정리 함수(다음 실행이나 닫힘 때 부르는 뒷정리)로 「이 답은
버린다」를 표시해야 한다.  
여기에는 정리 함수가 없다.  
또 「창 열기」는 사용자의 동작(버튼, 단축키, 알림 링크)인데, 그 뒤의 조회를 `open` 값을 지켜보는 effect 가 맡고 있다.  
`maintainDialog.open()` 은 이미 정보가 없으면 조회한 뒤 창을 연다(`maintain-store.ts:44`).  
그래서 열 때 같은 조회가 두 번 나갈 수 있다.

**고치는 방향**: effect 에는 `showModal()` 만 둔다(창 요소와 `open` 값 맞추기).  
대화 고르기 조회는 정리 함수에서 `ignore = true` 를 세우고, 답이 왔을 때 `ignore` 이거나 사용자가 그 사이 대화를 골랐으면 건너뛴다.  
더 단순하게는 `maintainDialog.open()` 이 정보 조회를 끝낸 뒤 고를 대화 id 를 함께 저장소에 넣고, 창은 그 값을 받아 쓴다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data,
`web/.claude/skills/review-react/rules/rerender-move-effect-to-event.md`

#### 110. "다시 보일 때 한 번" 이 처음 보일 때와 개발 모드에서 틀린다

- 축: I-I9 effect 안의 1회 가드
- 심각도: Warning
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/changes.ts:44-60`, `web/src/lib/changes.ts:78`

**한 줄 요약**: 뒤쪽 브라우저 탭으로 연 화면은, 그 사이 다른 탭에서 바뀐 목록(예: 대상 프로젝트)을 처음 볼 때 보여 주지 않는다.  
`useOnShow` 가 첫 깨어남을 ref 로 건너뛰는데, 가려진 채 시작한 경우와 보인 채 시작한 경우를 가리지 않기 때문이다.

**지금 코드**

48-51줄이 첫 깨어남을 무조건 건너뛴다.

```ts
// changes.ts:44-51
useEffect(() => {
  if (asleep) {
    return;
  }
  if (!seenAwake.current) {
    seenAwake.current = true;
    return;
  }
```

**무슨 일이 생기나**:

1. 사용자가 `/settings#s=projects` 를 가운데 클릭으로 뒤쪽 브라우저 탭에 연다.  
   `ProjectsCard` 는 가려진 상태로 처음 그려지고, 자기 effect 로 목록을 한 번 읽는다(`ProjectsCard.tsx:35-37`).
2. 그 사이 다른 탭에서 대상 프로젝트를 추가한다.  
   `useRefresh` 는 가려진 동안의 신호를 버린다(`changes.ts:78`).  
   「다시 보일 때 어차피 읽는다」고 믿기 때문이다(65줄 주석).
3. 사용자가 이 탭으로 온다.  
   첫 깨어남이라 `seenAwake` 만 켜고 끝난다.  
   새 프로젝트가 목록에 없고, 다른 탭에 갔다 오거나 새로 고칠 때까지 그대로다.

개발 모드에서는 반대로 틀린다.  
이 앱은 `StrictMode`(실수를 찾으려 effect 를 일부러 두 번 돌리는 모드)로 그린다(`main.tsx:33`).  
첫 실행이 `seenAwake` 를 켜고, 바로 이어진 두 번째 실행이 「다시 보임」으로 보고 처음 그릴 때 함수를 부른다.  
`useOnShow` 와 `useRefresh` 를 쓰는 화면(`AutomationCard`, `ProjectsCard` 등)이 모두 이 규칙을 탄다.

**왜 문제인가**: effect(화면이 그려진 뒤 React 밖의 일을 하는 코드)는 몇 번 돌지 보장되지 않는다.  
「처음인가」를 ref 로 세면 개발 모드의 이중 실행과 「가려진 채 시작」을 구분하지 못한다.  
원래 알고 싶은 것은 「가려짐 -> 보임」이라는 바뀜이다.

**고치는 방향**: 첫 실행 여부가 아니라 직전 값을 기억한다.  
가려진 채 시작했으면 처음 보일 때도 부른다.  
고칠 곳은 `changes.ts` 의 `useOnShow` 한 곳이고, 이것을 쓰는 화면은 고치지 않는다.

```ts
const prevAsleep = useRef(asleep);
useEffect(() => {
  const woke = prevAsleep.current && !asleep;
  prevAsleep.current = asleep;
  if (woke) { /* 0.5초 중복 막기 뒤 fn 실행 */ }
}, [asleep]);
```

**근거**: https://react.dev/learn/you-might-not-need-an-effect#initializing-the-application,
https://react.dev/reference/react/StrictMode#fixing-bugs-found-by-re-running-effects-in-development

#### 111. 주기 조회가 이전 요청을 취소하지도 기다리지도 않아, 늦게 온 옛 답이 새 답을 덮는다

- 축: I-I8 정리 함수 없는 데이터 가져오기
- 심각도: Warning
- 확신: 중간
- 영역: lib
- 위치: `web/src/lib/awake.tsx:47-72`, `web/src/lib/api.ts:52-101`(취소 신호를 받는 곳이 `getJson` 하나),
  `web/src/screens/home/Home.tsx:58-80`, `web/src/screens/settings/SystemCard.tsx:43-46`,
  `web/src/screens/workspace/FilePanel.tsx:114-122`,
  `web/src/screens/settings/ProjectSettings.tsx:41-48`

**한 줄 요약**: 서버가 느릴 때 홈 화면의 숫자가 새 값으로 바뀌었다가 옛 값으로 되돌아갈 수 있다.  
`useEvery` 는 앞 요청이 끝났는지 보지 않고 다음 요청을 보내고, 요청 함수 대부분은 취소를 받지 않기 때문이다.

**지금 코드**

61줄이 앞 요청을 보지 않고 다시 보내고, 64줄의 정리는 타이머만 멈춘다.

```ts
// awake.tsx:59-65
const id = setInterval(() => {
  if (!asleepRef.current) {
    run(); // 앞의 run 이 아직 기다리는 중이어도 또 보낸다
  }
}, ms);
return () => clearInterval(id); // 이미 보낸 요청은 그대로 둔다

// api.ts:64-66
export async function getView<T>(url: string): Promise<T | WorkspaceViewError> {
  return readResult<T | WorkspaceViewError>(url, await fetch(url, { cache: 'no-store' }));
}
```

**무슨 일이 생기나**:

1. 서버가 이슈 작업으로 바빠 홈의 `loadRest`(요청 7개를 모두 기다린다, `Home.tsx:65-73`)가 20초 넘게 걸린다.
2. 20초 주기(`Home.tsx:80`)가 다음 `loadRest` 를 보낸다.
3. 두 번째 답이 먼저 오면 화면이 새 숫자를 보인다.  
   첫 번째 답이 늦게 오면 `setRest` 가 옛 숫자로 되돌린다.

한 번에 20초를 넘겨야 하므로 평소에는 겪지 않는다.  
`Home.tsx` 의 두 읽기 함수에는 이를 막는 장치가 없다.  
다른 화면은 번호표(`seq`)를 손으로 세어 막는다.  
`FilePanel.tsx` 에 네 벌(`dirSeq`, `fileSeq`, `diffSeq`, `tdiffSeq`),
`ProjectSettings.tsx`, `RepoDialog.tsx` 에 한 벌씩이다.  
`api.ts` 에서 취소 신호를 받는 함수는 세 개뿐이다(`issues.list`, `projects.list`, `projects.repos`).  
그래서 화면을 닫아도 보낸 요청은 끝까지 돈다.

**왜 문제인가**: 데이터를 가져오는 effect 는 정리 함수(effect 가 끝날 때 React 가 부르는 뒷정리)에서 진행 중인 요청을 무시하거나 취소해야 한다.  
공용 도구(`useEvery`, `api`)가 이것을 주지 않아서 화면마다 따로 구현하거나 빠뜨린다.  
지금 이미 홈은 빠뜨렸고, 파일 패널은 같은 장치를 네 번 손으로 만들었다.

**고치는 방향**:

- `getView`, `postForm` 과 `api.*` 의 읽기 함수가 `signal?: AbortSignal` 을 받아 `fetch` 에 넘기게 한다.
- `useEvery` 가 실행마다 `AbortController` 를 만들어 `fn(signal)` 로 넘긴다.  
  다음 실행 전과 정리 함수에서 `abort()` 한다.  
  또는 앞 실행이 끝나기 전에는 다음 실행을 건너뛴다.
- 그러면 화면의 번호표 코드를 지울 수 있다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data,
https://developer.mozilla.org/en-US/docs/Web/API/AbortController

### Suggestion (62건)

#### 112. `memo` 로 싼 확인 카드와 끝난 차례가 2초마다 모두 다시 그려진다

- 축: A-rerender-memo
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Asks.tsx:27`(+ `Workspace.tsx:1122`),
  `web/src/screens/workspace/Turns.tsx:111` (+ `web/src/screens/workspace/view.ts:98`)

**한 줄 요약**: 진행 중인 대화에서는 내용이 같은 끝난 차례가 2초마다 모두 다시 그려지고, 확인 카드는 글자 하나 칠 때마다 다시 그려진다.  
다시 그리기를 막으려 붙인 `memo` 가, 받는 값이 매번 새로 만들어져 아무것도 막지 못하기 때문이다.

**지금 코드**

1122줄의 `onDecide` 는 그릴 때마다 새 함수이고, `view.ts:98` 은 조회마다 차례 객체를 모두 새것으로 바꾼다.

```tsx
// Workspace.tsx:1122 — 렌더마다 새 함수
<Asks pending={conv.pending} onDecide={(id, act, msg) => void decide(id, act, msg)} />
// view.ts:98 — 조회마다 서버 JSON 의 새 객체로 통째로 바꾼다
turns: d.turns,
```

**무슨 일이 생기나**:

- 진행 중에는 2초마다 대화를 읽는다(`Workspace.tsx:413-420`).  
  그때마다 `turns` 의 모든 차례 객체가 새것이라, 내용이 같아도 `DoneTurn` 이 전부 다시 그려진다.  
  다시 그릴 때마다 바뀐 파일 목록(`changedFiles(t.changed)`, `Turns.tsx:68`)을 다시 해석한다.  
  답 본문의 마크다운 변환은 `useMemo` 가 글이 같으면 건너뛴다(`Turns.tsx:123`).
- 확인 카드(`AskCard`)는 `onDecide` 가 매번 새 함수라, 입력칸에 글자를 칠 때마다 다시 그려진다.  
  입력 값(`text`)이 `Workspace` 의 state 라 타자마다 `Workspace` 가 다시 그려지기 때문이다.
- 입력할 때 `DoneTurn` 은 다시 그려지지 않는다(차례 객체와 `actions` 가 그대로라 `memo` 가 통한다).

결과 화면은 같다.  
대화가 길면(차례 수십 개) 2초마다 하는 일이 그만큼 는다.

**왜 문제인가**: `memo` 는 props(부모가 넘기는 값)가 이전과 같을 때만 다시 그리기를 건너뛴다.  
객체와 함수는 새로 만들면 내용이 같아도 「다르다」로 본다.

**고치는 방향**: `mergeConv` 에서 `updatedAt` 이 같은 차례는 이전 객체를 그대로 쓴다.  
`updatedAt` 은 서버 응답 타입에 이미 있다(`server/src/api/workspace.ts:44`).  
`onDecide` 는 `actions`(`Workspace.tsx:677`)처럼 안정된 함수로 넘긴다.  
둘 다 하지 않을 거면 `memo` 를 지워 의도를 오해하지 않게 한다.

**근거**: `web/.claude/skills/review-react/rules/rerender-memo.md`

#### 113. 숨긴 화면을 Activity 로 감싸면 「보임」 신호를 직접 만들지 않아도 된다

- 축: A-rendering-activity
- 심각도: Suggestion
- 확신: 중간
- 영역: 셸과 공용 UI
- 위치: `web/src/shell/Shell.tsx:90-101`

**한 줄 요약**: 새 화면을 만드는 사람이 공용 hook 대신 `setInterval` 을 직접 쓰면, 숨긴 동안에도 서버를 계속 부른다.  
숨긴 화면의 주기 조회와 실시간 연결을 끄는 일을, React 기능 대신 셸이 직접 만든 「보임」 신호에 맡겼기 때문이다.

**지금 코드**

93줄의 `Shown` 이 보임 여부를 아래로 내려 주고, 각 hook 이 그 값을 보고 스스로 쉰다.

```tsx
<Shown key={id} when={st.current === id}>
  <ScreenBox shown={st.current === id}>
    <Guard name={`${screenById(id)?.label ?? id} 화면`}>
      <Screen hash={st.hashes[id] ?? ''} />
```

**무슨 일이 생기나**: 지금 동작은 맞다.  
숨긴 화면도 effect 가 모두 살아 있고, 조회 hook 마다 `Shown` 값(`useAsleep`)을 보고 스스로 쉰다.  
화면 코드(`lib/` 밖)에서 이 hook 들을 부르는 곳이 12개 파일에 25곳 있다.  
`useAsleep`, `useEvery`, `useOnShow`, `useRefresh`, `useOnChange` 다.  
이 hook 을 거치지 않는 코드는 숨긴 동안에도 돈다.  
예를 들어 `SystemCard.tsx:76` 의 재시작 대기는 `setInterval` 을 직접 쓴다(재시작 뒤 잠깐 도는 것이라 지금은 문제가 없다).

**왜 문제인가**: React 19.2 부터 있는 `<Activity mode="hidden">` 은 화면의 state 와 화면 요소(DOM)는 남기고,
effect 는 정리한다.  
숨긴 화면의 조회와 연결이 저절로 멈추고, 다시 보이면 effect 가 다시 돈다.  
이 앱은 React 19.3.1 을 쓴다(`web/package.json`).  
이 앱이 `Shown` 으로 화면 사이에서 하는 일과 같다.

**고치는 방향**: `<Activity mode={st.current === id ? 'visible' : 'hidden'}>` 로 감싸는 것을 시험해 본다.  
숨길 때 열린 창 닫기(`ScreenBox`)는 Activity 가 하지 않으므로 그대로 둔다.  
브라우저 탭이 가려졌을 때 쉬는 일(`document.hidden`, `awake.tsx:30-33`)도 Activity 가 하지 않으므로 `useAsleep` 은 남는다.  
`useOnShow` 는 「다시 보임」을 ref 로 세므로(지적 110), Activity 로 effect 가 다시 돌 때의 동작을 함께 확인한다.

**근거**: `web/.claude/skills/review-react/rules/rendering-activity.md`,
https://react.dev/reference/react/Activity

#### 114. `loadDetail` 한 함수가 순번, 이어 읽기, 재시작 판정, 실패 알림, 없는 세션 처리, 애니메이션을 모두 맡는다

- 축: B-가독성
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:151-226`

**한 줄 요약**: 세션 상세 조회를 고치는 개발자는 76줄짜리 함수와 그 함수가 스스로를 다시 부르는 세 곳을 모두 따라가야 한다.  
한 함수가 순번, 이어 읽기, 재시작 판정, 실패, 없는 세션, 애니메이션을 모두 맡기 때문이다.

**지금 코드**

185, 221, 224줄이 함수 안에서 자기를 다시 부른다.

```tsx
const loadDetail = async (full: boolean, catchUp = true, page = 0): Promise<void> => {
  ...
  if (v === 'full') { void loadDetail(true); return; }          // 185
  ...
  if (d.events.length >= EVENT_LIMIT && ...) {
    void loadDetail(false, false, page + 1);                      // 221
  } else if (fresh && catchUp) {
    void loadDetail(false, false);                                // 224
  }
```

**무슨 일이 생기나**: 불리언 인자 두 개(`full`, `catchUp`)와 숫자 하나(`page`)의 조합으로 동작이 바뀐다.  
부르는 곳은 함수 안 세 곳과 밖 다섯 곳(243, 307, 314, 364, 385줄), 모두 여덟 곳이다.  
`loadDetail(false)` 와 `loadDetail(false, false)` 는 「처음부터 읽은 뒤 한 번 더 메우는가」만 다른데, 부르는 줄만 보고는 알 수 없다.  
함수는 ref 다섯 개(`loadSeq`, `appliedSeq`, `fullLoading`, `failedId`, `swapDir`)를 함께 읽고 쓴다.  
다음에 누가 `catchUp` 의 기본값을 바꾸거나 인자를 하나 더하면, 여덟 곳 중 어느 곳의 동작이 바뀌는지 하나씩 확인해야 한다.

**왜 문제인가**: 이름 없는 불리언 인자와 여러 갈래의 재귀(함수가 자기를 다시 부르는 것)가 섞이면 읽는 사람이 위아래를 오가야 한다.

**고치는 방향**: 「어떻게 읽을지 결정」(순수 함수, `view.ts`)과 「읽고 반영」을 나눈다.  
인자는 `{ mode: 'full' | 'inc', catchUp, page }` 처럼 이름 있는 객체로 받는다.  
받은 응답을 처리하는 갈래(없는 세션, 실패, 재시작, 반영)는 각각 함수로 뺀다.  
`view.ts` 에는 이미 재시작 판정(`incrementalVerdict`, 243줄)이 순수 함수로 나와 있어, 같은 방식을 이어 가면 된다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/readability/SKILL.md`

#### 115. 확인 카드의 안내 문구를 상태마다 긴 `if … else if` 열한 갈래로 고른다

- 축: B-가독성
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Detail.tsx:506-588`

**한 줄 요약**: 확인 카드의 버튼 로직을 고치는 개발자는 80줄의 상태별 문구를 지나야 한다.  
상태별 안내가 보내기, 중단, 병합 처리와 한 함수에 섞여 있기 때문이다.

**지금 코드**

506줄의 `let q;` 에서 시작해 588줄까지 상태마다 `else if` 가 이어진다.

```tsx
let q;
if (s.state === 'DESIGN_WAIT') {
  q = (<> <b>설계안을 확인해 주세요.</b> ... </>);
} else if (s.state === 'REVIEW_WAIT') {
  ...
} else if (s.state === 'MERGING') {
```

**무슨 일이 생기나**: `ActionCard` 는 424줄부터 655줄까지 230줄이다.  
보내기, 중단, 병합의 처리와 상태별 문구(상태 열 개와 나머지 하나)가 한 함수에 있다.  
`s.state` 는 `string` 이라(`server/src/api/agent.ts:15`), 서버에 새 대기 상태가 생겨도 컴파일러는 알리지 않는다.  
그 상태는 마지막 `else` 로 떨어져 「에이전트가 작업 중입니다」로 보인다.  
사용자는 확인을 기다리는 세션을 작업 중으로 읽는다.  
`q` 의 타입도 정해 두지 않았다.

**왜 문제인가**: 동시에 하나만 쓰이는 갈래가 한 함수에 섞여 있으면 읽기 어렵다.

**고치는 방향**: `function ActionPrompt({ s, overview, mc, prFixes })` 로 문구만 떼어 낸다.  
상태 -> 문구 표 (`Record<string, (s) => ReactNode>`)로 두면 상태를 더할 때 한 줄만 더한다.  
상태 이름을 유니온 타입으로 두면, 표에 빠진 상태를 컴파일러가 알린다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/readability/SKILL.md`(동시에 실행되지 않는 코드 분리)

#### 116. 문서 변환 결과를 기억하는 코드가 화면마다 따로 있다

- 축: B-응집도
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/md.ts:132-146`, (겹침) `web/src/screens/research/md.ts:144-157`,
  `web/src/screens/workspace/md-doc.ts:324-336`

**한 줄 요약**: 문서 변환 결과의 기억 방식을 바꾸는 사람은 세 파일을 찾아 고쳐야 하고, 이미 한 파일은 다르게 고쳐져 있다.  
「최근 N개 기억」 코드가 세 파일에 따로 있고, N 은 30, 40, 6 으로 다르다.

**지금 코드**

에이전트 화면의 것이다.  
리서치 화면의 것은 키 앞에 `d:` 를 붙이지 않는 것만 다르다.

```ts
const cache = new Map<string, string>();
const CACHE_MAX = 30;
function cached(key: string, make: () => string): string {
  let v = cache.get(key);
  if (v === undefined) { if (cache.size >= CACHE_MAX) cache.clear(); v = make(); cache.set(key, v); }
  return v;
}
```

**무슨 일이 생기나**: 세 벌이 이미 갈라졌다.

- 에이전트(`agent/md.ts`, 30개)와 리서치(`research/md.ts`, 40개)는 꽉 차면 전부 비운다(`cache.clear()`).
- 작업 공간(`workspace/md-doc.ts`, 6개)은 꽉 차면 가장 오래된 것 하나만 지운다(`cache.delete(first)`).

같은 일을 하는 코드인데 두 방식이 섞여 있다.  
에이전트와 리서치 화면에서는 기억이 30개, 40개 차면 통째로 비어, 바로 앞에 본 문서도 다시 변환한다.  
한 곳의 방식을 바꾸어도 나머지 두 곳은 그대로 남는다.

**왜 문제인가**: 같은 일을 하는 코드가 흩어져 있으면 한쪽만 고쳐진다.

**고치는 방향**: `web/src/lib/` 에 `makeCache(max)` 하나를 두고 세 곳이 `const cached = makeCache(30)` 처럼 쓴다.  
비우는 방식은 작업 공간의 「오래된 것 하나만 지우기」로 맞춘다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 117. 저장소 목록 상태가 서로 맞지 않는 조합을 허용한다

- 축: B-예측 가능성
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/IssueList.tsx:25-31`, `IssueList.tsx:58`, `IssueList.tsx:129`,
  `IssueList.tsx:151-161`, `IssueList.tsx:203`, `IssueList.tsx:208`, `IssueList.tsx:302-303`

**한 줄 요약**: 저장소 목록을 불러오지 못했을 때, 창을 처음 열 때는 목록이 비고 「새로고침」 뒤에는 옛 목록이 남는다.  
`loading`, `ok`, `reason`, `truncated`, `list` 를 따로 된 칸으로 들어, 실패 때 목록을 어떻게 둘지 타입이 정하지 않기 때문이다.

**지금 코드**

다섯 칸이 서로 독립이라 「읽는 중인데 실패」 같은 말이 안 되는 조합도 만들 수 있다.

```ts
interface Repos {
  readonly loading: boolean;
  readonly ok: boolean;
  readonly reason: string;
  readonly truncated: boolean;
  readonly list: readonly RepoListItem[];
}
```

**무슨 일이 생기나**: 실패를 다루는 두 길이 이미 다르게 동작한다.

- 창을 열 때의 실패(151-161줄)는 `list: []` 로 목록을 비운다.
- 「새로고침」의 실패(203줄, 208줄)는 `...prev` 로 옛 `list` 를 남긴다.  
  그래서 「불러오지 못했습니다」와 옛 저장소 목록이 함께 보인다.

어느 쪽이 의도인지 타입만 보고는 알 수 없다.  
다음 사람이 실패 길을 하나 더하면 둘 중 아무 쪽이나 베끼게 된다.  
화면은 `repos.loading ? … : repos.ok ? (repos.truncated ? … : '') : repos.reason || …` 처럼
세 칸을 차례로 확인해야 한다(303줄).

**왜 문제인가**: 같은 파일의 `Issues` 는 `status: 'idle' | 'loading' | 'error' | 'ok'` 로
한 가지 상태만 갖게 나눴다(23줄).  
같은 창 안에서 두 방식이 섞여 있다.

**고치는 방향**: `Issues` 처럼
`{ status: 'loading' } | { status: 'ok'; truncated; list } | { status: 'error'; reason; list }` 로
나눈다.  
실패 때 옛 목록을 남기는 것이 의도면 `error` 쪽에 `list` 를 두어 타입으로 드러내고, 창을 열 때의 실패도 같은 규칙을 따르게 한다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`
#### 118. 긴 스테퍼인지를 배열이 같은 객체인지로 가른다

- 축: B-예측 가능성
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:380`

**한 줄 요약**: 나중에 `stepsFor` 를 조금만 고쳐도 PR 자동화 세션의 리뷰 칸에서 「n회차」가 사라진다.  
「PR 단계까지 있는 스테퍼인가」를 이름 있는 값이 아니라 `list === PR_STEPS`(같은 배열 객체인가)로 판단하기 때문이다.

**지금 코드**: 380줄의 `list === PR_STEPS` 비교가 문제다.

```ts
const { steps: list, order } = stepsFor(s);
// …
const reviewed = list === PR_STEPS ? reviewRound(events, reviews) : 0;
```

**무슨 일이 생기나**: 지금은 맞게 돈다.  
`stepsFor`(view.ts:54-56)가 모듈에 둔 `PR_STEPS` 배열을 그대로 돌려주기 때문이다.  
다음 수정에서는 아래 순서로 깨진다.

1. 리뷰를 두 번 돈 세션의 스테퍼 리뷰 칸에 「2회차」가 보인다.
2. 누군가 `stepsFor` 가 칸을 걸러 새 배열을 돌려주게 바꾼다(예: 리뷰를 끈 세션은 리뷰 칸을 뺀다).
3. 내용이 같아도 객체가 달라 380줄 비교가 늘 거짓이 된다.
4. `reviewed` 가 0 이 되어, 406-407줄이 리뷰 칸의 「n회차」를 빈 글로 만든다.  
   리뷰 「n회차」가 사라진다.  
   화면 시험 `web/test/agent.test.ts:743` 이 「2회차」를 확인하므로, 시험을 돌리면 잡힌다.

`stepsFor` 의 반환 타입은 두 경우 모두 `typeof STEPS` 라 타입 검사는 차이를 모른다.  
`web/test/agent.test.ts:743` 이 리뷰 칸의 「2회차」를 확인하므로 시험을 돌리면 실패는 한다.  
다만 원인이 `stepsFor` 가 아니라 380줄의 비교라는 것은 시험 결과만 봐서는 보이지 않는다.

**왜 문제인가**: 「PR 단계 스테퍼인가」라는 뜻이 이름 없이 객체 동일성 비교에 숨어 있다.  
`stepsFor` 를 고치는 사람은 다른 줄이 반환값이 같은 객체인지에 기댄다는 것을 알 수 없다.

**고치는 방향**: `stepsFor` 가 `{ steps, order, pr: boolean }` 을 돌려주고, 380줄은 `pr` 을 본다.  
고칠 곳은 `stepsFor`(54-56줄)와 380줄 두 군데다.  
그러면 칸을 거르거나 순서를 바꿔도 「n회차」 판단은 그대로다.

**근거**: `web/.claude/skills/frontend-fundamentals/` 예측 가능성

#### 119. `selectWs` 의 두 번째 인자가 "안 줌", `null`, 숫자로 세 가지 뜻이다

- 축: B-예측 가능성
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:283`, `:295`, `:344`, `:431`, `:437`, `:1198`

**한 줄 요약**: 주소 처리를 고치다 `?? undefined` 하나를 빠뜨리면, 작업 공간을 열 때 보던 대화 대신 빈 새 대화가 열린다.  
`selectWs` 의 두 번째 인자에서 `undefined` 는 "알아서 고르기", `null` 은 "새 대화", 숫자는 "그 대화"라,
부르는 쪽에서 실수하기 쉽기 때문이다.

**지금 코드**: 295줄의 `threadId !== undefined` 가 "안 줌"과 `null` 을 가르고,
431줄은 그 차이에 맞추려 `null` 을 `undefined` 로 바꾼다.

```tsx
const selectWs = async (id: number, threadId?: number | null) => { ... if (threadId !== undefined) { ... } }
void selectWs(w, h.t ?? undefined);   // :431 — null 을 일부러 undefined 로 바꾼다
await selectWs(id, null);             // :1198 — 새 대화
```

**무슨 일이 생기나**: `:431` 에서 `?? undefined` 를 빠뜨리면 주소에 대화가 없을 때 "알아서 고르기" 대신 "새 대화"가 된다.  
재현 순서는 아래와 같다.

1. 사용자가 작업 공간 5 를 보다가, 뒤로 가기로 `#w=3` 주소(대화 번호 없음)에 돌아간다.
2. `parseHash` 는 `t=` 가 없으면 `t: null` 을 준다(view.ts:46-50).
3. 지금은 431줄이 `null` 을 `undefined` 로 바꿔, 실행 중인 대화, 마지막으로 보던 대화, 가장 최근 대화 순으로 연다(302-304줄).
4. `?? undefined` 가 빠지면 `selectThread(null)` 이 불려 빈 새 대화가 열린다.
5. `selectThread` 는 localStorage 의 `ws.thread.3` 도 지운다(273줄).  
   다음에 작업 공간 3 을 열어도 마지막으로 보던 대화로 돌아가지 않는다.

타입 검사는 둘 다 받아 준다.  
같은 변환이 344줄(`h.t !== null ? h.t : undefined`), 431줄, 437줄 세 곳에 두 가지 모양으로 있다.  
지금은 세 곳 모두 맞게 바꾸고 있어 사용자가 겪는 버그는 없다.

**왜 문제인가**: 값이 없음을 뜻하는 두 표현에 서로 다른 동작을 묶으면 읽는 사람이 차이를 놓친다.  
`?? undefined` 가 왜 필요한지는 함수 안 295줄까지 따라가야 안다.

**고치는 방향**: `selectWs(id, { kind: 'auto' } | { kind: 'new' } | { kind: 'thread', id })` 처럼 뜻을 이름으로
드러낸다.  
부르는 곳은 344, 431, 437, 926, 1198줄 다섯 곳이다.  
그러면 `null` 과 `undefined` 를 맞바꾸는 변환이 사라지고, 빠뜨리면 타입 검사가 잡는다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 120. 한 컴포넌트가 여섯 가지 일을 1,100줄에 걸쳐 맡는다

- 축: B-응집도
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:69-1217`

**한 줄 요약**: 작업 공간 화면의 단축키 하나를 고치려 해도 1,100줄짜리 함수의 상태를 거의 다 읽어야 한다.  
목록 조회, 대화 폴링, 입력칸, 확인/중단/되돌리기, 배치(접기/폭/좁은 화면), 단축키가 한 함수 안에 있기 때문이다.

**무슨 일이 생기나**: `useState` 18개, `useRef` 34개가 한 함수 범위에 있다.  
단축키를 고치려 해도 대화 폴링 ref 까지 읽어야 무엇을 건드리는지 안다.  
예를 들어 Esc 처리(857-868줄) 한 갈래가 아래 다섯 가지를 차례로 본다.

1. 열린 창이 있는가(`dialog[open]`).
2. 파일 찾기가 열렸는가(`finder`).
3. 겹쳐 뜬 목록이 열렸는가(`sidePop`).
4. 파일 패널의 트리가 고정 없이 열렸는가(`panel.now()`).
5. 긁기 버튼을 숨기라는 신호(`setHideSel`).

이 다섯은 서로 다른 일의 상태인데 같은 함수 범위에 있어서, 하나를 고칠 때 나머지를 함께 읽게 된다.  
지적 1, 88, 98 의 얽힘도 모두 이 한 범위에서 생긴다.  
화면을 쓰는 사용자는 겪지 않는다.  
이 파일을 고치는 개발자가 고칠 때마다 겪는다.

**왜 문제인가**: 함께 바뀌는 코드끼리 모여 있어야 고칠 범위가 좁아진다.  
지금은 서로 상관없는 일이 같은 변수 범위를 나눠 써서, 어느 ref 를 누가 쓰는지 함수 전체를 찾아야 안다.

**고치는 방향**: `useWorkspaceSelection`(목록/선택/주소), `useConversation`(대화 폴링/확인/중단/되돌리기),
`useWorkspaceLayout`(접기/폭/좁은 화면/단축키), `useComposer`(입력칸/인용/넘겨받은 글) 로 나눈다.  
화면 컴포넌트는 이들을 조립만 한다.  
`FilePanel.tsx` 의 `useFilePanel`(88줄)이 이미 같은 방식이다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 121. 파일 찾기의 기억을 비우는 함수를 파일 패널이 찾기 창 컴포넌트에서 가져다 쓴다

- 축: B-결합도
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/FilePanel.tsx:9`, `:327`, `Finder.tsx:11-17`

**한 줄 요약**: 파일 찾기 창의 모양을 바꾸거나 파일을 옮기면, 상관없어 보이는 파일 패널(`FilePanel.tsx`)도 함께 고쳐야 한다.  
파일 목록 기억(데이터)이 화면 컴포넌트 파일(`Finder.tsx`) 안에 있어서, 패널 상태 hook 이 찾기 창 파일에 묶였기 때문이다.

**지금 코드**: `FilePanel.tsx:9` 의 import 가 데이터 하나를 비우려고 화면 컴포넌트 파일을 가리킨다.

```tsx
// FilePanel.tsx
import { forgetNames } from './Finder.tsx';
...
forgetNames(ws);
// Finder.tsx
const cache = new Map<number, { readonly files: readonly string[]; readonly more: boolean; readonly at: number }>();
export function forgetNames(ws: number): void { cache.delete(ws); }
```

**무슨 일이 생기나**: 찾기 창을 다른 모양(예: 입력칸 아래 목록)으로 바꾸거나 파일을 옮기면, 상관없어 보이는 `FilePanel.tsx` 도 고쳐야 한다.  
"폴더가 바뀌면 버릴 기억" 목록(`ws.file`, `ws.recent`, 찾기 목록)이 두 파일에 흩어져 있다.  
앞의 둘은 `FilePanel.tsx:325-326` 이 localStorage 에서 지우고,
찾기 목록은 `Finder.tsx:12` 의 모듈 변수라 `forgetNames` 로 지운다.  
다음 수정에서는 아래처럼 깨질 수 있다.

1. 누군가 찾기 창을 새 컴포넌트로 바꾸며 목록 기억을 그 파일에 새로 둔다.
2. `Finder.tsx` 의 `forgetNames` 는 옛 `cache` 만 지우는 채로 남는다.
3. 사용자가 등록 창에서 작업 공간의 폴더를 바꾼다.
4. 찾기 창은 새로 받지 않고, 기억해 둔 옛 폴더의 파일 목록을 최대 30초(`CACHE_MS`, Finder.tsx:11) 동안 보여 준다.

`Finder` 는 `Workspace.tsx` 와 `Pop.tsx` 두 화면이 쓰므로, 기억을 옮길 때 고칠 곳이 세 파일로 번진다.  
지금은 맞게 돈다.

**왜 문제인가**: 그리기 코드와 데이터 기억이 한 파일에 있으면, 데이터만 필요한 쪽도 그리기 파일에 기대게 된다.  
"폴더가 바뀌면 무엇을 버리나"라는 한 가지 규칙이 두 파일에 나뉘어 있어, 한쪽만 고치기 쉽다.

**고치는 방향**: 목록 기억과 `loadNames(ws)`, `forgetNames(ws)` 를 `workspace/names.ts` 같은 작은 모듈로 빼고,
`Finder.tsx` 와 `FilePanel.tsx` 가 둘 다 그것을 가져다 쓴다.  
그러면 찾기 창의 모양을 바꿔도 `FilePanel.tsx` 는 그대로다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/coupling/SKILL.md`

#### 122. 저장소 규칙과 달리 인라인 스타일이 곳곳에 있다

- 축: B-응집도
- 심각도: Suggestion
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/AskForm.tsx:275`, `:294`, `:318`,
  `web/src/screens/research/Detail.tsx:209`, `:350`, `:354`, `:369`, `:453`, `:465`, `:493`,
  `web/src/screens/research/Lists.tsx:94`, `:159-160`

**한 줄 요약**: 리서치 화면의 디자인을 고치는 사람은 `research.css` 만 고쳐서는 끝나지 않는다.  
스타일은 화면 폴더 CSS 에 두기로 했는데, 색/글자 크기/숨기기가 JSX 의 `style={…}` 13줄에 흩어져 있기 때문이다.

**지금 코드**: 위치에 적은 줄 가운데 다섯 줄이다.  
모두 `style={…}` 가 문제다.

```tsx
<label className="hint" style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer', flex: 1 }} ...>
<div className="hint" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
<span className="el" style={{ marginLeft: 'auto', color: 'var(--muted)', fontFamily: 'var(--mono)', fontSize: 12 }}>
<div className={`sec fold ...`} id="rsec" style={routines.length > 0 ? undefined : { display: 'none' }} ...>
<div className="vrep md" ... style={verifyShown ? undefined : { display: 'none' }} ...>
```

**무슨 일이 생기나**: 디자인을 바꾸는 사람은 `research.css` 와 TSX 두 곳을 찾아야 한다.  
글자 크기처럼 고정 값으로 적은 것은 CSS 에서 바꿔도 인라인 값이 이긴다.  
같은 값이 이미 두 곳에 있다.

1. `research.css:64` 는 루틴 폼 아래쪽 안내(`.scr-research .ask .foot .hint`)를
   `font-size: 11.5px; color: var(--muted)` 로 정했다.
2. 그 바로 아래 안내 글(`AskForm.tsx:294`)은 `.foot` 밖에 있어, 같은 값을 인라인으로 다시 적었다.
3. 누군가 안내 글을 12px 로 키우려고 `research.css:64` 만 고친다.
4. 「완료 알림」 줄의 글은 커지고, 바로 아래 「위의 질문·프로젝트·모델·검증 설정 그대로 예약합니다」 글은 11.5px 로 남는다.

화면을 쓰는 사용자는 지금 겪지 않는다.  
디자인을 고칠 때 한쪽이 빠진다.

**왜 문제인가**: `web/CLAUDE.md:48` 은 "스타일은 화면 폴더의 CSS 에 `.scr-<id>` 아래로 둔다"고 정했다.  
같은 목적의 값이 두 곳에 있으면 응집도가 떨어진다.

**고치는 방향**: 클래스를 하나 더 만들어 `research.css` 로 옮긴다.  
`display: 'none'` 은 조건부 렌더(`cond ? <div/> : null`)나 `hidden` 속성으로 바꾼다.  
고칠 곳은 위치에 적은 세 파일 13줄이다.

**근거**: `web/CLAUDE.md:48`, `web/.claude/skills/frontend-fundamentals/skills/cohesion/SKILL.md`

#### 123. 중첩 삼항과 같은 글자 표를 여러 곳에서 다시 쓴다

- 축: B-가독성
- 심각도: Suggestion
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:249`, `web/src/screens/research/AskForm.tsx:160`,
  `web/src/screens/research/Detail.tsx:216`, `:245-249`, `web/src/screens/research/Lists.tsx:162`,
  `:207`

**한 줄 요약**: 접수 경로나 상태가 하나 늘면 여러 파일의 삼항을 모두 찾아 고쳐야 하고, 하나를 놓쳐도 오류가 나지 않는다.  
한 줄에 조건 세 개가 겹친 삼항이 많고, "접수 경로 -> 이름표" 같은 판단이 파일마다 따로 있기 때문이다.

**지금 코드**: 세 줄 모두 표로 둘 판단을 중첩 삼항으로 적었다.

```tsx
// Research.tsx
toast(`#${...} · ${STATE_KO[e.detail ?? ''] ?? e.message ?? ''}`, e.detail === 'FAILED' ? 'err' : e.detail === 'DONE' ? 'ok' : '');
// Detail.tsx
{root.requester === 'messenger' ? <span className="badge gray">메신저 접수</span> : root.requester === 'routine' ? <span className="badge gray">루틴 실행</span> : null}
// Lists.tsx
{t.requester === 'messenger' ? <span>메신저</span> : t.requester === 'routine' ? <span>루틴</span> : null}
```

**무슨 일이 생기나**: 접수 경로가 하나 늘면(예: `api`) 두 파일의 삼항을 모두 찾아 고쳐야 한다.  
서버가 넣는 접수 경로는 지금 `'messenger'`(research/service.ts:857)와
`'routine'`(routine/routine-service.ts:93) 둘이다.  
새 값을 더하며 `Detail.tsx:216` 만 고치면, 목록(`Lists.tsx:207`)에는 그 질문의 이름표가 빠진다.  
토스트 색 규칙도 한 줄을 끝까지 읽어야 보인다.  
색 규칙은 이미 표와 갈라져 있다.

1. 리서치를 중단하면 상태가 `ABORTED` 가 된다.
2. 목록과 상세의 상태 배지는 `view.ts:13` 의 `STATE_CLS` 표에 따라 빨간 `err` 로 그린다.
3. 같은 순간 뜨는 토스트(`Research.tsx:249`)는 삼항이 `FAILED`, `DONE` 만 보므로 기본 색(`''`)으로 뜬다.

같은 상태가 배지와 토스트에서 다른 색이다.  
의도인지는 코드에 적혀 있지 않다.

**왜 문제인가**: 이름 없는 중첩 조건은 읽는 사람이 머릿속에 표를 만들어야 한다.  
상태 이름(`STATE_KO`)/색(`STATE_CLS`)처럼 `view.ts` 에 표로 두면 한 곳만 고친다.

**고치는 방향**: `view.ts` 에 `REQUESTER_KO = { messenger: '메신저', routine: '루틴' }`,
`STATE_TOAST = { FAILED: 'err', DONE: 'ok' }` 처럼 표를 두고 찾아 쓴다.  
`AskForm.tsx:160` 의 힌트 문구는 `askHint(options)` 함수로 뺀다.  
토스트 색을 표로 옮길 때 `ABORTED` 를 배지와 맞출지도 함께 정한다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/readability/SKILL.md`

#### 124. 닫힌 폼도 늘 그려 두어, 모든 칸에 「폼이 없으면」 처리가 붙었다

- 축: B-가독성
- 심각도: Suggestion
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/McpCard.tsx:65`, `:156-228`,
  `web/src/screens/settings/SkillsCard.tsx:193-270`

**한 줄 요약**: MCP 서버나 스킬 폼에 칸을 하나 더할 때마다 「폼이 없을 때」 기본값을 또 적어야 하고, 한쪽만 바꾸면 값이 어긋난다.  
폼이 닫혀 있어도 입력칸을 CSS 로만 숨겨 두어(`settings.css:34-35` 의 `.frm`, `.frm.open`),
칸마다 `form?.name ?? ''`, `form !== null && …` 가 붙기 때문이다.

**지금 코드**: 156줄의 `open` 클래스가 폼을 보이고 숨길 뿐, 안쪽 칸은 `form` 이 `null` 일 때도 그려진다.

```tsx
<div className={`frm${form !== null ? ' open' : ''}`} id="mcpForm">
  ...
  value={form?.name ?? ''}
  onChange={(e) => set('name', e.target.value)}
  ...
  onChange={(e) => form !== null && setForm({ ...form, body: e.target.value })}
```

**무슨 일이 생기나**: 칸을 하나 더할 때마다 「폼이 없을 때」 기본값을 또 적어야 한다.  
지금 `McpCard.tsx` 에는 `form?.… ?? 기본값` 이 9곳, `SkillsCard.tsx` 에는 5곳과 `form !== null &&` 5곳이 있다.  
기본값이 위의 `fromServer` 와 달라지면(예: `type` 기본 `'http'` 를 한쪽만 바꿈) 닫힌 폼과 열린 폼의 값이 어긋난다.  
`McpCard.tsx` 에서 `'http'` 는 `fromServer`(28줄)와 유형 칸(177줄 `form?.type ?? 'http'`) 두 곳에 있다.  
읽는 사람은 「폼이 null 인데 입력이 들어오는 경우가 있나」를 따져 봐야 한다.  
사용자는 지금 겪지 않는다.  
칸을 더하거나 기본값을 바꾸는 개발자가 겪는다.

**왜 문제인가**: 「폼이 열렸다」는 조건이 칸마다 흩어져 있다.  
열렸을 때만 그리면 안쪽 코드는 폼이 있다고 믿고 읽힌다.

**고치는 방향**: `{form !== null ? <McpForm initial={form} onCancel={...} onSaved={...} /> : null}` 로
나누고, 안쪽은 `useState(initial)` 로 시작한다.  
첫 칸에 `autoFocus` 를 주면 지적 106 의 초점 장치도 필요 없다.  
고칠 곳은 `McpCard.tsx` 와 `SkillsCard.tsx` 의 폼 두 개다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/readability/SKILL.md`

#### 125. 문법 강조 라이브러리를 `<script>` 태그를 직접 붙여 읽고 전역 변수로 받는다

- 축: C-DOM 직접 제어
- 심각도: Suggestion
- 확신: 중간
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/highlight.ts:11-31`, `highlight.ts:38-48`
- 문서가 의도로 적음(`.claude/rules/web.md:797-801`)

**한 줄 요약**: 언어 파일 읽기가 실패하거나 다른 코드가 전역 `hljs` 를 먼저 만들면, Diff 탭의 문법 강조가 알림 없이 빠지거나 다른 판으로 칠해진다.  
`document.head` 에 `<script>` 를 만들어 붙이고 `window.hljs` 전역 값을 읽어, 읽기 실패와 전역 이름 충돌을 코드로 다루기
어렵다.

**지금 코드**: `appendChild` 로 태그를 붙이는 줄과, 결과를 전역 `window.hljs` 에서 읽는 마지막 줄이 문제다.

```ts
const el = document.createElement('script');
el.src = src;
el.async = false;
...
document.head.appendChild(el);
...
return window.hljs ?? null;
```

**무슨 일이 생기나**: 다른 코드가 `window.hljs` 를 먼저 만들면(예: 다른 화면이 다른 판을 읽음) 이 파일은 본체를 읽지 않고 그 값을 쓴다(38줄).  
groovy, properties 언어 파일은 본체가 만든 전역에 기대어 붙으므로, 순서가 틀어지면 조용히 빠진다.  
`groovy.min.js` 는 마지막 줄에서 전역 `hljs.registerLanguage("groovy", …)` 를 부른다.  
언어 파일이 실패해도 47줄의 `Promise.allSettled` 가 결과를 버려, 그 언어(예: `.gradle`)만 평문이 되고 화면에는 알림이 없다.  
본체를 읽은 뒤에는 50줄이 약속을 기억해 두므로, 한 번 실패한 언어 파일은 페이지를 새로 고칠 때까지 다시 읽지 않는다.  
지금 저장소에서 `window.hljs` 를 만드는 코드는 이 파일뿐이라, 전역 충돌은 아직 겪지 않는다.

**왜 문제인가**: 화면 앱에 묶지 않는 설계는 문서가 정했다.  
다만 highlight.js 11 공식 배포본에는 ES 모듈 판 (`es/highlight.min.js`, `es/languages/*.min.js`)도 있다.  
지금 고정 폴더(`server/static/vendor/highlight/`)에는 없지만, 함께 두고 `import()` 로 읽으면 전역과 태그 조작 없이 같은 결과를 얻는다.

**고치는 방향**: 고정 폴더에 ES 모듈 판을 더하고
`const { default: hljs } = await import(/* @vite-ignore */ '/vendor/highlight/es/highlight.min.js')` 로
읽은 뒤 `hljs.registerLanguage('groovy', …)` 로 언어를 더한다.  
실패는 `import()` 의 거부로 받는다.  
지금 고정 폴더에는 `highlight.min.js`, `groovy.min.js`, `properties.min.js` 세 파일이 있고, 이것을 ES 모듈 판으로 함께 바꾼다.

**근거**: https://highlightjs.readthedocs.io/en/latest/readme.html#es6-modules--import

#### 126. 클래스 이름과 `dialog[open]` 으로 DOM 을 뒤져 상태를 판단한다

- 축: C-DOM 직접 조회
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:754`, `:854`, `:857`

**한 줄 요약**: 디자인을 고치며 클래스 이름 하나를 바꾸면, 작업 공간의 겹쳐 뜬 목록이 닫히지 않거나 Esc, Ctrl+P 가 엉뚱하게 동작한다.  
"창이 열려 있나", "목록 안을 눌렀나"를 React 상태가 아니라 화면 요소의 클래스 이름으로 판단하기 때문이다.

**지금 코드**: 754줄의 선택자 문자열과 854, 857줄의 `dialog[open]` 검색이 문제다.

```tsx
if (e.target.closest('.wside, .whead .wt, .btnside, dialog') === null) { setSidePop(false); }   // :754
if (rootRef.current?.querySelector('dialog[open]') == null) { ... }                             // :854, :857
```

**무슨 일이 생기나**: 이 줄은 바깥 클릭인지를 클래스 이름 문자열로 가린다.  
디자인을 고치며 이 이름을 바꾸면 그 요소를 누르는 것이 바깥 클릭으로 처리된다.  
머리줄 제목(`.wt`)에서 분명하게 깨진다.

1. 작업 목록을 접어 둔 상태에서 머리줄 제목을 누르면 목록이 겹쳐 뜬다(988-992줄).
2. 누군가 제목의 클래스 `wt` 를 다른 이름으로 바꾼다.
3. 사용자가 목록을 닫으려고 제목을 다시 누른다.
4. 754줄은 제목을 바깥으로 보고 mousedown 에서 목록을 닫는다.
5. 이어지는 click 이 `setSidePop((v) => !v)` 로 목록을 다시 연다.  
   사용자에게는 제목을 눌러도 목록이 닫히지 않는다.

열린 창 판단(854, 857줄)도 같다.  
작업 공간 등록 창 같은 창을 `<dialog>` 가 아닌 요소로 바꾸면, 창이 떠 있는데도 Ctrl+P 가 그 뒤에 파일 찾기를 열고,
Esc 가 창 대신 파일 찾기나 겹친 목록을 닫는다.  
타입 검사도 시험도 잡지 못한다.  
지금은 이름이 맞아 겪지 않는다.

**왜 문제인가**: 상태를 DOM 에서 읽으면 CSS 이름과 동작이 숨은 끈으로 묶인다.  
CSS 를 고치는 사람은 클래스 이름이 동작 판단에도 쓰인다는 것을 알 수 없다.

**고치는 방향**: 겹쳐 뜬 목록과 머리줄 요소에 ref 를 달고 `ref.current.contains(e.target)` 으로 본다.  
열린 창 여부는 `dlg !== null || riTurn !== null` 처럼 상태로 판단한다.  
자식 창이 스스로 닫히면 `onClose` 로 알려 받는다.

**근거**: https://react.dev/learn/manipulating-the-dom-with-refs

#### 127. 대화 영역 버튼을 `data-*` 와 위임 클릭으로 받아 숫자를 글자로 바꿨다 되돌린다

- 축: C-DOM 직접 조회
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:723-738`,
  `web/src/screens/workspace/Turns.tsx:87-88`, `:103`

**한 줄 요약**: 바뀐 파일 칩이나 「되돌리기」의 속성 이름을 잘못 적으면, 눌러도 아무 일도 일어나지 않고 오류도 없다.  
같은 차례 안의 버튼인데 중단/복사/등록은 함수로, 파일 열기/되돌리기는 `data-*` 속성으로 받기 때문이다.  
「문서가 의도로 적음(.claude/rules/web.md:926-929)」

**지금 코드**: 속성 이름 문자열로 요소를 찾고, 글자를 `Number()` 로 숫자로 되돌리는 줄이 문제다.

```tsx
const rv = t.closest('[data-revert]');
if (rv instanceof HTMLElement) { void revertTurn(Number(rv.dataset.revert)); return; }
...
openFile(a.dataset.open, null, Number(a.dataset.turn) || null);
```

**무슨 일이 생기나**: 차례 id(숫자)를 속성에 글자로 실었다가 `Number()` 로 되돌린다.  
속성 이름 오타는 타입 검사가 못 잡고, 클릭이 조용히 아무 일도 하지 않는다.

1. 누군가 `Turns.tsx:87` 의 칩 속성을 `data-path` 로 바꾸고, `Workspace.tsx:733` 의 `'[data-open]'` 은 그대로 둔다.
2. 사용자가 「바뀐 파일」 칩을 누른다.
3. `closest('[data-open]')` 가 `null` 을 돌려줘 파일 패널이 열리지 않는다.
4. 화면과 콘솔에 아무 표시가 없고, 타입 검사와 빌드는 통과한다.

한 컴포넌트 안에 두 방식이 섞여 있어, 새 버튼을 어느 쪽으로 더할지 매번 정해야 한다.  
중단/복사/등록은 이미 `TurnActions`(Turns.tsx:15-19)로 함수를 받는다.  
대화 영역의 답변은 `mdLite` 로 그리고(Turns.tsx:123), `mdLite` 는 http(s) 링크만 만든다(Turns.tsx:126 주석).  
그래서 `onChatClick` 이 받는 `data-open`, `data-turn`, `data-revert` 는
모두 React 가 직접 그린 `Turns.tsx` 의 요소에서 온다.  
지금은 이름이 맞아 사용자가 겪는 문제는 없다.

**왜 문제인가**: 위임 클릭은 미리보기처럼 HTML 문자열로 만든 링크에는 필요하다.  
하지만 React 가 직접 그리는 칩과 버튼까지 같은 길로 받으면 타입을 잃는다.

**고치는 방향**: `TurnActions` 에 `onOpen(path, turn)`, `onRevert(id)` 를 더해 `Changed` 에서 직접 부른다.  
지금 답변 안에는 `data-*` 링크가 없으므로, 두 함수를 더하면 `Workspace.tsx:723-738` 의 `onChatClick` 은 통째로 지울 수 있다.

**근거**: `.claude/rules/web.md:926-929`

#### 128. 입력칸 높이와 대화/파일 경계를 DOM style 에 직접 쓴다

- 축: C-DOM 직접 변경
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:489-490`, `:778-791`, `:799-823`

**한 줄 요약**: 다음에 누가 같은 요소의 `style` 이나 `className` 을 React 로 주면, 입력칸 높이나 대화/파일 폭이 다시 그릴 때마다 엇갈릴 수 있다.  
React 가 그리는 요소의 `style` 과 `classList` 를 코드가 직접 바꾸기 때문이다.  
경계 끌기는 「문서가 의도로 적음(.claude/rules/web.md:1010)」, 입력칸 높이는 문서에 없다.

**지금 코드**: 세 줄 모두 React 를 거치지 않고 요소의 `style`, `classList` 를 바꾼다.

```tsx
el.style.height = 'auto';
el.style.height = `${Math.min(240, Math.max(56, el.scrollHeight + 2))}px`;   // :489-490
m.style.setProperty('--chat-w', `${Number(v)}%`);                            // :786
h.classList.add('drag'); document.body.classList.add('resizing');            // :800-801
```

**무슨 일이 생기나**: 나중에 누가 `<main style={...}>` 이나 `className` 을 React 로 주면, 다시 그릴 때 직접 넣은 값과 서로 덮어쓴다.  
끄는 도중 화면이 사라지면(탭 전환으로 언마운트되는 구조로 바뀌면) `body.resizing` 이 남아 문서 전체 커서가 바뀐 채 남는다.  
정리 함수가 없다.

1. `body.resizing` 은 `ui.css:111` 에서 `cursor: col-resize; user-select: none` 이다.
2. 이 클래스를 지우는 곳은 경계 요소에 단 `pointerup`, `pointercancel` 처리기(808-813줄) 하나다.
3. 끄는 도중 경계 요소가 사라지면 처리기도 함께 사라져 클래스가 남는다.
4. 그러면 모든 화면에서 커서가 좌우 화살표로 남고, 글을 긁어 고를 수 없다.  
   새로 고침 전까지 이어진다.

지금은 탭을 바꿔도 화면을 언마운트하지 않고 `hidden` 으로 숨기기만 해서(Shell.tsx:65) 겪지 않는다.

**왜 문제인가**: 같은 속성을 React 와 직접 코드가 함께 쓰면, 어느 쪽 값이 보일지가 그리는 순서에 달린다.  
직접 건 처리기와 클래스는 React 가 모르므로, 컴포넌트가 사라져도 React 가 대신 지워 주지 않는다.

**고치는 방향**: 입력칸은 CSS `field-sizing: content` + `max-height` 를 먼저 검토한다(지원 브라우저 확인 필요).  
경계는 문서 의도대로 두되, 끌기 리스너와 `resizing` 클래스를 언마운트 때 지우는 정리를 둔다.

**근거**:
https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs,
https://developer.mozilla.org/docs/Web/CSS/field-sizing

#### 129. 찾기 목록의 고른 줄을 CSS 선택자로 다시 찾아 스크롤한다

- 축: C-DOM 직접 제어
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/Finder.tsx:73-75`

**한 줄 요약**: 누가 CSS 를 정리하며 클래스 이름 `sel` 을 바꾸면, 파일 찾기에서 화살표 키로 내려가도 목록이 따라 내려가지 않는다.  
React 가 그린 줄을 `querySelector('.qr.sel')` 로 다시 찾기 때문에, 클래스 이름이 바뀌면 스크롤이 조용히 멈춘다.

**지금 코드**: 74줄의 `'.qr.sel'` 문자열이 문제다.

```tsx
useLayoutEffect(() => {
  list.current?.querySelector('.qr.sel')?.scrollIntoView({ block: 'nearest' });
}, [at, q]);
```

**무슨 일이 생기나**: 누가 CSS 를 정리하며 `sel` 을 `on` 으로 바꾼다.

1. `workspace.css:201` 의 `.qr.sel` 을 `.qr.on` 으로, `Finder.tsx:137` 의 클래스도 `on` 으로 맞춘다.
2. 74줄의 `'.qr.sel'` 은 문자열이라 그대로 남는다.
3. 사용자가 Ctrl+P 로 파일 찾기를 열고 아래 화살표 키로 내려간다.
4. 고른 줄의 배경은 옮겨 가지만 목록은 스크롤되지 않아, 고른 줄이 화면 밖으로 사라진다.

오류는 나지 않는다.  
지금은 이름이 맞아 겪지 않는다.

**왜 문제인가**: 어떤 줄이 골라졌는지는 React 가 이미 안다(`i === at`).  
그 사실을 다시 DOM 에서 문자열로 찾는 것은 같은 판단을 두 번 하는 것이다.

**고치는 방향**: 고른 줄에만 ref 를 단다.  
그러면 클래스 이름을 바꿔도 스크롤은 그대로 돈다.

```tsx
const selRef = useRef<HTMLDivElement>(null);
<div ref={i === at ? selRef : undefined} ...>
useLayoutEffect(() => selRef.current?.scrollIntoView({ block: 'nearest' }), [at, q]);
```

**근거**: https://react.dev/learn/manipulating-the-dom-with-refs

#### 130. 목록 클릭을 DOM 에서 `closest` 로 찾아 `data-*` 글자를 읽는다

- 축: C-DOM 직접 제어
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/WorkspaceDialog.tsx:216-223`, `FilePanel.tsx:607-617`, `:619-625`
  - 「문서가 의도로 적음(`.claude/rules/web.md:926-930`)」: `FilePanel.tsx` 의 트리(`data-dir`, `data-file`)와
    미리보기 링크(`data-open`).  
    미리보기는 `dangerouslySetInnerHTML` 결과라 위임 클릭 말고는 방법이 없다 (`.claude/rules/web.md:955`).
  - 문서에 없는 것: `WorkspaceDialog.tsx` 의 폴더 찾아보기(`data-go`)

**한 줄 요약**: 작업 공간 등록 창의 폴더 찾아보기에서 항목 속성 하나를 빠뜨리면, 그 항목을 눌러도 조용히 아무 일도 일어나지 않는다.  
React 가 그린 목록인데도 누른 항목을 DOM 에서 거슬러 찾아, 경로를 글자 속성으로 넘기기 때문이다.

**지금 코드**: 219줄의 `closest('[data-go]')` 와 `dataset.go` 읽기가 문제다.

```tsx
onClick={(e) => {
  const g = e.target instanceof Element ? e.target.closest('[data-go]') : null;
  if (g instanceof HTMLElement && g.dataset.go !== undefined) {
    void browseTo(g.dataset.go);
  }
}}
```

**무슨 일이 생기나**: 항목 안에 `data-go` 를 가진 다른 요소가 들어가거나, 항목을 `button` 으로 바꾸며 속성을 빠뜨리면 누름이 조용히 무시된다.  
타입 검사도 경로가 `string` 인지 정도만 안다.  
처리기 하나가 받는 항목은 네 갈래다.

1. 바로가기 칩: `<span data-go>`(230, 236줄).
2. 경로 조각: `<a data-go>`(247줄).
3. 상위 폴더 줄: `<div data-go>`(259줄).
4. 하위 폴더 줄: `<div data-go>`(266줄).

이 가운데 하나를 고치며 `data-go` 를 빠뜨리면, 그 갈래만 눌러도 반응이 없다.  
네 갈래 모두 `<span>`, `<div>`, `href` 없는 `<a>` 라 Tab 키로 갈 수도 없다.  
지금은 속성이 모두 달려 있어 마우스 사용자는 겪지 않는다.

**왜 문제인가**: 폴더 찾아보기는 React 가 직접 그리는 목록이라 항목마다 `onClick={() => browseTo(x.path)}` 를 달 수 있다.  
DOM 을 거슬러 찾는 방식은 innerHTML 로 넣은 내용처럼 React 가 모르는 요소에만 필요하다.

**고치는 방향**: `WorkspaceDialog` 의 찾아보기는 항목마다 `<button onClick={() => void browseTo(x.path)}>` 로 바꾼다.  
그러면 경로를 빠뜨리면 타입 검사가 잡고, 키보드로도 항목에 갈 수 있다.  
파일 트리는 문서가 정한 방식이므로 그대로 두되, 지적 45의 키보드 문제와 함께 고칠 때 같이 정한다.

**근거**: https://react.dev/learn/responding-to-events

#### 131. 파일 고르기 창을 매번 DOM 에 input 을 만들어 연다

- 축: C-DOM 직접 제어
- 심각도: Suggestion
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/attachments.tsx:99-106`

**한 줄 요약**: 리서치 첨부를 고치는 사람은 「이미지 첨부」 버튼이 쓰는 파일 input 을 화면 코드(JSX)에서 찾을 수 없다.  
React 가 모르는 `<input type="file">` 을 코드로 만들어 누르게 하기 때문이다.

**지금 코드**: 100줄의 `document.createElement('input')` 와 105줄의 `i.click()` 이 문제다.

```tsx
const pick = () => {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = ACCEPT;
  i.multiple = true;
  i.onchange = () => void add([...(i.files ?? [])]);
  i.click();
};
```

**무슨 일이 생기나**: 동작은 한다.  
다만 누를 때마다 문서에 붙지 않은 요소가 새로 생기고, 그 요소와 `onchange` 처리는 React 가 그린 값(JSX)에 없다.  
첨부 경로를 고치는 사람은 붙여넣기/끌어놓기(`textareaProps`)와 버튼이 서로 다른 방식으로 파일을 받는다는 것을 코드를 따라가야 안다.  
`pick` 을 부르는 곳은 새 질문(`AskForm.tsx:219`)과 후속 질문(`Detail.tsx:267`) 두 버튼이다.  
허용 형식도 두 곳에 있다: 고르기 창을 거르는 `ACCEPT`(12줄)와 모든 경로를 다시 거르는 `IMAGE_TYPE`(11줄, `add` 의 71줄).  
지금 사용자가 겪는 문제는 없다.

**왜 문제인가**: 같은 일을 React 로 그린 숨은 input 과 ref 로 할 수 있다.  
직접 만든 요소는 React 가 그린 값(JSX)에 없어 찾기 어렵다.

**고치는 방향**: `AttachBar` 옆에
`<input type="file" hidden accept={ACCEPT} multiple ref={fileRef} onChange={…} />` 를 그리고, `pick` 은
`fileRef.current?.click()` 만 한다.  
고른 뒤 `e.target.value = ''` 로 비워 같은 파일을 다시 고를 수 있게 한다.  
지금은 누를 때마다 새 input 이라 같은 파일을 다시 고를 수 있으므로, 이 줄을 빠뜨리면 그 동작이 사라진다.

**근거**: https://react.dev/learn/manipulating-the-dom-with-refs

#### 132. 토스트 묶음이 다시 그릴 때마다 구독을 새로 건다

- 축: D-useSyncExternalStore 사용법
- 심각도: Suggestion
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/toast.tsx:41-48`

**한 줄 요약**: 토스트가 하나 뜨고 사라질 때마다 React 가 토스트 구독을 풀었다 다시 건다.  
구독 함수를 그릴 때마다 새로 만들어 넘기기 때문이다.

**지금 코드**: 42-45줄의 `(fn) => { … }` 가 그릴 때마다 새 함수다.

```tsx
const list = useSyncExternalStore(
  (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  () => items,
  () => items,
);
```

**무슨 일이 생기나**: 토스트가 하나 뜨고 사라질 때마다(한 건에 세 번 다시 그린다) 구독을 풀고 다시 건다.

1. `toast()` 한 번이 `set` 을 세 번 부른다: 띄우기(32줄), 4.2초 뒤 흐리기(34줄), 0.32초 뒤 지우기(35줄).
2. `set` 마다 `Toasts` 가 다시 그려지고, 41-48줄이 새 구독 함수를 만든다.
3. React 는 구독 함수가 바뀐 것을 보고 앞 구독을 풀고 새로 건다.

지금은 결과가 같다.  
같은 파일 묶음의 다른 저장소(`shell.ts:100-103`, `maintain-store.ts:58-61`)는 모듈 수준 함수를 넘겨 방식이 갈린다.  
`useSyncExternalStore` 를 쓰는 일곱 곳 가운데 `notices.ts:186`, `stream.ts:37`,
`awake.tsx:15` 도 모듈 수준 함수를 넘긴다.  
그릴 때마다 새로 만드는 곳은 이 파일과 `theme.ts`(지적 133) 둘뿐이다.

**왜 문제인가**: React 공식 문서는 "다시 그릴 때 다른 subscribe 함수를 넘기면 React 는 다시 구독한다.  
컴포넌트 밖에 선언하라"고 한다.

**고치는 방향**: `const subscribe = (fn) => { … }` 를 모듈 수준으로 올리고 그것을 넘긴다.  
고칠 곳은 이 파일 한 곳이다.

**근거**: https://react.dev/reference/react/useSyncExternalStore#caveats

#### 133. 테마 구독 함수를 그릴 때마다 새로 만든다

- 축: D-useSyncExternalStore 사용법
- 심각도: Suggestion
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/theme.ts:36-45`

**한 줄 요약**: 테마를 읽는 컴포넌트가 다시 그려질 때마다 React 가 구독을 풀었다 다시 건다.  
구독 함수를 `useTheme` 안에서 그릴 때마다 새로 만들기 때문이다.

**지금 코드**: 38-41줄의 `(fn) => { … }` 가 그릴 때마다 새 함수다.

```ts
export function useTheme(): Theme {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    current,
    () => 'dark',
  );
}
```

**무슨 일이 생기나**: 동작은 맞다.  
다만 이 hook 을 쓰는 컴포넌트(`ThemeButton`)가 다시 그려질 때마다 구독 해제와 등록이 일어난다.  
같은 저장소의 `stream.ts:37-42` 는 바로 이 이유로 구독 함수를 밖에 하나만 두었는데, 여기만 다르다.  
`stream.ts:36` 의 주석이 그 이유를 적었다: 「구독 함수는 하나로(그릴 때마다 새 함수를 넘기면 React 가 매번 풀었다 다시 건다)」.  
지금 `useTheme` 을 쓰는 곳은 `TopBar.tsx:300` 의 `ThemeButton` 하나다.

**왜 문제인가**: 공식 문서는 `subscribe` 가 바뀌면 React 가 다시 구독한다고 적는다.  
바깥에 한 번 만든 함수를 넘겨야 한다.

**고치는 방향**: `stream.ts` 처럼 `const subscribe = (fn) => { … }` 를 모듈에 한 번 만들어 넘긴다.  
지적 132 의 `toast.tsx` 와 함께 고치면, `useSyncExternalStore` 를 쓰는 곳이 모두 같은 모양이 된다.

**근거**:
https://react.dev/reference/react/useSyncExternalStore#my-subscribe-function-gets-called-after-every-re-render

#### 134. 탭 줄, 「작업 공간으로」 링크, 새 이슈 창에 화면 낭독기용 정보가 빠졌다

- 축: E-접근성
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Detail.tsx:94`, `Detail.tsx:121`, `Detail.tsx:151-191`,
  `Detail.tsx:297-305`, `web/src/screens/agent/NewIssue.tsx:86-87`

**한 줄 요약**: 화면 낭독기 사용자는 에이전트 세션 상세의 탭 7~8개가 탭인지, 어느 탭이 골라졌는지 알 수 없다.  
탭 목록이라고 표시만 하고 각 탭과 내용 칸의 역할을 붙이지 않았고, 버튼 일을 하는 링크와 이름 없는 창도 있기 때문이다.

**지금 코드**: 121줄에는 `role="tablist"` 가 있지만, 94줄의 탭 버튼과 151줄부터의 내용 칸에는 역할이 없다.

```tsx
<div className="seg tabs" role="tablist">
...
<button type="button" className={`tab ${shown === t ? 'sel' : ''}`} data-p={t} onClick={() => setTab(t)}>
...
<a className="lbtn" href="#" ... onClick={(e) => { e.preventDefault(); onWorkspace(s); }}>
...
<dialog className="newissue" id="niDlg" ref={dlg}>
  <h3>새 이슈 등록</h3>
```

**무슨 일이 생기나**: 화면 낭독기는 `tablist` 안에서 탭(`role="tab"`)을 찾지 못해 "목록, 빈 항목"처럼 읽는다.  
어느 탭이 골라졌는지(`aria-selected`)도 모른다.  
탭은 활동 로그, 설계안, 변경 요약, 검증, PR(PR 자동화 세션만), Diff, 서브 에이전트, 타임라인이다(122-129줄).  
「작업 공간으로」는 링크로 읽혀 "어디로 이동"을 기대하게 한다.  
새 이슈 창은 이름이 없어 "대화 상자"로만 읽힌다.  
같은 폴더의 `IssueList.tsx:275` 창은 `aria-labelledby="ilHeading"` 을 달아, 두 창의 처리가 이미 갈렸다.  
마우스로 쓰는 사용자는 겪지 않는다.

**왜 문제인가**: ARIA 역할을 일부만 쓰면 아예 안 쓴 것보다 헷갈린다.

**고치는 방향**: 탭 버튼에 `role="tab"`, `aria-selected={shown === t}`, `aria-controls`, 내용 칸에
`role="tabpanel"` 을 단다.  
「작업 공간으로」는 `<button type="button">` 으로 바꾼다.  
창은 `aria-labelledby="niTitleH"` 와 `<h3 id="niTitleH">` 를 단다.  
탭 버튼은 `tabBtn`(93-105줄) 한 함수가 만들므로, 탭 쪽 고칠 곳은 그 함수와 내용 칸 여덟 개다.

**근거**: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/tab_role

#### 135. 걸어 둔 타이머를 지우지 않고, 상태 이벤트가 몰리면 다시 읽기가 이벤트 수만큼 나간다

- 축: E-정리 누락
- 심각도: Suggestion
- 확신: 중간
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:362-365`, `Agent.tsx:374-377`,
  `web/src/screens/agent/Detail.tsx:456-458`, `Detail.tsx:478-480`, `Detail.tsx:494-496`,
  `web/src/screens/agent/NewIssue.tsx:76`

**한 줄 요약**: 고른 세션이 상태/오류 이벤트를 연달아 보내면, 목록과 상세 조회가 이벤트 수만큼 한꺼번에 서버로 나간다.  
0.5~0.7초 뒤 다시 읽는 타이머를 걸기만 하고 지우지 않으며, 고른 세션 쪽은 몰려와도 합치지 않기 때문이다.

**지금 코드**: 362줄이 이벤트마다 새 타이머를 걸고, 어디에도 번호를 남기지 않는다.

```tsx
if (e.kind === 'STATE' || e.kind === 'ERROR' || e.kind === 'REPLY') {
  setTimeout(() => {
    void loadOverview();
    void loadDetail(false);
  }, RELOAD_DELAY_MS);
}
```

**무슨 일이 생기나**: 에이전트가 오류를 연달아 다섯 줄 남기면 목록 조회 다섯 번, 상세 조회 다섯 번이 0.5초 뒤 한꺼번에 나간다.

1. 사용자가 에이전트 화면에서 세션 하나를 골라 둔다.
2. 그 세션이 짧은 사이에 `ERROR` 이벤트를 다섯 번 보낸다.
3. 이벤트마다 362줄이 0.5초(`RELOAD_DELAY_MS = 500`, Agent.tsx:60) 타이머를 하나씩 건다.
4. 0.5초 뒤 `loadOverview` 다섯 번, `loadDetail` 다섯 번이 잇달아 나간다.

다른 세션용 타이머(372-378줄)는 `otherTimer` 로 한 번만 걸게 했는데, 고른 세션은 그 장치가 없다.  
확인 카드는 세션을 바꾸면 사라지지만(`key={s.id}`), 걸어 둔 타이머는 남아 사라진 카드의 state 를 바꾸려 한다.  
카드의 타이머는 0.7초(`AFTER_ACTION_MS = 700`, Detail.tsx:52) 뒤
`reloadOverview` 를 부르고 `setSending(false)` 같은 state 를 바꾼다.  
이벤트가 한 번에 하나씩 오는 보통 경우에는 조회도 한 번씩이라 겪지 않는다.

**왜 문제인가**: 타이머는 바깥 자원이다.  
건 쪽이 지울 책임이 있다.  
같은 일을 하는 두 갈래가 다르게 동작한다.

**고치는 방향**: 고른 세션 쪽도 `otherTimer` 처럼 ref 하나로 합친다.  
컴포넌트가 사라질 때 지우는 정리 effect 를 하나 둔다.  
확인 카드는 타이머 대신 `await sleep(AFTER_ACTION_MS)` 뒤 마운트 여부를 확인하거나, 정리 effect 로 지운다.  
고칠 곳은 위치에 적은 여섯 곳이다.

**근거**:
https://react.dev/learn/synchronizing-with-effects#how-to-handle-the-effect-firing-twice-in-development

#### 136. 글을 긁은 뒤 예약한 확인이 정리되지 않는다

- 축: E-정리 누락
- 심각도: Suggestion
- 확신: 중간
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/SelAsk.tsx:74-78`, `:89-93`

**한 줄 요약**: 글을 긁고 마우스를 떼는 순간 화면이 가려지면, 꺼진 뒤에도 「이 부분 물어보기」 버튼이 뜰 수 있다.  
마우스를 뗄 때 걸어 둔 `setTimeout` 이 effect 정리 때 취소되지 않기 때문이다.

**지금 코드**: 76줄의 `setTimeout(check, 0)` 은 번호를 남기지 않고, 89-93줄의 정리 함수는 처리기만 뗀다.

```tsx
const onUp = (e: MouseEvent) => {
  if (...) {
    setTimeout(check, 0);
  }
};
...
return () => {
  document.removeEventListener('mouseup', onUp);
  ...
};
```

**무슨 일이 생기나**: 글을 긁으며 마우스를 떼는 순간 단축키로 화면이 가려져 `enabled` 가 `false` 가 된다.

1. `enabled` 는 `Workspace.tsx:1188` 에서 `!asleep` 이다.  
   다른 탭으로 옮기거나 브라우저 탭을 숨기면 `false` 가 된다(awake.tsx:30-33).
2. effect 가 다시 돌며 35-37줄이 `setRect(null)` 로 버튼을 숨긴다.
3. 정리 함수는 처리기만 떼고 이미 걸린 `check` 는 남는다.
4. `check` 는 `setRect(...)` 를 불러 버튼 자리를 다시 넣는다.  
   화면이 숨겨져 있어 그동안은 보이지 않는다.
5. 작업 공간 탭으로 돌아오면 effect 가 `setRect(null)` 을 부르지 않으므로, 버튼이 옛 자리에 떠 있다.

`check` 는 0ms 뒤 바로 돌므로, 마우스를 뗀 뒤 그 짧은 틈에 화면이 가려져야 한다.  
드물지만 재현되면 원인을 찾기 어렵다.

**왜 문제인가**: effect 가 시작한 일(타이머 포함)은 정리 함수에서 모두 멈춰야 한다.

**고치는 방향**: 타이머 번호를 모아 두고 정리 때 `clearTimeout` 한다.  
또는 `let alive = true` 를 두고 `check` 첫 줄에서 `if (!alive) return;` 으로 막는다.  
고칠 곳은 이 effect(34-94줄) 하나다.

**근거**: https://react.dev/learn/synchronizing-with-effects#step-3-add-cleanup-if-needed

#### 137. 입력칸과 선택 상자에 화면 읽기 프로그램이 읽을 이름표가 없다

- 축: E-접근성
- 심각도: Suggestion
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/home/IssueCard.tsx:130-142`, `web/src/screens/home/IssueCard.tsx:245-257`,
  `web/src/screens/settings/AgentCard.tsx:135-145`

**한 줄 요약**: 화면 읽기 프로그램 사용자는 에이전트 설정 카드에서 이름 없는 목록 상자 8개를 듣고, 어느 단계의 모델인지 알 수 없다.  
이름이 안내 글(placeholder)이나 옆의 `<span>` 에만 있어, 화면 읽기 프로그램은 「편집 상자」, 「목록 상자」로만 읽기 때문이다.

**지금 코드**: `IssueCard.tsx` 의 입력은 placeholder 만 있고,
`AgentCard.tsx` 의 이름은 `select` 와 이어지지 않은 `<span>` 이다.

```tsx
// IssueCard.tsx:130-132
<input id="issueCmd" placeholder="수동 시작: owner/repo#12 · 이슈 URL · 스캔" ... />
// AgentCard.tsx:135-138 — 이름은 span 이고 select 와 이어져 있지 않다
<span className="ml">{s.label} <small>{s.sub}</small></span>
<select className="in sel" id={mk} value={edit?.[mk] ?? ''} ...>
```

**무슨 일이 생기나**: 화면 읽기 프로그램 사용자가 에이전트 설정 카드에 오면 이름 없는 목록 상자 8개를 차례로 듣는다.  
단계는 기획, 개발, 테스트, 리뷰 넷이고(AgentCard.tsx:12-18), 단계마다 모델과 노력 상자가 하나씩 있다.  
어느 것이 「기획 모델」이고 어느 것이 「리뷰 노력」인지 알 수 없다.  
placeholder 는 글을 쓰기 시작하면 사라져, 시력이 약한 사용자도 무엇을 쓰는 칸이었는지 잊는다.  
홈의 이슈 카드에서는 수동 시작 칸과 피드백 칸(placeholder `피드백 문장 (Enter)`)이 이 경우다.  
화면을 눈으로 보는 사용자는 옆 글로 알 수 있어 겪지 않는다.

**왜 문제인가**: 입력 요소의 이름은 `<label htmlFor>` 나 `aria-label` 로 이어 줘야 보조 기술이 읽는다.  
같은 탭의 `AutomationCard.tsx:248` 과 `AutoMerge.tsx:206` 은 `htmlFor` 로 잘 이었다.

**고치는 방향**: `IssueCard` 의 두 입력에 `aria-label="이슈 수동 시작 명령"`, `aria-label="피드백"` 을 단다.  
`AgentCard` 는 `<span className="ml">` 을 `<label htmlFor={mk}>` 로 바꾸고,
노력 상자에는 `aria-label={`${s.label} 노력`}` 을 단다.  
`AgentCard` 는 `STAGES.map` 한 곳에서 여덟 상자를 그리므로 고칠 곳은 그 한 블록이다.

**근거**: https://developer.mozilla.org/docs/Web/HTML/Element/label,
https://developer.mozilla.org/docs/Web/HTML/Element/input#placeholders_are_not_accessible

#### 138. stdio 서버를 「수정」하면 초점이 숨겨진 URL 칸으로 간다

- 축: E-접근성
- 심각도: Suggestion
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/McpCard.tsx:63`, `:184`

**한 줄 요약**: 키보드로 stdio 서버의 「수정」을 누르면 폼은 열리지만 초점이 아무 데도 가지 않아, 화면 읽기 프로그램 사용자는 폼이 열린 줄 모른다.  
수정 폼은 늘 URL 칸에 초점을 주는데, stdio 서버는 그 칸이 `display: none` 이기 때문이다.

**지금 코드**: 63줄이 유형을 보지 않고 `urlRef` 를 고르고, 184줄이 stdio 면 그 칸을 숨긴다.

```tsx
focusNext.current = x === null ? nameRef : urlRef;
...
<div id="mfRemote" style={{ display: stdio ? 'none' : undefined }}>
```

**무슨 일이 생기나**: 키보드로 쓰는 사용자가 stdio 서버의 「수정」을 누르면 폼이 열리지만 초점은 「수정」 버튼에 그대로 남는다.

1. 설정 탭 MCP 구획에서 stdio 서버의 「수정」 버튼에 Tab 으로 가서 Enter 를 누른다.
2. `edit` 가 초점 대상을 `urlRef`(188줄의 URL 칸)로 정한다.
3. URL 칸은 `#mfRemote` 안에 있고, stdio 면 184줄이 그 묶음을 `display: none` 으로 숨긴다.
4. 45-49줄의 `focus()` 가 무시되어 초점은 「수정」 버튼에 남는다.

화면 읽기 프로그램 사용자는 폼이 열린 줄 모른다.  
http 서버를 수정할 때와 동작이 다르다.  
http, sse 서버의 수정과 새 서버 추가(이름 칸으로 간다)는 겪지 않는다.

**왜 문제인가**: 브라우저는 `display: none` 인 요소의 `focus()` 를 조용히 무시한다.

**고치는 방향**: `x === null ? nameRef : x.type === 'stdio' ? commandRef : urlRef` 로 유형에 맞는 칸을 고른다.  
실행 명령 칸(198줄)에는 지금 ref 가 없으므로 `commandRef` 를 새로 단다.

**근거**: https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/focus
#### 139. 저장해 둔 값의 모양 확인이 빠지거나 덜 됐다

- 축: E-저장값 검사
- 심각도: Suggestion
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/TopBar.tsx:66-67`, `web/src/ui/views.ts:23-26`

**한 줄 요약**: 저장해 둔 값이 깨져 있으면 사용자는 상단바 대신 오류 안내 한 줄을 본다.  
칩 값은 모양을 보지 않고 쓰고, 사용량 값은 `null` 칸을 통과시키기 때문이다.

**지금 코드**: 첫 두 줄은 `text` 가 글인지 보지 않고, 아래 두 줄은 `null` 도 통과시킨다.

```tsx
const c = readJson<{ k?: string; text?: string }>(KEYS.chip, 'session');
return c?.text ? { cls: c.k ?? '', text: c.text } : { … };
...
typeof windows['5h'] === 'object' &&     // null 도 'object'
typeof windows['24h'] === 'object'
```

**무슨 일이 생기나**: 상단바는 오류 울타리 `<Guard name="상단바">`(`web/src/shell/Shell.tsx:87-89`) 안에 있다.  
그래서 예외가 나면 상단바 자리가 「상단바을(를) 그리지 못했습니다: … — 새로고침해 보세요.」 한 줄로 바뀐다(`web/src/ui/Guard.tsx`).

칩 값이 깨진 경우:

1. sessionStorage `da-chip` 에 `{"k":"ok","text":{"n":1}}` 처럼 `text` 가 객체인 값이 남아 있다.
2. 화면을 열면 `AgentChip` 이 이 값을 첫 값으로 쓴다(`TopBar.tsx:66-67`).  
   `c?.text` 는 객체여도 참이라 그대로 통과한다.
3. React 는 객체를 글 자리에 그리지 못해 예외를 낸다.  
   상단바 전체가 위 안내 한 줄로 바뀐다.

사용량 값이 깨진 경우:

1. sessionStorage `da-usage` 의 `windows` 가 `{"5h":null,"24h":{…}}` 다.
2. `typeof null` 은 `'object'` 라 `isUsageSummary` 가 참을 돌려준다(`views.ts:25`).
3. `Battery` 가 이 값을 첫 값으로 쓰고(`TopBar.tsx:129-130`), `batteryView` 가 `kfmt(w.in)` 을 읽다 예외를 낸다(`views.ts:68`).
4. 상단바가 같은 안내 한 줄로 바뀐다.

옛 판 화면이 다른 모양을 남겼을 때만 생긴다.  
지금 판은 칩을 `{ k: v.cls, text: v.text }` 모양으로만 쓴다(`TopBar.tsx:79`).

**왜 문제인가**: 설계 문서는 "저장해 둔 값은 모양을 확인하고 쓴다"고 한다(`.claude/rules/web.md` 「오류 울타리와 저장한 값」).  
`readJson<T>` 의 `<T>` 는 확인이 아니라 「그렇다고 치자」다.  
`typeof x === 'object'` 는 `null` 에도 참이라, 객체인지 볼 때는 `!== null` 을 함께 봐야 한다.

**고치는 방향**: 칩은 `typeof c?.text === 'string'` 과 `typeof c.k === 'string'` 을 확인한다.  
사용량은 `windows['5h'] !== null` 까지 본다.  
작은 `isRecord(v)` 도우미를 두고 둘 다 그것으로 확인한다.  
고칠 곳은 `TopBar.tsx:66-67` 과 `views.ts:25-26` 두 군데다.

**근거**: `.claude/rules/web.md`(오류 울타리와 저장한 값),
`web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 140. 타입이 이미 보장하는 값을 다시 검사한다

- 축: F-불필요한 검사
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:136`, `Agent.tsx:427`, `web/src/screens/agent/Detail.tsx:86`

**한 줄 요약**: 고치는 사람이 서버가 빈 값을 줄 때가 있는지 서버 코드를 열어 확인해야 한다.  
서버 타입상 늘 있는 배열과 문자열을 "없을 수도 있다"며 다시 검사하기 때문이다.  
서브 에이전트 수는 지금 시각 자리에 0 을 넣어 계산한다.

**지금 코드**: 136줄의 `d?.`/`Array.isArray`, 427줄의 `|| ''`, 86줄의 `0` 이 문제다.

```tsx
if (seq !== projSeq.current || !Array.isArray(d?.projects)) {   // Agent.tsx:136
...
toast((r.result || '').split('\n')[0] ?? '', 'ok');               // Agent.tsx:427
...
const subCount = useMemo(() => subagentList(events, alive, 0).length, [events, alive]);  // Detail.tsx:86
```

**무슨 일이 생기나**: 덧댄 검사가 거르는 값은 없다.

1. `api.projects.list()` 는 `ProjectList` 를 돌려주고, `projects` 는 빠질 수 없는 배열이다(`server/src/api/settings.ts:49-52`).
2. 실패 응답은 `getJson` 이 이미 예외로 바꾼다(`web/src/lib/api.ts:52-58`).  
   그래서 `d` 도 null 이 아니다.
3. `api.issues.command()` 는 `ResultText` 를 돌려주고, `result` 는 `string` 이다(`server/src/api/settings.ts:7-9`).

`subagentList(…, 0)` 은 개수만 쓰려고 지금 시각 자리에 0 을 넣는다.  
끝나지 않은 서브 에이전트의 `sec` 는 `Math.round((now - s.at) / 1000)` 이다(`web/src/screens/agent/view.ts:1101`).  
`now` 가 0 이면 2026년 기준 약 -18억(초)이 된다.  
지금은 `.length` 만 써서 화면에 드러나지 않는다.  
누가 이 결과로 "도는 시간"을 보여 주면 음수 시간이 나온다.

**왜 문제인가**: 필요 없는 방어 코드는 "서버가 이상한 값을 줄 때가 있다"는 잘못된 신호를 준다.  
그 신호를 믿은 사람은 같은 검사를 새 코드에 베낀다.  
같은 `Array.isArray(…projects)` 검사가 이미 화면 앱 일곱 곳에 있다(지적 147).

**고치는 방향**: `d.projects` 를 그대로 쓰고, `r.result.split('\n')[0] ?? ''` 로 줄인다.  
서브 에이전트 수는 `view.ts` 에 `subagentCount(events)` 를 따로 두거나 `Subagents` 가 계산한 값을 쓴다.  
`Subagents`(`Timeline.tsx:108-111`)는 이미 바른 시각으로 `subagentList(events, alive, now)` 를 부른다.

**근거**: `server/src/api/settings.ts:7-9`, `settings.ts:49-52`, 리뷰 지침 F 축

#### 141. `actions` 를 ref 와 `useMemo` 로 고정해 두었지만 받는 쪽이 매번 다시 그려져 효과가 없다

- 축: F-불필요한 로직
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:456-464`

**한 줄 요약**: `actions` 를 고정하는 장치 세 개가 하는 일이 없어, 읽는 사람만 그 장치가 왜 필요한지 찾게 된다.  
받는 `Detail` 이 어차피 `Agent` 가 다시 그려질 때마다 다시 그려지기 때문이다.

**지금 코드**: 첫 두 줄의 ref(값을 기억하지만 바뀌어도 화면을 다시 그리지 않는 칸)와,
그 아래 `useMemo`(계산 결과를 기억해 두는 장치)가 문제다.

```tsx
const actionsRef = useRef({ loadOverview });
actionsRef.current = { loadOverview };
const actions: DetailActions = useMemo(
  () => ({
    reloadOverview: () => actionsRef.current.loadOverview(),
    onWorkspace: toWorkspace,
  }),
  [],
);
```

**무슨 일이 생기나**:

1. `Agent` 는 15초마다 `loadOverview` 로 목록을 다시 읽고(`Agent.tsx:324`), 그때마다 다시 그려진다.
2. `Detail`(`Detail.tsx:54`)은 `memo`(받은 값이 같으면 다시 그리지 않게 감싸는 것)로 감싸지 않았다.  
   `Hero`(`Detail.tsx:252`), `ActionCard`(`Detail.tsx:424`)도 마찬가지다.
3. 그래서 `actions` 가 같은 객체여도 셋 모두 다시 그려진다.

고정해서 얻는 것이 없고, 그리기 중 ref 쓰기(지적 1)만 하나 늘었다.  
`toWorkspace` 는 모듈 함수(`Agent.tsx:63`)라 원래 바뀌지 않는다.  
같은 파일의 `SessionItem` 은 `memo` 로 감쌌다(`Agent.tsx:568`).  
그래서 읽는 사람은 `Detail` 도 그렇다고 여기기 쉽다.  
사용자가 겪는 문제는 없다.

**왜 문제인가**: 효과 없는 최적화는 읽는 사람에게 "여기 고정이 꼭 필요하다"는 잘못된 신호를 준다.  
다음 사람은 새 함수를 더할 때도 ref 에 끼워 넣고, 지우면 무언가 깨질까 봐 그대로 둔다.

**고치는 방향**: `actions={{ reloadOverview: loadOverview, onWorkspace: toWorkspace }}` 로 바로 넘긴다.  
정말 고정이 필요하면 먼저 `Detail` 을 `memo` 로 감싸야 하고, 그때 `useEffectEvent` 로 만든다.  
고칠 곳은 `Agent.tsx:456-464` 한 군데다.

**근거**: `web/.claude/skills/review-react/rules/rerender-memo.md`

#### 142. 서버 타입이 이미 보장하는 값을 다시 검사하고 바꾼다

- 축: F-불필요한 형변환
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/Diff.tsx:90`, `web/src/screens/agent/IssueList.tsx:147`,
  `IssueList.tsx:231-233`, `IssueList.tsx:247`, `IssueList.tsx:404`,
  `web/src/screens/agent/diff.ts:126`, `diff.ts:128`, (겹침) `web/src/screens/agent/Agent.tsx:139`,
  `web/src/screens/agent/view.ts:1034-1036`

**한 줄 요약**: 고치는 사람이 「서버가 다른 값을 줄 수도 있나?」를 확인하러 서버 코드를 열어 봐야 한다.  
타입상 늘 있는 값에 `?? null`, `=== true`, `String()`, `Array.isArray`, `as` 를 덧댔기 때문이다.

**지금 코드**: 다섯 줄 모두 오른쪽 주석의 타입이 이미 보장하는 것을 다시 확인한다.

```ts
const origin: DiffOrigin = { head: d.head ?? null, missing: d.missing === true };   // head: string|null, missing: boolean
ok = r.ok === true;  added = r.added === true;  text = String(r.result || …);        // ok·added: boolean, result: string
const url = String(it.webUrl || '');                                                // webUrl: string
pjv !== null && Array.isArray(pjv.projects) ? …                                     // projects: readonly ProjectListItem[]
let c = n.d.get(k) as Node;                                                         // 같은 Map 의 키
```

**무슨 일이 생기나**: 덧댄 검사는 아무 일도 하지 않는다.

1. `AgentDiff`(`server/src/api/agent.ts:238-246`)의 `head` 는 `string | null`, `missing` 은 `boolean` 이다.  
   `d.head ?? null` 과 `d.missing === true` 는 값을 바꾸지 않는다.
2. `StartIssueResult`(`server/src/api/agent.ts:278-283`)의 `ok`, `added` 는 `boolean`, `result` 는 `string` 이다.  
   `String(…)` 은 글을 다시 글로 바꾼다.
3. `ProjectList.projects`(`server/src/api/settings.ts:49-52`)는 빠질 수 없는 배열이다.
4. `diff.ts:126` 의 `k` 는 바로 위 `n.d.keys()` 에서 꺼낸 키라 `n.d.get(k)` 는 늘 값이 있다.

이미 갈라진 곳이 있다.  
`diffHeadView` 는 `Partial<Pick<AgentDiff, …>>` 로 받아 다시 `=== true` 를 쓴다(`view.ts:1034-1035`).  
시험도 `diffHeadView({}, pr())` 를 「두 칸이 없는 응답」이라며 확인한다(`web/test/agent.test.ts:990`).  
서버가 보낼 수 없는 모양을 시험이 약속으로 굳혀, 방어를 지우려면 시험부터 고쳐야 한다.  
사용자가 겪는 문제는 없다.

**왜 문제인가**: 화면과 서버가 같은 타입 파일을 쓰므로 타입이 곧 약속이다.  
약속을 믿지 않는 코드가 섞이면 진짜로 빠질 수 있는 값(`OpenIssueItem.sessionId?` 처럼 `?` 가 붙은 것)과 구별이 안 된다.

**고치는 방향**: `d.head`, `d.missing`, `r.ok`, `r.added`, `r.result`, `it.webUrl`, `pjv.projects` 를 그대로 쓴다.  
`diffHeadView` 는 `Pick<AgentDiff, 'head' | 'missing'>` 로 받고, `agent.test.ts:990` 의 `{}` 시험을 지운다.  
`diffTree` 는 `[...n.d.entries()].sort(([a], [b]) => …)` 로 돌면 `as` 가 빠진다.

**근거**: `server/src/api/agent.ts:238-283`, `server/src/api/settings.ts:49-52`

#### 143. 저장소의 `private` 가 화면에서 `isPrivate` 로 이름이 바뀐다

- 축: F-경계에서 이름 바뀜
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/IssueList.tsx:382`, (겹침) `web/src/screens/agent/view.ts:1137`,
  `view.ts:1145`, `view.ts:1149`

**한 줄 요약**: 「비공개 배지가 왜 안 뜨나」를 쫓는 사람이 서버의 `private` 로 검색하면 화면 코드를 놓친다.  
서버는 `private` 로 주는데 화면 중간에서 `isPrivate` 로 이름을 바꾸기 때문이다.

**지금 코드**: 첫 줄(`view.ts:1146`)에서 이름이 바뀌고, 둘째 줄(`IssueList.tsx:382`)이 바뀐 이름을 쓴다.

```tsx
return { path: p, target: true, mine: r !== undefined, isPrivate: !!r?.private, archived: !!r?.archived };
...
{e.isPrivate ? <span className="badge gray">비공개</span> : null}
```

**무슨 일이 생기나**: 이 값은 GitHub 에서 화면까지 오며 이름이 세 번 바뀐다.

1. 서버가 GitHub 응답의 `private` 를 `isPrivate` 로 바꾼다(`server/src/issue/github-client.ts:873`).
2. 서버가 API 로 내보낼 때 다시 `private` 로 바꾼다(`server/src/issue/projects.ts:440`).  
   타입은 `RepoListItem.private`(`server/src/api/settings.ts:58`)다.
3. 화면이 또 `isPrivate` 로 바꾼다(`view.ts:1146`, `view.ts:1150`).

`private` 로 검색하면 2번에서 끊긴다.  
`isPrivate` 로 검색하면 서버 안쪽과 화면이 섞여 나온다.  
`!!` 도 `boolean` 을 다시 `boolean` 으로 바꾼다.  
사용자가 겪는 문제는 없다.

**왜 문제인가**: 값이 경계를 지나도 이름이 같아야 따라가기 쉽다.  
같은 객체의 `archived` 는 이름을 그대로 둔다.

**고치는 방향**: `RepoEntry` 에 `Pick<RepoListItem, 'private' | 'archived'>` 를 쓰고 `private: r?.private ?? false` 로 둔다.  
고칠 곳은 `view.ts` 세 줄(`:1137`, `:1146`, `:1150`)과 `IssueList.tsx:382` 한 줄이다.

**근거**: `server/src/api/settings.ts:55-64`

#### 144. 「이 diff 가 어느 세션 것인가」를 열쇠 글자를 잘라 확인한다

- 축: F-경계에서 모양 바뀜
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 2
- 위치: `web/src/screens/agent/Diff.tsx:63`, `Diff.tsx:126`

**한 줄 요약**: 다음에 누가 열쇠 글자의 모양을 바꾸면 Diff 탭이 조용히 고장 난다.  
세션 번호를 `"12:시각:head"` 글자에 넣었다가 `startsWith("12:")` 로 다시 꺼내 비교하기 때문이다.

**지금 코드**: 63줄이 열쇠를 만들고, 126줄이 그 글자의 앞부분을 잘라 세션을 확인한다.

```tsx
const key = `${sessionId}:${version}:${headSha ?? ''}`;
...
if (st === null || !st.key.startsWith(`${sessionId}:`)) {
```

**무슨 일이 생기나**: 126줄은 탭을 가린 동안 세션을 바꿨을 때 옛 세션의 diff 를 그리지 않으려고 있다(`Diff.tsx:125` 주석).

1. 누가 63줄의 열쇠를 head 가 앞에 오도록(`${headSha}:${sessionId}:${version}`) 바꾼다.
2. 126줄의 `startsWith` 는 늘 거짓이 된다.
3. 앞의 `!` 때문에 `DiffPane` 은 늘 빈 `<div id="diff" />` 를 그린다.  
   세션 12번의 Diff 탭을 열어도 diff 가 나오지 않는다.
4. 컴파일러는 알려 주지 않는다.

지금 열쇠 모양에서는 바르게 돈다.

**왜 문제인가**: 숫자 하나를 글자에 섞었다가 글자 비교로 꺼내면, 넣는 쪽과 꺼내는 쪽이 같은 규칙을 따로 안다.  
열쇠 모양은 63줄만, 꺼내는 규칙은 126줄만 알고, 둘을 묶는 타입은 없다.

**고치는 방향**: state 에 `sessionId` 칸을 따로 두고 `st.sessionId !== sessionId` 로 비교한다.  
`DiffState` 의 네 모양(`Diff.tsx:41-45`)에 칸 하나를 더하고 126줄을 바꾸면 된다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/coupling/SKILL.md`

#### 145. 타입이 이미 보장하는 값을 다시 검사하고 바꾼다

- 축: F-불필요한 형변환
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:913-959`, `:331`, `:632-634`, `:1103`, `:1146`, `:1150`,
  `:1174`

**한 줄 요약**: 서버가 검사를 바꿀 때 고치는 사람은 서버와 화면 중 어느 쪽 검사를 믿을지 알 수 없다.  
서버가 이미 모양을 맞춰 보내는 값을 화면이 또 거르고 글자로 바꾸기 때문이다.

**지금 코드**: 앞의 다섯 줄은 `reviewsView`(`view.ts:913-959`)이고, 나머지는 주석에 적은 줄이다.

```ts
.filter((r): r is PrReviewView => r !== null && typeof r === 'object')
.sort((a, b) => (b.round ?? 0) - (a.round ?? 0) || (b.id ?? 0) - (a.id ?? 0))
const raw = Array.isArray(r.findings) ? r.findings.filter((f) => f !== null && typeof f === 'object') : [];
where: `${str(f.file) || '(파일 없음)'}${typeof f.line === 'number' ? `:${f.line}` : ''}`,
engine: `${ENGINE_NAME[r.engine] ?? str(r.engine)} · ${str(r.level)}`,
let n = reviews.reduce((a, r) => Math.max(a, Number.isInteger(r.round) ? r.round : 0), 0);   // :331
summary: d?.ev.detail ? String(d.ev.detail) … // :1103 — detail 은 string | null
isPrivate: !!r?.private, archived: !!r?.archived   // :1146, :1150 — boolean
const target = d.target ?? e.target;              // :1174 — d.target 은 boolean, null 이 아니다
return CI_STATE.failure ?? null;                  // :632-634
```

**무슨 일이 생기나**: 동작은 같고, 사용자가 겪는 문제는 없다.  
대신 같은 일을 두 곳이 맡는다.

1. 서버 `findingsOf`(`server/src/issue/review-store.ts:111-142`)는 모양이 어긋난 지적을 버린다.  
   `file`, `summary` 가 글이 아니거나 `severity`, `source` 가 정해진 값이 아니면 뺀다.
2. 서버 `reviewView`(`review-store.ts:145-160`)는 `engine`, `verdict` 를 정해진 값으로 맞춘다.
3. 그런데 화면 `reviewsView` 의 주석(`view.ts:911`)도 「모양이 다른 값(옛 행·깨진 JSON)은 빈 값으로 읽는다」고 적는다.

`d.target ?? e.target` 의 오른쪽은 결코 쓰이지 않는다.  
`IssueListOk.target` 은 `boolean` 이라 `null` 이 되지 않는다(`server/src/api/agent.ts:263-275`).

**왜 문제인가**: 같은 방어가 서버와 화면에 두 번 있으면, 서버가 검사를 바꿀 때 화면 쪽을 믿을지 말지 알 수 없다.  
`CI_STATE.failure ?? null` 은 표를 `Record<string, …>` 로 선언해(`view.ts:569`) 생긴 것이다.

**고치는 방향**: 응답 타입을 믿고 방어를 지운다(`reviewsView` 는 정렬과 표시 글 만들기만 남는다).  
`CI_STATE` 는 키를 아는 객체(`as const satisfies …`)로 선언해 `CI_STATE.failure` 가 곧바로 값이 되게 한다.  
`d.target ?? e.target` 은 의도가 「화면이 아는 값으로 덮기」라면 `d.target || e.target` 처럼 뜻을 드러낸다.

**근거**: `server/src/issue/review-store.ts:108-160`, `server/src/api/settings.ts:55-64`,
`server/src/api/agent.ts:263-275`

#### 146. 같은 값이 경계를 지나며 이름이 바뀐다(RESEARCH_EVENT_BASE -> ISSUE_EVENT_MAX)

- 축: F-경계에서 이름이 바뀜
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 표시 계산
- 위치: `web/src/screens/agent/view.ts:62`

**한 줄 요약**: 이벤트 id 경계를 바꾸는 사람이 화면 한쪽을 놓치기 쉽다.  
서버의 「질의 이벤트 id 시작값」을 화면이 「이슈 이벤트 id 상한」이라는 새 이름으로 다시 내보내기 때문이다.

**지금 코드**: 62줄이 이름만 바꾼 별칭을 만든다.

```ts
/** 이슈 세션 이벤트의 세션 id 는 이보다 작다(리서치·플랫폼 관리·작업 공간은 10억 이상) */
export const ISSUE_EVENT_MAX = RESEARCH_EVENT_BASE;
```

**무슨 일이 생기나**: 같은 값 `1_000_000_000` 이 이미 세 이름으로 불린다.

1. `server/src/api/research.ts:8` 의 `RESEARCH_EVENT_BASE`
2. `server/src/research/job.ts:25` 의 `EVENT_BASE`
3. `web/src/screens/agent/view.ts:62` 의 `ISSUE_EVENT_MAX`

서버의 `EVENT_BASE` 는 다른 파일에서 다른 값이기도 하다(`maintain/maintain.ts:17` 은 20억, `workspace/workspace.ts:29` 는 30억).  
화면도 「이슈 이벤트인가」를 두 곳에서 다르게 쓴다.  
`Agent.tsx:350` 은 `e.sessionId >= ISSUE_EVENT_MAX`, `Research.tsx:233` 은 `e.sessionId < RESEARCH_EVENT_BASE` 다.  
서버에서 `RESEARCH_EVENT_BASE` 를 검색하면 `Agent.tsx` 의 쓰임은 나오지 않는다.  
서버가 이슈와 질의 사이에 새 id 공간을 두면 `ISSUE_EVENT_MAX = RESEARCH_EVENT_BASE` 는 틀린 값이 된다.  
그런데 이름만 보면 맞아 보여 놓치기 쉽다.

**왜 문제인가**: 같은 값에 이름이 둘이면 검색과 변경 추적이 갈린다.

**고치는 방향**: 이 이름이 필요하면 `server/src/api/` 에 `ISSUE_EVENT_MAX` 를 정의해 서버와 화면이 함께 쓴다.  
아니면 화면도 `RESEARCH_EVENT_BASE` 를 그대로 쓴다.

**근거**: `server/src/api/research.ts`(`RESEARCH_EVENT_BASE`), `server/src/research/job.ts:25`(서버도
`EVENT_BASE` 로 또 바꿔 부른다)

#### 147. 서버 타입상 늘 배열인 `projects` 를 다시 배열인지 확인한다

- 축: F-불필요한 검사
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:354`

**한 줄 요약**: 읽는 사람이 서버가 배열이 아닌 것을 줄 때가 있는지 서버를 뒤지게 된다.  
`ProjectList.projects` 는 타입상 늘 배열이라 `Array.isArray(d?.projects)` 는 아무것도 거르지 않는다.

**지금 코드**: 둘째 줄의 `d?.` 와 `Array.isArray` 가 문제다.

```tsx
const d = await api.projects.list();
if (seq === projSeq.current && Array.isArray(d?.projects)) {
```

**무슨 일이 생기나**: `server/src/api/settings.ts:49-52` 는 `projects: readonly ProjectListItem[]` 이다.  
`api.projects.list()` 는 `getJson` 으로 불러(`web/src/lib/api.ts:257`) 실패 응답은 예외가 되므로 `d` 도 null 이 아니다.  
같은 검사가 다른 영역에도 있다: `web/src/screens/research/ask-state.ts:121`,
`web/src/screens/agent/Agent.tsx:136`, `web/src/screens/agent/IssueList.tsx:147`, `:247`,
`web/src/screens/settings/RepoDialog.tsx:63`, `web/src/screens/settings/ProjectsCard.tsx:30`.  
일곱 곳이 같은 의심을 따로 베껴, 서버 타입을 바꿀 때 어느 곳을 믿을지 흐려진다.  
사용자가 겪는 문제는 없다.

**왜 문제인가**: 타입이 보장하는 것을 다시 검사하면 경계의 약속이 흐려진다.

**고치는 방향**: `if (seq === projSeq.current) setProjects(d.projects.map((p) => p.path));` 로 줄인다.  
응답 모양을 정말 믿지 못한다면 `api.ts` 한 곳에서 검사한다.

**근거**: `server/src/api/settings.ts:49-52`

#### 148. 별도 창 신호의 보기 종류를 `as` 로 우긴다

- 축: F-불필요한 형변환
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/view.ts:416`, `:429`

**한 줄 요약**: 다음에 누가 새 보기 종류를 더하면 별도 창이 그 보기를 조용히 무시한다.  
목록을 `string[]` 으로 적어 둔 탓에, 확인을 하고도 `as ViewMode` 로 타입을 다시 우기기 때문이다.

**지금 코드**: 첫 줄(`view.ts:416`)의 목록이 `string[]` 이고, 셋째 줄(`view.ts:429`)이 `as ViewMode` 로 우긴다.

```ts
const MODES: readonly string[] = ['source', 'preview', 'diff', 'turn'];
...
mode: typeof d.mode === 'string' && MODES.includes(d.mode) ? (d.mode as ViewMode) : null,
```

**무슨 일이 생기나**:

1. 누가 `ViewMode`(`view.ts:182`)에 `'blame'` 을 더한다.  
   230여 줄 아래 `MODES`(`view.ts:416`)에는 더하지 않는다.
2. 컴파일러는 아무 말도 하지 않는다.
3. 사용자가 대화 창에서 파일을 `'blame'` 보기로 별도 창에 연다.
4. 별도 창(`Pop.tsx:105-113`)은 `readPopOpen` 이 `mode` 를 `null` 로 돌려줘, 그 파일을 기본 보기로 연다.

지금은 두 목록이 같아 문제가 없다.

**왜 문제인가**: `as` 는 타입 검사를 끄는 표시다.  
목록과 타입이 따로 적혀 있어 둘이 어긋나도 알 수 없다.

**고치는 방향**: 목록에서 타입을 만들고, 타입 가드 하나로 확인한다.  
그러면 목록 한 곳만 고치면 되고, `as` 가 빠진다.

```ts
export const VIEW_MODES = ['source', 'preview', 'diff', 'turn'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];
const isViewMode = (x: unknown): x is ViewMode => VIEW_MODES.some((m) => m === x);
```

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 149. 결과가 같은 삼항식이 있다

- 축: F-불필요한 로직
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/view.ts:494`

**한 줄 요약**: 읽는 사람이 무언가 걸러 내는 조건이 있나 하고 멈춘다.  
`hashW` 가 null 이면 null, 아니면 `hashW` 라서 결국 `hashW` 그대로이기 때문이다.

**지금 코드**: 이 한 줄이다.

```ts
const missing = hashW !== null ? hashW : null;
```

**무슨 일이 생기나**: `pickWorkspace`(`view.ts:489-500`)는 주소의 작업 공간 id(`hashW`)가 목록에 없으면 `missing` 으로 돌려준다.  
494줄의 삼항식은 두 갈래 모두 `hashW` 와 같은 값을 낸다.  
동작은 같고, 사용자가 겪는 문제는 없다.

**왜 문제인가**: 하는 일이 없는 조건은 읽는 사람에게 없는 의미를 찾게 한다.

**고치는 방향**: `const missing = hashW;` 로 쓴다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/readability/SKILL.md`

#### 150. 백엔드 타입이 비지 않는다고 한 값을 또 `?? []`/`|| 0` 으로 막는다

- 축: F-불필요한 로직
- 심각도: Suggestion
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:115`, `:143`, `:180`, `:206`,
  `web/src/screens/research/Lists.tsx:114`, `:144`, `web/src/screens/research/ask-state.ts:121`,
  `:130`, `web/src/screens/research/view.ts:94-95`, `:164`, `:243-246`

**한 줄 요약**: 같은 응답을 어떤 곳은 믿고 어떤 곳은 의심해, 읽는 사람이 서버가 값을 빼고 보낼 때가 있는지 찾아 헤맨다.  
`threads`, `routines`, `branches`, `question`, 토큰 수는 서버 타입에서 늘 있는데 화면이 한 번 더 확인하기 때문이다.

**지금 코드**: 오른쪽 주석의 서버 타입은 모두 늘 있는 값이다.

```tsx
const threads = d.threads ?? [];                          // ResearchOverview.threads: readonly ResearchThreadRow[]
setRoutines((await api.routines.list()).routines ?? []);  // RoutineList.routines: readonly RoutineView[]
if (seq !== refreshSeq.current || !Array.isArray(d?.projects)) {   // ResearchOptions.projects: readonly string[]
const next = { ...prev, projects: d.projects, enabled: typeof d.enabled === 'boolean' ? d.enabled : prev.enabled };
{ defaultBranch: d.defaultBranch, branches: d.branches ?? [], ... }  // ResearchBranches.branches: readonly string[]
tokIn: items.reduce((a, j) => a + (j.inputTokens || 0), 0),         // inputTokens: number
onClick={() => onOpenJob(r.lastJobId ?? 0)}               // 바로 위에서 null 이 아님을 확인했다
```

**무슨 일이 생기나**: 같은 응답을 다루는 방식이 이미 갈라졌다.

1. 처음 읽기 `loadOptions`(`ask-state.ts:101-110`)는 `api.research.options()` 응답을 검사 없이 `applyOptions(o)` 에 넘긴다.
2. 다시 읽기 `refreshProjects`(`ask-state.ts:113`)는 같은 응답을 `Array.isArray(d?.projects)` 와
   `typeof d.enabled === 'boolean'` 으로 의심한다(`:121`, `:130`).
3. 읽는 사람은 둘 중 어느 쪽이 맞는지 서버 코드를 찾아야 안다.

`Lists.tsx:113` 은 `r.lastJobId !== null` 을 확인하고, 바로 다음 줄에서 `r.lastJobId ?? 0` 을 쓴다.  
`?? 0` 은 0번 질의를 열라는 뜻이 되어, 만약 닿으면 틀린 동작을 숨긴다.  
지금 사용자가 겪는 문제는 없다.

**왜 문제인가**: 타입 정본은 `server/src/api/*.ts` 이고 서버 라우트가 `satisfies` 로 따른다
(`.claude/rules/web.md` 「서버와 함께 쓰는 API 타입」).  
타입이 보장하는 것을 다시 막는 코드는 불필요한 로직이다.  
저장소 값처럼 믿을 수 없는 입력에만 모양 확인을 둔다.

**고치는 방향**: 위 `?? []`/`|| 0`/`Array.isArray`/`typeof` 를 지운다.  
`Lists.tsx:114` 는 값을 변수로 먼저 좁힌다(`const last = r.lastJobId; last !== null ? … onOpenJob(last)`).

**근거**: `server/src/api/lists.ts:30-65`, `server/src/api/research.ts:10-33`, `:35-79`

#### 151. 「플랫폼 관리·작업 공간 이벤트」 경계를 `2 * RESEARCH_EVENT_BASE` 로 짐작한다

- 축: F-백엔드와 다른 정의
- 심각도: Suggestion
- 확신: 높음
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:233`, `:251`

**한 줄 요약**: 서버가 이벤트 id 공간을 바꾸면 리서치 화면이 다른 기능의 이벤트를 리서치로 보고 목록을 쓸데없이 다시 읽는다.  
이벤트 id 공간의 경계를 서버 상수 대신 산수로 맞추기 때문이다.

**지금 코드**: 첫 줄의 `2 * RESEARCH_EVENT_BASE` 가 서버 값을 짐작한 것이다.

```tsx
} else if (e.kind === 'STATE' && e.sessionId < 2 * RESEARCH_EVENT_BASE) {
  // 다른 리서치의 변화만(플랫폼 관리·작업 공간은 20억 이상)
```

**무슨 일이 생기나**: 서버는 이벤트 id 공간을 이렇게 나눈다.

- 질의: `RESEARCH_EVENT_BASE = 1_000_000_000`(`server/src/api/research.ts:8`)
- 플랫폼 관리: `EVENT_BASE = 2_000_000_000`(`server/src/maintain/maintain.ts:17`)
- 작업 공간: `EVENT_BASE = 3_000_000_000`(`server/src/workspace/workspace.ts:29`)

화면이 함께 쓰는 것은 첫째뿐이고, 둘째는 `2 * RESEARCH_EVENT_BASE` 로 짐작한다.  
지금은 "10억의 2배"와 우연히 같다.

1. 서버가 새 id 공간을 10억과 20억 사이에 두거나, 리서치 공간을 넓혀 플랫폼 관리를 다른 값으로 옮긴다.
2. 그 공간의 `STATE` 이벤트가 `Research.tsx:251` 조건을 통과한다.
3. 리서치 화면이 그 이벤트마다 `RELOAD_DELAY_MS` 뒤 `loadOverview()` 로 목록을 다시 읽는다(`Research.tsx:253`).

타입 검사도 시험도 잡지 않는다.

**왜 문제인가**: 서버와 화면이 함께 쓰는 값은 `server/src/api/` 한 곳에 둔다는 저장소 규칙이 있다.  
그런데 이 경계는 `RESEARCH_EVENT_BASE` 하나만 공유되고 나머지는 화면이 짐작한다.

**고치는 방향**: `server/src/api/common.ts` 에 이벤트 공간을 판정하는 함수(`eventSpace(sessionId)`)나 상수들을 두고
서버/화면이 함께 쓴다.  
그러면 `maintain.ts:17`, `workspace.ts:29` 와 화면의 짐작이 한 곳으로 모인다.

**근거**: `.claude/rules/web.md` 「서버와 함께 쓰는 API 타입」

#### 152. 타입이 이미 보장하는 값을 넓혔다가 다시 검사하거나, 생길 수 없는 경우를 대비한다

- 축: F-불필요한 형변환/로직
- 심각도: Suggestion
- 확신: 높음
- 영역: 홈, 메신저, 설정 1
- 위치: `web/src/screens/home/Home.tsx:67`, `web/src/screens/home/Home.tsx:74`,
  `web/src/screens/home/IssueCard.tsx:70`, `web/src/screens/home/IssueCard.tsx:108`,
  `web/src/screens/home/view.ts:57`, `web/src/screens/home/view.ts:80`

**한 줄 요약**: 읽는 사람이 「서버가 사용량을 다른 모양으로 줄 때가 있나?」, 「동시 처리 수가 0 일 수 있나?」를 찾아 헤맨다.  
`UsageSummary` 로 받은 값을 일부러 「모르는 값」으로 바꿨다가 다시 검사하고,
1 이상이 보장된 숫자에 `|| 1` 을 붙이기 때문이다.

**지금 코드**: 주석에 각 줄이 왜 필요 없는지 적었다.

```tsx
// Home.tsx:67, 74 — api.usage() 는 이미 Promise<UsageSummary>
quiet<unknown>(() => api.usage()),
setRest({ research, usage: isUsageSummary(usage) ? usage : null, ... });
// IssueCard.tsx:70 — result 는 string 이라 || '' 가 필요 없다
toast(((await api.issues.command(t)).result || '').split('\n')[0] ?? '');
// view.ts:80, 57 / IssueCard.tsx:108
small: ` / ${ov?.concurrency || 1}`,
`동시 ${slots}/${ov.concurrency || slots || 1}건`
```

**무슨 일이 생기나**: 지금 사용자가 겪는 문제는 없다.  
서버는 `clampConcurrency`(`server/src/config/issue.ts:106-108`)로 늘 1 이상을 준다(0 이하면 1, 8 넘으면 8).  
그런데 같은 값의 대체 규칙이 이미 두 가지로 갈라졌다.

1. 숫자 칸(`view.ts:80`, `IssueCard.tsx:108`)은 `|| 1` 이다.
2. 안내 글(`view.ts:57`)은 `|| slots || 1` 이다.
3. 만약 0 이 오고 3건이 돌고 있다면, 홈 카드는 `3 / 1` 을, 안내 글은 `동시 3/3건` 을 보인다.

`api.usage()` 는 이미 `Promise<UsageSummary>` 다(`web/src/lib/api.ts:109`).  
`quiet<unknown>` 이 이 타입을 일부러 버린다.  
`isUsageSummary` 는 상단바가 sessionStorage(`da-usage`)에서 꺼낸 값(`ui/TopBar.tsx:130`)을 검사하려고 만든 것이다
(`ui/views.ts:8-11` 주석).  
서버 응답에 쓸 이유가 없다.

**왜 문제인가**: 타입과 다른 가정을 코드에 넣으면 타입이 주는 정보를 믿을 수 없게 된다.  
일어날 수 없는 분기는 읽는 비용만 늘린다.

**고치는 방향**: `quiet(() => api.usage())` 로 받아 그대로 넣는다.  
`|| ''`, `|| 1`, `|| slots || 1` 을 지우고 `ov.concurrency` 를 쓴다.  
상단바도 서버 응답에 같은 검사를 한다(`ui/TopBar.tsx:135`).  
함께 정리하면 `isUsageSummary` 는 저장 값 읽기(`:130`)에만 남는다.

**근거**: `server/src/api/usage.ts:68-82`, `server/src/api/agent.ts:144-170`,
`server/src/config/issue.ts:106-108`

#### 153. 백엔드 타입이 보장하는 값을 다시 검사하는 방어 코드가 많다

- 축: F-불필요한 형변환
- 심각도: Suggestion
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/RepoDialog.tsx:63`, `:68`, `:73`, `:76`, `:134-139`, `:158`,
  `web/src/screens/settings/ProjectsCard.tsx:30`, `web/src/screens/settings/ProjectSettings.tsx:57`,
  `:90`, `web/src/screens/settings/SystemCard.tsx:282`, `web/src/screens/settings/PortsCard.tsx:37`

**한 줄 요약**: 늘 있는 값은 몇 겹으로 다시 확인하면서, 정작 확인이 필요한 `unknown` 값은 검사 없이 지나간다.  
`server/src/api/settings.ts` 타입이 늘 있다고 적은 값을 `Array.isArray`, `typeof`, `?.`, `=== true` 로 다시 확인하고,
반대로 `unknown` 값은 확인 없이 `as` 로 바꾸기 때문이다.

**지금 코드**: 마지막 줄은 확인이 빠졌고, 나머지 줄은 타입이 이미 보장하는 것을 다시 확인한다.

```tsx
repos = Array.isArray(rr.value.repos) ? rr.value.repos.filter((r) => typeof r?.path === 'string') : [];
current = pj.projects.map((p) => p.path).filter((p): p is string => typeof p === 'string');
const rej = Array.isArray(r.rejected) ? r.rejected : [];
const sum = typeof r.result === 'string' && r.result ? r.result : ...;
if (my !== seq.current || !Array.isArray(d.projects)) {      // ProjectsCard
setAmDeploy(v.autoMergeDeploy === true);                      // boolean 인데 === true
toast(r.result + (r.errors?.length ? ...                      // errors 는 필수 배열
return ago(v as string | number);                             // unknown 을 확인 없이 형변환
```

**무슨 일이 생기나**: 읽는 사람은 「서버가 정말 이 값을 빼먹을 때가 있나」를 확인하러 서버 코드를 뒤진다.  
예로 `RepoDialog.tsx:68` 은 `p.path` 가 글인지 거르지만, `ProjectListItem` 의 두 모양 모두 `path: string` 이다
(`server/src/api/settings.ts:44-46`).  
타입에 없는 경우를 처리하는 줄이 늘어 진짜 분기가 묻힌다.

반대 방향의 `PortsCard` 는 이렇다.

1. 연동 카드의 부가 정보 `details` 는 `Record<string, unknown>` 이다(`server/src/api/platform.ts:12`).
2. 지금 서버는 `lastOkAt` 을 ISO 시각 글로만 넣는다(`server/src/platform/port-health.ts:50-51`).
3. 서버가 이 칸에 `null` 이나 객체를 넣도록 바뀐다.
4. `detailValue` 는 `as` 로 글이나 숫자라 믿고 `ago` 에 넘기고, `ago` 는 읽지 못한 시각에 `''` 를 돌려준다
   (`web/src/lib/format.ts:5-11`, `:26-30`).
5. 「마지막 성공」 칸이 오류 없이 빈 채로 나와, 서버가 바뀐 것을 아무도 모른다.

**왜 문제인가**: 서버와 화면은 `server/src/api/*.ts` 타입을 함께 쓰고 서버 라우트가 `satisfies` 로 지킨다
(`web/src/lib/api.ts:37`).  
경계 타입을 믿지 않으면 같은 검증이 여러 곳에 흩어진다.  
옛 서버나 시험용 가짜 응답을 받아야 한다면 `api.ts` 한 곳에서 걸러야 한다.

**고치는 방향**: 위 검사들을 지우고 타입대로 쓴다.  
꼭 필요하면 `api.ts` 에서 응답을 한 번 검증한다.  
`detailValue` 는 `typeof v === 'string' || typeof v === 'number' ? ago(v) : ''` 로 확인한 뒤 쓴다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 154. 프로젝트 설정 저장 값의 타입을 두 곳에 따로 적고, 병합 방식을 아무 글로 넓혔다

- 축: F-백엔드와 다른 타입
- 심각도: Suggestion
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/ProjectSettings.tsx:10-16`, `:32`, `:147` (같은 타입:
  `web/src/lib/api.ts:247-253`)

**한 줄 요약**: 병합 방식에 오타가 들어가도 컴파일러가 못 잡고, 사용자가 「저장」을 누른 뒤에야 서버 거부로 드러난다.  
`Values` 타입이 `api.ts` 의 저장 인자와 똑같이 두 벌 있고,
병합 방식은 서버의 `'merge' | 'squash' | 'rebase' | null` 대신 아무 `string` 이기 때문이다.

**지금 코드**: `mergeMethod?: string` 과 타입 없는 `useState('auto')` 가 문제다.

```tsx
type Values = {
  readonly devBranch?: string;
  readonly deployBranch?: string;
  readonly verifyCommand?: string;
  readonly mergeMethod?: string;
  readonly autoMergeDeploy?: boolean;
};
const [merge, setMerge] = useState('auto');
```

**무슨 일이 생기나**:

1. 누가 병합 방식 선택지(`ProjectSettings.tsx:147` 아래)를 고치다 `<option value="squsah">` 로 적는다.
2. `merge` state 가 `string` 이라 컴파일러는 아무 말도 하지 않는다.
3. 사용자가 그 선택지를 고르고 「저장」을 누른다.
4. 서버가 「병합 방식은 auto·merge·squash·rebase 중 하나입니다.」로 거부한다(`server/src/issue/projects.ts:766`).

저장 항목을 하나 더하면 `ProjectSettings.tsx:10-16` 과 `api.ts:247-253` 두 곳을 고쳐야 한다.  
서버 쪽은 이미 병합 방식 목록을 `ProjectSettingsView['mergeMethod']` 에 `satisfies` 로 맞춘다
(`server/src/issue/project-settings.ts:21`).  
화면만 이 연결이 끊겨 있다.

**왜 문제인가**: 경계를 지나며 타입이 넓어지면 컴파일러가 대신 확인해 주던 것을 잃는다.

**고치는 방향**: `api.ts` 에서 `ProjectSettingsSave` 타입을 내보내 여기서 가져다 쓴다.  
병합 방식은 `type MergeChoice = NonNullable<ProjectSettingsView['mergeMethod']> | 'auto'` 로 두고
`useState<MergeChoice>` 로 든다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 155. 하는 일이 없는 함수와 중복 제거 코드

- 축: F-불필요한 로직
- 심각도: Suggestion
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/SkillsCard.tsx:48-50`, `:92`, `:234`

**한 줄 요약**: 읽는 사람이 `formStages` 가 무엇을 바꾸는지 찾느라 주석과 시험을 뒤지지만, 실제로는 아무것도 바꾸지 않는다.  
체크 상자 처리에도 일어날 수 없는 중복을 지우는 코드가 있다.

**지금 코드**: `formStages` 는 받은 배열을 복사해 돌려주기만 하고, 아래 줄의 `.filter(…indexOf…)` 는 돌 일이 없다.

```tsx
export function formStages(skill: readonly string[]): string[] {
  return [...skill];
}
...
stages: e.target.checked ? [...form.stages, k].filter((v, i, a) => a.indexOf(v) === i) : form.stages.filter((v) => v !== k)
```

**무슨 일이 생기나**: 동작은 같고, 사용자가 겪는 문제는 없다.

- `formStages` 위에는 3.6.0 전의 버그(PR #31 리뷰 U2)를 설명하는 주석이 있다(`SkillsCard.tsx:42-47`).  
  이름과 주석을 보면 무언가 바꾸는 함수로 읽힌다.
- 시험 다섯 줄(`web/test/settings.test.ts:209-214`)은 모두 「넣은 배열이 그대로 나온다」만 확인한다.
- 받는 칸 `Form.stages` 가 `readonly string[]`(`SkillsCard.tsx:58`)이라 복사도 필요 없다.
- 체크 상자의 「켬」 이벤트는 꺼진 칸에서만 온다.  
  `checked` 가 `form.stages.includes(k)`(`SkillsCard.tsx:232`)라 이미 켜진 칸을 다시 켤 수 없다.

**왜 문제인가**: 하는 일이 없는 코드는 「무언가 하는데 내가 놓쳤나」 하는 의심만 남긴다.

**고치는 방향**: `stages: x === null ? [] : x.stages` 로 쓰고 `formStages` 와 그 시험을 지운다.  
체크 상자는 `[...form.stages, k]` 만 쓴다.  
주석의 까닭(모두 끈 채 열면 리뷰 전용으로 바뀐다)은 92줄 옆 한 줄로 남긴다.

**근거**: `web/.claude/skills/frontend-fundamentals/skills/readability/SKILL.md`

#### 156. 필요 없는 대비 값과 모양 바꾸기

- 축: F-불필요한 로직
- 심각도: Suggestion
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/Maintain.tsx:42`, `:60`, `:251-252`, `web/src/ui/views.ts:52`

**한 줄 요약**: 읽는 사람이 「`s` 가 null 일 때 푸시를 누를 수 있나」, 「`remainingPct` 가 비는 경우가 있나」를 찾아보게 된다.  
일어날 수 없는 경우를 대비한 값과, 백엔드 모양을 굳이 바꾸는 변환이 있기 때문이다.

**지금 코드**: 주석에 각 줄이 왜 필요 없는지 적었다.

```tsx
readonly running: MaintainThread['running'] | null;   // 백엔드는 「없음」을 undefined 로 준다
... running: d.running ?? null
...
const st = s ?? { branch: '', ahead: 0, unpushed: [] };  // 푸시 버튼은 s !== null 일 때만 보인다(:418)
...
const rem = Math.max(0, Math.min(100, bu.remainingPct ?? 100));  // remainingPct 는 number(null 아님)
```

**무슨 일이 생기나**: 동작은 같고, 사용자가 겪는 문제는 없다.

- 푸시 버튼은 `s !== null` 일 때만 그린다(`Maintain.tsx:418`).  
  그런데 `push` 는 `s` 가 없을 때 쓸 빈 값을 따로 만든다(`Maintain.tsx:251`).
- `UsageBudget.remainingPct` 는 `number` 다(`server/src/api/usage.ts:56-63`).  
  `?? 100` 은 닿지 않는다.
- 백엔드는 실행 중이 아니면 `running` 칸 자체를 빼고 보낸다(`server/src/api/maintain.ts:62-63`).  
  화면은 이것을 `null` 로 바꿔(`Maintain.tsx:60`) 같은 「없음」이 `undefined` 와 `null` 두 표기가 된다.  
  `TurnView` 의 prop 타입(`Maintain.tsx:463`)도 이 `| null` 을 따라 넓어졌다.

**왜 문제인가**: 백엔드 타입(`server/src/api/maintain.ts`, `usage.ts`)이 이미 정한 모양을 경계에서 바꾸거나 없는 경우를 대비하면,
타입 검사가 알려 줄 수 있는 변화를 가린다.

**고치는 방향**: `running` 은 `MaintainThread['running']` 그대로 둔다.  
푸시는 `s` 를 인자로 받는 함수로 만들어 대비 값을 지운다.  
`?? 100` 을 지운다.

**근거**: 백엔드 타입 대조 `server/src/api/maintain.ts:62-63`, `server/src/api/usage.ts:56-63`

#### 157. 저장소에서 꺼낸 값을 검사 없이 원하는 타입으로 믿는다

- 축: F-불필요한 형변환
- 심각도: Suggestion
- 확신: 높음
- 영역: lib
- 위치: `web/src/lib/storage.ts:37-47`, `web/src/lib/notices.ts:72`, `web/src/lib/notices.ts:83-85`,
  `web/src/ui/TopBar.tsx:66`

**한 줄 요약**: 다음 개발자가 타입을 믿고 알림 글을 다루면, 옛 판이 남긴 칸 빠진 기록 때문에 알림함이 깨질 수 있다.  
`readJson<T>` 가 검사 없이 `T` 라고 선언하고, 알림 기록은 반만 검사한 뒤 다른 곳에서 다시 의심하기 때문이다.

**지금 코드**: 72줄은 `t` 만 보고 통과시키고, 83~85줄은 `m`, `k` 를 다시 막는다.

```ts
// storage.ts:43
return JSON.parse(text) as T;
// notices.ts:72 — 시각(t)만 보고 알림 한 건이라고 선언한다
items: d.items.filter((n): n is LocalNotice => n !== null && typeof n === 'object' && typeof (n as LocalNotice).t === 'number'),
// notices.ts:83-85 — 그래 놓고 글(m)·종류(k)가 없을 수 있다고 다시 막는다
m: String(n.m ?? ''),
k: n.k ?? '',
```

**무슨 일이 생기나**: 지금은 `mergeNotices` 의 방어 코드 덕에 깨지지 않는다.

1. localStorage `da-notices` 에 옛 판이 `{"t":1700000000000}` 처럼 `m` 이 없는 기록을 남겼다.  
   이 키는 다른 탭, 창과 함께 쓴다(`notices.ts:9`).
2. `parseStore` 는 `t` 만 보고 이 기록을 `LocalNotice` 로 통과시킨다(`notices.ts:72`).
3. `LocalNotice` 타입은 `m`, `k`, `p` 가 늘 글이라고 말한다(`notices.ts:15-24`).
4. 다음 개발자가 새 함수에서 `n.m.slice(0, 50)` 처럼 타입을 믿고 쓰면, 이 기록에서 예외가 난다.

`TopBar.tsx:66` 의 `readJson<{ k?: string; text?: string }>` 도 같은 식이다.  
이미 갈라진 곳이 있다.  
`readJson` 호출부 아홉 곳 중 여덟 곳은 `unknown` 으로 받아 검사한다(`notices.ts:127` 은 타입 인자 없이 `unknown`).  
`TopBar.tsx:66` 한 곳만 원하는 타입을 바로 적는다.

**왜 문제인가**: 검사를 한 곳(경계)에서 끝내지 않으면 타입이 사실과 달라지고, 방어 코드가 여러 곳에 흩어진다.

**고치는 방향**: `readJson` 은 `unknown` 만 돌려주게 해 호출부가 반드시 검사하게 한다.  
그러면 고칠 호출부는 `TopBar.tsx:66` 한 곳이다.  
`parseStore` 는 `m`, `k`, `p` 까지 검사하거나 기본값을 채워, `mergeNotices` 의 `String(…)`, `?? ''` 를 지운다.

**근거**: 이 문서의 리뷰 지침 F 축, `web/.claude/skills/frontend-fundamentals/skills/predictability/SKILL.md`

#### 158. 탭 선택 state 를 쓰지도 않는 `Agent` 가 들고 있다

- 축: H-너무 높은 위치
- 심각도: Suggestion
- 확신: 중간
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/Agent.tsx:112`, `Agent.tsx:539-540`

**한 줄 요약**: 탭을 누를 때마다 `Agent` 전체가 다시 그려지고, 왼쪽 목록 거르기까지 다시 계산한다.  
고른 탭은 `Detail` 만 쓰는데 한 층 위의 `Agent` 에 두었기 때문이다.

**지금 코드**: 112줄의 state(바뀌면 화면을 다시 그리게 하는 값)를 `Detail` 로 넘기기만 한다.

```tsx
const [tab, setTab] = useState<Tab>('log');   // Agent.tsx:112
...
<Detail ... tab={tab} setTab={setTab} ... />
```

**무슨 일이 생기나**:

1. 사용자가 세션 상세에서 「Diff」 탭을 누른다.
2. `setTab` 이 `Agent` 의 state 를 바꿔 `Agent` 전체가 다시 그려진다.
3. 왼쪽 목록 거르기(`filterChoices`, `sessions.filter`, `Agent.tsx:467-468`)도 다시 계산한다.  
   목록 줄 `SessionItem` 은 `memo` 로 감싸 다시 그리지 않는다(`Agent.tsx:568`).

목록 거르기는 가벼운 계산이라, 사용자가 느낄 만한 지연은 확인하지 못했다.  
세션을 바꿔도 탭을 남기려는 의도(`Detail.tsx:40`)라면, `Detail` 안에 둬도 그대로 남는다.  
`Detail` 은 `key` 없이 그려져 세션이 바뀌어도 새로 만들지 않기 때문이다.  
로그 거르기(`filter`, `follow`)는 이미 `Detail` 안에 있다.

**왜 문제인가**: state 는 그 값을 쓰는 가장 가까운 곳에 둔다.  
너무 높으면 상관없는 부분까지 다시 그린다.

**고치는 방향**: `tab` state 를 `Detail` 안으로 옮기고 props 두 개를 지운다.  
한 가지는 달라진다.  
지운 세션을 주소로 열면 `data` 가 `null` 이 되어(`Agent.tsx:205`) `Detail` 이 내려가고, 다음에 그릴 때 탭이 활동 로그로 돌아간다.

**근거**: https://react.dev/learn/sharing-state-between-components, 리뷰 지침 H 축

#### 159. 숫자를 하나씩 올리는 state 를 자식에게 보내는 "명령 신호"로 쓴다

- 축: H-state 를 신호로 씀
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:144`, `:868`, `:1188`(-> `SelAsk.tsx:32`), `:897`,
  `:938`, `:1061` (-> `WorkspaceDialog.tsx:90`)

**한 줄 요약**: Esc 한 번에 1,217줄짜리 `Workspace` 화면이 통째로 다시 그려지고, 읽는 사람은 숫자 prop 의 뜻을 자식 코드를 열어야 안다.  
"물어보기 버튼 숨겨"와 "창 다시 열어"를 화면 값이 아닌 카운터/시각 숫자를 바꿔 전하기 때문이다.

**지금 코드**: `hideSel` 과 `n: Date.now()` 는 화면에 보이지 않는, 신호로만 쓰는 숫자다.

```tsx
const [hideSel, setHideSel] = useState(0);
setHideSel((n) => n + 1);                                    // Esc 마다
<SelAsk ... hideSignal={hideSel} />                          // SelAsk.tsx:32: useEffect(() => setRect(null), [hideSignal])
setDlg({ editId: w.id, n: Date.now() });                     // 같은 창을 다시 열려고 시각을 넣는다
```

**무슨 일이 생기나**:

1. 사용자가 열린 대화 상자가 없는 작업 공간에서 Esc 를 누른다(`Workspace.tsx:857`).
2. `setHideSel((n) => n + 1)`(`Workspace.tsx:868`)로 `hideSel` 이 1 올라 `Workspace` 전체가 다시 그려진다.  
   `hideSel` 값 자체는 어디에도 보이지 않는다.
3. `SelAsk` 는 effect(그린 뒤에 도는 코드)로 숫자가 바뀐 것을 알아채 `setRect(null)` 을 부른다(`SelAsk.tsx:32`).  
   물어보기 버튼이 떠 있었으면 한 번 더 그린다.

설정 창도 같은 식이다.  
`dlg` 는 한 번 열면 `null` 로 돌아가지 않고, 세 곳(`:897`, `:938`, `:1061`)이 `n: Date.now()` 를 넣어 「다시 열어」를 전한다.  
자식은 `open` 이 바뀔 때마다 창을 연다(`WorkspaceDialog.tsx:65-90`).  
자식이 "숫자가 바뀌면 숨긴다/연다"는 약속을 모르면 이 prop 의 뜻을 알 수 없다.  
사용자가 느낄 만한 지연은 확인하지 못했다.

**왜 문제인가**: state 는 화면에 보일 값을 담는 칸이다.  
일회성 명령을 값 변화로 흉내 내면 effect 사슬이 생긴다.

**고치는 방향**: `SelAsk` 의 숨김 상태를 부모가 들거나(`rect` 를 올림),
자식이 `useImperativeHandle` 로 `hide()` 를 내보내 Esc 처리기가 직접 부른다.  
설정 창은 `open` 이 `null` 에서 값으로 바뀔 때만 열고, 다시 열기는 `key` 로 새로 그린다.

**근거**:
https://react.dev/learn/you-might-not-need-an-effect#notifying-parent-components-about-state-changes
#### 160. 저장소 상한(`max`)만 불러온 결과 묶음 밖에 따로 든다

- 축: H-상태 위치
- 심각도: Suggestion
- 확신: 중간
- 영역: 설정 2
- 위치: `web/src/screens/settings/RepoDialog.tsx:41`, `:73-75`, `:95`

**한 줄 요약**: 서버가 저장 상한을 바꿔도, 목록 조회가 실패한 창은 옛 상한 50 으로 「저장」을 막는다.  
한 번의 조회 결과는 `loaded` 하나에 모으는데, 같은 응답의 `max` 만 따로 state 로 들고 처음 값 50 을 화면 코드에 따로 적었기 때문이다.

**지금 코드**: 41줄의 처음 값 50 과, 성공이고 0 이 아닐 때만 고치는 73-75줄이 문제다.

```tsx
const [loaded, setLoaded] = useState<Loaded | null>(null);
const [max, setMax] = useState(50);
...
if (rr.value.max) {
  setMax(rr.value.max);
}
```

**무슨 일이 생기나**: 서버 응답은 성공이든 실패든 `max` 를 준다(`RepoListResult`).  
값은 서버 상수 `MAX_PROJECTS = 50` 하나다(`server/src/issue/projects.ts:41`, 성공 `:447`, 실패 `:974`).  
그런데 화면은 성공일 때만 읽고, 값이 0 이면 무시한다.  
상한을 올리는 날 아래처럼 갈라진다.

1. 누가 서버의 `MAX_PROJECTS` 를 100 으로 올리고, 대상 프로젝트를 60개로 늘린다.
2. GitHub 토큰이 만료된 상태에서 설정 탭의 「GitHub에서 고르기」 창을 연다.  
   조회는 실패하고, 응답의 `max: 100` 은 버려진다.
3. 지금 대상 60개가 모두 체크된 채로 보이고, 「60개 선택 — 최대 50개까지 저장할 수 있습니다. 체크를 줄여 주세요.」가 뜬다(257줄).
4. 「저장」이 막힌다(263줄의 `over`).  
   서버는 100개까지 받는데도 화면이 막는다.

창은 닫아도 내려가지 않으므로(`ProjectsCard.tsx:147`), 한 번 성공해 받은 값은 다음에 열어 실패할 때도 그대로 쓰인다.  
지금은 서버 상한이 50 하나라 겪지 않는다.  
상한을 바꾼 뒤 조회가 실패할 때만 겪는다.

**왜 문제인가**: 같은 응답에서 나온 값은 한 묶음으로 같이 바뀌어야 서로 어긋나지 않는다.  
지금은 `max` 만 묶음 밖에 있어, 성공 응답에서만 고쳐지고 실패 응답에서는 지난 값이 남는다.  
화면 코드의 50 은 서버 상수를 손으로 베낀 값이라, 서버를 고친 사람은 이 줄을 찾기 어렵다.

**고치는 방향**: `Loaded` 에 `max` 를 넣고 `rr.status === 'fulfilled' ? rr.value.max : 50` 으로 채운다.  
`useState(50)` 을 지운다.  
고칠 곳은 이 파일의 `Loaded` 타입, `load` 함수, 121줄 셋이다.  
그러면 실패 응답의 `max` 도 쓰이고, 창을 열 때마다 그 응답의 값으로 맞춰진다.

**근거**: https://react.dev/learn/choosing-the-state-structure#group-related-state

#### 161. 「새 이슈」 창을 숫자 신호로 열어, 여는 일이 effect 안에 숨어 있다

- 축: I4-이벤트에 딸린 로직을 effect 에 둠
- 심각도: Suggestion
- 확신: 높음
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/NewIssue.tsx:34-44`, `web/src/screens/agent/Agent.tsx:118`,
  `Agent.tsx:448`

**한 줄 요약**: 「새 이슈」 창이 왜 열렸는지 찾으려면 숫자 하나를 거꾸로 따라가야 하고, 같은 화면의 「이슈 목록」 창과 여는 방식이 다르다.  
버튼이 창을 직접 열지 않고, 숫자를 올려 effect(그린 뒤에 도는 코드)가 알아채게 하기 때문이다.

**지금 코드**: 36줄이 숫자가 바뀐 것을 보고 창을 열고, 43줄이 `projects`, `projFilter` 를 읽으면서 의존성 경고를 끈다.

```tsx
useEffect(() => {
  const d = dlg.current;
  if (signal === 0 || d === null || d.open) {
    return;
  }
  setProject((cur) => (projects.includes(cur) ? cur : projects.includes(projFilter) ? projFilter : (projects[0] ?? '')));
  d.showModal();
  titleRef.current?.focus();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때만
}, [signal]);
```

**무슨 일이 생기나**: 사용자가 겪는 오동작은 없다.  
읽고 고치는 사람이 겪는다.  
같은 화면의 두 창이 이미 다른 방식으로 열린다.

1. 「이슈 목록」 버튼은 `setIlOpen(true)` 로 열고, 창이 `onClose` 로 닫혔다고 알린다(`Agent.tsx:478`, `:554`).
2. 「새 이슈」 버튼은 `openNewIssue` 가 프로젝트를 다시 읽은 뒤 `setNiOpen((n) => n + 1)` 로 숫자만 올린다(`Agent.tsx:448`).
3. 클릭 -> `setNiOpen(n + 1)` -> 다시 그리기 -> effect -> `setProject` -> 또 다시 그리기 순서로 돈다.
4. 창을 닫아도 숫자는 그대로다.  
   `NewIssueDialog` 에는 `onClose` 가 없어, 부모는 창이 열려 있는지 모른다.

「왜 창이 열렸나」를 찾으려면 숫자 `niOpen` 이 어디서 오르는지 거꾸로 따라가야 한다.  
다른 곳에 「새 이슈」 버튼을 더하는 사람은 `setNiOpen` 을 그곳까지 내려 숫자를 올려야 한다는 것을 알아야 한다.

**왜 문제인가**: "사용자가 눌렀을 때 한 번" 하는 일은 이벤트 핸들러(클릭 같은 사용자 동작을 받는 함수)에 둔다.  
state 를 신호로 effect 를 깨우면 흐름이 숨는다.  
effect 가 읽는 `projects`, `projFilter` 를 의존성에서 빼 두어서, 린트도 이 흐름을 검사하지 못한다.

**고치는 방향**: `NewIssueDialog` 가 `useImperativeHandle` 로 `open()` 을 내보내고, `openNewIssue` 가 프로젝트를 읽은 뒤
`ref.current.open()` 을 부른다.  
`open()` 안에서 프로젝트를 고르고 `showModal()` 한다.  
또는 `IssueListDialog` 처럼 `open` 불리언과 `onClose` 로 맞춘다.  
고칠 곳은 `NewIssue.tsx` 의 effect 하나와 `Agent.tsx` 의 `niOpen` 세 줄(118, 448, 562줄)이다.

**근거**: `web/.claude/skills/review-react/rules/rerender-move-effect-to-event.md`,
https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers

#### 162. 고른 프로젝트가 목록에서 빠지면 effect 로 고쳐 넣어, 한 번은 목록에 없는 값으로 그려진다

- 축: I1-파생값을 위한 중복 state
- 심각도: Suggestion
- 확신: 중간
- 영역: 에이전트 화면 1
- 위치: `web/src/screens/agent/NewIssue.tsx:48-52`

**한 줄 요약**: 다른 브라우저 탭에서 대상 프로젝트를 빼면, 열려 있던 「새 이슈」 창은 한 번 틀린 값으로 그린 뒤 다시 그린다.  
"보일 프로젝트"는 지금 목록과 고른 값으로 계산할 수 있는데, effect 로 state 를 다시 맞추기 때문이다.

**지금 코드**: 50줄이 목록이 바뀌어 다시 그린 뒤에야 고른 값을 고친다.

```tsx
useEffect(() => {
  if (dlg.current?.open) {
    setProject((cur) => (projects.includes(cur) ? cur : (projects[0] ?? '')));
  }
}, [projects]);
```

**무슨 일이 생기나**: 아래 순서로 재현한다.

1. 에이전트 탭에서 「새 이슈」 창을 열고 프로젝트 `a` 를 고른다.
2. 다른 브라우저 탭의 설정 탭에서 `a` 를 대상 프로젝트에서 뺀다.  
   그 탭이 `changed('projects')` 를 알리고, 에이전트 화면이 목록을 다시 읽는다(`Agent.tsx:323`).
3. 새 목록으로 그릴 때 `project` 는 아직 `a` 다.  
   목록에 없는 값으로 한 번 그려진다(맞는 항목이 없어 선택 상자는 첫 항목을 보인다).
4. 그 뒤 effect 가 첫 프로젝트로 바꿔 한 번 더 그린다.

같은 판단이 이미 여러 곳에 있다.  
「등록」 핸들러(58줄)도 `projects.includes(project)` 를 또 한다.  
작업 공간의 같은 일을 하는 effect(지적 164)는 조건이 다르다.  
이 창은 창이 열려 있을 때만 고치고, `RegisterIssue.tsx:53` 은 `project !== ''` 일 때만 고친다.  
같은 브라우저 탭에서 설정 탭으로 옮길 때는 겪지 않는다.  
셸이 화면을 숨기며 열린 창을 닫기 때문이다(`Shell.tsx:59-63`).

**왜 문제인가**: 다른 값으로 계산할 수 있는 값을 effect 로 맞추면 한 박자 늦고 그리기가 한 번 더 돈다.  
같은 규칙을 effect 와 핸들러에 따로 적으면, 한쪽만 고쳐 어긋나기 쉽다.

**고치는 방향**: 그리기 중에 계산한다.

```tsx
const chosen = projects.includes(project) ? project : (projects[0] ?? '');
<select value={chosen} ...>
await api.issues.create(chosen, t, body, start);
```

그러면 48-52줄의 effect 와 58줄의 따로 한 판단이 `chosen` 한 줄로 모인다.  
닫혀 있을 때 손대지 않으려고 둔 조건(47줄 주석)도 필요 없다.  
state 를 바꾸지 않기 때문이다.

**근거**: `web/.claude/skills/review-react/rules/rerender-derived-state-no-effect.md`,
https://react.dev/learn/you-might-not-need-an-effect#updating-state-based-on-props-or-state

#### 163. 화면이 가려지면 effect 로 파일 찾기/겹친 목록을 닫는다

- 축: I3-값 변화를 effect 로 state 에 맞춤
- 심각도: Suggestion
- 확신: 중간
- 영역: 작업 공간 1
- 위치: `web/src/screens/workspace/Workspace.tsx:880-885`

**한 줄 요약**: 탭을 옮기거나 브라우저 탭을 바꿀 때마다 작업 공간 화면이 두 번 그려지고, "가려지면 무엇이 닫히나"가 여러 곳에 흩어진다.  
`asleep`(화면이 가려짐)이 바뀐 그림을 그린 뒤에 effect 가 state 를 바꾸기 때문이다.

**지금 코드**: 882-883줄이 그린 뒤에 파일 찾기와 겹친 목록을 닫는다.

```tsx
useEffect(() => {
  if (asleep) {
    setFinder(null);
    setSidePop(false);
  }
}, [asleep]);
```

**무슨 일이 생기나**: 아래 순서로 재현한다.

1. 작업 공간에서 Ctrl+P 로 파일 찾기를 연다.
2. Alt+1 로 홈 탭으로 옮긴다.  
   또는 브라우저 탭을 바꾼다: `asleep` 은 문서가 숨어도 참이다(`lib/awake.tsx:30-33`).
3. 가려진 화면이 두 번 그려진다.  
   한 번은 열린 채, 한 번은 닫힌 채다.

지금은 가려져 있어 눈에 띄지 않는다.  
문제는 가려질 때 닫는 일이 이미 네 곳에 흩어져 있다는 점이다.

- 셸의 `ScreenBox` 가 모달 창을 닫는다(`Shell.tsx:59-63`).
- 셸이 선택 상자 목록을 닫는다(`Shell.tsx:74`).
- 이 effect 가 파일 찾기와 겹친 목록을 닫는다.
- `SelAsk` 가 「이 부분 물어보기」 버튼을 숨긴다(`SelAsk.tsx:35-37`).

조건도 갈라졌다.  
셸은 탭이 바뀔 때만 모달을 닫고, 이 effect 는 브라우저 탭을 바꿀 때도 파일 찾기를 닫는다.  
겹쳐 뜨는 것을 하나 더 만드는 사람은 네 곳 중 어디에 닫는 줄을 넣을지 골라야 한다.  
빠뜨리면 돌아왔을 때 그것만 열린 채 남는다.

**왜 문제인가**: 다른 값이 바뀌어 state 를 맞추는 일은 그리기 중에 하거나 원인 쪽에서 하는 것이 권장이다.  
effect 로 하면 그리기가 한 번 더 돌고, "언제 무엇이 닫히는지"를 알려면 effect 를 다 읽어야 한다.

**고치는 방향**: 그리기 중 이전 값 비교로 처리한다.

```tsx
const [prevAsleep, setPrevAsleep] = useState(asleep);
if (asleep !== prevAsleep) {
  setPrevAsleep(asleep);
  if (asleep) { setFinder(null); setSidePop(false); }
}
```

또는 셸이 화면을 숨길 때 열린 창을 닫는 것처럼(`.claude/rules/web.md:170-173`), 가려질 때 닫을 것을 셸 쪽 한 길로 모은다.  
앞의 방법은 이 effect 하나만 고친다.  
뒤의 방법은 네 곳을 한 길로 모으므로, 탭과 브라우저 탭 중 무엇에 닫을지도 한 번에 정해야 한다.

**근거**:
https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes

#### 164. 고른 프로젝트가 목록에서 빠졌을 때 effect 로 고쳐 넣는다

- 축: I1-파생값을 위한 중복 state
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/RegisterIssue.tsx:52-56`

**한 줄 요약**: 작업 공간의 「이슈로 등록」 창은 대상 프로젝트가 빠지면 한 번 틀린 값으로 그린 뒤 다시 그린다.  
"목록에 있으면 고른 것, 없으면 첫 것"은 그릴 때 계산하면 되는데, effect 로 state 를 한 번 더 바꾸기 때문이다.

**지금 코드**: 53-54줄이 그린 뒤에 고른 값을 고친다.

```tsx
useEffect(() => {
  if (project !== '' && !projects.includes(project)) {
    setProject(projects[0] ?? '');
  }
}, [projects, project]);
```

**무슨 일이 생기나**: 아래 순서로 재현한다.

1. 작업 공간 답변의 「이슈로 등록」을 눌러 창을 연다.  
   첫 프로젝트 `a` 가 골라진다(42줄).
2. 다른 브라우저 탭의 설정 탭에서 `a` 를 뺀다.  
   작업 공간 화면이 목록을 다시 읽는다(`Workspace.tsx:400`).
3. 창은 먼저 빠진 `a` 로 한 번 그려진다(선택 상자는 맞는 항목이 없어 첫 항목을 보인다).
4. effect 가 돈 뒤 첫 프로젝트로 다시 그려진다.  
   동작은 결국 맞다.

`project !== ''` 조건 때문에 고쳐지지 않는 경우도 있다.  
목록이 비면 `project` 는 `''` 가 되고, 그 뒤 프로젝트가 다시 들어와도 effect 는 건너뛴다.  
그 상태로 「등록」을 누르면 「대상 프로젝트를 골라 주세요.」가 뜬다(68-69줄).  
같은 규칙을 지키는 「새 이슈」 창의 effect(지적 162)는 이 조건 대신 창이 열려 있는지를 본다.  
두 창이 같은 규칙을 다른 조건으로 따로 지키고 있다.  
같은 브라우저 탭에서 설정 탭으로 옮길 때는 겪지 않는다(셸이 창을 닫는다).

**왜 문제인가**: 다른 값(`projects`)으로 계산할 수 있는 값을 effect 에서 state 에 다시 넣으면, 그리기가 한 번 더 돌고 잠깐 틀린 화면이 생긴다.  
조건을 손으로 적어야 하므로, 위의 `''` 처럼 빠지는 경우가 생긴다.

**고치는 방향**: 사용자가 고른 값만 state 로 두고, 쓸 값은 그릴 때 계산한다.

```tsx
const [picked, setPicked] = useState('');
const project = projects.includes(picked) ? picked : (projects[0] ?? '');
```

문서가 적은 동작(「고른 프로젝트가 빠지면 첫 프로젝트로」, `.claude/rules/web.md:922`)은 그대로 지켜진다.  
`picked` 가 `''` 여도 첫 프로젝트로 계산되므로, 위의 「등록」이 막히는 경우도 사라진다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#updating-state-based-on-props-or-state,
`web/.claude/skills/review-react/rules/rerender-derived-state-no-effect.md`

#### 165. Esc 를 눌렀다는 사실을 숫자 prop 으로 내려 effect 로 받는다

- 축: I4-이벤트 로직을 effect 에 둠
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/SelAsk.tsx:32`, 내리는 곳 `Pop.tsx:82`, `:139`, `:173`,
  `Workspace.tsx:144`, `:868`, `:1188`

**한 줄 요약**: Esc 를 누르면 「이 부분 물어보기」 버튼이 한 박자 늦게 사라지고, 같은 Esc 처리가 두 부모에 따로 있어 조건이 이미 갈라졌다.  
부모가 Esc 때마다 숫자를 1 올리고, 자식은 "숫자가 바뀌면 숨김"을 effect 로 하기 때문이다.

**지금 코드**: `SelAsk` 32줄이 숫자 변화를 기다리고, 부모 `Pop.tsx` 139줄이 숫자를 올린다.

```tsx
// SelAsk.tsx
useEffect(() => setRect(null), [hideSignal]);
// Pop.tsx:139
setHideSel((n) => n + 1);
```

**무슨 일이 생기나**: 아래 순서로 재현한다.

1. 작업 공간의 파일 보기에서 글을 긁는다.  
   「이 부분 물어보기」 버튼이 뜬다.
2. Esc 를 누른다.  
   부모의 `hideSel` 이 1 오른다.
3. 부모가 다시 그려지고, 자식이 그려진 뒤 effect 가 돌아 또 한 번 그려진다.  
   버튼이 한 프레임 더 남는다.

한 프레임이라 눈으로 알아채기는 어렵다.  
더 큰 문제는 숫자를 올리는 부모가 둘이고, 조건이 다르다는 점이다.  
`Workspace.tsx:857-868` 은 열린 창(dialog)이 없을 때만 올리고, `Pop.tsx:134-139` 는 늘 올린다.  
`SelAsk` 를 세 번째 곳에 쓰는 사람도 Esc 처리를 또 만들어야 한다.  
빠뜨리면 그 화면에서는 Esc 로 버튼이 사라지지 않는다.  
이 숫자는 화면에 보이지 않는데도 부모 state 로 들고 있어, 왜 있는지 읽는 사람이 따라가야 한다.

**왜 문제인가**: "Esc 를 눌렀다"는 사건이다.  
사건은 그 사건을 받은 처리기에서 바로 처리해야 한다.  
값의 변화를 사건처럼 쓰면 처음 마운트(화면에 처음 붙을 때) 때도 effect 가 돌고, 흐름을 따라가기 어렵다.

**고치는 방향**: `SelAsk` 가 이미 문서의 `keyup` 을 듣고 있으니(`:87`) 그 처리기에서 `Escape` 도 받아 `setRect(null)` 한다.  
그러면 `hideSignal` prop 과 부모의 `hideSel` state 를 지울 수 있다.  
고칠 곳은 `SelAsk.tsx` 한 곳과, 두 부모의 state, 올리는 줄, prop 이다.  
다만 지금 `Workspace` 는 열린 창이 있을 때 숨기지 않는다.  
이 조건을 살릴지 먼저 정해야 한다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers,
`web/.claude/skills/review-react/rules/rerender-move-effect-to-event.md`

#### 166. 창 제목을 위해 작업 공간 목록을 따로 한 번 더 받고, 정리도 없다

- 축: I8-정리 없는 데이터 가져오기
- 심각도: Suggestion
- 확신: 높음
- 영역: 작업 공간 2
- 위치: `web/src/screens/workspace/Pop.tsx:85-97`, 겹치는 조회 `Pop.tsx:61-62`

**한 줄 요약**: 별도 파일 창의 제목은 작업 공간 이름을 바꿔도 옛 이름 그대로 남는다.  
같은 `/api/workspaces` 를 주기 조회가 이미 받는데, 제목 effect 가 정리 없이 한 번만 따로 받기 때문이다.

**지금 코드**: 90-96줄이 61줄의 `poll` 과 같은 목록을 따로 받아 제목을 한 번만 정한다.

```tsx
useEffect(() => {
  ...
  void api
    .workspaces()
    .then((d) => {
      const w = d.enabled ? d.workspaces.find((x) => x.id === ws) : undefined;
      document.title = `${w?.name ?? `작업 공간 #${ws}`} — 파일`;
    })
    .catch(() => {});
}, [ws]);
```

**무슨 일이 생기나**: 아래 순서로 재현한다.

1. 작업 공간 「백엔드」(예)에서 파일 패널을 별도 창으로 뗀다.  
   창 제목은 「백엔드 — 파일」이다.
2. 대화 창에서 작업 공간 이름을 「서버」로 바꿔 저장한다(`POST /api/workspaces` 의 수정).
3. 파일 창의 `poll` 은 10초마다(대화가 도는 동안 2초마다) 목록을 다시 받는다(`Pop.tsx:79`).  
   그런데 그 응답에서 경로만 쓰고 이름은 버린다(64줄).
4. 창 제목은 창을 다시 열 때까지 「백엔드 — 파일」이다.

별도 창을 열면 같은 목록 요청이 두 번 나간다(StrictMode 개발 모드에서는 세 번).  
`ws` 가 바뀌는 경우가 생기면 늦게 온 응답이 새 제목을 덮는다.  
지금 `ws` 는 창을 여는 주소에서 한 번 정해져 바뀌지 않는다(`main.tsx:35`).  
그래서 지금 겪는 것은 이름을 바꿨을 때의 옛 제목뿐이다.

**왜 문제인가**: 데이터를 가져오는 effect 는 늦은 응답을 버리는 정리가 있어야 한다.  
이미 받는 값을 다시 받으면 두 값이 어긋날 수 있다.  
여기서는 경로는 주기 조회를 따라가고, 이름은 처음 값에 멈춰 이미 어긋났다.

**고치는 방향**: 제목 effect 를 지우고, `poll` 에서 `row` 를 찾은 뒤 `setRoot(row.path)` 옆에서 이름도 state 로 둔다.  
제목은 `useEffect(() => { document.title = … }, [name])` 처럼 바깥(문서 제목) 맞추기만 한다.  
그러면 요청이 하나 줄고, 이름을 바꾸면 다음 조회 때 제목도 바뀐다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 167. 등록 창이 열릴 때 입력값을 effect 로 다시 채운다

- 축: I3-prop 변경을 effect 로 초기화
- 심각도: Suggestion
- 확신: 중간
- 영역: 리서치 화면
- 위치: `web/src/screens/research/IssueDialog.tsx:36-52`

**한 줄 요약**: 리서치의 「이슈로 등록」 창은 열 때마다 지난번 값으로 한 번 그린 뒤 다시 그리고, "열 때 초기화" 규칙이 effect 안에 숨어 있다.  
열 초안(`job`)이 바뀌면 effect 가 제목/본문/프로젝트 state 를 다시 채우고, 같은 effect 가 창도 열기 때문이다.

**지금 코드**: 43-45줄이 그린 뒤에 입력값을 채우고, 51줄이 `projects` 를 의존성에서 뺀다.

```tsx
useEffect(() => {
  ...
  if (job !== null && !d.open) {
    const draft = issueDraft(job.resultMd);
    setTitle(draft.title);
    setBody(draft.body);
    setProject(projects[0] ?? '');
    d.showModal();
    titleRef.current?.focus();
  } else if (job === null && d.open) {
    d.close();
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때만
}, [job]);
```

**무슨 일이 생기나**: 아래 순서로 돈다.

1. 리서치 결과 아래의 「이슈로 등록」을 누른다.  
   부모가 `reg` 에 그 결과를 넣는다(`Research.tsx:333-339`).
2. 창은 먼저 지난번 제목과 본문으로 한 번 그려진다.  
   등록에 성공해도 이 값을 지우지 않는다(71-74줄).
3. effect 가 `issueDraft` 로 값을 채우고 창을 연 뒤, 한 번 더 그린다.

`projects` 를 의존성 배열(effect 를 다시 돌릴지 정하는 값 목록)에서 일부러 뺐다.  
그래서 창이 열린 채로 프로젝트 목록이 바뀌면 고른 프로젝트가 목록에 없는 값으로 남는다.  
같은 일을 하는 두 창과 이미 갈라졌다.  
「새 이슈」(`NewIssue.tsx:58`)와 작업 공간 창(`RegisterIssue.tsx:68`)은 등록 전에 `projects.includes(project)` 를 본다.  
이 창의 `register` 는 보지 않고 그대로 보낸다(69줄).  
다만 이 목록은 스레드 첫 질문의 프로젝트라(`Research.tsx:335`), 연 동안 바뀌는 일은 드물다.

**왜 문제인가**: prop(부모가 넘겨준 값)이 바뀔 때 state 를 맞추려고 effect 를 쓰면 그리기가 한 번 더 돌고, 초기화 규칙이 흩어진다.  
React 문서는 `key` 로 컴포넌트를 새로 만들어 state 를 초기화하라고 권한다.  
`showModal`/`close` 는 브라우저 창 API 와 맞추는 일이므로 effect 에 남아도 된다.

**고치는 방향**: 입력 칸 부분을 `<IssueForm key={job.id} job={job} projects={projects} … />` 로 빼고
`useState(() => issueDraft(…).title)` 처럼 처음 값으로 채운다.  
effect 에는 `showModal`/`close` 만 남긴다.  
그러면 초안마다 입력 칸이 새로 만들어져, 지난번 값이 보일 틈이 없다.  
고칠 곳은 이 파일 하나다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes

#### 168. 루틴 폼에 초점을 주려고 `nonce` state 와 effect 를 쓴다

- 축: I4-이벤트 로직을 effect 에 둠
- 심각도: Suggestion
- 확신: 중간
- 영역: 리서치 화면
- 위치: `web/src/screens/research/AskForm.tsx:41-46`, `:48-55`,
  `web/src/screens/research/ask-state.ts:29-30`, `:173`

**한 줄 요약**: 루틴 폼의 초점 처리를 고치려는 사람은 클릭에서 난수 state 를 거쳐 effect 까지 따라가야 하고, 같은 파일에서 초점 주기가 두 방식으로 갈라졌다.  
"폼을 열면 이름 칸에 초점"이라는 클릭 처리 결과를 난수 state 로 effect 에 전달하기 때문이다.

**지금 코드**: `ask-state.ts` 173줄이 난수를 만들고, `AskForm.tsx` 46줄이 그 난수가 바뀔 때만 effect 를 돌린다.

```tsx
// ask-state.ts
nonce: Date.now() + Math.random(),
// AskForm.tsx
useEffect(() => {
  if (routine !== null) {
    nameRef.current?.focus();
  }
}, [routine?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps -- 열 때마다
// 같은 파일의 다른 초점 처리
setTimeout(() => qRef.current?.focus(), 0);
```

**무슨 일이 생기나**: 동작은 한다.  
흐름은 아래와 같다.

1. 「예약」 버튼(`AskForm.tsx:228`)이나 루틴 목록의 수정(`Research.tsx:308`)이 `openRoutine` 을 부른다.
2. `openRoutine` 이 `nonce` 에 새 난수를 넣는다(`ask-state.ts:173`).
3. 폼이 그려진 뒤 effect 가 `nonce` 가 바뀐 것을 보고 이름 칸에 초점을 준다.

`nonce` 는 화면에 쓰이지 않고 effect 를 깨우는 데만 쓰인다.  
같은 파일에서 "펼친 뒤 초점"은 `setTimeout(0)` 으로 하고(53줄), "루틴 폼 연 뒤 초점"은 effect 로 한다.  
의존성 경고도 끈다.  
루틴 폼을 여는 길을 하나 더 만들며 `{ ...f, … }` 로 기존 값을 복사하면, `nonce` 가 그대로라 초점이 가지 않는다.  
타입은 이 실수를 막지 못한다.

**왜 문제인가**: 사용자 동작(「예약」/루틴 이름 클릭) 때문에 생기는 일은 그 동작의 처리기에 두는 것이 원칙이다.  
effect 에 두면 "왜 이 값이 바뀌면 초점이 가나"를 거꾸로 추적해야 한다.

**고치는 방향**: `openRoutine` 을 부르는 쪽에서 `flushSync(() => ask.openRoutine(r))` 뒤
`nameRef.current?.focus()` 를 부른다.  
루틴 목록이 이름 칸 ref 를 모르므로, `useAsk` 가 `focusName` 콜백을 받아 `openRoutine` 끝에서 부르게 한다.  
`toggleOpen` 도 같은 방식으로 맞추고 `nonce` 를 지운다.  
그러면 두 초점 처리가 한 방식으로 모이고, 의존성 경고를 끄는 줄도 사라진다.

**근거**: `web/.claude/skills/review-react/rules/rerender-move-effect-to-event.md`,
https://react.dev/reference/react-dom/flushSync

#### 169. 처음 선택지 조회가 늦게 오면 그 사이 받은 새 프로젝트 목록을 덮는다

- 축: I8-정리 없는 데이터 가져오기
- 심각도: Suggestion
- 확신: 중간
- 영역: 리서치 화면
- 위치: `web/src/screens/research/Research.tsx:212-215`,
  `web/src/screens/research/ask-state.ts:101-110`, `:113-128`

**한 줄 요약**: 서버가 느릴 때 리서치 탭은 사용자가 고른 모델과 새 프로젝트 목록을 옛 값으로 되돌릴 수 있다.  
마운트 effect 의 `loadOptions` 는 순번 확인이 없어서, 나중에 보낸 `refreshProjects` 결과보다 늦게 와도 그대로 반영되기 때문이다.

**지금 코드**: `loadOptions` 가 `refreshSeq` 를 보지 않고 응답을 바로 `applyOptions` 에 넘긴다.

```tsx
// Research.tsx
useEffect(() => {
  void ask.loadOptions();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번
}, []);
// ask-state.ts
const loadOptions = async () => {
  ...
  o = await api.research.options();   // refreshSeq 를 올리지도 보지도 않는다
  ...
  applyOptions(o);                    // 칩·모델·노력·검증을 처음 값으로 되돌린다
};
```

**무슨 일이 생기나**:

1. 리서치 탭을 처음 열 때 `loadOptions` 가 나간다.  
   서버가 느리다.
2. 그 사이 설정 탭으로 옮겨 대상 프로젝트를 바꾸고, 리서치 탭으로 돌아온다.  
   다시 보일 때 `refreshProjects` 가 새 목록을 받는다(`Research.tsx:216`).  
   처음 읽기가 아직이므로 `applyOptions` 로 반영한다(`ask-state.ts:125-127`).
3. 사용자가 모델을 바꾼다.
4. 늦게 온 첫 응답이 다시 `applyOptions` 를 불러 옛 프로젝트 목록과 기본 모델로 되돌린다.  
   사용자가 그새 바꾼 모델도 되돌아간다.

다른 브라우저 탭에서 프로젝트를 바꿔도 같은 신호가 와서 2번과 같이 된다.  
첫 응답이 탭을 오가는 시간보다 늦게 올 때만 겪는다.  
개발 모드의 StrictMode(effect 를 일부러 두 번 돌려 실수를 찾는 모드)에서는 같은 요청이 두 번 나간다.

**왜 문제인가**: effect 에서 데이터를 가져올 때는 늦게 온 옛 응답을 버리는 장치(ignore 플래그나 순번)를 둔다.  
같은 파일의 `refreshProjects` 는 순번으로 막는데 `loadOptions` 만 빠졌다.

**고치는 방향**: `loadOptions` 도 `refreshSeq` 를 올리고 확인하게 해 두 조회를 한 줄 세운다.  
또는 처음 읽기를 `refreshProjects` 의 `prev === null` 경로 하나로 합쳐 함수 하나만 남긴다.  
뒤의 방법은 같은 응답을 다루는 함수가 하나로 줄어, 순번을 빠뜨릴 곳이 없어진다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 170. 가져오기 확인 창이 열릴 때 체크 상자를 effect 로 되돌린다

- 축: I-I3 prop 이 바뀌면 effect 로 state 초기화
- 심각도: Suggestion
- 확신: 높음
- 영역: 설정 2
- 위치: `web/src/screens/settings/SystemCard.tsx:255-267`, `:232-239`

**한 줄 요약**: 창에 칸을 더하는 사람이 되돌리는 줄을 빠뜨리면, 지난 파일에서 켠 「실행을 허용합니다」 체크가 새 파일에 남는다.  
새 묶음 파일이 들어오면(prop `bundle` 이 바뀌면) effect 안에서 체크를 손으로 끄기 때문이다.

**지금 코드**: 262줄이 창을 열 때마다 체크를 손으로 되돌린다.

```tsx
const [ack, setAck] = useState(false);
useEffect(() => {
  ...
  if (bundle !== null && !d.open) {
    setAck(false);
    d.showModal();
  } else if (bundle === null && d.open) {
    d.close();
  }
}, [bundle]);
```

**무슨 일이 생기나**: 지금은 창이 열리기 전에 체크를 끄므로 보이는 문제는 없다.  
다음에 창에 칸을 더하면 아래처럼 된다.

1. 누가 창에 항목별 체크 같은 state 를 더하고, 262줄 옆에 되돌리는 줄을 빠뜨린다.
2. 묶음 파일 A 를 가져오며 그 체크를 켠다.
3. 실행 명령이 다른 묶음 파일 B 를 고른다.  
   `BundleDialog` 는 늘 그려져 있어(232줄) state 가 그대로 남고, 켠 체크가 B 의 창에 남는다.

실행 명령 허용 확인이라 남으면 위험하다.  
「위 명령을 확인했고 실행을 허용합니다」가 켜져 있으면 「가져오기」가 바로 눌린다(318줄).  
가져온 명령은 다음 에이전트 실행 때 이 서버 계정 권한으로 돈다(296줄의 안내).  
되돌리기 때문에 한 번 더 그리기도 한다.

**왜 문제인가**: 창을 여닫는 것(`showModal`, `close`)은 브라우저 기능과 맞추는 일이라 effect 가 맞다.  
하지만 「새 파일이면 체크를 처음부터」는 React 의 `key`(바뀌면 그 컴포넌트를 새로 만들게 하는 표시)로 풀린다.  
`key` 로 풀면 칸을 몇 개 더하든 모두 처음 값으로 시작한다.

**고치는 방향**: 부모가 `{bundle !== null ? <BundleDialog key={파일 이름+시각} bundle={bundle} … /> : null}` 로 열
때만, 파일마다 새로 그린다.  
그러면 `ack` 는 늘 `false` 로 시작하고 `setAck(false)` 줄이 필요 없다.  
고칠 곳은 이 파일의 `BundleDialog` 와 그것을 그리는 232-239줄이다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes

#### 171. 탭이 바뀔 때 선택 상자 목록 닫기를 effect 가 맡는다

- 축: I-I4 이벤트 로직을 effect 에 둠
- 심각도: Suggestion
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/shell/Shell.tsx:74`

**한 줄 요약**: 탭 이동 경로를 고치는 사람은 그 뒤처리가 두 파일에 나뉜 것을 알아야 하고, 무거운 화면으로 옮길 때 옛 목록이 잠깐 남는다.  
「탭을 옮긴다」는 동작에 딸린 일을, 화면을 다 그린 뒤 값 변화를 보고 하기 때문이다.

**지금 코드**: 74줄이 탭이 바뀐 그림을 다 그린 뒤에 목록을 닫는다.

```tsx
useEffect(() => closeSelectPopup(), [st.current]);
```

**무슨 일이 생기나**: 동작은 같다.  
탭 이동은 단축키(`Shell.tsx:41`), 화면 링크(`:28`), 뒤로 가기(`shell.ts` 의 `popstate`)가
모두 `shell.ts` 의 `open()` 한 곳을 지난다.  
그 뒤처리 하나인 알림함 갱신(`notices.setPage(id)`, `shell.ts:53`)은 거기서 한다.  
다른 뒤처리인 목록 닫기는 `Shell.tsx` 의 effect 에 있다.  
탭 이동 경로를 읽는 사람은 이 줄을 찾기 어렵다.  
또 새 화면이 다 그려진 뒤에야 닫히므로, 무거운 화면으로 옮길 때 옛 목록이 잠깐 남는다.

**왜 문제인가**: 사용자의 동작에 딸린 일은 그 동작을 처리하는 곳에서 하는 것이 React 의 권장이다.  
effect 는 「화면과 바깥 시스템을 계속 맞추는 일」에 쓴다.

**고치는 방향**: `shell.ts` 의 `open()` 에서 `id !== state.current` 일 때 `closeSelectPopup()` 을 부르고 이 effect 를
지운다(`notices.setPage(id)` 를 부르는 자리와 같다).  
그러면 탭 이동 뒤처리가 한 함수에 모이고, 목록은 새 화면을 그리기 전에 닫힌다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers,
`web/.claude/skills/review-react/rules/rerender-move-effect-to-event.md`

#### 172. 버전 조회에 정리 함수가 없다

- 축: I-I8 정리 없는 데이터 가져오기
- 심각도: Suggestion
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/TopBar.tsx:110-118`

**한 줄 요약**: 개발 서버에서는 상단바가 버전을 두 번 묻고, 이 부품을 옮기면 사라진 뒤에 state 를 바꾼다.  
버전을 한 번 가져오는 effect 에 「답을 버린다」 처리가 없기 때문이다.

**지금 코드**: 111-117줄이 응답을 늘 반영하고, 정리 함수를 돌려주지 않는다.

```tsx
useEffect(() => {
  api
    .status()
    .then((st) => {
      setV(st.version);
      writeText(KEYS.version, st.version, 'session');
    })
    .catch(() => {});
}, []);
```

**무슨 일이 생기나**: 상단바는 내려가지 않으므로 지금은 문제가 없다.  
`main.tsx` 가 StrictMode(개발 중 effect 를 일부러 두 번 돌려 실수를 찾는 모드)로 감싸서,
개발 서버에서는 `/api/system/status` 를 두 번 부른다.  
이 부품을 다른 곳(다시 마운트되는 자리)으로 옮기면 사라진 뒤에 state 를 바꾼다.  
같은 파일의 다른 조회는 이미 `useEvery` 를 쓴다(69, 132, 159줄).  
버전 조회만 다른 방식이다.

**왜 문제인가**: effect 에서 데이터를 가져오면 정리 함수로 늦은 답을 버리는 것이 기본 형식이다.

**고치는 방향**: `let ignore = false; … if (!ignore) setV(…); return () => { ignore = true; }` 를 넣는다.  
또는 이미 있는 `useEvery` 를 긴 주기로 써서 다른 상단바 조각과 같은 방식으로 맞춘다.  
고칠 곳은 `Version` 함수 하나다.

**근거**: https://react.dev/learn/you-might-not-need-an-effect#fetching-data

#### 173. 「재시작 뒤 창 다시 열기」가 렌치 버튼 effect 안의 앱 초기화로 들어가 있다

- 축: I-I9 effect 안의 앱 초기화
- 심각도: Suggestion
- 확신: 높음
- 영역: 셸과 공용 UI
- 위치: `web/src/ui/TopBar.tsx:277-282` (쓰는 곳 `web/src/ui/Maintain.tsx:288`)

**한 줄 요약**: 상단바가 그려지지 않으면, 「재시작 적용」 뒤 플랫폼 관리 창이 다시 열리지 않는다.  
앱을 열 때 한 번만 할 일을 버튼 부품의 effect 에서 하고, 저장 키 지우기가 우연히 한 번만 돌게 막기 때문이다.

**지금 코드**: 278-279줄이 키를 읽고 지우며, 이 effect 는 렌치 버튼이 그려질 때만 돈다.

```tsx
useEffect(() => {
  if (readText(KEYS.maintReopen, 'session') === '1') {
    writeText(KEYS.maintReopen, null, 'session');
    void maintainDialog.open();
  }
}, []);
```

**무슨 일이 생기나**: 흐름은 아래와 같다.

1. 플랫폼 관리 창에서 「재시작 적용」을 누른다.
2. 서버가 다시 뜨면 `maintReopen` 키에 '1' 을 쓰고 화면을 새로 연다(`Maintain.tsx:288-289`).
3. 새 문서에서 상단바의 렌치 버튼이 그려진 뒤, effect 가 키를 지우고 창을 연다.

StrictMode 의 두 번째 실행은 키가 이미 지워져 있어 아무것도 하지 않는다.  
그래서 지금은 동작한다.  
그러나 「재시작 뒤 창 열기」를 찾으려면 `Maintain.tsx` 에서 키를 쓰고, 상단바 렌치 버튼에서 키를 읽는다는 것을 둘 다 알아야 한다.  
상단바가 오류 울타리(`Shell.tsx:87`의 「상단바」)에 걸려 그려지지 않으면 3번이 돌지 않는다.  
플랫폼 관리 창은 따로 울타리 밖에 있어(`Shell.tsx:105-107`) 멀쩡한데도 다시 열리지 않는다.  
지금 렌치 버튼은 `hidden` 속성으로 숨겨 effect 는 돈다.  
누가 숨김을 조건부 그리기로 바꾸면, 버튼이 숨는 동안 창이 다시 열리지 않는다.

**왜 문제인가**: 앱 전체에서 한 번만 할 초기화는 부품의 effect 가 아니라 모듈 수준이나 진입점에서 한다.  
부품은 다시 마운트되거나 그려지지 않을 수 있다.

**고치는 방향**: `maintain-store.ts` 의 모듈 수준 초기화(`:27-29`, 이미 sessionStorage 를 읽는 곳)나 `main.tsx` 의
`shell.start()` 옆에서 키를 확인하고 `maintainDialog.open()` 을 부른다.  
키 쓰기와 읽기가 같은 파일에 모인다.  
그러면 상단바가 그려지는지와 상관없이 창이 다시 열린다.

**근거**: `web/.claude/skills/review-react/rules/advanced-init-once.md`,
https://react.dev/learn/you-might-not-need-an-effect#initializing-the-application
