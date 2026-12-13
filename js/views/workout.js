// Live workout logger (also used to edit a past session).
import { S, exById, lastPerformance, suggestion, saveActive, putSession, detectPRs, saveProfile, sessionVolume, sessionSets, mobDone } from '../store.js';
import { aiReady } from '../ai.js';
import { liftTargetSheet } from './coach.js';
import { warmupFor, rampFor, RAMP_UP } from '../mobility.js';
import { ic } from '../icons.js';
import { openSheet, menuSheet, confirmSheet, promptSheet, toast, thumb, beep, vibrate, keepAwake, unlockAudio } from '../ui.js';
import { pickExercises, exerciseSheet, muscleLine } from './exercise.js';
import { esc, uid, iso, fmtClock, fmtDur, fmtNum, num, clone, DOW_LONG, fmtDate } from '../util.js';
import { go, refresh, back } from '../router.js';

// ───────── creating workouts
function entryFromPlan(p) {
  const last = lastPerformance(p.exId);
  const lastSets = last?.sets.filter(s => s.type !== 'w') || [];
  return {
    k: uid(), exId: p.exId, repMin: p.repMin, repMax: p.repMax, rest: p.rest ?? S.profile.restDefault, ss: p.ss || '', note: p.note || '', planK: p.k,
    sets: Array.from({ length: Math.max(1, p.sets) }, (_, i) => ({ w: '', r: '', done: false, type: 'n', pw: lastSets[i]?.w ?? lastSets.at(-1)?.w ?? '', pr: lastSets[i]?.r ?? '' })),
  };
}

export function startWorkout(dayIdx = new Date().getDay(), { empty = false } = {}) {
  if (S.active) { go('#/workout'); return; }
  const day = S.profile.routine[dayIdx];
  S.active = {
    id: uid(), date: iso(), dayIdx, name: empty ? 'Quick workout' : day.name, startedAt: Date.now(), notes: '', restEnd: null, restTotal: 0,
    exercises: empty ? [] : day.exercises.map(entryFromPlan),
  };
  saveActive();
  unlockAudio();
  go('#/workout');
}

// ───────── view
export function workoutView(el, arg) {
  const editing = arg && arg.startsWith('edit/');
  let W;
  if (editing) {
    const src = S.sessions.find(s => s.id === arg.slice(5));
    if (!src) { go('#/history', { replace: true }); return; }
    W = clone(src);
  } else {
    W = S.active;
    if (!W) { go('#/home', { replace: true }); return; }
    keepAwake(true);
  }
  const u = S.profile.units;
  const persist = () => { if (!editing) saveActive(); };

  const doneCount = () => W.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
  const totalCount = () => W.exercises.reduce((a, e) => a + e.sets.length, 0);

  function setRow(e, s, i) {
    const lab = s.type === 'w' ? 'W' : s.type === 'd' ? 'D' : String(e.sets.slice(0, i + 1).filter(x => x.type !== 'w').length);
    const prev = (s.pw !== '' && s.pw != null) ? `${fmtNum(+s.pw)}×${s.pr || '?'}` : '—';
    return `<div class="set ${s.done ? 'done' : ''}" data-set="${i}">
      <button class="sn ${s.type}" data-type title="Tap: normal / warm-up / drop set">${lab}</button>
      <span class="prev" data-fill title="Tap to copy">${esc(prev)}</span>
      <input inputmode="decimal" data-w value="${esc(s.w)}" placeholder="${esc(s.pw === '' || s.pw == null ? u : fmtNum(+s.pw))}" aria-label="Weight">
      <input inputmode="numeric" data-r value="${esc(s.r)}" placeholder="${esc(s.pr || (e.repMin ? `${e.repMin}-${e.repMax}` : 'reps'))}" aria-label="Reps">
      <button class="ck" data-done aria-label="Complete set">${ic('check')}</button>
    </div>`;
  }

  function rampHTML(e, idx) {
    if (editing || idx !== 0 || e.rampAdded || e.sets.some(s => s.done)) return '';
    const sug = suggestion(e); const ref = num(sug?.w) ?? num(e.sets[0]?.w) ?? num(e.sets[0]?.pw);
    const steps = rampFor(ref, +S.profile.increment || 2.5);
    return `<div class="ramp"><div class="ramp-h">${ic('flame')} <span class="grow">Ramp-up sets first${ref ? ` — for ${fmtNum(ref)} ${esc(u)}` : ''}</span><button class="link-btn" data-addramp>Add as warm-ups</button></div>
      <div class="ramp-steps">${steps.map((st, i) => `<div><b>${st.w != null ? fmtNum(st.w) + ' ' + esc(u) : '~' + st.pct + '%'}</b>× ${st.reps}<br><span class="tiny dim">${st.pct}%</span></div>`).join('')}</div></div>`;
  }

  function cardHTML(e, idx) {
    const ex = exById(e.exId);
    const sug = editing ? null : suggestion(e);
    const ssPrev = W.exercises[idx - 1]?.ss, ssNext = W.exercises[idx + 1]?.ss;
    const inSS = e.ss && (ssPrev === e.ss || ssNext === e.ss);
    return `<section class="wx ${inSS ? 'ss-link' : ''}" data-ex="${idx}">
      <div class="wx-head">
        ${thumb(ex)}
        <div class="grow"><b data-info class="ellipsis">${esc(ex.name)}</b>
          <span>${e.repMin ? `${e.sets.filter(s => s.type !== 'w').length} × ${e.repMin}–${e.repMax}` : `${e.sets.length} sets`} · ${ic('timer', 'inline')} ${fmtClock(e.rest || 0)}${inSS ? ` · <span class="acc">Superset ${esc(e.ss)}</span>` : ''}</span></div>
        <button class="icon-btn sm" data-menu aria-label="Exercise options">${ic('more')}</button>
      </div>
      ${e.note ? `<div class="wx-note">${ic('note')}<span>${esc(e.note)}</span></div>` : ''}
      ${sug ? `<div class="wx-hint ${sug.kind === 'up' ? 'up' : ''}">${ic(sug.kind === 'up' ? 'zap' : 'info')}<span class="grow">${esc(sug.text)}</span>${sug.w ? `<button class="link-btn" data-apply="${sug.w}">Apply</button>` : ''}</div>` : ''}
      ${!editing && aiReady() ? `<button class="wx-ai" data-aitarget>${ic('sparkles')}<span class="grow">AI target for today</span>${ic('chevR')}</button>` : ''}
      ${rampHTML(e, idx)}
      <div class="sets">
        <div class="set-h"><span>Set</span><span>Previous</span><span>${esc(u)}</span><span>Reps</span><span></span></div>
        ${e.sets.map((s, i) => setRow(e, s, i)).join('')}
      </div>
      <div class="wx-foot"><button data-add>${ic('plus')} Add set</button><button data-rm ${e.sets.length < 2 ? 'disabled' : ''}>${ic('minus')} Remove set</button></div>
    </section>`;
  }

  function warmCard() {
    if (editing) return '';
    const day = S.profile.routine[W.dayIdx]; const items = warmupFor(day).flatMap(g => g.items);
    const d = mobDone(), n = items.filter(m => d.has(m.id)).length, all = n === items.length;
    return `<div class="wu-card tap ${all ? 'done' : ''}" data-warm>
      <div class="ic">${ic(all ? 'check' : 'warmup')}</div>
      <div class="grow"><b>${all ? 'Warm-up complete' : 'Warm-up first'}</b><span>${n}/${items.length} moves · general + ${esc(day.name)} prep</span>
        <div class="mini-bar"><i style="width:${items.length ? n / items.length * 100 : 0}%"></i></div></div>
      ${ic('chevR')}</div>`;
  }

  function draw() {
    const pct = totalCount() ? Math.round(doneCount() / totalCount() * 100) : 0;
    el.innerHTML = `
      <div class="wo-top">
        <div class="row">
          <button class="icon-btn sm" data-min aria-label="${editing ? 'Cancel' : 'Minimise'}">${ic(editing ? 'x' : 'chevD')}</button>
          <div class="grow" style="text-align:center"><h2 class="ellipsis" data-rename>${esc(W.name)}</h2>
            <div class="clock num" data-clock>${editing ? esc(fmtDate(W.date)) : fmtClock((Date.now() - W.startedAt) / 1000)}</div></div>
          <button class="btn primary sm" data-finish>${editing ? 'Save' : 'Finish'}</button>
        </div>
        <div class="progress"><i style="width:${pct}%"></i></div>
      </div>
      ${warmCard()}
      ${W.exercises.length ? W.exercises.map(cardHTML).join('') : `<div class="empty"><div class="big">${ic('dumbbell')}</div><p>No exercises yet. Add some to get going.</p></div>`}
      <div class="stack" style="margin-top:14px">
        <button class="btn block" data-addex>${ic('plus')} Add exercise</button>
        <textarea class="input" data-notes placeholder="Workout notes — how did it feel? energy, sleep, pain…">${esc(W.notes || '')}</textarea>
        <div class="row">
          <button class="btn ghost sm grow" data-date>${ic('calendar')} ${esc(fmtDate(W.date))}</button>
          <button class="btn danger sm grow" data-discard>${ic('trash')} ${editing ? 'Delete' : 'Discard'}</button>
        </div>
      </div>
      <div data-restbar></div>`;
    drawRest();
  }

  // ───── rest timer
  let tick = null;
  function drawRest() {
    const box = el.querySelector('[data-restbar]'); if (!box) return;
    if (editing || !W.restEnd) { box.innerHTML = ''; return; }
    const left = (W.restEnd - Date.now()) / 1000, over = left <= 0, total = W.restTotal || 1;
    const frac = Math.max(0, Math.min(1, left / total)), C = 2 * Math.PI * 21;
    box.innerHTML = `<div class="rest-bar ${over ? 'over' : ''}">
      <div class="rring"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="none" stroke="#2c2a2b" stroke-width="4"/><circle cx="24" cy="24" r="21" fill="none" stroke="${over ? '#ffb547' : '#c6e421'}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/></svg></div>
      <div class="grow"><div class="lbl">${over ? 'Rest over — go!' : 'Resting'}</div><div class="t">${over ? '+' : ''}${fmtClock(Math.abs(left))}</div></div>
      <button class="btn sm" data-rest="-15">−15</button><button class="btn sm" data-rest="15">+15</button>
      <button class="icon-btn sm" data-rest="skip" aria-label="Skip rest">${ic('x')}</button></div>`;
  }
  let alerted = false;
  function startRest(sec) {
    if (!sec || !S.profile.autoRest) return;
    W.restEnd = Date.now() + sec * 1000; W.restTotal = sec; alerted = false; persist(); drawRest();
  }
  tick = setInterval(() => {
    const c = el.querySelector('[data-clock]');
    if (c && !editing) c.textContent = fmtClock((Date.now() - W.startedAt) / 1000);
    if (W.restEnd) {
      const left = W.restEnd - Date.now();
      if (left <= 0 && !alerted) {
        alerted = true;
        if (S.profile.sound) beep(3);
        if (S.profile.vibrate) vibrate([200, 100, 200, 100, 300]);
      }
      if (left < -5 * 60000) { W.restEnd = null; persist(); }
      drawRest();
    }
  }, 500);

  // ───── events
  const exOf = t => { const c = t.closest('[data-ex]'); return c ? W.exercises[+c.dataset.ex] : null; };
  const setOf = (t, e) => { const r = t.closest('[data-set]'); return r ? e.sets[+r.dataset.set] : null; };
  const drawCard = idx => {
    const old = el.querySelector(`[data-ex="${idx}"]`); if (!old) return draw();
    const tmp = document.createElement('div'); tmp.innerHTML = cardHTML(W.exercises[idx], idx);
    old.replaceWith(tmp.firstElementChild);
    const pct = totalCount() ? Math.round(doneCount() / totalCount() * 100) : 0;
    el.querySelector('.progress i').style.width = pct + '%';
  };

  el.oninput = ev => {
    const t = ev.target;
    if (t.matches('[data-notes]')) { W.notes = t.value; persist(); return; }
    const e = exOf(t); if (!e) return; const s = setOf(t, e); if (!s) return;
    if (t.matches('[data-w]')) s.w = t.value;
    if (t.matches('[data-r]')) s.r = t.value;
    persist();
  };
  el.onkeydown = ev => {
    if (ev.key === 'Enter' && ev.target.matches('.set input')) {
      ev.preventDefault();
      const inputs = [...el.querySelectorAll('.set input')]; const i = inputs.indexOf(ev.target);
      if (ev.target.matches('[data-r]')) ev.target.closest('.set').querySelector('[data-done]').click();
      else inputs[i + 1]?.focus();
    }
  };

  el.onclick = async ev => {
    const t = ev.target;
    if (t.closest('[data-warm]')) { go('#/mobility/' + W.dayIdx); return; }
    const btn = t.closest('button, [data-fill], [data-info], [data-rename]'); if (!btn) return;
    const e = exOf(btn), idx = e ? W.exercises.indexOf(e) : -1;

    if (btn.matches('[data-done]')) {
      const s = setOf(btn, e);
      if (!s.done) {
        const w = num(s.w) ?? num(s.pw), r = num(s.r) ?? num(s.pr) ?? null;
        if (r == null) { toast('Enter reps first'); btn.closest('.set').querySelector('[data-r]').focus(); return; }
        s.w = w ?? 0; s.r = r; s.done = true;
        vibrate(30);
        // propagate weight to the next empty set of this exercise
        const nxt = e.sets.find(x => !x.done && x !== s);
        if (nxt && nxt.w === '' && s.type !== 'w') nxt.pw = nxt.pw === '' ? s.w : nxt.pw;
        const nextEx = W.exercises[idx + 1];
        const ssContinue = e.ss && nextEx && nextEx.ss === e.ss && nextEx.sets.some(x => !x.done);
        if (ssContinue) toast(`Superset → ${exById(nextEx.exId).name}`);
        else if (!editing) {
          // in a superset, use the rest of the last exercise of the group
          startRest(s.type === 'w' ? Math.min(60, e.rest) : e.rest);
        }
      } else s.done = false;
      persist(); drawCard(idx);
      return;
    }
    if (btn.matches('[data-type]')) {
      const s = setOf(btn, e); s.type = { n: 'w', w: 'd', d: 'n' }[s.type || 'n'];
      toast({ n: 'Normal set', w: 'Warm-up set (not counted in volume)', d: 'Drop set' }[s.type]); persist(); drawCard(idx); return;
    }
    if (btn.matches('[data-fill]')) {
      const s = setOf(btn, e); if (s.pw === '' && s.pr === '') return;
      s.w = s.pw; s.r = s.pr; persist(); drawCard(idx); return;
    }
    if (btn.matches('[data-addramp]')) {
      const sug = suggestion(e); const ref = num(sug?.w) ?? num(e.sets[0]?.w) ?? num(e.sets[0]?.pw);
      const warm = rampFor(ref, +S.profile.increment || 2.5).map(st => ({ w: st.w ?? '', r: '', pr: st.reps.split('–')[0], pw: st.w ?? '', done: false, type: 'w' }));
      e.sets = [...warm, ...e.sets.filter(x => x.type !== 'w' || x.done)]; e.rampAdded = true;
      persist(); drawCard(idx); toast('Ramp-up sets added (not counted in volume)'); return;
    }
    if (btn.matches('[data-aitarget]')) {
      liftTargetSheet(e.exId, exById(e.exId).name, t => {
        e.sets.forEach(s => { if (!s.done && s.type !== 'w') { s.w = String(t.weight); if (t.reps && !s.r) s.r = String(t.reps).match(/\d+/)?.[0] || ''; } });
        persist(); drawCard(idx); toast(`AI target applied: ${t.weight} ${u}`);
      }); return;
    }
    if (btn.matches('[data-apply]')) {
      const w = btn.dataset.apply; e.sets.forEach(s => { if (!s.done && s.type !== 'w') s.w = w; });
      persist(); drawCard(idx); toast(`Set to ${w} ${u}`); return;
    }
    if (btn.matches('[data-add]')) {
      const l = e.sets.at(-1) || {};
      e.sets.push({ w: l.done ? l.w : (l.w || ''), r: '', done: false, type: 'n', pw: l.pw ?? '', pr: l.pr ?? '' });
      persist(); drawCard(idx); return;
    }
    if (btn.matches('[data-rm]')) {
      if (e.sets.length > 1) { e.sets.pop(); persist(); drawCard(idx); }
      return;
    }
    if (btn.matches('[data-info]')) { exerciseSheet(e.exId); return; }
    if (btn.matches('[data-menu]')) { exMenu(e, idx); return; }
    if (btn.matches('[data-rest]')) {
      const v = btn.dataset.rest;
      if (v === 'skip') W.restEnd = null; else { W.restEnd += +v * 1000; W.restTotal = Math.max(W.restTotal + +v, 1); }
      persist(); drawRest(); return;
    }
    if (btn.matches('[data-addex]')) {
      const ids = await pickExercises();
      ids.forEach(id => W.exercises.push(entryFromPlan({ exId: id, sets: 3, repMin: 8, repMax: 12, rest: S.profile.restDefault })));
      if (ids.length) { persist(); draw(); window.scrollTo(0, document.body.scrollHeight); }
      return;
    }
    if (btn.matches('[data-rename]')) {
      const n = await promptSheet({ title: 'Rename workout', value: W.name }); if (n?.trim()) { W.name = n.trim(); persist(); draw(); }
      return;
    }
    if (btn.matches('[data-date]')) {
      const d = await promptSheet({ title: 'Workout date', type: 'date', value: W.date }); if (d) { W.date = d; persist(); draw(); }
      return;
    }
    if (btn.matches('[data-min]')) {
      if (editing) { back('#/history'); return; }
      go('#/home'); return;
    }
    if (btn.matches('[data-discard]')) {
      if (editing) {
        if (await confirmSheet({ title: 'Delete this workout?', text: 'This removes it from your history permanently.', ok: 'Delete', danger: true })) {
          const { removeSession } = await import('../store.js'); await removeSession(W.id); toast('Workout deleted'); go('#/history', { replace: true });
        }
        return;
      }
      if (await confirmSheet({ title: 'Discard workout?', text: 'All sets logged in this session will be lost.', ok: 'Discard', danger: true })) {
        S.active = null; saveActive(); keepAwake(false); go('#/home', { replace: true });
      }
      return;
    }
    if (btn.matches('[data-finish]')) { finish(); return; }
  };

  function exMenu(e, idx) {
    const ex = exById(e.exId);
    menuSheet(ex.name, [
      { icon: 'info', label: 'How to do it', onClick: () => exerciseSheet(e.exId) },
      { icon: 'swap', label: 'Swap exercise', onClick: async () => {
        const [id] = await pickExercises({ title: 'Swap with…', multi: false });
        if (!id) return;
        const n = entryFromPlan({ exId: id, sets: e.sets.length, repMin: e.repMin, repMax: e.repMax, rest: e.rest, ss: e.ss, note: '' });
        n.planK = e.planK; n.swappedFrom = e.exId; W.exercises[idx] = n; persist(); draw();
      } },
      { icon: 'edit', label: 'Edit target (reps / rest)', onClick: () => editTarget(e) },
      { icon: 'note', label: e.note ? 'Edit note' : 'Add note', onClick: async () => {
        const n = await promptSheet({ title: 'Exercise note', value: e.note, placeholder: 'Seat 4, use the left station…' });
        if (n != null) { e.note = n.trim(); persist(); draw(); }
      } },
      { icon: 'link', label: e.ss ? 'Remove from superset' : 'Superset with next', onClick: () => {
        if (e.ss) e.ss = '';
        else {
          const nx = W.exercises[idx + 1]; if (!nx) return toast('No next exercise to pair with');
          const g = nx.ss || String.fromCharCode(65 + new Set(W.exercises.map(x => x.ss).filter(Boolean)).size);
          e.ss = g; nx.ss = g;
        }
        persist(); draw();
      } },
      ...(idx > 0 ? [{ icon: 'up', label: 'Move up', onClick: () => { [W.exercises[idx - 1], W.exercises[idx]] = [W.exercises[idx], W.exercises[idx - 1]]; persist(); draw(); } }] : []),
      ...(idx < W.exercises.length - 1 ? [{ icon: 'down', label: 'Move down', onClick: () => { [W.exercises[idx + 1], W.exercises[idx]] = [W.exercises[idx], W.exercises[idx + 1]]; persist(); draw(); } }] : []),
      { icon: 'trash', label: 'Remove exercise', danger: true, onClick: () => { W.exercises.splice(idx, 1); persist(); draw(); } },
    ]);
  }

  function editTarget(e) {
    openSheet(`<h3>Target for ${esc(exById(e.exId).name)}</h3>
      <div class="grid3">
        <label class="field"><span>Min reps</span><input class="input" inputmode="numeric" data-a value="${e.repMin || ''}"></label>
        <label class="field"><span>Max reps</span><input class="input" inputmode="numeric" data-b value="${e.repMax || ''}"></label>
        <label class="field"><span>Rest (sec)</span><input class="input" inputmode="numeric" data-c value="${e.rest || ''}"></label>
      </div>
      <div class="sheet-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Save</button></div>`,
    { onMount(el2, close) {
      el2.querySelector('[data-ok]').onclick = () => {
        e.repMin = num(el2.querySelector('[data-a]').value) || e.repMin; e.repMax = num(el2.querySelector('[data-b]').value) || e.repMax;
        e.rest = num(el2.querySelector('[data-c]').value) ?? e.rest; persist(); draw(); close();
      };
    } });
  }

  async function finish() {
    const unfinished = W.exercises.reduce((a, e) => a + e.sets.filter(s => !s.done && (s.w !== '' || s.r !== '')).length, 0);
    if (!editing && !doneCount()) {
      if (await confirmSheet({ title: 'No sets completed', text: 'Tick the ✓ on each set you finish. Discard this empty workout?', ok: 'Discard', danger: true })) {
        S.active = null; saveActive(); keepAwake(false); go('#/home', { replace: true });
      }
      return;
    }
    if (unfinished && !await confirmSheet({ title: `${unfinished} set${unfinished > 1 ? 's' : ''} filled but not ticked`, text: 'Unticked sets will not be saved. Finish anyway?', ok: 'Finish' })) return;

    const session = {
      id: W.id, date: W.date, dayIdx: W.dayIdx, name: W.name, notes: W.notes || '',
      startedAt: W.startedAt, endedAt: editing ? W.endedAt : Date.now(),
      duration: editing ? W.duration : Math.round((Date.now() - W.startedAt) / 1000),
      exercises: W.exercises.map(e => ({
        exId: e.exId, repMin: e.repMin, repMax: e.repMax, rest: e.rest, ss: e.ss, note: e.note, planK: e.planK || null,
        sets: e.sets.filter(s => s.done).map(s => ({ w: +s.w || 0, r: +s.r || 0, type: s.type || 'n', done: true })),
      })).filter(e => e.sets.length),
      v: 1,
    };
    session.volume = sessionVolume(session);
    const prs = editing ? [] : detectPRs(session);
    try { await putSession(session); } catch (err) { console.error(err); toast('Saved offline — will sync when online'); }
    if (editing) { toast('Workout updated'); back('#/history'); return; }

    // offer to save structural changes back into the routine
    const day = S.profile.routine[W.dayIdx];
    const planIds = day?.exercises.map(x => x.exId).join('|');
    const nowIds = W.exercises.map(x => x.exId).join('|');
    const changed = day && !day.rest && W.name === day.name && planIds !== nowIds;
    const snapshot = clone(W);
    S.active = null; saveActive(); keepAwake(false);
    go('#/home', { replace: true });
    summary(session, prs, changed ? snapshot : null);
  }

  draw();
  return () => { clearInterval(tick); el.onclick = el.oninput = el.onkeydown = null; };
}

function summary(s, prs, changedW) {
  const u = S.profile.units;
  openSheet(`
    <div style="text-align:center" class="stack">
      <div class="logo-mark" style="margin:6px auto 0">${ic('trophy')}</div>
      <h2>Workout complete!</h2>
      <p class="muted" style="margin:4px 0 0">${esc(s.name)} · ${esc(DOW_LONG[new Date(s.startedAt).getDay()])}</p>
    </div>
    <div class="grid3" style="text-align:center">
      <div class="tile" style="min-height:0"><span class="tiny muted">Duration</span><b class="num">${fmtDur(s.duration)}</b></div>
      <div class="tile" style="min-height:0"><span class="tiny muted">Sets</span><b class="num">${sessionSets(s)}</b></div>
      <div class="tile" style="min-height:0"><span class="tiny muted">Volume</span><b class="num">${fmtNum(s.volume, 0)} ${u}</b></div>
    </div>
    ${prs.length ? `<div><h4 style="margin-bottom:8px">New personal records 🎉</h4><div class="pr-list">${prs.map(p => `<div class="pr">${ic('trophy')}<span class="grow">${esc(p.name)}</span><span class="small">${esc(p.kind)} · ${fmtNum(p.val)} ${u}</span></div>`).join('')}</div></div>` : ''}
    ${changedW ? `<div class="card"><h4>Update your ${esc(changedW.name)} plan?</h4><p class="small muted" style="margin:6px 0 12px">You changed exercises during this workout. Save this lineup as your new ${esc(changedW.name)} routine?</p>
      <div class="row"><button class="btn ghost sm grow" data-close>Keep old plan</button><button class="btn primary sm grow" data-upd>Update plan</button></div></div>` : ''}
    <button class="btn primary block" data-close>Done</button>`,
  { onMount(el, close) {
    el.querySelector('[data-upd]')?.addEventListener('click', () => {
      const day = S.profile.routine[changedW.dayIdx];
      const old = Object.fromEntries(day.exercises.map(x => [x.k, x]));
      day.exercises = changedW.exercises.map(e => ({
        k: e.planK && old[e.planK] && old[e.planK].exId === e.exId ? e.planK : uid(), exId: e.exId,
        sets: e.sets.filter(x => x.type !== 'w').length || 1, repMin: e.repMin || 8, repMax: e.repMax || 12, rest: e.rest ?? S.profile.restDefault, ss: e.ss || '', note: e.note || '',
      }));
      saveProfile(true); toast('Plan updated'); close(); refresh();
    });
  } });
}
