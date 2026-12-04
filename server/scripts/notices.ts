import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * 함께 배포하는 서드파티 소프트웨어 목록(`THIRD_PARTY_NOTICES.md`). 빌드(`scripts/build.ts`)가 실행 파일 옆에 쓴다.
 * 빌드가 **실제로 묶은 패키지만** 적는다(빌드 메타 정보의 입력 파일에서 `node_modules/<패키지>` 를 뽑는다) — 설치만 되고 묶이지 않은 것
 * (선택 의존성의 Claude Code 실행 파일 등)은 넣지 않는다. 화면에 넣은 외부 파일(`vendor/*`)과 Bun 런타임도 적는다.
 */

export interface PackageNotice {
  readonly name: string;
  readonly version: string;
  readonly license: string;
  readonly homepage: string | null;
  /** 패키지에 든 라이선스 파일의 글(없으면 null) */
  readonly text: string | null;
}

/** 빌드 입력 경로들에서 묶인 패키지의 폴더(이름 → 폴더). 중첩된 node_modules 면 가장 안쪽 것. */
export function bundledPackages(inputs: readonly string[], cwd: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const input of inputs) {
    const path = resolve(cwd, input).split('\\').join('/');
    const at = path.lastIndexOf('/node_modules/');
    if (at < 0) {
      continue;
    }
    const m = /^((?:@[^/]+\/)?[^/]+)\//.exec(path.slice(at + '/node_modules/'.length));
    if (m !== null) {
      out.set(m[1]!, `${path.slice(0, at)}/node_modules/${m[1]}`);
    }
  }
  return new Map([...out].sort(([a], [b]) => a.localeCompare(b)));
}

const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

function licenseText(dir: string): string | null {
  const file = existsSync(dir) ? readdirSync(dir).find((n) => LICENSE_FILE.test(n)) : undefined;
  return file === undefined ? null : readFileSync(join(dir, file), 'utf8').trim();
}

/** 패키지 폴더 하나의 알림(이름·버전·라이선스·라이선스 글). */
export function packageNotice(dir: string): PackageNotice {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
    license?: string | { type?: string };
    homepage?: string;
    repository?: string | { url?: string };
  };
  const license = typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? '알 수 없음');
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  return {
    name: pkg.name,
    version: pkg.version,
    license,
    homepage: pkg.homepage ?? repo?.replace(/^git\+/, '').replace(/\.git$/, '') ?? null,
    text: licenseText(dir),
  };
}

/** 화면에 넣은 외부 파일(`vendor/<이름>/`): 라이선스 글과 VERSION.md 의 첫 내용. */
export function vendorNotices(staticDir: string): { name: string; version: string | null; text: string | null }[] {
  const vendor = join(staticDir, 'vendor');
  if (!existsSync(vendor)) {
    return [];
  }
  return readdirSync(vendor, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      const dir = join(vendor, e.name);
      const versionFile = join(dir, 'VERSION.md');
      const info = existsSync(versionFile) ? readFileSync(versionFile, 'utf8') : '';
      // VERSION.md 의 첫 제목이 이름(`# highlight.js (vendored)`), 굵은 글씨가 버전(`**11.12.0**`)
      const name = /^#\s+(.+?)(?:\s+\(.*\))?\s*$/m.exec(info)?.[1] ?? e.name;
      const version = /\*\*([^*]+)\*\*/.exec(info)?.[1] ?? null;
      return { name, version, text: licenseText(dir) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function noticesText(opts: {
  readonly appVersion: string;
  readonly bunVersion: string;
  readonly target: string;
  readonly packages: readonly PackageNotice[];
  readonly vendors: readonly { name: string; version: string | null; text: string | null }[];
}): string {
  const out: string[] = [
    '# 함께 배포하는 서드파티 소프트웨어',
    '',
    `Dev Agent ${opts.appVersion} 실행 파일(${opts.target})에 들어 있는 서드파티 소프트웨어와 그 라이선스입니다. 빌드가 실제로 묶은 것만 적었습니다.`,
    '',
    `## Bun ${opts.bunVersion} (런타임)`,
    '',
    '실행 파일은 Bun 런타임을 품고 있습니다. Bun 은 MIT 라이선스이고, 정적으로 링크한 JavaScriptCore(LGPL-2.0) 등 여러 오픈소스 구성 요소를 포함합니다.',
    `구성 요소와 라이선스 전문: https://github.com/oven-sh/bun/blob/bun-v${opts.bunVersion}/LICENSE.md`,
    'LGPL 구성 요소의 소스: https://github.com/oven-sh/WebKit',
    '',
  ];
  for (const p of opts.packages) {
    out.push(`## ${p.name} ${p.version} — ${p.license}`, '');
    if (p.homepage !== null) {
      out.push(p.homepage, '');
    }
    out.push(p.text === null ? `(패키지에 라이선스 파일이 없습니다. ${p.license} 라이선스입니다.)` : fence(p.text), '');
  }
  for (const v of opts.vendors) {
    out.push(`## ${v.name}${v.version === null ? '' : ` ${v.version}`} (화면에 넣은 파일)`, '');
    out.push(v.text === null ? '(라이선스 파일이 없습니다.)' : fence(v.text), '');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

function fence(text: string): string {
  const ticks = text.includes('```') ? '````' : '```';
  return `${ticks}\n${text}\n${ticks}`;
}
