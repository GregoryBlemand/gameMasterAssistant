import { BASE } from './env.mjs';

export const REFRESH_COOKIE = 'gma_refresh';

/** Extrait la valeur du cookie de session d'une réponse (Node fetch n'a pas de jar). */
export function refreshCookieFrom(response) {
  const raw = response.headers.get('set-cookie') || '';
  const match = raw.match(new RegExp(`(?:^|,\\s*)${REFRESH_COOKIE}=([^;,]*)`));
  if (!match || !match[1]) return null;
  return `${REFRESH_COOKIE}=${match[1]}`;
}

/** Symfony efface un cookie avec la valeur « deleted » et Max-Age=0. */
function isClearedRefreshCookie(response) {
  const raw = response.headers.get('set-cookie') || '';
  return raw.includes(`${REFRESH_COOKIE}=deleted`) || /Max-Age=0(?:;|$)/i.test(raw);
}

/** Client API Node avec un minuscule jar pour le cookie HttpOnly. */
export function createApiClient(initialCookie = '') {
  let cookie = initialCookie;

  async function request(path, { method = 'GET', body, token, headers = {} } = {}) {
    const finalHeaders = {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers
    };
    const response = await fetch(`${BASE}${path}`, {
      method,
      headers: finalHeaders,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const updated = refreshCookieFrom(response);
    if (updated) {
      cookie = isClearedRefreshCookie(response) ? '' : updated;
    }
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: response.status, data, headers: response.headers, cookie: () => cookie };
  }

  return {
    request,
    get cookie() {
      return cookie;
    },
    set cookie(value) {
      cookie = value;
    }
  };
}

/**
 * Installe un fetch dans un window JSDOM qui transmet et met à jour le cookie
 * HttpOnly, tout en résolvant les URLs relatives vers le serveur de test.
 */
export function installBrowserFetch(window, initialCookie = '') {
  let cookie = initialCookie;
  // Le frontend conserve son access token en mémoire : on observe les en-têtes
  // Bearer qu'il émet pour permettre aux appels API directs des suites de
  // suivre le jeton courant après un rafraîchissement transparent.
  let accessToken = '';

  window.fetch = async (input, options = {}) => {
    const url = typeof input === 'string' && input.startsWith('/') ? `${BASE}${input}` : input;
    const headers = new Headers(options.headers || {});
    const authorization = headers.get('Authorization');
    if (authorization?.startsWith('Bearer ')) {
      accessToken = authorization.slice(7);
    }
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (cookie) headers.set('Cookie', cookie);

    const response = await fetch(url, { ...options, headers });
    const updated = refreshCookieFrom(response);
    if (updated) {
      cookie = isClearedRefreshCookie(response) ? '' : updated;
    }
    return response;
  };

  return {
    get cookie() {
      return cookie;
    },
    set cookie(value) {
      cookie = value;
    },
    get token() {
      return accessToken;
    }
  };
}

/** Connexion API renvoyant le cookie à utiliser dans les suites navigateur. */
export async function loginCookie(email, password = 'motdepasse') {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await response.json();
  if (!response.ok || !data?.token) {
    throw new Error(`Connexion ${email} impossible : ${JSON.stringify(data)}`);
  }
  return { token: data.token, cookie: refreshCookieFrom(response) };
}
