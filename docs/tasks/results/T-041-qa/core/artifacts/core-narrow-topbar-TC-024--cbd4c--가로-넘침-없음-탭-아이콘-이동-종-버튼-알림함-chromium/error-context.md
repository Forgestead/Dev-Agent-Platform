# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: core\narrow-topbar.spec.ts >> TC-024 390px: 다섯 화면 가로 넘침 없음, 탭 아이콘 이동, 종 버튼 알림함
- Location: core\narrow-topbar.spec.ts:22:1

# Error details

```
Error: /home.html scrollWidth

expect(received).toBeLessThanOrEqual(expected)

Expected: <= 390
Received:    404
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - banner [ref=e3]:
    - link "Dev Agent" [ref=e4] [cursor=pointer]:
      - /url: /home.html
    - navigation [ref=e11]:
      - link "홈" [ref=e12] [cursor=pointer]:
        - /url: /home.html
      - link "에이전트" [ref=e15] [cursor=pointer]:
        - /url: /agent.html
      - link "리서치" [ref=e19] [cursor=pointer]:
        - /url: /research.html
      - link "메신저" [ref=e23] [cursor=pointer]:
        - /url: /messenger.html
      - link "플랫폼" [ref=e26] [cursor=pointer]:
        - /url: /platform.html
    - generic [ref=e32]:
      - 'link "추정치: 최근 5시간 0 / 용량 2.0M 토큰 (설정 예산) 구독 API 조회 실패: 인증 파일(~/.claude/.credentials.json) 없음 봇 호출 토큰 · 5시간 ↑0 ↓0 (0회) · 24시간 ↑0 ↓0 클릭: 홈" [ref=e33] [cursor=pointer]':
        - /url: /home.html
      - button "알림 (Alt+N)" [ref=e37] [cursor=pointer]
      - button "테마 전환 (Alt+T)" [ref=e41] [cursor=pointer]
  - generic [ref=e44]:
    - generic [ref=e45]:
      - link "진행 중 이슈 0 / 2 이슈 에이전트 비활성" [ref=e46] [cursor=pointer]:
        - /url: /agent.html
        - generic [ref=e47]: 진행 중 이슈
        - generic [ref=e48]: 0 / 2
        - generic "이슈 에이전트 비활성" [ref=e49]
      - link "확인 대기 0 건 내 확인을 기다리는 세션 없음" [ref=e50] [cursor=pointer]:
        - /url: /agent.html
        - generic [ref=e51]: 확인 대기
        - generic [ref=e52]: 0 건
        - generic "내 확인을 기다리는 세션 없음" [ref=e53]
      - link "리서치 유휴 스레드 0개" [ref=e54] [cursor=pointer]:
        - /url: /research.html
        - generic [ref=e55]: 리서치
        - generic [ref=e56]: 유휴
        - generic "스레드 0개" [ref=e57]
      - link "연동 1 / 2 정상 메신저 확인 필요" [ref=e58] [cursor=pointer]:
        - /url: /platform.html
        - generic [ref=e59]: 연동
        - generic [ref=e60]: 1 / 2 정상
        - generic "메신저 확인 필요" [ref=e61]
      - generic [ref=e62]:
        - generic [ref=e63]: 구독 사용률 (5시간)
        - generic [ref=e64]: 0 % 추정
        - generic "구독 API 를 못 읽어 토큰 합계로 추정" [ref=e65]
      - generic [ref=e66]:
        - generic [ref=e67]: 토큰 (24시간)
        - generic [ref=e68]: ↑0 ↓0
        - generic "Claude 호출 0회" [ref=e69]
    - generic [ref=e70]:
      - generic [ref=e74]: "아직 설정하지 않은 항목이 있습니다: GitHub 연결(이슈 에이전트·질의) · 메신저 연결(선택)"
      - link "설치 점검 열기" [ref=e75] [cursor=pointer]:
        - /url: /platform.html
    - generic [ref=e77]:
      - generic [ref=e82]: 메신저 (none) — 메신저 미연결 — 알림·확인은 화면에서만. PLATFORM_MESSENGER=telegram 과 TELEGRAM_BOT_TOKEN·TELEGRAM_CHAT_ID 를 넣으면 연결
      - link "연동 확인" [ref=e83] [cursor=pointer]:
        - /url: /platform.html
    - generic [ref=e86]:
      - generic [ref=e87]:
        - generic [ref=e88]:
          - heading [level=2] [ref=e89]:
            - text: 이슈 에이전트
            - link "대시보드 열기" [ref=e94] [cursor=pointer]:
              - /url: /agent.html
          - generic [ref=e98]: 이슈 에이전트가 비활성 상태입니다 (ISSUE_ENABLED=false).
          - generic [ref=e105]:
            - 'textbox "수동 시작: owner/repo#12 · 이슈 URL · 스캔" [ref=e107]'
            - button "실행" [ref=e108] [cursor=pointer]
          - generic [ref=e109]:
            - generic [ref=e110]: 최근 세션
            - generic [ref=e111]: "0"
        - generic [ref=e112]:
          - heading [level=2] [ref=e113]:
            - text: 리서치
            - link "리서치로 가기" [ref=e118] [cursor=pointer]:
              - /url: /research.html
          - generic [ref=e122]: 아직 리서치가 없습니다. 소스를 훑어 정리해 달라는 질문을 올려 보세요.
      - generic [ref=e124]:
        - generic [ref=e125]:
          - heading [level=2] [ref=e126]:
            - text: 연동 상태
            - link "플랫폼 관리" [ref=e133] [cursor=pointer]:
              - /url: /platform.html
          - generic [ref=e137]:
            - generic [ref=e138]:
              - generic [ref=e139]: 주의
              - generic [ref=e140]: 메신저
              - generic [ref=e141]: none
              - generic "메신저 미연결 — 알림·확인은 화면에서만. PLATFORM_MESSENGER=telegram 과 TELEGRAM_BOT_TOKEN·TELEGRAM_CHAT_ID 를 넣으면 연결" [ref=e142]
            - generic [ref=e143]:
              - generic [ref=e144]: 정상
              - generic [ref=e145]: 코딩 에이전트
              - generic [ref=e146]: claude-cli
              - generic "대기(아직 실행 없음)" [ref=e147]
        - generic [ref=e148]:
          - heading "Claude 사용량 토큰 집계 추정(실제와 다를 수 있음)" [level=2] [ref=e149]:
            - text: Claude 사용량
            - generic [ref=e153]: 토큰 집계 추정(실제와 다를 수 있음)
          - generic [ref=e154]:
            - generic [ref=e156]:
              - generic [ref=e157]: 5시간 창(추정)
              - generic [ref=e158]: 0% 사용
            - generic "최근 24시간 시간대별 토큰" [ref=e160]:
              - generic "0" [ref=e161]
              - generic "0" [ref=e162]
              - generic "0" [ref=e163]
              - generic "0" [ref=e164]
              - generic "0" [ref=e165]
              - generic "0" [ref=e166]
              - generic "0" [ref=e167]
              - generic "0" [ref=e168]
              - generic "0" [ref=e169]
              - generic "0" [ref=e170]
              - generic "0" [ref=e171]
              - generic "0" [ref=e172]
              - generic "0" [ref=e173]
              - generic "0" [ref=e174]
              - generic "0" [ref=e175]
              - generic "0" [ref=e176]
              - generic "0" [ref=e177]
              - generic "0" [ref=e178]
              - generic "0" [ref=e179]
              - generic "0" [ref=e180]
              - generic "0" [ref=e181]
              - generic "0" [ref=e182]
              - generic "0" [ref=e183]
              - generic "0" [ref=e184]
            - generic [ref=e185]: 최근 24시간 호출 없음
```

# Test source

```ts
  1   | import { test, expect, type FrameLocator, type Page } from '@playwright/test';
  2   | import { shot } from '../support/shot.ts';
  3   | import { collectConsoleErrors } from '../support/console.ts';
  4   | 
  5   | // TC-024: narrow-width (390px) top bar. Screens and a text only that screen shows once loaded.
  6   | const SCREENS = [
  7   |   { name: '홈', path: '/home.html', marker: /이슈 에이전트/ },
  8   |   { name: '에이전트', path: '/agent.html', marker: '세션을 선택하세요' },
  9   |   { name: '리서치', path: '/research.html', marker: '아직 스레드가 없습니다' },
  10  |   { name: '메신저', path: '/messenger.html', marker: '메신저 알림' },
  11  |   { name: '플랫폼', path: '/platform.html', marker: '스킬' },
  12  | ] as const;
  13  | const MIN_TOUCH = 44;
  14  | const NARROW = 390;
  15  | 
  16  | type Scope = Page | FrameLocator;
  17  | 
  18  | async function scrollWidth(page: Page): Promise<number> {
  19  |   return page.evaluate(() => document.documentElement.scrollWidth);
  20  | }
  21  | 
  22  | test('TC-024 390px: 다섯 화면 가로 넘침 없음, 탭 아이콘 이동, 종 버튼 알림함', { tag: ['@core'] }, async ({ page }, testInfo) => {
  23  |   const errors = collectConsoleErrors(page);
  24  |   await page.setViewportSize({ width: NARROW, height: 844 });
  25  | 
  26  |   // Each screen opened directly: no horizontal overflow, 5 tabs + bell + theme visible and >= 44px.
  27  |   for (const s of SCREENS) {
  28  |     await page.goto(s.path);
  29  |     const marker = page.getByText(s.marker).first();
  30  |     await expect(marker).toBeVisible();
> 31  |     expect(await scrollWidth(page), `${s.path} scrollWidth`).toBeLessThanOrEqual(NARROW);
      |                                                              ^ Error: /home.html scrollWidth
  32  |     const tabs = page.locator('nav.nav a');
  33  |     await expect(tabs).toHaveCount(5);
  34  |     for (let i = 0; i < 5; i++) {
  35  |       const tab = tabs.nth(i);
  36  |       await expect(tab).toBeVisible();
  37  |       await expect(tab).toHaveAttribute('aria-label', /.+/);
  38  |       await expect(tab.locator('.nl')).toBeHidden();
  39  |       const box = await tab.boundingBox();
  40  |       expect(box!.height).toBeGreaterThanOrEqual(MIN_TOUCH);
  41  |       expect(box!.width).toBeGreaterThanOrEqual(MIN_TOUCH);
  42  |       expect(box!.x + box!.width).toBeLessThanOrEqual(NARROW + 1);
  43  |     }
  44  |     for (const id of ['#noticeBtn', '#themeBtn']) {
  45  |       const btn = page.locator(id);
  46  |       await expect(btn).toBeVisible();
  47  |       const box = await btn.boundingBox();
  48  |       expect(box!.width).toBeGreaterThanOrEqual(MIN_TOUCH);
  49  |       expect(box!.height).toBeGreaterThanOrEqual(MIN_TOUCH);
  50  |       expect(box!.x + box!.width).toBeLessThanOrEqual(NARROW + 1);
  51  |     }
  52  |     await shot(page, testInfo, `direct-${s.path.replace(/\W/g, '')}`);
  53  |   }
  54  | 
  55  |   // Tab shell: move through the five screens with the icon tabs only.
  56  |   await page.goto('/home.html');
  57  |   await expect(page.getByRole('heading', { name: /이슈 에이전트/ })).toBeVisible();
  58  |   let scope: Scope = page;
  59  |   for (const s of SCREENS.slice(1)) {
  60  |     await scope.locator(`nav.nav a[aria-label="${s.name}"]`).click();
  61  |     scope = page.frameLocator(`iframe.tabframe[title="${s.path}"]`);
  62  |     await expect(scope.getByText(s.marker).first()).toBeVisible();
  63  |     expect(await scrollWidth(page), `shell after ${s.name}`).toBeLessThanOrEqual(NARROW);
  64  |     await shot(page, testInfo, `tab-${s.path.replace(/\W/g, '')}`);
  65  |   }
  66  | 
  67  |   // Bell opens the notice panel inside the viewport.
  68  |   await scope.locator('#noticeBtn').click();
  69  |   const panel = scope.locator('#noticePanel');
  70  |   await expect(panel).toBeVisible();
  71  |   await expect(panel.getByText('알림').first()).toBeVisible();
  72  |   const pbox = await panel.boundingBox();
  73  |   expect(pbox!.x).toBeGreaterThanOrEqual(0);
  74  |   expect(pbox!.x + pbox!.width).toBeLessThanOrEqual(NARROW + 1);
  75  |   expect(await scrollWidth(page), 'shell with notice panel').toBeLessThanOrEqual(NARROW);
  76  |   await shot(page, testInfo, 'notice-panel-open');
  77  |   expect(errors).toEqual([]);
  78  | });
  79  | 
  80  | for (const width of [768, 1440]) {
  81  |   test(`TC-024 ${width}px: 상단바 기존 모양 유지(탭 이름 보임, 한 줄)`, { tag: ['@core'] }, async ({ page }, testInfo) => {
  82  |     const errors = collectConsoleErrors(page);
  83  |     await page.setViewportSize({ width, height: 900 });
  84  |     await page.goto('/home.html');
  85  |     await expect(page.getByRole('heading', { name: /이슈 에이전트/ })).toBeVisible();
  86  |     const tabs = page.locator('nav.nav a');
  87  |     await expect(tabs).toHaveCount(5);
  88  |     for (let i = 0; i < 5; i++) await expect(tabs.nth(i).locator('.nl')).toBeVisible();
  89  |     await expect(page.locator('#noticeBtn')).toBeVisible();
  90  |     await expect(page.locator('#themeBtn')).toBeVisible();
  91  |     // Single row: brand, nav and the right group share the same top band.
  92  |     const brand = await page.locator('.top .brand').boundingBox();
  93  |     const nav = await page.locator('nav.nav').boundingBox();
  94  |     expect(Math.abs((nav!.y + nav!.height / 2) - (brand!.y + brand!.height / 2))).toBeLessThan(brand!.height);
  95  |     if (width >= 1440) await expect(tabs.first().locator('.k')).toBeVisible();
  96  |     await shot(page, testInfo, `home-${width}`);
  97  |     expect(errors).toEqual([]);
  98  |   });
  99  | }
  100 | 
```