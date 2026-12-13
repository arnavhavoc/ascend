// Renders icons/icon-192.png & icon-512.png (lime tile + dumbbell) with no dependencies.
import fs from 'node:fs';
import zlib from 'node:zlib';

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };

function render(S, maskable) {
  const k = S / 512, segs = [[160, 150, 160, 362], [352, 150, 352, 362], [96, 200, 96, 312], [416, 200, 416, 312], [160, 256, 352, 256]];
  const sc = maskable ? 0.78 : 1, off = 256 * (1 - sc);
  const dSeg = (px, py, [x1, y1, x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - x1 - t * dx, py - y1 - t * dy); };
  const raw = Buffer.alloc((S * 4 + 1) * S);
  for (let y = 0; y < S; y++) {
    raw[y * (S * 4 + 1)] = 0;
    for (let x = 0; x < S; x++) {
      const px = (x + .5) / k, py = (y + .5) / k;
      // rounded tile alpha (full-bleed when maskable)
      let a = 1;
      if (!maskable) { const r = 112, qx = Math.max(Math.abs(px - 256) - (256 - r), 0), qy = Math.max(Math.abs(py - 256) - (256 - r), 0); a = Math.max(0, Math.min(1, (r - Math.hypot(qx, qy)) * k + .5)); }
      const ux = (px - off) / sc, uy = (py - off) / sc;
      const d = Math.min(...segs.map(s => dSeg(ux, uy, s))) * sc;
      const ink = Math.max(0, Math.min(1, (20 * sc - d) * k + .5));
      const i = y * (S * 4 + 1) + 1 + x * 4;
      raw[i] = Math.round(200 * (1 - ink) + 13 * ink); raw[i + 1] = Math.round(240 * (1 - ink) + 15 * ink); raw[i + 2] = Math.round(60 * (1 - ink) + 5 * ink); raw[i + 3] = Math.round(a * 255);
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(S, 0); ih.writeUInt32BE(S, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const dir = new URL('../icons/', import.meta.url);
fs.writeFileSync(new URL('icon-192.png', dir), render(192, false));
fs.writeFileSync(new URL('icon-512.png', dir), render(512, false));
fs.writeFileSync(new URL('icon-maskable-512.png', dir), render(512, true));
console.log('icons written');
