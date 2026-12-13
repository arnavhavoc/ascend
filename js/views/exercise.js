// Exercise detail (page + sheet) and the exercise picker.
import { S, allExercises, exById, exerciseSeries, prsFor, addCustomExercise, groupOf, MUSCLE_GROUPS } from '../store.js';
import { REMOTE_DB, IMG_BASE } from '../exercises.js';
import { ic } from '../icons.js';
import { openSheet, thumb, toast } from '../ui.js';
import { lineChart } from '../charts.js';
import { esc, cap, fmtNum, fmtDate, uid } from '../util.js';
import { go, back } from '../router.js';

const muscleLine = ex => [...(ex.primary || [])].map(cap).join(', ') || cap(ex.category || '');

export function detailHTML(ex, { page = false } = {}) {
  const u = S.profile.units;
  const pr = prsFor(ex.id);
  const series = exerciseSeries(ex.id);
  const imgs = (ex.images || []).slice(0, 2);
  return `
    ${page ? `<div class="top"><button class="icon-btn" data-back>${ic('back')}</button><h2 class="ellipsis">${esc(ex.name)}</h2><div class="spacer"></div></div>` : `<div class="sheet-head"><h3 class="grow">${esc(ex.name)}</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>`}
    ${imgs.length ? `<div class="ex-hero">${imgs.map(s => `<img src="${esc(s)}" alt="${esc(ex.name)} demonstration" loading="lazy" onerror="this.remove()">`).join('')}
        <span class="pill solid tag">${ic('dumbbell')} ${esc(cap(ex.equipment || 'other'))}</span></div>`
      : `<div class="ex-hero ph">${ic('dumbbell')}</div>`}
    <div class="chips">
      ${(ex.primary || []).map(m => `<span class="pill acc">${esc(cap(m))}</span>`).join('')}
      ${(ex.secondary || []).map(m => `<span class="pill">${esc(cap(m))}</span>`).join('')}
      ${ex.level ? `<span class="pill">${esc(cap(ex.level))}</span>` : ''}
    </div>
    ${ex.cues?.length ? `<div class="card"><h4 style="margin-bottom:6px">Key cues</h4><ul class="cues">${ex.cues.map(c => `<li>${ic('check')}<span>${esc(c)}</span></li>`).join('')}</ul></div>` : ''}
    ${ex.notes ? `<div class="card"><h4 style="margin-bottom:6px">Notes</h4><p class="muted" style="margin:0">${esc(ex.notes)}</p></div>` : ''}
    ${ex.instructions?.length ? `<div class="card"><h4 style="margin-bottom:4px">How to do it</h4><ol class="steps">${ex.instructions.map(s => `<li><span>${esc(s)}</span></li>`).join('')}</ol></div>` : ''}
    <div class="card">
      <h4>Your records</h4>
      ${series.length ? `
        <div class="grid3" style="margin-top:12px">
          <div><div class="tiny muted">Heaviest</div><b class="num">${fmtNum(pr.top)} ${u}</b><div class="tiny dim">× ${pr.topReps}</div></div>
          <div><div class="tiny muted">Est. 1RM</div><b class="num">${fmtNum(pr.best1rm)} ${u}</b></div>
          <div><div class="tiny muted">Best volume</div><b class="num">${fmtNum(pr.vol, 0)}</b><div class="tiny dim">${u} · 1 session</div></div>
        </div>
        <div class="row between" style="margin:16px 0 6px"><span class="small muted">Estimated 1RM trend</span><span class="tiny dim">${series.length} sessions</span></div>
        <div class="chart" data-chart></div>
        <h4 style="margin:14px 0 2px">Recent sessions</h4>
        <table class="set-tbl">${series.slice(-6).reverse().map(s => `<tr><td colspan="2"><span class="small">${esc(fmtDate(s.date))}</span><br><span class="tiny dim">${s.sets.map(x => `${fmtNum(+x.w)}×${x.r}`).join(' · ')}</span></td><td class="num">${fmtNum(s.best1rm)} ${u}</td></tr>`).join('')}</table>`
      : `<p class="muted small" style="margin:8px 0 0">No sets logged yet. Your PRs and progress chart will appear here.</p>`}
    </div>`;
}

function mountDetail(el, ex) {
  const c = el.querySelector('[data-chart]');
  if (c) lineChart(c, exerciseSeries(ex.id).map(s => ({ x: fmtDate(s.date, { day: 'numeric', month: 'short' }), label: fmtDate(s.date), y: Math.round(s.best1rm * 10) / 10 })), { unit: S.profile.units });
}

export function exercisePage(el, id) {
  const ex = exById(id);
  el.innerHTML = `<div class="stack">${detailHTML(ex, { page: true })}</div>`;
  el.querySelector('[data-back]').onclick = () => back();
  mountDetail(el, ex);
}
export function exerciseSheet(id) {
  const ex = exById(id);
  openSheet(detailHTML(ex), { tall: true, onMount: el => mountDetail(el, ex) });
}

// ───────── picker
let remoteCache = null;
async function loadRemote() {
  if (remoteCache) return remoteCache;
  const r = await fetch(REMOTE_DB); if (!r.ok) throw new Error('Could not load database');
  const data = await r.json();
  remoteCache = data.map(e => ({
    id: e.id, name: e.name, primary: e.primaryMuscles || [], secondary: e.secondaryMuscles || [], equipment: e.equipment || 'other',
    level: e.level, category: e.category, instructions: e.instructions || [], images: (e.images || []).map(p => IMG_BASE + p), cues: [], remote: true,
  }));
  return remoteCache;
}

const FILTERS = ['All', ...Object.keys(MUSCLE_GROUPS), 'Cardio', 'Custom'];

/** Resolves to an array of exercise ids (empty if cancelled). */
export function pickExercises({ title = 'Add exercises', multi = true } = {}) {
  return new Promise(resolve => {
    let q = '', f = 'All', sel = [], remote = false, result = [];
    openSheet(`
      <div class="sheet-head"><h3>${esc(title)}</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>
      <div class="search">${ic('search')}<input placeholder="Search exercises" data-q autocomplete="off"></div>
      <div class="chips scroll" data-f>${FILTERS.map(x => `<button class="chip ${x === f ? 'on' : ''}" data-v="${x}">${x}</button>`).join('')}</div>
      <div class="pk-list" data-list></div>
      <button class="btn ghost block sm" data-remote>${ic('cloud')} Search 800+ more exercises online</button>
      <button class="btn ghost block sm" data-custom>${ic('plus')} Create custom exercise</button>
      <div class="sheet-foot"><button class="btn primary" data-ok disabled>${multi ? 'Add' : 'Choose'}</button></div>`,
    {
      tall: true,
      onClose: () => resolve(result),
      onMount(el, close) {
        const list = el.querySelector('[data-list]'), ok = el.querySelector('[data-ok]');
        const pool = () => {
          const mine = allExercises();
          if (!remote || !remoteCache) return mine;
          const have = new Set(mine.map(e => e.id));
          return mine.concat(remoteCache.filter(e => !have.has(e.id)));
        };
        const draw = () => {
          const words = q.toLowerCase().split(/\s+/).filter(Boolean);
          let items = pool().filter(e => {
            if (f === 'Custom' && !e.custom) return false;
            if (f === 'Cardio' && e.category !== 'cardio') return false;
            if (!['All', 'Custom', 'Cardio'].includes(f) && !(e.primary || []).some(m => groupOf(m) === f)) return false;
            const hay = (e.name + ' ' + (e.primary || []).join(' ') + ' ' + e.equipment).toLowerCase();
            return words.every(w => hay.includes(w));
          });
          items.sort((a, b) => (a.remote ? 1 : 0) - (b.remote ? 1 : 0) || a.name.localeCompare(b.name));
          const total = items.length; items = items.slice(0, 150);
          list.innerHTML = items.length ? items.map(e => `
            <div class="pk-item ${sel.includes(e.id) ? 'on' : ''}" data-id="${esc(e.id)}">
              ${thumb(e, 'sm')}
              <div class="grow"><b class="ellipsis">${esc(e.name)}</b><span>${esc(muscleLine(e))} · ${esc(e.equipment)}${e.remote ? ' · online' : ''}</span></div>
              <button class="icon-btn sm plain" data-info="${esc(e.id)}" aria-label="Info">${ic('info')}</button>
              <span class="tick">${ic('check')}</span>
            </div>`).join('') + (total > 150 ? `<p class="tiny dim" style="text-align:center">Showing 150 of ${total} — refine your search</p>` : '')
            : `<div class="empty small">No matches. ${remote ? '' : 'Try searching online below, or create a custom exercise.'}</div>`;
          ok.disabled = !sel.length;
          ok.textContent = multi ? `Add${sel.length ? ` (${sel.length})` : ''}` : 'Choose';
        };
        el.querySelector('[data-q]').oninput = e => { q = e.target.value; draw(); };
        el.querySelector('[data-f]').onclick = e => {
          const b = e.target.closest('[data-v]'); if (!b) return;
          f = b.dataset.v; el.querySelectorAll('[data-f] .chip').forEach(c => c.classList.toggle('on', c === b)); draw();
        };
        list.onclick = e => {
          const info = e.target.closest('[data-info]');
          if (info) {
            const ex = pool().find(x => x.id === info.dataset.info);
            openSheet(detailHTML(ex), { tall: true, onMount: el2 => mountDetail(el2, ex) });
            return;
          }
          const it = e.target.closest('[data-id]'); if (!it) return;
          const id = it.dataset.id;
          if (!multi) sel = [id]; else sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id];
          draw();
        };
        el.querySelector('[data-remote]').onclick = async (e) => {
          const b = e.currentTarget; b.disabled = true; b.textContent = 'Loading…';
          try { await loadRemote(); remote = true; b.remove(); draw(); toast(`${remoteCache.length} exercises available`); }
          catch { b.disabled = false; b.innerHTML = `${ic('cloud')} Retry online search`; toast('Could not reach the exercise database'); }
        };
        el.querySelector('[data-custom]').onclick = async () => {
          const ex = await createCustom(q);
          if (ex) { sel = multi ? [...sel, ex.id] : [ex.id]; f = 'All'; draw(); }
        };
        ok.onclick = () => {
          // persist any online picks as custom so they resolve later
          const idx = new Set(allExercises().map(e => e.id));
          const newOnes = sel.filter(id => !idx.has(id)).map(id => remoteCache.find(e => e.id === id)).filter(Boolean);
          if (newOnes.length) {
            S.profile.custom = (S.profile.custom || []).concat(newOnes.map(e => ({ ...e, remote: undefined, fromDb: true })));
            addCustomExercise(S.profile.custom.at(-1));
          }
          result = sel; close();
        };
        draw();
      },
    });
  });
}

const MUSCLES = ['chest', 'lats', 'middle back', 'lower back', 'traps', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'abdominals', 'adductors', 'abductors', 'neck'];
const EQUIP = ['machine', 'cable', 'dumbbell', 'barbell', 'body only', 'kettlebells', 'bands', 'e-z curl bar', 'other'];

export function createCustom(name = '', existing = null) {
  return new Promise(res => {
    const ex = existing || {};
    openSheet(`
      <h3>${existing ? 'Edit' : 'New'} exercise</h3>
      <label class="field"><span>Name</span><input class="input" data-n value="${esc(ex.name || name)}" placeholder="e.g. Hip Abduction Machine"></label>
      <div class="grid2">
        <label class="field"><span>Main muscle</span><select class="input" data-m>${MUSCLES.map(m => `<option ${ex.primary?.[0] === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        <label class="field"><span>Equipment</span><select class="input" data-e>${EQUIP.map(m => `<option ${ex.equipment === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Image URL (optional)</span><input class="input" data-img value="${esc(ex.images?.[0] || '')}" placeholder="https://…"></label>
      <label class="field"><span>Notes / cues (optional)</span><textarea class="input" data-notes placeholder="Seat height 4, pin 7…">${esc(ex.notes || '')}</textarea></label>
      <div class="sheet-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Save</button></div>`,
    {
      onMount(el, close) {
        el.querySelector('[data-ok]').onclick = () => {
          const n = el.querySelector('[data-n]').value.trim();
          if (!n) return toast('Give it a name');
          const img = el.querySelector('[data-img]').value.trim();
          const out = {
            id: ex.id || 'custom_' + uid(), name: n, primary: [el.querySelector('[data-m]').value], secondary: [],
            equipment: el.querySelector('[data-e]').value, images: img ? [img] : [], instructions: ex.instructions || [], cues: ex.cues || [],
            notes: el.querySelector('[data-notes]').value.trim(), custom: true, category: 'strength',
          };
          addCustomExercise(out); res(out); close(true);
        };
      },
      onClose: v => { if (!v) res(null); },
    });
  });
}

export { muscleLine };
