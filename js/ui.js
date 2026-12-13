import { ic } from './icons.js';
import { esc } from './util.js';

// ───────── toast
let tt;
export function toast(msg, ms = 2200) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), ms);
}

// ───────── bottom sheet
const stack = [];
/**
 * openSheet(html, { tall, onMount(el, close), onClose })
 * Elements with [data-close] close the sheet.
 */
export function openSheet(html, opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop"></div><div class="sheet ${opts.tall ? 'tall' : ''}" role="dialog" aria-modal="true"><div class="sheet-grip"></div><div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  let closed = false;
  const close = (val) => {
    if (closed) return; closed = true;
    wrap.classList.remove('open');
    stack.splice(stack.indexOf(close), 1);
    if (!stack.length) document.body.style.overflow = '';
    setTimeout(() => wrap.remove(), 250);
    opts.onClose?.(val);
  };
  stack.push(close);
  wrap.querySelector('.sheet-backdrop').onclick = () => close();
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  // swipe down to close via grip
  const sheet = wrap.querySelector('.sheet'); let y0 = null;
  sheet.querySelector('.sheet-grip').addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener('touchmove', e => { if (y0 != null) { const dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = `translate(-50%, ${dy}px)`; } }, { passive: true });
  sheet.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; sheet.style.transform = ''; y0 = null; if (dy > 90) close(); });
  requestAnimationFrame(() => wrap.classList.add('open'));
  opts.onMount?.(wrap.querySelector('.sheet-body'), close);
  return close;
}
export const closeAllSheets = () => [...stack].reverse().forEach(c => c());
window.addEventListener('popstate', () => closeAllSheets());

export function confirmSheet({ title, text = '', ok = 'Confirm', danger = false }) {
  return new Promise(res => {
    openSheet(`
      <h3>${esc(title)}</h3>${text ? `<p class="muted" style="margin:0">${esc(text)}</p>` : ''}
      <div class="sheet-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button></div>`,
    { onMount(el, close) { el.querySelector('[data-ok]').onclick = () => { res(true); close(true); }; }, onClose: v => { if (!v) res(false); } });
  });
}

/** menu([{icon, label, danger, onClick}]) */
export function menuSheet(title, items) {
  openSheet(`${title ? `<h3>${esc(title)}</h3>` : ''}<div class="menu-list">${items.map((it, i) =>
    `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${ic(it.icon || 'chevR')}<span class="grow">${esc(it.label)}</span></button>`).join('')}</div>`,
  { onMount(el, close) { el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { close(); items[+b.dataset.i].onClick(); }); } });
}

export function promptSheet({ title, label = '', value = '', type = 'text', ok = 'Save', placeholder = '' }) {
  return new Promise(res => {
    openSheet(`<h3>${esc(title)}</h3>
      <label class="field"><span>${esc(label)}</span><input class="input" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${type === 'number' ? 'inputmode="decimal" step="any"' : ''}></label>
      <div class="sheet-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>${esc(ok)}</button></div>`,
    { onMount(el, close) {
      const inp = el.querySelector('input'); setTimeout(() => inp.focus(), 250);
      const go = () => { res(inp.value); close(true); };
      el.querySelector('[data-ok]').onclick = go;
      inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    }, onClose: v => { if (!v) res(null); } });
  });
}

// thumbnail with graceful fallback
export function thumb(ex, cls = '') {
  const src = ex?.images?.[0];
  return `<div class="thumb ${cls}">${ic('dumbbell')}${src ? `<img loading="lazy" src="${esc(src)}" alt="" onerror="this.classList.add('broken')">` : ''}</div>`;
}

// ───────── sound / haptics
let actx;
export function beep(times = 3) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = i === times - 1 ? 1320 : 880; o.type = 'sine';
      const t = actx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.25);
    }
  } catch { /* ignore */ }
}
export const unlockAudio = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.(); } catch { } };
export const vibrate = p => { try { navigator.vibrate?.(p); } catch { } };

// screen wake lock during workouts
let wl = null;
export async function keepAwake(on) {
  try {
    if (on && !wl && 'wakeLock' in navigator && document.visibilityState === 'visible') { wl = await navigator.wakeLock.request('screen'); wl.addEventListener?.('release', () => { wl = null; }); }
    if (!on && wl) { await wl.release(); wl = null; }
  } catch { wl = null; }
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
