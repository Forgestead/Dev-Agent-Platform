import { describe, expect, test } from 'bun:test';

import {
  ASK_PROJECT,
  ChoiceRegistry,
  INPUT_ASK,
  INPUT_TTL_MS,
  ISSUE_PICK,
  ISSUE_REPO,
  MAX_ENTRIES,
  MENU_TTL_MS,
  REMOVE_CANCEL,
  REMOVE_CONFIRM,
  WAIT_APPROVE,
  WAIT_DIFF,
  WAIT_TTL_MS,
} from '../src/messenger/choices.ts';

/**
 * 선택지 등록부(Java `ChoiceRegistryTest`, TC-035 ⑥): id 형식·수명 경계·301번째 등록·한 번만 쓰기·짝 버튼.
 * Java 의 「두 스레드가 같은 항목을 동시에 claim」 두 건은 옮기지 않았다 — `claim` 은 동기 함수라 TS 에서는 겹칠 수 없다
 * (차례로 부른 경우는 아래 「한 번만 쓰기」·「짝 버튼」 시험이 본다).
 */

const URL_SAFE_16 = /^[A-Za-z0-9_-]{16}$/;
const ARGS = { project: 'acme/shop' };

function setup() {
  const clock = { now: 1_000_000 };
  return { clock, registry: new ChoiceRegistry(() => clock.now) };
}

describe('선택지 등록부', () => {
  test('id 는 URL 에 안전한 16자이고 서로 다르다', () => {
    const { registry } = setup();
    const ids = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = registry.register(ASK_PROJECT, ARGS, MENU_TTL_MS, true);
      expect(id).toMatch(URL_SAFE_16);
      ids.add(id);
    }
    // 상한 300 안이라 하나도 버려지지 않았다
    expect(ids.size).toBe(200);
    expect(registry.size()).toBe(200);
  });

  test('모르는 id 는 UNKNOWN', () => {
    const { registry } = setup();
    expect(registry.claim('nope').status).toBe('UNKNOWN');
    expect(registry.peek(null).status).toBe('UNKNOWN');
    expect(registry.peek(undefined)).toEqual({ status: 'UNKNOWN', entry: null });
  });

  test('수명 경계: 메뉴 30분 · 답장 입력 10분 · 확인 대기 72시간', () => {
    const { clock, registry } = setup();
    const menu = registry.register(ISSUE_REPO, ARGS, MENU_TTL_MS, false);
    const input = registry.register(INPUT_ASK, ARGS, INPUT_TTL_MS, true);
    const wait = registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);

    clock.now += 10 * 60_000 - 1;
    expect(registry.peek(input).status).toBe('VALID');
    clock.now += 1;
    expect(registry.peek(input).status).toBe('EXPIRED');
    expect(registry.peek(menu).status).toBe('VALID');

    clock.now += 20 * 60_000 - 1; // 총 30분 - 1ms
    expect(registry.peek(menu).status).toBe('VALID');
    clock.now += 1;
    expect(registry.peek(menu).status).toBe('EXPIRED');

    clock.now += 72 * 3_600_000 - 30 * 60_000 - 1; // 총 72시간 - 1ms
    expect(registry.peek(wait).status).toBe('VALID');
    clock.now += 1;
    expect(registry.peek(wait).status).toBe('EXPIRED');
  });

  test('한 번만 쓰는 항목은 첫 claim 뒤 USED, 여러 번 쓰는 항목은 계속 VALID', () => {
    const { registry } = setup();
    const once = registry.register(WAIT_APPROVE, ARGS, WAIT_TTL_MS, true);
    const many = registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);

    expect(registry.peek(once).status).toBe('VALID'); // peek 는 소모하지 않는다
    expect(registry.claim(once).status).toBe('VALID');
    expect(registry.claim(once).status).toBe('USED');
    expect(registry.claim(many).status).toBe('VALID');
    expect(registry.claim(many).status).toBe('VALID');
  });

  test('항목은 동작 종류와 인자를 싣는다', () => {
    const { registry } = setup();
    const id = registry.register(ISSUE_PICK, { project: 'acme/shop', number: '12' }, 1000, true);

    const l = registry.claim(id);

    expect(l.entry?.kind).toBe(ISSUE_PICK);
    expect(l.entry?.args.number).toBe('12');
  });

  test('등록한 뒤 넘긴 인자 객체를 고쳐도 항목은 그대로다(Java Map.copyOf)', () => {
    const { registry } = setup();
    const args: Record<string, string> = { project: 'acme/shop' };
    const id = registry.register(ASK_PROJECT, args, MENU_TTL_MS, true);

    args.project = 'acme/other';

    expect(registry.peek(id).entry?.args).toEqual({ project: 'acme/shop' });
  });

  test('301번째 등록은 가장 오래된 것을 버린다', () => {
    const { registry } = setup();
    const first = registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);
    const second = registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);
    for (let i = 2; i < MAX_ENTRIES; i++) {
      registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);
    }
    expect(registry.size()).toBe(MAX_ENTRIES);
    expect(registry.peek(first).status).toBe('VALID');

    registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false); // 301번째

    expect(registry.size()).toBe(MAX_ENTRIES);
    expect(registry.peek(first).status).toBe('UNKNOWN');
    expect(registry.peek(second).status).toBe('VALID');
  });

  test('상한에서 등록하면 만료된 것부터 버려 오래 사는 항목이 남는다', () => {
    const { clock, registry } = setup();
    const longLived = registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);
    for (let i = 1; i < MAX_ENTRIES; i++) {
      registry.register(ISSUE_REPO, ARGS, MENU_TTL_MS, false);
    }
    clock.now += MENU_TTL_MS + 1; // 메뉴 항목만 만료

    registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false); // 301번째

    expect(registry.peek(longLived).status).toBe('VALID');
    expect(registry.size()).toBe(2);
  });

  test('만료된 것이 없으면 가장 오래된 것보다 사용된 것을 먼저 버린다', () => {
    const { registry } = setup();
    const oldest = registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);
    const used = registry.register(WAIT_APPROVE, ARGS, WAIT_TTL_MS, true);
    for (let i = 2; i < MAX_ENTRIES; i++) {
      registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);
    }
    registry.claim(used);

    registry.register(WAIT_DIFF, ARGS, WAIT_TTL_MS, false);

    expect(registry.peek(oldest).status).toBe('VALID');
    expect(registry.peek(used).status).toBe('UNKNOWN');
  });

  test('묶음의 하나를 claim 하면 묶음 전체가 사용 표시된다', () => {
    const { registry } = setup();
    const group = registry.newGroup();
    const yes = registry.register(REMOVE_CONFIRM, ARGS, MENU_TTL_MS, true, group);
    const no = registry.register(REMOVE_CANCEL, ARGS, MENU_TTL_MS, true, group);
    const other = registry.register(REMOVE_CANCEL, ARGS, MENU_TTL_MS, true, registry.newGroup());

    expect(registry.claim(no).status).toBe('VALID');

    expect(registry.claim(yes).status).toBe('USED');
    expect(registry.claim(other).status).toBe('VALID');
  });
});
