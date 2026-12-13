import { S, exById, lastPerformance, sessionVolume, streakWeeks } from '../store.js';
import { ic } from '../icons.js';
import { thumb, menuSheet } from '../ui.js';
import { startWorkout } from './workout.js';
import { logWeightSheet } from './progress.js';
import { esc, iso, mondayOf, addDays, DOW, DOW_LONG, greeting, fmtNum, fmtBig, fmtDur, daysAgo, fmtClock } from '../util.js';
import { go } from '../router.js';

export function homeView(el) {
  const p = S.profile, u = p.units, today = new Date(), dow = today.getDay();
  const day = p.routine[dow];
  const mon = mondayOf(today);
  const byDate = new Set(S.sessions.map(s => s.date));
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const weekSessions = S.sessions.filter(s => s.date >= iso(mon));
  const planned = p.routine.filter(d => !d.rest).length;
  const vol = weekSessions.reduce((a, s) => a + sessionVolume(s), 0);
  const time = weekSessions.reduce((a, s) => a + (s.duration || 0), 0);
  const lastW = S.weights.at(-1), prevW = S.weights.at(-2);
  const doneToday = S.sessions.find(s => s.date === iso());
  const streak = streakWeeks();
  const initials = (p.name || S.user.name || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();

  // find next training day for rest days
  let nextIdx = null; for (let i = 1; i <= 7; i++) { const d = (dow + i) % 7; if (!p.routine[d].rest) { nextIdx = d; break; } }

  const hero = S.active ? `
    <div class="hero">
      <div class="eyebrow">In progress</div>
      <h1>${esc(S.active.name)}</h1>
      <p>${S.active.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0)} of ${S.active.exercises.reduce((a, e) => a + e.sets.length, 0)} sets done · <span data-el>${fmtClock((Date.now() - S.active.startedAt) / 1000)}</span></p>
      <div class="row" style="margin-top:16px"><button class="btn dark grow" data-resume>${ic('play')} Resume workout</button></div>
    </div>`
    : day.rest ? `
    <div class="hero rest">
      <div class="eyebrow muted">${esc(DOW_LONG[dow])}</div>
      <h1>Rest day</h1>
      <p class="muted">Recover, eat well, sleep. ${nextIdx != null ? `Next up: <b class="acc">${esc(p.routine[nextIdx].name)}</b> on ${DOW_LONG[nextIdx]}.` : ''}</p>
      <div class="row" style="margin-top:16px">
        ${nextIdx != null ? `<button class="btn primary grow" data-start="${nextIdx}">${ic('play')} Train ${esc(p.routine[nextIdx].name)} anyway</button>` : ''}
        <button class="icon-btn" data-more aria-label="More options">${ic('more')}</button>
      </div>
    </div>`
    : `
    <div class="hero">
      <div class="eyebrow">Today · ${esc(DOW_LONG[dow])}${doneToday ? ' · Completed ✓' : ''}</div>
      <h1>${esc(day.name)} day</h1>
      <div class="meta"><span>${day.exercises.length} exercises</span><span>${day.exercises.reduce((a, e) => a + (+e.sets || 0), 0)} sets</span><span>~${Math.round(day.exercises.reduce((a, e) => a + e.sets * (45 + (+e.rest || 90)), 0) / 60)} min</span></div>
      <div class="row"><button class="btn dark grow" data-start="${dow}">${ic('play')} ${doneToday ? 'Train again' : 'Start workout'}</button><button class="icon-btn" style="background:rgba(13,15,5,.1);border:0;color:inherit" data-more aria-label="More options">${ic('more')}</button></div>
    </div>`;

  el.innerHTML = `
    <div class="hello">
      <div class="avatar">${esc(initials)}</div>
      <div class="who grow"><small>${greeting()} 👋</small><b>${esc(p.name || S.user.name)}</b></div>
      <button class="icon-btn" data-go="#/history" aria-label="History">${ic('history')}</button>
    </div>

    ${hero}

    <div class="section-h"><h3>This week</h3><span class="pill acc">${ic('flame')} ${streak} week streak</span></div>
    <div class="week">
      ${weekDates.map(d => {
        const k = iso(d), di = d.getDay(), r = p.routine[di], done = byDate.has(k), isT = k === iso();
        return `<div class="wd ${done ? 'done' : ''} ${isT ? 'today' : ''} ${r.rest && !done ? 'rest' : ''}" title="${esc(r.name)}">
          <small>${DOW[di][0]}</small><b>${d.getDate()}</b><span class="dot">${done ? ic('check') : r.rest ? '' : esc(r.name[0])}</span></div>`;
      }).join('')}
    </div>

    <div class="tiles">
      <div class="tile"><div class="t-h">Workouts<i>${ic('target')}</i></div><div class="t-v num">${weekSessions.length}<small>/ ${planned}</small></div></div>
      <div class="tile"><div class="t-h">Volume<i>${ic('dumbbell')}</i></div><div class="t-v num">${fmtBig(vol)}<small>${u}</small></div></div>
      <div class="tile"><div class="t-h">Time trained<i>${ic('clock')}</i></div><div class="t-v num">${fmtDur(time)}</div></div>
      <div class="tile tap" data-weight><div class="t-h">Body weight<i>${ic('scale')}</i></div>
        <div class="t-v num">${lastW ? fmtNum(lastW.w) : '–'}<small>${u}</small></div>
        <div class="t-s">${lastW ? (prevW ? `${lastW.w - prevW.w >= 0 ? '+' : ''}${fmtNum(lastW.w - prevW.w)} ${u} · ` : '') + esc(daysAgo(lastW.date)) : 'Tap to log'}</div></div>
    </div>

    ${!day.rest && !S.active ? `
    <div class="section-h"><h3>Today's plan</h3><button class="link-btn" data-go="#/plan/${dow}">Edit ${ic('chevR')}</button></div>
    <div class="list">
      ${day.exercises.map((e, i) => {
        const ex = exById(e.exId), last = lastPerformance(e.exId);
        const best = last ? last.sets.filter(s => s.type !== 'w').reduce((a, s) => (+s.w > +a.w ? s : a), { w: 0, r: 0 }) : null;
        return `<div class="card tight tap ex-row" data-ex="${esc(e.exId)}">
          ${thumb(ex)}
          <div class="grow"><b class="ellipsis">${esc(ex.name)}</b><span>${e.sets} × ${e.repMin}–${e.repMax}${e.ss ? ` · Superset ${esc(e.ss)}` : ''}</span>
            <div class="tiny ${last ? 'acc' : 'dim'}" style="margin-top:2px">${last ? `Last: ${last.sets.filter(s => s.type !== 'w').map(s => `${fmtNum(+s.w)}×${s.r}`).join(', ')}` : 'No history yet'}</div></div>
          <span class="badge-n">${i + 1}</span>
        </div>`;
      }).join('')}
    </div>` : ''}

    ${S.sessions.length ? `
    <div class="section-h"><h3>Recent</h3><button class="link-btn" data-go="#/history">See all ${ic('chevR')}</button></div>
    <div class="list">${S.sessions.slice(0, 3).map(s => `
      <div class="card tight tap ex-row" data-go="#/session/${esc(s.id)}">
        <div class="thumb sm" style="background:var(--acc-soft);color:var(--acc)">${ic('check')}</div>
        <div class="grow"><b>${esc(s.name)}</b><span>${esc(daysAgo(s.date))} · ${fmtDur(s.duration)} · ${fmtBig(s.volume ?? sessionVolume(s))} ${u}</span></div>
        ${ic('chevR')}
      </div>`).join('')}</div>` : `
    <div class="card" style="margin-top:24px"><div class="row">${ic('info')}<span class="small muted grow">Tap <b class="acc">Start workout</b>, enter weight & reps, tick ✓ each set. Next time you'll see what you did before right next to each set.</span></div></div>`}
  `;

  el.onclick = e => {
    const t = e.target.closest('[data-go],[data-start],[data-resume],[data-ex],[data-weight],[data-more]'); if (!t) return;
    if (t.dataset.go) go(t.dataset.go);
    else if (t.dataset.start != null && t.matches('[data-start]')) startWorkout(+t.dataset.start);
    else if (t.matches('[data-resume]')) go('#/workout');
    else if (t.dataset.ex) go('#/exercise/' + encodeURIComponent(t.dataset.ex));
    else if (t.matches('[data-weight]')) logWeightSheet();
    else if (t.matches('[data-more]')) menuSheet('Start a different workout', [
      ...p.routine.map((d, i) => ({ d, i })).filter(x => !x.d.rest && x.i !== dow).map(x => ({ icon: 'play', label: `${x.d.name} (${DOW_LONG[x.i]})`, onClick: () => startWorkout(x.i) })),
      { icon: 'plus', label: 'Empty workout', onClick: () => startWorkout(dow, { empty: true }) },
    ]);
  };

  const clk = el.querySelector('[data-el]');
  const iv = clk && setInterval(() => { clk.textContent = fmtClock((Date.now() - S.active.startedAt) / 1000); }, 1000);
  return () => { clearInterval(iv); el.onclick = null; };
}
