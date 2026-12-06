import { describe, expect, test } from 'bun:test';

import { IssuePrompts } from '../src/issue/prompts.ts';

const prompts = new IssuePrompts({ testHint: '' }, () => '');
const pr = { issueNumber: 12, issueTitle: '로그인 오류', prNumber: 34, branchName: 'fix/12', baseBranch: 'develop', defaultBranch: 'main' };

describe('PR 수정 프롬프트', () => {
  test('CI 실패: 회차·실패 내역·반박 안내·출력 틀, 커밋·푸시는 봇이', () => {
    const p = prompts.ciFixPrompt(pr, '## 실패한 CI 체크\n- test (FAILURE)', 1, 2);
    expect(p).toStartWith('PR #34(fix/12 → develop)의 CI 가 실패했습니다. 자동 수정 1/2회차입니다.');
    expect(p).toContain('## 실패한 CI 체크\n- test (FAILURE)');
    expect(p).toContain('`## 반박` 절에 근거를 적으세요');
    // 바꾼 파일에만 거는 검사(린트·머리글)는 「원래 어기던 것」이라며 반박하지 않게(issue:smoke 의 haiku 가 그렇게 반박했다)
    expect(p).toContain('이 PR 이 바꾼 파일에 걸린 검사');
    expect(p).toContain('테스트를 지우거나 건너뛰게 해서 통과시키지 마세요');
    expect(p).toContain('git 으로 커밋/브랜치/푸시를 하지 마세요');
    expect(p).toContain('## 변경 요약\n');
    expect(p).toContain('## 반박\n');
    expect(prompts.ciFixPrompt(pr, '  ', 1, 2)).toContain('(실패 내역을 읽지 못했습니다');
    // 기준 브랜치가 없으면 기본 브랜치
    expect(prompts.ciFixPrompt({ ...pr, baseBranch: null }, 'x', 2, 2)).toStartWith('PR #34(fix/12 → main)의 CI 가 실패했습니다. 자동 수정 2/2회차입니다.');
  });

  test('사람 피드백·새 세션 맥락·봇 검사 반영', () => {
    const feedback = prompts.prFeedbackPrompt(pr, '로그를 한국어로');
    expect(feedback).toContain('사용자 피드백:\n로그를 한국어로');
    expect(feedback).toContain('## 반박\n');
    const fresh = prompts.prFreshPrompt(pr, 'diff --git a/A b/A');
    expect(fresh).toContain('이슈 #12「로그인 오류」을 고친 PR #34(fix/12 → develop)');
    expect(fresh).toContain('--- PR 변경(기준 브랜치와의 차이) ---\ndiff --git a/A b/A\n--- 끝 ---');
    const checks = prompts.prChecksPrompt('## 봇 검사\n[FAIL] 빌드');
    expect(checks).toContain('[FAIL] 빌드');
    expect(checks).toContain('git 으로 커밋/브랜치/푸시를 하지 마세요');
  });
});
