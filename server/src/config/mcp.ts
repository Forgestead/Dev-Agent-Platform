import { parseBool } from './issue.ts';

/**
 * 사용자 정의 MCP 서버 설정(`MCP_*`). 서버는 화면(플랫폼 탭)에서 등록하고(DB), 여기에는 켜고 끄는 값과 자리표시자 값 읽기만 둔다.
 * 키는 Java 판(`McpProperties`)과 같다.
 */
export interface McpConfig {
  /** 사용자 정의 MCP 기능 전체(`MCP_ENABLED`). 끄면 등록한 서버를 어느 세션에도 싣지 않는다(목록·등록·삭제는 그대로). */
  readonly enabled: boolean;
  /**
   * 서버를 따로 고르지 않는 세션(이슈 에이전트·질의)에 사용 중인 서버를 전부 실을지(`MCP_AGENT_ENABLED`).
   * 작업 공간처럼 세션마다 서버를 고르는 경우는 이 값과 무관하다.
   */
  readonly agentEnabled: boolean;
  /**
   * `${이름}` 자리표시자의 값: OS 환경변수 → `.env`(기동 때 읽은 것 — 바꾸면 재시작). 값은 세션 환경으로만 넘기고
   * 로그·응답·오류 글에 싣지 않는다.
   */
  readonly env: (name: string) => string | undefined;
}

/** @param get 설정값 읽기(`loadConfig` 의 것 — OS 환경변수가 먼저, 없으면 `.env`). 자리표시자 값도 이것으로 읽는다. */
export function mcpConfig(get: (key: string) => string | undefined): McpConfig {
  return {
    enabled: parseBool('MCP_ENABLED', get('MCP_ENABLED'), true),
    agentEnabled: parseBool('MCP_AGENT_ENABLED', get('MCP_AGENT_ENABLED'), true),
    env: get,
  };
}
