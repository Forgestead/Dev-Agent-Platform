import { globSyntaxUnknown } from './ci.ts';

/**
 * 자동 병합 관문(3.7.0)의 위험 규칙 — 순수 함수. 관문 판정(`judgeGate`)은 서버 갈래가 여기에 더한다.
 *
 * 위험 경로 = 지울 수 없는 고정 목록(`RISK_PATHS_BUILTIN`) + 사용자가 더한 줄(`issue_risk_paths`). 두 쪽 다 `normalizeRiskPattern` 을
 * 거친 glob 으로 견준다(저장할 때와 판정할 때 같은 함수 — 저장한 줄이 판정 때 다른 뜻이 되지 않게).
 *
 * 줄의 규칙(`.gitignore` 와 닮았지만 같지 않다):
 * - 앞뒤 공백을 떼고, 빈 줄과 `#` 으로 시작하는 줄은 무시한다.
 * - `/` 로 시작하면 저장소 루트 기준(앞 `/` 를 뗀다), 아니면 어느 깊이든(앞에 `**` 조각을 붙인다 — 이미 `**` 조각으로 시작하면 그대로).
 * - 끝이 `/` 면 그 폴더 안 전부(`**` 를 붙인다). 끝 빗금이 없는 이름(`secrets`)은 **그 이름의 파일만** 맞는다 — 폴더째는 `secrets/`.
 * - 대소문자를 가리지 않는다(패턴과 경로를 모두 소문자로 견준다).
 * - `*` 는 점으로 시작하는 이름에도 맞는다(Bun.Glob 의 `match` — 실측: 줄 `*.pem` 이 `.ssh/key.pem` 에, 줄 `k8s/` 가 `k8s/.secret.yaml` 에).
 * - 저장하지 않는 줄: `!` 로 시작(빼기 — 위험 경로는 더하기만 한다), `?`·`+`·`{}`·`[]`·`\`(GitHub 문법과 glob 이 뜻을 달리 읽거나,
 *   소문자로 바꾸면 `[A-Z]` 의 뜻이 바뀐다), 조각 하나를 통째로 차지하지 않는 `**`(`**.js`·`a**` 조각), 빈 조각(`//`)·`.`·`..` 조각
 *   (경로에 그런 조각이 없어 아무것도 맞지 않는다), 200자 초과. 줄은 100개까지(빈 줄·주석 빼고).
 */

/** 한 줄의 글자 수 상한. */
export const RISK_PATTERN_MAX_CHARS = 200;
/** 사용자 줄 수 상한(빈 줄·주석 빼고). */
export const RISK_LINES_MAX = 100;

/**
 * 코드에 박힌 위험 경로(지울 수 없다 — 사용자는 `issue_risk_paths` 로 더하기만 한다). 사람이 읽는 꼴 그대로 두고 쓸 때 정규화한다
 * (`builtinRiskGlobs`) — 모두 `normalizeRiskPattern` 을 지난다(시험이 확인한다). 설계서 6-3 + 계획 검수 Q9-2.
 * `scripts/**` 는 넣지 않는다(걸리는 PR 이 너무 많다 — 검사 명령·워크플로가 부르는 스크립트는 목록으로 다 잡지 못한다).
 */
export const RISK_PATHS_BUILTIN: readonly string[] = [
  // DB
  '**/migrations/**',
  '**/migration/**',
  '**/*.sql',
  '**/db/schema*',
  // CI·저장소 설정·훅
  '.github/**',
  '**/CODEOWNERS',
  'Jenkinsfile',
  '.circleci/**',
  '.travis.yml',
  'azure-pipelines.yml',
  '.gitlab-ci.yml',
  'bitbucket-pipelines.yml',
  '.buildkite/**',
  '.husky/**',
  '.pre-commit-config.yaml',
  '.gitattributes',
  '.gitmodules',
  // 빌드·작업 실행기
  'Makefile',
  '*.mk',
  'Justfile',
  'Taskfile*',
  // 시험 실행기·린트 설정(고치면 CI 가 「도는 척 통과」한다)
  'jest.config*',
  'vitest.config*',
  'playwright.config*',
  'pytest.ini',
  'tox.ini',
  'conftest.py',
  'setup.cfg',
  'tsconfig*.json',
  'bunfig.toml',
  '.eslintrc*',
  'eslint.config*',
  // 의존성·빌드 — JS
  '**/package.json',
  '**/package-lock.json',
  'npm-shrinkwrap.json',
  '**/yarn.lock',
  '**/pnpm-lock.yaml',
  '**/bun.lock*',
  '.npmrc',
  '.yarnrc*',
  // 의존성·빌드 — JVM·래퍼 짝
  '**/pom.xml',
  '**/build.gradle*',
  '**/settings.gradle*',
  '**/gradle.properties',
  'gradle/wrapper/**',
  'gradlew',
  'gradlew.bat',
  'mvnw',
  'mvnw.cmd',
  '.mvn/**',
  'build.sbt',
  // 의존성·빌드 — 그 밖의 생태계
  '**/go.mod',
  '**/go.sum',
  '**/requirements*.txt',
  '**/pyproject.toml',
  'setup.py',
  'Pipfile*',
  'poetry.lock',
  'uv.lock',
  '**/Cargo.toml',
  '**/Cargo.lock',
  'Gemfile*',
  'composer.*',
  '*.csproj',
  '*.sln',
  // 에이전트 지침
  '**/CLAUDE.md',
  '**/CLAUDE.local.md',
  '**/AGENTS.md',
  '**/REVIEW.md',
  '.claude/**',
  // 비밀·키
  '**/.env*',
  '**/*.pem',
  '*.key',
  '*.p12',
  '*.pfx',
  '*.jks',
  'id_rsa*',
  '*.tfvars',
  // 배포
  '**/Dockerfile*',
  'Containerfile*',
  '**/docker-compose*.y*ml',
  'compose*.y*ml',
  '**/*.tf',
  '**/k8s/**',
  '**/helm/**',
  'charts/**',
  'kustomization.y*ml',
  'Procfile',
  'fly.toml',
  'vercel.json',
  'netlify.toml',
  'serverless.y*ml',
];

/** 한 줄의 정규화 결과: 받음(`glob` — 빈 줄·주석이면 null) 또는 거부(`why` — 사람이 읽는 까닭). */
export type RiskPatternResult = { readonly ok: true; readonly glob: string | null } | { readonly ok: false; readonly why: string };

/** 위험 경로 한 줄을 견줄 glob 으로(위 규칙). 저장할 때와 판정할 때 같은 함수를 쓴다. */
export function normalizeRiskPattern(line: string): RiskPatternResult {
  const text = line.trim();
  if (text === '' || text.startsWith('#')) {
    return { ok: true, glob: null };
  }
  if (text.length > RISK_PATTERN_MAX_CHARS) {
    return { ok: false, why: `한 줄은 ${RISK_PATTERN_MAX_CHARS}자까지입니다` };
  }
  if (text.startsWith('!')) {
    return { ok: false, why: '「!」로 빼는 줄은 쓸 수 없습니다 — 위험 경로는 더하기만 합니다' };
  }
  if (/[?+{}[\]\\]/.test(text)) {
    return { ok: false, why: '「?」·「+」·「{}」·「[]」·「\\」는 쓸 수 없습니다 — 「*」와 「**」만 씁니다' };
  }
  let glob = text.toLowerCase();
  if (glob.startsWith('/')) {
    glob = glob.slice(1);
  } else if (!glob.startsWith('**/')) {
    glob = `**/${glob}`;
  }
  if (glob.endsWith('/')) {
    glob = `${glob}**`;
  }
  const parts = glob.split('/');
  if (parts.some((p) => p === '')) {
    return { ok: false, why: '빈 경로 조각이 있습니다(「//」 또는 「/」 하나)' };
  }
  if (parts.some((p) => p === '.' || p === '..')) {
    return { ok: false, why: '「.」·「..」 조각은 쓸 수 없습니다 — 저장소 루트 기준이면 「/」로 시작합니다' };
  }
  if (parts.some((p) => p.includes('**') && p !== '**')) {
    return { ok: false, why: '「**」는 경로 조각 하나를 통째로 차지해야 합니다(「**/x」·「x/**」)' };
  }
  if (globSyntaxUnknown(glob)) {
    return { ok: false, why: '지원하지 않는 패턴입니다' }; // 위 검사가 다 잡는다 — CI 거르기와 규칙이 어긋나지 않게 한 번 더
  }
  return { ok: true, glob };
}

/**
 * 여러 줄(`issue_risk_paths` 의 글 전체)을 glob 목록으로. 한 줄이라도 받을 수 없으면 그 줄 번호(1부터)와 까닭 —
 * 저장 때는 거부하고, 판정 때(옛 값)는 관문이 걸린 것으로 본다. 빈 줄·주석을 뺀 줄이 100개를 넘어도 거부.
 */
export function parseRiskLines(
  text: string,
): { readonly ok: true; readonly patterns: string[] } | { readonly ok: false; readonly line: number; readonly why: string } {
  const patterns: string[] = [];
  const lines = text.split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length; i++) {
    const r = normalizeRiskPattern(lines[i]!);
    if (!r.ok) {
      return { ok: false, line: i + 1, why: r.why };
    }
    if (r.glob === null) {
      continue;
    }
    if (patterns.length >= RISK_LINES_MAX) {
      return { ok: false, line: i + 1, why: `패턴은 ${RISK_LINES_MAX}줄까지입니다(빈 줄·주석 빼고)` };
    }
    patterns.push(r.glob);
  }
  return { ok: true, patterns };
}

/** 고정 목록을 견줄 glob 으로. 고정 목록은 모두 규칙을 지난다(시험) — 지나지 못한 줄이 있으면 던진다(만든 사람의 실수). */
export function builtinRiskGlobs(): string[] {
  return RISK_PATHS_BUILTIN.map((line) => {
    const r = normalizeRiskPattern(line);
    if (!r.ok || r.glob === null) {
      throw new Error(`고정 위험 경로가 규칙에 맞지 않습니다: ${line}`);
    }
    return r.glob;
  });
}

/**
 * 위험 경로에 걸린 경로(입력 순서, 중복 없음 — 받은 글자 그대로). `patterns` 는 정규화한 glob(`normalizeRiskPattern` 의 결과)이고,
 * 경로는 소문자로 바꿔 `Bun.Glob` 으로 견준다. 경로는 저장소 루트 기준(git 이 주는 꼴 — 앞 `/` 없음, `/` 구분).
 */
export function riskHits(paths: readonly string[], patterns: readonly string[]): string[] {
  const globs = patterns.map((p) => new Bun.Glob(p));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const path of paths) {
    if (seen.has(path)) {
      continue;
    }
    const lower = path.toLowerCase();
    if (globs.some((g) => g.match(lower))) {
      out.push(path);
      seen.add(path);
    }
  }
  return out;
}
