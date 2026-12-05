import { useState } from 'react';

import type { ScreenProps } from '../../shell/screen-views.tsx';
import { AgentCard } from './AgentCard.tsx';
import { McpCard } from './McpCard.tsx';
import { PortsCard } from './PortsCard.tsx';
import { ProjectsCard } from './ProjectsCard.tsx';
import { SECTIONS, sectionHash, sectionOf } from './sections.ts';
import { SkillsCard } from './SkillsCard.tsx';
import { SystemCard } from './SystemCard.tsx';
import './settings.css';

/**
 * 설정 화면: 왼쪽 구획 목록 · 오른쪽 고른 구획(주소 `#s=<구획>`). 구획 목록은 보통 링크라 셸이 같은 화면의 `#` 만 바꾼다.
 * 고른 구획만 그린다(카드는 그릴 때 서버에서 다시 읽는다). 구성 묶음을 가져오면 `reload` 를 올린다 — 시스템 구획의 연동 카드가 다시 읽는다.
 * MCP 서버를 바꿔도 따로 알릴 곳이 없다 — 연동 카드는 시스템 구획에 있어 그 구획을 열 때 새로 읽는다.
 */
export function Settings({ hash }: ScreenProps) {
  const sec = sectionOf(hash);
  const [reload, setReload] = useState(0);
  return (
    <div className="wrap scr-settings">
      <div className="sgrid">
        <nav className="snav" aria-label="설정 구획">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`/settings${sectionHash(s.id)}`} data-sec={s.id} className={s.id === sec ? 'on' : undefined} aria-current={s.id === sec ? 'page' : undefined}>
              {s.label}
            </a>
          ))}
        </nav>
        <div className="spane" data-sec={sec}>
          {sec === 'system' && (
            <>
              <SystemCard onImported={() => setReload((n) => n + 1)} />
              <PortsCard reload={reload} />
            </>
          )}
          {sec === 'agent' && <AgentCard reload={reload} />}
          {sec === 'projects' && <ProjectsCard reload={reload} />}
          {sec === 'skills' && <SkillsCard reload={reload} />}
          {sec === 'mcp' && <McpCard reload={reload} onChanged={() => undefined} />}
        </div>
      </div>
    </div>
  );
}
