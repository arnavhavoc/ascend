// Home — mirrors mockup screen 1.
import { S, exById, sessionVolume, streakWeeks, mobDone } from '../store.js';
import { warmupFor, RECOVERY } from '../mobility.js';
import { ic } from '../icons.js';
import { menuSheet } from '../ui.js';
import { startWorkout } from './workout.js';
import { logWeightSheet } from './progress.js';
import { esc, iso, mondayOf, DOW_LONG, fmtNum, fmtBig, fmtDur, daysAgo, fmtClock } from '../util.js';
import { go } from '../router.js';
import { avatarHTML, changeAvatar } from './photos.js';
import { briefCardHTML, mountBrief } from './coach.js';
import { unread } from '../inbox.js';

const DAY_ICON = { push: 'dumbbell', pull: 'muscle', legs: 'run', upper: 'dumbbell', lower: 'run', rest: 'moon' };
const dayIcon = d => d.rest ? 'moon' : DAY_ICON[Object.keys(DAY_ICON).find(k => d.name.toLowerCase().includes(k))] || 'dumbbell';

export function heroImage(day) {
  const e = day?.exercises?.[0]; const ex = e && exById(e.exId);
  return ex?.images?.[1] || ex?.images?.[0] || '';
}
export const estMinutes = day => Math.round(day.exercises.reduce((a, e) => a + e.sets * (45 + (+e.rest || 90)), 0) / 60) + 5;

export function homeView(el) {
  const p = S.profile, u = p.units, today = new Date(), dow = today.getDay();
  const day = p.routine[dow];
  const mon = iso(mondayOf(today));
  const weekSessions = S.sessions.filter(s => s.date >= mon);
  const planned = p.routine.filter(d => !d.rest).length || 1;
  const time = weekSessions.reduce((a, s) => a + (s.duration || 0), 0);
  const vol = weekSessions.reduce((a, s) => a + (s.volume ?? sessionVolume(s)), 0);
  const lastW = S.weights.at(-1), prevW = S.weights.at(-2);
  const doneToday = S.sessions.find(s => s.date === iso());
  const pct = Math.min(100, Math.round(new Set(weekSessions.map(s => s.date)).size / planned * 100));
  const streak = streakWeeks();
  const initials = (p.name || S.user.name || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const mob = mobDone();
  const wu = day.rest ? RECOVERY.items : warmupFor(day).flatMap(g => g.items);
  const wuDone = wu.filter(m => mob.has(m.id)).length;
  let nextIdx = null; for (let i = 1; i <= 7; i++) { const d = (dow + i) % 7; if (!p.routine[d].rest) { nextIdx = d; break; } }
  const C = 2 * Math.PI * 38;
  const msg = pct >= 100 ? 'Week complete — outstanding consistency. Recover well.' : pct >= 60 ? 'Your fitness journey is on track. Stay consistent to finish the week strong.' : weekSessions.length ? 'Good start to the week. Keep showing up — every session counts.' : 'A fresh week. Start today and build momentum.';

  const workout = S.active ? { title: S.active.name, img: heroImage(p.routine[S.active.dayIdx] || day), level: 'In progress', live: true }
    : day.rest ? { title: 'Rest & Recovery', img: exById('Walking_Treadmill').images[0], level: 'Recovery', rest: true }
    : { title: `${day.name} Workout`, img: heroImage(day), level: `${day.exercises.length} exercises` };

  el.innerHTML = `
    <div class="hello">
      ${avatarHTML(44, 'data-avatar role="button" aria-label="Change profile photo"')}
      <div class="who grow"><small>Welcome Back!</small><b>${esc(p.name || S.user.name)}</b></div>
      <button class="icon-btn" data-go="#/history" aria-label="Workout history">${ic('rewind')}</button>
      <button class="icon-btn bell" data-go="#/inbox" aria-label="Notifications">${ic('bell')}<span class="badge" data-bellbadge ${unread() ? '' : 'hidden'}>${unread() > 9 ? '9+' : unread()}</span></button>
    </div>

    <div class="search-row">
      <label class="search">${ic('search')}<input placeholder="Search exercises" data-search readonly></label>
      <button class="icon-btn" data-go="#/library" aria-label="Exercise library">${ic('filter')}</button>
    </div>

    <div class="section-h" style="margin-top:18px"><h3>Popular Plans</h3></div>
    <div class="chips scroll">
      ${[1, 2, 3, 4, 5, 6, 0].map(i => p.routine[i]).map((d, j) => ({ d, i: [1, 2, 3, 4, 5, 6, 0][j] })).filter(x => !x.d.rest)
        .map(x => `<button class="chip ${x.i === dow ? 'on' : ''}" data-plan="${x.i}">${ic(dayIcon(x.d))} ${esc(x.d.name)}</button>`).join('')}
      <button class="chip" data-go="#/mobility/stretch">${ic('stretch')} Stretching</button>
    </div>

    <div class="hero" style="margin-top:14px">
      <div class="grow"><h2>Weekly Grade</h2><p>${esc(msg)}</p></div>
      <div class="ring"><svg viewBox="0 0 92 92"><circle cx="46" cy="46" r="38" fill="none" stroke="rgba(11,13,2,.14)" stroke-width="9"/><circle cx="46" cy="46" r="38" fill="none" stroke="#0b0d02" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}"/></svg><b>${pct}%</b></div>
    </div>

    <div class="tiles">
      <div class="tile tap" data-weight><div class="t-h">Body Weight<i>${ic('scale')}</i></div>
        <div class="t-v num">${lastW ? fmtNum(lastW.w) : '–'}<small>${u}</small></div>
        <div class="t-s">${lastW ? (prevW ? `${lastW.w - prevW.w >= 0 ? '+' : ''}${fmtNum(lastW.w - prevW.w)} ${u} · ` : '') + esc(daysAgo(lastW.date)) : 'Tap to log'}</div></div>
      <div class="tile"><div class="t-h">Workout Time<i>${ic('clock')}</i></div>
        <div class="t-v num">${fmtDur(time)}<small>this week</small></div>
        <div class="t-s">${fmtBig(vol)} ${u} lifted · ${streak} wk streak</div></div>
    </div>

    <div class="section-h"><h3>AI Coach</h3><button class="see-all" data-go="#/coach">Chat ${ic('chevR')}</button></div>
    ${briefCardHTML()}

    <div class="section-h"><h3>${day.rest ? 'Recovery' : 'Warm-up'}</h3></div>
    <div class="row-card tap" data-go="${day.rest ? '#/mobility/recovery' : '#/mobility/' + dow}">
      <div class="thumb sm ph">${ic(day.rest ? 'walk' : 'warmup')}</div>
      <div class="grow"><b>${day.rest ? 'Walk + stretching' : `${esc(day.name)} warm-up`}</b><span>${wuDone ? `${wuDone} of ${wu.length} done` : day.rest ? '10–15 min walk · 9 stretches' : `5 min general + day-specific prep · ${wu.length} moves`}</span></div>
      <button class="icon-btn sm acc" aria-label="Open">${ic(wuDone === wu.length && wu.length ? 'check' : 'chevR')}</button>
    </div>

    <div class="section-h"><h3>Today's Workout</h3>${!day.rest && !S.active ? `<button class="see-all" data-go="#/schedule">See All ${ic('chevR')}</button>` : ''}</div>
    <div class="feature ${workout.rest ? 'rest' : ''}">
      ${workout.img ? `<div class="art"><img src="${esc(workout.img)}" alt="" onerror="this.parentNode.remove()"></div>` : ''}
      <div class="body">
        <span class="pill dark dot" style="align-self:flex-start">${esc(workout.level)}</span>
        <h2>${esc(workout.title)}</h2>
        <div class="meta">${workout.live ? `<span>${ic('clock')} <b data-el>${fmtClock((Date.now() - S.active.startedAt) / 1000)}</b></span>`
          : workout.rest ? `<span>${ic('walk')} 10–15 min walk</span>` : `<span>${ic('hourglass')} ~${estMinutes(day)} Min</span><span>${ic('list')} ${day.exercises.reduce((a, e) => a + (+e.sets || 0), 0)} sets</span>`}</div>
        <div class="actions">
          ${workout.live ? `<button class="btn-pill" data-resume>Resume ${ic('chevR')}</button>`
            : workout.rest ? `${nextIdx != null ? `<button class="btn-pill" data-start="${nextIdx}">Train ${esc(p.routine[nextIdx].name)} ${ic('chevR')}</button>` : ''}`
            : `<button class="btn-pill" data-start="${dow}">${doneToday ? 'Train again' : 'Start Workout'} ${ic('chevR')}</button>`}
          <button class="icon-btn sm" data-more aria-label="Other workouts">${ic('more')}</button>
        </div>
      </div>
    </div>

    ${S.sessions.length ? `
    <div class="section-h"><h3>Recent</h3><button class="see-all" data-go="#/history">See All ${ic('chevR')}</button></div>
    ${S.sessions.slice(0, 3).map(s => `
      <div class="plan-row tap" data-go="#/session/${esc(s.id)}">
        <div class="thumb sm">${ic('dumbbell')}${heroImage({ exercises: s.exercises }) ? `<img src="${esc(heroImage({ exercises: s.exercises }))}" alt="" onerror="this.classList.add('broken')">` : ''}</div>
        <div class="grow"><b><span class="nm">${esc(s.name)}</span></b><span style="padding-left:0">${esc(daysAgo(s.date))} · ${fmtDur(s.duration)} · ${fmtBig(s.volume ?? sessionVolume(s))} ${u}</span></div>
        <span class="status done">${ic('checkCircle')} Done</span>
      </div>`).join('')}` : ''}
  `;

  el.onclick = e => {
    const t = e.target.closest('[data-go],[data-start],[data-resume],[data-weight],[data-more],[data-plan],[data-search],[data-avatar]'); if (!t) return;
    if (t.matches('[data-avatar]')) return changeAvatar();
    if (t.dataset.go) go(t.dataset.go);
    else if (t.matches('[data-search]')) go('#/library');
    else if (t.matches('[data-plan]')) go('#/schedule/' + t.dataset.plan);
    else if (t.matches('[data-start]')) startWorkout(+t.dataset.start);
    else if (t.matches('[data-resume]')) go('#/workout');
    else if (t.matches('[data-weight]')) logWeightSheet();
    else if (t.matches('[data-more]')) menuSheet('Start a different workout', [
      ...p.routine.map((d, i) => ({ d, i })).filter(x => !x.d.rest && x.i !== dow).map(x => ({ icon: 'play', label: `${x.d.name} (${DOW_LONG[x.i]})`, onClick: () => startWorkout(x.i) })),
      { icon: 'plus', label: 'Empty workout', onClick: () => startWorkout(dow, { empty: true }) },
    ]);
  };
  mountBrief(el);
  const clk = el.querySelector('[data-el]');
  const iv = clk && setInterval(() => { clk.textContent = fmtClock((Date.now() - S.active.startedAt) / 1000); }, 1000);
  return () => { clearInterval(iv); el.onclick = null; };
}
