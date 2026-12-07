import { afterEach, describe, expect, test } from 'bun:test';
import { tmpdir } from 'node:os';

import { loadConfig } from '../src/config/config.ts';
import { type AppDatabase, openMemoryDatabase } from '../src/db/database.ts';
import { agentSettingsRoutes } from '../src/http/agent-settings-routes.ts';
import { createHandler } from '../src/http/app.ts';
import { agentSettings } from '../src/setting/agent-settings.ts';
import { Settings } from '../src/setting/settings.ts';

let database: AppDatabase;
afterEach(() => database?.close());

const config = loadConfig({ ISSUE_AGENT_MODEL: 'sonnet', ISSUE_AGENT_EFFORT: 'medium' }, new Map(), tmpdir());
const BASE = `http://127.0.0.1:${config.port}`;

function setup() {
  database = openMemoryDatabase();
  const settings = new Settings(database.db);
  const agent = agentSettings(settings, config.agent);
  const handler = createHandler(config, { routes: [agentSettingsRoutes(agent)] });
  const call = async (method: string, path: string, form?: Record<string, string>) => {
    const init: RequestInit = { method };
    if (form !== undefined) {
      init.body = new URLSearchParams(form).toString();
      init.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    }
    const res = await handler(new Request(BASE + path, init));
    return { status: res.status, body: (await res.json()) as any };
  };
  return { agent, settings, call };
}

describe('에이전트 설정 화면 API', () => {
  test('모델 조회·저장(기획 값이 없으면 개발 값), 잘못된 값은 저장하지 않는다', async () => {
    const { agent, call } = setup();
    expect((await call('GET', '/api/agent-models')).body).toEqual({
      designModel: 'sonnet',
      designEffort: 'medium',
      devModel: 'sonnet',
      devEffort: 'medium',
      verifyModel: 'sonnet',
      verifyEffort: 'medium',
      reviewModel: 'sonnet',
      reviewEffort: 'medium',
      models: ['fable', 'opus', 'sonnet', 'haiku'],
      efforts: ['low', 'medium', 'high'],
      fallback: 'opus',
      subagents: true,
      teams: true,
    });
    expect((await call('POST', '/api/agent-models', { devModel: ' Opus ', devEffort: 'HIGH', verifyModel: 'haiku', verifyEffort: 'low' })).body).toEqual({
      result: '저장했습니다: 기획  Opus /HIGH · 개발  Opus /HIGH · 테스트 haiku/low · 리뷰 haiku/low (다음 실행부터 적용, 사용 불가 모델은 opus 로 대체)',
    });
    // 리뷰 칸 없이 저장하면(옛 화면) 리뷰는 저장하지 않는다 — 계속 테스트 값을 따른다
    expect(agent.models()).toEqual({ designModel: 'opus', designEffort: 'high', devModel: 'opus', devEffort: 'high', verifyModel: 'haiku', verifyEffort: 'low', reviewModel: 'haiku', reviewEffort: 'low' });
    expect((await call('POST', '/api/agent-models', { devModel: 'gpt', devEffort: 'low', verifyModel: 'haiku', verifyEffort: 'low' })).body).toEqual({
      result: '모델은 [fable, opus, sonnet, haiku] 중 하나여야 합니다: gpt',
    });
    expect((await call('POST', '/api/agent-models', { devModel: 'opus', devEffort: 'max', verifyModel: 'haiku', verifyEffort: 'low', designModel: 'fable' })).body).toEqual({
      result: '노력 단계는 [low, medium, high] 중 하나여야 합니다: max',
    });
    expect(agent.models().designModel).toBe('opus'); // 거부된 저장은 반영하지 않는다
    expect((await call('POST', '/api/agent-models', { devModel: 'opus' })).status).toBe(400);
  });

  test('서브·팀 에이전트 토글', async () => {
    const { agent, settings, call } = setup();
    expect((await call('POST', '/api/agent-subagents', { on: 'false' })).body).toEqual({ result: '서브 에이전트 금지 (다음 실행부터)' });
    expect((await call('POST', '/api/agent-teams', { on: 'false' })).body).toEqual({ result: '팀 에이전트 금지 (다음 실행부터)' });
    expect([agent.subagents(), agent.teams(), settings.get('agent_subagents')]).toEqual([false, false, 'false']);
    expect((await call('POST', '/api/agent-teams', { on: 'true' })).body.result).toStartWith('팀 에이전트 허용');
    expect(agent.teams()).toBe(true);
    expect((await call('POST', '/api/agent-teams', {})).status).toBe(400);
    // 빈 값은 「끔」으로 읽지 않고 거부한다(Java @RequestParam boolean 과 같다)
    expect((await call('POST', '/api/agent-subagents', { on: '' })).status).toBe(400);
    expect(agent.subagents()).toBe(false); // 앞에서 끈 그대로(바뀌지 않았다)
    expect((await call('POST', '/api/agent-subagents', { on: 'true' })).status).toBe(200);
    expect((await call('POST', '/api/agent-subagents', { on: ' ' })).status).toBe(400);
    expect(agent.subagents()).toBe(true);
  });
});
