// Suite : vérification d'email, réinitialisation de mot de passe et limitation de débit.
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, HTML as html, BUNDLE as bundle, MAIL_DIR } from '../lib/env.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

async function call(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      Accept: 'application/ld+json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

const register = (email, extra = {}) =>
  call('/api/auth/register', { method: 'POST', body: { email, password: 'motdepasse', ...extra } });
const login = (email, password = 'motdepasse') =>
  call('/api/auth/login', { method: 'POST', body: { email, password } });
const verify = (token) => call('/api/auth/verify-email', { method: 'POST', body: { token } });

/** Dernier lien `kind/<jeton>` envoyé à une adresse. */
function mailToken(email, kind) {
  if (!fs.existsSync(MAIL_DIR)) return null;
  const files = fs
    .readdirSync(MAIL_DIR)
    .filter((name) => name.endsWith('.eml'))
    .map((name) => path.join(MAIL_DIR, name))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  const pattern = new RegExp(`${kind}/([0-9a-f]{64})`);
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    if (!content.includes(email)) continue;
    const match = content.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function mailCount(email) {
  if (!fs.existsSync(MAIL_DIR)) return 0;
  return fs
    .readdirSync(MAIL_DIR)
    .filter((name) => name.endsWith('.eml'))
    .filter((name) => fs.readFileSync(path.join(MAIL_DIR, name), 'utf8').includes(email)).length;
}

// ---- inscription : plus de session, email de vérification -------------------
const email = `account-${Date.now()}@exemple.test`;
const created = await register(email, { display_name: 'Compte Test' });
check('Inscription acceptée', created.status === 201, JSON.stringify(created.data));
check('Aucune session à l’inscription', !created.data?.token && !created.data?.refresh_token, JSON.stringify(created.data));
check('Vérification requise annoncée', created.data?.verification_required === true && created.data?.email_verified === false);
check('Compte créé non vérifié', created.data?.user?.email_verified === false);
check('Email de vérification écrit dans var/mail', mailCount(email) === 1, String(mailCount(email)));

const verificationToken = mailToken(email, 'verify-email');
check('Jeton de vérification dans l’email', /^[0-9a-f]{64}$/.test(verificationToken || ''), String(verificationToken));

// ---- connexion refusée tant que l'email n'est pas vérifié -------------------
const blocked = await login(email);
check('Connexion refusée avant vérification (403)', blocked.status === 403, JSON.stringify(blocked.data));
check('Code email_not_verified', blocked.data?.code === 'email_not_verified', JSON.stringify(blocked.data));
check('Email rappelé pour le renvoi', blocked.data?.email === email, JSON.stringify(blocked.data));

// ---- vérification et auto-login --------------------------------------------
check('Jeton de vérification inconnu refusé', (await verify('a'.repeat(64))).status === 400);
check('Jeton de vérification vide refusé', (await verify('')).status === 400);

const verified = await verify(verificationToken);
check('Vérification acceptée', verified.status === 200, JSON.stringify(verified.data));
check('Auto-login après vérification', typeof verified.data?.token === 'string' && /^[0-9a-f]{64}$/.test(verified.data?.refresh_token || ''));
check('Email marqué comme vérifié', verified.data?.user?.email_verified === true, JSON.stringify(verified.data?.user));
check('Access token utilisable', (await call('/api/me', { token: verified.data?.token })).status === 200);
check('Jeton de vérification à usage unique', (await verify(verificationToken)).status === 400);
check('Connexion acceptée après vérification', (await login(email)).status === 200);

// ---- renvoi : réponse constante, sans énumération --------------------------
const resendUnknown = await call('/api/auth/resend-verification', {
  method: 'POST',
  body: { email: `inconnu-${Date.now()}@exemple.test` }
});
check('Renvoi sur compte inconnu : 202', resendUnknown.status === 202, JSON.stringify(resendUnknown.data));
const resendVerified = await call('/api/auth/resend-verification', { method: 'POST', body: { email } });
check('Renvoi sur compte vérifié : 202', resendVerified.status === 202, JSON.stringify(resendVerified.data));
check('Aucun email envoyé à un compte déjà vérifié', mailCount(email) === 1, String(mailCount(email)));

// Renvoi utile pour un compte non vérifié.
const pendingEmail = `pending-${Date.now()}@exemple.test`;
await register(pendingEmail);
await call('/api/auth/resend-verification', { method: 'POST', body: { email: pendingEmail } });
const resentToken = mailToken(pendingEmail, 'verify-email');
check('Nouvel email de vérification émis', mailCount(pendingEmail) === 2, String(mailCount(pendingEmail)));
check('Le nouveau jeton vérifie le compte', (await verify(resentToken)).status === 200);

// ---- mot de passe oublié ---------------------------------------------------
const forgotUnknown = await call('/api/auth/forgot-password', {
  method: 'POST',
  body: { email: `inconnu-${Date.now()}@exemple.test` }
});
check('Mot de passe oublié sur compte inconnu : 202', forgotUnknown.status === 202, JSON.stringify(forgotUnknown.data));
const forgotKnown = await call('/api/auth/forgot-password', { method: 'POST', body: { email } });
check('Mot de passe oublié sur compte connu : 202', forgotKnown.status === 202, JSON.stringify(forgotKnown.data));
check(
  'Réponse identique (pas d’énumération)',
  forgotUnknown.data?.message === forgotKnown.data?.message,
  JSON.stringify([forgotUnknown.data, forgotKnown.data])
);

const resetTokenValue = mailToken(email, 'reset-password');
check('Jeton de réinitialisation dans l’email', /^[0-9a-f]{64}$/.test(resetTokenValue || ''), String(resetTokenValue));

const beforeReset = await login(email);
const previousRefresh = beforeReset.data?.refresh_token;

const badReset = await call('/api/auth/reset-password', {
  method: 'POST',
  body: { token: 'b'.repeat(64), password: 'nouveaupass' }
});
check('Jeton de réinitialisation inconnu refusé', badReset.status === 400, JSON.stringify(badReset.data));
const shortReset = await call('/api/auth/reset-password', {
  method: 'POST',
  body: { token: resetTokenValue, password: 'court' }
});
check('Mot de passe trop court refusé', shortReset.status === 422, JSON.stringify(shortReset.data));

const reset = await call('/api/auth/reset-password', {
  method: 'POST',
  body: { token: resetTokenValue, password: 'nouveaupass' }
});
check('Réinitialisation acceptée', reset.status === 200, JSON.stringify(reset.data));
check('Auto-login après réinitialisation', typeof reset.data?.token === 'string' && !!reset.data?.refresh_token);
check('Jeton de réinitialisation à usage unique', (await call('/api/auth/reset-password', { method: 'POST', body: { token: resetTokenValue, password: 'autrepasse' } })).status === 400);
check('Ancien mot de passe refusé', (await login(email)).status === 401);
check('Nouveau mot de passe accepté', (await login(email, 'nouveaupass')).status === 200);
check('Anciennes sessions révoquées', (await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: previousRefresh } })).status === 401);
check(
  'Refresh token de la réinitialisation utilisable',
  (await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: reset.data?.refresh_token } })).status === 200
);

// ---- limitation de débit ---------------------------------------------------
const rateEmail = `rate-${Date.now()}@exemple.test`;
let firstBlocked = null;
let retryAfter = null;
for (let attempt = 1; attempt <= 8; attempt += 1) {
  const response = await login(rateEmail, 'faux');
  if (response.status === 429 && firstBlocked === null) {
    firstBlocked = attempt;
    retryAfter = response.headers.get('retry-after');
    check('En-tête Retry-After présent', Number(retryAfter) > 0, String(retryAfter));
  }
}
check('Blocage à la 6e tentative', firstBlocked === 6, String(firstBlocked));
check('Trop de tentatives : 429', (await login(rateEmail, 'faux')).status === 429);

// ---- frontend --------------------------------------------------------------
function makeDom() {
  const errors = [];
  const dom = new JSDOM(html, {
    url: BASE + '/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.fetch = (input, options) =>
    fetch(typeof input === 'string' && input.startsWith('/') ? BASE + input : input, options);
  window.print = () => {};
  window.HTMLFormElement.prototype.reportValidity = function () {
    return true;
  };
  window.addEventListener('error', (e) => errors.push('window.error: ' + (e.error?.stack || e.message)));
  window.addEventListener('unhandledrejection', (e) => errors.push('unhandled: ' + (e.reason?.stack || e.reason)));
  window.console.error = (...args) => errors.push('console.error: ' + args.map(String).join(' '));
  window.console.warn = () => {};
  return { window, doc: window.document, errors };
}
async function waitFor(fn, timeout = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (fn()) return true;
    } catch {
      /* continue */
    }
    await sleep(50);
  }
  return false;
}
/** Champs contrôlés React : setter natif puis évènement `input`. */
function fill(window, selector, value) {
  const input = window.document.querySelector(selector);
  if (!input) throw new Error('champ absent ' + selector);
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
}
function submit(window, doc) {
  doc.querySelector('.auth-form [type="submit"]').click();
}

// Inscription depuis l'interface : écran « vérifiez votre boîte mail ».
{
  const { window, doc, errors } = makeDom();
  window.location.hash = '#/register';
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#auth-email'));
  const uiEmail = `ui-${Date.now()}@exemple.test`;
  fill(window, '#auth-email', uiEmail);
  fill(window, '#auth-password', 'motdepasse');
  fill(window, '#auth-confirm', 'motdepasse');
  submit(window, doc);
  await waitFor(() => !!doc.querySelector('#auth-verification-sent'));
  check('Inscription : écran de vérification affiché', !!doc.querySelector('#auth-verification-sent'), doc.body.innerHTML.slice(0, 200));
  check('Inscription : aucune session stockée', !window.localStorage.getItem('gamemaster.token'));
  check('Inscription : bouton de renvoi présent', !!doc.querySelector('#auth-resend'));
  check('Inscription : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
}

// Connexion refusée : bouton de renvoi proposé.
{
  const { window, doc, errors } = makeDom();
  window.location.hash = '#/login';
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#auth-email'));
  const pending = `ui-pending-${Date.now()}@exemple.test`;
  await register(pending);
  fill(window, '#auth-email', pending);
  fill(window, '#auth-password', 'motdepasse');
  submit(window, doc);
  await waitFor(() => !!doc.querySelector('#auth-resend'));
  check('Connexion non vérifiée : message + renvoi', !!doc.querySelector('#auth-resend'), doc.body.innerHTML.slice(0, 300));
  check('Connexion non vérifiée : aucune session', !window.localStorage.getItem('gamemaster.token'));
  check('Connexion non vérifiée : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
}

// Lien de vérification : connexion immédiate puis redirection.
{
  const verifyEmail = `ui-verify-${Date.now()}@exemple.test`;
  await register(verifyEmail);
  const token = mailToken(verifyEmail, 'verify-email');
  const { window, doc, errors } = makeDom();
  window.location.hash = `#/verify-email/${token}`;
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#campaign-select') || !!doc.querySelector('.campaigns-view') || !!doc.querySelector('.empty-title'));
  check('Lien email : session ouverte', window.localStorage.getItem('gamemaster.token')?.split('.').length === 3, window.location.hash);
  check('Hash de redirection après vérification', window.location.hash === '#/campaigns', window.location.hash);
  check('Lien email : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
}

// Jeton de vérification invalide : message explicite.
{
  const { window, doc, errors } = makeDom();
  window.location.hash = '#/verify-email/jeton-invalide';
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('.form-error'));
  check('Lien invalide : message affiché', !!doc.querySelector('.form-error'), doc.body.innerHTML.slice(0, 200));
  check('Lien invalide : retour connexion proposé', !!doc.querySelector('.btn-primary'));
  check('Lien invalide : aucune erreur JavaScript', errors.filter((e) => !/400|invalide|expiré/.test(e)).length === 0, errors.join(' | '));
}

// Mot de passe oublié : formulaire puis confirmation.
{
  const { window, doc, errors } = makeDom();
  window.location.hash = '#/forgot-password';
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#forgot-email'));
  fill(window, '#forgot-email', email);
  submit(window, doc);
  await waitFor(() => !!doc.querySelector('#forgot-password-sent'));
  check('Mot de passe oublié : confirmation affichée', !!doc.querySelector('#forgot-password-sent'), doc.body.innerHTML.slice(0, 200));
  check('Mot de passe oublié : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
}

// Réinitialisation depuis le lien reçu.
{
  await call('/api/auth/forgot-password', { method: 'POST', body: { email } });
  const token = mailToken(email, 'reset-password');
  const { window, doc, errors } = makeDom();
  window.location.hash = `#/reset-password/${token}`;
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#reset-password'));
  fill(window, '#reset-password', 'encoreunpass');
  fill(window, '#reset-confirm', 'encoreunpass');
  submit(window, doc);
  await waitFor(() => !!window.localStorage.getItem('gamemaster.token'));
  check('Réinitialisation : session ouverte', window.localStorage.getItem('gamemaster.token')?.split('.').length === 3);
  check('Réinitialisation : redirection', window.location.hash === '#/campaigns', window.location.hash);
  check('Réinitialisation : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  check('Nouveau mot de passe effectif', (await login(email, 'encoreunpass')).status === 200);
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed === results.length ? 0 : 1);
