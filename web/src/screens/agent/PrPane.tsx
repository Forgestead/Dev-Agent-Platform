import type { IssueSessionView } from '@api/agent.ts';

import { useNow } from '../../lib/awake.tsx';
import { prView } from './view.ts';

/**
 * 「PR」 탭(§7): PR 링크·head·CI 체크(또는 CI 가 없을 때의 검사 명령 결과)·실패 로그 끝·병합 대기 까닭·병합 기록.
 * 체크·로그는 지금 head 의 것만 보인다(앞 커밋의 것이면 「이 커밋의 CI 결과 없음」 안내 — 고침 I2).
 * 서버가 준 글(체크 이름·로그·까닭)은 React 가 이스케이프한다. 주소는 `prView` 가 http(s) 만 남긴다.
 */
export function PrPane({ s }: { readonly s: IssueSessionView }) {
  const now = useNow(30_000, s.active);
  const v = prView(s, now);
  if (v === null) {
    return (
      <div className="md" id="prPane">
        <div className="md-empty">아직 PR 이 없습니다. PR 을 올리면 여기에 CI 를 보여 줍니다.</div>
      </div>
    );
  }
  return (
    <div className="prpane" id="prPane">
      <div className="prhead">
        {v.url !== null ? (
          <a id="prLink" href={v.url} target="_blank" rel="noreferrer">
            {v.title}
          </a>
        ) : (
          <span id="prLink">{v.title}</span>
        )}
        <code id="prHead" title={s.headSha ?? ''}>
          head {v.head}
        </code>
        <span className={`badge ${v.ciCls}`} id="prCi">
          {v.ci}
        </span>
      </div>
      {v.reason !== null ? (
        <div className="callout warn" id="prReason">
          {v.reason}
        </div>
      ) : null}
      {v.merged !== null ? (
        <div className="callout info" id="prMerged">
          {v.merged}
        </div>
      ) : null}
      {v.stale !== null ? (
        <div className="hint" id="prStale">
          {v.stale}
        </div>
      ) : null}
      <dl className="prmeta">
        {v.presence !== null ? (
          <>
            <dt>CI</dt>
            <dd id="prPresence">{v.presence}</dd>
          </>
        ) : null}
        {v.mergeState !== null ? (
          <>
            <dt>병합 상태</dt>
            <dd id="prMergeState">{v.mergeState}</dd>
          </>
        ) : null}
        {v.since !== null ? (
          <>
            <dt>확인 시작</dt>
            <dd>{v.since}</dd>
          </>
        ) : null}
      </dl>
      {v.checks.length > 0 ? (
        <table className="prchecks" id="prChecks">
          <thead>
            <tr>
              <th>체크</th>
              <th>결과</th>
              <th>필수</th>
            </tr>
          </thead>
          <tbody>
            {v.checks.map((c, i) => (
              // 이름이 같은 체크가 여럿일 수 있다(다른 워크플로의 같은 작업 이름) — 자리를 함께 키로
              <tr key={`${i}:${c.name}`}>
                <td>
                  {c.link !== null ? (
                    <a href={c.link} target="_blank" rel="noreferrer">
                      {c.name}
                    </a>
                  ) : (
                    c.name
                  )}
                </td>
                <td>
                  <span className={`badge ${c.cls}`}>{c.status}</span>
                </td>
                <td>{c.required ? '필수' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {v.local !== null ? (
        <details className="prlocal" id="prLocal" open={!v.local.ok}>
          <summary>
            <span className={`badge ${v.local.ok ? 'ok' : 'err'}`}>{v.local.ok ? '통과' : '실패'}</span> 검사 명령 <code>{v.local.command}</code> · {v.local.elapsed}
          </summary>
          <pre>{v.local.output || '(출력 없음)'}</pre>
        </details>
      ) : null}
      {v.logs.map((l, i) => (
        <details key={`${i}:${l.name}`} className="prlog" open>
          <summary>
            실패 로그 끝 — {l.name}
            {l.url !== null ? (
              <>
                {' · '}
                <a href={l.url} target="_blank" rel="noreferrer">
                  전체 로그
                </a>
              </>
            ) : null}
          </summary>
          <pre>{l.tail ?? '(로그를 읽지 못했습니다 — 링크에서 보세요)'}</pre>
        </details>
      ))}
    </div>
  );
}
