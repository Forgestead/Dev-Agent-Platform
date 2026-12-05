import { afterAll, afterEach, beforeEach, describe, expect, type Mock, spyOn, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LOG_DIR, LOG_FILE, fileLogPath, log, startFileLog, stopFileLog } from '../src/log.ts';

const root = mkdtempSync(join(tmpdir(), 'dev-agent-log-'));
let seq = 0;
let out: Mock<typeof console.log>;

/** 시험마다 새 홈. */
function newHome(): string {
  const home = join(root, `h${++seq}`);
  mkdirSync(home);
  return home;
}

function read(path: string): string[] {
  return existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter((l) => l !== '') : [];
}

/** 표준 출력에 찍힌 줄(시험 중에는 화면에 내지 않는다). */
function printed(): string[] {
  return out.mock.calls.map((c) => String(c[0]));
}

const warnings = () => printed().filter((l) => l.includes('파일 로그를 끕니다'));

beforeEach(() => {
  out = spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  // 켠 채로 두면 다른 시험 파일의 로그가 지운 임시 폴더로 간다
  stopFileLog();
  out.mockRestore();
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

// 한 줄 = 시각 24자 + ' INFO ' 6자 + 글 + 줄바꿈. 글을 19자로 맞추면 한 줄이 50바이트다.
const LINE_BYTES = 50;
const msg = (n: number) => `line-${String(n).padStart(14, '0')}`;

describe('파일 로그(log.ts)', () => {
  test('켜기 전에는 표준 출력에만 내고 파일을 만들지 않는다', () => {
    const home = newHome();
    const cwdLogs = existsSync(join(process.cwd(), LOG_DIR));
    log.info('켜기 전');
    expect(fileLogPath()).toBeNull();
    expect(existsSync(join(home, LOG_DIR))).toBe(false);
    expect(existsSync(join(process.cwd(), LOG_DIR))).toBe(cwdLogs);

    const path = startFileLog(home);
    expect(path).toBe(join(home, LOG_DIR, LOG_FILE));
    log.warn('켠 뒤');
    const lines = read(path!);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\d{4}-\d\d-\d\dT\S+Z WARN 켠 뒤$/);
    // 표준 출력에도 같은 줄이 나간다
    expect(printed()).toContain(lines[0]!);
  });

  test('있던 파일에는 이어 붙인다', () => {
    const home = newHome();
    mkdirSync(join(home, LOG_DIR));
    writeFileSync(join(home, LOG_DIR, LOG_FILE), 'old\n');
    const path = startFileLog(home)!;
    log.error('새 줄');
    const lines = read(path);
    expect(lines[0]).toBe('old');
    expect(lines[1]).toEndWith(' ERROR 새 줄');
  });

  test('다음 줄이 상한을 넘게 되면 .1 … .keep 으로 밀고 가장 오래된 것을 지운다', () => {
    const home = newHome();
    const path = startFileLog(home, { maxBytes: 2 * LINE_BYTES, keep: 3 })!;
    for (let n = 1; n <= 10; n++) {
      log.info(msg(n));
    }
    // 파일마다 두 줄: 지금 파일이 가장 새 것, .3 이 가장 오래된 것, 1·2 번 줄은 지워졌다
    const body = (p: string) => read(p).map((l) => l.slice(-msg(0).length));
    expect(body(path)).toEqual([msg(9), msg(10)]);
    expect(body(`${path}.1`)).toEqual([msg(7), msg(8)]);
    expect(body(`${path}.2`)).toEqual([msg(5), msg(6)]);
    expect(body(`${path}.3`)).toEqual([msg(3), msg(4)]);
    expect(existsSync(`${path}.4`)).toBe(false);
    expect(readFileSync(path).length).toBe(2 * LINE_BYTES);
    expect(warnings()).toEqual([]);
  });

  test('기본값은 10MB · 옛 파일 5개', () => {
    const home = newHome();
    const path = startFileLog(home)!;
    // 10MB 에서 한 줄 모자라게 채워 두고 다시 켠다 → 한 줄은 딱 10MB 로 들어가고 두 줄째에서 돌려 쓴다
    writeFileSync(path, 'x'.repeat(10 * 1024 * 1024 - LINE_BYTES));
    for (let i = 1; i <= 5; i++) {
      writeFileSync(`${path}.${i}`, `old ${i}\n`);
    }
    startFileLog(home);
    log.info(msg(1));
    expect(read(`${path}.1`)).toEqual(['old 1']);
    log.info(msg(2));
    expect(readFileSync(`${path}.1`).length).toBe(10 * 1024 * 1024);
    expect(read(`${path}.2`)).toEqual(['old 1']);
    expect(read(`${path}.5`)).toEqual(['old 4']);
    expect(existsSync(`${path}.6`)).toBe(false);
    expect(read(path)).toHaveLength(1);
  });

  test('기동 때 이미 상한 이상이면 먼저 돌려 쓴다', () => {
    const home = newHome();
    const dir = join(home, LOG_DIR);
    mkdirSync(dir);
    const path = join(dir, LOG_FILE);
    writeFileSync(path, 'x'.repeat(100));
    writeFileSync(`${path}.1`, 'older\n');
    expect(startFileLog(home, { maxBytes: 100 })).toBe(path);
    expect(existsSync(path)).toBe(false);
    expect(readFileSync(`${path}.1`, 'utf8')).toBe('x'.repeat(100));
    expect(read(`${path}.2`)).toEqual(['older']);
  });

  test('상한보다 긴 줄도 빈 파일에는 그대로 쓴다(돌려 쓰기를 되풀이하지 않는다)', () => {
    const home = newHome();
    const path = startFileLog(home, { maxBytes: 10 })!;
    log.info('상한보다 훨씬 긴 한 줄');
    expect(read(path)).toHaveLength(1);
    expect(existsSync(`${path}.1`)).toBe(false);
    log.info('다음 줄');
    expect(read(path)).toHaveLength(1);
    expect(read(`${path}.1`)).toHaveLength(1);
  });

  test('밖에서 지운 파일은 센 크기 대신 실제 크기로 보고 돌려 쓰지 않는다', () => {
    const home = newHome();
    const path = startFileLog(home, { maxBytes: 2 * LINE_BYTES })!;
    log.info(msg(1));
    log.info(msg(2));
    rmSync(path);
    log.info(msg(3));
    expect(read(path)).toHaveLength(1);
    expect(existsSync(`${path}.1`)).toBe(false);
  });

  test('로그 폴더를 만들지 못하면 경고 한 번을 내고 표준 출력으로만 간다', () => {
    const home = newHome();
    writeFileSync(join(home, LOG_DIR), '폴더 자리에 파일');
    expect(startFileLog(home)).toBeNull();
    expect(fileLogPath()).toBeNull();
    log.info('그래도 찍힌다');
    log.info('또');
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toContain(' WARN 로그 파일(');
    expect(printed().filter((l) => l.endsWith(' INFO 그래도 찍힌다'))).toHaveLength(1);
  });

  test('쓰다 실패하면 경고 한 번을 내고 파일 로그를 끈다', () => {
    const home = newHome();
    const path = startFileLog(home)!;
    log.info('첫 줄');
    // 로그 폴더를 파일로 바꿔 쓰기를 실패시킨다
    rmSync(join(home, LOG_DIR), { recursive: true });
    writeFileSync(join(home, LOG_DIR), '폴더 자리에 파일');
    log.info('둘째 줄');
    log.info('셋째 줄');
    expect(fileLogPath()).toBeNull();
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toContain(path);
    // 표준 출력에는 실패한 줄과 그 뒤의 줄이 모두 나간다
    expect(printed().filter((l) => / INFO (둘째|셋째) 줄$/.test(l))).toHaveLength(2);
  });

  test('돌려 쓰다 실패하면 경고 한 번을 내고 파일 로그를 끈다', () => {
    const home = newHome();
    const path = startFileLog(home, { maxBytes: LINE_BYTES, keep: 1 })!;
    log.info(msg(1));
    // 지워야 할 가장 오래된 자리(.1)를 빈 폴더가 아닌 폴더로 막는다
    mkdirSync(`${path}.1`);
    writeFileSync(join(`${path}.1`, 'x'), 'x');
    log.info(msg(2));
    log.info(msg(3));
    expect(fileLogPath()).toBeNull();
    expect(warnings()).toHaveLength(1);
    expect(read(path)).toHaveLength(1);
  });

  test('끄면(stopFileLog) 더 쓰지 않는다 — 임시 홈을 지운 뒤의 줄이 폴더를 되살리거나 경고를 내지 않는다', () => {
    const home = newHome();
    startFileLog(home);
    log.info('지우기 전');
    stopFileLog();
    rmSync(home, { recursive: true, force: true });
    log.info('지운 뒤');
    expect(existsSync(home)).toBe(false);
    expect(warnings()).toEqual([]);
  });
});
