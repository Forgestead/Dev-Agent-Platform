import { log } from '../log.ts';

export interface RepeatOptions {
  /** 처음 돌기까지 기다리는 시간. */
  readonly initialDelayMs: number;
  /** 한 번이 **끝난 뒤** 다음 번까지 기다리는 시간(겹쳐 돌지 않는다). */
  readonly delayMs: number;
}

/**
 * 주기 작업. 앞 실행이 끝나고 `delayMs` 뒤에 다음 실행을 건다(Spring `fixedDelay` 와 같다 — 오래 걸려도 겹치지 않는다).
 * 작업이 던진 예외는 로그로만 남기고 계속 돈다. 돌려주는 함수를 부르면 멈춘다(돌고 있는 한 번은 끝까지 간다).
 * 타이머는 프로세스를 붙잡지 않는다(`unref`) — 서버를 내리면 함께 끝난다.
 */
export function repeat(name: string, task: () => void | Promise<void>, options: RepeatOptions): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const arm = (ms: number): void => {
    timer = setTimeout(() => void run(), Math.max(0, ms));
    timer.unref?.();
  };
  const run = async (): Promise<void> => {
    if (stopped) {
      return;
    }
    try {
      await task();
    } catch (e) {
      log.error(`${name} 오류: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    }
    if (!stopped) {
      arm(options.delayMs);
    }
  };

  arm(options.initialDelayMs);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
