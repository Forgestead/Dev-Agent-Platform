/** 한 줄 로그(표준 출력). 파일 로그와 수준 설정은 운영 기능을 옮길 때 붙인다. */
function line(level: string, message: string): void {
  console.log(`${new Date().toISOString()} ${level} ${message}`);
}

export const log = {
  info: (message: string) => line('INFO', message),
  warn: (message: string) => line('WARN', message),
  error: (message: string) => line('ERROR', message),
};
