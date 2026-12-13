# Ascend: gym routine and progress tracker

Mobile-first PWA for following a weekly gym routine, logging sets, and tracking progress. Hosted on **GitHub Pages**, with **Firebase** (Auth + Firestore) as the backend.

## Hard constraints

- **No build step, no npm dependencies at runtime.** The app is plain HTML/CSS and vanilla ES modules (`<script type="module">`), and GitHub Pages serves the repo root as-is. Don't introduce bundlers, frameworks, TypeScript or JSX.
- **Firebase SDK loads from the gstatic CDN** via dynamic `import()` in `js/db.js` (pinned at 10.12.2). Don't add it as an npm package.
- **All paths must be relative** (`./`, `js/...`) because Pages serves under `/<repo>/`. Never use root-absolute URLs like `/js/app.js` in app code.
- **The app must keep working without Firebase.** When `js/firebase-config.js` still holds the `YOUR_` placeholders, `db.js` falls back to localStorage ("device-only mode"). Any new persistence goes through `db.js` and must implement both paths.
- **Mobile first.** The layout is capped at 520px. Design for one-handed phone use at the gym: large tap targets, numeric `inputmode`, and bottom sheets instead of modals.

## Architecture

```
index.html              shell: #app (views render here) + #nav (bottom tab bar)
css/app.css             all styles; design tokens in :root (dark, lime accent #c8f03c)
js/app.js               boot: db.init → onAuth → loadUser → routes; nav/FAB; SW registration
js/router.js            hash router (#/name/arg). route(name, view, {tab, noNav}); back() never leaves the app
js/db.js                storage/auth adapter — Firebase OR localStorage, same API
js/store.js             in-memory state `S` + derived queries (last performance, PRs, e1RM series, suggestions, sets/muscle)
js/ui.js                toast, openSheet/menuSheet/confirmSheet/promptSheet, thumb(), beep/vibrate, wake lock, download
js/charts.js            dependency-free SVG lineChart / barChart with hover tooltips
js/icons.js             AUTO-GENERATED Hugeicons (MIT) set: ic('name') — edit MAP in tools/build-icons.mjs
js/mobility.js          warm-up, day add-ons (push/pull/legs/upper/lower), ramp-up %s, stretches, recovery
js/util.js              dates (local ISO yyyy-mm-dd), formatting, e1rm (Epley), esc()
js/routine.js           DEFAULT_ROUTINE (index = JS weekday, 0 = Sunday)
js/exercises.js         AUTO-GENERATED library: do not hand-edit (see tools/)
js/ai.js                Gemini client + dynamic context builder + prompts (see "AI coach")
js/inbox.js             notification inbox store (bell): roasts/motivation, localStorage ascend_inbox_<uid>
js/images.js            pickImage / toJpeg (resize, EXIF-orient, compress to a size budget)
js/views/*.js           one module per screen; each view is fn(el, arg) → optional cleanup()
                        home · programs (Workout tab) · schedule · progress/history/session · profile/library
                        plan (editor) · workout (logger) · mobility (warm-up/stretch/recovery) · photos · exercise · auth
sw.js                   service worker: shell network-first, exercise images cache-first
firestore.rules         per-user access rules (users/{uid}/**)
tools/build-exercises.mjs   regenerates js/exercises.js from free-exercise-db JSON (curated IDS, NAMES, CUES)
tools/make-icons.mjs        regenerates icons/*.png with zero deps
tools/build-icons.mjs       regenerates js/icons.js from Hugeicons via the Iconify API
```

### View conventions
- Views render with template strings into `el.innerHTML` and use **event delegation** (`el.onclick`, `el.oninput`, …) with `data-*` attributes. They return a cleanup function that clears handlers and intervals.
- **Always escape user and DB text with `esc()`** before interpolating it into HTML.
- Use `refresh()` from the router to re-render the current view, and `go('#/x')` to navigate.
- Sheets: `openSheet(html, { tall, onMount(el, close), onClose })`. An element with `[data-close]` closes the sheet.

### Data model
- `users/{uid}` (profile): `name, units ('kg'|'lb'), restDefault, autoRest, sound, vibrate, increment, barWeight, goalWeight, heightCm, routine[7], custom[]`.
  - `routine[d]` = `{ name, rest, exercises: [{ k, exId, sets, repMin, repMax, rest, ss, note }] }`. `ss` is a superset letter; consecutive exercises sharing it form one superset.
- `users/{uid}/sessions/{id}`: `{ id, date, dayIdx, name, notes, startedAt, endedAt, duration, volume, exercises: [{ exId, repMin, repMax, rest, ss, note, planK, sets: [{ w, r, type: 'n'|'w'|'d', done }] }] }`. Only completed sets are saved. Warm-ups (`type 'w'`) are excluded from volume, PRs and suggestions.
- `users/{uid}/weights/{date}`: `{ date, w, bf, waist, t }`.
- `users/{uid}/photos/{id}`: progress-photo metadata `{ id, date, pose, w, note, thumb (≤40 KB data URL), t, bytes }`; full image (≤700 KB JPEG data URL) lives separately in `users/{uid}/photoData/{id}` so the gallery only downloads thumbs. Local mode stores both in **IndexedDB** (`ascend` db), never localStorage.
- `profile.avatar`: 256px square JPEG data URL (≤60 KB).
- **No Firebase Storage** — it requires the paid Blaze plan. Images are compressed client-side (`js/images.js`) and kept under Firestore's 1 MiB doc limit. Photos are not included in the JSON backup.
- **Mobility ticks** are per-day in localStorage (`ascend_mob_<uid>_<date>`), not synced.
- The **in-progress workout** (`S.active`) lives only in localStorage (`ascend_active_<uid>`), so it survives reloads and works offline. It's written to the DB only when finished.
- localStorage keys are prefixed `ascend_`. Backup JSON has `app: 'ascend'`.
- `exId` refers to free-exercise-db IDs (e.g. `Dumbbell_Bench_Press`) or `custom_<id>`. `exById()` must tolerate unknown IDs.

## Common tasks

- **Run locally:** `npx serve .` (or `python -m http.server`) from this folder. Opening `index.html` via `file://` won't work, because ES modules need HTTP.
- **Syntax check:** `for f in js/*.js js/views/*.js sw.js; do node --check "$f"; done` — note `node --check` does NOT catch duplicate `const` declarations in ES modules; also load the app in a browser and confirm `import('/js/app.js')` resolves.
- **Add or rename a built-in exercise:** edit `IDS`, `NAMES` and `CUES` in `tools/build-exercises.mjs`, then run `node tools/build-exercises.mjs <path to free-exercise-db dist/exercises.json>`.
- **Change the default routine:** edit `js/routine.js`. This only affects new accounts; existing users edit theirs in the Plan tab.
- **After any shipped change:** bump `V` in `sw.js` (`ascend-vN`) and the `?v=N` on the stylesheet link in `index.html`. If you add a new JS file, add it to the `SHELL` list there. The SW fetches same-origin files with `cache: "no-cache"` so the Pages HTTP cache (10 min) never serves stale code.
- **Adding a screen:** create `js/views/x.js`, register it in `app.js` with `route('x', view, { tab })`, and link to it via `#/x`.

## Design language

**The UI must match the reference mockups exactly** (black + lime fitness app: Home with Health-grade card, Workout program list, Schedule with date strip / Today's Focus / Today's Plan). Nav: Home · Workout · Progress (glowing lime FAB) · Schedule · Profile. Tokens in `:root` were colour-sampled from the mockups — reuse them, don't invent new ones. Photos are greyscale (`filter: grayscale(1)`). Icons: Hugeicons stroke 1.5.


Black UI (`--bg #0a0909`, cards `#1a1819`, raised `#232122`) with a single lime accent (`--acc #c6e421`, ink `#0b0d02`) and Inter font. Visual reference: modern fitness app mockups with rounded 22px cards, pill chips, a floating bottom nav with a central FAB, and lime hero cards. Charts are single-series in the accent color: 2px lines, rounded bar tops, recessive grid, and a tooltip on hover/touch. Keep new UI consistent with the tokens in `:root`. Don't add new accent colors; use `--warn` and `--danger` only for status.

## AI coach (Gemini)

- `js/ai.js` contains the Gemini REST client, the **dynamic context builder** and the prompts. `js/views/coach.js` contains the chat view (`#/coach`), the Home brief card, the Progress weight report, the per-lift target sheet, the roast banner and notifications, and the settings sheet.
- **The API key is NEVER committed.** The user pastes it in Profile → AI coach, and it's stored at `profile.ai = { key, tone: 'mild'|'hard'|'savage', notify }`. The JSON export blanks `ai.key`, and import keeps the current key. Tests inject the key at runtime only.
- **Model chain** (`MODELS`): `gemini-flash-lite-latest` (about 1–2 s), then `gemini-flash-latest` (often 40 s or more, and sometimes 503). The `2.5-*` IDs return 404 for new keys. Don't send `thinkingConfig`, because flash-lite returns 400.
- **Dynamic prompting.** Every call goes through `buildContext()`, a fresh compact JSON snapshot covering: adherence, missed days, recent sessions, per-lift e1RM trends and stall flags, sets per muscle, bodyweight weekly averages, goal, and today's plan. Each feature adds `persona(tone)` plus a task and a JSON schema (`responseMimeType: application/json`).
- **Caching.** Results are cached in localStorage as `ascend_ai_<uid>_<feature>_<sig>`, where the signature is a hash of the relevant data and the date. They re-run only when the data changes or on refresh. Chat history is stored locally in `ascend_chat_<uid>` (the last 40 messages).
- **Bell = notifications inbox (`#/inbox`).** Every roast is saved there, and so is every on-demand "Roast me / Hype me / Discipline" line (`motivate()`). Workout history sits behind the separate rewind icon (`#/history`).
- **UI.** The animated `orb()` from coach.js is the AI's visual identity. The Home brief is a `.bento` grid of `.b-tile` tiles. Keep AI text short (the word limits are in the prompt schemas).
- **Fairness rule.** `buildContext` marks weeks before `member_since` as "before joining" and sets `new_user`, so the coach doesn't roast history that doesn't exist.
- **Roasts.** The first fires about 25 s after opening, at most once every 3 h, then every 45 min while the app is open. They're skipped during a live workout. There's no true background push, because that would need a server.

## Credits / licensing

Exercise data and images come from [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense). Images are hot-linked from `raw.githubusercontent.com` and cached by the service worker.
