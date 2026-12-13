// Progress photos: timeline, add, full-screen viewer, before/after compare.
import * as db from '../db.js';
import { S, saveProfile } from '../store.js';
import { ic } from '../icons.js';
import { openSheet, toast, confirmSheet, menuSheet } from '../ui.js';
import { pickImage, toJpeg, bytesOf } from '../images.js';
import { esc, iso, uid, fmtDate, daysAgo, fmtNum, num, parseISO } from '../util.js';
import { back, refresh } from '../router.js';

const POSES = ['Front', 'Side', 'Back', 'Other'];
let cache = null, cacheUid = null; // photo metadata list (thumbs only)
const fullCache = new Map();

export async function photos() {
  if (cache && cacheUid === S.user.uid) return cache;
  cache = await db.listPhotos(S.user.uid); cacheUid = S.user.uid; return cache;
}
async function full(id) {
  if (!fullCache.has(id)) fullCache.set(id, await db.getPhotoFull(S.user.uid, id));
  return fullCache.get(id);
}
const weightOn = date => [...S.weights].reverse().find(w => w.date <= date)?.w ?? null;

// ───────── profile picture
export async function changeAvatar() {
  const items = [
    { icon: 'image', label: 'Choose from library', onClick: () => setAvatar() },
    { icon: 'device', label: 'Take a selfie', onClick: () => setAvatar('user') },
  ];
  if (S.profile.avatar) items.push({ icon: 'trash', label: 'Remove photo', danger: true, onClick: () => { S.profile.avatar = null; saveProfile(true); refresh(); toast('Profile photo removed'); } });
  menuSheet('Profile photo', items);
}
async function setAvatar(capture) {
  const f = await pickImage({ capture }); if (!f) return;
  try {
    toast('Processing…', 1200);
    S.profile.avatar = await toJpeg(f, { max: 256, square: true, quality: 0.85, maxBytes: 60_000 });
    await saveProfile(true); refresh(); toast('Profile photo updated');
  } catch (e) { console.error(e); toast('Could not read that image'); }
}
/** Avatar markup: photo if set, otherwise initials. */
export function avatarHTML(size = 44, attrs = '') {
  const p = S.profile, ini = (p.name || S.user?.name || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * .36)}px`;
  return p.avatar
    ? `<div class="avatar has-img" style="${st}" ${attrs}><img src="${p.avatar}" alt="Profile photo"></div>`
    : `<div class="avatar" style="${st}" ${attrs}>${esc(ini)}</div>`;
}

// ───────── add photos
export function addPhotosSheet() {
  let files = [], pose = 'Front', date = iso();
  openSheet(`
    <div class="sheet-head"><h3>Log progress photo</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>
    <div class="ph-drop" data-pick><div data-prev class="ph-prev"></div>
      <div class="ph-empty">${ic('image')}<b>Tap to choose photos</b><span>Pick several at once — tap a pose tag to change it</span></div></div>
    <div class="row"><button class="btn ghost sm grow" data-cam>${ic('device')} Use camera</button><button class="btn ghost sm grow" data-pick2>${ic('image')} Library</button></div>
    <div class="field" data-posefield><span>Pose</span><div class="chips" data-pose>${POSES.map(p => `<button class="chip ${p === pose ? 'on' : ''}" data-v="${p}">${p}</button>`).join('')}</div></div>
    <div class="grid2">
      <label class="field"><span>Date</span><input class="input" type="date" data-d value="${date}" max="${iso()}"></label>
      <label class="field"><span>Body weight (${S.profile.units})</span><input class="input" inputmode="decimal" data-w placeholder="${weightOn(date) ?? 'optional'}"></label>
    </div>
    <label class="field"><span>Note (optional)</span><input class="input" data-n placeholder="Morning, fasted, same lighting…"></label>
    <p class="tiny dim" style="margin:0">${ic('info', 'inline')} Photos are compressed (~150 KB) and stored privately in your account — only you can see them. Tip: same spot, same light, same time of day.</p>
    <div class="sheet-foot"><button class="btn primary" data-save disabled>Save</button></div>`,
  {
    tall: true,
    onMount(el, close) {
      const prev = el.querySelector('[data-prev]'), save = el.querySelector('[data-save]'), drop = el.querySelector('[data-pick]');
      const draw = () => {
        prev.innerHTML = files.map((f, i) => `<div class="ph-tile"><img src="${f.url}" alt=""><button class="icon-btn sm" data-rmf="${i}" aria-label="Remove">${ic('x')}</button><button class="pill solid ph-pose" data-cyc="${i}">${f.pose} ${ic('chevD')}</button></div>`).join('');
        el.querySelector('[data-posefield]').style.display = files.length > 1 ? 'none' : '';
        drop.classList.toggle('has', files.length > 0);
        save.disabled = !files.length; save.textContent = files.length > 1 ? `Save ${files.length} photos` : 'Save';
      };
      const add = async capture => {
        let picked;
        if (capture) { const f = await pickImage({ capture }); picked = f ? [f] : []; }
        else picked = await new Promise(res => {
          const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.style.display = 'none';
          inp.onchange = () => { res([...inp.files]); inp.remove(); }; document.body.appendChild(inp); inp.click();
        });
        for (const f of picked) files.push({ f, url: URL.createObjectURL(f), pose: files.length === 0 && picked.length === 1 ? pose : POSES[Math.min(files.length, 2)] });
        draw();
      };
      drop.onclick = e => { const c = e.target.closest('[data-cyc]'); if (c) { e.stopPropagation(); const x = files[+c.dataset.cyc]; x.pose = POSES[(POSES.indexOf(x.pose) + 1) % POSES.length]; draw(); return; } const r = e.target.closest('[data-rmf]'); if (r) { e.stopPropagation(); URL.revokeObjectURL(files[+r.dataset.rmf].url); files.splice(+r.dataset.rmf, 1); draw(); return; } add(); };
      el.querySelector('[data-pick2]').onclick = () => add();
      el.querySelector('[data-cam]').onclick = () => add('environment');
      el.querySelector('[data-pose]').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; pose = b.dataset.v; if (files.length === 1) files[0].pose = pose; el.querySelectorAll('[data-pose] .chip').forEach(c => c.classList.toggle('on', c === b)); draw(); };
      el.querySelector('[data-d]').onchange = e => { date = e.target.value || iso(); el.querySelector('[data-w]').placeholder = weightOn(date) ?? 'optional'; };
      save.onclick = async () => {
        save.disabled = true; let n = 0;
        const w = num(el.querySelector('[data-w]').value) ?? weightOn(date), note = el.querySelector('[data-n]').value.trim();
        try {
          for (const { f, pose: fp } of files) {
            save.textContent = `Saving ${++n}/${files.length}…`;
            const big = await toJpeg(f, { max: 1080, quality: 0.8, maxBytes: 700_000 });
            const thumb = await toJpeg(f, { max: 320, quality: 0.7, maxBytes: 40_000 });
            const meta = { id: uid(), date, pose: fp || pose, w: w ?? null, note, thumb, t: Date.now() + n, bytes: bytesOf(big) };
            await db.savePhoto(S.user.uid, meta, big);
            fullCache.set(meta.id, big); (await photos()).push(meta);
          }
          cache.sort((a, b) => (b.date + b.t).localeCompare(a.date + a.t));
          files.forEach(x => URL.revokeObjectURL(x.url));
          toast(files.length > 1 ? `${files.length} photos saved` : 'Photo saved'); close(); refresh();
        } catch (e) { console.error(e); toast('Save failed: ' + (e.code || e.message), 3500); save.disabled = false; save.textContent = 'Retry'; }
      };
    },
  });
}

// ───────── viewer
async function viewer(list, idx) {
  let i = idx;
  openSheet(`<div class="sheet-head"><div class="grow"><h3 data-ttl></h3><span class="tiny muted" data-sub></span></div><button class="icon-btn sm" data-menu aria-label="Options">${ic('more')}</button><button class="icon-btn sm" data-close>${ic('x')}</button></div>
    <div class="ph-view"><img data-img alt="Progress photo"><button class="icon-btn ph-nav l" data-p aria-label="Previous">${ic('back')}</button><button class="icon-btn ph-nav r" data-n aria-label="Next">${ic('chevR')}</button></div>
    <p class="small muted" data-note style="margin:0"></p>
    <button class="btn ghost block" data-cmp>${ic('swap')} Compare with another photo</button>`,
  {
    tall: true,
    async onMount(el, close) {
      const show = async () => {
        const p = list[i];
        el.querySelector('[data-ttl]').textContent = `${fmtDate(p.date)} · ${p.pose}`;
        el.querySelector('[data-sub]').textContent = `${daysAgo(p.date)}${p.w ? ` · ${fmtNum(p.w)} ${S.profile.units}` : ''} · ${i + 1} of ${list.length}`;
        el.querySelector('[data-note]').textContent = p.note || '';
        const img = el.querySelector('[data-img]'); img.src = p.thumb; img.classList.add('loading');
        const f = await full(p.id); if (list[i] === p && f) { img.src = f; img.classList.remove('loading'); }
        el.querySelector('[data-p]').style.visibility = i > 0 ? '' : 'hidden';
        el.querySelector('[data-n]').style.visibility = i < list.length - 1 ? '' : 'hidden';
      };
      el.querySelector('[data-p]').onclick = () => { if (i > 0) { i--; show(); } };
      el.querySelector('[data-n]').onclick = () => { if (i < list.length - 1) { i++; show(); } };
      let x0 = null; const v = el.querySelector('.ph-view');
      v.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
      v.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) { if (dx < 0 && i < list.length - 1) i++; else if (dx > 0 && i > 0) i--; show(); } });
      el.querySelector('[data-cmp]').onclick = () => { close(); compare(list[i].id); };
      el.querySelector('[data-menu]').onclick = () => {
        const p = list[i];
        menuSheet('Photo', [
          { icon: 'download', label: 'Download', onClick: async () => { const a = document.createElement('a'); a.href = await full(p.id); a.download = `ascend-${p.date}-${p.pose.toLowerCase()}.jpg`; a.click(); } },
          { icon: 'edit', label: 'Edit pose / note', onClick: () => editMeta(p) },
          { icon: 'trash', label: 'Delete photo', danger: true, onClick: async () => {
            if (!await confirmSheet({ title: 'Delete this photo?', text: 'This cannot be undone.', ok: 'Delete', danger: true })) return;
            await db.deletePhoto(S.user.uid, p.id); cache = cache.filter(x => x.id !== p.id); fullCache.delete(p.id);
            toast('Photo deleted'); close(); refresh();
          } },
        ]);
      };
      show();
    },
  });
}

function editMeta(p) {
  let pose = p.pose;
  openSheet(`<h3>Edit photo</h3>
    <div class="chips" data-pose>${POSES.map(x => `<button class="chip ${x === pose ? 'on' : ''}" data-v="${x}">${x}</button>`).join('')}</div>
    <div class="grid2"><label class="field"><span>Date</span><input class="input" type="date" data-d value="${p.date}" max="${iso()}"></label>
    <label class="field"><span>Weight</span><input class="input" inputmode="decimal" data-w value="${p.w ?? ''}"></label></div>
    <label class="field"><span>Note</span><input class="input" data-n value="${esc(p.note || '')}"></label>
    <div class="sheet-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Save</button></div>`,
  { onMount(el, close) {
    el.querySelector('[data-pose]').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; pose = b.dataset.v; el.querySelectorAll('[data-pose] .chip').forEach(c => c.classList.toggle('on', c === b)); };
    el.querySelector('[data-ok]').onclick = async () => {
      Object.assign(p, { pose, date: el.querySelector('[data-d]').value || p.date, w: num(el.querySelector('[data-w]').value), note: el.querySelector('[data-n]').value.trim() });
      await db.updatePhoto(S.user.uid, p); cache.sort((a, b) => (b.date + b.t).localeCompare(a.date + a.t));
      toast('Saved'); close(); refresh();
    };
  } });
}

// ───────── compare (before/after slider)
async function compare(preferId) {
  const list = await photos(); if (list.length < 2) { toast('Add at least two photos to compare'); return; }
  const asc = [...list].reverse();
  let after = list.find(p => p.id === preferId) || list[0];
  let before = asc.find(p => p.pose === after.pose && p.id !== after.id) || asc.find(p => p.id !== after.id);
  openSheet(`<div class="sheet-head"><h3>Compare</h3><button class="icon-btn sm" data-close>${ic('x')}</button></div>
    <div class="cmp" data-cmp><img data-b alt="Before"><div class="cmp-top" data-clip><img data-a alt="After"></div>
      <div class="cmp-bar" data-bar><span>${ic('swap')}</span></div>
      <span class="pill dark cmp-l">Before</span><span class="pill dark cmp-r">After</span></div>
    <div class="grid2"><button class="btn ghost sm" data-pickb></button><button class="btn ghost sm" data-picka></button></div>
    <div class="card" data-delta></div>`,
  {
    tall: true,
    async onMount(el) {
      const box = el.querySelector('[data-cmp]'), clip = el.querySelector('[data-clip]'), bar = el.querySelector('[data-bar]');
      const setPos = f => { f = Math.max(0, Math.min(1, f)); clip.style.clipPath = `inset(0 0 0 ${f * 100}%)`; bar.style.left = f * 100 + '%'; };
      const draw = async () => {
        el.querySelector('[data-pickb]').innerHTML = `Before: ${esc(fmtDate(before.date, { day: 'numeric', month: 'short', year: '2-digit' }))} ${ic('chevD')}`;
        el.querySelector('[data-picka]').innerHTML = `After: ${esc(fmtDate(after.date, { day: 'numeric', month: 'short', year: '2-digit' }))} ${ic('chevD')}`;
        const bI = el.querySelector('[data-b]'), aI = el.querySelector('[data-a]');
        bI.src = before.thumb; aI.src = after.thumb;
        const days = Math.round((parseISO(after.date) - parseISO(before.date)) / 864e5);
        const dw = before.w != null && after.w != null ? after.w - before.w : null;
        el.querySelector('[data-delta]').innerHTML = `<div class="grid3" style="text-align:center">
          <div><div class="tiny muted">Time</div><b>${Math.abs(days)} days</b></div>
          <div><div class="tiny muted">Weight</div><b class="${dw != null && dw < 0 ? 'acc' : ''}">${dw == null ? '–' : (dw >= 0 ? '+' : '') + fmtNum(dw) + ' ' + S.profile.units}</b></div>
          <div><div class="tiny muted">Pose</div><b>${esc(before.pose === after.pose ? after.pose : 'Mixed')}</b></div></div>`;
        const [fb, fa] = await Promise.all([full(before.id), full(after.id)]);
        if (fb) bI.src = fb; if (fa) aI.src = fa;
      };
      const move = e => { const r = box.getBoundingClientRect(), x = (e.touches?.[0] || e).clientX; setPos((x - r.left) / r.width); };
      box.addEventListener('pointerdown', e => { box.setPointerCapture(e.pointerId); move(e); });
      box.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') move(e); });
      const choose = which => menuSheet(`Choose ${which} photo`, list.map(p => ({ icon: 'image', label: `${fmtDate(p.date)} · ${p.pose}${p.w ? ` · ${fmtNum(p.w)} ${S.profile.units}` : ''}`, onClick: () => { if (which === 'before') before = p; else after = p; draw(); } })));
      el.querySelector('[data-pickb]').onclick = () => choose('before');
      el.querySelector('[data-picka]').onclick = () => choose('after');
      setPos(.5); draw();
    },
  });
}

// ───────── page
export function photosView(el) {
  let pose = 'All', alive = true;
  el.innerHTML = `<div class="top"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><h2>Progress Photos</h2><button class="icon-btn acc" data-add aria-label="Add photo">${ic('plus')}</button></div><div data-body><div class="empty"><div class="big pulse">${ic('image')}</div><p>Loading photos…</p></div></div>`;
  const body = el.querySelector('[data-body]');
  const draw = list => {
    const shown = pose === 'All' ? list : list.filter(p => p.pose === pose);
    const groups = []; shown.forEach(p => { const g = groups.at(-1); if (g && g.date === p.date) g.items.push(p); else groups.push({ date: p.date, items: [p] }); });
    const first = [...list].reverse()[0], last = list[0];
    body.innerHTML = !list.length ? `
      <div class="hero" style="margin-top:4px"><div class="grow"><h2>Track your transformation</h2><p>Take front, side and back photos every 2–4 weeks in the same spot and lighting. The scale doesn't show everything — photos do.</p></div></div>
      <button class="btn primary block" style="margin-top:14px" data-add>${ic('plus')} Add first photo</button>`
    : `
      <div class="tiles" style="margin-top:0">
        <div class="tile"><div class="t-h">Photos<i>${ic('image')}</i></div><div class="t-v num">${list.length}</div><div class="t-s">${groups.length} check-in${groups.length === 1 ? '' : 's'}</div></div>
        <div class="tile"><div class="t-h">Journey<i>${ic('calendar')}</i></div><div class="t-v num">${Math.round((parseISO(last.date) - parseISO(first.date)) / 864e5)}<small>days</small></div><div class="t-s">since ${esc(fmtDate(first.date, { day: 'numeric', month: 'short', year: 'numeric' }))}</div></div>
      </div>
      ${list.length > 1 ? `<button class="btn primary block" style="margin-top:12px" data-compare>${ic('swap')} Compare before / after</button>` : ''}
      <div class="chips scroll" style="margin-top:14px">${['All', ...POSES].map(p => `<button class="chip ${p === pose ? 'on' : ''}" data-pose="${p}">${p}</button>`).join('')}</div>
      ${groups.map(g => `<div class="section-h"><h3>${esc(fmtDate(g.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</h3><span class="tiny muted">${esc(daysAgo(g.date))}${g.items[0].w ? ` · ${fmtNum(g.items[0].w)} ${S.profile.units}` : ''}</span></div>
        <div class="ph-grid">${g.items.map(p => `<button class="ph-cell" data-id="${esc(p.id)}"><img src="${p.thumb}" alt="${esc(p.pose)} photo" loading="lazy"><span class="pill dark">${esc(p.pose)}</span></button>`).join('')}</div>`).join('')}
      ${!shown.length ? `<div class="empty small">No ${esc(pose.toLowerCase())} photos yet.</div>` : ''}`;
  };
  let list = [];
  photos().then(l => { if (!alive) return; list = l; draw(list); }).catch(e => { console.error(e); body.innerHTML = `<div class="empty"><p>Could not load photos.</p><p class="tiny dim">${esc(e.code || e.message)}</p></div>`; });
  el.onclick = e => {
    const t = e.target.closest('[data-back],[data-add],[data-compare],[data-pose],[data-id]'); if (!t) return;
    if (t.matches('[data-back]')) back('#/progress');
    else if (t.matches('[data-add]')) addPhotosSheet();
    else if (t.matches('[data-compare]')) compare();
    else if (t.dataset.pose) { pose = t.dataset.pose; draw(list); }
    else if (t.dataset.id) { const shown = pose === 'All' ? list : list.filter(p => p.pose === pose); viewer(shown, shown.findIndex(p => p.id === t.dataset.id)); }
  };
  return () => { alive = false; el.onclick = null; };
}

export const resetPhotoCache = () => { cache = null; cacheUid = null; fullCache.clear(); };
