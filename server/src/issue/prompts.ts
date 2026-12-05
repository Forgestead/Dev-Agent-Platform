import type { IssueConfig } from '../config/issue.ts';
import type { Issue } from './github-client.ts';
import type { IssueSession } from './session.ts';
import { abbreviate, commitTypeFor } from './texts.ts';

/**
 * 이슈 에이전트 프롬프트: 시스템 프롬프트(참고 저장소 안내 포함), 분석 요청, 수정 요청.
 *
 * 출력 틀의 절 제목(`## 작업 유형`·`## 변경 요약`·`## 커밋 메시지` …)은 계약이다 — `texts.ts` 의 해석 함수와
 * 에이전트 화면의 강조 규칙이 이 제목을 본다. 바꾸면 둘 다 함께 고친다.
 */
export class IssuePrompts {
  readonly #issue: Pick<IssueConfig, 'testHint'>;
  readonly #referenceNote: (sessionId: number) => string;

  constructor(issue: Pick<IssueConfig, 'testHint'>, referenceNote: (sessionId: number) => string) {
    this.#issue = issue;
    this.#referenceNote = referenceNote;
  }

  systemPrompt(s: Pick<IssueSession, 'id' | 'projectPath' | 'baseBranch' | 'defaultBranch'>): string {
    return (
      `당신은 GitHub 저장소 '${s.projectPath}' 의 이슈를 처리하는 시니어 개발자입니다. ` +
      `현재 작업 디렉터리는 이 저장소의 origin/${s.baseBranch ?? s.defaultBranch} 기준 작업트리입니다. ` +
      '한국어로 답하되 코드 식별자/파일명은 원문을 유지하세요. 출력은 사내 메신저로 그대로 전달되므로 ' +
      "간결하게 쓰고 마크다운 표는 쓰지 마세요(헤더는 '## ' 만 사용). " +
      '저장소의 기존 코드 컨벤션을 따르고, 이슈 범위를 벗어난 리팩터링은 하지 마세요.' +
      this.#referenceNote(s.id)
    );
  }

  analyzePrompt(issue: Issue, notes: readonly string[]): string {
    let out =
      '아래 GitHub 이슈를 이 저장소에서 확인하고 수정 설계안을 작성하세요. 이 단계에서는 코드를 수정하지 마세요(읽기 전용).\n' +
      '저장소 루트의 CLAUDE.md / README / 컨벤션 문서가 있으면 먼저 읽고 그 규칙을 따르세요.\n\n' +
      `--- 이슈 #${issue.iid} ---\n` +
      `제목: ${issue.title}\n` +
      `작성자: ${issue.author}  라벨: [${issue.labels.join(', ')}]\n` +
      `URL: ${issue.webUrl}\n` +
      `본문:\n${issue.description.trim() === '' ? '(없음)' : issue.description}\n`;
    if (notes.length > 0) {
      out += '\n--- 이슈 코멘트 ---\n';
      for (const note of notes) {
        out += `- ${abbreviate(note, 800)}\n`;
      }
    }
    return out + ANALYZE_FORMAT;
  }

  fixPrompt(s: Pick<IssueSession, 'workType' | 'issueNumber'>): string {
    const hint = this.#issue.testHint;
    return (
      "설계안이 승인되었습니다. 방금 정리한 '## 수정 설계' 대로 코드를 수정하세요.\n" +
      "- 설계에 없는 변경은 하지 마세요. 필요하면 최소한으로 하고 '## 변경 요약'에 사유를 적으세요.\n" +
      `- 검증: ${hint.trim() === '' ? '가능한 범위에서 빌드/테스트를 실행하세요' : hint}` +
      ' (허용된 명령만 실행됩니다. 실행이 거부되거나 불가하면 그 사실과 이유를 적으세요)\n' +
      '- git 으로 커밋/브랜치/푸시를 하지 마세요. 커밋은 봇이 처리합니다.\n' +
      '- 임시 파일/디버그 출력은 남기지 마세요.\n\n' +
      '완료 후 다음 형식으로만 출력하세요(전체 1500자 이내):\n' +
      '## 변경 요약\n(파일별 한 줄)\n' +
      '## 검증 결과\n(실행한 검사·테스트·프리뷰 확인 내용과 결과. 화면을 고쳤으면 스크린샷 파일명을 함께)\n' +
      '## 커밋 메시지\n(사내 커밋 컨벤션: 첫 줄은 `feat|fix|docs|style|refactor|test|chore: 제목`(50자 이내, 이 작업은 ' +
      `${commitTypeFor(s.workType)} 권장), 빈 줄, 본문 2~5줄. 마지막 줄에 'Resolves #${s.issueNumber}')`
    );
  }
}

const ANALYZE_FORMAT = `
--- 출력 형식 (이 형식 그대로, 전체 2000자 이내) ---
## 작업 유형
(feature | fix | refactor | doc | hotfix 중 하나만 첫 단어로, 뒤에 한 줄 이유. 컨벤션: 브랜치 {유형}/{이슈번호},
 보통 작업은 프로젝트의 개발 브랜치에서 분기해 개발 브랜치로 PR, hotfix 만 배포 브랜치에서 분기해 배포 브랜치로 PR. hotfix 는 운영 장애로 즉시 배포가 필요한 경우에만)
## 원인
(재현 경로와 근본 원인. 관련 파일:라인 명시)
## 수정 설계
(변경할 파일과 내용을 번호 목록으로. 대안이 있으면 추천안을 먼저)
## 영향/위험
(영향 범위, 하위호환, 데이터/설정 변경 여부)
## 검증 방법
(실행할 테스트/확인 절차)
## 확인 필요
(불명확해 사용자에게 물어볼 점. 없으면 "없음")
`;
