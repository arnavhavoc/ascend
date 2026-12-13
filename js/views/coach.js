// AI coach UI: chat page, daily-brief card, weight report, roast notifications, settings.
import { S, saveProfile } from '../store.js';
import * as AI from '../ai.js';
import { ic } from '../icons.js';
import { openSheet, toast } from '../ui.js';
import { esc } from '../util.js';
import { go, back, refresh } from '../router.js';

// minimal safe markdown: **bold**, bullets, line breaks
export function md(t) {
  const lines = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$)/g, '$1<i>$2</i>').split('\n');
  let html = '', inList = false;
  for (const l of lines) {
    const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/);
    if (m) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${m[1]}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    html += l.trim() ? `<p>${l}</p>` : '';
  }
  return html + (inList ? '</ul>' : '');
}

// ───────── settings sheet
export function aiSettingsSheet(onDone) {
  const c = AI.aiCfg();
  openSheet(`
    <div class="sheet-head"><h3>AI coach settings</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>
    <div class="card"><div class="row" style="align-items:flex-start">${ic('sparkles')}<div class="small muted grow">Ascend uses Google Gemini. Your key is stored only in <b>your</b> private account data — it is never in the app's code or the public repo.
      Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>.</div></div></div>
    <label class="field"><span>Gemini API key</span><input class="input" data-key type="password" autocomplete="off" spellcheck="false" placeholder="Paste your key" value="${esc(c.key)}"></label>
    <div class="field"><span>Coach tone</span><div class="seg" data-tone>${[['mild', 'Mild'], ['hard', 'Hard'], ['savage', 'Savage']].map(([v, l]) => `<button class="${c.tone === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="set-row"><div class="grow"><b>Savage notifications</b><span>Roast captions to fire you up</span></div><label class="switch"><input type="checkbox" data-notify ${c.notify ? 'checked' : ''}><i></i></label></div>
    <div class="err" data-err></div>
    <div class="sheet-foot">${c.key ? '<button class="btn danger" data-clear>Remove key</button>' : ''}<button class="btn primary" data-save>Save & test</button></div>`,
  {
    onMount(el, close) {
      let tone = c.tone;
      el.querySelector('[data-tone]').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; tone = b.dataset.v; el.querySelectorAll('[data-tone] button').forEach(x => x.classList.toggle('on', x === b)); };
      el.querySelector('[data-clear]')?.addEventListener('click', () => { S.profile.ai = { ...c, key: '' }; saveProfile(true); toast('AI key removed'); close(); onDone?.(); refresh(); });
      el.querySelector('[data-save]').onclick = async e => {
        const b = e.currentTarget, key = el.querySelector('[data-key]').value.trim(), err = el.querySelector('[data-err]');
        const notify = el.querySelector('[data-notify]').checked;
        if (!key) { err.textContent = 'Paste your API key first.'; return; }
        b.disabled = true; b.textContent = 'Testing…'; err.textContent = '';
        try {
          if (key !== c.key) await AI.testKey(key);
          S.profile.ai = { ...c, key, tone, notify }; await saveProfile(true);
          if (notify) askNotifyPermission(); startRoasts();
          toast('AI coach connected ⚡'); close(); onDone?.(); refresh();
        } catch (x) { err.textContent = x.message; b.disabled = false; b.textContent = 'Save & test'; }
      };
    },
  });
}

const needKey = (what = 'this') => `<div class="ai-empty">${ic('sparkles')}<div class="grow"><b>Unlock the AI coach</b><span>Add your free Gemini key to use ${what}.</span></div><button class="btn-pill" data-aiset>Set up ${ic('chevR')}</button></div>`;

// ───────── Home: daily brief card
export function briefCardHTML() {
  if (!AI.aiReady()) return `<div class="ai-card">${needKey('daily analysis, the chat coach and lift targets')}</div>`;
  const c = AI.cached('brief', AI.briefSig());
  return `<div class="ai-card" data-brief>${c ? briefInner(c.v) : `<div class="ai-load">${ic('sparkles')}<span>Coach is analysing your training…</span></div>`}</div>`;
}
function briefInner(b) {
  const C = 2 * Math.PI * 22;
  return `<div class="ai-head"><span class="pill dark dot">AI Daily Brief</span><button class="icon-btn sm" data-brief-refresh aria-label="Refresh">${ic('refresh')}</button></div>
    <div class="row" style="align-items:flex-start;margin-top:10px">
      <div class="grow"><h3 class="ai-hl">${esc(b.headline || 'Daily brief')}</h3><p class="ai-p">${esc(b.verdict || '')}</p></div>
      <div class="ring sm"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="22" fill="none" stroke="#2c2a2b" stroke-width="5"/><circle cx="26" cy="26" r="22" fill="none" stroke="#c6e421" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (b.score || 0) / 100)}"/></svg><b>${b.score ?? '–'}</b></div>
    </div>
    ${b.today ? `<div class="ai-today">${ic('target')}<span>${esc(b.today)}</span></div>` : ''}
    <div class="ai-cols">
      ${b.wins?.length ? `<div><h4>${ic('checkCircle')} Wins</h4><ul>${b.wins.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${b.fix?.length ? `<div class="bad"><h4>${ic('zap')} Fix this</h4><ul>${b.fix.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    </div>
    ${b.nutrition ? `<p class="ai-p small" style="margin-top:8px">${ic('flame', 'inline')} ${esc(b.nutrition)}</p>` : ''}
    ${b.quote ? `<div class="ai-quote">“${esc(b.quote)}”</div>` : ''}
    <div class="row" style="margin-top:10px"><button class="btn-pill grow" data-go="#/coach" style="justify-content:center">Ask the coach ${ic('chevR')}</button></div>`;
}
/** Call after rendering the home view: fetches the brief if it isn't cached. */
export function mountBrief(root) {
  const box = root.querySelector('[data-brief]');
  root.querySelector('[data-aiset]')?.addEventListener('click', () => aiSettingsSheet());
  if (!box) return;
  const load = async force => {
    if (force) box.innerHTML = `<div class="ai-load">${ic('sparkles')}<span>Re-analysing…</span></div>`;
    try { const b = await AI.dailyBrief({ force }); if (box.isConnected) box.innerHTML = briefInner(b); }
    catch (e) { if (box.isConnected) box.innerHTML = `<div class="ai-load err-t">${ic('info')}<span>${esc(e.message)}</span><button class="link-btn" data-brief-refresh>Retry</button></div>`; }
  };
  box.addEventListener('click', e => {
    if (e.target.closest('[data-brief-refresh]')) { e.stopPropagation(); load(true); }
  });
  if (!box.querySelector('.ai-head')) load(false);
}

// ───────── Progress: weekly weight report
export function weightReportHTML() {
  if (!AI.aiReady()) return '';
  return `<div class="ai-card" data-wrep style="margin-top:10px"><div class="ai-load">${ic('sparkles')}<span>AI weekly weight report…</span></div></div>`;
}
export function mountWeightReport(root) {
  const box = root.querySelector('[data-wrep]'); if (!box) return;
  const arrow = { down: '↓', up: '↑', flat: '→', unknown: '·' };
  const load = async force => {
    try {
      const r = await AI.weightReport({ force });
      if (!box.isConnected) return;
      box.innerHTML = `<div class="ai-head"><span class="pill dark dot">AI Weekly Weight Report</span><button class="icon-btn sm" data-wr aria-label="Refresh">${ic('refresh')}</button></div>
        <div class="row" style="margin-top:10px;align-items:flex-start"><div class="grow"><h3 class="ai-hl">${esc(r.title || 'Weekly report')}</h3><p class="ai-p">${esc(r.summary || '')}</p></div>
          <div class="wr-badge"><b>${arrow[r.trend] || '·'}</b><span>${esc(r.rate || '')}</span></div></div>
        ${r.action ? `<div class="ai-today">${ic('target')}<span>${esc(r.action)}</span></div>` : ''}
        ${r.eta ? `<p class="tiny muted" style="margin:8px 0 0">${ic('calendar', 'inline')} ${esc(r.eta)}</p>` : ''}`;
    } catch (e) { if (box.isConnected) box.innerHTML = `<div class="ai-load err-t">${ic('info')}<span>${esc(e.message)}</span><button class="link-btn" data-wr>Retry</button></div>`; }
  };
  box.addEventListener('click', e => { if (e.target.closest('[data-wr]')) { box.innerHTML = `<div class="ai-load">${ic('sparkles')}<span>Re-analysing…</span></div>`; load(true); } });
  load(false);
}

// ───────── Chat page
const chatKey = () => `ascend_chat_${S.user?.uid}`;
const loadChat = () => { try { return JSON.parse(localStorage.getItem(chatKey())) || []; } catch { return []; } };
const saveChat = h => localStorage.setItem(chatKey(), JSON.stringify(h.slice(-40)));
const STARTERS = ['Analyse my last week', 'Why is my bench stalling?', 'How much protein should I eat?', 'Build me a high-protein Indian meal plan', 'Should I deload?', 'Fix my lateral raise form'];

export function coachView(el) {
  let hist = loadChat(), busy = false, ctrl = null;
  const draw = () => {
    el.innerHTML = `
      <div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>AI Coach</h2><button class="icon-btn" data-menu aria-label="Settings">${ic('settings')}</button></div>
      ${!AI.aiReady() ? `<div class="ai-card">${needKey('the coach chat')}</div>` : `
      <div class="chat" data-chat>
        ${!hist.length ? `<div class="chat-hello"><div class="logo-mark">${ic('sparkles')}</div><h3>Your coach knows your numbers.</h3><p class="small muted">Ask anything about training, diet, muscles or recovery — answers use your real workout history.</p>
          <div class="chips" style="justify-content:center;margin-top:12px">${STARTERS.map(s => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}
        ${hist.map(m => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}">${m.role === 'user' ? esc(m.text) : md(m.text)}</div>`).join('')}
        ${busy ? `<div class="msg ai typing"><span></span><span></span><span></span></div>` : ''}
      </div>
      <form class="chat-bar" data-form><textarea class="input" data-in rows="1" placeholder="Ask your coach…" ${busy ? 'disabled' : ''}></textarea><button class="icon-btn acc" type="submit" aria-label="Send" ${busy ? 'disabled' : ''}>${ic('chevR')}</button></form>`}`;
    const c = el.querySelector('[data-chat]'); if (c) window.scrollTo(0, document.body.scrollHeight);
    const ta = el.querySelector('[data-in]');
    if (ta) { ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; }; ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.querySelector('[data-form]').requestSubmit(); } }; }
  };
  const send = async q => {
    q = q.trim(); if (!q || busy) return;
    const prior = hist.slice(); hist.push({ role: 'user', text: q }); busy = true; draw();
    ctrl = new AbortController();
    try { const a = await AI.chat(prior, q, ctrl.signal); hist.push({ role: 'model', text: a }); }
    catch (e) { if (e.name !== 'AbortError') hist.push({ role: 'model', text: '⚠️ ' + e.message }); }
    busy = false; saveChat(hist); if (el.isConnected) draw();
  };
  el.onclick = e => {
    const t = e.target.closest('[data-back],[data-menu],[data-q],[data-aiset]'); if (!t) return;
    if (t.matches('[data-back]')) back('#/home');
    else if (t.matches('[data-aiset]')) aiSettingsSheet(draw);
    else if (t.matches('[data-menu]')) {
      openSheet(`<h3>Coach</h3><div class="menu-list"><button data-s>${ic('settings')}<span class="grow">AI settings</span></button><button data-c class="danger">${ic('trash')}<span class="grow">Clear conversation</span></button></div>`,
        { onMount(s, close) { s.querySelector('[data-s]').onclick = () => { close(); aiSettingsSheet(draw); }; s.querySelector('[data-c]').onclick = () => { hist = []; saveChat(hist); close(); draw(); }; } });
    }
    else if (t.dataset.q) send(t.dataset.q);
  };
  el.onsubmit = e => { e.preventDefault(); const ta = el.querySelector('[data-in]'); const q = ta.value; ta.value = ''; send(q); };
  draw();
  return () => { ctrl?.abort(); el.onclick = el.onsubmit = null; };
}

// ───────── Roast notifications
let roastTimer = null;
export function askNotifyPermission() {
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch { }
}
async function showNotification(text) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration();
      const opts = { body: text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'ascend-roast', renotify: true };
      if (reg?.showNotification) return reg.showNotification('ASCEND', opts);
      return new Notification('ASCEND', opts);
    }
  } catch { }
}
/** In-app banner that slides down from the top. */
export function roastBanner(text) {
  document.querySelector('.roast')?.remove();
  const d = document.createElement('div'); d.className = 'roast';
  d.innerHTML = `<div class="roast-ic">${ic('flame')}</div><div class="grow"><b>ASCEND</b><span>${esc(text)}</span></div><button class="icon-btn sm plain" aria-label="Dismiss">${ic('x')}</button>`;
  d.onclick = e => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); if (!e.target.closest('button')) go('#/coach'); };
  document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('show'));
  setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); }, 9000);
}
const roastIdxKey = () => `ascend_roast_${S.user?.uid}`;
async function fireRoast({ banner = true, now = false } = {}) {
  if (!AI.aiReady() || (!now && (!AI.aiCfg().notify || S.active))) return;
  let caps; try { caps = await AI.roastBatch(); } catch (e) { if (now) toast(e.message, 3500); return; }
  if (!caps?.length) return;
  const st = JSON.parse(localStorage.getItem(roastIdxKey()) || '{}');
  const i = (st.i || 0) % caps.length, text = caps[i];
  localStorage.setItem(roastIdxKey(), JSON.stringify({ i: i + 1, t: Date.now() }));
  if (document.visibilityState === 'visible') { if (banner) roastBanner(text); if (now) showNotification(text); }
  else showNotification(text);
}
/** Start periodic roasts: one ~25 s after opening (max once per 3 h), then every 45 min while the app is open. */
export function startRoasts() {
  stopRoasts();
  if (!AI.aiReady() || !AI.aiCfg().notify) return;
  const st = JSON.parse(localStorage.getItem(roastIdxKey()) || '{}');
  if (Date.now() - (st.t || 0) > 3 * 3600e3) setTimeout(() => fireRoast(), 25000);
  roastTimer = setInterval(() => fireRoast(), 45 * 60e3);
  document.addEventListener('visibilitychange', onVis);
}
function onVis() { if (document.visibilityState === 'hidden') { const st = JSON.parse(localStorage.getItem(roastIdxKey()) || '{}'); if (Date.now() - (st.t || 0) > 3 * 3600e3) setTimeout(() => fireRoast({ banner: false }), 60e3); } }
export function stopRoasts() { clearInterval(roastTimer); roastTimer = null; document.removeEventListener('visibilitychange', onVis); }
export { fireRoast };

// ───────── Workout: AI target for one lift
export async function liftTargetSheet(exId, exName, onApply) {
  if (!AI.aiReady()) { aiSettingsSheet(); return; }
  const u = S.profile.units;
  openSheet(`<div class="sheet-head"><h3 class="grow">AI target · ${esc(exName)}</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div><div data-out><div class="ai-load">${ic('sparkles')}<span>Checking your last sessions…</span></div></div>`,
  {
    async onMount(el, close) {
      const out = el.querySelector('[data-out]');
      try {
        const t = await AI.liftTarget(exId);
        const lab = { increase: 'Go heavier', hold: 'Hold the weight', reps: 'Beat your reps', deload: 'Deload', start: 'Starting point' }[t.action] || 'Target';
        out.innerHTML = `<div class="hero"><div class="grow"><span class="tiny" style="font-weight:700;text-transform:uppercase;letter-spacing:.06em;opacity:.7">${esc(lab)}</span>
            <h2 style="font-size:28px;margin-top:4px">${t.weight != null ? esc(t.weight) + ' ' + esc(u) : '—'} <small style="font-size:15px;opacity:.7">× ${esc(t.reps || '')}</small></h2>
            <p>${esc(t.sets || '')} working sets</p></div><div class="ring" style="width:64px;height:64px"><b style="font-size:26px">${{ increase: '↑', hold: '=', reps: '+1', deload: '↓', start: '•' }[t.action] || '•'}</b></div></div>
          <div class="card"><p class="small" style="margin:0;line-height:1.5">${esc(t.why || '')}</p>${t.cue ? `<p class="small acc" style="margin:8px 0 0">${ic('info', 'inline')} ${esc(t.cue)}</p>` : ''}</div>
          ${t.weight != null ? `<button class="btn primary block" data-apply>${ic('check')} Apply ${esc(t.weight)} ${esc(u)} to remaining sets</button>` : ''}`;
        out.querySelector('[data-apply]')?.addEventListener('click', () => { onApply?.(t); close(); });
      } catch (e) { out.innerHTML = `<div class="ai-load err-t">${ic('info')}<span>${esc(e.message)}</span></div>`; }
    },
  });
}
