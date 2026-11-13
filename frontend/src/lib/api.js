const BASE = '/api';
const TOKEN_KEY = 'gamemaster.token';
const REFRESH_KEY = 'gamemaster.refresh_token';
let refreshPromise = null;

function normalizeItem(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  if (item.id === undefined && item['@id']) {
    const match = String(item['@id']).match(/\/(\d+)$/);
    if (match) item.id = Number(match[1]);
  }
  return item;
}

function normalizeCollection(data) {
  if (Array.isArray(data)) return data.map(normalizeItem);
  if (data && Array.isArray(data['hydra:member'])) return data['hydra:member'].map(normalizeItem);
  if (data && Array.isArray(data.member)) return data.member.map(normalizeItem);
  return data;
}

function errorMessage(data, status) {
  if (!data) return `Erreur ${status}`;
  if (data.error) return data.error;
  if (Array.isArray(data.violations) && data.violations.length) {
    return data.violations
      .map((violation) => violation.message || violation.title)
      .filter(Boolean)
      .join(' ');
  }
  return data.detail || data.title || `Erreur ${status}`;
}

function makeError(data, status) {
  const error = new Error(errorMessage(data, status));
  error.status = status;
  error.data = data;
  return error;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/** Enregistre la paire access token / refresh token renvoyée par l'API. */
export function setSession(data) {
  setToken(data?.token || '');
  if (data?.refresh_token) localStorage.setItem(REFRESH_KEY, data.refresh_token);
  else localStorage.removeItem(REFRESH_KEY);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

/**
 * Rafraîchit l'access token à partir du refresh token. Une seule requête est
 * émise même si plusieurs appels échouent en 401 en parallèle.
 */
async function refreshAccessToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  refreshPromise ??= (async () => {
    try {
      const response = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken })
      });
      if (!response.ok) return false;
      const data = await response.json();
      if (!data?.token || !data?.refresh_token) return false;
      setSession(data);
      return true;
    } catch {
      return false;
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

async function request(path, { method = 'GET', body, collection = false, auth = true, retry = true } = {}) {
  const options = { method, headers: { Accept: 'application/ld+json' } };
  const token = getToken();
  if (auth && token) options.headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    options.headers['Content-Type'] =
      method === 'PATCH' ? 'application/merge-patch+json' : 'application/ld+json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${BASE}${path}`, options);
  } catch {
    const error = new Error('Impossible de joindre le serveur. Vérifiez qu’il est bien lancé.');
    error.status = 0;
    throw error;
  }

  if (response.status === 204) return null;

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth && token) {
      if (retry && (await refreshAccessToken())) {
        return request(path, { method, body, collection, auth, retry: false });
      }
      clearToken();
      window.dispatchEvent(new Event('auth:expired'));
    }
    throw makeError(data, response.status);
  }

  return collection ? normalizeCollection(data) : normalizeItem(data);
}

function withCampaign(campaignId, body) {
  return { ...body, campaign: `${BASE}/campaigns/${campaignId}` };
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),

  // Authentification
  register: (body) => request('/auth/register', { method: 'POST', body, auth: false }),
  login: (body) => request('/auth/login', { method: 'POST', body, auth: false }),
  verifyEmail: (token) =>
    request('/auth/verify-email', { method: 'POST', body: { token }, auth: false }),
  resendVerification: (email) =>
    request('/auth/resend-verification', { method: 'POST', body: { email }, auth: false }),
  forgotPassword: (email) =>
    request('/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
  resetPassword: (token, password) =>
    request('/auth/reset-password', { method: 'POST', body: { token, password }, auth: false }),
  logout: () =>
    request('/auth/logout', {
      method: 'POST',
      body: { refresh_token: getRefreshToken() },
      retry: false
    }),
  me: () => request('/me'),

  // Invitations
  createInvitation: (campaignId, body = {}) =>
    request(`/campaigns/${campaignId}/invitations`, { method: 'POST', body }),
  invitations: (campaignId) =>
    request(`/campaigns/${campaignId}/invitations`, { collection: true }),
  revokeInvitation: (campaignId, invitationId) =>
    request(`/campaigns/${campaignId}/invitations/${invitationId}`, { method: 'DELETE' }),
  invitation: (token) => request(`/invitations/${encodeURIComponent(token)}`, { auth: false }),
  acceptInvitation: (token) =>
    request(`/invitations/${encodeURIComponent(token)}/accept`, { method: 'POST', body: {} }),

  // Membres et propositions de fiches
  campaignMembers: (campaignId) =>
    request(`/campaigns/${campaignId}/members`, { collection: true }),
  updateMemberRole: (campaignId, userId, role) =>
    request(`/campaigns/${campaignId}/members/${userId}`, { method: 'PATCH', body: { role } }),
  removeMember: (campaignId, userId) =>
    request(`/campaigns/${campaignId}/members/${userId}`, { method: 'DELETE' }),
  assignCharacter: (characterId, userId) =>
    request(`/characters/${characterId}/assign`, { method: 'POST', body: { user_id: userId } }),
  proposeCharacter: (characterId, userId) =>
    request(`/characters/${characterId}/propose`, { method: 'POST', body: { user_id: userId } }),
  acceptCharacter: (characterId) =>
    request(`/characters/${characterId}/accept`, { method: 'POST', body: {} }),
  refuseCharacter: (characterId) =>
    request(`/characters/${characterId}/refuse`, { method: 'POST', body: {} }),

  // Référentiels
  gameSystems: () => request('/game-systems', { collection: true }),
  gameSystem: (id) => request(`/game-systems/${id}`),

  // Campagnes
  campaigns: () => request('/campaigns', { collection: true }),
  campaign: (id) => request(`/campaigns/${id}`),
  createCampaign: (body) => request('/campaigns', { method: 'POST', body }),
  updateCampaign: (id, body) => request(`/campaigns/${id}`, { method: 'PATCH', body }),
  deleteCampaign: (id) => request(`/campaigns/${id}`, { method: 'DELETE' }),

  overview: (id) => request(`/campaigns/${id}/overview`),
  fullCampaign: (id) => request(`/campaigns/${id}/full`),
  abilities: (id) => request(`/campaigns/${id}/abilities`, { collection: true }),

  // Fiches
  characters: (campaignId) =>
    request(`/characters?campaignId=${encodeURIComponent(campaignId)}`, { collection: true }),
  character: (id) => request(`/characters/${id}`),
  createCharacter: (campaignId, body) =>
    request('/characters', { method: 'POST', body: withCampaign(campaignId, body) }),
  updateCharacter: (id, body) => request(`/characters/${id}`, { method: 'PATCH', body }),
  deleteCharacter: (id) => request(`/characters/${id}`, { method: 'DELETE' }),

  npcs: (campaignId) =>
    request(`/npcs?campaignId=${encodeURIComponent(campaignId)}`, { collection: true }),
  createNpc: (campaignId, body) =>
    request('/npcs', { method: 'POST', body: withCampaign(campaignId, body) }),
  updateNpc: (id, body) => request(`/npcs/${id}`, { method: 'PATCH', body }),
  deleteNpc: (id) => request(`/npcs/${id}`, { method: 'DELETE' }),

  scenes: (campaignId) =>
    request(`/scenes?campaignId=${encodeURIComponent(campaignId)}`, { collection: true }),
  createScene: (campaignId, body) =>
    request('/scenes', { method: 'POST', body: withCampaign(campaignId, body) }),
  updateScene: (id, body) => request(`/scenes/${id}`, { method: 'PATCH', body }),
  deleteScene: (id) => request(`/scenes/${id}`, { method: 'DELETE' }),
  reorderScenes: (order) => request('/scenes/reorder', { method: 'POST', body: { order } }),

  quests: (campaignId) =>
    request(`/quests?campaignId=${encodeURIComponent(campaignId)}`, { collection: true }),
  createQuest: (campaignId, body) =>
    request('/quests', { method: 'POST', body: withCampaign(campaignId, body) }),
  updateQuest: (id, body) => request(`/quests/${id}`, { method: 'PATCH', body }),
  deleteQuest: (id) => request(`/quests/${id}`, { method: 'DELETE' }),

  notes: (campaignId) =>
    request(`/notes?campaignId=${encodeURIComponent(campaignId)}`, { collection: true }),
  createNote: (campaignId, body) =>
    request('/notes', { method: 'POST', body: withCampaign(campaignId, body) }),
  updateNote: (id, body) => request(`/notes/${id}`, { method: 'PATCH', body }),
  deleteNote: (id) => request(`/notes/${id}`, { method: 'DELETE' })
};
