import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import type { maintainTurn } from '../db/schema.ts';

/** 플랫폼 관리 대화의 요청 1건(`maintain_turn` 한 행). */
export type MaintainTurn = typeof maintainTurn.$inferSelect;

export const NEW = 'NEW';
export const RUNNING = 'RUNNING';
export const DONE = 'DONE';
export const FAILED = 'FAILED';
export const ABORTED = 'ABORTED';

/** 이벤트 버스의 세션 id 공간: 차례 id + 20억(질의는 10억, 작업 공간은 30억). */
export const EVENT_BASE = 2_000_000_000;
export const MODELS: readonly string[] = ['fable', 'opus', 'sonnet', 'haiku'];
/** 엔진에 넘기는 실행 출처 — 엔진이 이 값으로 git push·작업 공간 API 호출을 막고 사용자 MCP 를 싣지 않는다. */
export const SOURCE = 'maintain';

export function eventId(turnId: number): number {
  return EVENT_BASE + turnId;
}

export function isActive(t: Pick<MaintainTurn, 'state'>): boolean {
  return t.state === NEW || t.state === RUNNING;
}

/**
 * 플랫폼 소스 저장소인가: git 저장소이고 TypeScript 백엔드의 소스(`server/src/main.ts`)가 있다. 실행 파일만 받은 설치에는 없다.
 * (Java 판은 `build.gradle` · `src/main/java` 를 봤다 — 전환 동안 이 저장소에는 둘 다 있다.)
 */
export function isSourceRepo(dir: string | null | undefined): boolean {
  if (dir == null || dir === '') {
    return false;
  }
  try {
    return existsSync(join(dir, '.git')) && statSync(join(dir, 'server', 'src', 'main.ts')).isFile();
  } catch {
    return false;
  }
}

/** `git status --porcelain=v1 -b` 해석 결과. */
export interface RepoState {
  readonly branch: string;
  readonly upstream: string | null;
  readonly ahead: number;
  readonly behind: number;
  /** upstream 이 원격에서 지워졌다(`[gone]` — 병합 뒤 브랜치 삭제). 올릴 커밋이 있어도 ahead 는 0 으로 나온다. */
  readonly gone: boolean;
  readonly files: string[];
}

const HEAD_LINE = /^## (?:No commits yet on )?(.+?)(?:\.\.\.(\S+))?(?: \[(.+)])?$/;

/** 첫 줄 "## main...origin/main [ahead 2, behind 1]" + 변경 파일 줄("XY 경로"). */
export function parseStatus(porcelain: string | null | undefined): RepoState {
  let branch = '';
  let upstream: string | null = null;
  let ahead = 0;
  let behind = 0;
  let gone = false;
  const files: string[] = [];
  for (const line of (porcelain ?? '').split('\n')) {
    const l = line.trimEnd();
    if (l === '') {
      continue;
    }
    if (l.startsWith('## ')) {
      const m = HEAD_LINE.exec(l);
      if (m !== null) {
        branch = m[1]!;
        upstream = m[2] ?? null;
        const ab = m[3] ?? '';
        ahead = Number(/ahead (\d+)/.exec(ab)?.[1] ?? 0);
        behind = Number(/behind (\d+)/.exec(ab)?.[1] ?? 0);
        gone = /\bgone\b/.test(ab);
      }
      continue;
    }
    files.push(l.length > 3 ? l.slice(3) : l);
  }
  return { branch, upstream, ahead, behind, gone, files };
}

/** 앞뒤 공백을 지우고 `max` 자를 넘으면 자른다. */
export function abbreviate(s: string | null | undefined, max: number): string {
  const t = (s ?? '').trim();
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

/** 화면용 차례 모양(Java 가 `MaintainTurn` 을 그대로 직렬화한 것과 같은 키 — 시각은 ISO 글). */
export function turnView(t: MaintainTurn): Record<string, unknown> {
  const iso = (d: Date | null) => (d === null ? null : d.toISOString());
  return {
    id: t.id,
    threadId: t.threadId,
    question: t.question,
    answerMd: t.answerMd,
    state: t.state,
    claudeSessionId: t.claudeSessionId,
    model: t.model,
    lastError: t.lastError,
    turns: t.turns,
    inputTokens: t.inputTokens,
    outputTokens: t.outputTokens,
    elapsedMs: t.elapsedMs,
    createdAt: iso(t.createdAt),
    startedAt: iso(t.startedAt),
    finishedAt: iso(t.finishedAt),
    updatedAt: iso(t.updatedAt),
    active: isActive(t),
  };
}
