// Offline support: app shell = network-first (so updates land immediately), images = cache-first.
const V = 'ascend-v11';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon.svg',
  'js/app.js', 'js/db.js', 'js/store.js', 'js/router.js', 'js/ui.js', 'js/icons.js', 'js/util.js', 'js/charts.js',
  'js/routine.js', 'js/exercises.js', 'js/firebase-config.js',
  'js/mobility.js', 'js/views/mobility.js', 'js/views/programs.js', 'js/views/schedule.js', 'js/images.js', 'js/views/photos.js', 'js/ai.js', 'js/views/coach.js', 'js/inbox.js', 'js/views/inbox.js', 'js/views/auth.js', 'js/views/home.js', 'js/views/plan.js', 'js/views/workout.js', 'js/views/progress.js', 'js/views/profile.js', 'js/views/exercise.js',
];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== V + '-img').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // never touch Firebase / Google APIs (Firestore handles its own offline cache)
  if (/googleapis\.com$|firebaseio|identitytoolkit|securetoken/.test(url.hostname) && !url.hostname.startsWith('fonts')) return;
  if (url.hostname === 'raw.githubusercontent.com' && /\.(jpe?g|png|gif|webp)$/i.test(url.pathname) || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(V + '-img').then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res;
    }));
    return;
  }
  if (url.origin === location.origin || url.hostname === 'fonts.googleapis.com' || url.hostname === 'www.gstatic.com') {
    e.respondWith(fetch(req, url.origin === location.origin ? { cache: "no-cache" } : {}).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(req, cp)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  }
});
// Tapping an AI coach notification focuses the app (or opens it) on the coach screen.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.includes(self.registration.scope));
    if (c) { c.focus(); return c.navigate ? c.navigate(self.registration.scope + '#/inbox').catch(() => { }) : null; }
    return self.clients.openWindow('./#/inbox');
  }));
});
