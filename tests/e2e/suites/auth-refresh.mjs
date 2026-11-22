// Suite : refresh token en cookie HttpOnly, rotation, révocation et rejeu côté client.
import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';
import { createApiClient, installBrowserFetch, REFRESH_COOKIE } from '../lib/session.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

async function loginClient() {
  const client = createApiClient();
  const response = await client.request('/api/auth/login', {
    method: 'POST',
    body: { email: 'mj@exemple.test', password: 'motdepasse' }
  });
  // `cookie` doit rester un getter : la jar du client évolue à chaque rotation.
  return {
    client,
    data: response.data,
    get cookie() {
      return client.cookie;
    }
  };
}

// ---- émission
const first = await loginClient();
check('Connexion réussie', first.client && first.data?.token, JSON.stringify(first.data));
check('Access token renvoyé', typeof first.data?.token === 'string' && first.data.token.split('.').length === 3);
check('Aucun refresh token exposé au JavaScript', !first.data?.refresh_token, JSON.stringify(first.data));
check('Cookie HttpOnly positionné', first.cookie?.startsWith(`${REFRESH_COOKIE}=`), String(first.cookie));
check('Access token valable 15 minutes', first.data?.expires_in === 900, first.data?.expires_in);
check('Refresh token valable 30 jours', first.data?.refresh_expires_in === 2592000, first.data?.refresh_expires_in);
const token1 = first.data.token;
const cookie1 = first.cookie;
check('Access token accepté', (await first.client.request('/api/me', { token: token1 })).status === 200);

// ---- rotation
const second = await first.client.request('/api/auth/refresh', { method: 'POST', body: {} });
check('Rafraîchissement accepté', second.status === 200, JSON.stringify(second.data));
const token2 = second.data?.token;
check('Nouvel access token émis', typeof token2 === 'string' && token2 !== token1);
check('Aucun refresh token renvoyé', !second.data?.refresh_token);
check('Cookie de session tourné', first.cookie !== cookie1, `${cookie1} -> ${first.cookie}`);
check('Nouvel access token accepté', (await first.client.request('/api/me', { token: token2 })).status === 200);
check('Ancien access token révoqué', (await first.client.request('/api/me', { token: token1 })).status === 401);

const stale = createApiClient(cookie1);
check('Ancien cookie inutilisable', (await stale.request('/api/auth/refresh', { method: 'POST', body: {} })).status === 401);

// ---- refresh invalide
const unknown = createApiClient(`${REFRESH_COOKIE}=${'a'.repeat(64)}`);
check('Cookie inconnu refusé', (await unknown.request('/api/auth/refresh', { method: 'POST', body: {} })).status === 401);
check('Cookie manquant refusé', (await createApiClient().request('/api/auth/refresh', { method: 'POST', body: {} })).status === 401);

// ---- protection CSRF : un Origin hostile est refusé même avec un cookie valide
check(
  'Origin hostile refusé sur login (CSRF)',
  (await createApiClient().request('/api/auth/login', {
    method: 'POST',
    body: { email: 'mj@exemple.test', password: 'motdepasse' },
    headers: { Origin: 'https://attaquant.example' }
  })).status === 403
);
const csrfClient = await loginClient();
check(
  'Origin hostile refusé sur refresh (CSRF)',
  (await csrfClient.client.request('/api/auth/refresh', { method: 'POST', body: {}, headers: { Origin: 'https://attaquant.example' } })).status === 403
);
check(
  'Origin hostile refusé sur logout (CSRF)',
  (await csrfClient.client.request('/api/auth/logout', { method: 'POST', body: {}, headers: { Origin: 'https://attaquant.example' } })).status === 403
);

// ---- déconnexion ciblée : une session ne révoque pas l'autre
const other = await loginClient();
const third = await first.client.request('/api/auth/refresh', { method: 'POST', body: {} });
const token3 = third.data.token;
const thirdCookie = first.cookie;
const logout = await first.client.request('/api/auth/logout', { method: 'POST', token: token3, body: {} });
check('Déconnexion acceptée', logout.status === 200, JSON.stringify(logout.data));
check('Cookie effacé au logout', !first.cookie, String(first.cookie));
check('Access token révoqué au logout', (await first.client.request('/api/me', { token: token3 })).status === 401);
check('Refresh token révoqué au logout', (await createApiClient(thirdCookie).request('/api/auth/refresh', { method: 'POST', body: {} })).status === 401);
check('Les autres sessions restent valables', (await other.client.request('/api/me', { token: other.data.token })).status === 200);
check('Refresh token d’une autre session encore utilisable', (await other.client.request('/api/auth/refresh', { method: 'POST', body: {} })).status === 200);
check('Logout idempotent sans session', (await createApiClient().request('/api/auth/logout', { method: 'POST', body: {} })).status === 200);

// ---- inscription : vérification de l'email requise avant toute session
const email = `refresh-${Date.now()}@exemple.test`;
const registered = await createApiClient().request('/api/auth/register', {
  method: 'POST',
  body: { email, password: 'motdepasse', display_name: 'Refresh Test' }
});
check('Inscription sans session (vérification requise)', registered.status === 201 && !registered.data?.token && registered.data?.verification_required === true, JSON.stringify(registered.data));
check('Aucun refresh token à l’inscription', !registered.data?.refresh_token);

// ---- frontend : rejeu automatique après expiration de l'access token
function makeDom(cookie = '') {
  const errors = [];
  const dom = new JSDOM(html, {
    url: BASE + '/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  installBrowserFetch(window, cookie);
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

const session = await loginClient();
const me = await session.client.request('/api/me', { token: session.data.token });
const campaign = (me.data.campaigns || []).find((c) => c.system === 'dnd5e');

{
  const { window, doc, errors } = makeDom(session.cookie);
  window.localStorage.setItem('gamemaster.campaignId', String(campaign.id));
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#campaign-select'));
  check('Session restaurée grâce au cookie HttpOnly', !!doc.querySelector('#campaign-select'), doc.body.innerHTML.slice(0, 200));
  check('Access token absent de localStorage', !window.localStorage.getItem('gamemaster.token'));
  check('Refresh token absent de localStorage', !window.localStorage.getItem('gamemaster.refresh_token'));
  window.location.hash = '#/characters';
  await waitFor(() => doc.querySelectorAll('.char-card').length > 0);
  check('Navigation après rafraîchissement transparent', doc.querySelectorAll('.char-card').length > 0);
  check('Aucune erreur JavaScript (succès)', errors.length === 0, errors.join(' | '));
}

{
  const { window, doc, errors } = makeDom(`${REFRESH_COOKIE}=${'a'.repeat(64)}`);
  window.eval(bundle);
  await waitFor(() => !!doc.querySelector('#auth-email'));
  check('Cookie invalide : retour à la connexion', !!doc.querySelector('#auth-email'), window.location.hash);
  check('Aucun jeton stocké après échec', !window.localStorage.getItem('gamemaster.token') && !window.localStorage.getItem('gamemaster.refresh_token'));
  check('Aucune erreur JavaScript (échec)', errors.filter((e) => !/401|Authentification|Session/.test(e)).length === 0, errors.join(' | '));
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed === results.length ? 0 : 1);
