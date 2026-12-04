import type { AgentOverview } from '@api/agent.ts';
import type { UsageSummary } from '@api/usage.ts';

import { kfmt, STATE_NAMES, stateClass } from '../lib/format.ts';

/** 상단바 조각의 보이는 모양(순수 함수 — 시험한다). 옛 `ui.js` 의 `renderBattery`·`setAgentChip` 과 같은 규칙. */

/**
 * 사용량 응답의 모양인가. 저장해 둔 값(sessionStorage `da-usage` — 옛 화면도 쓴다)은 오류 응답(`{ok:false, result}`)일 수 있다 —
 * 모양을 보지 않고 그리면 그리기 중 예외로 화면 앱 전체가 내려간다.
 */
export function isUsageSummary(v: unknown): v is UsageSummary {
  if (v === null || typeof v !== 'object') {
    return false;
  }
  const d = v as Partial<Record<keyof UsageSummary, unknown>>;
  const windows = d.windows as Record<string, unknown> | null | undefined;
  return (
    typeof d.budget === 'object' &&
    d.budget !== null &&
    typeof d.limit === 'object' &&
    d.limit !== null &&
    typeof windows === 'object' &&
    windows !== null &&
    typeof windows['5h'] === 'object' &&
    typeof windows['24h'] === 'object'
  );
}

export interface BatteryView {
  /** battery 다음에 붙는 색 클래스(ok·warn·err) */
  readonly cls: string;
  /** 남은 비율(%) — 게이지 폭 */
  readonly width: number;
  readonly label: string;
  readonly title: string;
}

/**
 * Claude 사용량 배터리: 5시간 창의 남은 비율. 구독 사용률(실제값)을 먼저 쓰고, 못 읽었으면 토큰 합계로 추정한다 —
 * 추정치는 실제와 크게 다를 수 있어 `~` 와 「추정」을 붙이고 경고색을 쓰지 않는다. `d` 가 null 이면 조회 실패.
 */
export function batteryView(d: UsageSummary | null): BatteryView {
  if (d === null) {
    return { cls: 'err', width: 0, label: '사용량 조회 실패', title: '사용량 조회 실패\n클릭: 홈' };
  }
  const bu = d.budget;
  const lim = d.limit;
  const w = d.windows['5h'];
  const day = d.windows['24h'];
  const plan = d.plan;
  const rem = Math.max(0, Math.min(100, bu.remainingPct ?? 100));
  const k = lim.active ? 'err' : rem <= 15 ? 'err' : rem <= 40 ? 'warn' : 'ok';
  const est = plan === null && !lim.active;
  const stale = plan?.stale === true;
  const label = lim.active ? `한도 · 리셋 ${lim.untilText ?? ''}` : est ? `~${rem}% 추정` : `${rem}%${stale ? ' (이전 값)' : ''}`;
  const fh = plan?.fiveHour ?? null;
  const sd = plan?.sevenDay ?? null;
  const title =
    (lim.active ? `사용량 한도 도달 — 리셋 ${lim.untilText ?? ''}\n` : '') +
    (fh !== null
      ? `구독 사용률(실제) · 5시간 창 ${Math.round(fh.percent)}% (리셋 ${fh.resetsAtText ?? ''})` +
        (sd !== null ? ` · 7일 창 ${Math.round(sd.percent)}% (리셋 ${sd.resetsAtText ?? ''})` : '') +
        '\n'
      : `추정치: 최근 5시간 ${kfmt(bu.used)} / 용량 ${kfmt(bu.capacity)} 토큰${bu.learned ? ' (한도 시점 학습)' : ' (설정 예산)'}` +
        (d.planError ? `\n구독 API 조회 실패: ${d.planError}` : '') +
        '\n') +
    `봇 호출 토큰 · 5시간 ↑${kfmt(w.in)} ↓${kfmt(w.out)} (${w.calls}회) · 24시간 ↑${kfmt(day.in)} ↓${kfmt(day.out)}` +
    '\n클릭: 홈';
  return { cls: est ? 'ok' : k, width: rem, label, title };
}

export interface ChipView {
  /** chip 다음에 붙는 색 클래스('' 이면 기본) */
  readonly cls: string;
  readonly text: string;
}

/** 에이전트 상태 칩. `ov` 가 null 이면 조회 실패. */
export function chipView(ov: AgentOverview | null): ChipView {
  if (ov === null) {
    return { cls: 'err', text: '에이전트 상태 조회 실패' };
  }
  if (!ov.enabled) {
    return { cls: 'err', text: '에이전트 비활성' };
  }
  if (ov.activeId === null) {
    return { cls: '', text: ov.nextRef ? `에이전트 유휴 · 다음 ${ov.nextRef}` : '에이전트 유휴' };
  }
  const n = ov.activeIds.length || 1;
  const busy = ov.busyIds.includes(ov.activeId);
  const st = ov.activeState ?? '';
  return {
    cls: stateClass(st),
    text: `${busy ? '작업 중 · ' : ''}${STATE_NAMES[st] ?? st}${ov.activeRef ? ` · ${ov.activeRef}` : ''}${n > 1 ? ` 외 ${n - 1}건` : ''}`,
  };
}
