// Warm-up / mobility / stretching screens + shared checklist renderer.
import { S, mobDone, toggleMob, setMob, exById } from '../store.js';
import { GENERAL_WARMUP, DAY_ADDONS, addonFor, RAMP_UP, STRETCHES, RECOVERY, warmupFor } from '../mobility.js';
import { ic } from '../icons.js';
import { openSheet, beep, vibrate, unlockAudio } from '../ui.js';
import { esc, DOW_LONG, fmtClock } from '../util.js';
import { back } from '../router.js';

const thumbM = m => m.images?.length
  ? `<div class="thumb">${ic('stretch')}<img loading="lazy" src="${esc(m.images[0])}" alt="" onerror="this.classList.add('broken')"></div>`
  : `<div class="thumb ph">${ic('stretch')}</div>`;

/** Checklist of mobility items. Clicking the row opens how-to; the circle ticks it. */
export function mobListHTML(items, done) {
  return items.map(m => `<div class="mob ${done.has(m.id) ? 'done' : ''}" data-mob="${esc(m.id)}">
    ${thumbM(m)}
    <div class="grow" data-mobinfo><b class="ellipsis">${esc(m.name)}</b><em>${esc(m.dose)}</em></div>
    <button class="cb" data-tick aria-label="Mark done">${ic('check')}</button></div>`).join('');
}

const allItems = () => [...GENERAL_WARMUP.items, ...Object.values(DAY_ADDONS).flatMap(d => d.items), ...RECOVERY.items];
const byId = id => allItems().find(m => m.id === id);

export function mobilitySheet(id) {
  const m = byId(id); if (!m) return;
  const db = m.dbId ? exById(m.dbId) : null;
  let iv = null;
  openSheet(`
    <div class="sheet-head"><h3 class="grow">${esc(m.name)}</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>
    ${m.images.length ? `<div class="ex-hero">${m.images.map(s => `<img src="${esc(s)}" alt="" onerror="this.remove()">`).join('')}<span class="pill solid tag">${esc(m.dose)}</span></div>`
      : `<div class="ex-hero ph">${ic('stretch')}</div>`}
    <div class="card"><h4 style="margin-bottom:6px">How to do it</h4><p class="small" style="margin:0;color:#d9d7d8;line-height:1.55">${esc(m.how)}</p></div>
    ${db?.instructions?.length ? `<div class="card"><h4 style="margin-bottom:4px">Step by step</h4><ol class="steps">${db.instructions.map(s => `<li><span>${esc(s)}</span></li>`).join('')}</ol></div>` : ''}
    ${m.timer ? `<div class="card" style="text-align:center"><div class="num" data-t style="font-size:46px;font-weight:600">${fmtClock(m.timer)}</div>
      <button class="btn primary block" data-go style="margin-top:8px">${ic('play')} Start ${fmtClock(m.timer)} timer</button></div>` : ''}`,
  {
    tall: true,
    onMount(el) {
      const g = el.querySelector('[data-go]'); if (!g) return;
      g.onclick = () => {
        unlockAudio();
        if (iv) { clearInterval(iv); iv = null; g.innerHTML = `${ic('play')} Start ${fmtClock(m.timer)} timer`; el.querySelector('[data-t]').textContent = fmtClock(m.timer); return; }
        const end = Date.now() + m.timer * 1000; g.innerHTML = `${ic('x')} Stop`;
        iv = setInterval(() => {
          const l = Math.max(0, (end - Date.now()) / 1000); el.querySelector('[data-t]').textContent = fmtClock(Math.ceil(l));
          if (l <= 0) { clearInterval(iv); iv = null; g.innerHTML = `${ic('refresh')} Again`; if (S.profile.sound) beep(3); if (S.profile.vibrate) vibrate([300, 100, 300]); }
        }, 250);
      };
    },
    onClose: () => clearInterval(iv),
  });
}

/** Wire tick / info clicks inside a container. onChange called after a tick. */
export function bindMob(el, onChange) {
  if (el._mobHandler) el.removeEventListener('click', el._mobHandler);
  el._mobHandler = e => {
    const row = e.target.closest('[data-mob]'); if (!row) return;
    if (e.target.closest('[data-tick]')) {
      const on = toggleMob(row.dataset.mob); row.classList.toggle('done', on);
      onChange?.();
    } else if (e.target.closest('[data-mobinfo],.thumb')) mobilitySheet(row.dataset.mob);
  };
  el.addEventListener('click', el._mobHandler);
  return () => { el.removeEventListener('click', el._mobHandler); el._mobHandler = null; };
}

// ───────── page: #/mobility/<dayIdx|stretch|recovery>
export function mobilityView(el, arg) {
  const dow = new Date().getDay();
  const mode = arg === 'stretch' || arg === 'recovery' ? arg : 'warmup';
  const di = mode === 'warmup' && arg !== '' && !isNaN(+arg) ? +arg : dow;
  const day = S.profile.routine[di];

  function draw() {
    const done = mobDone();
    let groups;
    if (mode === 'stretch') groups = [{ ...STRETCHES }];
    else if (mode === 'recovery') groups = [{ ...RECOVERY }];
    else groups = warmupFor(day);
    const all = groups.flatMap(g => g.items), n = all.filter(m => done.has(m.id)).length;
    const pct = all.length ? Math.round(n / all.length * 100) : 0, C = 2 * Math.PI * 38;
    el.innerHTML = `
      <div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>${mode === 'stretch' ? 'Stretching' : mode === 'recovery' ? 'Recovery' : 'Warm-up'}</h2><div class="spacer"></div></div>
      <div class="hero">
        <div class="grow"><h2>${mode === 'warmup' ? `${esc(day.rest ? 'Rest day' : day.name)} warm-up` : mode === 'stretch' ? 'Cool-down stretch' : 'Active recovery'}</h2>
          <p>${mode === 'warmup' ? `${GENERAL_WARMUP.minutes}-min general warm-up${addonFor(day) ? ` + ${esc(addonFor(day).title.toLowerCase())}` : ''}. Tick each move as you go.` : esc(groups[0].note)}</p></div>
        <div class="ring"><svg viewBox="0 0 92 92"><circle cx="46" cy="46" r="38" fill="none" stroke="rgba(11,13,2,.14)" stroke-width="9"/><circle cx="46" cy="46" r="38" fill="none" stroke="#0b0d02" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}"/></svg><b>${pct}%</b></div>
      </div>
      <div style="margin-top:18px">
        ${groups.map(g => `<div class="mob-group"><div class="mob-group-h"><h4>${esc(g.title)}</h4><span>${g.items.filter(m => done.has(m.id)).length}/${g.items.length}</span></div>${mobListHTML(g.items, done)}</div>`).join('')}
      </div>
      ${mode === 'warmup' ? `<div class="card"><div class="ramp-h">${ic('flame')} ${esc(RAMP_UP.title)} — the most important part</div>
        <div class="ramp-steps">${RAMP_UP.steps.map((s, i) => `<div><b>~${s.pct}%</b>× ${s.reps}<br><span class="tiny dim">Set ${i + 1}</span></div>`).join('')}</div>
        <p class="tiny muted" style="margin:10px 0 0">${esc(RAMP_UP.note)} The workout screen shows the exact weights for your first exercise.</p></div>` : ''}
      <div class="row" style="margin-top:14px"><button class="btn ghost grow" data-all>${n === all.length ? 'Reset' : 'Mark all done'}</button></div>`;
  }
  el.onclick = e => {
    if (e.target.closest('[data-back]')) back('#/home');
    else if (e.target.closest('[data-all]')) {
      const groups = mode === 'stretch' ? [STRETCHES] : mode === 'recovery' ? [RECOVERY] : warmupFor(day);
      const ids = groups.flatMap(g => g.items.map(m => m.id)); const d = mobDone();
      setMob(ids, !ids.every(i => d.has(i))); draw();
    }
  };
  const unbind = bindMob(el, draw);
  draw();
  return () => { el.onclick = null; unbind(); };
}
