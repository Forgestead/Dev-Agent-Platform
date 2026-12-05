/**
 * 설정 화면의 구획. 주소 `#s=<id>` 가 고른다(없거나 모르는 값이면 첫 구획).
 * `#` 뒤는 질의 문자열로 읽는다 — 대상 프로젝트 구획은 `&p=<경로>` 로 그 프로젝트의 설정 칸을 연다(`projectOf`·`projectHash`).
 */
export const SECTIONS = [
  { id: 'system', label: '시스템' },
  { id: 'agent', label: '에이전트' },
  { id: 'projects', label: '대상 프로젝트' },
  { id: 'automation', label: '이슈 자동화' },
  { id: 'skills', label: '스킬' },
  { id: 'mcp', label: 'MCP' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

export function sectionOf(hash: string): SectionId {
  const id = new URLSearchParams(hash.replace(/^#/, '')).get('s');
  return SECTIONS.find((s) => s.id === id)?.id ?? 'system';
}

export const sectionHash = (id: SectionId): string => `#s=${id}`;

/** 주소에서 설정을 열 프로젝트(`&p=owner%2Frepo`). 없거나 빈 값이면 null. */
export function projectOf(hash: string): string | null {
  const p = new URLSearchParams(hash.replace(/^#/, '')).get('p');
  return p === null || p.trim() === '' ? null : p.trim();
}

/** 그 프로젝트의 설정 칸을 여는 주소 조각. */
export const projectHash = (path: string): string => `#s=projects&p=${encodeURIComponent(path)}`;
