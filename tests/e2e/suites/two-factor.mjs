// Suite : activation, challenge, codes de secours, limitation et reset 2FA.
import fs from 'node:fs';
import path from 'node:path';
import { MAIL_DIR } from '../lib/env.mjs';
import { createApiClient, refreshCookieFrom } from '../lib/session.mjs';
import { totp } from '../lib/totp.mjs';

const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

const api = createApiClient();
const call = (route, options = {}) => api.request(route, options);
const password = 'motdepasse';
const newPassword = 'nouveaumotdepasse';
const suffix = Date.now();

function mailFiles(email) {
  if (!fs.existsSync(MAIL_DIR)) return [];
  return fs
    .readdirSync(MAIL_DIR)
    .filter((name) => name.endsWith('.eml'))
    .map((name) => path.join(MAIL_DIR, name))
    .filter((file) => fs.readFileSync(file, 'utf8').includes(email))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
}

function mailToken(email, kind) {
  for (const file of mailFiles(email)) {
    const match = fs.readFileSync(file, 'utf8').match(new RegExp(`${kind}/([0-9a-f]{64})`));
    if (match) return match[1];
  }
  return null;
}

function mailContains(email, text) {
  return mailFiles(email).some((file) => fs.readFileSync(file, 'utf8').includes(text));
}

function wrongCode(secret) {
  return String((Number(totp(secret)) + 111_111) % 1_000_000).padStart(6, '0');
}

async function registerVerified(email, displayName) {
  const created = await call('/api/auth/register', {
    method: 'POST',
    body: { email, password, display_name: displayName }
  });
  const verificationToken = mailToken(email, 'verify-email');
  const verified = verificationToken
    ? await call('/api/auth/verify-email', { method: 'POST', body: { token: verificationToken } })
    : { status: 0, data: null, cookie: () => null };
  return { created, verificationToken, verified, token: verified.data?.token || '', cookie: verified.cookie() };
}

async function activate(token) {
  const challenge = await call('/api/auth/2fa/enable', { method: 'POST', body: {}, token });
  const secret = challenge.data?.secret || '';
  const confirmation = await call('/api/auth/2fa/confirm', {
    method: 'POST',
    body: { challenge_token: challenge.data?.challenge_token, code: totp(secret) },
    token
  });
  return { challenge, secret, confirmation };
}

async function challengeLogin(email, expectedPassword = password) {
  return call('/api/auth/login', { method: 'POST', body: { email, password: expectedPassword } });
}

// ---------------------------------------------------------------------------
// Compte A : parcours complet activation → challenge → secours → désactivation.
// ---------------------------------------------------------------------------
const emailA = `2fa-a-${suffix}@exemple.test`;
const accountA = await registerVerified(emailA, 'MJ 2FA');
check('Inscription du compte A', accountA.created.status === 201, JSON.stringify(accountA.created.data));
check('Email de vérification du compte A', Boolean(accountA.verificationToken));
check('Vérification du compte A avec session', accountA.verified.status === 200 && Boolean(accountA.token));

let tokenA = accountA.token;
const meBefore = await call('/api/me', { token: tokenA });
check('2FA désactivée initialement', meBefore.status === 200 && meBefore.data?.two_factor_enabled === false);
check('Aucun secret exposé dans /api/me', !JSON.stringify(meBefore.data).includes('secret'));

const setup = await call('/api/auth/2fa/enable', { method: 'POST', body: {}, token: tokenA });
check('Activation : challenge émis', setup.status === 200 && /^[0-9a-f]{64}$/.test(setup.data?.challenge_token || ''));
check('Activation : secret Base32', /^[A-Z2-7]{32}$/.test(setup.data?.secret || ''));
check(
  'Activation : URI otpauth conforme',
  (setup.data?.otpauth_url || '').includes('otpauth://totp/') &&
    (setup.data?.otpauth_url || '').includes(`secret=${setup.data?.secret}`) &&
    (setup.data?.otpauth_url || '').includes('period=30'),
  setup.data?.otpauth_url
);
check('Activation : secret absent de /api/me', !JSON.stringify((await call('/api/me', { token: tokenA })).data).includes(setup.data?.secret));

const secretA = setup.data?.secret || '';
const challengeA = setup.data?.challenge_token || '';
const badConfirm = await call('/api/auth/2fa/confirm', {
  method: 'POST',
  body: { challenge_token: challengeA, code: wrongCode(secretA) },
  token: tokenA
});
check('Mauvais code d’activation refusé', badConfirm.status === 400 && badConfirm.data?.code === 'invalid_2fa_code', JSON.stringify(badConfirm.data));

const confirm = await call('/api/auth/2fa/confirm', {
  method: 'POST',
  body: { challenge_token: challengeA, code: totp(secretA) },
  token: tokenA
});
check('Confirmation avec un code valide', confirm.status === 200 && Boolean(confirm.data?.token), JSON.stringify(confirm.data));
check('Confirmation : 10 codes de secours uniques', Array.isArray(confirm.data?.recovery_codes) && confirm.data.recovery_codes.length === 10 && new Set(confirm.data.recovery_codes).size === 10);
check('Confirmation : cookie de session renouvelé', Boolean(refreshCookieFrom(confirm)));
check('Email de sécurité « activée »', mailContains(emailA, 'activée sur votre compte'));

tokenA = confirm.data?.token || tokenA;
const meEnabled = await call('/api/me', { token: tokenA });
check('État 2FA exposé dans /api/me', meEnabled.data?.two_factor_enabled === true);
check('Date de configuration exposée', typeof meEnabled.data?.two_factor_configured_at === 'string');
check('Secret jamais exposé après activation', !JSON.stringify(meEnabled.data).includes(secretA));

const loginA = await challengeLogin(emailA);
check('Login avec 2FA : challenge renvoyé', loginA.status === 200 && loginA.data?.two_factor_required === true);
check('Login avec 2FA : aucun access token', !loginA.data?.token);
check('Login avec 2FA : aucun cookie posé', !loginA.headers.get('set-cookie'));
check('Challenge de login opaque', /^[0-9a-f]{64}$/.test(loginA.data?.challenge_token || ''));

const badVerify = await call('/api/auth/2fa/verify', {
  method: 'POST',
  body: { challenge_token: loginA.data?.challenge_token, code: wrongCode(secretA) }
});
check('Mauvais code de challenge refusé', badVerify.status === 400 && badVerify.data?.code === 'invalid_2fa_code', JSON.stringify(badVerify.data));

const verifiedLogin = await call('/api/auth/2fa/verify', {
  method: 'POST',
  body: { challenge_token: loginA.data?.challenge_token, code: totp(secretA) }
});
check('Challenge validé par TOTP', verifiedLogin.status === 200 && Boolean(verifiedLogin.data?.token), JSON.stringify(verifiedLogin.data));
check('Challenge validé : cookie posé', Boolean(refreshCookieFrom(verifiedLogin)));
tokenA = verifiedLogin.data?.token || tokenA;
check('/api/me après challenge', (await call('/api/me', { token: tokenA })).status === 200);

const recoveryCodes = confirm.data?.recovery_codes || [];
const recoveryLogin = await challengeLogin(emailA);
const recoveryVerify = await call('/api/auth/2fa/verify', {
  method: 'POST',
  body: { challenge_token: recoveryLogin.data?.challenge_token, code: recoveryCodes[0] }
});
check('Code de secours accepté', recoveryVerify.status === 200 && Boolean(recoveryVerify.data?.token), JSON.stringify(recoveryVerify.data));

const replayLogin = await challengeLogin(emailA);
const replay = await call('/api/auth/2fa/verify', {
  method: 'POST',
  body: { challenge_token: replayLogin.data?.challenge_token, code: recoveryCodes[0] }
});
check('Code de secours déjà utilisé refusé', replay.status === 400 && replay.data?.code === 'invalid_2fa_code', JSON.stringify(replay.data));

tokenA = recoveryVerify.data?.token || tokenA;
// Le TOTP vient d'être consommé par le challenge de connexion : utiliser un
// code de secours encore intact pour la régénération (anti-rejeu TOTP).
const regenerated = await call('/api/auth/2fa/recovery-codes', {
  method: 'POST',
  body: { password, code: recoveryCodes[1] },
  token: tokenA
});
check('Régénération des codes de secours', regenerated.status === 200 && regenerated.data?.recovery_codes?.length === 10, JSON.stringify(regenerated.data));
check('Anciens codes invalidés par la régénération', !JSON.stringify(regenerated.data).includes(recoveryCodes[1]));
check('Email de sécurité « régénérés »', mailContains(emailA, 'régénérés'));

const disabled = await call('/api/auth/2fa/disable', {
  method: 'POST',
  body: { password, code: regenerated.data?.recovery_codes?.[0] || recoveryCodes[2] },
  token: tokenA
});
check('Désactivation par mot de passe + code', disabled.status === 200 && disabled.data?.user?.two_factor_enabled === false, JSON.stringify(disabled.data));
check('Désactivation : nouveau cookie posé', Boolean(refreshCookieFrom(disabled)));
check('Email de sécurité « désactivée »', mailContains(emailA, 'désactivée sur votre compte'));
tokenA = disabled.data?.token || tokenA;
check('2FA inactive après désactivation', (await call('/api/me', { token: tokenA })).data?.two_factor_enabled === false);
const directLoginA = await challengeLogin(emailA);
check('Login direct après désactivation', directLoginA.status === 200 && Boolean(directLoginA.data?.token) && !directLoginA.data?.two_factor_required);

// ---------------------------------------------------------------------------
// Compte B : limitation des tentatives puis reset de mot de passe.
// ---------------------------------------------------------------------------
const emailB = `2fa-b-${suffix}@exemple.test`;
const accountB = await registerVerified(emailB, 'Joueur 2FA');
check('Inscription du compte B', accountB.created.status === 201);
const activatedB = await activate(accountB.token);
check('Activation du compte B', activatedB.confirmation.status === 200 && activatedB.confirmation.data?.user?.two_factor_enabled === true, JSON.stringify(activatedB.confirmation.data));

const tokenBBeforeReset = activatedB.confirmation.data?.token || '';
const cookieBBeforeReset = refreshCookieFrom(activatedB.confirmation) || '';
const secretB = activatedB.secret;
const limitLogin = await challengeLogin(emailB);
check('Challenge du compte B émis', limitLogin.status === 200 && Boolean(limitLogin.data?.challenge_token));

let limitedStatus = 0;
let limitedHeaders = null;
for (let attempt = 0; attempt < 6; ++attempt) {
  const response = await call('/api/auth/2fa/verify', {
    method: 'POST',
    body: { challenge_token: limitLogin.data?.challenge_token, code: wrongCode(secretB) }
  });
  if (attempt === 5) {
    limitedStatus = response.status;
    limitedHeaders = response.headers;
  } else {
    check(`Tentative ${attempt + 1} : code invalide`, response.status === 400 && response.data?.code === 'invalid_2fa_code', JSON.stringify(response.data));
  }
}
check('6e tentative : 429', limitedStatus === 429, String(limitedStatus));
check('429 accompagné de Retry-After', Boolean(limitedHeaders?.get('retry-after')));
const blockedValid = await call('/api/auth/2fa/verify', {
  method: 'POST',
  body: { challenge_token: limitLogin.data?.challenge_token, code: totp(secretB) }
});
check('Code valide bloqué pendant la fenêtre', blockedValid.status === 429, JSON.stringify(blockedValid.data));

const forgot = await call('/api/auth/forgot-password', { method: 'POST', body: { email: emailB } });
check('Demande de reset acceptée', forgot.status === 202);
const resetToken = mailToken(emailB, 'reset-password');
check('Jeton de reset trouvé', Boolean(resetToken));
const reset = await call('/api/auth/reset-password', {
  method: 'POST',
  body: { token: resetToken, password: newPassword }
});
check('Reset du mot de passe', reset.status === 200 && Boolean(reset.data?.token), JSON.stringify(reset.data));
check('Reset : 2FA révoquée', reset.data?.user?.two_factor_enabled === false);
check('Reset : email de sécurité envoyé', mailContains(emailB, 'réinitialisée'));

const oldSession = await call('/api/me', { token: tokenBBeforeReset });
check('Ancien access token révoqué', oldSession.status === 401, String(oldSession.status));
const oldRefresh = createApiClient(cookieBBeforeReset);
const oldCookieCheck = await oldRefresh.request('/api/auth/refresh', { method: 'POST', body: {} });
check('Ancien cookie de refresh révoqué', oldCookieCheck.status === 401, String(oldCookieCheck.status));

const loginBAfterReset = await challengeLogin(emailB, newPassword);
check('Login direct après reset', loginBAfterReset.status === 200 && Boolean(loginBAfterReset.data?.token) && !loginBAfterReset.data?.two_factor_required, JSON.stringify(loginBAfterReset.data));
check('Compte B repart sans 2FA', (await call('/api/me', { token: loginBAfterReset.data?.token })).data?.two_factor_enabled === false);

const failed = results.filter((result) => !result.ok);
if (failed.length) {
  console.error(`\n${failed.length}/${results.length} contrôle(s) en échec : ${failed.map((result) => result.label).join(', ')}`);
  process.exit(1);
}
console.log(`\n${results.length}/${results.length} contrôles 2FA réussis`);
