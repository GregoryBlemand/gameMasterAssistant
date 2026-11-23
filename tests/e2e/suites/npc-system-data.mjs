// Suite API : fiches système optionnelles des PNJ (lot C P10).
import { BASE } from '../lib/env.mjs';

const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

async function login(email, password = 'motdepasse') {
  const data = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  }).then((r) => r.json());
  if (!data.token) throw new Error(`Connexion impossible pour ${email} : ${JSON.stringify(data)}`);
  return data.token;
}

const gmToken = await login('mj@exemple.test');
const playerToken = await login('pj@exemple.test');

async function api(path, { token = gmToken, method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/ld+json',
      ...(body !== undefined
        ? { 'Content-Type': method === 'PATCH' ? 'application/merge-patch+json' : 'application/ld+json' }
        : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

const created = [];
const createNpc = async (campaignId, payload) => {
  const res = await api('/api/npcs', {
    method: 'POST',
    body: { campaign: `/api/campaigns/${campaignId}`, ...payload }
  });
  if (res.data?.id) created.push(res.data.id);
  return res;
};
const patchNpc = (id, payload) => api(`/api/npcs/${id}`, { method: 'PATCH', body: payload });

const campaigns = (await api('/api/campaigns')).data;
const campaignFor = (system) =>
  (Array.isArray(campaigns) ? campaigns : campaigns?.member || []).find((item) => item.system === system);
const dnd = campaignFor('dnd5e');
const cats = campaignFor('cats');
const cyberpunk = campaignFor('cyberpunk');
check('Campagnes des trois systèmes disponibles', !!dnd && !!cats && !!cyberpunk, [dnd?.id, cats?.id, cyberpunk?.id].join(' | '));

// ---- PNJ historiques : champs absents = valeurs neutres, jamais obligatoires
const seeded = (await api(`/api/npcs?campaignId=${dnd?.id}`)).data;
const seededList = Array.isArray(seeded) ? seeded : seeded?.member || [];
check('PNJ seedés lisibles sans données système', seededList.length > 0, String(seededList.length));
check(
  'PNJ historiques : tableau système vide et colonnes first-class nulles',
  seededList.every((npc) => Array.isArray(npc.system_data) && npc.system_data.length === 0 && npc.armor_class == null && npc.initiative_bonus == null),
  JSON.stringify(seededList[0])
);
check('Système hérité exposé sur chaque PNJ', seededList.every((npc) => npc.system === 'dnd5e'), JSON.stringify(seededList[0]?.system));
check('Secrets MJ toujours exposés au MJ', seededList.every((npc) => typeof npc.secret === 'string'), JSON.stringify(Object.keys(seededList[0] || {})));

// ---- Création minimale : seul le nom est requis
let res = await createNpc(dnd?.id, { name: 'PNJ minimal' });
check('Création avec le nom seul acceptée (201)', res.status === 201, JSON.stringify(res.data));
check(
  'Aucune valeur par défaut injectée à la création',
  res.status === 201 && JSON.stringify(res.data?.system_data) === '[]' && res.data?.armor_class == null && res.data?.initiative_bonus == null,
  JSON.stringify(res.data)
);
const minimalId = res.data?.id;

// ---- D&D : validation partielle sans valeurs par défaut PJ
res = await patchNpc(minimalId, { system_data: { level: 3, dex: 14 }, armor_class: 15, initiative_bonus: 2 });
check('Fiche D&D partielle acceptée', res.status === 200 && res.data?.system_data?.level === 3 && res.data?.system_data?.dex === 14, JSON.stringify(res.data));
check('Champs first-class persistés', res.data?.armor_class === 15 && res.data?.initiative_bonus === 2, JSON.stringify(res.data));
check('Clés non fournies absentes de la fiche', Object.keys(res.data?.system_data || {}).length === 2, JSON.stringify(res.data?.system_data));
check('Fiche système ne contient aucun secret MJ', !JSON.stringify(res.data?.system_data || {}).includes('secret'), JSON.stringify(res.data?.system_data));

res = await patchNpc(minimalId, { system_data: { level: 0 } });
check('Valeur D&D hors bornes refusée (422)', res.status === 422 && /niveau/i.test(JSON.stringify(res.data)), JSON.stringify(res.data));

res = await patchNpc(minimalId, { system_data: { dex: 99 } });
check('Caractéristique D&D hors bornes refusée (422)', res.status === 422 && /dex/i.test(JSON.stringify(res.data)), JSON.stringify(res.data));

// ---- D&C : {costaud: 1} serait invalide pour un PJ (cœur par défaut 6)
res = await createNpc(cats?.id, { name: 'Chat optionnel', role: 'Toits', system_data: { costaud: 1 } });
check('Fiche D&C partielle acceptée sans valeurs PJ', res.status === 201 && res.data?.system_data?.costaud === 1, JSON.stringify(res.data));
const catsNpcId = res.data?.id;
res = await patchNpc(catsNpcId, { system_data: { costaud: 9 } });
check('Qualité D&C hors bornes refusée (422)', res.status === 422 && /Costaud/.test(JSON.stringify(res.data)), JSON.stringify(res.data));

// ---- Cyberpunk : {body: 4} serait invalide pour un PJ (PV par défaut 25)
res = await createNpc(cyberpunk?.id, { name: 'Edgerunner optionnel', role: 'Solo', system_data: { body: 4 } });
check('Fiche Cyberpunk partielle acceptée sans valeurs PJ', res.status === 201 && res.data?.system_data?.body === 4, JSON.stringify(res.data));
const cyberNpcId = res.data?.id;
res = await patchNpc(cyberNpcId, { system_data: { role: 'Inconnu' } });
check('Rôle Cyberpunk inconnu refusé (422)', res.status === 422 && /rôle/i.test(JSON.stringify(res.data)), JSON.stringify(res.data));
res = await patchNpc(cyberNpcId, { system_data: { role: 'Solo' } });
check('Rôle Cyberpunk valide accepté', res.status === 200 && res.data?.system_data?.role === 'Solo', JSON.stringify(res.data));

// ---- Fiche vidée : redevient un PNJ sans données
res = await patchNpc(minimalId, { system_data: {} });
check('Vidage complet de la fiche accepté', res.status === 200 && JSON.stringify(res.data?.system_data) === '[]', JSON.stringify(res.data));

// ---- Verrouillage du système : seules les fiches renseignées bloquent
// Campagne dédiée : les campagnes seedées contiennent des PJ qui verrouillent
// déjà le système, indépendamment des PNJ.
res = await api('/api/campaigns', {
  method: 'POST',
  body: { title: 'Campagne verrou PNJ', description: '', setting: '', level_range: '', status: 'active', system: 'dnd5e' }
});
check('Campagne de test du verrou créée', res.status === 201, JSON.stringify(res.data));
const lockCampaignId = res.data?.id;
const lockNpc = await createNpc(lockCampaignId, { name: 'Gardien du verrou' });
check('PNJ sans données créé dans la campagne de test', lockNpc.status === 201, JSON.stringify(lockNpc.data));
res = await api(`/api/campaigns/${lockCampaignId}`, { method: 'PATCH', body: { system: 'cats' } });
check('Système modifiable quand aucun PNJ n’a de données', res.status === 200, JSON.stringify(res.data));
res = await api(`/api/campaigns/${lockCampaignId}`, { method: 'PATCH', body: { system: 'dnd5e' } });
check('Retour au système initial accepté', res.status === 200, JSON.stringify(res.data));
res = await patchNpc(lockNpc.data?.id, { system_data: { level: 2 } });
check('Fiche partielle acceptée dans la campagne de test', res.status === 200, JSON.stringify(res.data));
res = await api(`/api/campaigns/${lockCampaignId}`, { method: 'PATCH', body: { system: 'cats' } });
check('Système verrouillé dès qu’un PNJ a des données (422)', res.status === 422 && /données système/.test(JSON.stringify(res.data)), JSON.stringify(res.data));

// ---- Secret MJ : un PJ ne lit pas les PNJ de la campagne
res = await api(`/api/npcs?campaignId=${dnd?.id}`, { token: playerToken });
check('PJ sans droits ne listent pas les PNJ', res.status === 403, String(res.status));

// ---- Nettoyage
for (const id of created) {
  await api(`/api/npcs/${id}`, { method: 'DELETE' });
}
if (lockCampaignId) {
  await api(`/api/campaigns/${lockCampaignId}`, { method: 'DELETE' });
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed === results.length ? 0 : 1);
