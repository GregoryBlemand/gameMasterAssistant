// Suite : gestion des membres par le MJ (rôles, retrait, assignation des fiches).
//
// Couvre l'API (droits du propriétaire, co-MJ, protection du propriétaire,
// assignation/libération, retrait d'un membre et libération de ses fiches)
// puis le parcours de la modale « Membres & fiches » dans le navigateur simulé.
import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';
import { loginCookie, installBrowserFetch } from '../lib/session.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

async function login(email) {
  return loginCookie(email);
}

function client(getToken) {
  return async function api(path, { method = 'GET', body, contentType = 'application/ld+json' } = {}) {
    const token = getToken();
    const response = await fetch(BASE + path, {
      method,
      headers: {
        Accept: 'application/ld+json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': contentType } : {})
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
  };
}

const gmAuth = await login('mj@exemple.test');
const playerAuth = await login('pj@exemple.test');
let gmSession;
const gm = client(() => gmSession?.token || gmAuth.token);
const player = client(() => playerAuth.token);

const gmMe = (await gm('/api/me')).data;
const playerMe = (await player('/api/me')).data;
const playerId = playerMe.id;
const playerName = playerMe.display_name;

const dnd = (gmMe.campaigns || []).find((campaign) => campaign.system === 'dnd5e');
if (!dnd) throw new Error('Campagne D&D introuvable : ' + JSON.stringify(gmMe.campaigns));
const campaignPath = `/api/campaigns/${dnd.id}`;

check('Le propriétaire est marqué comme tel dans /api/me', dnd.owner === true && dnd.role === 'gm', JSON.stringify(dnd));
const playerCampaign = (playerMe.campaigns || []).find((campaign) => campaign.id === dnd.id);
check('Le PJ est membre de la campagne en tant que joueur', playerCampaign?.role === 'player' && playerCampaign?.owner === false, JSON.stringify(playerCampaign));

// ---- Liste et droits d'accès
let res = await gm(`${campaignPath}/members`);
check('Le propriétaire liste les membres', res.status === 200 && Array.isArray(res.data), JSON.stringify(res.data));
const ownerRow = (res.data || []).find((member) => member.id === gmMe.id);
const playerRow = (res.data || []).find((member) => member.id === playerId);
check('Le propriétaire figure avec le rôle MJ et le drapeau owner', ownerRow?.role === 'gm' && ownerRow?.is_owner === true, JSON.stringify(ownerRow));
check('Le PJ figure avec le rôle joueur', playerRow?.role === 'player' && playerRow?.is_owner === false, JSON.stringify(playerRow));

res = await player(`${campaignPath}/members`);
check('Un joueur ne peut pas lister les membres (403)', res.status === 403, String(res.status));

// ---- Fiches de travail créées par le MJ
async function createCharacter(name) {
  const created = await gm('/api/characters', {
    method: 'POST',
    body: { campaign: campaignPath, name, race: 'Humain' }
  });
  if (created.status !== 201 || !created.data?.id) {
    throw new Error('Création de fiche impossible : ' + JSON.stringify(created.data));
  }
  return created.data.id;
}

const assignable = await createCharacter('Fiche assignable');
const removable = await createCharacter('Fiche du membre retiré');
const uiAssignable = await createCharacter('Fiche assignée par l’UI');
const uiRemovable = await createCharacter('Fiche libre à supprimer');

res = await player(`/api/characters/${assignable}/assign`, { method: 'POST', body: { user_id: playerId } });
check('Un joueur ne peut pas assigner une fiche (403)', res.status === 403, String(res.status));

// ---- Assignation et libération par le MJ
res = await gm(`/api/characters/${assignable}/assign`, { method: 'POST', body: { user_id: playerId } });
check('Le MJ assigne une fiche à un membre', res.status === 200 && res.data?.player_id === playerId, JSON.stringify(res.data));
res = await player(`/api/characters/${assignable}`);
check('Le joueur voit la fiche qui lui est assignée', res.status === 200, String(res.status));

res = await gm(`/api/characters/${assignable}/assign`, { method: 'POST', body: { user_id: 999999 } });
check('Assignation à un non-membre refusée (404)', res.status === 404, JSON.stringify(res.data));
res = await gm(`/api/characters/${assignable}/assign`, { method: 'POST', body: {} });
check('Assignation sans user_id refusée (422)', res.status === 422, JSON.stringify(res.data));

res = await gm(`/api/characters/${assignable}/assign`, { method: 'POST', body: { user_id: null } });
check('Le MJ libère une fiche (user_id null)', res.status === 200 && res.data?.player_id === null, JSON.stringify(res.data));
res = await player(`/api/characters/${assignable}`);
check('Le joueur perd l’accès à la fiche libérée (403)', res.status === 403, String(res.status));

// ---- Promotion en co-MJ
res = await gm(`${campaignPath}/members/${playerId}`, { method: 'PATCH', body: { role: 'gm' } });
check('Le propriétaire promeut un joueur en co-MJ', res.status === 200 && res.data?.role === 'gm', JSON.stringify(res.data));
let me = (await player('/api/me')).data;
check('Le co-MJ voit son rôle gm dans /api/me', (me.campaigns || []).find((campaign) => campaign.id === dnd.id)?.role === 'gm', JSON.stringify(me.campaigns));

// Cumul des rôles : le PJ promu co-MJ doit voir les deux sections (T-FIX-06).
{
  // Session distincte : le navigateur fait tourner le refresh cookie, ce qui
  // révoquerait celui du client API `player()` utilisé par le reste de la suite.
  const pjBrowserSession = await login('pj@exemple.test');
  const pjDom = new JSDOM(html, { url: BASE + '/', runScripts: 'outside-only', pretendToBeVisual: true });
  const pjWindow = pjDom.window;
  installBrowserFetch(pjWindow, pjBrowserSession.cookie);
  pjWindow.print = () => {};
  pjWindow.HTMLFormElement.prototype.reportValidity = function () { return true; };
  pjWindow.localStorage.removeItem('gamemaster.campaignId');
  pjWindow.eval(bundle);
  const headingsOf = () => [...pjWindow.document.querySelectorAll('.campaign-section .section-heading h2')].map((node) => node.textContent.trim());
  const until = async (fn) => {
    const start = Date.now();
    while (Date.now() - start < 5000) { if (fn()) return true; await sleep(40); }
    return false;
  };
  await until(() => headingsOf().length === 2);
  const headings = headingsOf();
  check('Cumul des rôles : sections MJ et PJ', headings[0] === 'Mes campagnes de MJ' && headings[1] === 'Campagnes où je joue', headings.join(' | '));
  const gmBadge = pjWindow.document.querySelector('.campaign-section .campaign-card .campaign-meta')?.textContent || '';
  check('Badge co-MJ dans la section MJ', /Co-MJ/.test(gmBadge), gmBadge);
}

res = await player(`/api/npcs?campaignId=${dnd.id}`);
check('Le co-MJ accède aux PNJ de la campagne', res.status === 200, String(res.status));
res = await player(`${campaignPath}/members`);
check('Le co-MJ consulte la liste des membres sans pouvoir la modifier', res.status === 200 && Array.isArray(res.data), String(res.status));
res = await player(`${campaignPath}/members/${playerId}`, { method: 'PATCH', body: { role: 'player' } });
check('Le co-MJ ne peut pas changer son propre rôle (403)', res.status === 403, String(res.status));
res = await player(`${campaignPath}/members/${gmMe.id}`, { method: 'DELETE' });
check('Le co-MJ ne peut pas retirer le propriétaire (403)', res.status === 403, String(res.status));

res = await player(`/api/characters/${uiAssignable}/assign`, { method: 'POST', body: { user_id: playerId } });
check('Le co-MJ peut assigner une fiche', res.status === 200 && res.data?.player_id === playerId, JSON.stringify(res.data));
await gm(`/api/characters/${uiAssignable}/assign`, { method: 'POST', body: { user_id: null } });

// ---- Protection du propriétaire et validation du rôle
res = await gm(`${campaignPath}/members/${gmMe.id}`, { method: 'PATCH', body: { role: 'player' } });
check('Le rôle du propriétaire ne peut pas changer (422)', res.status === 422, JSON.stringify(res.data));
res = await gm(`${campaignPath}/members/${gmMe.id}`, { method: 'DELETE' });
check('Le propriétaire ne peut pas être retiré (422)', res.status === 422, JSON.stringify(res.data));
res = await gm(`${campaignPath}/members/${playerId}`, { method: 'PATCH', body: { role: 'boss' } });
check('Un rôle inconnu est refusé (422)', res.status === 422, JSON.stringify(res.data));

res = await gm(`${campaignPath}/members/${playerId}`, { method: 'PATCH', body: { role: 'player' } });
check('Le propriétaire rétrograde le co-MJ en joueur', res.status === 200 && res.data?.role === 'player', JSON.stringify(res.data));

// ---- Retrait d'un membre : fiches et propositions libérées
await gm(`/api/characters/${removable}/assign`, { method: 'POST', body: { user_id: playerId } });
await gm(`/api/characters/${assignable}/propose`, { method: 'POST', body: { user_id: playerId } });

res = await gm(`${campaignPath}/members/${playerId}`, { method: 'DELETE' });
check('Le propriétaire retire un joueur (204)', res.status === 204, JSON.stringify(res.data));
res = await gm(`${campaignPath}/members`);
check('Le membre retiré disparaît de la liste', res.status === 200 && !(res.data || []).some((member) => member.id === playerId), JSON.stringify(res.data));
me = (await player('/api/me')).data;
check('Le membre retiré ne voit plus la campagne', !(me.campaigns || []).some((campaign) => campaign.id === dnd.id), JSON.stringify(me.campaigns));
res = await player(`/api/npcs?campaignId=${dnd.id}`);
check('Le membre retiré perd l’accès aux PNJ (403)', res.status === 403, String(res.status));

res = await gm(`/api/characters/${removable}`);
check('La fiche assignée au membre retiré est libérée', (res.data?.player_id ?? null) === null, JSON.stringify(res.data?.player_id));
res = await gm(`/api/characters/${assignable}`);
check('La proposition au membre retiré est annulée', (res.data?.proposed_to_id ?? null) === null, JSON.stringify(res.data?.proposed_to_id));
res = await gm(`/api/characters/${removable}`, { method: 'DELETE' });
check('Une fiche libre peut être retirée de la campagne (204)', res.status === 204, String(res.status));
res = await gm(`/api/characters/${removable}`);
check('La fiche supprimée n’existe plus (404)', res.status === 404, String(res.status));

// ---- Ré-invitation et restauration de l'adhésion PJ
res = await gm(`${campaignPath}/invitations`, { method: 'POST', contentType: 'application/json', body: { max_uses: 1 } });
const invitationToken = res.data?.token;
check('Le propriétaire régénère une invitation', res.status === 201 && !!invitationToken, JSON.stringify(res.data));
res = await player(`/api/invitations/${invitationToken}/accept`, { method: 'POST', contentType: 'application/json', body: {} });
check('Le PJ réintègre la campagne', res.status === 200, JSON.stringify(res.data));
me = (await player('/api/me')).data;
check('Le PJ retrouve son rôle joueur', (me.campaigns || []).find((campaign) => campaign.id === dnd.id)?.role === 'player', JSON.stringify(me.campaigns));

// ---- Parcours de la modale « Membres & fiches »
const dom = new JSDOM(html, { url: BASE + '/', runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
const doc = window.document;
const errors = [];
gmSession = installBrowserFetch(window, gmAuth.cookie);
window.print = () => {};
window.HTMLFormElement.prototype.reportValidity = function () {
  return true;
};
window.addEventListener('error', (event) => errors.push('window.error: ' + (event.error?.stack || event.message)));
window.addEventListener('unhandledrejection', (event) => errors.push('unhandled: ' + (event.reason?.stack || event.reason)));
window.console.error = (...args) => errors.push('console.error: ' + args.map(String).join(' '));

async function waitFor(fn, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (fn()) return true;
    } catch {
      /* le DOM n'est pas encore prêt */
    }
    await sleep(40);
  }
  return false;
}

const text = (selector) => doc.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || '';
function setSelect(select, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  setter.call(select, value);
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
}

window.localStorage.removeItem('gamemaster.campaignId');
window.eval(bundle);
await waitFor(() => window.location.hash.replace(/\/+$/, '') === '#/campaigns');
await waitFor(() => doc.querySelector(`.campaign-card[data-campaign-id="${dnd.id}"]`));

const card = doc.querySelector(`.campaign-card[data-campaign-id="${dnd.id}"]`);
check('La carte de campagne expose le bouton Membres', !!card?.querySelector('[data-act="open-members"]'));
card.querySelector('[data-act="open-members"]').click();
check('La modale Membres & fiches s’ouvre', await waitFor(() => /Membres & fiches/.test(text('.modal'))), text('.modal'));

const memberRow = () => doc.querySelector(`.member-row[data-member-id="${playerId}"]`);
check('La modale liste le membre avec son email', await waitFor(() => !!memberRow()), text('.modal'));
const ownerMemberRow = doc.querySelector(`.member-row[data-member-id="${gmMe.id}"]`);
check('Le propriétaire est identifié et non modifiable', /MJ propriétaire/.test(ownerMemberRow?.textContent || '') && !ownerMemberRow?.querySelector('[data-act="member-role"]'), ownerMemberRow?.textContent);
check('Le propriétaire voit le sélecteur de rôle du joueur', memberRow()?.querySelector('[data-act="member-role"]')?.value === 'player', memberRow()?.querySelector('[data-act="member-role"]')?.value);

setSelect(memberRow().querySelector('[data-act="member-role"]'), 'gm');
check('Le changement de rôle en co-MJ est appliqué dans la modale', await waitFor(() => /Co-MJ/.test(memberRow()?.textContent || '')), memberRow()?.textContent);
me = (await player('/api/me')).data;
check('Le changement de rôle est persisté côté serveur', (me.campaigns || []).find((campaign) => campaign.id === dnd.id)?.role === 'gm', JSON.stringify(me.campaigns));

setSelect(memberRow().querySelector('[data-act="member-role"]'), 'player');
check('Le retour au rôle joueur est appliqué', await waitFor(() => /Joueur·se/.test(memberRow()?.textContent || '') && memberRow()?.querySelector('[data-act="member-role"]')?.value === 'player'), memberRow()?.textContent);

const uiAssignRow = () => doc.querySelector(`.member-row[data-character-id="${uiAssignable}"]`);
check('Les fiches de la campagne sont listées', await waitFor(() => !!uiAssignRow()), text('.modal'));
check('La fiche libre est marquée non assignée', /Non assignée/.test(uiAssignRow()?.textContent || ''), uiAssignRow()?.textContent);
setSelect(uiAssignRow().querySelector('[data-act="character-assign"]'), String(playerId));
check('L’assignation depuis la modale est persistée', await waitFor(() => uiAssignRow()?.textContent?.includes(playerName)), uiAssignRow()?.textContent);
res = await player(`/api/characters/${uiAssignable}`);
check('Le joueur accède à la fiche assignée depuis la modale', res.status === 200, String(res.status));

const uiRemoveRow = () => doc.querySelector(`.member-row[data-character-id="${uiRemovable}"]`);
check('La fiche libre propose son retrait', /Retirer/.test(uiRemoveRow()?.textContent || '') && !!uiRemoveRow()?.querySelector('[data-act="character-remove"]'), uiRemoveRow()?.textContent);
uiRemoveRow().querySelector('[data-act="character-remove"]').click();
check('La suppression d’une fiche libre demande confirmation', await waitFor(() => !!doc.querySelector('.modal [data-act="ok"]')));
doc.querySelector('.modal [data-act="ok"]').click();
check('La fiche libre est retirée de la liste', await waitFor(() => !uiRemoveRow()));
res = await gm(`/api/characters/${uiRemovable}`);
check('La fiche retirée depuis la modale est supprimée', res.status === 404, String(res.status));

memberRow().querySelector('[data-act="member-remove"]').click();
check('Le retrait d’un membre demande confirmation', await waitFor(() => !!doc.querySelector('.modal [data-act="ok"]')));
doc.querySelector('.modal [data-act="ok"]').click();
check('Le membre retiré disparaît de la modale', await waitFor(() => !memberRow()), text('.modal'));
res = await gm(`/api/characters/${uiAssignable}`);
check('Le retrait du membre libère sa fiche', (res.data?.player_id ?? null) === null, JSON.stringify(res.data?.player_id));

// Fermeture de la modale et restauration de l'adhésion PJ.
const closeButton = [...doc.querySelectorAll('.modal-foot button')].find((button) => /Fermer/.test(button.textContent));
closeButton?.click();
await waitFor(() => !doc.querySelector('.modal'));

res = await gm(`${campaignPath}/invitations`, { method: 'POST', contentType: 'application/json', body: { max_uses: 1 } });
await player(`/api/invitations/${res.data?.token}/accept`, { method: 'POST', contentType: 'application/json', body: {} });
me = (await player('/api/me')).data;
check('Le PJ est réintégré après le parcours UI', (me.campaigns || []).find((campaign) => campaign.id === dnd.id)?.role === 'player', JSON.stringify(me.campaigns));

check('Aucune erreur JavaScript', errors.length === 0, '\n  ' + errors.slice(0, 8).join('\n  '));

// Nettoyage des fiches de travail restantes.
for (const id of [assignable, uiAssignable]) {
  await gm(`/api/characters/${id}`, { method: 'DELETE' });
}

console.log(`\n${results.filter((result) => result.ok).length}/${results.length} tests réussis`);
if (errors.length) {
  console.log('ERREURS :');
  for (const error of errors.slice(0, 10)) console.log(' -', error);
}
process.exit(results.some((result) => !result.ok) ? 1 : 0);
