// Suite : Cyberpunk RED (rulepack, schéma de fiche, jets d10 et cyberware).
//
// Couvre l’API (descripteur du système, validation des données de personnage),
// le parcours MJ dans le navigateur simulé (liste, formulaire piloté par le
// schéma, fiche, tableau de bord, capacités, outils) puis l’espace joueur.
import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
function check(label, ok, extra = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${ok ? '' : '  ' + extra}`);
}

async function login(email) {
  const response = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'motdepasse' })
  });
  const data = await response.json();
  if (!data.token) throw new Error(`Connexion ${email} impossible : ` + JSON.stringify(data));
  return data.token;
}

function client(token) {
  return async function api(path, { method = 'GET', body, contentType = 'application/ld+json' } = {}) {
    const response = await fetch(BASE + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': contentType },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let data = null;
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: response.status, data };
  };
}

function createSession(token, campaignId, errors) {
  const dom = new JSDOM(html, { url: BASE + '/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const doc = window.document;

  window.fetch = (input, options) =>
    fetch(typeof input === 'string' && input.startsWith('/') ? BASE + input : input, options);
  window.print = () => {};
  window.HTMLFormElement.prototype.reportValidity = function () {
    return true;
  };
  window.addEventListener('error', (event) => errors.push('window.error: ' + (event.error?.stack || event.message)));
  window.addEventListener('unhandledrejection', (event) =>
    errors.push('unhandled: ' + (event.reason?.stack || event.reason))
  );
  window.console.error = (...args) => errors.push('console.error: ' + args.map(String).join(' '));
  window.console.warn = () => {};

  const count = (selector) => doc.querySelectorAll(selector).length;
  const text = (selector) => doc.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || '';
  const waitFor = async (fn, timeout = 5000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      try {
        if (fn()) return true;
      } catch {
        /* continue */
      }
      await sleep(40);
    }
    return false;
  };
  const nav = (hash) => {
    if (window.location.hash === hash) window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    else window.location.hash = hash;
  };
  const setInput = (selector, value) => {
    const element = doc.querySelector(selector);
    if (!element) throw new Error('champ absent ' + selector);
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(element, String(value));
    element.dispatchEvent(new window.Event('input', { bubbles: true }));
    return element;
  };
  const setSelect = (selector, value) => {
    const element = doc.querySelector(selector);
    if (!element) throw new Error('select absent ' + selector);
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setter.call(element, value);
    element.dispatchEvent(new window.Event('change', { bubbles: true }));
    return element;
  };

  window.localStorage.setItem('gamemaster.token', token);
  window.localStorage.setItem('gamemaster.campaignId', String(campaignId));

  return { dom, window, doc, count, text, waitFor, nav, setInput, setSelect, errors };
}

/* --------------------------------------------------------------- API / MJ */

const mjToken = await login('mj@exemple.test');
const mj = client(mjToken);
const me = await mj('/api/me');
const campaign = (me.data.campaigns || []).find((item) => item.system === 'cyberpunk');
if (!campaign) throw new Error('Campagne Cyberpunk introuvable : ' + JSON.stringify(me.data.campaigns));

const systemResponse = await mj('/api/game-systems/cyberpunk');
const system = systemResponse.data;
check('Descripteur Cyberpunk exposé', systemResponse.status === 200 && system.id === 'cyberpunk', systemResponse.status);
check('Libellé du système', system.label === 'Cyberpunk RED', system.label);
check(
  'Types de capacités Cyberpunk',
  JSON.stringify((system.ability_kinds || []).map((kind) => kind.id)) === JSON.stringify(['role_ability', 'cyberware']),
  JSON.stringify(system.ability_kinds)
);
check('Dix caractéristiques', Object.keys(system.meta?.stats || {}).length === 10, Object.keys(system.meta?.stats || {}).length);
check('Dix rôles', Object.keys(system.meta?.roles || {}).length === 10, Object.keys(system.meta?.roles || {}).length);
check(
  'Vingt-trois compétences',
  Object.keys(system.meta?.skills || {}).length === 23,
  Object.keys(system.meta?.skills || {}).length
);
check(
  'Schéma de personnage exposé',
  Array.isArray(system.character_schema) && system.character_schema.length >= 20,
  system.character_schema?.length
);

const before = await mj(`/api/characters?campaignId=${campaign.id}`);
check('Trois fiches Cyberpunk chargées', (before.data.member || []).length === 3, (before.data.member || []).length);

// ---- validation serveur
const invalidStat = await mj('/api/characters', {
  method: 'POST',
  body: { name: 'Invalide', campaign: `/api/campaigns/${campaign.id}`, system_data: { int: 11 } }
});
check('Caractéristique hors bornes refusée', invalidStat.status === 422, invalidStat.status);

const invalidHumanity = await mj('/api/characters', {
  method: 'POST',
  body: {
    name: 'Invalide',
    campaign: `/api/campaigns/${campaign.id}`,
    system_data: { emp: 5, humanity_current: 60 }
  }
});
check('Humanité supérieure au maximum refusée', invalidHumanity.status === 422, invalidHumanity.status);

const invalidSkill = await mj('/api/characters', {
  method: 'POST',
  body: {
    name: 'Invalide',
    campaign: `/api/campaigns/${campaign.id}`,
    system_data: { skills: [{ name: 'Piratage quantique', level: 3 }] }
  }
});
check('Compétence inconnue refusée', invalidSkill.status === 422, invalidSkill.status);

/* ------------------------------------------------------------ Frontend MJ */

const errors = [];
const session = createSession(mjToken, campaign.id, errors);
const { window, doc, count, text, waitFor, nav, setInput, setSelect } = session;

session.window.eval(bundle);
await sleep(700);

nav('#/characters');
await waitFor(() => count('.char-card') === 3 && count('.char-card') > 0);
check('Liste de l’équipe Cyberpunk affichée', count('.char-card') === 3, count('.char-card'));
check('Titre de la vue équipe', text('#view-title') === 'L’équipe', text('#view-title'));
check('Rôles visibles sur les cartes', /Netrunner/.test(text('.char-grid')), text('.char-grid'));
check('Humanité visible sur les cartes', /Humanité/.test(text('.char-grid')), text('.char-grid'));

doc.querySelector('#view-actions [data-act="new"]').click();
await waitFor(() => !!doc.querySelector('#cyberpunk-character-form'));
check('Formulaire Cyberpunk ouvert', !!doc.querySelector('#cyberpunk-character-form'));

// ---- sections générées depuis character_schema
check('Section Identité générée', !!doc.querySelector('[data-form-section="identity"]'));
check('Section État générée', !!doc.querySelector('[data-form-section="state"]'));
check('Section Caractéristiques générée', !!doc.querySelector('[data-form-section="stats"]'));
check('Section Compétences générée', !!doc.querySelector('[data-form-section="skills"]'));
check('Section Combat générée', !!doc.querySelector('[data-form-section="combat"]'));
check('Section Cyberware générée', !!doc.querySelector('[data-form-section="cyberware"]'));

// ---- champs pilotés par le schéma
check('Intelligence numérique', doc.querySelector('#cp-int')?.type === 'number');
check('Bornes 1–10 reprises du schéma', doc.querySelector('#cp-int')?.min === '1' && doc.querySelector('#cp-int')?.max === '10', doc.querySelector('#cp-int')?.outerHTML);
check('Rôle proposé en liste', doc.querySelector('#cp-role')?.tagName === 'SELECT');
check('Dix rôles proposés', doc.querySelectorAll('#cp-role option').length === 11, doc.querySelectorAll('#cp-role option').length);
check('Points de vie générés', doc.querySelector('#cp-hp_current')?.type === 'number');
check('Maximum de PV initial (10 + 5 × ceil(5/2))', doc.querySelector('#cp-hp_current')?.max === '25', doc.querySelector('#cp-hp_current')?.max);
check('Maximum d’humanité initial (EMP × 10)', doc.querySelector('#cp-humanity_current')?.max === '50', doc.querySelector('#cp-humanity_current')?.max);
check('Répéteur de compétences généré', !!doc.querySelector('[data-rep="skills"]'));
check('Répéteur d’armes généré', !!doc.querySelector('[data-rep="weapons"]'));
check('Répéteur de cyberware généré', !!doc.querySelector('[data-rep="cyberware"]'));
check('Notes du MJ réservées au MJ', !!doc.querySelector('#cp-notes'));

// ---- formules recalculées en direct
setInput('#cp-body', '7');
await sleep(120);
check('Maximum de PV recalculé avec BODY 7', doc.querySelector('#cp-hp_current')?.max === '30', doc.querySelector('#cp-hp_current')?.max);
setInput('#cp-emp', '6');
await sleep(120);
check('Maximum d’humanité recalculé avec EMP 6', doc.querySelector('#cp-humanity_current')?.max === '60', doc.querySelector('#cp-humanity_current')?.max);

// ---- création complète via les champs générés
setInput('#cp-name', 'Nova Test');
setInput('#cp-player', 'Testeur');
setSelect('#cp-role', 'Netrunner');
setInput('#cp-ref', '6');
setInput('#cp-int', '7');
setInput('#cp-tech', '5');
setInput('#cp-body', '7');
setInput('#cp-emp', '6');
setInput('#cp-hp_current', '30');
setInput('#cp-humanity_current', '55');
setInput('#cp-armor', '11');
setInput('#cp-eurobucks', '900');
setInput('#cp-improvement_points', '2');
setInput('#cp-role_ability_notes', 'Interface : test de la Matrice.');

const addSkill = doc.querySelector('[data-add="skills"]');
addSkill.click();
await waitFor(() => count('[data-rep="skills"] .repeater-row') === 1);
const skillRow = doc.querySelector('[data-rep="skills"] .repeater-row');
const skillSelect = skillRow.querySelector('[data-field="name"]');
const selectSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
selectSetter.call(skillSelect, 'Informatique');
skillSelect.dispatchEvent(new window.Event('change', { bubbles: true }));
skillRow.querySelector('[data-field="level"]').value = '6';
skillRow.querySelector('[data-field="notes"]').value = 'Architectures corpo.';

doc.querySelector('[data-add="weapons"]').click();
await waitFor(() => count('[data-rep="weapons"] .repeater-row') === 1);
const weaponRow = doc.querySelector('[data-rep="weapons"] .repeater-row');
weaponRow.querySelector('[data-field="name"]').value = 'Pistolet test';
weaponRow.querySelector('[data-field="damage"]').value = '2d6';
weaponRow.querySelector('[data-field="range"]').value = '25 m';

doc.querySelector('[data-add="cyberware"]').click();
await waitFor(() => count('[data-rep="cyberware"] .repeater-row') === 1);
const cyberRow = doc.querySelector('[data-rep="cyberware"] .repeater-row');
cyberRow.querySelector('[data-field="name"]').value = 'Deck de test';
cyberRow.querySelector('[data-field="humanity_cost"]').value = '4';
cyberRow.querySelector('[data-field="notes"]').value = 'Cinq emplacements de programmes.';

doc.querySelector('.modal [data-act="save"]').click();
await waitFor(() => /Nova Test/.test(text('.sheet-head h2')));
check('Personnage créé et fiche ouverte', /Nova Test/.test(text('.sheet-head h2')), text('.sheet-head h2'));
const createdId = (window.location.hash.match(/characters\/(\d+)/) || [])[1];
check('Identifiant du personnage récupéré', !!createdId, window.location.hash);

// ---- persistance des valeurs lues par type
const saved = createdId ? (await mj(`/api/characters/${createdId}`)).data : null;
const data = saved?.system_data || {};
check('Rôle persisté', data.role === 'Netrunner', data.role);
check('Caractéristiques persistées', data.int === 7 && data.ref === 6 && data.body === 7 && data.emp === 6, JSON.stringify(data));
check('PV persistés avec le bon maximum', data.hp_current === 30, data.hp_current);
check('Humanité persistée avec le bon maximum', data.humanity_current === 55, data.humanity_current);
check('Armure et eurobucks persistés', data.armor === 11 && data.eurobucks === 900, JSON.stringify([data.armor, data.eurobucks]));
check('Notes de capacité de rôle persistées', /Interface/.test(data.role_ability_notes || ''), data.role_ability_notes);
check('Compétence persistée', data.skills?.[0]?.name === 'Informatique' && data.skills?.[0]?.level === 6, JSON.stringify(data.skills));
check('Arme persistée', data.weapons?.[0]?.name === 'Pistolet test' && data.weapons?.[0]?.damage === '2d6', JSON.stringify(data.weapons));
check('Cyberware persisté', data.cyberware?.[0]?.name === 'Deck de test' && data.cyberware?.[0]?.humanity_cost === 4, JSON.stringify(data.cyberware));
check('Rôle recopié dans classe', saved?.class === 'Netrunner', saved?.class);
check('Points d’amélioration recopiés dans xp', saved?.xp === 2, saved?.xp);

// ---- fiche détaillée
check('Les dix caractéristiques sont affichées', count('.cp-stat') === 10, count('.cp-stat'));
check('Valeur de BODY affichée', /7/.test(text('.cp-stat[data-stat="body"]')), text('.cp-stat[data-stat="body"]'));
check('Compétence affichée avec son total', /d10 \+ 13/.test(text('.cp-skills')), text('.cp-skills'));
check('Arme affichée', /Pistolet test/.test(text('[data-weapons]')), text('[data-weapons]'));
check('Cyberware affiché avec son coût', /Deck de test/.test(text('[data-cyberware="Deck de test"]')) && /−4 humanité/.test(text('[data-cyberware="Deck de test"]')), text('[data-cyberware="Deck de test"]'));
check('Capacité de rôle affichée', /Interface/.test(text('.sheet-badges')), text('.sheet-badges'));

// ---- ajustement des PV et de l’humanité depuis la fiche
doc.querySelector('[data-cp-hp-minus]').click();
await waitFor(() => /29 \/ 30/.test(text('.cats-point-block')), 3000);
check('PV réduits depuis la fiche', /29 \/ 30/.test(text('.cats-point-block')), text('.cats-point-block'));
const afterMinus = (await mj(`/api/characters/${createdId}`)).data;
check('PV réduits persistés', afterMinus?.system_data?.hp_current === 29, afterMinus?.system_data?.hp_current);
doc.querySelector('[data-cp-hp-plus]').click();
await waitFor(() => /30 \/ 30/.test(text('.cats-point-block')), 3000);
check('PV restaurés depuis la fiche', /30 \/ 30/.test(text('.cats-point-block')), text('.cats-point-block'));

// ---- capacités & cyberware
nav('#/abilities');
await waitFor(() => count('.ability-card') > 0);
check('Vue capacités Cyberpunk', text('#view-title') === 'Capacités & cyberware', text('#view-title'));
check('Capacité de rôle listée', /Interface/.test(text('.ability-grid')), text('.ability-grid'));
check('Cyberware listé', /Deck de test/.test(text('.ability-grid')), text('.ability-grid'));
check('Coût d’humanité affiché', /−4 humanité/.test(text('.ability-grid')), text('.ability-grid'));

// ---- outils : jet d10 + caractéristique + compétence
nav('#/tools');
await waitFor(() => !!doc.querySelector('#cp-roll-char'));
check('Panneau de jet Cyberpunk présent', !!doc.querySelector('#cp-roll-char'));
check('Compétences proposées dans les outils', doc.querySelectorAll('#cp-roll-skill option').length === 23, doc.querySelectorAll('#cp-roll-skill option').length);
await waitFor(() => !!doc.querySelector(`#cp-roll-char option[value="${createdId}"]`));
setSelect('#cp-roll-char', String(createdId));
setSelect('#cp-roll-skill', 'Informatique');
setInput('#cp-roll-dv', '1');
doc.querySelector('#cp-roll').click();
await waitFor(() => !!doc.querySelector('#cp-roll-result .dice-total'));
const rollText = text('#cp-roll-result');
check('Jet Cyberpunk affiché', !!doc.querySelector('#cp-roll-result .dice-total'), rollText);
check('Total = d10 + INT + Informatique', /d10 \(.+\) \+ INT 7 \+ Informatique 6/.test(rollText), rollText);
check('Difficulté du jet affichée', /DV 1/.test(rollText), rollText);
check('Dé(s) affiché(s)', count('#cp-roll-result .cats-die') >= 1, count('#cp-roll-result .cats-die'));

// ---- tableau de bord
nav('#/dashboard');
await waitFor(() => !!doc.querySelector(`.party-chip[data-char="${createdId}"]`));
check('Personnage créé sur le tableau de bord', !!doc.querySelector(`.party-chip[data-char="${createdId}"]`));
const dashChip = text(`.party-chip[data-char="${createdId}"]`);
check('Rôle et armure sur le tableau de bord', /Netrunner/.test(dashChip) && /SP 11/.test(dashChip), dashChip);
check('PV et humanité sur le tableau de bord', /30\/30/.test(dashChip) && /55\/60/.test(dashChip), dashChip);

check('Aucune erreur JavaScript (MJ)', errors.length === 0, errors.join(' | '));

/* ------------------------------------------------------------ Frontend PJ */

const pjToken = await login('pj@exemple.test');
const pj = client(pjToken);
const pjMe = await pj('/api/me');
const pjCampaign = (pjMe.data.campaigns || []).find((item) => item.system === 'cyberpunk');
check('Le PJ appartient à la campagne Cyberpunk', !!pjCampaign, JSON.stringify(pjMe.data.campaigns));
const vex = (before.data.member || []).find((character) => character.player_display_name);
check('Une fiche est assignée au PJ', !!vex, JSON.stringify((before.data.member || []).map((c) => c.name)));

const pjErrors = [];
const pjSession = createSession(pjToken, pjCampaign.id, pjErrors);
const pjDoc = pjSession.doc;
pjSession.window.eval(bundle);
await sleep(700);

pjSession.nav('#/characters');
await pjSession.waitFor(() => pjSession.count('.char-card') > 0);
check('Espace joueur Cyberpunk affiché', /Mes personnages/.test(pjSession.text('#view')), pjSession.text('#view').slice(0, 120));
check('Le PJ voit sa fiche', pjSession.count(`.char-card`) >= 1 && /Vex/.test(pjSession.text('.char-grid')), pjSession.text('.char-grid').slice(0, 160));

if (vex) {
  pjSession.nav(`#/characters/${vex.id}`);
  await pjSession.waitFor(() => /Nova|Vex/.test(pjSession.text('.sheet-head h2')));
  check('Fiche ouverte côté joueur', /Vex/.test(pjSession.text('.sheet-head h2')), pjSession.text('.sheet-head h2'));
  check('Pas de bouton de suppression pour le PJ', !pjDoc.querySelector('[data-act="delete-character"]'));
  check('Pas de bouton d’édition complète pour le PJ', !pjDoc.querySelector('#view-actions [data-act="edit"]'));
  check('Notes du MJ masquées au PJ', !pjSession.doc.querySelector('[data-gm-notes]'));

  const beforeHp = vex.system_data?.hp_current ?? 0;
  pjDoc.querySelector('[data-cp-hp-minus]')?.click();
  await sleep(500);
  const afterPjMinus = (await pj(`/api/characters/${vex.id}`)).data;
  check(
    'Le PJ peut ajuster ses PV',
    afterPjMinus?.system_data?.hp_current === Math.max(0, beforeHp - 1),
    JSON.stringify([beforeHp, afterPjMinus?.system_data?.hp_current])
  );
  pjDoc.querySelector('[data-cp-hp-plus]')?.click();
  await sleep(500);
}
check('Aucune erreur JavaScript (PJ)', pjErrors.length === 0, pjErrors.join(' | '));

/* ---------------------------------------------------------------- Nettoyage */

if (createdId) {
  const deletion = await mj(`/api/characters/${createdId}`, { method: 'DELETE' });
  check('Personnage de test supprimé', deletion.status === 204 || deletion.status === 200, deletion.status);
}

const passed = results.filter((item) => item.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed === results.length ? 0 : 1);
