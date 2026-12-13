// "Schedule" tab — mirrors mockup screen 3.
import { S, exById, lastPerformance, mobDone } from '../store.js';
import { warmupFor, RECOVERY } from '../mobility.js';
import { ic } from '../icons.js';
import { thumb } from '../ui.js';
import { startWorkout } from './workout.js';
import { exerciseSheet } from './exercise.js';
import { heroImage, estMinutes } from './home.js';
import { esc, iso, mondayOf, addDays, DOW, DOW_LONG, fmtNum } from '../util.js';
import { go, back } from '../router.js';

export function scheduleView(el, arg) {
  const today = new Date(), dow = today.getDay();
  const mon = mondayOf(today);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  let sel = arg !== '' && arg != null && !isNaN(+arg) ? +arg : dow;
  const R = S.profile.routine, u = S.profile.units;

  function draw() {
    const day = R[sel];
    const date = dates.find(d => d.getDay() === sel);
    const isToday = sel === dow;
    const sess = S.sessions.find(s => s.date === iso(date));
    const active = S.active && S.active.dayIdx === sel ? S.active : null;
    const doneIds = new Set([...(sess?.exercises || []), ...(active?.exercises || []).filter(e => e.sets.length && e.sets.every(s => s.done))].map(e => e.exId));
    const weekDone = new Set(S.sessions.filter(s => s.date >= iso(mon)).map(s => s.date));
    const planned = R.filter(d => !d.rest).length;
    const mob = mobDone(iso(date));
    const wu = day.rest ? RECOVERY.items : warmupFor(day).flatMap(g => g.items);

    el.innerHTML = `
      <div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>Schedule</h2><div class="spacer"></div></div>
      <div class="row between page-title"><div><h1>Workout Plan</h1><p>Track, train, and improve</p></div><button class="see-all" data-go="#/plan/${sel}">Edit ${ic('chevR')}</button></div>

      <div class="week">${dates.map(d => {
        const i = d.getDay(), k = iso(d), r = R[i];
        return `<button class="wd ${i === sel ? 'on' : ''} ${i === dow ? 'today' : ''} ${r.rest ? 'rest' : ''}" data-sel="${i}">
          ${weekDone.has(k) ? '<span class="mk"></span>' : ''}<small>${DOW[i]}</small><b>${d.getDate()}</b><em>${esc(r.rest ? 'Rest' : r.name)}</em></button>`;
      }).join('')}</div>

      <div class="feature ${day.rest ? 'rest' : ''}" style="margin-top:14px">
        ${(day.rest ? exById('Walking_Treadmill').images[0] : heroImage(day)) ? `<div class="art"><img src="${esc(day.rest ? exById('Walking_Treadmill').images[0] : heroImage(day))}" alt="" onerror="this.parentNode.remove()"></div>` : ''}
        <div class="body">
          <span class="pill dark dot" style="align-self:flex-start">${isToday ? "Today's Focus" : DOW_LONG[sel]}</span>
          <h2>${esc(day.rest ? 'Rest &' : day.name)}<br>${day.rest ? 'Recovery' : 'Workout'}</h2>
          <div class="meta">${day.rest ? `<span>${ic('walk')} 10–15 min</span><span>${ic('stretch')} Stretch</span>`
            : `<span>${ic('flame')} ${day.exercises.reduce((a, e) => a + (+e.sets || 0), 0)} sets</span><span>${ic('hourglass')} ${estMinutes(day)} Min</span>`}</div>
          <div class="actions">${day.rest ? `<button class="btn-pill" data-go="#/mobility/recovery">Start Recovery ${ic('chevR')}</button>`
            : sess && !active ? `<button class="btn-pill" data-go="#/session/${esc(sess.id)}">View Log ${ic('chevR')}</button>`
            : `<button class="btn-pill" data-start>${active ? 'Resume' : 'Start Workout'} ${ic('chevR')}</button>`}</div>
        </div>
      </div>

      <div class="section-h"><h3>${day.rest ? 'Recovery Plan' : "Today's Plan"}</h3>${day.rest ? '' : `<button class="link-btn" data-go="#/plan/${sel}">See All</button>`}</div>
      <div class="plan-row tap" data-go="#/mobility/${day.rest ? 'recovery' : sel}">
        <div class="thumb sm ph">${ic(day.rest ? 'walk' : 'warmup')}</div>
        <div class="grow"><b><span class="nm">${day.rest ? 'Walk + Stretching' : 'Warm-Up'}</span></b><span style="padding-left:0">${wu.length} moves · ${day.rest ? '~20 min' : '~8 min'}</span></div>
        ${mob.size && wu.every(m => mob.has(m.id)) ? `<span class="status done">${ic('checkCircle')} Completed</span>` : `<span class="status up">${ic('clock')} ${wu.some(m => mob.has(m.id)) ? 'In progress' : 'Upcoming'}</span>`}
        ${ic('chevR')}
      </div>
      ${day.exercises.some((e, i) => e.ss && (day.exercises[i + 1]?.ss === e.ss)) ? `<div class="ss-explain">${ic('link')}<span><b>Superset</b> = do the paired exercises back-to-back with no rest between them, then rest.</span></div>` : ''}
      ${day.exercises.map((e, i) => {
        const ex = exById(e.exId), done = doneIds.has(e.exId), last = lastPerformance(e.exId);
        const ss = e.ss && (day.exercises[i - 1]?.ss === e.ss || day.exercises[i + 1]?.ss === e.ss);
        return `<div class="plan-row tap" data-ex="${esc(e.exId)}">
          ${thumb(ex)}
          <div class="grow"><b><span class="badge-n">${i + 1}</span><span class="nm">${esc(ex.name)}</span></b>
            ${ss ? `<span class="ss-line">${ic('link', 'inline')} Superset ${esc(e.ss)} · with ${esc(exById((day.exercises[i - 1]?.ss === e.ss ? day.exercises[i - 1] : day.exercises[i + 1]).exId).name)}</span>` : ''}
            <span>${e.sets} Sets • ${e.repMin}-${e.repMax} Reps${last ? ` · <span class="acc">Last ${fmtNum(Math.max(...last.sets.filter(s => s.type !== 'w').map(s => +s.w || 0)))} ${u}</span>` : ''}</span></div>
          ${done ? `<span class="status done">${ic('checkCircle')}<span class="lbl">Completed</span></span>` : `<span class="status up">${ic('clock')}<span class="lbl">Upcoming</span></span>`}
          ${ic('chevR')}
        </div>`;
      }).join('')}
      ${day.rest ? '' : `<div class="plan-row tap" data-go="#/mobility/stretch">
        <div class="thumb sm ph">${ic('stretch')}</div>
        <div class="grow"><b><span class="nm">Cool-down stretch</span></b><span style="padding-left:0">Optional · 9 stretches · 30–45 s each</span></div>${ic('chevR')}</div>`}

      <div class="wp" style="margin-top:14px">
        <div class="row between"><h3>Weekly Progress</h3><span class="small acc">${weekDone.size} of ${planned} Workouts</span></div>
        <div class="wp-bars">${dates.map(d => {
          const k = iso(d), s = S.sessions.filter(x => x.date === k), v = s.reduce((a, x) => a + (x.volume || 0), 0);
          return { d, v, on: s.length > 0 };
        }).map((x, _, a) => { const mx = Math.max(1, ...a.map(y => y.v)); return `<div><i class="${x.on ? 'on' : ''}" style="height:${x.on ? Math.max(18, x.v / mx * 100) : 8}%" title="${x.on ? fmtNum(x.v, 0) + ' ' + u : ''}"></i><small>${DOW[x.d.getDay()][0]}</small></div>`; }).join('')}</div>
      </div>`;
  }

  el.onclick = e => {
    const t = e.target.closest('[data-back],[data-sel],[data-go],[data-start],[data-ex]'); if (!t) return;
    if (t.matches('[data-back]')) back('#/home');
    else if (t.dataset.sel != null && t.matches('[data-sel]')) { sel = +t.dataset.sel; history.replaceState(null, '', '#/schedule/' + sel); draw(); }
    else if (t.dataset.go) go(t.dataset.go);
    else if (t.matches('[data-start]')) startWorkout(sel);
    else if (t.dataset.ex) exerciseSheet(t.dataset.ex);
  };
  draw();
  return () => { el.onclick = null; };
}
