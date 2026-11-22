// Suite : image de production démarrée (T-PROD-E2E-01).
// Cible un déploiement déjà lancé (docker compose --env-file .env.prod -f compose.prod.yaml up -d).
// Ne démarre aucun serveur, n'écrit aucun email et ne crée aucune donnée.
import { BASE } from '../lib/env.mjs';
import { REFRESH_COOKIE, createApiClient } from '../lib/session.mjs';

const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

const TIMEOUT = Number(process.env.E2E_HTTP_TIMEOUT || 10_000);
async function get(path) {
  const response = await fetch(`${BASE}${path}`, {
    headers: { Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
    signal: AbortSignal.timeout(TIMEOUT)
  });
  return { status: response.status, headers: response.headers, text: await response.text() };
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

console.log(`▶ Production ciblée : ${BASE}`);

// ---- proxy et application -----------------------------------------------------
const proxyHealth = await get('/health');
check('Proxy /health répond 200', proxyHealth.status === 200, `statut ${proxyHealth.status}`);
check('Proxy /health annonce ok', proxyHealth.text.includes('ok'), proxyHealth.text.slice(0, 200));

const appHealth = await get('/api/health');
const appHealthData = parseJson(appHealth.text);
check('Application /api/health répond 200', appHealth.status === 200, `statut ${appHealth.status}`);
check('Application /api/health annonce ok', appHealthData?.ok === true, appHealth.text.slice(0, 200));

// ---- bundle frontend servi par l'image ---------------------------------------
const shell = await get('/');
check('Coquille / répond 200', shell.status === 200, `statut ${shell.status}`);
check('Coquille référence /build/app.js', shell.text.includes('/build/app.js'));
check('Coquille référence /build/app.css', shell.text.includes('/build/app.css'));

for (const asset of ['/build/app.js', '/build/app.css']) {
  const response = await get(asset);
  check(`Asset ${asset} répond 200`, response.status === 200, `statut ${response.status}`);
  check(`Asset ${asset} n'est pas vide`, response.text.length > 0);
}

// ---- surface d'API publique / protégée ---------------------------------------
const docs = await get('/api/docs');
check('/api/docs est protégé en anonyme', docs.status === 401, `statut ${docs.status}`);
const me = await get('/api/me');
check('/api/me est protégé en anonyme', me.status === 401, `statut ${me.status}`);

// ---- absence de comptes de démonstration -------------------------------------
const api = createApiClient();
for (const email of ['mj@exemple.test', 'pj@exemple.test']) {
  const response = await api.request('/api/auth/login', {
    method: 'POST',
    authorized: false,
    body: { email, password: 'motdepasse' }
  });
  check(`Compte démo ${email} absent`, response.status !== 200 && !response.data?.token, `statut ${response.status}`);
}

// ---- connexion avec un compte vérifié non-démo --------------------------------
const prodEmail = process.env.PROD_TEST_EMAIL || '';
const prodPassword = process.env.PROD_TEST_PASSWORD || '';
if (!prodEmail || !prodPassword) {
  check('Compte de test de production renseigné', false, 'Définissez PROD_TEST_EMAIL et PROD_TEST_PASSWORD.');
} else {
  const login = await api.request('/api/auth/login', {
    method: 'POST',
    authorized: false,
    body: { email: prodEmail, password: prodPassword }
  });
  check('Connexion du compte non-démo', login.status === 200 && !!login.data?.token, `statut ${login.status}`);

  const rawCookie = login.headers.get('set-cookie') || '';
  check(`Cookie ${REFRESH_COOKIE} posé`, rawCookie.includes(`${REFRESH_COOKIE}=`), rawCookie.slice(0, 160));
  check('Cookie de refresh HttpOnly', /httponly/i.test(rawCookie));
  check('Cookie de refresh limité à /api/auth', /path=\/api\/auth/i.test(rawCookie));
  check('Cookie de refresh SameSite=Strict', /samesite=strict/i.test(rawCookie));
  if (BASE.startsWith('https://')) {
    check('Cookie de refresh Secure en HTTPS', /secure/i.test(rawCookie));
  }

  const authenticated = await api.request('/api/me', { token: login.data.token });
  check('/api/me avec le compte non-démo', authenticated.status === 200, `statut ${authenticated.status}`);
  check('Identité retournée conforme', authenticated.data?.email === prodEmail, JSON.stringify(authenticated.data?.email));
}

const failed = results.filter((result) => !result.ok);
if (failed.length) {
  console.error(`\n${failed.length}/${results.length} contrôle(s) en échec : ${failed.map((result) => result.label).join(', ')}`);
  process.exit(1);
}
console.log(`\n${results.length}/${results.length} contrôles de production réussis (${BASE})`);
