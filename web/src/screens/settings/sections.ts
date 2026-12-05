/**
 * 설정 화면의 구획. 주소 `#s=<id>` 가 고른다(없거나 모르는 값이면 첫 구획).
 * `#` 뒤는 질의 문자열로 읽는다 — 구획 안에서 더 고른 것을 `&` 로 함께 실을 자리다(다음 단계가 쓸 자리, 예 `#s=projects&p=owner%2Frepo`).
 */
export const SECTIONS = [
  { id: 'system', label: '시스템' },
  { id: 'agent', label: '에이전트' },
  { id: 'projects', label: '대상 프로젝트' },
  { id: 'skills', label: '스킬' },
  { id: 'mcp', label: 'MCP' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

export function sectionOf(hash: string): SectionId {
  const id = new URLSearchParams(hash.replace(/^#/, '')).get('s');
  return SECTIONS.find((s) => s.id === id)?.id ?? 'system';
}

export const sectionHash = (id: SectionId): string => `#s=${id}`;
