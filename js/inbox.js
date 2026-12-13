// Notification inbox (bell icon): every roast / motivation line the AI sends is kept here.
// Stored per user in localStorage (ascend_inbox_<uid>), newest first, capped at 200.
import { S } from './store.js';

const K = () => `ascend_inbox_${S.user?.uid}`;
export function notes() { try { return JSON.parse(localStorage.getItem(K())) || []; } catch { return []; } }
function save(list) { localStorage.setItem(K(), JSON.stringify(list.slice(0, 200))); updBadge(); }

export function addNote(text, kind = 'roast') {
  const n = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), text, kind, read: false };
  save([n, ...notes()]); return n;
}
export const unread = () => notes().filter(n => !n.read).length;
export const markAllRead = () => save(notes().map(n => ({ ...n, read: true })));
export const removeNote = id => save(notes().filter(n => n.id !== id));
export const clearNotes = () => save([]);

/** Refresh every bell badge currently on screen. */
export function updBadge() {
  const c = unread();
  document.querySelectorAll('[data-bellbadge]').forEach(b => { b.textContent = c > 9 ? '9+' : String(c); b.hidden = !c; });
}
