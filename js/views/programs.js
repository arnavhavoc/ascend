// "Workout" tab — mirrors mockup screen 2 (program cards).
import { S, exById } from '../store.js';
import { ic } from '../icons.js';
import { esc, DOW_LONG, WEEK_ORDER } from '../util.js';
import { go } from '../router.js';
import { heroImage } from './home.js';

const DESC = {
  push: 'Chest, shoulders and triceps. Presses first while you are fresh, then isolation for delts and arms.',
  pull: 'Lats, upper back and rear delts, finished with biceps. Builds a wide, thick back.',
  legs: 'Quads, hamstrings, glutes and calves, plus core. Heavy compound first, accessories after.',
  upper: 'A second hit for chest, back, shoulders and arms with supersets to keep it efficient.',
  lower: 'Second leg day — posterior chain, single-leg work, core and calves.',
};
const descFor = d => DESC[Object.keys(DESC).find(k => d.name.toLowerCase().includes(k))] ||
  [...new Set(d.exercises.flatMap(e => exById(e.exId).primary || []))].slice(0, 4).join(', ').replace(/^./, c => c.toUpperCase()) || 'Custom workout.';

export function programsView(el) {
  const dow = new Date().getDay(), R = S.profile.routine;
  const days = WEEK_ORDER.filter(i => !R[i].rest);
  const count = i => S.sessions.filter(s => s.dayIdx === i).length;
  el.innerHTML = `
    <div class="top"><button class="icon-btn" data-go="#/home" aria-label="Home">${ic('back')}</button><h2>Workout</h2><button class="icon-btn" data-go="#/library" aria-label="Library">${ic('search')}</button></div>
    <div class="row between page-title"><div><h1>Your Split</h1><p>${days.length} training days · ${7 - days.length} rest</p></div><button class="see-all" data-go="#/plan">Edit ${ic('chevR')}</button></div>
    ${days.map(i => {
      const d = R[i], img = heroImage(d);
      return `<div class="prog tap ${i === dow ? 'today' : ''}" data-day="${i}">
        <div class="thumb">${ic('dumbbell')}${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.classList.add('broken')">` : ''}</div>
        <div class="grow">
          <b>${esc(d.name)}${i === dow ? ' <span class="pill acc" style="margin-left:4px">Today</span>' : ''}</b>
          <span class="pill acc" style="align-self:flex-start">${count(i)} Sessions</span>
          <p>${esc(descFor(d))}</p>
          <span class="tiny dim">${esc(DOW_LONG[i])} · ${d.exercises.length} exercises · ${d.exercises.reduce((a, e) => a + (+e.sets || 0), 0)} sets</span>
        </div></div>`;
    }).join('')}

    <div class="row between page-title" style="margin-top:22px"><div><h1>Mobility</h1><p>Warm-up, stretching &amp; recovery</p></div></div>
    <div class="prog tap" data-go="#/mobility/${dow}">
      <div class="thumb">${ic('warmup')}<img src="${esc(exById('Worlds_Greatest_Stretch').images?.[0] || 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/Worlds_Greatest_Stretch/0.jpg')}" alt="" loading="lazy" onerror="this.classList.add('broken')"></div>
      <div class="grow"><b>Warm-Up</b><span class="pill acc" style="align-self:flex-start">5 Min</span><p>General warm-up plus a prep block matched to today's session, and ramp-up sets.</p></div></div>
    <div class="prog tap" data-go="#/mobility/stretch">
      <div class="thumb">${ic('stretch')}<img src="https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/Kneeling_Hip_Flexor/0.jpg" alt="" loading="lazy" onerror="this.classList.add('broken')"></div>
      <div class="grow"><b>Mind &amp; Mobility</b><span class="pill acc" style="align-self:flex-start">9 Stretches</span><p>Static stretching for chest, lats, shoulders, hips, hamstrings, quads, glutes and calves.</p></div></div>
    <div class="prog tap" data-go="#/mobility/recovery">
      <div class="thumb">${ic('walk')}<img src="https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/Walking_Treadmill/0.jpg" alt="" loading="lazy" onerror="this.classList.add('broken')"></div>
      <div class="grow"><b>Active Recovery</b><span class="pill acc" style="align-self:flex-start">Rest Days</span><p>10–15 minute walk plus the stretching routine — ideal for Thursday and Sunday.</p></div></div>
  `;
  el.onclick = e => {
    const t = e.target.closest('[data-go],[data-day]'); if (!t) return;
    if (t.dataset.go) go(t.dataset.go); else go('#/schedule/' + t.dataset.day);
  };
  return () => { el.onclick = null; };
}
