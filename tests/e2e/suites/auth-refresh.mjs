// Suite : refresh tokens, rotation et révocation serveur des JWT.
import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

async function call(path, { method = 'GET', body, token, contentType = 'application/ld+json' } = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      Accept: 'application/ld+json',
      ...(body !== undefined ? { 'Content-Type': contentType } : {}),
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
  return { status: response.status, data };
}

async function login(email = 'mj@exemple.test', password = 'motdepasse') {
  return call('/api/auth/login', { method: 'POST', body: { email, password } });
}

// ---- émission
const first = await login();
check('Connexion réussie', first.status === 200, JSON.stringify(first.data));
check('Access token renvoyé', typeof first.data?.token === 'string' && first.data.token.split('.').length === 3);
check('Refresh token opaque renvoyé', /^[0-9a-f]{64}$/.test(first.data?.refresh_token || ''), first.data?.refresh_token);
check('Access token valable 15 minutes', first.data?.expires_in === 900, first.data?.expires_in);
check('Refresh token valable 30 jours', first.data?.refresh_expires_in === 2592000, first.data?.refresh_expires_in);
const token1 = first.data.token;
const refresh1 = first.data.refresh_token;
check('Access token accepté', (await call('/api/me', { token: token1 })).status === 200);

// ---- rotation
const second = await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: refresh1 } });
check('Rafraîchissement accepté', second.status === 200, JSON.stringify(second.data));
const token2 = second.data?.token;
const refresh2 = second.data?.refresh_token;
check('Nouvel access token émis', typeof token2 === 'string' && token2 !== token1);
check('Refresh token tourné', typeof refresh2 === 'string' && refresh2 !== refresh1);
check('Nouvel access token accepté', (await call('/api/me', { token: token2 })).status === 200);
check('Ancien access token révoqué', (await call('/api/me', { token: token1 })).status === 401);
check('Ancien refresh token inutilisable', (await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: refresh1 } })).status === 401);

// ---- refresh invalide
check('Refresh token inconnu refusé', (await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: 'a'.repeat(64) } })).status === 401);
check('Refresh token manquant refusé', (await call('/api/auth/refresh', { method: 'POST', body: {} })).status === 401);

// ---- déconnexion ciblée : une session ne révoque pas l'autre
const other = await login();
const otherToken = other.data.token;
const third = await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: refresh2 } });
const token3 = third.data.token;
const refresh3 = third.data.refresh_token;
const logout = await call('/api/auth/logout', {
  method: 'POST',
  token: token3,
  body: { refresh_token: refresh3 }
});
check('Déconnexion acceptée', logout.status === 200, JSON.stringify(logout.data));
check('Access token révoqué au logout', (await call('/api/me', { token: token3 })).status === 401);
check('Refresh token révoqué au logout', (await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: refresh3 } })).status === 401);
check('Les autres sessions restent valables', (await call('/api/me', { token: otherToken })).status === 200);
check('Refresh token d’une autre session encore utilisable', (await call('/api/auth/refresh', { method: 'POST', body: { refresh_token: other.data.refresh_token } })).status === 200);
check('Logout idempotent sans jeton', (await call('/api/auth/logout', { method: 'POST', body: {} })).status === 200);

// ---- inscription : vérification de l'email requise avant toute session
const email = `refresh-${Date.now()}@exemple.test`;
const registered = await call('/api/auth/register', {
  method: 'POST',
  body: { email, password: 'motdepasse', display_name: 'Refresh Test' }
});
check('Inscription sans session (vérification requise)', registered.status === 201 && !registered.data?.token && registered.data?.verification_required === true, JSON.stringify(registered.data));
check('Aucun refresh token à l’inscription', !registered.data?.refresh_token);

// ---- frontend : rejeu automatique après expiration de l'access token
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

const session = await login();
const me = await call('/api/me', { token: session.data.token });
const campaign = (me.data.campaigns || []).find((c) => c.system === 'dnd5e');

{
  const { window, doc, errors } = makeDom();
  window.localStorage.setItem('gamemaster.token', 'jeton-invalide.expire.avant');
  window.localStorage.setItem('gamemaster.refresh_token', session.data.refresh_token);
  window.localStorage.setItem('gamemaster.campaignId', String(campaign.id));
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#campaign-select'));
  check('Session restaurée grâce au refresh token', !!doc.querySelector('#campaign-select'), doc.body.innerHTML.slice(0, 200));
  check('Nouvel access token stocké', window.localStorage.getItem('gamemaster.token')?.split('.').length === 3);
  check('Refresh token tourné côté client', window.localStorage.getItem('gamemaster.refresh_token') !== session.data.refresh_token);
  window.location.hash = '#/characters';
  await waitFor(() => doc.querySelectorAll('.char-card').length > 0);
  check('Navigation après rafraîchissement transparent', doc.querySelectorAll('.char-card').length > 0);
  check('Aucune erreur JavaScript (succès)', errors.length === 0, errors.join(' | '));
}

{
  const { window, doc, errors } = makeDom();
  window.localStorage.setItem('gamemaster.token', 'jeton-invalide.expire.avant');
  window.localStorage.setItem('gamemaster.refresh_token', 'a'.repeat(64));
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#auth-email'));
  check('Refresh invalide : retour à la connexion', !!doc.querySelector('#auth-email'), window.location.hash);
  check('Jetons nettoyés après échec', !window.localStorage.getItem('gamemaster.token') && !window.localStorage.getItem('gamemaster.refresh_token'));
  check('Aucune erreur JavaScript (échec)', errors.filter((e) => !/401|Authentification|Session/.test(e)).length === 0, errors.join(' | '));
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed === results.length ? 0 : 1);
