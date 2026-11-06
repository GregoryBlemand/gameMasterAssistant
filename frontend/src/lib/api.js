const BASE = '/api';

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

async function request(path, { method = 'GET', body, collection = false } = {}) {
  const options = { method, headers: { Accept: 'application/ld+json' } };
  if (body !== undefined) {
    options.headers['Content-Type'] =
      method === 'PATCH' ? 'application/merge-patch+json' : 'application/ld+json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${BASE}${path}`, options);
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez qu’il est bien lancé.');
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
    throw new Error(errorMessage(data, response.status));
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

  gameSystems: () => request('/game-systems', { collection: true }),
  gameSystem: (id) => request(`/game-systems/${id}`),

  campaigns: () => request('/campaigns', { collection: true }),
  campaign: (id) => request(`/campaigns/${id}`),
  createCampaign: (body) => request('/campaigns', { method: 'POST', body }),
  updateCampaign: (id, body) => request(`/campaigns/${id}`, { method: 'PATCH', body }),
  deleteCampaign: (id) => request(`/campaigns/${id}`, { method: 'DELETE' }),

  overview: (id) => request(`/campaigns/${id}/overview`),
  fullCampaign: (id) => request(`/campaigns/${id}/full`),
  abilities: (id) => request(`/campaigns/${id}/abilities`, { collection: true }),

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
