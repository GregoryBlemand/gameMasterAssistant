const BASE = '/api';

async function request(path, { method = 'GET', body } = {}) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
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
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(data?.error || `Erreur ${response.status}`);
  }
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),

  campaigns: () => request('/campaigns'),
  campaign: (id) => request(`/campaigns/${id}`),
  createCampaign: (body) => request('/campaigns', { method: 'POST', body }),
  updateCampaign: (id, body) => request(`/campaigns/${id}`, { method: 'PATCH', body }),
  deleteCampaign: (id) => request(`/campaigns/${id}`, { method: 'DELETE' }),

  overview: (id) => request(`/campaigns/${id}/overview`),
  fullCampaign: (id) => request(`/campaigns/${id}/full`),
  abilities: (id) => request(`/campaigns/${id}/abilities`),

  characters: (campaignId) => request(`/campaigns/${campaignId}/characters`),
  character: (id) => request(`/characters/${id}`),
  createCharacter: (campaignId, body) =>
    request(`/campaigns/${campaignId}/characters`, { method: 'POST', body }),
  updateCharacter: (id, body) => request(`/characters/${id}`, { method: 'PATCH', body }),
  deleteCharacter: (id) => request(`/characters/${id}`, { method: 'DELETE' }),

  npcs: (campaignId) => request(`/campaigns/${campaignId}/npcs`),
  createNpc: (campaignId, body) =>
    request(`/campaigns/${campaignId}/npcs`, { method: 'POST', body }),
  updateNpc: (id, body) => request(`/npcs/${id}`, { method: 'PATCH', body }),
  deleteNpc: (id) => request(`/npcs/${id}`, { method: 'DELETE' }),

  scenes: (campaignId) => request(`/campaigns/${campaignId}/scenes`),
  createScene: (campaignId, body) =>
    request(`/campaigns/${campaignId}/scenes`, { method: 'POST', body }),
  updateScene: (id, body) => request(`/scenes/${id}`, { method: 'PATCH', body }),
  deleteScene: (id) => request(`/scenes/${id}`, { method: 'DELETE' }),
  reorderScenes: (order) => request('/scenes/reorder', { method: 'POST', body: { order } }),

  quests: (campaignId) => request(`/campaigns/${campaignId}/quests`),
  createQuest: (campaignId, body) =>
    request(`/campaigns/${campaignId}/quests`, { method: 'POST', body }),
  updateQuest: (id, body) => request(`/quests/${id}`, { method: 'PATCH', body }),
  deleteQuest: (id) => request(`/quests/${id}`, { method: 'DELETE' }),

  notes: (campaignId) => request(`/campaigns/${campaignId}/notes`),
  createNote: (campaignId, body) =>
    request(`/campaigns/${campaignId}/notes`, { method: 'POST', body }),
  updateNote: (id, body) => request(`/notes/${id}`, { method: 'PATCH', body }),
  deleteNote: (id) => request(`/notes/${id}`, { method: 'DELETE' })
};
