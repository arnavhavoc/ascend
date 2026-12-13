import * as db from '../db.js';
import { ic } from '../icons.js';
import { toast } from '../ui.js';
import { esc } from '../util.js';

export function authView(el) {
  let tab = 'up';
  const cloud = db.isCloud();
  const hasLocal = Object.keys(JSON.parse(localStorage.getItem('ascend_accounts') || '{}')).length > 0;
  if (!cloud && hasLocal) tab = 'in';

  function draw() {
    el.innerHTML = `
      <div class="auth">
        <div class="auth-hero">
          <div class="row" style="gap:12px"><div class="logo-mark">${ic('dumbbell')}</div><b style="font-size:26px;letter-spacing:-.02em">Ascend</b></div>
          <h1>Lift smarter.<br><span>Track every rep.</span></h1>
          <p class="muted" style="margin:0">Your routine, your history, your progress — always one tap away at the gym.</p>
        </div>
        <div class="tabs"><button class="${tab === 'up' ? 'on' : ''}" data-tab="up">Create account</button><button class="${tab === 'in' ? 'on' : ''}" data-tab="in">Sign in</button></div>
        <form class="stack" data-form novalidate>
          ${tab === 'up' ? `<label class="field"><span>Name</span><input class="input" name="name" autocomplete="name" placeholder="Your name" required></label>` : ''}
          <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" placeholder="you@email.com" required></label>
          <label class="field"><span>Password</span><input class="input" name="pass" type="password" autocomplete="${tab === 'up' ? 'new-password' : 'current-password'}" placeholder="At least 6 characters" required minlength="6"></label>
          <div class="err" data-err></div>
          <button class="btn primary block" type="submit" data-submit>${tab === 'up' ? 'Create account' : 'Sign in'}</button>
          ${cloud ? `<button class="btn ghost block" type="button" data-google>${ic('google')} Continue with Google</button>` : ''}
          ${cloud && tab === 'in' ? `<button class="link-btn" type="button" data-reset style="align-self:center">Forgot password?</button>` : ''}
        </form>
        <div class="mode-note">${ic(cloud ? 'cloud' : 'device')}<span>${cloud
          ? 'Your data syncs securely to the cloud — use it on any device.'
          : '<b>Device-only mode.</b> Data is saved in this browser only. Add your Firebase config (see README) to sync across devices and share with friends.'}</span></div>
      </div>`;
  }
  draw();

  el.onclick = async e => {
    const t = e.target.closest('[data-tab],[data-google],[data-reset]'); if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; draw(); return; }
    const err = el.querySelector('[data-err]');
    if (t.matches('[data-google]')) {
      try { await db.signInGoogle(); } catch (x) { err.textContent = db.errMsg(x); }
    }
    if (t.matches('[data-reset]')) {
      const email = el.querySelector('[name=email]').value;
      if (!email) { err.textContent = 'Enter your email above first.'; return; }
      try { await db.resetPassword(email); toast('Reset link sent — check your inbox', 3500); } catch (x) { err.textContent = db.errMsg(x); }
    }
  };
  el.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), err = el.querySelector('[data-err]'), btn = el.querySelector('[data-submit]');
    err.textContent = ''; btn.disabled = true; btn.textContent = 'Please wait…';
    try {
      if (tab === 'up') await db.signUp(f.get('name') || '', f.get('email') || '', f.get('pass') || '');
      else await db.signIn(f.get('email') || '', f.get('pass') || '');
    } catch (x) {
      err.textContent = db.errMsg(x);
      btn.disabled = false; btn.textContent = tab === 'up' ? 'Create account' : 'Sign in';
    }
  };
  return () => { el.onclick = el.onsubmit = null; };
}
