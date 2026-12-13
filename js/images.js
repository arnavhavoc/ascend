// Client-side image processing: resize + compress to JPEG data URLs that fit in a Firestore doc (< 1 MiB).

/** Ask the user for an image. capture='user'|'environment' opens the camera directly on phones. */
export function pickImage({ capture } = {}) {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    if (capture) inp.capture = capture;
    inp.style.display = 'none';
    inp.onchange = () => { res(inp.files?.[0] || null); inp.remove(); };
    // some browsers never fire change on cancel; clean up on focus return
    window.addEventListener('focus', () => setTimeout(() => { if (!inp.files?.length) { res(null); inp.remove(); } }, 800), { once: true });
    document.body.appendChild(inp); inp.click();
  });
}

async function decode(file) {
  // createImageBitmap applies EXIF orientation with imageOrientation:'from-image'
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.decoding = 'async'; img.src = url;
    await img.decode(); return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/**
 * Resize to fit `max` px on the long edge (or a centered square crop if `square`), JPEG-encode,
 * and step quality down until under `maxBytes`. Returns a data URL.
 */
export async function toJpeg(src, { max = 1080, square = false, quality = 0.82, maxBytes = 700_000 } = {}) {
  const img = src instanceof Blob ? await decode(src) : src;
  const w0 = img.width, h0 = img.height;
  let sx = 0, sy = 0, sw = w0, sh = h0;
  if (square) { const s = Math.min(w0, h0); sx = (w0 - s) / 2; sy = (h0 - s) / 2; sw = sh = s; }
  const k = Math.min(1, max / Math.max(sw, sh));
  const W = Math.round(sw * k), H = Math.round(sh * k);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  let q = quality, url = c.toDataURL('image/jpeg', q);
  while (url.length * 0.75 > maxBytes && q > 0.4) { q -= 0.08; url = c.toDataURL('image/jpeg', q); }
  img.close?.();
  return url;
}

export const bytesOf = dataUrl => Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
