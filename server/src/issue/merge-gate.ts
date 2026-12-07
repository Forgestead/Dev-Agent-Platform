/**
 * 자동 병합 관문(3.7.0)의 위험 규칙 — 순수 함수 자리.
 *
 * 지금은 화면 계약(`IssueAutomationView.riskPathsBuiltin`)을 채우는 자리만 있다. 고정 목록·패턴 규칙(`normalizeRiskPattern`)·
 * 판정은 서버 갈래가 여기에 넣는다.
 */

/** 코드에 박힌 위험 경로(지울 수 없다 — 사용자는 `issue_risk_paths` 로 더하기만 한다). 지금은 빈 목록이다. */
export const RISK_PATHS_BUILTIN: readonly string[] = [];
