import { describe, expect, test } from 'bun:test';

import { accessConfig } from '../src/config/config.ts';
import {
  type AccessRules,
  checkAccess,
  fromPage,
  hostAllowed,
  REJECT_BODY,
  REJECT_HOST_BODY,
} from '../src/http/access-control.ts';

const PORT = 8777;
const SERVE = 'https://host.example.ts.net:8443';

function rules(origins?: string, hosts?: string): AccessRules {
  return { ...accessConfig(origins, hosts), port: PORT };
}

function req(method: string, path: string, origin?: string | null, host?: string): Request {
  const headers = new Headers();
  if (origin != null) {
    headers.set('Origin', origin);
  }
  if (host !== undefined) {
    headers.set('Host', host);
  }
  return new Request(`http://localhost:${PORT}${path}`, { method, headers });
}

const passed = (r: Response | null) => r === null;

describe('Origin 확인', () => {
  test('신뢰하지 않는 Origin 의 POST 는 403', async () => {
    const res = checkAccess(req('POST', '/api/skills', 'https://evil.example'), rules(''));
    expect(res?.status).toBe(403);
    expect(await res?.text()).toContain('"ok":false');
    expect(res?.headers.get('Content-Type')).toStartWith('application/json');
  });

  test('상태를 바꾸는 메서드는 모두 확인한다', () => {
    for (const m of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = checkAccess(req(m, '/api/anything', 'http://attacker.example:8777'), rules(''));
      expect(res?.status, m).toBe(403);
    }
  });

  test('문자열 null, 포트가 다른 루프백, 비슷하게 생긴 Origin 은 거부', () => {
    const lookalikes = [
      'null',
      'http://127.0.0.1:9999',
      'http://localhost',
      `${SERVE}/`,
      'https://host.example.ts.net:8443.evil.com',
    ];
    for (const o of lookalikes) {
      expect(checkAccess(req('POST', '/api/skills', o), rules(SERVE))?.status, o).toBe(403);
    }
  });

  test('허용 Origin, 루프백, Origin 없음, GET 은 통과', () => {
    const r = rules(SERVE);
    expect(passed(checkAccess(req('POST', '/api/skills', SERVE), r))).toBe(true);
    expect(passed(checkAccess(req('POST', '/api/skills', `http://127.0.0.1:${PORT}`), r))).toBe(true);
    expect(passed(checkAccess(req('POST', '/api/skills', `http://localhost:${PORT}`), r))).toBe(true);
    expect(passed(checkAccess(req('POST', '/api/skills', null), r))).toBe(true);
    expect(passed(checkAccess(req('GET', '/api/skills', 'https://evil.example'), r))).toBe(true);
  });

  test('HEAD·OPTIONS 는 통과', () => {
    expect(passed(checkAccess(req('HEAD', '/api/x', 'https://evil.example'), rules('')))).toBe(true);
    expect(passed(checkAccess(req('OPTIONS', '/api/x', 'https://evil.example'), rules('')))).toBe(true);
  });

  test('경로 표기를 바꿔도 확인을 건너뛰지 않는다', () => {
    const paths = ['/api;x/maintain', '/%61pi/maintain', '/api/maintain;x', '/API/maintain', '//api/maintain', '/home.html', '/'];
    for (const p of paths) {
      expect(checkAccess(req('POST', p, 'https://evil.example'), rules(''))?.status, p).toBe(403);
    }
  });

  test('신뢰하는 루프백 포트는 설정값이다 — 요청의 Host 포트를 따라가지 않는다', () => {
    const r = req('POST', '/api/skills', 'http://localhost:9999', 'localhost:9999');
    expect(checkAccess(r, rules(''))?.status).toBe(403);
  });

  test('쉼표 목록의 공백·빈 항목을 걸러 읽는다', () => {
    const r = rules(' https://a.example , ,https://b.example:8443 ');
    expect(passed(checkAccess(req('POST', '/api/x', 'https://a.example'), r))).toBe(true);
    expect(passed(checkAccess(req('POST', '/api/x', 'https://b.example:8443'), r))).toBe(true);
    expect(checkAccess(req('POST', '/api/x', 'https://c.example'), r)?.status).toBe(403);
  });

  test('설정이 비었으면 루프백만 허용', () => {
    for (const r of [rules(''), rules(undefined)]) {
      expect(passed(checkAccess(req('POST', '/api/x', `http://localhost:${PORT}`), r))).toBe(true);
      expect(checkAccess(req('POST', '/api/x', SERVE), r)?.status).toBe(403);
    }
  });

  test('거부 응답에 Origin 값을 되돌려 주지 않는다', async () => {
    const res = checkAccess(req('POST', '/api/x', 'https://evil.example'), rules(''));
    const body = await res?.text();
    expect(body).toBe(REJECT_BODY);
    expect(body).not.toContain('evil');
  });
});

describe('Host 확인 (DNS rebinding)', () => {
  const none = new Set<string>();

  test('이 PC 의 호스트는 포트와 무관하게 통과', () => {
    expect(hostAllowed('localhost:8777', none)).toBe(true);
    expect(hostAllowed('127.0.0.1:8777', none)).toBe(true);
    expect(hostAllowed('LOCALHOST', none)).toBe(true);
    expect(hostAllowed('[::1]:8777', none)).toBe(true);
    expect(hostAllowed(null, none)).toBe(true); // Host 없는 로컬 도구
  });

  test('다른 호스트는 목록에 있을 때만 통과', () => {
    // 다른 사이트가 자기 도메인을 127.0.0.1 로 돌려 접속하는 경우: Host 는 그 도메인이다
    expect(hostAllowed('evil.example:8777', none)).toBe(false);
    expect(hostAllowed('127.0.0.1.evil.example', none)).toBe(false);
    expect(hostAllowed('localhost.evil.example:8777', none)).toBe(false);
    expect(hostAllowed('dev-agent.internal:443', new Set(['dev-agent.internal']))).toBe(true);
    expect(hostAllowed('other.internal', new Set(['dev-agent.internal']))).toBe(false);
  });

  test('GET 도 Host 를 본다. 허용 Origin 의 호스트는 따로 적지 않아도 받는다', async () => {
    const r = rules(SERVE, ' Extra.Internal ');
    const evil = checkAccess(req('GET', '/api/workspaces/file', null, 'evil.example:8777'), r);
    expect(evil?.status).toBe(403);
    expect(await evil?.text()).toBe(REJECT_HOST_BODY);
    for (const host of ['host.example.ts.net:8443', 'extra.internal', `127.0.0.1:${PORT}`]) {
      expect(passed(checkAccess(req('GET', '/api/workspaces/file', null, host), r)), host).toBe(true);
    }
  });

  test('잘못 적은 허용 Origin 은 Host 허용에 쓰지 않는다', () => {
    expect([...accessConfig('not a url, https://ok.example', undefined).allowedHosts]).toEqual(['ok.example']);
  });
});

test('fromPage 는 Origin 이 있어야 한다', () => {
  expect(fromPage(req('POST', '/api/workspaces/approve', `http://localhost:${PORT}`))).toBe(true);
  expect(fromPage(req('POST', '/api/workspaces/approve', null))).toBe(false);
});
