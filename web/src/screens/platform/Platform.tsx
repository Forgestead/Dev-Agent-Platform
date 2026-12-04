import { useState } from 'react';

import type { ScreenProps } from '../../shell/react-screens.tsx';
import { AgentCard } from './AgentCard.tsx';
import { McpCard } from './McpCard.tsx';
import { PortsCard } from './PortsCard.tsx';
import { SkillsCard } from './SkillsCard.tsx';
import { SystemCard } from './SystemCard.tsx';
import './platform.css';

/**
 * 플랫폼 화면: 시스템(설치 점검·구성 묶음·재시작) · 에이전트 설정(모델·대상 프로젝트)/스킬 · MCP 서버/연동 세 열.
 * 구성 묶음을 가져오면 나머지 카드를 다시 읽는다(`reload`).
 */
export function Platform(_props: ScreenProps) {
  const [reload, setReload] = useState(0);
  const [ports, setPorts] = useState(0);
  return (
    <div className="wrap scr-platform">
      <div className="grid pgrid">
        <div className="col">
          <SystemCard onImported={() => setReload((n) => n + 1)} />
        </div>
        <div className="col">
          <AgentCard reload={reload} />
          <SkillsCard reload={reload} />
        </div>
        <div className="col">
          <McpCard reload={reload} onChanged={() => setPorts((n) => n + 1)} />
          <PortsCard reload={ports} />
        </div>
      </div>
    </div>
  );
}
