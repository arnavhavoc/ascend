// #/inbox — the bell: every roast / motivation notification, plus on-demand "Motivate me".
import { S } from '../store.js';
import * as AI from '../ai.js';
import { notes, addNote, markAllRead, removeNote, clearNotes } from '../inbox.js';
import { ic } from '../icons.js';
import { toast, confirmSheet } from '../ui.js';
import { esc, iso, daysAgo } from '../util.js';
import { back } from '../router.js';
import { orb, aiSettingsSheet, askNotifyPermission, showNotification } from './coach.js';

const KINDS = [
  { k: 'roast', icon: 'flame', t: 'Roast me', s: 'Savage callout' },
  { k: 'hype', icon: 'zap', t: 'Hype me', s: 'Pure adrenaline' },
  { k: 'discipline', icon: 'bulb', t: 'Discipline', s: 'Hard truth' },
];
const icOf = k => (KINDS.find(x => x.k === k) || KINDS[0]).icon;
const labelOf = k => ({ roast: 'Roast', hype: 'Hype', discipline: 'Discipline' }[k] || 'Coach');
const when = t => {
  const m = Math.round((Date.now() - t) / 6e4);
  if (m < 1) return 'now'; if (m < 60) return m + 'm ago';
  const d = new Date(t), today = iso();
  const dIso = iso(d);
  if (dIso === today) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return daysAgo(dIso);
};

export function inboxView(el) {
  let filter = 'all', busy = null;
  const draw = () => {
    const all = notes(), list = filter === 'all' ? all : all.filter(n => n.kind === filter);
    const perm = window.Notification?.permission;
    el.innerHTML = `
      <div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>Notifications</h2>
        <button class="icon-btn" data-clear aria-label="Clear all" ${all.length ? '' : 'disabled'}>${ic('trash')}</button></div>

      <div class="mot">
        <div class="mot-head">${orb('sm')}<div class="grow"><b>Need a push?</b><span>${AI.aiReady() ? 'Fresh line from your coach, built from your data' : 'Connect the AI coach to get motivation'}</span></div></div>
        ${AI.aiReady() ? `<div class="mot-btns">${KINDS.map(x => `<button class="mot-b ${busy === x.k ? 'busy' : ''}" data-mot="${x.k}" ${busy ? 'disabled' : ''}><span class="mot-ic">${busy === x.k ? orb('xs think') : ic(x.icon)}</span><b>${x.t}</b><span>${x.s}</span></button>`).join('')}</div>`
          : `<button class="btn-pill" data-aiset style="margin-top:12px">Set up AI coach ${ic('chevR')}</button>`}
      </div>

      ${perm && perm !== 'granted' && AI.aiReady() ? `<button class="row-card tap" data-perm style="width:100%;text-align:left;margin-top:10px"><div class="thumb sm ph">${ic('bell')}</div><div class="grow"><b>${perm === 'denied' ? 'Notifications blocked' : 'Turn on phone notifications'}</b><span>${perm === 'denied' ? 'Allow them in your browser site settings' : 'Get roasts even when the app is in the background'}</span></div>${perm === 'denied' ? '' : `<span class="icon-btn sm acc">${ic('chevR')}</span>`}</button>` : ''}

      <div class="section-h"><h3>Inbox</h3><small class="muted">${all.length} saved</small></div>
      <div class="chips" style="margin-bottom:12px">${[['all', 'All'], ...KINDS.map(x => [x.k, labelOf(x.k)])].map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      ${list.length ? `<div class="nt-list">${list.map(n => `
        <div class="nt ${n.read ? '' : 'new'} k-${esc(n.kind)}">
          <div class="nt-ic">${ic(icOf(n.kind))}</div>
          <div class="grow"><div class="nt-meta"><b>${labelOf(n.kind)}</b><time>${when(n.t)}</time></div><p>${esc(n.text)}</p></div>
          <button class="icon-btn sm plain" data-del="${esc(n.id)}" aria-label="Delete">${ic('x')}</button>
        </div>`).join('')}</div>`
      : `<div class="empty"><div class="logo-mark" style="margin:0 auto 12px;background:var(--card-2);color:var(--acc)">${ic('bell')}</div><p class="muted">No notifications yet.<br>Roasts from your coach will be saved here.</p></div>`}`;
  };
  el.onclick = async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-back]')) return back('#/home');
    if (t.matches('[data-aiset]')) return aiSettingsSheet(draw);
    if (t.matches('[data-perm]')) { await askNotifyPermission(); return draw(); }
    if (t.dataset.f) { filter = t.dataset.f; return draw(); }
    if (t.dataset.del) { removeNote(t.dataset.del); return draw(); }
    if (t.matches('[data-clear]')) { if (await confirmSheet({ title: 'Clear all notifications?', ok: 'Clear', danger: true })) { clearNotes(); draw(); } return; }
    if (t.dataset.mot) {
      busy = t.dataset.mot; draw();
      try {
        const text = await AI.motivate(busy, notes().slice(0, 12).map(n => n.text));
        addNote(text, busy); markAllRead(); showNotification(text);
      } catch (x) { toast(x.message, 3500); }
      busy = null; if (el.isConnected) draw();
    }
  };
  draw();
  markAllRead();
  return () => { el.onclick = null; };
}
