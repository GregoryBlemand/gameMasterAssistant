// Suite API : rafraîchissement de `updated_at` de la campagne par ses enfants.
import { BASE } from '../lib/env.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

const login = await fetch(BASE + '/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'mj@exemple.test', password: 'motdepasse' })
}).then((r) => r.json());
if (!login.token) throw new Error('Connexion MJ impossible : ' + JSON.stringify(login));
const token = login.token;

async function api(path, { method = 'GET', body, contentType = 'application/ld+json' } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/ld+json',
      ...(body !== undefined ? { 'Content-Type': contentType } : {})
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

const campaignTime = async (id) =>
  Date.parse((await api(`/api/campaigns/${id}`)).data?.updated_at || '');
const strictlyAfter = async (before, id) => {
  const after = await campaignTime(id);
  return Number.isFinite(after) && after > before;
};

const me = await api('/api/me');
const campaigns = me.data.campaigns || [];
const dnd = campaigns.find((c) => c.system === 'dnd5e');
const cats = campaigns.find((c) => c.system === 'cats' && /Ronceval/.test(c.title || ''));
if (!dnd || !cats) throw new Error('Campagnes de test introuvables : ' + JSON.stringify(campaigns));

const created = [];

// ---- personnage
let before = await campaignTime(dnd.id);
await sleep(1100);
let res = await api('/api/characters', {
  method: 'POST',
  body: { campaign: `/api/campaigns/${dnd.id}`, name: 'Enfant Touch', race: 'Humain' }
});
check('Création d’un personnage acceptée', res.status === 201, JSON.stringify(res.data));
const characterId = res.data?.id;
if (characterId) created.push(['characters', characterId]);
check('Création d’un personnage rafraîchit la campagne', await strictlyAfter(before, dnd.id));

before = await campaignTime(dnd.id);
await sleep(1100);
res = await api(`/api/characters/${characterId}`, {
  method: 'PATCH',
  contentType: 'application/merge-patch+json',
  body: { personality: 'Modifié' }
});
check('Modification d’un personnage acceptée', res.status === 200, JSON.stringify(res.data));
check('Modification d’un personnage rafraîchit la campagne', await strictlyAfter(before, dnd.id));

// ---- PNJ
before = await campaignTime(dnd.id);
await sleep(1100);
res = await api('/api/npcs', {
  method: 'POST',
  body: { campaign: `/api/campaigns/${dnd.id}`, name: 'PNJ Touch', role: 'Témoin' }
});
check('Création d’un PNJ acceptée', res.status === 201, JSON.stringify(res.data));
const npcId = res.data?.id;
if (npcId) created.push(['npcs', npcId]);
check('Création d’un PNJ rafraîchit la campagne', await strictlyAfter(before, dnd.id));

// ---- scène
before = await campaignTime(dnd.id);
await sleep(1100);
res = await api('/api/scenes', {
  method: 'POST',
  body: { campaign: `/api/campaigns/${dnd.id}`, title: 'Scène Touch', order_index: 99 }
});
check('Création d’une scène acceptée', res.status === 201, JSON.stringify(res.data));
const sceneId = res.data?.id;
if (sceneId) created.push(['scenes', sceneId]);
check('Création d’une scène rafraîchit la campagne', await strictlyAfter(before, dnd.id));

// ---- quête
before = await campaignTime(dnd.id);
await sleep(1100);
res = await api('/api/quests', {
  method: 'POST',
  body: { campaign: `/api/campaigns/${dnd.id}`, title: 'Quête Touch' }
});
check('Création d’une quête acceptée', res.status === 201, JSON.stringify(res.data));
const questId = res.data?.id;
if (questId) created.push(['quests', questId]);
check('Création d’une quête rafraîchit la campagne', await strictlyAfter(before, dnd.id));

// ---- note (création, modification, suppression)
before = await campaignTime(dnd.id);
await sleep(1100);
res = await api('/api/notes', {
  method: 'POST',
  body: { campaign: `/api/campaigns/${dnd.id}`, title: 'Note Touch', content: 'test' }
});
check('Création d’une note acceptée', res.status === 201, JSON.stringify(res.data));
const noteId = res.data?.id;
check('Création d’une note rafraîchit la campagne', await strictlyAfter(before, dnd.id));

before = await campaignTime(dnd.id);
await sleep(1100);
res = await api(`/api/notes/${noteId}`, {
  method: 'PATCH',
  contentType: 'application/merge-patch+json',
  body: { content: 'modifié' }
});
check('Modification d’une note acceptée', res.status === 200, JSON.stringify(res.data));
check('Modification d’une note rafraîchit la campagne', await strictlyAfter(before, dnd.id));

before = await campaignTime(dnd.id);
await sleep(1100);
res = await api(`/api/notes/${noteId}`, { method: 'DELETE' });
check('Suppression d’une note acceptée', res.status === 204, JSON.stringify(res.data));
check('Suppression d’une note rafraîchit la campagne', await strictlyAfter(before, dnd.id));

// ---- isolation : une autre campagne n'est pas touchée
const catsBefore = await campaignTime(cats.id);
before = await campaignTime(dnd.id);
await sleep(1100);
res = await api('/api/notes', {
  method: 'POST',
  body: { campaign: `/api/campaigns/${dnd.id}`, title: 'Note isolation', content: '' }
});
const isolationNoteId = res.data?.id;
created.push(['notes', isolationNoteId]);
check('Créer une note ne touche pas les autres campagnes', (await campaignTime(cats.id)) === catsBefore);

// ---- réordonnancement des scènes (non-régression du contrôleur dédié)
const sceneList = await api(`/api/scenes?campaignId=${dnd.id}`);
const sceneIds = (sceneList.data.member || sceneList.data['hydra:member'] || [])
  .filter((s) => s.id !== sceneId)
  .slice(0, 3)
  .map((s) => s.id);
before = await campaignTime(dnd.id);
await sleep(1100);
res = await api('/api/scenes/reorder', { method: 'POST', body: { order: [...sceneIds, sceneId] } });
check('Réordonnancement accepté', res.status === 200, JSON.stringify(res.data));
check('Réordonnancement rafraîchit la campagne', await strictlyAfter(before, dnd.id));

// ---- nettoyage des enfants
for (const [resource, id] of created.reverse()) {
  if (!id) continue;
  const del = await api(`/api/${resource}/${id}`, { method: 'DELETE' });
  check(`Suppression ${resource}/${id}`, del.status === 204, JSON.stringify(del.data));
}

// ---- une campagne créée avec des enfants peut être supprimée sans boucle
res = await api('/api/campaigns', {
  method: 'POST',
  body: { title: 'Campagne jetable', description: '', setting: '', level_range: '', status: 'active', system: 'dnd5e' }
});
check('Création d’une campagne jetable', res.status === 201, JSON.stringify(res.data));
const tempCampaign = res.data?.id;
if (tempCampaign) {
  const child = await api('/api/npcs', {
    method: 'POST',
    body: { campaign: `/api/campaigns/${tempCampaign}`, name: 'PNJ jetable', role: '' }
  });
  check('Enfant ajouté à la campagne jetable', child.status === 201, JSON.stringify(child.data));
  const del = await api(`/api/campaigns/${tempCampaign}`, { method: 'DELETE' });
  check('Suppression d’une campagne avec enfants', del.status === 204, JSON.stringify(del.data));
  const gone = await api(`/api/campaigns/${tempCampaign}`);
  check('Campagne jetable bien supprimée', gone.status === 404, gone.status);
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed === results.length ? 0 : 1);
