// `with { type: 'text' }` 로 가져오는 파일들: 내용이 글자 그대로 들어온다(실행 파일에도 함께 묶인다).

declare module '*.sql' {
  const text: string;
  export default text;
}

declare module '*.template' {
  const text: string;
  export default text;
}
