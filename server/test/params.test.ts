import { describe, expect, test } from 'bun:test';

import { ParamError, Params, pathId } from '../src/http/params.ts';

describe('요청 파라미터', () => {
  const request = (url: string, init?: RequestInit) => new Request(`http://127.0.0.1${url}`, init);

  test('주소와 폼 본문을 함께 읽고, 같은 이름이면 주소가 먼저다', async () => {
    const p = await Params.of(
      request('/x?a=1&path=q1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'a=2&text=%ED%95%9C%EA%B8%80+%EA%B8%80&path=f1&path=f2',
      }),
    );
    expect(p.text('a')).toBe('1');
    expect(p.text('text')).toBe('한글 글');
    expect(p.all('path')).toEqual(['q1', 'f1', 'f2']);
    expect(p.text('none')).toBeNull();
    expect(p.all('none')).toEqual([]);
  });

  test('multipart 폼의 글 값도 읽는다(파일은 건너뛴다)', async () => {
    const form = new FormData();
    form.append('text', '진행');
    form.append('file', new Blob(['x']), 'a.txt');
    const p = await Params.of(request('/x', { method: 'POST', body: form }));
    expect(p.text('text')).toBe('진행');
    expect(p.text('file')).toBeNull();
  });

  test('JSON 본문·GET 본문은 읽지 않는다', async () => {
    const p = await Params.of(request('/x?a=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":2,"b":3}' }));
    expect(p.text('a')).toBe('1');
    expect(p.text('b')).toBeNull();
  });

  test('필수·정수·참거짓', async () => {
    const p = await Params.of(request('/x?n=12&neg=-3&blank=&bad=1x&big=9999999999999999&on=on&off=No&what=maybe'));
    expect(p.required('n')).toBe('12');
    expect(() => p.required('none')).toThrow(new ParamError('필수 값이 없습니다: none'));
    expect(p.int('n', 5)).toBe(12);
    expect(p.int('neg', 5)).toBe(-3);
    expect(p.int('none', 5)).toBe(5);
    expect(p.int('blank', 5)).toBe(5);
    expect(p.optionalInt('none')).toBeNull();
    expect(() => p.int('bad', 5)).toThrow('정수가 아닙니다: bad');
    expect(() => p.int('big', 5)).toThrow('정수가 아닙니다: big');
    expect(p.requiredInt('n')).toBe(12);
    expect(() => p.requiredInt('none')).toThrow('필수 값이 없습니다: none');
    expect(p.bool('on', false)).toBe(true);
    expect(p.bool('off', true)).toBe(false);
    expect(p.bool('none', true)).toBe(true);
    expect(() => p.bool('what', true)).toThrow('참·거짓이 아닙니다: what');
    expect(p.requiredBool('on')).toBe(true);
    expect(() => p.requiredBool('none')).toThrow('필수 값이 없습니다: none');
    expect(pathId('12')).toBe(12);
    expect(() => pathId('1e3')).toThrow('정수가 아닙니다: id');
    expect(() => pathId(undefined)).toThrow(ParamError);
    expect(pathId(String(2 ** 52 - 1))).toBe(2 ** 52 - 1);
    expect(() => pathId('9007199254740993')).toThrow('정수가 아닙니다: id');
    expect(() => pathId('12345678901234567')).toThrow(ParamError);
  });
});
