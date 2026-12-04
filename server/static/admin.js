// 홈 화면 스크립트(메신저·플랫폼 화면은 React 로 옮겼다 — web/src/screens/). 홈을 옮기면 이 파일을 지운다.
const { $, esc, fmt, ago, num, KOR, cls, isActive, I, toast } = UI;
/** 요소가 이 화면에 있을 때만 이벤트를 건다. */
function on(id, ev, fn) { const e = $(id); if (e) e.addEventListener(ev, fn); }

for (const [id, ic] of [['icBell','bell'],['icSearch','search'],['icMcp','pulse'],['icPlat','branch'],['icSys','pulse'],['icSkill','book'],['icAgent','agent'],['icArrow','arrow'],['icTerm','terminal'],['icPlus','plus']]) { const e=$(id); if (e) e.innerHTML = I[ic]; }

// ---------------------------------------------------------------- 첫 실행 길잡이(아직 채우지 않은 설정)
async function loadSystem() {
  let s; try { s = await (await fetch('/api/system/status')).json(); } catch (e) { return; }
  const banner = $('setupBanner');
  if (banner) {
    const need = s.setup || [];
    banner.style.display = need.length ? '' : 'none';
    if (need.length) banner.innerHTML = `${I.warn}<span>아직 설정하지 않은 항목이 있습니다: <b>${need.map(esc).join(' · ')}</b></span><a class="btn sm" href="/platform">설치 점검 열기</a>`;
  }
  return s;
}

// ---------------------------------------------------------------- issue agent
const ORDER = {NEW:0, PREPARING:1, ANALYZING:1, READY:2, DESIGN_WAIT:2, FIXING:3, VERIFYING:4, REVIEW_WAIT:5, PUSHING:6, DONE:7};
let ACTIVE_ID = null;
async function loadIssues() {
  let d; try { d = await (await fetch('/api/agent/overview?limit=40')).json(); } catch(e) { UI.setAgentChip(null); return; }
  UI.setAgentChip(d);
  window.LAST_OVERVIEW = { at: Date.now(), data: d };   // 홈 화면이 같은 응답을 다시 쓴다
  const act = $('issueActive');
  if (!d.enabled) { act.innerHTML = `<div class="callout err"><span class="ic">${I.warn}</span><span>이슈 에이전트가 비활성 상태입니다 (ISSUE_ENABLED=false).</span></div>`; $('issueRecent').innerHTML=''; return; }
  const activeIds = d.activeIds || (d.activeId != null ? [d.activeId] : []);
  const busyIds = d.busyIds || [];
  const actives = activeIds.map(id => (d.sessions||[]).find(x => x.id === id)).filter(Boolean);
  ACTIVE_ID = d.activeId;
  const sig = actives.length ? actives.map(s => `${s.id}|${s.state}|${busyIds.includes(s.id)}|${s.feedbackRounds}`).join(';') : 'idle|'+(d.nextRef||'');
  const typing = [...document.querySelectorAll('.issueReplyIn')].some(i => document.activeElement === i || i.value);
  if (sig === act.dataset.sig && typing) { /* 피드백 입력 중 — 다시 그리지 않음 */ }
  else if (sig === act.dataset.sig && actives.length) { actives.forEach(s => { const w = act.querySelector(`.active[data-id="${s.id}"] .dots span`); if (w) w.textContent = ago(s.updatedAt); }); }
  else if (!actives.length) {
    act.dataset.sig = sig;
    act.innerHTML = `<div class="active"><div class="in"><div class="ref"><span class="badge gray">유휴</span><span>진행 중인 이슈 없음${d.nextRef?' · 다음 대기 '+esc(d.nextRef):''}</span></div>
      <div class="hint" style="margin-top:8px">라벨 <code>ai-fix</code> 이슈가 등록되면 자동으로 시작합니다(동시 ${d.concurrency||1}건). 아래 입력으로 수동 시작도 됩니다.</div></div></div>`;
  } else {
    act.dataset.sig = sig;
    act.innerHTML = actives.map(s => {
      const waiting = s.state==='DESIGN_WAIT'||s.state==='REVIEW_WAIT'; const cur = ORDER[s.state]; const busy = busyIds.includes(s.id);
      const dots = ['ANALYZING','DESIGN_WAIT','FIXING','VERIFYING','REVIEW_WAIT','PUSHING','DONE'].map(k => { const o=ORDER[k]; return `<i class="${o<cur?'d':o===cur?(waiting?'w':'c'):''}"></i>`; }).join('');
      return `<div class="active ${waiting?'wait':'run'}" data-id="${s.id}"><div class="in">
      <div class="ref"><span class="badge ${cls(s.state)}">${busy?'작업 중 · ':''}${KOR[s.state]}</span><span>${esc(s.projectPath)}#${s.issueNumber}</span>${s.feedbackRounds?`<span style="color:var(--muted)">피드백 ${s.feedbackRounds}</span>`:''}</div>
      <div class="ttl">${esc(s.issueTitle)}</div>
      <div class="dots">${dots}<span>${ago(s.updatedAt)}</span></div>
      <div class="row" style="flex-wrap:wrap">
        <a class="btn primary" href="/agent.html#s=${s.id}">${waiting ? (s.state==='DESIGN_WAIT'?'설계안 검토하기':'변경 내용 검토하기') : '실시간 활동 보기'} ${I.arrow}</a>
        ${waiting ? `<button class="btn" onclick="issueReply('진행', ${s.id})" ${busy?'disabled':''}>${I.check}진행</button>` : ''}<button class="btn danger" onclick="issueAbort(${s.id})" ${busy&&waiting?'disabled':''}>${I.x}중단</button>
      </div>
      ${waiting ? `<div class="row" style="margin-top:10px"><div class="field"><input class="issueReplyIn" data-id="${s.id}" placeholder="피드백 문장 (Enter)" autocomplete="off"></div><button class="btn" onclick="issueReply(null, ${s.id})">${I.send}보내기</button></div>` : ''}
    </div></div>`; }).join('') + (actives.length > 1 ? `<div class="hint" style="margin-top:6px">동시 ${actives.length}/${d.concurrency||actives.length}건 진행 중. 자기방에서 답할 땐 「repo#1 진행」처럼 대상을 앞에 붙입니다.</div>` : '');
    document.querySelectorAll('.issueReplyIn').forEach(inp => inp.addEventListener('keydown', e => { if (e.key==='Enter') issueReply(null, Number(inp.dataset.id)); }));
  }
  const list = (d.sessions||[]).filter(x => !activeIds.includes(x.id)).slice(0,6);
  $('issueCount').textContent = (d.sessions||[]).length;
  $('issueRecent').innerHTML = list.map(x => `<a class="sess" href="/agent.html#s=${x.id}"><span class="badge ${cls(x.state)}">${KOR[x.state]||x.state}</span><span class="ref">${esc(x.projectPath.split('/').pop())}#${x.issueNumber}</span><span class="ttl" title="${esc(x.issueTitle)}">${esc(x.issueTitle)}</span><span class="when">${ago(x.updatedAt)}</span></a>`).join('')
    || '<div class="md-empty">세션 이력이 없습니다.</div>';
}
async function issueReply(text, sessionId) {
  const inp = sessionId != null ? document.querySelector(`.issueReplyIn[data-id="${sessionId}"]`) : null;
  const t = text || (inp ? inp.value.trim() : ''); if (!t) return;
  if (t==='중단') return issueAbort(sessionId);
  document.querySelectorAll(`#issueActive .active[data-id="${sessionId}"] button`).forEach(b => b.disabled = true);   // 연타 방지
  let ok = false;
  try {
    const r = await (await fetch('/api/issues-reply', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body: new URLSearchParams({text: t, sessionId: sessionId != null ? String(sessionId) : ''})})).json();
    ok = /전달했습니다/.test(r.result); toast(r.result, ok?'ok':'err');
  } catch(e) { toast('전송 실패', 'err'); }
  if (ok && inp) inp.value=''; setTimeout(loadIssues, 800);
}
async function issueAbort(sessionId) {
  if (!confirm('진행 중인 이슈를 중단할까요? 작업트리 변경은 버려지고 실행 중인 작업은 즉시 종료됩니다.')) return;
  const id = sessionId != null ? sessionId : ACTIVE_ID;
  if (id == null) { toast('중단할 세션이 없습니다', 'err'); return; }
  try { const r = await (await fetch(`/api/agent/sessions/${id}/abort`, {method:'POST'})).json(); toast(r.result); } catch(e) { toast('실행 실패', 'err'); }
  setTimeout(loadIssues, 800);
}
async function issueCommandText(t) {
  if (t==='중단') return issueAbort(null);
  try { const r = await (await fetch('/api/issues-command?cmd='+encodeURIComponent(t), {method:'POST'})).json(); toast((r.result||'').split('\n')[0]); } catch(e) { toast('실행 실패', 'err'); }
  setTimeout(loadIssues, 800);
}
async function issueCommand() { const t = $('issueCmd').value.trim(); if (!t) return; $('issueCmd').value=''; issueCommandText(t); }


on('issueCmd', 'keydown', e => { if(e.key==='Enter') issueCommand(); });
