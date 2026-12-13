// Storage + auth adapter. Firebase (Auth + Firestore) when configured, otherwise localStorage.
import { firebaseConfig } from './firebase-config.js';
import { uid as makeId } from './util.js';

const CDN = 'https://www.gstatic.com/firebasejs/10.12.2/';
let A, F, auth, fdb;
export let mode = 'local';
export const isCloud = () => mode === 'firebase';
const configured = () => !!(firebaseConfig?.apiKey && !/YOUR_/.test(firebaseConfig.apiKey));

export async function init() {
  if (!configured()) return mode;
  try {
    const [appM, authM, fsM] = await Promise.all([
      import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js'),
    ]);
    A = authM; F = fsM;
    const app = appM.initializeApp(firebaseConfig);
    auth = A.getAuth(app);
    try {
      fdb = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    } catch { fdb = F.getFirestore(app); }
    mode = 'firebase';
  } catch (e) {
    console.warn('Firebase unavailable — falling back to device storage', e);
    mode = 'local';
  }
  return mode;
}

// ───────── local helpers
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};
async function hash(s) {
  if (!crypto?.subtle) return 'plain:' + s;
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ascend:' + s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

const ERR = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'No account with that email.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/invalid-email': 'That email address looks invalid.',
  'auth/missing-password': 'Enter your password.',
  'auth/network-request-failed': 'Network error — check your connection.',
  'auth/too-many-requests': 'Too many attempts. Try again in a minute.',
  'auth/popup-closed-by-user': 'Sign-in popup was closed.',
  'auth/unauthorized-domain': 'DOMAIN', // filled in by errMsg with the actual hostname
  'auth/operation-not-allowed': 'This sign-in method is disabled in the Firebase console.',
  'auth/configuration-not-found': 'Sign-in is not set up yet. In Firebase → Authentication, click "Get started" and enable Email/Password.',
};
export const errMsg = e => e?.code === 'auth/unauthorized-domain'
  ? `"${location.hostname}" is not authorised for sign-in. Add it in Firebase → Authentication → Settings → Authorized domains.`
  : ERR[e?.code] || e?.message || String(e);

let pendingName = null; // name typed at sign-up, used before Firebase finishes saving displayName
const mapUser = u => u && { uid: u.uid, email: u.email || '', name: u.displayName || pendingName || (u.email || 'Athlete').split('@')[0] };

// ───────── auth
let localCb = null;
function localCurrent() {
  const cur = LS.get('ascend_current', null);
  const a = cur && Object.values(LS.get('ascend_accounts', {})).find(x => x.uid === cur);
  return a ? { uid: a.uid, email: a.email, name: a.name } : null;
}
export function onAuth(cb) {
  if (isCloud()) return A.onAuthStateChanged(auth, u => cb(mapUser(u)));
  localCb = cb;
  cb(localCurrent());
}
export async function signUp(name, email, pass) {
  email = email.trim().toLowerCase();
  if (!name.trim()) throw new Error('Enter your name.');
  if (pass.length < 6) throw new Error('Password must be at least 6 characters.');
  if (isCloud()) {
    pendingName = name.trim();
    const c = await A.createUserWithEmailAndPassword(auth, email, pass);
    await A.updateProfile(c.user, { displayName: name.trim() });
    return;
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('That email address looks invalid.');
  const accts = LS.get('ascend_accounts', {});
  if (accts[email]) throw new Error('An account with this email already exists on this device.');
  accts[email] = { uid: 'local_' + makeId(), email, name: name.trim(), hash: await hash(pass) };
  LS.set('ascend_accounts', accts);
  LS.set('ascend_current', accts[email].uid);
  localCb?.(localCurrent());
}
export async function signIn(email, pass) {
  email = email.trim().toLowerCase();
  if (isCloud()) { await A.signInWithEmailAndPassword(auth, email, pass); return; }
  const a = LS.get('ascend_accounts', {})[email];
  if (!a || a.hash !== await hash(pass)) throw new Error('Wrong email or password.');
  LS.set('ascend_current', a.uid);
  localCb?.(localCurrent());
}
export async function signInGoogle() {
  if (!isCloud()) throw new Error('Google sign-in needs Firebase configured.');
  const p = new A.GoogleAuthProvider();
  try { await A.signInWithPopup(auth, p); }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) await A.signInWithRedirect(auth, p);
    else throw e;
  }
}
export async function resetPassword(email) {
  if (!isCloud()) throw new Error('Password reset needs Firebase. In device mode, create a new account.');
  await A.sendPasswordResetEmail(auth, email.trim());
}
export async function signOut() {
  if (isCloud()) return A.signOut(auth);
  localStorage.removeItem('ascend_current');
  localCb?.(null);
}

// ───────── data
const localKey = u => 'ascend_data_' + u;
function localMut(u, fn) { const d = LS.get(localKey(u), { profile: null, sessions: {}, weights: {} }); fn(d); LS.set(localKey(u), d); }
const userRef = u => F.doc(fdb, 'users', u);

export async function loadAll(u) {
  if (isCloud()) {
    const ref = userRef(u);
    const [p, ss, ws] = await Promise.all([F.getDoc(ref), F.getDocs(F.collection(ref, 'sessions')), F.getDocs(F.collection(ref, 'weights'))]);
    return { profile: p.exists() ? p.data() : null, sessions: ss.docs.map(d => d.data()), weights: ws.docs.map(d => d.data()) };
  }
  const d = LS.get(localKey(u), { profile: null, sessions: {}, weights: {} });
  return { profile: d.profile, sessions: Object.values(d.sessions || {}), weights: Object.values(d.weights || {}) };
}
export async function saveProfile(u, profile) {
  if (isCloud()) return F.setDoc(userRef(u), profile);
  localMut(u, d => { d.profile = profile; });
}
export async function saveSession(u, s) {
  if (isCloud()) return F.setDoc(F.doc(fdb, 'users', u, 'sessions', s.id), s);
  localMut(u, d => { d.sessions[s.id] = s; });
}
export async function deleteSession(u, id) {
  if (isCloud()) return F.deleteDoc(F.doc(fdb, 'users', u, 'sessions', id));
  localMut(u, d => { delete d.sessions[id]; });
}
export async function saveWeight(u, w) {
  if (isCloud()) return F.setDoc(F.doc(fdb, 'users', u, 'weights', w.date), w);
  localMut(u, d => { d.weights[w.date] = w; });
}
export async function deleteWeight(u, date) {
  if (isCloud()) return F.deleteDoc(F.doc(fdb, 'users', u, 'weights', date));
  localMut(u, d => { delete d.weights[date]; });
}
/** Bulk write used by JSON import. */
export async function importAll(u, { profile, sessions = [], weights = [] }) {
  if (!isCloud()) {
    localMut(u, d => {
      if (profile) d.profile = profile;
      sessions.forEach(s => { d.sessions[s.id] = s; });
      weights.forEach(w => { d.weights[w.date] = w; });
    });
    return;
  }
  const ops = [];
  if (profile) ops.push(b => b.set(userRef(u), profile));
  sessions.forEach(s => ops.push(b => b.set(F.doc(fdb, 'users', u, 'sessions', s.id), s)));
  weights.forEach(w => ops.push(b => b.set(F.doc(fdb, 'users', u, 'weights', w.date), w)));
  for (let i = 0; i < ops.length; i += 450) {
    const b = F.writeBatch(fdb);
    ops.slice(i, i + 450).forEach(op => op(b));
    await b.commit();
  }
}

// ───────── progress photos
// Cloud: users/{uid}/photos/{id} (meta + thumb) and users/{uid}/photoData/{id} (full image) —
// split so the gallery loads tiny thumbs only. Local: IndexedDB (localStorage is too small for images).
let idbP = null;
function idb() {
  if (!idbP) idbP = new Promise((res, rej) => {
    const r = indexedDB.open('ascend', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('photos', { keyPath: 'key' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return idbP;
}
async function idbDo(mode, fn) {
  const d = await idb();
  return new Promise((res, rej) => {
    const tx = d.transaction('photos', mode), st = tx.objectStore('photos'); let out;
    const q = fn(st); if (q) q.onsuccess = () => { out = q.result; };
    tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error);
  });
}

/** List photo metadata (with thumb), newest first. */
export async function listPhotos(u) {
  if (isCloud()) {
    const s = await F.getDocs(F.collection(fdb, 'users', u, 'photos'));
    return s.docs.map(d => d.data()).sort((a, b) => (b.date + b.t).localeCompare(a.date + a.t));
  }
  const all = await idbDo('readonly', st => st.getAll()) || [];
  return all.filter(x => x.uid === u).map(({ key, uid, full, ...m }) => m).sort((a, b) => (b.date + b.t).localeCompare(a.date + a.t));
}
/** Full-resolution data URL for one photo. */
export async function getPhotoFull(u, id) {
  if (isCloud()) { const s = await F.getDoc(F.doc(fdb, 'users', u, 'photoData', id)); return s.exists() ? s.data().full : null; }
  const r = await idbDo('readonly', st => st.get(u + ':' + id)); return r?.full || null;
}
export async function savePhoto(u, meta, full) {
  if (isCloud()) {
    const b = F.writeBatch(fdb);
    b.set(F.doc(fdb, 'users', u, 'photoData', meta.id), { full });
    b.set(F.doc(fdb, 'users', u, 'photos', meta.id), meta);
    return b.commit();
  }
  return idbDo('readwrite', st => st.put({ ...meta, full, uid: u, key: u + ':' + meta.id }));
}
export async function updatePhoto(u, meta) {
  if (isCloud()) return F.setDoc(F.doc(fdb, 'users', u, 'photos', meta.id), meta);
  const full = await getPhotoFull(u, meta.id);
  return idbDo('readwrite', st => st.put({ ...meta, full, uid: u, key: u + ':' + meta.id }));
}
export async function deletePhoto(u, id) {
  if (isCloud()) {
    const b = F.writeBatch(fdb);
    b.delete(F.doc(fdb, 'users', u, 'photos', id)); b.delete(F.doc(fdb, 'users', u, 'photoData', id));
    return b.commit();
  }
  return idbDo('readwrite', st => st.delete(u + ':' + id));
}
