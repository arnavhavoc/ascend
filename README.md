# Ascend — Gym routine & progress tracker

**Live app:** https://arnavhavoc.github.io/ascend/

A mobile-first web app (installable PWA) for following your weekly routine at the gym, logging every set, and tracking progress. Plain HTML/CSS/JS with no build step, so it deploys straight to GitHub Pages.

## Features

- **Accounts.** Email + password sign-up and sign-in, Google sign-in, and password reset (Firebase). Every user has their own private data.
- **Your routine is preloaded.** It's a 5-day split: Push, Pull, Legs, Rest, Upper, Lower, Rest. Supersets and notes are included.
- **Live workout logger:**
  - Each set shows **what you did last time**. Tap "Previous" to copy it.
  - **Progressive-overload hints.** For example: "You hit 10+ reps on every set, so try 32.5 kg." One tap applies it.
  - A rest timer starts automatically when you tick a set, with a ring, sound, vibration, and ±15 s buttons.
  - Set types: normal, **warm-up** (left out of volume), and **drop set**.
  - Supersets: you're guided to the next exercise before rest starts.
  - Swap, add, remove, or reorder exercises mid-workout, and edit reps and rest. Afterwards you're asked whether to *save the changes to your plan*.
  - Your workout survives reloads and closed tabs, and the screen stays awake.
  - A summary at the end shows duration, sets, volume, and **new PRs** 🎉.
- **Plan editor.** Edit any day: rename it, mark it as rest, add exercises, set sets, reps, and rest, reorder, add supersets and notes. You can also copy or swap days, or reset to the default routine.
- **Exercise guides.** Every exercise has animated demo images, step-by-step instructions, key cues, and your PRs with a 1RM chart. You can search **800+ more exercises** online or create custom ones.
- **Progress:**
  - Body-weight log, with optional body fat and waist, a goal weight, and a trend chart.
  - Strength chart per exercise (estimated 1RM).
  - Weekly volume chart.
  - Sets per muscle group (last 7 days), compared against a 10–20 set target.
  - Time ranges: 1M, 3M, 6M, 1Y, or all.
- **Photos.** Profile picture, plus progress photos with front/side/back tags, a timeline, a full-screen viewer and a before/after compare slider. Photos are compressed in the browser and stored privately in Firestore. This stays on the free plan; Firebase Storage would need the paid Blaze plan.
- **AI coach (Google Gemini, free key).** Everything uses your real training data:
  - **Daily Brief** bento grid on Home: a 0–100 score, a verdict, wins, what to fix, today's job, a nutrition tip and a quote.
  - A futuristic **chat coach** with an animated orb, starter cards, voice input, and copy/share/regenerate. It handles workouts, diet, muscles and recovery, and knows your logs, PRs, stalls and bodyweight.
  - An **AI target** button on every lift. It suggests weight × reps for today from your last sessions, and one tap applies it.
  - A **weekly weight report** on Progress, covering the trend, rate per week, the action to take, and an estimated time to reach your goal.
  - **Bell inbox.** Every notification is saved here, plus **Roast me / Hype me / Discipline** buttons for an instant line. Workout history moved to the rewind icon next to it.
  - **Savage roast notifications** (tone can be mild, hard or savage). They appear as an in-app banner, or a system notification if the app is in the background. With no push server, they only fire while the app is open or recently backgrounded.
  - To set it up, go to **Profile → AI coach**, paste a key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey), then tap **Save & test**. The key is saved only in your private account data. It is never in the code, and it's removed from JSON backups.
- **History.** A calendar plus a list. Open any workout to view, edit, or delete it, or change its date.
- **Tools.** Plate calculator, 1RM and % calculator, a stand-alone timer, kg/lb units, and JSON backup/restore and CSV export.
- **Works offline.** Installs to your home screen like an app.

## 1. Run it locally

ES modules need a web server, so double-clicking `index.html` won't work. From this folder, run one of these:

```bash
npx serve .            # or
python -m http.server 8080
```

Then open the URL it prints. Until Firebase is set up, the app runs in **device-only mode**: accounts and data are saved in that browser's localStorage.

## 2. Set up Firebase (free, about 5 minutes)

1. Go to https://console.firebase.google.com, choose **Add project**, and give it a name. You can turn off Analytics.
2. **Build → Authentication → Get started.** Enable **Email/Password**. Optionally enable **Google** too.
3. **Build → Firestore Database → Create database.** Choose **Production mode** and pick a location near you.
4. **Firestore → Rules.** Paste the contents of [`firestore.rules`](firestore.rules) and click **Publish**. This lets each user see only their own data.
5. **Project settings (⚙) → Your apps → Web (`</>`).** Register an app. You don't need Hosting. Copy the `firebaseConfig` object.
6. Paste it into [`js/firebase-config.js`](js/firebase-config.js).
7. **Authentication → Settings → Authorized domains.** Add `arnavhavoc.github.io`. `localhost` is already there.

The Firebase web config is **not secret**. It's meant to be public, and `firestore.rules` is what protects the data. The free Spark plan easily covers a group of gym friends: 50k reads and 20k writes per day.

## 3. Deploy to GitHub Pages

```bash
git init && git add . && git commit -m "Ascend"
git branch -M main
git remote add origin https://github.com/arnavhavoc/ascend.git
git push -u origin main
```

On GitHub, go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**, then pick **main** and **/ (root)**. After about a minute the app is live at `https://arnavhavoc.github.io/ascend/`.

On your phone, open the link. On iOS use Safari's **Share → Add to Home Screen**; on Android use Chrome's **⋮ → Install app**.

## Updating

- **Change the default routine for new accounts:** edit `js/routine.js`. Existing users can edit theirs in the Plan tab.
- **Regenerate the built-in exercise library:** download [free-exercise-db `exercises.json`](https://github.com/yuhonas/free-exercise-db/blob/main/dist/exercises.json), then run `node tools/build-exercises.mjs path/to/exercises.json`.
- **After changing files:** bump `V` in `sw.js` so installed apps fetch the new version. Pages are network-first, so a normal refresh usually picks up changes anyway.

## Data model (Firestore)

```
users/{uid}                 profile: name, units, settings, routine[7], custom exercises
users/{uid}/sessions/{id}   date, name, duration, notes, exercises[{exId, sets[{w, r, type}]}], volume
users/{uid}/weights/{date}  w, bf, waist
```

## Credits

Exercise images and instructions come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), which is in the public domain (Unlicense).
