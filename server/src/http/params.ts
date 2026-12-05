/**
 * 요청 파라미터 읽기. 주소의 질의 문자열과 폼 본문(`application/x-www-form-urlencoded`·`multipart/form-data`)을 함께 본다 —
 * 화면이 긴 글(피드백 등)을 주소 길이 제한 때문에 폼으로 보내기도 하고 짧은 값은 주소에 붙이기도 한다(Java `@RequestParam` 과 같다).
 * 같은 이름이 양쪽에 있으면 주소의 값이 먼저다.
 */
export class ParamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParamError';
  }
}

const TRUE = new Set(['true', 'on', 'yes', '1']);
const FALSE = new Set(['false', 'off', 'no', '0']);

export class Params {
  readonly #values: URLSearchParams;

  private constructor(values: URLSearchParams) {
    this.#values = values;
  }

  static async of(req: Request): Promise<Params> {
    const values = new URLSearchParams(new URL(req.url).search);
    const type = (req.headers.get('content-type') ?? '').toLowerCase();
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    try {
      if (hasBody && type.startsWith('application/x-www-form-urlencoded')) {
        for (const [key, value] of new URLSearchParams(await req.text())) {
          values.append(key, value);
        }
      } else if (hasBody && type.startsWith('multipart/form-data')) {
        for (const [key, value] of await req.formData()) {
          if (typeof value === 'string') {
            values.append(key, value);
          }
        }
      }
    } catch {
      throw new ParamError('요청 본문을 읽지 못했습니다.');
    }
    return new Params(values);
  }

  /** 첫 값. 없으면 null. */
  text(name: string): string | null {
    return this.#values.get(name);
  }

  /** 같은 이름의 값 전부(순서대로). */
  all(name: string): string[] {
    return this.#values.getAll(name);
  }

  required(name: string): string {
    const value = this.#values.get(name);
    if (value === null) {
      throw new ParamError(`필수 값이 없습니다: ${name}`);
    }
    return value;
  }

  /** 정수. 없거나 비었으면 `fallback`, 정수가 아니면 오류. */
  int(name: string, fallback: number): number {
    return this.optionalInt(name) ?? fallback;
  }

  /** 정수. 없거나 비었으면 null. */
  optionalInt(name: string): number | null {
    const value = this.#values.get(name);
    if (value === null || value.trim() === '') {
      return null;
    }
    if (!/^[+-]?\d{1,15}$/.test(value.trim())) {
      throw new ParamError(`정수가 아닙니다: ${name}`);
    }
    return Number(value.trim());
  }

  requiredInt(name: string): number {
    const value = this.optionalInt(name);
    if (value === null) {
      throw new ParamError(`필수 값이 없습니다: ${name}`);
    }
    return value;
  }

  /** 반드시 있어야 하는 참·거짓. 없거나 빈 값이면 오류(Java `@RequestParam boolean` 과 같다 — 빈 값을 거짓으로 읽지 않는다). */
  requiredBool(name: string): boolean {
    const value = this.#values.get(name);
    if (value === null || value.trim() === '') {
      throw new ParamError(`필수 값이 없습니다: ${name}`);
    }
    return this.bool(name, false);
  }

  bool(name: string, fallback: boolean): boolean {
    const value = this.#values.get(name);
    if (value === null || value.trim() === '') {
      return fallback;
    }
    const key = value.trim().toLowerCase();
    if (TRUE.has(key)) {
      return true;
    }
    if (FALSE.has(key)) {
      return false;
    }
    throw new ParamError(`참·거짓이 아닙니다: ${name}`);
  }
}

/**
 * 주소 경로의 숫자 조각(`/sessions/12`). 숫자가 아니면 오류. 정확히 나타낼 수 있는 정수(2^53 미만)까지 받는다 —
 * 작업 공간의 확인 id 는 2^52 아래의 무작위 수(16자리)다.
 */
export function pathId(value: string | undefined, name = 'id'): number {
  if (value === undefined || !/^\d{1,16}$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new ParamError(`정수가 아닙니다: ${name}`);
  }
  return Number(value);
}
