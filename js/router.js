// Hash router: #/name/arg. Views: fn(el, arg) → optional cleanup fn.
import { closeAllSheets } from './ui.js';

const routes = {};
let cleanup = null, lastPath = null, renderNav = () => { };
export const route = (name, fn, meta = {}) => { routes[name] = { fn, meta }; };
export const setNavRenderer = fn => { renderNav = fn; };
export const currentPath = () => (location.hash || '#/home').slice(2);

export function go(hash, { replace = false } = {}) {
  if (location.hash === hash) return render();
  if (replace) { history.replaceState(null, '', hash); render(); }
  else location.hash = hash;
}
let depth = 0; // in-app navigations since load, so "back" never leaves the app
window.addEventListener('hashchange', () => { depth++; });
export const back = (fallback = '#/home') => { if (depth > 0) { depth -= 2; history.back(); } else go(fallback, { replace: true }); };
export const refresh = () => render(true);

export function render(keepScroll = false) {
  const path = currentPath();
  const [name, ...rest] = path.split('/');
  const r = routes[name] || routes.home;
  const el = document.getElementById('app');
  const y = window.scrollY;
  if (cleanup) { try { cleanup(); } catch { } cleanup = null; }
  if (path !== lastPath) closeAllSheets();
  el.className = r.meta.noNav ? 'no-nav' : '';
  cleanup = r.fn(el, rest.map(decodeURIComponent).join('/')) || null;
  renderNav(r.meta.noNav ? null : (r.meta.tab || name));
  if (keepScroll || path === lastPath) window.scrollTo(0, y); else window.scrollTo(0, 0);
  lastPath = path;
}
window.addEventListener('hashchange', () => render());
