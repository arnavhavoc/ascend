// In-memory app state + derived queries. Persists through db.js.
import * as db from './db.js';
import { LIBRARY } from './exercises.js';
import { freshRoutine } from './routine.js';
import { clone, e1rm, iso, uid } from './util.js';

export const S = {
  user: null,
  profile: null,
  sessions: [], // sorted newest first
  weights: [],  // sorted oldest first
  active: null, // in-progress workout (persisted locally for crash-resume)
};

export const DEFAULT_PROFILE = () => ({
  name: '', units: 'kg', restDefault: 90, autoRest: true, sound: true, vibrate: true,
  increment: 2.5, barWeight: 20, goalWeight: null, heightCm: null,
  routine: freshRoutine(), custom: [], createdAt: Date.now(), v: 1,
});

const sortSessions = () => S.sessions.sort((a, b) => (b.date + (b.startedAt || 0)).localeCompare(a.date + (a.startedAt || 0)) || (b.startedAt || 0) - (a.startedAt || 0));
const sortWeights = () => S.weights.sort((a, b) => a.date.localeCompare(b.date));

export async function loadUser(user) {
  S.user = user;
  const d = await db.loadAll(user.uid);
  S.profile = d.profile ? { ...DEFAULT_PROFILE(), ...d.profile } : { ...DEFAULT_PROFILE(), name: user.name };
  if (!d.profile) await db.saveProfile(user.uid, S.profile);
  S.profile.routine.forEach(day => day.exercises.forEach(e => { e.k = e.k || uid(); }));
  S.sessions = d.sessions; sortSessions();
  S.weights = d.weights; sortWeights();
  S.active = JSON.parse(localStorage.getItem(activeKey()) || 'null');
}
export function clearUser() { Object.assign(S, { user: null, profile: null, sessions: [], weights: [], active: null }); }

let saveT;
export function saveProfile(now = false) {
  clearTimeout(saveT);
  const go = () => db.saveProfile(S.user.uid, clone(S.profile)).catch(e => console.error(e));
  if (now) return go();
  saveT = setTimeout(go, 600);
}
export async function putSession(s) {
  const i = S.sessions.findIndex(x => x.id === s.id);
  if (i >= 0) S.sessions[i] = s; else S.sessions.push(s);
  sortSessions();
  await db.saveSession(S.user.uid, s);
}
export async function removeSession(id) {
  S.sessions = S.sessions.filter(s => s.id !== id);
  await db.deleteSession(S.user.uid, id);
}
export async function putWeight(w) {
  S.weights = S.weights.filter(x => x.date !== w.date).concat(w); sortWeights();
  await db.saveWeight(S.user.uid, w);
}
export async function removeWeight(date) {
  S.weights = S.weights.filter(x => x.date !== date);
  await db.deleteWeight(S.user.uid, date);
}

// ───────── active workout (local only, so it survives reloads instantly & offline)
const activeKey = () => 'ascend_active_' + S.user?.uid;
export function saveActive() {
  if (S.active) localStorage.setItem(activeKey(), JSON.stringify(S.active));
  else localStorage.removeItem(activeKey());
}

// ───────── exercises
let _idx = null, _customSig = '';
function index() {
  const sig = JSON.stringify(S.profile?.custom || []);
  if (!_idx || sig !== _customSig) {
    _customSig = sig;
    _idx = Object.fromEntries([...LIBRARY, ...(S.profile?.custom || [])].map(e => [e.id, e]));
  }
  return _idx;
}
export const allExercises = () => Object.values(index());
export const exById = id => index()[id] || { id, name: id.replace(/_/g, ' '), primary: [], secondary: [], equipment: 'other', images: [], instructions: [], cues: [] };
export function addCustomExercise(ex) {
  S.profile.custom = (S.profile.custom || []).filter(e => e.id !== ex.id).concat(ex);
  saveProfile(true);
}

// ───────── history queries
/** Most recent finished session entry for this exercise (optionally before a date / excluding a session). */
export function lastPerformance(exId, excludeId = null) {
  for (const s of S.sessions) {
    if (s.id === excludeId) continue;
    const e = s.exercises.find(x => x.exId === exId && x.sets.some(st => st.done));
    if (e) return { session: s, entry: e, sets: e.sets.filter(st => st.done) };
  }
  return null;
}

export const workingSets = e => e.sets.filter(s => s.done && s.type !== 'w');
export const setVolume = s => (+s.w || 0) * (+s.r || 0);
export const sessionVolume = s => s.exercises.reduce((a, e) => a + workingSets(e).reduce((b, st) => b + setVolume(st), 0), 0);
export const sessionSets = s => s.exercises.reduce((a, e) => a + workingSets(e).length, 0);

/** Per-session summary series for an exercise, oldest → newest. */
export function exerciseSeries(exId) {
  const out = [];
  for (const s of [...S.sessions].reverse()) {
    const e = s.exercises.find(x => x.exId === exId); if (!e) continue;
    const ws = workingSets(e); if (!ws.length) continue;
    out.push({
      date: s.date, sid: s.id, sets: ws,
      best1rm: Math.max(...ws.map(x => e1rm(+x.w, +x.r))),
      top: Math.max(...ws.map(x => +x.w || 0)),
      reps: Math.max(...ws.map(x => +x.r || 0)),
      vol: ws.reduce((a, x) => a + setVolume(x), 0),
    });
  }
  return out;
}

export function prsFor(exId, excludeId = null) {
  let best1rm = 0, top = 0, topReps = 0, vol = 0, reps = 0;
  for (const s of S.sessions) {
    if (s.id === excludeId) continue;
    const e = s.exercises.find(x => x.exId === exId); if (!e) continue;
    const ws = workingSets(e);
    ws.forEach(x => {
      const w = +x.w || 0, r = +x.r || 0;
      best1rm = Math.max(best1rm, e1rm(w, r));
      if (w > top || (w === top && r > topReps)) { top = w; topReps = r; }
      reps = Math.max(reps, r);
    });
    vol = Math.max(vol, ws.reduce((a, x) => a + setVolume(x), 0));
  }
  return { best1rm, top, topReps, vol, reps };
}

/** Compare a session against all history before it → list of PR strings. */
export function detectPRs(session) {
  const out = [];
  for (const e of session.exercises) {
    const ws = workingSets(e); if (!ws.length) continue;
    const prev = prsFor(e.exId, session.id);
    const had = S.sessions.some(s => s.id !== session.id && s.exercises.some(x => x.exId === e.exId && workingSets(x).length));
    if (!had) continue; // first time doing it isn't a PR
    const b1 = Math.max(...ws.map(x => e1rm(+x.w, +x.r)));
    const top = Math.max(...ws.map(x => +x.w || 0));
    const name = exById(e.exId).name;
    if (top > prev.top && top > 0) out.push({ name, kind: 'Heaviest weight', val: top });
    else if (b1 > prev.best1rm + 0.01 && b1 > 0) out.push({ name, kind: 'Est. 1RM', val: Math.round(b1 * 10) / 10 });
  }
  return out;
}

/** Progressive-overload suggestion based on the last time. */
export function suggestion(entry) {
  const last = lastPerformance(entry.exId, S.active?.id);
  if (!last) return { kind: 'new', text: `First time — pick a weight you can do for ${entry.repMin}–${entry.repMax} clean reps.` };
  const ws = last.sets.filter(s => s.type !== 'w');
  if (!ws.length) return null;
  const inc = +S.profile.increment || 2.5, u = S.profile.units;
  const allTop = ws.every(s => +s.r >= entry.repMax);
  const anyLow = ws.some(s => +s.r < entry.repMin);
  const topW = Math.max(...ws.map(s => +s.w || 0));
  if (allTop && topW > 0) return { kind: 'up', text: `You hit ${entry.repMax}+ reps on every set last time — try ${+(topW + inc).toFixed(2)} ${u}.`, w: +(topW + inc).toFixed(2) };
  if (anyLow) return { kind: 'hold', text: `Some sets fell under ${entry.repMin} reps — stay at ${topW || '–'} ${u} and own the range.` };
  return { kind: 'reps', text: `Same weight, aim for +1 rep per set vs. last time.` };
}

// muscle-group mapping for weekly set counts
export const MUSCLE_GROUPS = {
  Chest: ['chest'], Back: ['lats', 'middle back', 'lower back', 'traps'], Shoulders: ['shoulders'],
  Biceps: ['biceps'], Triceps: ['triceps'], Quads: ['quadriceps'], Hamstrings: ['hamstrings'],
  Glutes: ['glutes', 'abductors', 'adductors'], Calves: ['calves'], Core: ['abdominals'], Forearms: ['forearms'],
};
export function groupOf(muscle) { return Object.keys(MUSCLE_GROUPS).find(g => MUSCLE_GROUPS[g].includes(muscle)); }

export function setsPerMuscle(sessions) {
  const out = Object.fromEntries(Object.keys(MUSCLE_GROUPS).map(g => [g, 0]));
  sessions.forEach(s => s.exercises.forEach(e => {
    const n = workingSets(e).length; if (!n) return;
    const ex = exById(e.exId);
    new Set((ex.primary || []).map(groupOf).filter(Boolean)).forEach(g => { out[g] += n; });
    new Set((ex.secondary || []).map(groupOf).filter(Boolean)).forEach(g => { if (!(ex.primary || []).map(groupOf).includes(g)) out[g] += n * 0.5; });
  }));
  return out;
}

export function streakWeeks() {
  // consecutive weeks (Mon-Sun) with ≥1 session, counting back from this week (this week counts if it has a session)
  const set = new Set(S.sessions.map(s => weekKey(s.date)));
  let n = 0; const d = new Date();
  if (!set.has(weekKey(iso(d)))) d.setDate(d.getDate() - 7);
  while (set.has(weekKey(iso(d)))) { n++; d.setDate(d.getDate() - 7); }
  return n;
}
export function weekKey(dateStr) {
  const [y, m, dd] = dateStr.split('-').map(Number);
  const d = new Date(y, m - 1, dd); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return iso(d);
}

// ───────── mobility checklist (per day, local — it's a quick tick-list, not history)
const mobKey = d => `ascend_mob_${S.user?.uid}_${d}`;
export function mobDone(date = iso()) { try { return new Set(JSON.parse(localStorage.getItem(mobKey(date)) || '[]')); } catch { return new Set(); } }
export function toggleMob(id, date = iso()) {
  const s = mobDone(date); s.has(id) ? s.delete(id) : s.add(id);
  localStorage.setItem(mobKey(date), JSON.stringify([...s])); return s.has(id);
}
export function setMob(ids, on, date = iso()) {
  const s = mobDone(date); ids.forEach(i => on ? s.add(i) : s.delete(i));
  localStorage.setItem(mobKey(date), JSON.stringify([...s]));
}
