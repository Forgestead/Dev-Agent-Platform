import type { researchJob } from '../db/schema.ts';

/**
 * 질의 1건(= 스레드의 한 항목, `research_job` 행). 첫 질문이 루트(`rootId` = 자기 id)이고, 후속 질문은
 * `parentId`·`rootId` 로 묶여 루트의 세션을 이어 쓴다. 상태: NEW → RUNNING → DONE / FAILED / ABORTED.
 */
export type ResearchJob = typeof researchJob.$inferSelect;

export const NEW = 'NEW';
export const RUNNING = 'RUNNING';
export const DONE = 'DONE';
export const FAILED = 'FAILED';
export const ABORTED = 'ABORTED';

/** 결과 형식: 조사 문서. */
export const KIND_DOC = 'doc';
/** 결과 형식: GitHub 이슈 초안(화면에서 「이슈로 등록」). */
export const KIND_ISSUE = 'issue';

export const MODELS: readonly string[] = ['fable', 'opus', 'sonnet', 'haiku'];
export const EFFORTS: readonly string[] = ['low', 'medium', 'high'];

/** 이벤트의 세션 id 공간 분리: 질의 id + 10억(이슈 세션의 이벤트와 같은 테이블·같은 스트림을 쓴다). */
export const EVENT_BASE = 1_000_000_000;

export function eventId(jobId: number): number {
  return EVENT_BASE + jobId;
}

export function isActive(job: Pick<ResearchJob, 'state'>): boolean {
  return job.state === NEW || job.state === RUNNING;
}

export function isIssueDraft(job: Pick<ResearchJob, 'kind'>): boolean {
  return job.kind === KIND_ISSUE;
}

/** 쉼표로 이은 프로젝트 항목(`group/repo` 또는 `group/repo@branch`)을 목록으로. */
export function projectList(projects: string | null | undefined): string[] {
  return (projects ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

/** 화면에 내려가는 모양(시각은 ISO 문자열, 파생 값 `active` 포함 — Java 의 JSON 과 같다). */
export interface ResearchJobView extends Omit<ResearchJob, 'createdAt' | 'startedAt' | 'finishedAt' | 'updatedAt'> {
  readonly createdAt: string;
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
  readonly updatedAt: string;
  readonly active: boolean;
}

export function jobView(job: ResearchJob): ResearchJobView {
  return {
    ...job,
    createdAt: job.createdAt.toISOString(),
    startedAt: job.startedAt?.toISOString() ?? null,
    finishedAt: job.finishedAt?.toISOString() ?? null,
    updatedAt: job.updatedAt.toISOString(),
    active: isActive(job),
  };
}
