// Weekly routine editor.
import { S, exById, saveProfile } from '../store.js';
import { freshRoutine } from '../routine.js';
import { ic } from '../icons.js';
import { thumb, menuSheet, confirmSheet, promptSheet, toast } from '../ui.js';
import { pickExercises, exerciseSheet } from './exercise.js';
import { startWorkout } from './workout.js';
import { esc, uid, DOW, DOW_LONG, WEEK_ORDER, num, clone } from '../util.js';
import { go, back } from '../router.js';

export function planView(el, arg) {
  let di = arg !== '' && arg != null && !isNaN(+arg) ? +arg : new Date().getDay();
  const R = () => S.profile.routine;

  function draw() {
    const day = R()[di];
    const totalSets = day.exercises.reduce((a, e) => a + (+e.sets || 0), 0);
    el.innerHTML = `
      <div class="top"><button class="icon-btn" data-pback aria-label="Back">${ic('back')}</button><h2>Edit Plan</h2><button class="icon-btn" data-menu aria-label="Plan options">${ic('more')}</button></div>
      <div class="days">${WEEK_ORDER.map(i => `<button class="day-chip ${i === di ? 'on' : ''} ${i === new Date().getDay() ? 'today' : ''}" data-day="${i}"><small>${DOW[i]}</small><b>${esc(R()[i].rest ? 'Rest' : R()[i].name)}</b></button>`).join('')}</div>

      <div class="card" style="margin-top:14px">
        <div class="row">
          <div class="grow"><div class="tiny muted">${DOW_LONG[di]}</div><h2 data-rename style="cursor:pointer">${esc(day.name)} ${ic('edit', 'dim')}</h2>
            <div class="small muted">${day.rest ? 'Recovery day' : `${day.exercises.length} exercises · ${totalSets} sets`}</div></div>
          <label class="row small muted" style="gap:8px">Rest day <span class="switch"><input type="checkbox" data-rest ${day.rest ? 'checked' : ''}><i></i></span></label>
        </div>
        ${!day.rest && day.exercises.length ? `<button class="btn primary block" style="margin-top:14px" data-start>${ic('play')} Start ${esc(day.name)} now</button>` : ''}
      </div>

      ${day.rest ? `<div class="empty"><div class="big">${ic('moon')}</div><p>Rest day. Toggle it off to plan a workout here.</p></div>` : `
      <div style="margin-top:12px">
        ${day.exercises.map((e, i) => {
          const ex = exById(e.exId), link = e.ss && (day.exercises[i - 1]?.ss === e.ss || day.exercises[i + 1]?.ss === e.ss);
          return `<div class="pe" data-i="${i}" ${link ? 'style="border-left:3px solid var(--acc)"' : ''}>
            <div class="ex-row">
              ${thumb(ex, 'sm')}
              <div class="grow" data-info><b class="ellipsis">${esc(ex.name)}</b><span>${esc((ex.primary || []).join(', '))}${link ? ` · <span class="acc">Superset ${esc(e.ss)}</span>` : ''}</span></div>
              <button class="icon-btn sm plain" data-up ${i === 0 ? 'disabled style="opacity:.25"' : ''} aria-label="Move up">${ic('up')}</button>
              <button class="icon-btn sm plain" data-emenu aria-label="Options">${ic('more')}</button>
            </div>
            <div class="pe-grid">
              <label>Sets<input inputmode="numeric" data-f="sets" value="${e.sets}"></label>
              <label>Min reps<input inputmode="numeric" data-f="repMin" value="${e.repMin}"></label>
              <label>Max reps<input inputmode="numeric" data-f="repMax" value="${e.repMax}"></label>
              <label>Rest (s)<input inputmode="numeric" data-f="rest" value="${e.rest}"></label>
            </div>
            <input class="pe-note" data-f="note" value="${esc(e.note || '')}" placeholder="Add a note (machine setting, cue…)">
          </div>`;
        }).join('')}
        <button class="btn block" style="margin-top:12px" data-add>${ic('plus')} Add exercise</button>
      </div>`}
    `;
  }

  el.onclick = async ev => {
    const t = ev.target.closest('button, [data-info], [data-rename]'); if (!t) return;
    if (t.matches('[data-pback]')) { back('#/programs'); return; }
    const day = R()[di];
    const card = t.closest('[data-i]'), i = card ? +card.dataset.i : -1, e = day.exercises[i];
    if (t.dataset.day != null && t.matches('[data-day]')) { di = +t.dataset.day; history.replaceState(null, '', '#/plan/' + di); draw(); return; }
    if (t.matches('[data-start]')) { startWorkout(di); return; }
    if (t.matches('[data-info]')) { exerciseSheet(e.exId); return; }
    if (t.matches('[data-rename]')) {
      const n = await promptSheet({ title: `Name for ${DOW_LONG[di]}`, value: day.name, placeholder: 'Push, Pull, Legs…' });
      if (n?.trim()) { day.name = n.trim(); saveProfile(); draw(); }
      return;
    }
    if (t.matches('[data-up]') && i > 0) { [day.exercises[i - 1], day.exercises[i]] = [day.exercises[i], day.exercises[i - 1]]; saveProfile(); draw(); return; }
    if (t.matches('[data-add]')) {
      const ids = await pickExercises();
      ids.forEach(id => day.exercises.push({ k: uid(), exId: id, sets: 3, repMin: 8, repMax: 12, rest: S.profile.restDefault, ss: '', note: '' }));
      if (ids.length) { saveProfile(); draw(); toast(`Added ${ids.length} exercise${ids.length > 1 ? 's' : ''}`); }
      return;
    }
    if (t.matches('[data-emenu]')) {
      menuSheet(exById(e.exId).name, [
        { icon: 'info', label: 'How to do it', onClick: () => exerciseSheet(e.exId) },
        { icon: 'swap', label: 'Replace exercise', onClick: async () => {
          const [id] = await pickExercises({ title: 'Replace with…', multi: false }); if (id) { e.exId = id; saveProfile(); draw(); }
        } },
        { icon: 'link', label: e.ss ? 'Remove from superset' : 'Superset with next', onClick: () => {
          if (e.ss) e.ss = '';
          else {
            const nx = day.exercises[i + 1]; if (!nx) return toast('Add another exercise below first');
            const g = nx.ss || String.fromCharCode(65 + new Set(day.exercises.map(x => x.ss).filter(Boolean)).size); e.ss = g; nx.ss = g;
          }
          saveProfile(); draw();
        } },
        { icon: 'copy', label: 'Duplicate', onClick: () => { day.exercises.splice(i + 1, 0, { ...clone(e), k: uid(), ss: '' }); saveProfile(); draw(); } },
        ...(i < day.exercises.length - 1 ? [{ icon: 'down', label: 'Move down', onClick: () => { [day.exercises[i + 1], day.exercises[i]] = [day.exercises[i], day.exercises[i + 1]]; saveProfile(); draw(); } }] : []),
        { icon: 'trash', label: 'Remove', danger: true, onClick: () => { day.exercises.splice(i, 1); saveProfile(); draw(); } },
      ]);
      return;
    }
    if (t.matches('[data-menu]')) {
      menuSheet('Plan options', [
        { icon: 'copy', label: `Copy ${DOW_LONG[di]} to another day`, onClick: () => menuSheet('Copy to…', WEEK_ORDER.filter(x => x !== di).map(x => ({
          icon: 'calendar', label: `${DOW_LONG[x]} (${R()[x].rest ? 'Rest' : R()[x].name})`,
          onClick: () => { R()[x] = { ...clone(R()[di]), exercises: R()[di].exercises.map(z => ({ ...clone(z), k: uid() })) }; saveProfile(); toast(`Copied to ${DOW_LONG[x]}`); draw(); },
        }))) },
        { icon: 'swap', label: `Swap ${DOW_LONG[di]} with another day`, onClick: () => menuSheet('Swap with…', WEEK_ORDER.filter(x => x !== di).map(x => ({
          icon: 'calendar', label: `${DOW_LONG[x]} (${R()[x].rest ? 'Rest' : R()[x].name})`,
          onClick: () => { [R()[x], R()[di]] = [R()[di], R()[x]]; saveProfile(); di = x; draw(); toast('Days swapped'); },
        }))) },
        { icon: 'trash', label: `Clear ${DOW_LONG[di]}`, onClick: () => { R()[di].exercises = []; saveProfile(); draw(); } },
        { icon: 'refresh', label: 'Reset whole week to default routine', danger: true, onClick: async () => {
          if (await confirmSheet({ title: 'Reset routine?', text: 'Replaces your whole weekly plan with the default Push / Pull / Legs / Upper / Lower split. History is kept.', ok: 'Reset', danger: true })) {
            S.profile.routine = freshRoutine(); saveProfile(true); draw(); toast('Routine reset');
          }
        } },
      ]);
    }
  };
  el.onchange = ev => {
    const t = ev.target, day = R()[di];
    if (t.matches('[data-rest]')) { day.rest = t.checked; if (!day.rest && day.name === 'Rest') day.name = 'Workout'; if (day.rest) day.name = 'Rest'; saveProfile(); draw(); return; }
    const card = t.closest('[data-i]'); if (!card) return; const e = day.exercises[+card.dataset.i], f = t.dataset.f;
    if (f === 'note') e.note = t.value.trim();
    else { const v = num(t.value); if (v != null && v >= 0) e[f] = Math.round(v); else t.value = e[f]; }
    if (f === 'repMin' && e.repMin > e.repMax) e.repMax = e.repMin;
    if (f === 'repMax' && e.repMax < e.repMin) e.repMin = e.repMax;
    saveProfile(); if (f !== 'note') draw();
  };
  draw();
  return () => { el.onclick = el.onchange = null; };
}
