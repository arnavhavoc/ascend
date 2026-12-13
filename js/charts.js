// Tiny dependency-free SVG charts: single-series line & bar, with hover/touch tooltips.
// Mark specs: 2px line, 8px markers w/ 2px surface ring, 4px rounded bar tops, 2px bar gaps, recessive grid.
import { esc, fmtNum } from './util.js';

const ACC = '#c6e421', GRID = '#2a2829', SURF = '#1a1819';

function niceTicks(min, max, n = 4) {
  if (min === max) { const p = Math.abs(min) * 0.1 || 1; min -= p; max += p; }
  const raw = (max - min) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
  for (let v = lo; v <= hi + step / 2; v += step) t.push(+v.toFixed(6));
  return t;
}
const short = v => Math.abs(v) >= 10000 ? fmtNum(v / 1000, 0) + 'k' : Math.abs(v) >= 1000 ? fmtNum(v / 1000, 1) + 'k' : fmtNum(v, 1);

function attachHover(el, svg, pts, show, hide) {
  const tt = document.createElement('div'); tt.className = 'tt'; el.appendChild(tt);
  const move = ev => {
    const r = svg.getBoundingClientRect(), e = ev.touches?.[0] || ev;
    const sx = (e.clientX - r.left) * (svg.viewBox.baseVal.width / r.width);
    let best = 0, bd = Infinity;
    pts.forEach((p, i) => { const d = Math.abs(p.x - sx); if (d < bd) { bd = d; best = i; } });
    const p = pts[best];
    tt.innerHTML = show(best);
    tt.classList.add('show');
    const px = p.x * r.width / svg.viewBox.baseVal.width;
    tt.style.left = Math.min(Math.max(px, 50), r.width - 50) + 'px';
    tt.style.top = Math.max(0, p.y * r.height / svg.viewBox.baseVal.height - 52) + 'px';
  };
  const leave = () => { tt.classList.remove('show'); hide(); };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', leave);
  svg.addEventListener('touchend', () => setTimeout(leave, 1600));
}

/** data: [{ label: string (tooltip), x: string (axis), y: number }] */
export function lineChart(el, data, { unit = '', height = 170, fmt = v => fmtNum(v, 1) } = {}) {
  el.innerHTML = '';
  if (!data.length) { el.innerHTML = '<div class="chart-empty">No data yet — log a few sessions to see the trend.</div>'; return; }
  const W = Math.max(280, el.clientWidth || 320), H = height, L = 38, R = 14, T = 16, B = 22;
  const ys = data.map(d => d.y), ticks = niceTicks(Math.min(...ys), Math.max(...ys));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const X = i => data.length === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / (data.length - 1);
  const Y = v => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  const pts = data.map((d, i) => ({ x: X(i), y: Y(d.y) }));
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
  const area = `${line}L${pts.at(-1).x},${H - B}L${pts[0].x},${H - B}Z`;
  const step = Math.ceil(data.length / 5);
  const xl = data.map((d, i) => (i % step === 0 || i === data.length - 1) && (i === data.length - 1 || data.length - 1 - i >= step * .6)
    ? `<text x="${X(i)}" y="${H - 5}" text-anchor="middle">${esc(d.x)}</text>` : '').join('');
  const gid = 'g' + Math.random().toString(36).slice(2, 7), last = pts.at(-1);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend chart">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ACC}" stop-opacity=".22"/><stop offset="1" stop-color="${ACC}" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${GRID}" stroke-width="1"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${short(t)}</text>`).join('')}
    ${data.length > 1 ? `<path d="${area}" fill="url(#${gid})"/><path d="${line}" fill="none" stroke="${ACC}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    <circle cx="${last.x}" cy="${last.y}" r="5" fill="${ACC}" stroke="${SURF}" stroke-width="2"/>
    <text class="lbl-v" x="${Math.min(last.x, W - R - 2)}" y="${last.y - 10}" text-anchor="end">${esc(fmt(data.at(-1).y))}</text>
    <line class="xh" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="#6e6c6d" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
    <circle class="hm" r="5" fill="${ACC}" stroke="${SURF}" stroke-width="2" opacity="0"/>
    ${xl}
    <rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>
  </svg>`;
  const svg = el.querySelector('svg'), xh = svg.querySelector('.xh'), hm = svg.querySelector('.hm');
  attachHover(el, svg, pts, i => {
    xh.setAttribute('x1', pts[i].x); xh.setAttribute('x2', pts[i].x); xh.setAttribute('opacity', 1);
    hm.setAttribute('cx', pts[i].x); hm.setAttribute('cy', pts[i].y); hm.setAttribute('opacity', 1);
    return `<b>${esc(fmt(data[i].y))} ${esc(unit)}</b>${esc(data[i].label)}`;
  }, () => { xh.setAttribute('opacity', 0); hm.setAttribute('opacity', 0); });
}

/** data: [{ label, x, y, hi? }] */
export function barChart(el, data, { unit = '', height = 160, fmt = v => fmtNum(v, 0) } = {}) {
  el.innerHTML = '';
  if (!data.some(d => d.y > 0)) { el.innerHTML = '<div class="chart-empty">No volume logged in this range yet.</div>'; return; }
  const W = Math.max(280, el.clientWidth || 320), H = height, L = 38, R = 6, T = 18, B = 22;
  const ticks = niceTicks(0, Math.max(...data.map(d => d.y)), 3), y1 = ticks.at(-1);
  const slot = (W - L - R) / data.length, bw = Math.max(4, Math.min(28, slot - 2));
  const Y = v => T + (1 - v / y1) * (H - T - B), base = H - B;
  const pts = data.map((d, i) => ({ x: L + slot * i + slot / 2, y: Y(d.y) }));
  const bar = (x, y) => {
    const h = base - y, r = Math.min(4, h, bw / 2), l = x - bw / 2;
    return h <= 0 ? '' : `M${l},${base}V${y + r}Q${l},${y} ${l + r},${y}H${l + bw - r}Q${l + bw},${y} ${l + bw},${y + r}V${base}Z`;
  };
  const step = Math.ceil(data.length / 6);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">
    ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${GRID}"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${short(t)}</text>`).join('')}
    ${data.map((d, i) => `<path class="b" data-i="${i}" d="${bar(pts[i].x, pts[i].y)}" fill="${ACC}" opacity="${d.hi === false ? .45 : 1}"/>`).join('')}
    ${data.map((d, i) => (data.length - 1 - i) % step === 0 ? `<text x="${pts[i].x}" y="${H - 5}" text-anchor="middle">${esc(d.x)}</text>` : '').join('')}
    ${data.at(-1).y > 0 ? `<text class="lbl-v" x="${pts.at(-1).x}" y="${pts.at(-1).y - 6}" text-anchor="end">${short(data.at(-1).y)}</text>` : ''}
    <rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>
  </svg>`;
  const svg = el.querySelector('svg'), bars = svg.querySelectorAll('.b');
  attachHover(el, svg, pts, i => {
    bars.forEach((b, j) => b.setAttribute('opacity', j === i ? 1 : .35));
    return `<b>${esc(fmt(data[i].y))} ${esc(unit)}</b>${esc(data[i].label)}`;
  }, () => bars.forEach((b, j) => b.setAttribute('opacity', data[j].hi === false ? .45 : 1)));
}
