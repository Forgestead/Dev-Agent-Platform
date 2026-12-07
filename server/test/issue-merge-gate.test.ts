import { describe, expect, test } from 'bun:test';

import {
  builtinRiskGlobs,
  normalizeRiskPattern,
  parseRiskLines,
  RISK_LINES_MAX,
  RISK_PATHS_BUILTIN,
  RISK_PATTERN_MAX_CHARS,
  riskHits,
} from '../src/issue/merge-gate.ts';

/** 한 줄을 정규화해 그 glob 하나로 경로들을 견준다 — 걸린 경로만. */
function hits(line: string, paths: readonly string[]): string[] {
  const r = normalizeRiskPattern(line);
  if (!r.ok || r.glob === null) {
    throw new Error(`받지 않는 줄: ${line}`);
  }
  return riskHits(paths, [r.glob]);
}

describe('위험 경로 한 줄의 정규화(9-3)', () => {
  test('빈 줄·공백 줄·주석 줄은 받되 glob 이 없다', () => {
    for (const line of ['', '   ', '# 주석', '  # 들여쓴 주석']) {
      expect(normalizeRiskPattern(line)).toEqual({ ok: true, glob: null });
    }
  });

  test('「/」로 시작하면 루트 기준, 아니면 어느 깊이든 — 이미 「**/」로 시작하면 겹쳐 붙이지 않는다', () => {
    expect(normalizeRiskPattern('/Makefile')).toEqual({ ok: true, glob: 'makefile' });
    expect(normalizeRiskPattern('Makefile')).toEqual({ ok: true, glob: '**/makefile' });
    expect(normalizeRiskPattern('**/migrations/**')).toEqual({ ok: true, glob: '**/migrations/**' });
    expect(normalizeRiskPattern('/**/x')).toEqual({ ok: true, glob: '**/x' });
    expect(normalizeRiskPattern('**')).toEqual({ ok: true, glob: '**/**' });
    expect(normalizeRiskPattern('  deploy/prod.yml  ')).toEqual({ ok: true, glob: '**/deploy/prod.yml' });
  });

  test('끝 빗금은 그 폴더 안 전부, 소문자로', () => {
    expect(normalizeRiskPattern('Secrets/')).toEqual({ ok: true, glob: '**/secrets/**' });
    expect(normalizeRiskPattern('/Infra/')).toEqual({ ok: true, glob: 'infra/**' });
    expect(normalizeRiskPattern('**/')).toEqual({ ok: true, glob: '**/**' });
  });

  test('받지 않는 꼴: 빼기·뜻이 갈리는 문법·조각을 다 차지하지 않는 **·빈/점 조각·200자 초과', () => {
    const bad = [
      '!docs/**',
      'a?.js',
      'v1+',
      '*.{js,ts}',
      '[A-Z]*.md',
      'a\\b',
      '**.js',
      'a**/b',
      'a/**b',
      '***',
      'x//y',
      '/',
      '//x',
      './x',
      'a/../b',
      'x'.repeat(RISK_PATTERN_MAX_CHARS + 1),
    ];
    for (const line of bad) {
      const r = normalizeRiskPattern(line);
      expect({ line, ok: r.ok }).toEqual({ line, ok: false });
    }
    // 200자까지는 받는다
    expect(normalizeRiskPattern('x'.repeat(RISK_PATTERN_MAX_CHARS)).ok).toBe(true);
  });
});

describe('견주기(riskHits)', () => {
  test('루트 기준 줄은 루트에만, 어느 깊이든 줄은 루트에도 깊은 곳에도', () => {
    const paths = ['Makefile', 'tools/Makefile', 'tools/Makefile.inc'];
    expect(hits('/Makefile', paths)).toEqual(['Makefile']);
    expect(hits('Makefile', paths)).toEqual(['Makefile', 'tools/Makefile']);
  });

  test('「**/」 로 시작하는 줄도 루트의 것에 맞는다(겹쳐 붙이지 않음)', () => {
    expect(hits('**/migrations/**', ['migrations/1.sql', 'db/migrations/001.sql', 'src/migrate.ts'])).toEqual(['migrations/1.sql', 'db/migrations/001.sql']);
  });

  test('「*」 는 점으로 시작하는 이름·폴더에도 맞는다(Bun.Glob 실측 — 따로 옵션을 주지 않는다)', () => {
    expect(hits('k8s/', ['k8s/.secret.yaml', 'deploy/k8s/a/.b/c.yaml', 'k8s.md'])).toEqual(['k8s/.secret.yaml', 'deploy/k8s/a/.b/c.yaml']);
    expect(hits('*.pem', ['.ssh/key.pem', 'key.pem', 'pem.txt'])).toEqual(['.ssh/key.pem', 'key.pem']);
    expect(hits('.env*', ['.env', 'a/b/.env.local', 'env.ts'])).toEqual(['.env', 'a/b/.env.local']);
  });

  test('대소문자를 가리지 않는다 — 받은 경로 글자 그대로 돌려준다', () => {
    expect(hits('CODEOWNERS', ['codeowners', '.github/CODEOWNERS', 'docs/CodeOwners'])).toEqual(['codeowners', '.github/CODEOWNERS', 'docs/CodeOwners']);
    expect(hits('dockerfile', ['Dockerfile'])).toEqual(['Dockerfile']);
  });

  test('폴더 이름만 적은 줄은 그 이름의 파일만 — 폴더째는 끝 빗금', () => {
    const paths = ['secrets', 'x/secrets', 'secrets/a.txt', 'x/secrets/a/b'];
    expect(hits('secrets', paths)).toEqual(['secrets', 'x/secrets']);
    expect(hits('secrets/', paths)).toEqual(['secrets/a.txt', 'x/secrets/a/b']);
  });

  test('입력 순서를 지키고 같은 경로는 한 번만, 여러 줄에 걸려도 한 번만', () => {
    const globs = [normalizeRiskPattern('*.sql'), normalizeRiskPattern('db/')].map((r) => (r.ok ? r.glob! : ''));
    expect(riskHits(['db/a.sql', 'src/x.ts', 'db/a.sql', 'b.sql'], globs)).toEqual(['db/a.sql', 'b.sql']);
    expect(riskHits(['a.ts'], [])).toEqual([]);
  });
});

describe('여러 줄(parseRiskLines)', () => {
  test('줄마다 정규화하고 빈 줄·주석은 뺀다(\\r\\n 도)', () => {
    expect(parseRiskLines('# 배포\r\ndeploy/\n\n  /Makefile  \n')).toEqual({ ok: true, patterns: ['**/deploy/**', 'makefile'] });
    expect(parseRiskLines('')).toEqual({ ok: true, patterns: [] });
  });

  test('받지 않는 줄이 있으면 그 줄 번호(1부터)와 까닭', () => {
    const r = parseRiskLines('deploy/\n# 주석\n!docs/**\n');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.line).toBe(3);
      expect(r.why).toContain('「!」');
    }
  });

  test('빈 줄·주석을 뺀 줄이 100개를 넘으면 거부 — 주석은 세지 않는다', () => {
    const ok = Array.from({ length: RISK_LINES_MAX }, (_, i) => `p${i}.txt`);
    expect(parseRiskLines(['# 머리', ...ok, '', '# 끝'].join('\n')).ok).toBe(true);
    const over = parseRiskLines(['# 머리', ...ok, 'one-more.txt'].join('\n'));
    expect(over).toEqual({ ok: false, line: RISK_LINES_MAX + 2, why: `패턴은 ${RISK_LINES_MAX}줄까지입니다(빈 줄·주석 빼고)` });
  });
});

describe('고정 목록(RISK_PATHS_BUILTIN)', () => {
  test('모든 줄이 규칙을 지나고 겹치지 않는다', () => {
    for (const line of RISK_PATHS_BUILTIN) {
      const r = normalizeRiskPattern(line);
      expect({ line, ok: r.ok, glob: r.ok ? r.glob !== null : false }).toEqual({ line, ok: true, glob: true });
    }
    const globs = builtinRiskGlobs();
    expect(globs).toHaveLength(RISK_PATHS_BUILTIN.length);
    expect(new Set(globs).size).toBe(globs.length);
    expect(RISK_PATHS_BUILTIN.some((l) => l.startsWith('scripts'))).toBe(false); // scripts/** 는 넣지 않는다
  });

  test('대표 경로가 걸린다(설계서 6-3 + 검수 Q9-2)', () => {
    const risky = [
      '.github/workflows/ci.yml',
      'pkg/.github/x',
      'Dockerfile',
      'svc/Dockerfile.prod',
      'db/migrations/001.sql',
      'schema.sql',
      'package-lock.json',
      'web/package.json',
      'bun.lock',
      'gradle/wrapper/gradle-wrapper.properties',
      'gradlew.bat',
      'CLAUDE.md',
      'docs/AGENTS.md',
      '.claude/settings.json',
      '.env',
      'config/.env.production',
      'certs/server.pem',
      'deploy/k8s/app.yaml',
      'infra/main.tf',
      'docker-compose.yaml',
      'Makefile',
      'build/rules.mk',
      'Taskfile.yml',
      'vitest.config.ts',
      'tsconfig.json',
      '.eslintrc.json',
      'Gemfile.lock',
      '.gitlab-ci.yml',
      '.husky/pre-commit',
      '.gitmodules',
      'charts/app/values.yaml',
    ];
    expect(riskHits(risky, builtinRiskGlobs())).toEqual(risky);
  });

  test('평범한 소스·문서·스크립트는 걸리지 않는다', () => {
    const plain = ['src/app.ts', 'src/components/Button.tsx', 'README.md', 'docs/guide.md', 'scripts/deploy.sh', 'test/app.test.ts', 'src/key.ts', 'lib/stats.js'];
    expect(riskHits(plain, builtinRiskGlobs())).toEqual([]);
  });
});
