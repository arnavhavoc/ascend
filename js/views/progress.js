// Progress dashboard, body-weight log, history list, and session detail.
import { S, exById, exerciseSeries, sessionVolume, sessionSets, setsPerMuscle, putWeight, removeWeight, workingSets, weekKey } from '../store.js';
import { ic } from '../icons.js';
import { openSheet, toast, thumb, menuSheet, confirmSheet } from '../ui.js';
import { lineChart, barChart } from '../charts.js';
import { esc, iso, parseISO, fmtDate, fmtNum, fmtBig, fmtDur, daysAgo, num, addDays, mondayOf, e1rm } from '../util.js';
import { go, refresh, back } from '../router.js';
import { weightReportHTML, mountWeightReport } from './coach.js';

const RANGES = { '1M': 31, '3M': 92, '6M': 183, '1Y': 366, All: 99999 };
let range = '3M', pickedEx = null;
const sinceISO = () => iso(addDays(new Date(), -RANGES[range]));

export function logWeightSheet(existing = null) {
  const u = S.profile.units, last = S.weights.at(-1);
  openSheet(`
    <h3>${existing ? 'Edit' : 'Log'} body weight</h3>
    <div class="grid2">
      <label class="field"><span>Weight (${u})</span><input class="input" inputmode="decimal" data-w value="${existing ? existing.w : (last?.w ?? '')}" placeholder="0.0"></label>
      <label class="field"><span>Date</span><input class="input" type="date" data-d value="${existing?.date || iso()}" max="${iso()}"></label>
    </div>
    <label class="field"><span>Body fat % (optional)</span><input class="input" inputmode="decimal" data-bf value="${existing?.bf ?? ''}" placeholder="e.g. 18"></label>
    <label class="field"><span>Waist (cm, optional)</span><input class="input" inputmode="decimal" data-waist value="${existing?.waist ?? ''}"></label>
    <div class="sheet-foot">${existing ? '<button class="btn danger" data-del>Delete</button>' : '<button class="btn ghost" data-close>Cancel</button>'}<button class="btn primary" data-ok>Save</button></div>`,
  { onMount(el, close) {
    const w = el.querySelector('[data-w]'); setTimeout(() => { w.focus(); w.select(); }, 250);
    el.querySelector('[data-ok]').onclick = async () => {
      const v = num(w.value); if (!v || v <= 0) return toast('Enter a weight');
      const d = el.querySelector('[data-d]').value || iso();
      if (existing && existing.date !== d) await removeWeight(existing.date);
      await putWeight({ date: d, w: v, bf: num(el.querySelector('[data-bf]').value), waist: num(el.querySelector('[data-waist]').value), t: Date.now() });
      toast('Weight saved'); close(); refresh();
    };
    el.querySelector('[data-del]')?.addEventListener('click', async () => { await removeWeight(existing.date); toast('Entry deleted'); close(); refresh(); });
  } });
}

function trainedExercises() {
  const cnt = {};
  S.sessions.forEach(s => s.exercises.forEach(e => { if (workingSets(e).length) cnt[e.exId] = (cnt[e.exId] || 0) + 1; }));
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

export function progressView(el) {
  const u = S.profile.units, since = sinceISO();
  const sess = S.sessions.filter(s => s.date >= since);
  const weights = S.weights.filter(w => w.date >= since);
  const trained = trainedExercises();
  if (!pickedEx || !trained.includes(pickedEx)) pickedEx = trained[0] || null;

  // weekly volume buckets (last N weeks within range, max 16)
  const nW = Math.min(16, Math.max(4, Math.ceil(RANGES[range] / 7)));
  const mon = mondayOf(new Date());
  const weeks = Array.from({ length: nW }, (_, i) => iso(addDays(mon, -7 * (nW - 1 - i))));
  const vByW = Object.fromEntries(weeks.map(w => [w, 0]));
  S.sessions.forEach(s => { const k = weekKey(s.date); if (k in vByW) vByW[k] += s.volume ?? sessionVolume(s); });

  // last 7 days sets per muscle
  const wkSess = S.sessions.filter(s => s.date >= iso(addDays(new Date(), -6)));
  const spm = setsPerMuscle(wkSess);
  const maxSpm = Math.max(20, ...Object.values(spm));

  const totalVol = sess.reduce((a, s) => a + (s.volume ?? sessionVolume(s)), 0);
  const wDelta = weights.length > 1 ? weights.at(-1).w - weights[0].w : null;
  const goal = S.profile.goalWeight;

  el.innerHTML = `
    <div class="top"><button class="icon-btn" data-go="#/home" aria-label="Back">${ic('back')}</button><h2>Progress</h2><button class="icon-btn" data-go="#/history" aria-label="History">${ic('history')}</button></div>
    <div class="seg">${Object.keys(RANGES).map(r => `<button class="${r === range ? 'on' : ''}" data-range="${r}">${r}</button>`).join('')}</div>

    <div class="tiles">
      <div class="tile"><div class="t-h">Workouts<i>${ic('check')}</i></div><div class="t-v num">${sess.length}</div><div class="t-s">${sess.length ? fmtNum(sess.length / Math.max(1, Math.min(RANGES[range], (Date.now() - parseISO(S.sessions.at(-1).date)) / 86400000 + 1) / 7), 1) + ' / week' : 'in this range'}</div></div>
      <div class="tile"><div class="t-h">Total volume<i>${ic('dumbbell')}</i></div><div class="t-v num">${fmtBig(totalVol)}<small>${u}</small></div><div class="t-s">${sess.reduce((a, s) => a + sessionSets(s), 0)} working sets</div></div>
    </div>

    <div class="section-h"><h3>Progress photos</h3><button class="see-all" data-go="#/photos">Open ${ic('chevR')}</button></div>
    <div class="row-card tap" data-go="#/photos">
      <div class="thumb ph">${ic('image')}</div>
      <div class="grow"><b>Track your transformation</b><span>Front · side · back check-ins with before/after</span></div>
      <button class="icon-btn sm acc" aria-label="Open">${ic('chevR')}</button>
    </div>

    <div class="section-h"><h3>Body weight</h3><button class="btn primary sm" data-logw>${ic('plus')} Log</button></div>
    <div class="card">
      <div class="row between">
        <div><div class="t-v num" style="font-size:28px;font-weight:700">${S.weights.length ? fmtNum(S.weights.at(-1).w) : '–'} <small class="muted" style="font-size:14px">${u}</small></div>
          <div class="small muted">${wDelta != null ? `${wDelta >= 0 ? '+' : ''}${fmtNum(wDelta)} ${u} in ${range === 'All' ? 'total' : range}` : 'Log your weight to see the trend'}</div></div>
        ${goal ? `<div style="text-align:right"><div class="tiny muted">Goal</div><b class="num">${fmtNum(goal)} ${u}</b><div class="tiny ${S.weights.length ? 'acc' : 'dim'}">${S.weights.length ? `${fmtNum(Math.abs(S.weights.at(-1).w - goal))} ${u} to go` : ''}</div></div>` : `<button class="link-btn" data-go="#/profile">Set goal</button>`}
      </div>
      <div class="chart" style="margin-top:12px" data-wchart></div>
      ${S.weights.length ? `<button class="link-btn" style="margin-top:8px" data-wlist>All entries ${ic('chevR')}</button>` : ''}
    </div>
    ${weightReportHTML()}
    ${weightReportHTML()}

    <div class="section-h"><h3>Exercise progress</h3></div>
    <div class="card">
      ${trained.length ? `
        <button class="btn ghost block sm" data-pickex style="justify-content:space-between"><span class="ellipsis">${esc(exById(pickedEx).name)}</span>${ic('chevD')}</button>
        <div data-exstats></div>
        <div class="chart" style="margin-top:10px" data-echart></div>
        <p class="tiny dim" style="margin:6px 0 0">Estimated 1-rep max (Epley) — best working set per session. Tap the chart for details.</p>`
      : `<p class="muted small" style="margin:0">Finish a workout to start tracking strength progress per exercise.</p>`}
    </div>

    <div class="section-h"><h3>Weekly volume</h3><span class="tiny muted">${u} lifted per week</span></div>
    <div class="card"><div class="chart" data-vchart></div></div>

    <div class="section-h"><h3>Sets per muscle</h3><span class="tiny muted">last 7 days</span></div>
    <div class="card">
      ${Object.entries(spm).filter(([g, v]) => v > 0 || ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings'].includes(g)).map(([g, v]) => `
        <div class="hbar"><span class="small">${g}</span><div class="track"><span class="band" style="left:${10 / maxSpm * 100}%;width:${10 / maxSpm * 100}%"></span><i style="width:${Math.min(100, v / maxSpm * 100)}%"></i></div><b class="small">${fmtNum(v, 1)}</b></div>`).join('')}
      <p class="tiny dim" style="margin:10px 0 0">Shaded band = 10–20 sets/week, a common hypertrophy target. Secondary muscles count as ½ set.</p>
    </div>
  `;

  lineChart(el.querySelector('[data-wchart]'), weights.map(w => ({ x: fmtDate(w.date, { day: 'numeric', month: 'short' }), label: fmtDate(w.date), y: w.w })), { unit: u });
  barChart(el.querySelector('[data-vchart]'), weeks.map((w, i) => ({ x: fmtDate(w, { day: 'numeric', month: 'short' }), label: `Week of ${fmtDate(w)}`, y: Math.round(vByW[w]), hi: i === weeks.length - 1 ? false : undefined })), { unit: u });

  const drawEx = () => {
    if (!pickedEx) return;
    const ser = exerciseSeries(pickedEx).filter(s => s.date >= since);
    const all = exerciseSeries(pickedEx);
    const first = ser[0], last = ser.at(-1);
    const best = all.reduce((a, s) => s.best1rm > a.best1rm ? s : a, { best1rm: 0 });
    el.querySelector('[data-exstats]').innerHTML = `<div class="grid3" style="margin-top:12px">
      <div><div class="tiny muted">Est. 1RM</div><b class="num">${last ? fmtNum(last.best1rm) : '–'} ${u}</b></div>
      <div><div class="tiny muted">Change</div><b class="num ${first && last && last.best1rm >= first.best1rm ? 'acc' : ''}">${first && last && ser.length > 1 ? `${last.best1rm - first.best1rm >= 0 ? '+' : ''}${fmtNum(last.best1rm - first.best1rm)}` : '–'}</b></div>
      <div><div class="tiny muted">All-time best</div><b class="num">${fmtNum(best.best1rm)} ${u}</b></div></div>`;
    lineChart(el.querySelector('[data-echart]'), ser.map(s => ({ x: fmtDate(s.date, { day: 'numeric', month: 'short' }), label: `${fmtDate(s.date)} · top ${fmtNum(s.top)}×${s.sets.find(x => +x.w === s.top)?.r ?? ''}`, y: Math.round(s.best1rm * 10) / 10 })), { unit: u });
  };
  drawEx();
  mountWeightReport(el);

  el.onclick = e => {
    const t = e.target.closest('button, [data-go]'); if (!t) return;
    if (t.dataset.range) { range = t.dataset.range; refresh(); }
    else if (t.dataset.go) go(t.dataset.go);
    else if (t.matches('[data-logw]')) logWeightSheet();
    else if (t.matches('[data-wlist]')) weightList();
    else if (t.matches('[data-pickex]')) menuSheet('Choose exercise', trained.map(id => ({ icon: 'chart', label: exById(id).name, onClick: () => { pickedEx = id; refresh(); } })));
  };
  return () => { el.onclick = null; };
}

function weightList() {
  const u = S.profile.units;
  openSheet(`<div class="sheet-head"><h3>Weight log</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>
    <table class="set-tbl">${[...S.weights].reverse().map((w, i, a) => {
      const prev = a[i + 1]; const d = prev ? w.w - prev.w : null;
      return `<tr data-d="${w.date}" style="cursor:pointer"><td colspan="2">${esc(fmtDate(w.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}${w.bf ? `<br><span class="tiny dim">${fmtNum(w.bf)}% bf</span>` : ''}</td><td class="num"><b>${fmtNum(w.w)} ${u}</b><br><span class="tiny ${d > 0 ? '' : 'acc'}">${d == null ? '' : (d >= 0 ? '+' : '') + fmtNum(d)}</span></td></tr>`;
    }).join('')}</table>`,
  { tall: true, onMount(el, close) {
    el.querySelectorAll('[data-d]').forEach(r => r.onclick = () => { close(); logWeightSheet(S.weights.find(w => w.date === r.dataset.d)); });
  } });
}

// ───────── history
export function historyView(el) {
  const u = S.profile.units;
  let month = new Date(); month.setDate(1);
  const byDate = {};
  S.sessions.forEach(s => (byDate[s.date] = byDate[s.date] || []).push(s));

  function cal() {
    const y = month.getFullYear(), m = month.getMonth();
    const start = addDays(new Date(y, m, 1), -((new Date(y, m, 1).getDay() + 6) % 7));
    const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    const count = S.sessions.filter(s => s.date.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)).length;
    return `<div class="row between" style="margin-bottom:10px"><button class="icon-btn sm" data-mo="-1" aria-label="Previous month">${ic('back')}</button>
      <div style="text-align:center"><b>${month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><div class="tiny muted">${count} workout${count === 1 ? '' : 's'}</div></div>
      <button class="icon-btn sm" data-mo="1" aria-label="Next month">${ic('chevR')}</button></div>
      <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="h">${d}</div>`).join('')}
      ${cells.slice(0, cells[35].getMonth() !== m ? 35 : 42).map(d => { const k = iso(d); return `<div class="c ${byDate[k] ? 'on' : ''} ${k === iso() ? 'today' : ''} ${d.getMonth() !== m ? 'out' : ''}" ${byDate[k] ? `data-day="${k}"` : ''}>${d.getDate()}</div>`; }).join('')}</div>`;
  }

  function draw() {
    el.innerHTML = `
      <div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>History</h2><div class="spacer"></div></div>
      <div class="card" data-cal>${cal()}</div>
      <div class="section-h"><h3>All workouts</h3><span class="tiny muted">${S.sessions.length} total</span></div>
      ${S.sessions.length ? `<div class="list">${S.sessions.map(s => `
        <div class="card tap hs" data-sid="${esc(s.id)}">
          <div class="row between"><b>${esc(s.name)}</b><span class="tiny muted">${esc(daysAgo(s.date))}</span></div>
          <div class="kv"><span>${ic('clock')} ${fmtDur(s.duration)}</span><span>${ic('dumbbell')} ${fmtBig(s.volume ?? sessionVolume(s))} ${u}</span><span>${ic('list')} ${sessionSets(s)} sets</span></div>
          <div class="chips-mini">${s.exercises.slice(0, 5).map(e => `<span class="pill">${esc(exById(e.exId).name)}</span>`).join('')}${s.exercises.length > 5 ? `<span class="pill">+${s.exercises.length - 5}</span>` : ''}</div>
        </div>`).join('')}</div>`
      : `<div class="empty"><div class="big">${ic('history')}</div><p>No workouts yet. Your finished sessions will show up here.</p></div>`}`;
  }
  el.onclick = e => {
    const t = e.target.closest('[data-back],[data-mo],[data-day],[data-sid]'); if (!t) return;
    if (t.matches('[data-back]')) back('#/home');
    else if (t.dataset.mo) { month.setMonth(month.getMonth() + +t.dataset.mo); el.querySelector('[data-cal]').innerHTML = cal(); }
    else if (t.dataset.day) { const s = byDate[t.dataset.day]; go('#/session/' + s[0].id); }
    else if (t.dataset.sid) go('#/session/' + t.dataset.sid);
  };
  draw();
  return () => { el.onclick = null; };
}

export function sessionView(el, id) {
  const s = S.sessions.find(x => x.id === id), u = S.profile.units;
  if (!s) { go('#/history', { replace: true }); return; }
  el.innerHTML = `
    <div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2 class="ellipsis">${esc(s.name)}</h2><button class="icon-btn" data-menu aria-label="Options">${ic('more')}</button></div>
    <div class="card">
      <div class="small muted">${esc(fmtDate(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}${s.startedAt ? ' · ' + new Date(s.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</div>
      <div class="grid3" style="margin-top:12px">
        <div><div class="tiny muted">Duration</div><b class="num">${fmtDur(s.duration)}</b></div>
        <div><div class="tiny muted">Volume</div><b class="num">${fmtBig(s.volume ?? sessionVolume(s))} ${u}</b></div>
        <div><div class="tiny muted">Sets</div><b class="num">${sessionSets(s)}</b></div>
      </div>
      ${s.notes ? `<p class="small" style="margin:12px 0 0;color:#d6d6da">${esc(s.notes)}</p>` : ''}
    </div>
    <div class="list" style="margin-top:12px">${s.exercises.map(e => {
      const ex = exById(e.exId); const best = Math.max(0, ...workingSets(e).map(x => e1rm(+x.w, +x.r)));
      return `<div class="card tight"><div class="ex-row" data-ex="${esc(e.exId)}" style="cursor:pointer">${thumb(ex, 'sm')}<div class="grow"><b class="ellipsis">${esc(ex.name)}</b><span>Est. 1RM ${fmtNum(best)} ${u}</span></div>${ic('chevR')}</div>
        <table class="set-tbl">${e.sets.map((x, i) => `<tr><td>${x.type === 'w' ? 'W' : x.type === 'd' ? 'D' : e.sets.slice(0, i + 1).filter(y => y.type !== 'w').length}</td><td class="num"><b>${fmtNum(+x.w)}</b> ${u} × <b>${x.r}</b></td><td class="num">${fmtNum(+x.w * +x.r, 0)}</td></tr>`).join('')}</table>
        ${e.note ? `<div class="wx-note">${ic('note')}<span>${esc(e.note)}</span></div>` : ''}</div>`;
    }).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn ghost grow" data-edit>${ic('edit')} Edit</button><button class="btn danger grow" data-del>${ic('trash')} Delete</button></div>`;
  el.onclick = async e => {
    const t = e.target.closest('[data-back],[data-menu],[data-edit],[data-del],[data-ex]'); if (!t) return;
    if (t.matches('[data-back]')) back('#/history');
    else if (t.matches('[data-ex]')) go('#/exercise/' + encodeURIComponent(t.dataset.ex));
    else if (t.matches('[data-edit]') || t.matches('[data-menu]')) go('#/workout/edit/' + s.id);
    else if (t.matches('[data-del]')) {
      if (await confirmSheet({ title: 'Delete this workout?', text: 'This cannot be undone.', ok: 'Delete', danger: true })) {
        const { removeSession } = await import('../store.js'); await removeSession(s.id); toast('Deleted'); go('#/history', { replace: true });
      }
    }
  };
  return () => { el.onclick = null; };
}
