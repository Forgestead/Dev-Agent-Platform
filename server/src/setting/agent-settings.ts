import type { AgentConfig } from '../config/config.ts';
import type { Settings } from './settings.ts';

/** 단계별 모델·노력. 플랫폼 탭 「에이전트 설정」에서 바꾼 값(`bot_setting`)이 `.env` 보다 먼저다. */
export interface AgentModels {
  /** 기획(분석) */
  readonly designModel: string;
  readonly designEffort: string;
  /** 개발(수정) */
  readonly devModel: string;
  readonly devEffort: string;
  /** 테스트(검증) */
  readonly verifyModel: string;
  readonly verifyEffort: string;
}

/** 엔진이 실행마다 읽는 런타임 설정. */
export interface AgentSettings {
  models(): AgentModels;
  /** 서브 에이전트 허용(기본 켜짐). */
  subagents(): boolean;
  /** 팀 에이전트 허용(기본 켜짐). */
  teams(): boolean;
}

export function agentSettings(settings: Settings, config: AgentConfig): AgentSettings {
  const text = (key: string, fallback: string) => {
    const value = settings.get(key);
    return value === null || value.trim() === '' ? fallback : value.trim();
  };
  // 꺼짐으로 저장된 것만 끈다(값이 없거나 다른 글이면 켜짐)
  const on = (key: string) => (settings.get(key) ?? '').trim().toLowerCase() !== 'false';
  return {
    models: () => {
      const devModel = text('agent_dev_model', config.model);
      const devEffort = text('agent_dev_effort', config.effort);
      return {
        devModel,
        devEffort,
        designModel: text('agent_design_model', devModel),
        designEffort: text('agent_design_effort', devEffort),
        // 테스트 모델의 초기값은 `.env` 의 개발 모델이다(화면에서 바꾼 개발 모델을 따라가지 않는다 — Java 판과 같다)
        verifyModel: text('agent_verify_model', config.verifyModel ?? config.model),
        verifyEffort: text('agent_verify_effort', config.verifyEffort),
      };
    },
    subagents: () => on('agent_subagents'),
    teams: () => on('agent_teams'),
  };
}
