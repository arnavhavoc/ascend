import * as db from './db.js';
import { S, loadUser, clearUser } from './store.js';
import { route, render, setNavRenderer, go } from './router.js';
import { ic } from './icons.js';
import { toast, keepAwake } from './ui.js';
import { authView } from './views/auth.js';
import { homeView } from './views/home.js';
import { planView } from './views/plan.js';
import { workoutView, startWorkout } from './views/workout.js';
import { progressView, historyView, sessionView } from './views/progress.js';
import { profileView, libraryView } from './views/profile.js';
import { exercisePage } from './views/exercise.js';
import { programsView } from './views/programs.js';
import { scheduleView } from './views/schedule.js';
import { mobilityView } from './views/mobility.js';
import { photosView, resetPhotoCache } from './views/photos.js';
import { coachView, startRoasts, stopRoasts } from './views/coach.js';
import { inboxView } from './views/inbox.js';

const app = document.getElementById('app');
const nav = document.getElementById('nav');

// Bottom nav mirrors the mockup: Home · Workout · (Progress FAB) · Schedule · Profile
route('home', homeView, { tab: 'home' });
route('programs', programsView, { tab: 'programs' });
route('plan', planView, { tab: 'programs' });
route('mobility', mobilityView, { tab: 'programs' });
route('schedule', scheduleView, { tab: 'schedule' });
route('workout', workoutView, { noNav: true });
route('progress', progressView, { tab: 'progress' });
route('history', historyView, { tab: 'progress' });
route('photos', photosView, { tab: 'progress' });
route('session', sessionView, { tab: 'progress' });
route('profile', profileView, { tab: 'profile' });
route('library', libraryView, { tab: 'profile' });
route('exercise', exercisePage, { tab: '' });
route('coach', coachView, { tab: 'home' });
route('inbox', inboxView, { tab: 'home' });

setNavRenderer(tab => {
  if (!tab && tab !== '') { nav.classList.add('hidden'); return; }
  nav.classList.remove('hidden');
  const L = (t, icon, label) => `<a href="#/${t}" class="${tab === t ? 'on' : ''}">${ic(icon)}<span>${label}</span></a>`;
  nav.innerHTML = `${L('home', 'home', 'Home')}${L('programs', 'dumbbell', 'Workout')}
    <div class="fab-slot"><button class="fab ${S.active ? 'live' : ''}" data-fab aria-label="${S.active ? 'Resume workout' : 'Progress'}">${ic(S.active ? 'dumbbell' : 'flame')}</button><span style="${tab === 'progress' ? 'color:var(--acc)' : ''}">${S.active ? 'Live' : 'Progress'}</span></div>
    ${L('schedule', 'calendar', 'Schedule')}${L('profile', 'user', 'Profile')}`;
});
nav.addEventListener('click', e => {
  if (!e.target.closest('[data-fab]')) return;
  go(S.active ? '#/workout' : '#/progress');
});

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.active && location.hash.startsWith('#/workout')) keepAwake(true); });

// Firebase authorises "localhost" but not "127.0.0.1" — switch so local testing (e.g. Live Server) just works.
if (location.hostname === '127.0.0.1') location.replace(location.href.replace('//127.0.0.1', '//localhost'));

(async function boot() {
  await db.init();
  let first = true;
  db.onAuth(async user => {
    if (!user) {
      clearUser(); resetPhotoCache(); stopRoasts(); nav.classList.add('hidden'); app.className = 'no-nav';
      authView(app); first = false; return;
    }
    if (S.user?.uid === user.uid) return;
    app.innerHTML = `<div class="splash"><div class="logo-mark pulse">${ic('dumbbell')}</div></div>`;
    try { await loadUser(user); }
    catch (e) { console.error(e); app.innerHTML = `<div class="empty"><p>Could not load your data.</p><p class="small dim">${e.message}</p><button class="btn primary" onclick="location.reload()">Retry</button></div>`; return; }
    if (!location.hash || location.hash === '#/' || location.hash === '#') history.replaceState(null, '', S.active ? '#/workout' : '#/home');
    render();
    startRoasts();
    if (!first && !S.sessions.length) toast(`Welcome, ${S.profile.name}! Your routine is ready 💪`, 3000);
    first = false;
  });
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => { }));
}
