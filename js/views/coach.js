// AI coach UI: chat page, daily-brief bento, weight report, roast notifications, settings.
import { S, saveProfile } from '../store.js';
import * as AI from '../ai.js';
import { addNote, notes } from '../inbox.js';
import { ic } from '../icons.js';
import { openSheet, toast, menuSheet } from '../ui.js';
import { esc, iso, mondayOf } from '../util.js';
import { go, back, refresh } from '../router.js';

// minimal safe markdown: **bold**, *italic*, bullets, line breaks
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
const plain = t => String(t).replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$)/g, '$1$2');
const hhmm = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const orb = (cls = '') => `<span class="orb ${cls}" aria-hidden="true"><i></i></span>`;

// ───────── settings sheet
export function aiSettingsSheet(onDone) {
  const c = AI.aiCfg();
  openSheet(`
    <div class="sheet-head"><h3>AI coach settings</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>
    <div class="card"><div class="row" style="align-items:flex-start">${orb('sm')}<div class="small muted grow">Ascend uses Google Gemini. Your key is stored only in <b>your</b> private account data. It is never in the app's code or the public repo.
      Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>.</div></div></div>
    <label class="field"><span>Gemini API key</span><input class="input" data-key type="password" autocomplete="off" spellcheck="false" placeholder="Paste your key" value="${esc(c.key)}"></label>
    <div class="field"><span>Coach tone</span><div class="seg" data-tone>${[['mild', 'Mild'], ['hard', 'Hard'], ['savage', 'Savage']].map(([v, l]) => `<button class="${c.tone === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="set-row"><div class="grow"><b>Roast notifications</b><span>Savage captions, saved in the bell inbox</span></div><label class="switch"><input type="checkbox" data-notify ${c.notify ? 'checked' : ''}><i></i></label></div>
    <div class="err" data-err></div>
    <div class="sheet-foot">${c.key ? '<button class="btn danger" data-clear>Remove key</button>' : ''}<button class="btn primary" data-save>Save & test</button></div>`,
  {
    onMount(el, close) {
      let tone = c.tone;
      el.querySelector('[data-tone]').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; tone = b.dataset.v; el.querySelectorAll('[data-tone] button').forEach(x => x.classList.toggle('on', x === b)); };
      el.querySelector('[data-clear]')?.addEventListener('click', () => { S.profile.ai = { ...c, key: '' }; saveProfile(true); stopRoasts(); toast('AI key removed'); close(); onDone?.(); refresh(); });
      el.querySelector('[data-save]').onclick = async e => {
        const b = e.currentTarget, key = el.querySelector('[data-key]').value.trim(), err = el.querySelector('[data-err]');
        const notify = el.querySelector('[data-notify]').checked;
        if (!key) { err.textContent = 'Paste your API key first.'; return; }
        b.disabled = true; b.textContent = 'Testing…'; err.textContent = '';
        try {
          if (key !== c.key) await AI.testKey(key);
          S.profile.ai = { ...c, key, tone, notify }; await saveProfile(true);
          if (notify) askNotifyPermission();
          startRoasts();
          toast('AI coach connected ⚡'); close(); onDone?.(); refresh();
        } catch (x) { err.textContent = x.message; b.disabled = false; b.textContent = 'Save & test'; }
      };
    },
  });
}

const needKey = (what = 'this') => `<button class="b-tile b-wide b-ask" data-aiset>${orb('sm')}<div class="grow"><b>Unlock the AI coach</b><span>Add your free Gemini key to use ${what}.</span></div><span class="b-go">${ic('chevR')}</span></button>`;

// ───────── Home: daily brief (bento grid)
export function briefCardHTML() {
  if (!AI.aiReady()) return `<div class="bento">${needKey('daily analysis, chat and lift targets')}</div>`;
  const c = AI.cached('brief', AI.briefSig());
  return `<div data-brief>${c ? briefInner(c.v) : briefSkeleton()}</div>`;
}
const briefSkeleton = (msg = 'Coach is analysing your training…') => `<div class="bento">
  <div class="b-tile b-wide b-head"><div class="b-top">${orb('xs think')}<span class="b-lab">${esc(msg)}</span></div><div class="sk w80"></div><div class="sk w60"></div></div>
  <div class="b-tile"><div class="sk sq"></div></div><div class="b-tile"><div class="sk sq"></div></div></div>`;
const gradeOf = s => s >= 85 ? 'Elite' : s >= 70 ? 'Strong' : s >= 50 ? 'Building' : s >= 30 ? 'Shaky' : s > 0 ? 'Weak' : 'Not started';
const list = xs => `<ul>${(xs || []).slice(0, 3).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

function briefInner(b) {
  const sc = Math.max(0, Math.min(100, +b.score || 0)), C = 2 * Math.PI * 30;
  return `<div class="bento">
    <div class="b-tile b-wide b-head">
      <div class="b-top">${orb('xs')}<span class="b-lab">AI Daily Brief</span><span class="grow"></span><button class="icon-btn sm plain" data-brief-refresh aria-label="Refresh">${ic('refresh')}</button></div>
      <h3>${esc(b.headline || 'Daily brief')}</h3>
      ${b.verdict ? `<p>${esc(b.verdict)}</p>` : ''}
    </div>
    <div class="b-tile b-score">
      <div class="b-lab">Score</div>
      <div class="ring md"><svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="30" fill="none" stroke="#2c2a2b" stroke-width="7"/><circle cx="36" cy="36" r="30" fill="none" stroke="#c6e421" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - sc / 100)}"/></svg><b>${sc}</b></div>
      <span class="b-sub">${gradeOf(sc)}</span>
    </div>
    <div class="b-tile b-acc">
      <div class="b-ic">${ic('target')}</div>
      <div class="b-lab">Today's job</div>
      <p>${esc(b.today || 'Follow the plan.')}</p>
    </div>
    ${b.wins?.length ? `<div class="b-tile"><div class="b-ic">${ic('checkCircle')}</div><div class="b-lab">Wins</div>${list(b.wins)}</div>` : ''}
    ${b.fix?.length ? `<div class="b-tile b-warn"><div class="b-ic">${ic('zap')}</div><div class="b-lab">Fix this</div>${list(b.fix)}</div>` : ''}
    ${b.nutrition ? `<div class="b-tile b-wide b-row"><div class="b-ic">${ic('nutrition')}</div><div class="grow"><div class="b-lab">Fuel</div><p>${esc(b.nutrition)}</p></div></div>` : ''}
    ${b.quote ? `<div class="b-tile b-wide b-quote">${ic('quote')}<p>${esc(b.quote)}</p></div>` : ''}
    <button class="b-tile b-wide b-ask" data-go="#/coach">${orb('sm')}<div class="grow"><b>Ask your coach</b><span>Training, diet, muscles. It knows your logs.</span></div><span class="b-go">${ic('chevR')}</span></button>
  </div>`;
}
/** Call after rendering the home view: fetches the brief if it isn't cached. */
export function mountBrief(root) {
  root.querySelectorAll('[data-aiset]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); aiSettingsSheet(); }));
  const box = root.querySelector('[data-brief]'); if (!box) return;
  const load = async force => {
    if (force) box.innerHTML = briefSkeleton('Re-analysing…');
    try { const b = await AI.dailyBrief({ force }); if (box.isConnected) box.innerHTML = briefInner(b); }
    catch (e) { if (box.isConnected) box.innerHTML = `<div class="bento"><div class="b-tile b-wide b-err">${ic('info')}<span class="grow">${esc(e.message)}</span><button class="btn-pill" data-brief-refresh>Retry</button></div></div>`; }
  };
  box.addEventListener('click', e => { if (e.target.closest('[data-brief-refresh]')) { e.stopPropagation(); load(true); } });
  if (!box.querySelector('.b-score')) load(false);
}

// ───────── Progress: weekly weight report
export function weightReportHTML() {
  if (!AI.aiReady()) return '';
  return `<div class="ai-card" data-wrep style="margin-top:10px"><div class="ai-load">${orb('xs think')}<span>AI weekly weight report…</span></div></div>`;
}
export function mountWeightReport(root) {
  const box = root.querySelector('[data-wrep]'); if (!box) return;
  const arrow = { down: '↓', up: '↑', flat: '→', unknown: '·' };
  const load = async force => {
    try {
      const r = await AI.weightReport({ force });
      if (!box.isConnected) return;
      box.innerHTML = `<div class="ai-head"><span class="row" style="gap:8px">${orb('xs')}<span class="b-lab">AI Weekly Weight Report</span></span><button class="icon-btn sm plain" data-wr aria-label="Refresh">${ic('refresh')}</button></div>
        <div class="row" style="margin-top:10px;align-items:flex-start"><div class="grow"><h3 class="ai-hl">${esc(r.title || 'Weekly report')}</h3><p class="ai-p">${esc(r.summary || '')}</p></div>
          <div class="wr-badge"><b>${arrow[r.trend] || '·'}</b><span>${esc(r.rate || '')}</span></div></div>
        ${r.action ? `<div class="ai-today">${ic('target')}<span>${esc(r.action)}</span></div>` : ''}
        ${r.eta ? `<p class="tiny muted" style="margin:8px 0 0">${ic('calendar', 'inline')} ${esc(r.eta)}</p>` : ''}`;
    } catch (e) { if (box.isConnected) box.innerHTML = `<div class="ai-load err-t">${ic('info')}<span>${esc(e.message)}</span><button class="link-btn" data-wr>Retry</button></div>`; }
  };
  box.addEventListener('click', e => { if (e.target.closest('[data-wr]')) { box.innerHTML = `<div class="ai-load">${orb('xs think')}<span>Re-analysing…</span></div>`; load(true); } });
  load(false);
}

// ───────── Chat page
const chatKey = () => `ascend_chat_${S.user?.uid}`;
const loadChat = () => { try { return JSON.parse(localStorage.getItem(chatKey())) || []; } catch { return []; } };
const saveChat = h => localStorage.setItem(chatKey(), JSON.stringify(h.slice(-40)));
const MORE = ['Why is my bench stalling?', 'Should I deload this week?', 'Build me a high-protein Indian meal plan', 'Fix my lateral raise form', 'How do I grow wider shoulders?', 'Best pre-workout meal?'];
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

function starterCards() {
  const p = S.profile, d = p.routine[new Date().getDay()];
  const wk = S.sessions.filter(s => s.date >= iso(mondayOf(new Date()))).length;
  const planned = p.routine.filter(x => !x.rest).length;
  return [
    { ic: 'chart', t: 'Analyse my week', s: `${wk} of ${planned} sessions done`, q: 'Analyse my training this week. What went well, what went wrong and what should I change?' },
    { ic: 'target', t: "Today's plan", s: d.rest ? 'Rest & recovery day' : `${d.name} · ${d.exercises.length} exercises`, q: d.rest ? 'It is my rest day. What should I do today to recover best?' : `Coach me through today's ${d.name} session. Give me targets for each lift based on my history.` },
    { ic: 'nutrition', t: 'Nutrition', s: 'Calories, protein & meals', q: 'Based on my bodyweight and goal, how many calories and how much protein should I eat? Give me a simple day of eating.' },
    { ic: 'moon', t: 'Recovery', s: 'Sleep, soreness, deloads', q: 'How is my recovery looking? Do I need a deload, and how should I sleep and recover?' },
  ];
}

export function coachView(el) {
  let hist = loadChat(), busy = false, ctrl = null, rec = null;
  const first = (S.profile.name || '').split(' ')[0] || 'champ';
  const draw = (keepInput = '') => {
    if (!AI.aiReady()) {
      el.innerHTML = `<div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>Ascend AI</h2><div class="spacer"></div></div>
        <div class="cx-hello">${orb('lg')}<p class="cx-hi">Hi ${esc(first)}! I'm your Ascend coach</p><h1>Connect me to<br><span>start coaching.</span></h1></div>
        <div class="bento">${needKey('the coach chat')}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>Ascend AI</h2><button class="icon-btn" data-menu aria-label="Options">${ic('more')}</button></div>
      ${!hist.length ? `
        <div class="cx-hello">${orb('lg')}<p class="cx-hi">Hi ${esc(first)}! I'm your Ascend coach</p><h1>Ask about training,<br><span>diet or recovery.</span></h1></div>
        <div class="cx-grid">${starterCards().map(c => `<button class="cx-card" data-q="${esc(c.q)}"><span class="cx-ic">${ic(c.ic)}</span><b>${esc(c.t)}</b><span>${esc(c.s)}</span></button>`).join('')}</div>`
      : `<div class="cx-thread" data-chat>
        ${hist.map((m, i) => m.role === 'user'
          ? `<div class="m-me"><div class="bub">${esc(m.text)}</div>${m.t ? `<time>${hhmm(m.t)}</time>` : ''}</div>`
          : `<div class="m-ai ${m.err ? 'err' : ''}"><div class="m-who">${orb('xs')}<span>Ascend Coach</span>${m.t ? `<time>${hhmm(m.t)}</time>` : ''}</div>
              <div class="m-body">${md(m.text)}</div>
              ${m.err ? '' : `<div class="m-acts"><button data-copy="${i}" aria-label="Copy">${ic('copy')}</button>${i === hist.length - 1 ? `<button data-regen aria-label="Regenerate">${ic('refresh')}</button>` : ''}<span class="grow"></span>${navigator.share ? `<button class="m-share" data-share="${i}">${ic('upload')} Share</button>` : ''}</div>`}
            </div>`).join('')}
        ${busy ? `<div class="m-ai"><div class="m-who">${orb('xs think')}<span class="dots"><i></i><i></i><i></i></span></div></div>` : ''}
      </div>`}
      <form class="cx-bar ${busy ? 'busy' : ''}" data-form>
        <textarea data-in rows="1" placeholder="Ask Ascend AI…" ${busy ? 'disabled' : ''}>${esc(keepInput)}</textarea>
        <div class="cx-tools">
          <button type="button" class="cx-t" data-sugg aria-label="Suggestions">${ic('sparkles')}</button>
          <button type="button" class="cx-t" data-clearchat aria-label="New chat" ${hist.length ? '' : 'hidden'}>${ic('plus')}</button>
          <span class="grow"></span>
          ${SR ? `<button type="button" class="cx-t ${rec ? 'on' : ''}" data-mic aria-label="Voice input">${ic('mic')}</button>` : ''}
          <button type="submit" class="cx-send" aria-label="Send" ${busy ? 'disabled' : ''}>${ic('send')}</button>
        </div>
      </form>`;
    if (hist.length) requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
    const ta = el.querySelector('[data-in]');
    if (ta) {
      const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
      ta.oninput = fit; fit();
      ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer:coarse)').matches) { e.preventDefault(); el.querySelector('[data-form]').requestSubmit(); } };
    }
  };
  const send = async (q, { regen = false } = {}) => {
    q = q.trim(); if (!q || busy) return;
    if (!regen) hist.push({ role: 'user', text: q, t: Date.now() });
    const prior = hist.slice(0, -1).filter(m => !m.err);
    busy = true; draw();
    ctrl = new AbortController();
    try { const a = await AI.chat(prior, q, ctrl.signal); hist.push({ role: 'model', text: a, t: Date.now() }); }
    catch (e) { if (e.name !== 'AbortError') hist.push({ role: 'model', text: e.message, err: true, t: Date.now() }); }
    busy = false; saveChat(hist); if (el.isConnected) draw();
  };
  const mic = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true;
    const ta = el.querySelector('[data-in]'), base = ta.value ? ta.value + ' ' : '';
    rec.onresult = e => { ta.value = base + [...e.results].map(r => r[0].transcript).join(''); ta.oninput?.(); };
    rec.onend = () => { rec = null; el.querySelector('[data-mic]')?.classList.remove('on'); };
    rec.onerror = () => toast('Voice input unavailable');
    rec.start(); el.querySelector('[data-mic]')?.classList.add('on');
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-back],[data-menu],[data-q],[data-aiset],[data-sugg],[data-mic],[data-copy],[data-share],[data-regen],[data-clearchat]'); if (!t) return;
    if (t.matches('[data-back]')) back('#/home');
    else if (t.matches('[data-aiset]')) aiSettingsSheet(draw);
    else if (t.matches('[data-mic]')) mic();
    else if (t.matches('[data-sugg]')) menuSheet('Ask the coach', [...starterCards().map(c => ({ icon: c.ic, label: c.t, onClick: () => send(c.q) })), ...MORE.map(q => ({ icon: 'chat', label: q, onClick: () => send(q) }))]);
    else if (t.dataset.copy) { await navigator.clipboard?.writeText(plain(hist[+t.dataset.copy].text)).catch(() => { }); toast('Copied'); }
    else if (t.dataset.share) navigator.share?.({ title: 'Ascend Coach', text: plain(hist[+t.dataset.share].text) }).catch(() => { });
    else if (t.matches('[data-regen]')) { const lastQ = [...hist].reverse().find(m => m.role === 'user'); if (hist.at(-1)?.role === 'model') hist.pop(); if (lastQ) send(lastQ.text, { regen: true }); }
    else if (t.matches('[data-clearchat]')) { hist = []; saveChat(hist); draw(); }
    else if (t.matches('[data-menu]')) menuSheet('Coach', [
      { icon: 'settings', label: 'AI settings', onClick: () => aiSettingsSheet(draw) },
      { icon: 'bell', label: 'Notifications & motivation', onClick: () => go('#/inbox') },
      { icon: 'trash', label: 'Clear conversation', danger: true, onClick: () => { hist = []; saveChat(hist); draw(); } },
    ]);
    else if (t.dataset.q) send(t.dataset.q);
  };
  el.onsubmit = e => { e.preventDefault(); const ta = el.querySelector('[data-in]'); const q = ta.value; ta.value = ''; send(q); };
  draw();
  return () => { ctrl?.abort(); rec?.stop(); el.onclick = el.onsubmit = null; };
}

// ───────── Roast notifications (every one is saved to the bell inbox)
let roastTimer = null, firstTimer = null;
export function askNotifyPermission() {
  try { if ('Notification' in window && Notification.permission === 'default') return Notification.requestPermission(); } catch { }
  return Promise.resolve(window.Notification?.permission);
}
export async function showNotification(text, title = 'ASCEND') {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration();
      const opts = { body: text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'ascend-roast', renotify: true };
      if (reg?.showNotification) return reg.showNotification(title, opts);
      return new Notification(title, opts);
    }
  } catch { }
}
/** In-app banner that slides down from the top. */
export function roastBanner(text, kind = 'roast') {
  document.querySelector('.roast')?.remove();
  const d = document.createElement('div'); d.className = 'roast';
  d.innerHTML = `<div class="roast-ic">${ic(kind === 'hype' ? 'zap' : kind === 'discipline' ? 'bulb' : 'flame')}</div><div class="grow"><b>ASCEND</b><span>${esc(text)}</span></div><button class="icon-btn sm plain" aria-label="Dismiss">${ic('x')}</button>`;
  d.onclick = e => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); if (!e.target.closest('button')) go('#/inbox'); };
  document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('show'));
  setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); }, 9000);
}
const roastIdxKey = () => `ascend_roast_${S.user?.uid}`;
/** Deliver one caption from today's AI batch: saved to the inbox + banner (foreground) or system notification (background). */
export async function fireRoast({ banner = true, now = false } = {}) {
  if (!AI.aiReady() || (!now && (!AI.aiCfg().notify || S.active))) return;
  let caps; try { caps = await AI.roastBatch(); } catch (e) { if (now) toast(e.message, 3500); return; }
  if (!caps?.length) return;
  const st = JSON.parse(localStorage.getItem(roastIdxKey()) || '{}');
  const seen = new Set(notes().slice(0, 30).map(n => n.text));
  let i = (st.i || 0) % caps.length;
  for (let k = 0; k < caps.length && seen.has(caps[i]); k++) i = (i + 1) % caps.length;
  if (seen.has(caps[i])) { try { caps = await AI.roastBatch({ force: true }); i = 0; } catch { return; } }
  const text = caps[i];
  localStorage.setItem(roastIdxKey(), JSON.stringify({ i: i + 1, t: Date.now() }));
  addNote(text, 'roast');
  if (document.visibilityState === 'visible') { if (banner) roastBanner(text); if (now) showNotification(text); }
  else showNotification(text);
  return text;
}
/** Start periodic roasts: one ~25 s after opening (max once per 3 h), then every 45 min while the app is open. */
export function startRoasts() {
  stopRoasts();
  if (!AI.aiReady() || !AI.aiCfg().notify) return;
  const st = JSON.parse(localStorage.getItem(roastIdxKey()) || '{}');
  if (Date.now() - (st.t || 0) > 3 * 3600e3) firstTimer = setTimeout(() => fireRoast(), 25000);
  roastTimer = setInterval(() => fireRoast(), 45 * 60e3);
  document.addEventListener('visibilitychange', onVis);
}
function onVis() { if (document.visibilityState === 'hidden') { const st = JSON.parse(localStorage.getItem(roastIdxKey()) || '{}'); if (Date.now() - (st.t || 0) > 3 * 3600e3) setTimeout(() => fireRoast({ banner: false }), 60e3); } }
export function stopRoasts() { clearInterval(roastTimer); clearTimeout(firstTimer); roastTimer = firstTimer = null; document.removeEventListener('visibilitychange', onVis); }

// ───────── Workout: AI target for one lift
export async function liftTargetSheet(exId, exName, onApply) {
  if (!AI.aiReady()) { aiSettingsSheet(); return; }
  const u = S.profile.units;
  openSheet(`<div class="sheet-head"><h3 class="grow">AI target · ${esc(exName)}</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div><div data-out><div class="ai-load">${orb('xs think')}<span>Checking your last sessions…</span></div></div>`,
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
