import { afterEach, describe, expect, test } from 'bun:test';

import { UsageLimitError } from '../src/agent/coding-agent.ts';
import { writeProjectSettings } from '../src/issue/project-settings.ts';
import { DESIGN, type Harness, harness, issue, result, SUMMARY } from './support/issue-harness.ts';

/**
 * 브랜치 규칙(설계서 4절):
 * - 보통 작업은 개발 브랜치(설정, 없으면 기본 브랜치)에서 갈라지고 그리로 PR 을 올린다.
 * - hotfix 는 배포 브랜치(설정, 없으면 기본 브랜치가 main·master 면 그것, 아니면 main → master → 기본)에서 갈라지고 그리로 PR 을 올린다.
 * - 세션 기준은 시작할 때 정해 두고 끝까지 쓴다.
 * 하네스의 acme/shop 은 ISSUE_PROJECTS 로 넣은 「이미 있던」 프로젝트다(추가 때의 감지가 돌지 않는다).
 */
const PASS = result('## 판정\nPASS\n## 근거\n- 요구 사항을 충족한다');
const HOTFIX = DESIGN.replace('fix 로그인 오류 수정', 'hotfix 운영 장애');
const STAT = ' A.java | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)';

let open: Harness[] = [];
afterEach(() => {
  for (const h of open) {
    h.close();
  }
  open = [];
});

/** acme/shop(기본 브랜치 `defaultBranch`, 원격 브랜치 `branches`)에 이슈 #1. */
function setup(branches: string[], defaultBranch = 'main'): Harness {
  const h = harness();
  h.github.add('acme/shop', [issue(1)], { defaultBranch });
  h.github.branchNames.set('acme/shop', branches);
  open.push(h);
  return h;
}

const prepares = (h: Harness) => h.git.calls.filter((c) => c.startsWith('prepare '));

async function scanAndSettle(h: Harness): Promise<void> {
  await h.service.scan();
  await h.settle();
}

async function reply(h: Harness, text: string): Promise<void> {
  expect(h.service.deliverReply(text)).toBe('DELIVERED');
  await h.settle();
}

describe('브랜치 규칙', () => {
  test('보통 작업: 설정의 개발 브랜치에서 갈라지고 그리로 PR 을 올린다', async () => {
    const h = setup(['main', 'develop']);
    writeProjectSettings(h.settings, 'acme/shop', { devBranch: 'develop' });
    h.agent.script.push(result(DESIGN), result(SUMMARY), PASS);

    await scanAndSettle(h);
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    expect(h.session(1).baseBranch).toBe('develop');
    expect(h.sent.at(-1)!.text).toContain('## 브랜치 계획\nfix/1 ← develop 기준, PR → develop');
    await reply(h, '진행');
    await reply(h, '진행');

    expect(h.session(1).state).toBe('DONE');
    expect(prepares(h)).toEqual(['prepare acme/shop#1 develop']);
    expect(h.github.pulls[0]).toMatchObject({ head: 'fix/1', base: 'develop' });
  });

  test('설정이 없으면 기본 브랜치 — develop 이 있어도 이미 있던 프로젝트는 바뀌지 않는다(업그레이드)', async () => {
    const h = setup(['main', 'develop']);
    h.agent.script.push(result(DESIGN), result(SUMMARY), PASS);

    await scanAndSettle(h);
    await reply(h, '진행');
    await reply(h, '진행');

    expect(prepares(h)).toEqual(['prepare acme/shop#1 main']);
    expect(h.github.pulls[0]).toMatchObject({ base: 'main' });
  });

  test('진행 중 세션은 시작할 때의 기준 브랜치를 끝까지 쓴다', async () => {
    const h = setup(['main', 'develop', 'next']);
    writeProjectSettings(h.settings, 'acme/shop', { devBranch: 'develop' });
    h.agent.script.push(result(DESIGN));
    await scanAndSettle(h);

    // 설계 확인을 기다리는 동안 설정을 바꿨다
    writeProjectSettings(h.settings, 'acme/shop', { devBranch: 'next' });
    h.agent.script.push(result(SUMMARY), PASS);
    await reply(h, '진행');
    await reply(h, '진행');

    expect(prepares(h)).toEqual(['prepare acme/shop#1 develop']);
    expect(h.github.pulls[0]).toMatchObject({ base: 'develop' });
  });

  test('hotfix: 분석은 개발 브랜치, 수정 전에 배포 브랜치로 다시 받아 고치고 그리로 PR', async () => {
    const h = setup(['develop', 'main'], 'develop');
    h.agent.script.push(result(HOTFIX));
    await scanAndSettle(h);

    const s = h.session(1);
    expect(s.workType).toBe('hotfix');
    expect(s.baseBranch).toBe('develop');
    expect(h.sent.at(-1)!.text).toContain(
      '## 브랜치 계획\nhotfix/1 ← main 기준, PR → main\nhotfix 는 배포 브랜치(main) 기준으로 고칩니다. 분석은 develop 코드로 했으니 수정 전에 작업트리를 origin/main 로 다시 받습니다.',
    );

    h.agent.script.push(result(SUMMARY), PASS);
    await reply(h, '진행');
    expect(prepares(h)).toEqual(['prepare acme/shop#1 develop', 'prepare acme/shop#1 main']);
    expect(h.agent.requests[1]!.prompt).toContain('작업트리를 origin/main 기준으로 새로 받았습니다');
    expect(h.session(1).baseBranch).toBe('main');

    await reply(h, '진행');
    expect(h.github.pulls[0]).toMatchObject({ head: 'hotfix/1', base: 'main' });
  });

  test('hotfix: 배포 브랜치 설정값이 자동 감지보다 먼저', async () => {
    const h = setup(['develop', 'main', 'prod'], 'develop');
    writeProjectSettings(h.settings, 'acme/shop', { deployBranch: 'prod' });
    h.agent.script.push(result(HOTFIX), result(SUMMARY), PASS);
    await scanAndSettle(h);

    expect(h.sent.at(-1)!.text).toContain('hotfix/1 ← prod 기준, PR → prod');
    await reply(h, '진행');
    expect(prepares(h).at(-1)).toBe('prepare acme/shop#1 prod');
  });

  test('hotfix 수정이 한도로 시작도 못 하면 기준을 비워, 유형을 바꿔 다시 진행할 때 맞는 브랜치에서 받는다', async () => {
    const h = setup(['develop', 'main'], 'develop');
    h.agent.script.push(result(HOTFIX));
    await scanAndSettle(h);

    // 아무것도 못 고쳤다
    h.git.stat = '';
    h.agent.script.push(new UsageLimitError("You've hit your session limit", new Date(Date.UTC(2026, 10, 16, 5)), 3));
    await reply(h, '진행');
    expect(h.session(1).state).toBe('DESIGN_WAIT');
    expect(h.session(1).baseBranch).toBeNull();

    h.git.stat = STAT;
    h.agent.script.push(result(DESIGN), result(SUMMARY), PASS);
    await reply(h, '피드백: 작업 유형: fix');
    expect(h.session(1).workType).toBe('fix');
    await reply(h, '진행');
    expect(prepares(h).at(-1)).toBe('prepare acme/shop#1 develop');
  });
});
