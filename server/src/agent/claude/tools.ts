import type { Permission, Stage } from '../coding-agent.ts';

/**
 * 세션의 도구 허용·금지와 권한 방식. **도구 금지는 이 파일 한 곳**에서 만든다.
 * 금지는 허용·권한 방식보다 먼저 적용된다(「바로 실행」에서도 — 실측).
 */

/** 플랫폼 관리 세션이 curl 로 부르지 못하게 할 로컬 API. 부분 문자열 패턴이라 하위 경로도 덮는다. */
const MAINTAIN_DENIED_APIS: readonly string[] = [
  // 자기 자신에게 지시를 밀어 넣거나 플랫폼을 내리는 호출
  'api/maintain',
  'api/system/restart',
  'api/system/shutdown',
  'api/system/import',
  // 이슈 세션을 움직이는 호출
  'api/issues-reply',
  'api/issues-create',
  'api/issues-command',
  // 다음 세션의 권한·대상을 넓히는 호출
  'api/mcp-servers',
  'api/agent-subagents',
  'api/agent-teams',
  'api/agent-models',
  'api/issues-projects',
  'api/issues-repos',
  'api/issues-start',
  'api/issues-list',
  // 병합(사람 확인으로만 — 화면은 fromPage 도 요구한다)을 플랫폼 관리 세션이 curl 로 부르지 못하게(§6-4, 3.5.0)
  'api/issues-merge',
  // 브랜치 규칙·검사 명령(셸 명령)·PR 전 확인 자동(3.4.0)
  'api/project-settings',
  'api/issue-automation',
  // 구성 묶음 가져오기: 한 번에 MCP 서버 등록·서브/팀 에이전트·모델·대상 프로젝트를 바꾼다(위의 것들을 한꺼번에)
  'api/bundle',
  // 작업 공간 전체: Origin 을 붙여 화면인 척할 수 있고, 등록 수정으로 확인 후 → 바로 실행·MCP 추가도 된다
  'api/workspaces',
];

/**
 * `.env` 를 읽는 흔한 명령. `.env.example`·`env.template` 은 걸리지 않는다.
 * 파일 이름을 적지 않는 `grep -r`, 따옴표(`".env"`), glob(`.env*`)까지는 못 막는다.
 */
const ENV_READ_COMMANDS: readonly string[] = ['cat', 'head', 'tail', 'less', 'more', 'grep', 'sort'];

export const EDIT_TOOLS: readonly string[] = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];

/**
 * 「확인 후 실행」에서도 사용자에게 묻지 않는 도구: 세션 안에서만 돌고 파일·명령·네트워크에 닿지 않는 것
 * (할 일 목록, 도구 찾기, 서브 에이전트 띄우기와 그 상태 — 서브 에이전트가 쓰는 도구는 따로 확인을 거친다).
 * 여기 없는 도구는 모르는 도구까지 전부 묻는다. Claude Code 에 내부 도구가 새로 생겨 확인 창이 뜨면 여기에 더한다.
 */
export const ASK_INTERNAL_TOOLS: ReadonlySet<string> = new Set([
  'Agent',
  'Task',
  'TaskCreate',
  'TaskGet',
  'TaskList',
  'TaskOutput',
  'TaskStop',
  'TaskUpdate',
  'TodoWrite',
  'ToolSearch',
  'ListAgents',
  'McpTaskCheck',
  'ReportFindings',
  'SendMessage',
  'Skill',
  'EnterPlanMode',
  'ExitPlanMode',
  'BashOutput',
  'KillShell',
]);

/**
 * 플랫폼 세션에서 쓸 일이 없는 도구(Claude Code 2.1.336 의 도구 목록 기준).
 * 세션이 끝난 뒤에도 남는 것(예약·원격 실행), 밖으로 내보내는 것(알림·게시·공유), 작업 디렉터리를 옮기는 것(worktree —
 * 변경분 비교가 그 폴더를 기준으로 한다), 답할 사람이 없는 질문 창이다. 「바로 실행」에서도 금지한다.
 */
const OUT_OF_SCOPE_TOOLS: readonly string[] = [
  'CronCreate',
  'CronDelete',
  'CronList',
  'RemoteTrigger',
  'ScheduleWakeup',
  'PushNotification',
  'PublishPlugin',
  'ShareOnboardingGuide',
  'DesignSync',
  'EnterWorktree',
  'ExitWorktree',
  'AskUserQuestion',
];

/**
 * PR 리뷰(REVIEW) 세션의 허용 목록 — 이것이 전부다. 이 상태에서 `cat`·`ls`·`wc`·`git branch -a`·`git ls-files`·`… | sort | uniq -c` 는
 * Claude Code 가 읽기 전용으로 통과시킨다(허용 불필요, 2.1.337 실측). `Bash(sort:*)`·`Bash(git branch:*)` 를 더하면
 * `sort -o 파일`·`git branch -m` 이 열리니 더하지 않는다.
 */
export const REVIEW_TOOLS: readonly string[] = [
  'Read',
  'Grep',
  'Glob',
  'Bash(git diff:*)',
  'Bash(git log:*)',
  'Bash(git show:*)',
  'Bash(git merge-base:*)',
  'Bash(git rev-parse:*)',
  'Bash(git blame:*)',
  'Bash(git status:*)',
];

/**
 * PR 리뷰 세션이 `Read` 로 열지 못하게 하는 홈의 흔한 비밀 자리(`~/` 는 Claude Code 권한 규칙에서 홈 기준 경로다).
 * 리뷰의 지적 요약은 사람 확인 없이 PR 코멘트로 나간다 — diff 에 심은 지시가 이런 파일을 읽어 요약에 싣게 하는 길을 좁힌다.
 * 목록에 없는 자리와 작업트리 밖의 다른 파일은 그대로 읽힌다(사고 막기지 보안 경계가 아니다).
 */
export const REVIEW_SECRET_READS: readonly string[] = [
  'Read(~/.ssh/**)',
  'Read(~/.config/gh/**)',
  'Read(~/.git-credentials)',
  'Read(~/.netrc)',
  'Read(~/.aws/**)',
  'Read(~/.claude/.credentials.json)',
  'Read(~/.npmrc)',
  'Read(~/.docker/config.json)',
];

/**
 * PR 리뷰 세션에만 더 금지하는 것: 밖으로 나가는 길(웹·gh·원격 git)과 작업트리 밖을 읽는 길. 리뷰는 이 PC 의 작업트리만 읽는다.
 * `git diff --no-index <파일> <파일>` 은 저장소와 무관한 두 파일을 견준다 — 허용한 `git diff` 로 아무 파일이나 읽게 된다(`.env` 금지도 비켜 간다).
 */
const REVIEW_DENIED: readonly string[] = [
  'WebFetch',
  'WebSearch',
  'Bash(gh:*)',
  'Bash(git push:*)',
  'Bash(git fetch:*)',
  'Bash(git pull:*)',
  'Bash(git diff --no-index:*)',
  'Bash(git diff * --no-index*)',
  ...REVIEW_SECRET_READS,
];

export function disallowedTools(stage: Stage, maintain: boolean, subagents: boolean, teams: boolean): string[] {
  const review = stage === 'REVIEW';
  // PowerShell: Bash 권한 패턴을 우회하는 도구(허용 목록에 없어도 실행된 실측)
  const deny: string[] = ['PowerShell', 'Read(./.env)', 'Read(**/.env)', 'Read(//**/.env)'];
  for (const command of ENV_READ_COMMANDS) {
    deny.push(`Bash(${command} *.env)`, `Bash(${command} *.env *)`);
  }
  if (stage !== 'FIX' && !maintain) {
    deny.push(...EDIT_TOOLS);
  }
  if (maintain) {
    deny.push('Bash(git push:*)');
    for (const api of MAINTAIN_DENIED_APIS) {
      deny.push(`Bash(curl *${api}*)`);
    }
  } else {
    // 로컬 API 는 플랫폼 관리 세션만 부른다
    deny.push('Bash(curl:*)', 'Bash(wget:*)');
  }
  if (review) {
    deny.push(...REVIEW_DENIED);
  }
  // PR 리뷰는 설정 토글과 무관하게 서브·팀 에이전트를 쓰지 않는다(리뷰 한 번이 에이전트 여럿으로 불어나지 않게)
  if (!subagents || review) {
    // Workflow 는 에이전트 여럿을 띄운다
    deny.push('Agent', 'Task', 'Workflow');
  }
  if (!teams || review) {
    // 환경변수만으로는 팀 도구가 사라지지 않는다(사용자 settings.json 이 우선) — 도구 금지가 실제 효과다
    deny.push('SendMessage', 'TeamCreate', 'TeamDelete');
  }
  deny.push(...OUT_OF_SCOPE_TOOLS);
  return deny;
}

/**
 * 허용 목록. 「확인 후 실행」이면 MCP 도구를 넣지 않는다 — 허용 목록의 도구는 확인을 거치지 않고 바로 돈다
 * (DB 쓰기 같은 MCP 호출도 화면에서 묻게).
 */
export function allowList(base: readonly string[] | null | undefined, mcpTools: readonly string[] | null | undefined, ask: boolean): string[] {
  const out = [...(base ?? [])];
  if (!ask && mcpTools != null) {
    out.push(...mcpTools);
  }
  return out;
}

export type SdkPermissionMode = 'bypassPermissions' | 'default' | 'acceptEdits' | 'dontAsk';

/**
 * 권한 방식.
 * - 「바로 실행」: `bypassPermissions`.
 * - 「확인 후 실행」: `default` — 허용되지 않은 호출이 확인 콜백으로 간다. `acceptEdits` 를 쓰면 편집이 묻지 않고 돈다.
 * - 그 밖의 수정 세션(수정 단계·플랫폼 관리): `acceptEdits` — 편집과 작업 폴더 안의 파일 명령(touch·mv·rm 등)은 그냥 돌고,
 *   나머지는 허용 목록에 있어야 한다.
 * - 읽기 전용 세션(분석·검증·질의·PR 리뷰): `dontAsk` — 허용 목록 밖은 모두 거부한다. `acceptEdits` 면 편집 도구를 금지해도
 *   `touch`·`rm` 같은 파일 명령이 허용 목록 없이 돈다(실측).
 */
export function permissionMode(permission: Permission | null | undefined, stage: Stage, maintain: boolean): SdkPermissionMode {
  if (permission?.mode === 'bypass') {
    return 'bypassPermissions';
  }
  if (permission?.mode === 'ask') {
    return 'default';
  }
  return stage === 'FIX' || maintain ? 'acceptEdits' : 'dontAsk';
}

/** 「확인 후 실행」에서 묻지 않고 도는 도구 이름: 허용 목록 중 이름만 적은 것(`Bash(git log:*)` 같은 범위 규칙은 빼고 묻는다). */
export function askFreeNames(allowed: readonly string[] | null | undefined): Set<string> {
  return new Set((allowed ?? []).filter((t) => /^[A-Za-z][A-Za-z0-9_]*$/.test(t)));
}

/** 검증 단계에만 붙는 안내. */
export function stageNote(stage: Stage): string {
  return stage === 'VERIFY' ? '당신은 수정 세션과 분리된 독립 리뷰어입니다. 파일을 수정하지 말고 읽기·실행·확인만 하세요.' : '';
}

/** 스킬을 고를 때 쓰는 단계 키. REVIEW 는 `review` 지만 리뷰 세션에는 스킬 안내를 싣지 않는다(맞춤 규칙은 규칙 차례의 프롬프트로만 간다). */
export function skillStageKey(stage: Stage, source: string): string {
  if (source === 'maintain' || source === 'workspace' || source === 'research') {
    return source;
  }
  return stage.toLowerCase();
}
