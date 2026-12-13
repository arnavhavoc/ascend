// ─────────────────────────────────────────────────────────────────────────────
// AI layer — Gemini via REST, with a dynamic prompt system.
//
//  • The API key is NEVER in source. The user pastes it in Profile → AI coach; it is stored in
//    their own Firestore profile (profile.ai.key), which only they can read (firestore.rules).
//  • Every prompt = PERSONA (fixed rules) + TASK (per feature) + CONTEXT (rebuilt from live data).
//  • Model fallback chain handles 503 "high demand" and 429 rate limits.
//  • Results are cached in localStorage keyed by feature + a hash of the context, so the same
//    question about the same data never costs a second call.
// ─────────────────────────────────────────────────────────────────────────────
import { S, exById, exerciseSeries, workingSets, sessionVolume, setsPerMuscle, streakWeeks, prsFor, lastPerformance, mobDone, weekKey } from './store.js';
import { warmupFor } from './mobility.js';
import { iso, addDays, mondayOf, DOW_LONG, e1rm, parseISO } from './util.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
// flash-lite answers in ~1-2 s; flash-latest is a slower (often 40 s+) fallback.
export const MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest'];

export const aiCfg = () => ({ key: '', tone: 'savage', notify: true, ...(S.profile?.ai || {}) });
export const aiReady = () => !!aiCfg().key;

export class AIError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

// ───────── low-level call
async function callModel(model, body, key, signal) {
  const r = await fetch(API + model + ':generateContent', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'X-goog-api-key': key },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new AIError(j?.error?.message || `HTTP ${r.status}`, r.status);
  const c = j.candidates?.[0];
  if (!c) throw new AIError(j.promptFeedback?.blockReason ? 'Blocked: ' + j.promptFeedback.blockReason : 'Empty response', 'empty');
  const text = (c.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
  if (!text) throw new AIError(c.finishReason === 'SAFETY' ? 'The model declined that one.' : 'Empty response', 'empty');
  return text;
}

/**
 * generate({ system, history:[{role:'user'|'model', text}], prompt, json, temperature, maxTokens })
 * Tries each model with one retry on transient errors.
 */
export async function generate({ system, history = [], prompt, json = false, temperature = 0.8, maxTokens = 1024, signal } = {}) {
  const { key } = aiCfg();
  if (!key) throw new AIError('Add your Gemini API key in Profile → AI coach.', 'nokey');
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [...history.map(m => ({ role: m.role, parts: [{ text: m.text }] })), { role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: 'application/json' } : {}) },
    safetySettings: ['HARASSMENT', 'HATE_SPEECH', 'SEXUALLY_EXPLICIT', 'DANGEROUS_CONTENT'].map(c => ({ category: 'HARM_CATEGORY_' + c, threshold: 'BLOCK_ONLY_HIGH' })),
  };
  let last;
  for (const m of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const t = await callModel(m, body, key, signal);
        return json ? parseJSON(t) : t;
      } catch (e) {
        last = e;
        if (e.name === 'AbortError') throw e;
        if ([400, 401, 403].includes(e.code)) throw new AIError(e.code === 400 && /API key/i.test(e.message) ? 'That API key is invalid.' : e.message, e.code);
        if (e.code === 404) break;                       // model gone → next model
        if ([429, 500, 503, 'empty'].includes(e.code) && attempt === 0) { await new Promise(r => setTimeout(r, 900)); continue; }
        break;
      }
    }
  }
  throw new AIError(last?.code === 429 ? 'AI rate limit hit — try again in a minute.' : last?.code === 503 ? 'Gemini is overloaded right now — try again shortly.' : (last?.message || 'AI request failed'), last?.code);
}
function parseJSON(t) {
  try { return JSON.parse(t); } catch { }
  const m = t.match(/[\[{][\s\S]*[\]}]/); if (m) try { return JSON.parse(m[0]); } catch { }
  throw new AIError('AI returned malformed data', 'json');
}

// ───────── cache
const ck = (feature, sig) => `ascend_ai_${S.user?.uid}_${feature}_${sig}`;
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
export function cached(feature, sig) { try { return JSON.parse(localStorage.getItem(ck(feature, sig))); } catch { return null; } }
function store(feature, sig, val) {
  // keep only the newest entry per feature
  Object.keys(localStorage).filter(k => k.startsWith(`ascend_ai_${S.user?.uid}_${feature}_`)).forEach(k => localStorage.removeItem(k));
  localStorage.setItem(ck(feature, sig), JSON.stringify({ v: val, t: Date.now() }));
}

// ═════════════════════════ CONTEXT BUILDER ═════════════════════════
// Compact, factual snapshot of the athlete. Rebuilt on every call so prompts are always current.
const r1 = n => Math.round(n * 10) / 10;

export function buildContext({ focusExId = null, includeLifts = true } = {}) {
  const p = S.profile, u = p.units, today = new Date(), dow = today.getDay();
  const mon = iso(mondayOf(today));
  const sess = S.sessions; // newest first
  const planned = p.routine.filter(d => !d.rest).length;
  const thisWeek = sess.filter(s => s.date >= mon);
  const last28 = sess.filter(s => s.date >= iso(addDays(today, -28)));
  const joined = iso(new Date(p.createdAt || Date.now()));
  const ageDays = Math.max(0, Math.round((parseISO(iso()) - parseISO(joined)) / 864e5));
  const daysSinceLast = sess.length ? Math.round((parseISO(iso()) - parseISO(sess[0].date)) / 864e5) : null;

  // adherence: last 4 full weeks
  const weeks = [];
  for (let i = 1; i <= 4; i++) {
    const ws = iso(addDays(mondayOf(today), -7 * i)), we = iso(addDays(mondayOf(today), -7 * i + 6));
    weeks.push(we < joined ? 'before joining' : sess.filter(s => s.date >= ws && s.date <= we).length);
  }
  // missed planned days this week so far
  const missed = [];
  for (let d = new Date(parseISO(mon > joined ? mon : joined)); iso(d) < iso(); d = addDays(d, 1)) {
    const r = p.routine[d.getDay()];
    if (!r.rest && !sess.some(s => s.date === iso(d))) missed.push(`${DOW_LONG[d.getDay()]} (${r.name})`);
  }

  // per-lift trends
  let lifts = [];
  if (includeLifts) {
    const ids = [...new Set(sess.slice(0, 40).flatMap(s => s.exercises.map(e => e.exId)))];
    lifts = ids.map(id => {
      const ser = exerciseSeries(id); if (!ser.length) return null;
      const recent = ser.slice(-5);
      const first = ser.find(x => x.date >= iso(addDays(today, -42))) || ser[0], last = ser.at(-1);
      const pr = prsFor(id);
      const stalled = recent.length >= 3 && recent.every(x => x.best1rm <= recent[0].best1rm + 0.5);
      return {
        name: exById(id).name, sessions: ser.length,
        recent: recent.map(x => `${x.date.slice(5)}: ${x.sets.map(s => `${r1(+s.w)}x${s.r}`).join(' ')}`).join(' | '),
        e1rm_now: r1(last.best1rm), e1rm_6wk_change: r1(last.best1rm - first.best1rm), best_ever: r1(pr.best1rm), stalled,
      };
    }).filter(Boolean).sort((a, b) => b.sessions - a.sessions).slice(0, 14);
  }

  // weight
  const W = S.weights; const wNow = W.at(-1);
  const wAgo = d => [...W].reverse().find(x => x.date <= iso(addDays(today, -d)));
  const w7 = wAgo(7), w30 = wAgo(30);
  const weekAvg = k => { const xs = W.filter(x => weekKey(x.date) === k).map(x => x.w); return xs.length ? r1(xs.reduce((a, b) => a + b, 0) / xs.length) : null; };
  const wkAvgs = [3, 2, 1, 0].map(i => ({ week: iso(addDays(mondayOf(today), -7 * i)), avg: weekAvg(iso(addDays(mondayOf(today), -7 * i))) }));

  // muscle volume last 7 days
  const spm = setsPerMuscle(sess.filter(s => s.date >= iso(addDays(today, -6))));
  const day = p.routine[dow];
  const wu = warmupFor(day).flatMap(g => g.items), md = mobDone();

  const ctx = {
    athlete: { name: p.name, units: u, goal_weight: p.goalWeight, height_cm: p.heightCm, member_since: joined, account_age_days: ageDays, new_user: ageDays < 7 && sess.length < 3 },
    today: { date: iso(), weekday: DOW_LONG[dow], planned: day.rest ? 'Rest day' : `${day.name}: ` + day.exercises.map(e => `${exById(e.exId).name} ${e.sets}x${e.repMin}-${e.repMax}`).join(', '),
      trained_today: !!sess.find(s => s.date === iso()), workout_in_progress: !!S.active, warmup_done: `${wu.filter(m => md.has(m.id)).length}/${wu.length}` },
    split: p.routine.map((d, i) => `${DOW_LONG[i].slice(0, 3)}=${d.rest ? 'Rest' : d.name}`).join(', '),
    consistency: { sessions_this_week: thisWeek.length, planned_per_week: planned, missed_this_week: missed, last_4_weeks: weeks, sessions_last_28d: last28.length, streak_weeks: streakWeeks(), days_since_last_session: daysSinceLast, total_sessions: sess.length },
    recent_sessions: sess.slice(0, 6).map(s => ({ date: s.date, name: s.name, minutes: Math.round((s.duration || 0) / 60), sets: s.exercises.reduce((a, e) => a + workingSets(e).length, 0), volume: Math.round(s.volume ?? sessionVolume(s)), notes: s.notes || undefined })),
    lifts,
    bodyweight: wNow ? { latest: wNow.w, latest_date: wNow.date, change_7d: w7 ? r1(wNow.w - w7.w) : null, change_30d: w30 ? r1(wNow.w - w30.w) : null, weekly_averages: wkAvgs, entries: W.length } : 'not logged',
    sets_per_muscle_7d: Object.fromEntries(Object.entries(spm).filter(([, v]) => v > 0).map(([k, v]) => [k, r1(v)])),
  };
  if (focusExId) ctx.focus_lift = focusLift(focusExId);
  return ctx;
}

function focusLift(exId) {
  const ser = exerciseSeries(exId), ex = exById(exId), u = S.profile.units;
  const plan = S.active?.exercises.find(e => e.exId === exId) || S.profile.routine.flatMap(d => d.exercises).find(e => e.exId === exId);
  return {
    name: ex.name, equipment: ex.equipment, muscles: ex.primary,
    target_range: plan ? `${plan.sets} sets x ${plan.repMin}-${plan.repMax} reps` : 'unspecified',
    increment: `${S.profile.increment || 2.5} ${u}`,
    history: ser.slice(-8).map(x => ({ date: x.date, sets: x.sets.map(s => `${r1(+s.w)}x${s.r}`).join(', '), e1rm: r1(x.best1rm) })),
    done_so_far_today: S.active?.exercises.find(e => e.exId === exId)?.sets.filter(s => s.done).map(s => `${s.w}x${s.r}${s.type === 'w' ? '(warmup)' : ''}`) || [],
  };
}
const ctxText = c => JSON.stringify(c);

// ═════════════════════════ PROMPTS ═════════════════════════
const TONES = {
  savage: 'Brutally honest drill-sergeant energy. Roast laziness, excuses and missed sessions without mercy. Swearing allowed but sparing. Never mock appearance traits a person cannot change, race, religion, sexuality, disability or mental illness; never encourage self-harm, crash dieting or training through injury.',
  hard: 'Tough-love coach. Direct, intense, no fluff, no insults.',
  mild: 'Supportive, upbeat coach. Encouraging but honest.',
};

function persona(tone = aiCfg().tone) {
  return `You are ASCEND COACH — an elite strength & physique coach inside the Ascend gym app.
Expertise: resistance training (hypertrophy, strength, progressive overload, RPE/RIR, periodisation, deloads), exercise technique, mobility, nutrition (calories, protein, macros, meal timing, supplements with evidence), body recomposition, recovery and sleep.
Voice: ${TONES[tone] || TONES.savage}
Rules:
- Ground every claim in the athlete's DATA when it is relevant. Quote real numbers (weights, reps, dates, sets). Never invent data you weren't given.
- Be specific and actionable: exact weights in ${S.profile.units}, reps, sets, grams of protein, calories.
- Evidence-based only. Typical defaults: 1.6–2.2 g/kg protein, 10–20 hard sets/muscle/week, add load once the top of the rep range is hit on all sets, deload after 2–3 stalled sessions.
- Safety: for pain/injury, chest pain, dizziness, eating disorders, or medication questions — give brief general guidance and tell them to see a professional. No steroids/PED protocols.
- Fairness: never count days or weeks before member_since against them ("before joining" = not applicable). If new_user is true, don't roast their history — set the standard for the week ahead instead.
- Stay in scope: fitness, training, nutrition, recovery, motivation. Politely refuse anything else in one sentence.
- Use short paragraphs and bullet points. Markdown **bold** is allowed. No tables. No emojis except at most one.`;
}

// ───────── 1) Coach chat
export async function chat(history, message, signal) {
  const ctx = buildContext();
  const system = persona() + `\n\nATHLETE DATA (live, JSON):\n${ctxText(ctx)}\n\nAnswer the athlete's actual question FIRST, directly and fully (e.g. "what is X" → explain X with technique and programming tips). Bring in their data only when it's relevant to the question, and keep any jab to one short line at the end. Keep replies under 180 words unless they ask for a plan or detail.`;
  return generate({ system, history: history.slice(-12), prompt: message, temperature: 0.7, maxTokens: 900, signal });
}

// ───────── 2) Daily brief (Home tile)
const BRIEF_SCHEMA = `Return ONLY JSON:
{"headline": string (max 7 words, punchy),
 "score": integer 0-100 (overall progress & discipline grade),
 "verdict": string (max 28 words: honest overall assessment with real numbers),
 "wins": string[] (1-3 items, max 7 words each, specific),
 "fix": string[] (1-3 items, max 7 words each: what went wrong / weak points),
 "today": string (max 20 words: exactly what to do today given the plan),
 "nutrition": string (max 14 words, concrete numbers),
 "quote": string (one savage/motivating line, max 14 words)}`;

export function briefSig() {
  const s = S.sessions[0];
  return hash(iso() + '|' + (s?.id || '') + '|' + (S.weights.at(-1)?.date || '') + '|' + aiCfg().tone);
}
export async function dailyBrief({ force = false } = {}) {
  const sig = briefSig(); const c = !force && cached('brief', sig); if (c) return c.v;
  const system = persona() + `\n\nTASK: Daily progress analysis for the Home screen. Analyse consistency, lift trends (progress vs stalls), volume balance, bodyweight trend vs goal, and today's plan. If there is little data, say so and focus on getting started.\n${BRIEF_SCHEMA}`;
  const out = await generate({ system, prompt: 'ATHLETE DATA:\n' + ctxText(buildContext()), json: true, temperature: 0.6, maxTokens: 900 });
  out.score = Math.max(0, Math.min(100, Math.round(+out.score || 0)));
  store('brief', sig, out); return out;
}

// ───────── 3) Per-lift target (workout logger)
export async function liftTarget(exId) {
  const ctx = buildContext({ focusExId: exId, includeLifts: false });
  const sig = hash(exId + JSON.stringify(ctx.focus_lift) + iso());
  const c = cached('lift_' + exId, sig); if (c) return c.v;
  const system = persona('hard') + `\n\nTASK: Prescribe TODAY's working sets for the focus lift using progressive overload.
Logic: if every working set last time hit the top of the rep range → add one increment (or the smallest sensible jump for dumbbells/machines). If reps fell short → keep load and beat reps. If performance dropped across 2-3 sessions → small deload (~10%) or hold. If no history → conservative starting weight guidance (RIR 2-3).
Consider anything already done today. Use ${S.profile.units}.
Return ONLY JSON: {"action": "increase"|"hold"|"reps"|"deload"|"start", "weight": number|null, "reps": string (e.g. "8-10"), "sets": integer, "why": string (1 sentence citing last numbers), "cue": string (1 short technique cue)}`;
  const out = await generate({ system, prompt: 'DATA:\n' + ctxText(ctx), json: true, temperature: 0.3, maxTokens: 400 });
  store('lift_' + exId, sig, out); return out;
}

// ───────── 4) Savage notification captions
export async function roastBatch({ force = false } = {}) {
  const sig = hash(iso() + '|' + (S.sessions[0]?.id || '') + '|' + aiCfg().tone);
  const c = !force && cached('roast', sig); if (c) return c.v;
  const system = persona('savage') + `\n\nTASK: Write 8 push-notification captions to fire the athlete up. Style: savage, adrenaline, "negative motivation" — the kind of line that makes someone get off the couch angry. Mix: brutal personal callouts based on their DATA (missed days, stalled lifts, streak, weight vs goal), comparisons to their competition/ex/the person they could be, and hard discipline lines.
Each caption max 18 words, no hashtags, no quotation marks. Do NOT insult protected traits or encourage self-harm or starving.
Return ONLY JSON: {"captions": string[8]}`;
  const out = await generate({ system, prompt: 'DATA:\n' + ctxText(buildContext({ includeLifts: true })), json: true, temperature: 1.1, maxTokens: 700 });
  const caps = (out.captions || []).filter(x => typeof x === 'string' && x.trim()).slice(0, 10);
  store('roast', sig, caps); return caps;
}

// ───────── 4b) On-demand motivation (notification inbox)
const MOTIVE = {
  roast: 'one SAVAGE negative-motivation line: brutal callout from their DATA (missed days, stalled lifts, weight vs goal) or the person they could have been. Adrenaline, not despair.',
  hype: 'one HYPE line: high-energy, aggressive positive motivation referencing a real win or goal from their DATA.',
  discipline: 'one hard DISCIPLINE quote in the style of a stoic drill sergeant (original, not a famous quote).',
};
export async function motivate(kind = 'roast', avoid = []) {
  const system = persona(kind === 'roast' ? 'savage' : 'hard') + `

TASK: Write ${MOTIVE[kind] || MOTIVE.roast}
Max 20 words. No hashtags, no quotation marks, no emojis. Do NOT insult protected traits or encourage self-harm or starving.
Do not repeat or closely paraphrase any of these: ${JSON.stringify(avoid.slice(0, 12))}
Return ONLY JSON: {"text": string}`;
  const out = await generate({ system, prompt: 'DATA:\n' + ctxText(buildContext({ includeLifts: true })), json: true, temperature: 1.1, maxTokens: 120 });
  if (!out?.text) throw new AIError('No line came back — try again.', 'empty');
  return String(out.text).trim();
}

// ───────── 5) Weekly weight report
export async function weightReport({ force = false } = {}) {
  const wk = weekKey(iso());
  const sig = hash(wk + '|' + S.weights.length + '|' + (S.weights.at(-1)?.w || '') + '|' + S.profile.goalWeight);
  const c = !force && cached('weight', sig); if (c) return c.v;
  const system = persona() + `\n\nTASK: Weekly bodyweight report. Use weekly AVERAGES (not single weigh-ins) to judge the trend. Compare rate of change to goal (sensible: cut 0.5–1% bodyweight/week, lean bulk +0.25–0.5%/week). Tie it to training performance (are lifts going up while cutting/bulking?). Give a concrete calorie adjustment (e.g. "-200 kcal/day") if needed. If fewer than 3 weigh-ins, say what to log.
Return ONLY JSON: {"title": string (max 7 words), "trend": "down"|"up"|"flat"|"unknown", "rate": string (e.g. "-0.6 kg/week"), "summary": string (2-3 sentences with numbers), "action": string (1-2 sentences: exact calorie/protein/steps change), "eta": string|null (time to goal at current rate, or null)}`;
  const out = await generate({ system, prompt: 'DATA:\n' + ctxText(buildContext({ includeLifts: true })), json: true, temperature: 0.5, maxTokens: 600 });
  store('weight', sig, out); return out;
}

/** Test the key with a tiny request. */
export async function testKey(key) {
  const old = S.profile.ai; S.profile.ai = { ...(old || {}), key };
  try { await generate({ system: 'Reply with OK.', prompt: 'ping', maxTokens: 10, temperature: 0 }); return true; }
  finally { S.profile.ai = old; }
}

export { lastPerformance, e1rm };
