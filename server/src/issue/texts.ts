import {
  ANALYZING,
  CI_WAIT,
  DESIGN_WAIT,
  FIXING,
  type IssueSession,
  MERGE_WAIT,
  MERGING,
  NEW,
  PR_FIXING,
  PREPARING,
  PUSHING,
  READY,
  REVIEW_WAIT,
  VERIFYING,
  sessionRef,
} from './session.ts';

/**
 * 이슈 에이전트의 순수 함수 모음(상태·의존성 없음): 자기 대화 답변 해석, 작업 유형·커밋 제목 규칙,
 * 보고서 절 추출, 참고 저장소 표기 해석, 글 도우미.
 */

/** 스캔 라벨이 설정돼 있는지. 비면 열린 이슈 전부가 대상이 되므로 스캔하지 않는다. */
export function hasScanLabel(label: string | null | undefined): boolean {
  return label != null && label.trim() !== '';
}

export const APPROVE: ReadonlySet<string> = new Set([
  '진행', '진행해', '진행해줘', '진행해주세요', '진행하자', '진행할게', '승인', '승인해', '승인해줘', '승인합니다',
  'ok', 'okay', '네', '예', '응', '좋아', '좋아요', '좋습니다', 'go', '확인', '그대로', '그대로진행', '그대로진행해',
  'yes', 'y', 'lgtm', 'ㅇㅋ', 'ㄱㄱ', '고', '푸시', '푸시해', '푸쉬', '커밋', '커밋해', '적용', '적용해', '반영', '반영해',
]);
export const ABORT: ReadonlySet<string> = new Set([
  '중단', '중단해', '취소', '취소해', '보류', '보류해', '스킵', 'skip', 'stop', '그만', '중지', '패스', 'pass',
  '안해', '하지마', '하지마세요', 'abort', 'cancel',
]);
export const STATUS: ReadonlySet<string> = new Set(['상태', 'status', '진행상황', '현황']);
export const DIFF: ReadonlySet<string> = new Set(['diff', '디프', '변경내용', '변경내용보여줘', '코드보여줘', 'diff보여줘']);
/** 자기 대화에서 피드백 문장을 보낼 때 붙이는 접두어(대시보드 입력은 접두어 없이 전부 피드백). */
const FEEDBACK_PREFIX: readonly string[] = ['피드백:', '피드백 :', '피드백：', '피드백 ', 'fb:', 'fb ', 'feedback:', 'feedback '];

/** 리뷰 대기에서 코드 수정 없이 검증(플랫폼 검사 + 독립 리뷰)만 다시 돌리는 명령. 「검증만 한번 더 부탁해」 같은 문장도 받는다. */
const VERIFY_ONLY = /(재검증|검증|verify|recheck|리뷰만)/;
const CHANGE_WORDS = /(수정|고쳐|고치|바꿔|바꾸|변경|추가|삭제|제거|구현|반영|적용|리팩터|리팩토|rename|fix|change|add|remove)/;
/** 잘못된 것을 짚는 말. 「검증 로직이 틀렸어요」「입력값 검증이 빠졌어요」는 검증을 다시 돌려 달라는 말이 아니라 피드백이다. */
const COMPLAINT_WORDS = /(틀렸|틀린|틀림|빠졌|빠진|빠져|누락|잘못|오류|에러|버그|문제|이상하|이상해|안\s?돼|안\s?됨|안\s?되|없어|없네|없다|없음|왜|wrong|missing|bug|error|broken)/;

/**
 * 「검증만 한번 더」「재검증」처럼 검증 재실행만 바라는 짧은 문장인지. 수정을 뜻하는 말이나 잘못을 짚는 말이 섞이면 피드백이고,
 * 「피드백:」 을 붙여 쓴 글은 언제나 피드백이다.
 */
export function isVerifyOnly(text: string | null | undefined): boolean {
  const t = (text ?? '').trim();
  if (t === '' || t.length > 60 || hasFeedbackPrefix(t)) {
    return false;
  }
  const lower = t.toLowerCase();
  return VERIFY_ONLY.test(lower) && !CHANGE_WORDS.test(lower) && !COMPLAINT_WORDS.test(lower);
}

/** 「피드백: …」처럼 피드백이라고 밝혀 쓴 글인지. */
export function hasFeedbackPrefix(text: string | null | undefined): boolean {
  const lower = (text ?? '').trim().toLowerCase();
  return FEEDBACK_PREFIX.some((prefix) => lower.startsWith(prefix));
}

type SessionRefFields = Pick<IssueSession, 'id' | 'projectPath' | 'issueNumber'>;

/**
 * 글 앞의 세션 참조를 떼어 낸다: `#1 진행`, `shop#1 피드백: …`, `acme/shop#1 중단`.
 * 참조가 없거나 대기 세션과 맞지 않으면 null. 같은 번호의 이슈가 두 프로젝트에 대기 중이면 프로젝트까지 써야 한다.
 */
export function splitSessionRef(text: string | null | undefined, waiting: readonly SessionRefFields[]): { sessionId: number; rest: string } | null {
  if (text == null) {
    return null;
  }
  const m = /^\s*([A-Za-z0-9_.\-/]*)#(\d+)\s*[:：,]?\s*(.*)$/s.exec(text);
  if (m === null) {
    return null;
  }
  const path = m[1]!.toLowerCase();
  const iid = Number(m[2]);
  const hits = waiting.filter((w) => {
    const project = w.projectPath.toLowerCase();
    return w.issueNumber === iid && (path === '' || project === path || project.endsWith(`/${path}`));
  });
  if (hits.length !== 1) {
    return null;
  }
  return { sessionId: hits[0]!.id, rest: m[3]!.trim() };
}

/** 중단 대상 목록에서 사람이 읽는 상태 말(대기열 NEW·PREPARING·READY 는 따로 구분). */
export function abortStateLabel(state: string | null | undefined): string {
  switch (state ?? '') {
    case NEW:
      return '대기열';
    case PREPARING:
      return '선분석 중';
    case READY:
      return '선분석 완료';
    case ANALYZING:
      return '분석 중';
    case DESIGN_WAIT:
      return '설계 확인 대기';
    case FIXING:
      return '수정 중';
    case VERIFYING:
      return '검증 중';
    case REVIEW_WAIT:
      return '리뷰 확인 대기';
    case PUSHING:
      return '푸시 중';
    case CI_WAIT:
      return 'CI 확인 중';
    case PR_FIXING:
      return 'PR 수정 중';
    case MERGE_WAIT:
      return '병합 대기';
    case MERGING:
      return '병합 중';
    default:
      return state ?? '';
  }
}

/** 대상 없이 온 중단이 2건 이상에 걸릴 때의 안내: 「중단할 대상을 지정하세요(예: 이슈 중단 shop#1)」 + `ref (상태)` 목록. */
export function abortChooseText(targets: readonly Pick<IssueSession, 'projectPath' | 'issueNumber' | 'state'>[]): string {
  const list = targets.map((t) => `${sessionRef(t)} (${abortStateLabel(t.state)})`).join(', ');
  return `중단할 대상을 지정하세요(예: 이슈 중단 ${sessionRef(targets[0]!)}) — 대상 ${targets.length}건: ${list}`;
}

/**
 * 자기 대화의 글을 답변으로 읽는다. 받는 것: 명령 낱말(진행·승인·중단·diff·상태…), 「이슈 …」 명령, 「피드백: 문장」(접두어 뒤 문장이 피드백).
 * 그 밖(스티커·잡담·접두어 없는 문장)은 null — 부르는 쪽이 무시한다. 명령은 원문 그대로 돌려준다.
 */
export function parseSelfReply(text: string | null | undefined): string | null {
  const t = (text ?? '').trim();
  if (t === '') {
    return null;
  }
  const key = norm(t);
  if (APPROVE.has(key) || ABORT.has(key) || STATUS.has(key) || DIFF.has(key)) {
    return t;
  }
  if (t === '이슈' || t.startsWith('이슈 ')) {
    return t;
  }
  if (isVerifyOnly(t)) {
    return t; // 「검증」「재검증」「검증만 한번 더」 — 접두어 없이 명령으로 받는다
  }
  const lower = t.toLowerCase();
  for (const prefix of FEEDBACK_PREFIX) {
    if (lower.startsWith(prefix)) {
      const body = t.slice(prefix.length).trim();
      return body === '' ? null : body;
    }
  }
  return null;
}

/** 스티커(`(충격_우람)`)나 짧은 추임새가 아니라 사람이 쓴 문장처럼 보이는지 — 무시했다는 안내를 보낼지 정한다. */
export function looksLikeSentence(text: string | null | undefined): boolean {
  const t = (text ?? '').trim();
  if (t.length < 8) {
    return false;
  }
  if (t.startsWith('(') && t.endsWith(')') && !t.includes(' ')) {
    return false; // 메신저 스티커 표기
  }
  return (t.match(/[\p{L}\p{N}]/gu) ?? []).length >= 6;
}

const WORK_TYPE_ALIAS: Readonly<Record<string, string>> = {
  기능: 'feature',
  feat: 'feature',
  버그: 'fix',
  수정: 'fix',
  리팩토링: 'refactor',
  리팩터링: 'refactor',
  문서: 'doc',
  docs: 'doc',
  긴급: 'hotfix',
  핫픽스: 'hotfix',
};

/** `## 작업 유형` 절의 첫 낱말(feature·fix·refactor·doc·hotfix, 한글 표기도 받는다). 없으면 null. */
export function parseWorkType(design: string | null | undefined, allowed: readonly string[]): string | null {
  if (design == null) {
    return null;
  }
  const sec = section(design, '작업 유형');
  if (sec === design.trim()) {
    return null; // 절 없음
  }
  const first = (sec.split('\n').map((l) => l.trim()).find((l) => l !== '') ?? '').toLowerCase();
  for (const token of first.split(/[^a-z0-9가-힣]+/)) {
    if (token === '') {
      continue;
    }
    const type = Object.hasOwn(WORK_TYPE_ALIAS, token) ? WORK_TYPE_ALIAS[token]! : token;
    if (allowed.includes(type)) {
      return type;
    }
  }
  return null;
}

/**
 * 푸시할 브랜치 이름 정하기: 원격에 같은 이름이 있으면(사람이 쓰는 중이거나 다시 실행) 덮지 않고 `-ai`,
 * 그것도 있으면 `-ai-r<MMddHHmm>`(이 PC 의 시각)으로 구분한다.
 */
export async function uniqueBranch(branch: string, remoteExists: (branch: string) => boolean | Promise<boolean>, now: Date): Promise<string> {
  if (!(await remoteExists(branch))) {
    return branch;
  }
  const alt = `${branch}-ai`;
  if (!(await remoteExists(alt))) {
    return alt;
  }
  const two = (n: number) => String(n).padStart(2, '0');
  return `${alt}-r${two(now.getMonth() + 1)}${two(now.getDate())}${two(now.getHours())}${two(now.getMinutes())}`;
}

const COMMIT_TYPES = 'feat|fix|docs|style|refactor|test|chore';
const CONVENTIONAL = new RegExp(`^(${COMMIT_TYPES})(\\([^)]*\\))?!?:\\s.*$`, 'i');
const LOOSE_TYPE = new RegExp(`^(${COMMIT_TYPES})(\\([^)]*\\))?\\s*[:：]\\s*`, 'i');

/** 커밋 첫 줄을 컨벤션(`feat|fix|docs|style|refactor|test|chore: 제목`)으로. 타입이 없으면 작업 유형에서 미루어 붙인다. */
export function conventionalTitle(title: string | null | undefined, workType: string | null | undefined): string {
  const t = (title ?? '').trim();
  if (CONVENTIONAL.test(t)) {
    return t;
  }
  return `${commitTypeFor(workType)}: ${t.replace(LOOSE_TYPE, '')}`;
}

/** 작업 유형 → 커밋 타입(feature→feat, doc→docs, refactor→refactor, 그 밖은 fix). */
export function commitTypeFor(workType: string | null | undefined): string {
  switch (workType ?? '') {
    case 'feature':
      return 'feat';
    case 'refactor':
      return 'refactor';
    case 'doc':
      return 'docs';
    default:
      return 'fix';
  }
}

/**
 * 커밋 메시지에 이 이슈를 닫는 GitHub 낱말(Closes·Fixes·Resolves·Implements #n)이 있는지.
 * 번호만 언급했거나(`Refs #1`) 다른 번호의 앞부분과 겹치면(`#12` 안의 `#1`) 닫는 것으로 치지 않는다.
 */
export function closesIssue(message: string | null | undefined, iid: number): boolean {
  if (message == null || !Number.isSafeInteger(iid)) {
    return false;
  }
  return new RegExp(`\\b(clos(e[sd]?|ing)|fix(e[sd]|ing)?|resolv(e[sd]?|ing)|implement(s|ed|ing)?):?\\s+#${iid}(?!\\d)`, 'i').test(message);
}

/** 피드백 문장에서 `작업 유형: xxx` / `유형: xxx` 부분만 뽑는다(없으면 빈 글). */
export function feedbackTypeLine(feedback: string | null | undefined): string {
  if (feedback == null) {
    return '';
  }
  return /(?:작업\s*)?유형\s*[:：]\s*([A-Za-z가-힣]+)/.exec(feedback)?.[1] ?? '';
}

export function lastLine(s: string | null | undefined): string {
  if (s == null || s.trim() === '') {
    return '(변경 없음)';
  }
  const lines = s.trim().split('\n');
  return lines[lines.length - 1]!.trim();
}

/** 참고 저장소 한 건. `branch` 가 null 이면 그 프로젝트의 기본 브랜치. */
export interface ReferenceRepo {
  readonly path: string;
  readonly branch: string | null;
}

const HEADING = /^\s*#{1,6}\s*(.*)$/;
const REPO_MENTION =
  /`?([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+)`?(?:\s*(?:@([A-Za-z0-9_./-]+)|\*\*([A-Za-z0-9_./-]+)\*\*|([A-Za-z0-9_./-]+)\s*브랜치))?/g;
const FILE_LIKE = /\.(java|md|xml|yml|yaml|jsp|js|gradle|kt|properties)$/;

/**
 * 이슈 본문의 「참고 저장소」 절에서 `owner/repo`(+ 브랜치)를 뽑는다. 브랜치 표기는 `` `owner/repo` **main** ``,
 * `owner/repo@main`, `owner/repo main 브랜치` 를 받는다.
 * 절 제목은 「참고 저장소」나 `reference repo` 가 든 마크다운 제목이고, 다음 제목 전까지를 본다.
 */
export function parseReferenceRepos(description: string | null | undefined): ReferenceRepo[] {
  const out: ReferenceRepo[] = [];
  if (description == null || description.trim() === '') {
    return out;
  }
  let inSection = false;
  for (const line of description.split(/\r?\n/)) {
    const heading = HEADING.exec(line);
    if (heading !== null) {
      const title = heading[1]!.toLowerCase();
      inSection = title.includes('참고 저장소') || title.includes('참고저장소') || title.includes('reference repo');
      continue;
    }
    if (!inSection) {
      continue;
    }
    for (const m of line.matchAll(REPO_MENTION)) {
      const path = m[1]!;
      if (path.includes('..') || path.endsWith('.')) {
        continue; // `resources/.../dsl` 같은 생략 표기
      }
      if (FILE_LIKE.test(path) || path.startsWith('src/') || path.startsWith('docs/') || path.startsWith('jobs/') || path.startsWith('http')) {
        continue; // 파일 경로·URL 은 저장소가 아니다
      }
      if (!out.some((r) => r.path === path)) {
        out.push({ path, branch: m[2] ?? m[3] ?? m[4] ?? null });
      }
    }
  }
  return out;
}

export function askDesign(): string {
  return '👉 답변: 「진행」(설계대로 수정) / 「중단」 / 「피드백: …」(설계에 반영) — 그 외 메시지는 무시';
}

export function askReview(): string {
  return '👉 답변: 「진행」(브랜치 생성·커밋·푸시) / 「검증」(수정 없이 검증만 다시) / 「diff」(전체 diff 보기) / 「중단」 / 「피드백: …」(추가 수정) — 그 외 메시지는 무시';
}

/** 에이전트가 쓴 진짜 보고인지(`## 변경 요약` 절이 있고 중단 안내만 있는 것이 아닌지). */
export function hasRealSummary(summary: string | null | undefined): boolean {
  if (summary == null || summary.trim() === '') {
    return false;
  }
  const body = sectionBody(summary, '변경 요약');
  return body !== null && body !== '' && !body.startsWith('⏱');
}

/**
 * 설계안을 사람 확인 없이 넘겨도 되는지(설계 확인 자동): `## 확인 필요` 절이 **있고** 그 본문이 비었거나 「없음」뿐이다
 * (앞뒤 공백·마침표·`-` 허용). 절이 없으면 false — `section()` 은 절이 없으면 글 전체를 돌려주므로 그것으로 판정하지 않는다.
 */
export function designNeedsNoConfirm(design: string | null | undefined): boolean {
  if (design == null) {
    return false;
  }
  const body = sectionBody(design, '확인 필요');
  return body !== null && /^[\s.-]*(?:없음)?[\s.-]*$/.test(body);
}

/** `## 제목` 절의 본문(없으면 글 전체). */
export function section(text: string | null | undefined, title: string): string {
  if (text == null) {
    return '';
  }
  return sectionBody(text, title) ?? text.trim();
}

function sectionBody(text: string, title: string): string | null {
  const m = new RegExp(`^##\\s*${escapeRegExp(title)}\\s*$\\n?(.*?)(?=^##\\s|(?![\\s\\S]))`, 'ms').exec(text);
  return m === null ? null : m[1]!.trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function firstLine(s: string): string {
  const i = s.indexOf('\n');
  return (i < 0 ? s : s.slice(0, i)).trim();
}

/** 뜻을 견줄 때 쓰는 정규화: 소문자, 공백·구두점 제거. */
export function norm(s: string | null | undefined): string {
  return s == null ? '' : s.toLowerCase().replace(/[\s.!~?,。、"'`「」]+/g, '');
}

export function abbreviate(s: string | null | undefined, n: number): string {
  if (s == null) {
    return '';
  }
  return s.length > n ? `${s.slice(0, n)}…` : s;
}
