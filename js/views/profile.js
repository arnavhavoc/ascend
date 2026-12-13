import { S, saveProfile, sessionVolume, allExercises, exById } from '../store.js';
import * as db from '../db.js';
import { ic } from '../icons.js';
import { openSheet, toast, confirmSheet, download, menuSheet, thumb } from '../ui.js';
import { createCustom, exerciseSheet, muscleLine, pickExercises } from './exercise.js';
import { esc, num, fmtNum, fmtBig, iso, clone, cap } from '../util.js';
import { go, refresh, back } from '../router.js';
import { avatarHTML, changeAvatar } from './photos.js';
import { aiReady, aiCfg } from '../ai.js';
import { aiSettingsSheet, askNotifyPermission, fireRoast } from './coach.js';

export function profileView(el) {
  const p = S.profile, u = p.units;
  const total = S.sessions.reduce((a, s) => a + (s.volume ?? sessionVolume(s)), 0);
  el.innerHTML = `
    <div class="top"><div class="spacer"></div><h2>Profile</h2><div class="spacer"></div></div>
    <div class="card" style="text-align:center">
      <div class="av-wrap" data-act="avatar">${avatarHTML(84)}<span class="av-edit">${ic('edit')}</span></div>
      <h2>${esc(p.name)}</h2>
      <div class="small muted">${esc(S.user.email)}</div>
      <div class="row" style="justify-content:center;margin-top:8px"><span class="pill ${db.isCloud() ? 'acc' : 'warn'}">${ic(db.isCloud() ? 'cloud' : 'device')} ${db.isCloud() ? 'Synced to cloud' : 'Device-only storage'}</span></div>
      <div class="grid3" style="margin-top:16px">
        <div><b class="num" style="font-size:20px">${S.sessions.length}</b><div class="tiny muted">Workouts</div></div>
        <div><b class="num" style="font-size:20px">${fmtBig(total)}</b><div class="tiny muted">${u} lifted</div></div>
        <div><b class="num" style="font-size:20px">${S.weights.length}</b><div class="tiny muted">Weigh-ins</div></div>
      </div>
    </div>

    <div class="section-h"><h3>Body & goals</h3></div>
    <div class="card settings">
      <div class="set-row"><div class="grow"><b>Name</b></div><input class="input" data-k="name" value="${esc(p.name)}" style="width:150px"></div>
      <div class="set-row"><div class="grow"><b>Goal body weight</b><span>${u}</span></div><input class="input" inputmode="decimal" data-k="goalWeight" value="${p.goalWeight ?? ''}" placeholder="–"></div>
      <div class="set-row"><div class="grow"><b>Height</b><span>cm${S.weights.length && p.heightCm ? ` · BMI ${fmtNum(toKg(S.weights.at(-1).w) / (p.heightCm / 100) ** 2)}` : ''}</span></div><input class="input" inputmode="decimal" data-k="heightCm" value="${p.heightCm ?? ''}" placeholder="–"></div>
    </div>

    <div class="section-h"><h3>Workout settings</h3></div>
    <div class="card settings">
      <div class="set-row"><div class="grow"><b>Units</b></div><select class="input" data-k="units"><option value="kg" ${u === 'kg' ? 'selected' : ''}>kg</option><option value="lb" ${u === 'lb' ? 'selected' : ''}>lb</option></select></div>
      <div class="set-row"><div class="grow"><b>Default rest</b><span>seconds, for new exercises</span></div><input class="input" inputmode="numeric" data-k="restDefault" value="${p.restDefault}"></div>
      <div class="set-row"><div class="grow"><b>Weight increment</b><span>used for "try heavier" suggestions</span></div><input class="input" inputmode="decimal" data-k="increment" value="${p.increment}"></div>
      <div class="set-row"><div class="grow"><b>Auto-start rest timer</b><span>after ticking a set</span></div><label class="switch"><input type="checkbox" data-k="autoRest" ${p.autoRest ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><div class="grow"><b>Timer sound</b></div><label class="switch"><input type="checkbox" data-k="sound" ${p.sound ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><div class="grow"><b>Vibration</b><span>Android only</span></div><label class="switch"><input type="checkbox" data-k="vibrate" ${p.vibrate ? 'checked' : ''}><i></i></label></div>
    </div>

    <div class="section-h"><h3>AI coach</h3></div>
    <div class="card settings">
      <button class="set-row" style="width:100%;text-align:left" data-act="ai">${ic('sparkles')}<div class="grow"><b>Gemini AI coach</b><span>${aiReady() ? `Connected · ${cap(aiCfg().tone)} tone${aiCfg().notify ? ' · roasts on' : ''}` : 'Add your free API key'}</span></div>${ic('chevR')}</button>
      <button class="set-row" style="width:100%;text-align:left" data-act="coach">${ic('chat')}<div class="grow"><b>Chat with coach</b><span>training, diet, muscles, recovery</span></div>${ic('chevR')}</button>
      ${aiReady() && aiCfg().notify ? `<button class="set-row" style="width:100%;text-align:left" data-act="roast">${ic('flame')}<div class="grow"><b>Roast me now</b><span>preview a savage notification</span></div>${ic('chevR')}</button>` : ''}
    </div>

    <div class="section-h"><h3>Tools</h3></div>
    <div class="card settings">
      <button class="set-row" style="width:100%;text-align:left" data-act="photos">${ic('image')}<div class="grow"><b>Progress photos</b><span>timeline &amp; before/after compare</span></div>${ic('chevR')}</button>
      <button class="set-row" style="width:100%;text-align:left" data-act="plates">${ic('calc')}<div class="grow"><b>Plate calculator</b><span>what to load on each side</span></div>${ic('chevR')}</button>
      <button class="set-row" style="width:100%;text-align:left" data-act="orm">${ic('target')}<div class="grow"><b>1RM & % calculator</b><span>estimate max, working weights</span></div>${ic('chevR')}</button>
      <button class="set-row" style="width:100%;text-align:left" data-act="library">${ic('book')}<div class="grow"><b>Exercise library</b><span>${allExercises().length} exercises with guides</span></div>${ic('chevR')}</button>
      <button class="set-row" style="width:100%;text-align:left" data-act="timer">${ic('timer')}<div class="grow"><b>Stand-alone timer</b><span>for planks, stretches, cardio</span></div>${ic('chevR')}</button>
    </div>

    <div class="section-h"><h3>Data</h3></div>
    <div class="card settings">
      <button class="set-row" style="width:100%;text-align:left" data-act="export">${ic('download')}<div class="grow"><b>Export backup</b><span>JSON with routine, workouts & weights</span></div>${ic('chevR')}</button>
      <button class="set-row" style="width:100%;text-align:left" data-act="csv">${ic('download')}<div class="grow"><b>Export workouts as CSV</b><span>open in Excel / Sheets</span></div>${ic('chevR')}</button>
      <button class="set-row" style="width:100%;text-align:left" data-act="import">${ic('upload')}<div class="grow"><b>Import backup</b><span>merges into this account</span></div>${ic('chevR')}</button>
    </div>

    <button class="btn danger block" style="margin-top:20px" data-act="logout">${ic('logout')} Sign out</button>
    <p class="tiny dim" style="text-align:center;margin-top:16px">Exercise images & instructions: <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">free-exercise-db</a> (public domain)</p>
    <input type="file" accept="application/json,.json" data-file hidden>
  `;

  el.onchange = async e => {
    const t = e.target;
    if (t.matches('[data-file]')) return importFile(t.files[0]);
    const k = t.dataset.k; if (!k) return;
    if (t.type === 'checkbox') p[k] = t.checked;
    else if (['goalWeight', 'heightCm', 'restDefault', 'increment'].includes(k)) p[k] = num(t.value);
    else p[k] = t.value.trim();
    if (k === 'units') toast('Units changed — existing numbers are not converted');
    saveProfile(); if (['units', 'name', 'heightCm'].includes(k)) refresh();
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    const a = t.dataset.act;
    if (a === 'avatar') changeAvatar();
    if (a === 'photos') go('#/photos');
    if (a === 'logout') { if (await confirmSheet({ title: 'Sign out?', ok: 'Sign out' })) { await db.signOut(); } }
    if (a === 'export') { download(`ascend-backup-${iso()}.json`, JSON.stringify({ app: 'ascend', v: 1, exportedAt: new Date().toISOString(), profile: { ...S.profile, ai: { ...(S.profile.ai || {}), key: '' } }, sessions: S.sessions, weights: S.weights }, null, 1)); toast('Backup downloaded'); }
    if (a === 'csv') exportCSV();
    if (a === 'ai') aiSettingsSheet();
    if (a === 'coach') go('#/coach');
    if (a === 'roast') { askNotifyPermission(); toast('Loading a roast…'); fireRoast({ now: true }); }
    if (a === 'import') el.querySelector('[data-file]').click();
    if (a === 'plates') plateCalc();
    if (a === 'orm') ormCalc();
    if (a === 'library') go('#/library');
    if (a === 'timer') standaloneTimer();
  };
  return () => { el.onclick = el.onchange = null; };
}
const toKg = w => S.profile.units === 'lb' ? w * 0.453592 : w;

function exportCSV() {
  const rows = [['date', 'workout', 'exercise', 'set', 'type', 'weight', 'unit', 'reps', 'volume', 'notes']];
  [...S.sessions].reverse().forEach(s => s.exercises.forEach(e => e.sets.forEach((x, i) =>
    rows.push([s.date, s.name, exById(e.exId).name, i + 1, x.type || 'n', x.w, S.profile.units, x.r, (+x.w || 0) * (+x.r || 0), i === 0 ? (s.notes || '') : '']))));
  download(`ascend-workouts-${iso()}.csv`, rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n'), 'text/csv');
  toast('CSV downloaded');
}

async function importFile(f) {
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'ascend') throw new Error('Not a Ascend backup');
    const ok = await confirmSheet({ title: 'Import backup?', text: `${d.sessions?.length || 0} workouts and ${d.weights?.length || 0} weigh-ins will be merged. Your routine & settings will be replaced by the backup's.`, ok: 'Import' });
    if (!ok) return;
    const prof = { ...S.profile, ...d.profile, name: S.profile.name, ai: { ...(d.profile?.ai || {}), key: S.profile.ai?.key || '' } };
    await db.importAll(S.user.uid, { profile: prof, sessions: d.sessions || [], weights: d.weights || [] });
    toast('Imported — reloading'); setTimeout(() => location.reload(), 700);
  } catch (e) { toast('Import failed: ' + e.message, 3500); }
}

// ───────── tools
function plateCalc() {
  const u = S.profile.units;
  const plates = u === 'kg' ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5];
  openSheet(`<h3>Plate calculator</h3>
    <div class="grid2"><label class="field"><span>Target total (${u})</span><input class="input" inputmode="decimal" data-t placeholder="e.g. 100"></label>
    <label class="field"><span>Bar (${u})</span><input class="input" inputmode="decimal" data-b value="${S.profile.barWeight ?? (u === 'kg' ? 20 : 45)}"></label></div>
    <div class="card" data-out><span class="muted small">Enter a target weight.</span></div>
    <p class="tiny dim" style="margin:0">On Smith machines the bar's own weight varies (often 6–15 kg) — set it above.</p>`,
  { onMount(el) {
    const run = () => {
      const t = num(el.querySelector('[data-t]').value), b = num(el.querySelector('[data-b]').value) ?? 0;
      S.profile.barWeight = b; saveProfile();
      const out = el.querySelector('[data-out]');
      if (!t) { out.innerHTML = '<span class="muted small">Enter a target weight.</span>'; return; }
      let side = (t - b) / 2; if (side < 0) { out.innerHTML = '<span class="muted small">Target is lighter than the bar.</span>'; return; }
      const used = []; for (const p of plates) while (side >= p - 1e-9) { used.push(p); side -= p; }
      out.innerHTML = `<div class="small muted">Each side</div><div class="chips" style="margin-top:8px">${used.length ? used.map(p => `<span class="pill solid">${p}</span>`).join('') : '<span class="muted">Just the bar</span>'}</div>
        ${side > 0.01 ? `<div class="tiny" style="color:var(--warn);margin-top:8px">${fmtNum(side * 2, 2)} ${u} can't be made with standard plates</div>` : ''}`;
    };
    el.oninput = run;
  } });
}

function ormCalc() {
  const u = S.profile.units;
  openSheet(`<h3>1RM calculator</h3>
    <div class="grid2"><label class="field"><span>Weight (${u})</span><input class="input" inputmode="decimal" data-w></label><label class="field"><span>Reps</span><input class="input" inputmode="numeric" data-r></label></div>
    <div data-out></div>`,
  { onMount(el) {
    el.oninput = () => {
      const w = num(el.querySelector('[data-w]').value), r = num(el.querySelector('[data-r]').value), out = el.querySelector('[data-out]');
      if (!w || !r) { out.innerHTML = ''; return; }
      const m = r === 1 ? w : w * (1 + r / 30);
      out.innerHTML = `<div class="card"><div class="small muted">Estimated 1RM</div><h1 class="num acc">${fmtNum(m)} ${u}</h1>
        <table class="set-tbl">${[95, 90, 85, 80, 75, 70, 65, 60].map(p => `<tr><td>${p}%</td><td class="num"><b>${fmtNum(m * p / 100)}</b> ${u}</td><td>~${Math.max(1, Math.round(30 * (100 / p - 1)))} reps</td></tr>`).join('')}</table></div>`;
    };
  } });
}

function standaloneTimer() {
  let end = null, iv = null, dur = 60;
  openSheet(`<h3>Timer</h3>
    <div style="text-align:center"><div class="num" data-t style="font-size:64px;font-weight:700;letter-spacing:-.03em">1:00</div></div>
    <div class="chips" style="justify-content:center">${[30, 45, 60, 90, 120, 180].map(s => `<button class="chip ${s === 60 ? 'on' : ''}" data-s="${s}">${s < 60 ? s + 's' : s / 60 + 'm'}</button>`).join('')}</div>
    <button class="btn primary block" data-go>${ic('play')} Start</button>`,
  {
    onMount(el) {
      const T = el.querySelector('[data-t]'), G = el.querySelector('[data-go]');
      const show = s => { T.textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
      el.onclick = async e => {
        const s = e.target.closest('[data-s]');
        if (s) { dur = +s.dataset.s; el.querySelectorAll('[data-s]').forEach(c => c.classList.toggle('on', c === s)); if (!end) show(dur); }
        if (e.target.closest('[data-go]')) {
          const { unlockAudio, beep, vibrate } = await import('../ui.js'); unlockAudio();
          if (end) { clearInterval(iv); end = null; G.innerHTML = `${ic('play')} Start`; show(dur); return; }
          end = Date.now() + dur * 1000; G.innerHTML = `${ic('x')} Stop`;
          iv = setInterval(() => {
            const l = (end - Date.now()) / 1000; show(Math.max(0, Math.ceil(l)));
            if (l <= 0) { clearInterval(iv); end = null; G.innerHTML = `${ic('play')} Start`; if (S.profile.sound) beep(3); if (S.profile.vibrate) vibrate([300, 100, 300]); }
          }, 200);
        }
      };
    },
    onClose: () => clearInterval(iv),
  });
}

// ───────── library page
export function libraryView(el) {
  let q = '';
  const draw = () => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const items = allExercises().filter(e => words.every(w => (e.name + ' ' + (e.primary || []).join(' ') + ' ' + e.equipment).toLowerCase().includes(w))).sort((a, b) => a.name.localeCompare(b.name));
    el.querySelector('[data-list]').innerHTML = items.map(e => `<div class="card tight tap ex-row" data-id="${esc(e.id)}">${thumb(e, 'sm')}<div class="grow"><b class="ellipsis">${esc(e.name)}</b><span style="text-transform:capitalize">${esc(muscleLine(e))} · ${esc(e.equipment)}${e.custom ? ' · custom' : ''}</span></div>${e.custom ? `<button class="icon-btn sm plain" data-edit="${esc(e.id)}">${ic('edit')}</button>` : ic('chevR')}</div>`).join('');
  };
  el.innerHTML = `<div class="top"><button class="icon-btn" data-back>${ic('back')}</button><h2>Exercise library</h2><button class="icon-btn" data-new aria-label="New exercise">${ic('plus')}</button></div>
    <div class="search" style="margin-bottom:12px">${ic('search')}<input placeholder="Search by name, muscle, equipment" data-q></div><div class="list" data-list></div>`;
  el.querySelector('[data-q]').oninput = e => { q = e.target.value; draw(); };
  el.onclick = async e => {
    const t = e.target.closest('[data-back],[data-new],[data-edit],[data-id]'); if (!t) return;
    if (t.matches('[data-back]')) back();
    else if (t.matches('[data-new]')) { if (await createCustom(q)) draw(); }
    else if (t.dataset.edit) { e.stopPropagation(); if (await createCustom('', exById(t.dataset.edit))) draw(); }
    else if (t.dataset.id) go('#/exercise/' + encodeURIComponent(t.dataset.id));
  };
  draw();
  return () => { el.onclick = null; };
}
