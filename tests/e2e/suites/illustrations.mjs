import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';
import { loginCookie, installBrowserFetch } from '../lib/session.mjs';

const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dom = new JSDOM(html, { url: BASE + '/', runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
const doc = window.document;
// undici (fetch Node) ne sait pas sérialiser les FormData/File de JSDOM :
// le bundle utilise donc les implémentations natives de Node dans cette suite.
window.FormData = globalThis.FormData;
window.Blob = globalThis.Blob;
window.File = globalThis.File;
// JSDOM ne fournit pas les URL d'objets : on simule les vignettes blob://.
window.URL.createObjectURL = (blob) => `blob:mock-${blob.size}`;
window.URL.revokeObjectURL = () => {};
const browserSession = installBrowserFetch(window);
window.print = () => {};
window.HTMLFormElement.prototype.reportValidity = function () { return true; };
window.addEventListener('error', (e) => errors.push('window.error: ' + (e.error?.stack || e.message)));
window.addEventListener('unhandledrejection', (e) => errors.push('unhandled: ' + (e.reason?.stack || e.reason)));
window.console.error = (...a) => errors.push('console.error: ' + a.map(String).join(' '));

async function waitFor(fn, timeout = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (fn()) return true; } catch {}
    await sleep(50);
  }
  return false;
}

const results = [];
function check(label, condition, detail = '') {
  results.push({ ok: !!condition, label, detail });
  console.log((condition ? 'PASS' : 'FAIL') + ' — ' + label + (condition ? '' : '  ' + detail));
}
function nav(hash) {
  if (window.location.hash === hash) window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  else window.location.hash = hash;
}
function count(selector) { return doc.querySelectorAll(selector).length; }
function setVal(selector, value) {
  const el = doc.querySelector(selector);
  if (!el) throw new Error('champ absent ' + selector);
  el.value = value;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
}

// 1 × 1 PNG transparent, identique à celui utilisé lors des tests HTTP.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

const session = await loginCookie('mj@exemple.test');
browserSession.cookie = session.cookie;
window.localStorage.setItem('gamemaster.campaignId', '1');

const mjToken = () => browserSession.token || session.token;
const apiFetch = (path, options = {}) => fetch(BASE + path, {
  ...options,
  headers: { Accept: 'application/ld+json', Authorization: `Bearer ${mjToken()}`, ...(options.headers || {}) }
});
const collectionResponse = await apiFetch('/api/scenes?campaignId=1');
const collection = await collectionResponse.json();
const scenes = collection.member || collection['hydra:member'] || (Array.isArray(collection) ? collection : []);
const scene = scenes[0];
check('Scène de test disponible', !!scene?.id, JSON.stringify(scenes).slice(0, 200));

// ---- interface MJ : ouverture de la galerie et upload
window.eval(bundle);
await sleep(700);
nav('#/adventure/trame');
await waitFor(() => count('.scene') > 0);
const sceneCount = count('.scene');
check('Trame et boutons de déplacement affichés', sceneCount > 0 && count('[data-scene-up]') === sceneCount, sceneCount);

doc.querySelector(`[data-illustration-add="${scene.id}"]`).click();
await waitFor(() => !!doc.querySelector('.modal [data-act="save"]'));
check('Formulaire d’illustration ouvert', !!doc.querySelector('.modal input[name="file"]'));
check('Types alignés sur le modèle', Array.from(doc.querySelectorAll('.modal select[name="type"] option')).map((o) => o.value).join(',') === 'lieu,pnj,objet,autre');

setVal('.modal input[name="caption"]', 'Plan de la tour e2e');
setVal('.modal select[name="type"]', 'lieu');
const fileInput = doc.querySelector('.modal input[name="file"]');
const imageFile = new File([PNG], 'plan-e2e.png', { type: 'image/png' });
Object.defineProperty(fileInput, 'files', { value: [imageFile], configurable: true });
check('Fichier simulé exposé au formulaire', doc.querySelector('.modal input[name="file"]').files?.[0]?.name === 'plan-e2e.png', String(doc.querySelector('.modal input[name="file"]').files?.[0]?.name));
doc.querySelector('.modal [data-act="save"]').click();

const appeared = await waitFor(() => count(`[data-illustration]`) > 0 && /Plan de la tour e2e/.test(doc.body.textContent));
check('Illustration visible dans la galerie après upload', appeared, doc.body.textContent.slice(-300));
const thumbLoaded = await waitFor(() =>
  Array.from(doc.querySelectorAll('[data-illustration-image]')).some((image) => (image.getAttribute('src') || '').startsWith('blob:'))
);
check('Vignette chargée avec le token via fetch', thumbLoaded, Array.from(doc.querySelectorAll('[data-illustration-image]')).map((image) => image.getAttribute('src')).join(','));

const listResponse = await apiFetch(`/api/scenes/${scene.id}/illustrations`);
const list = await listResponse.json();
const asArray = (data) => Array.isArray(data) ? data : (data?.member || data?.['hydra:member'] || []);
const item = asArray(list).find((x) => x?.caption === 'Plan de la tour e2e');
check('Illustration retrouvée via l’API', !!item, JSON.stringify(list).slice(0, 300));
check('Nom de stockage opaque non exposé', item && !('file_name' in item) && !('fileName' in item), JSON.stringify(item));
check('Métadonnées image exposées', item?.mime_type === 'image/png' && item?.width === 1 && item?.height === 1, JSON.stringify(item));

const fileResponse = await fetch(`${BASE}/api/illustrations/${item?.id}/file`, {
  headers: { Authorization: `Bearer ${mjToken()}` }
});
const bytes = Buffer.from(await fileResponse.arrayBuffer());
check('Fichier servi en inline avec les octets d’origine', fileResponse.status === 200 && fileResponse.headers.get('content-type') === 'image/png' && bytes.equals(PNG), fileResponse.status + ' ' + fileResponse.headers.get('content-type') + ' ' + bytes.length);

// ---- lecture PJ autorisée, écriture refusée
const player = await loginCookie('pj@exemple.test');
const playerListResponse = await fetch(`${BASE}/api/scenes/${scene.id}/illustrations`, {
  headers: { Authorization: `Bearer ${player.token}` }
});
const playerList = await playerListResponse.json();
check('PJ peut lister les illustrations de sa campagne', playerListResponse.status === 200 && asArray(playerList).some((x) => x?.id === item?.id), playerListResponse.status + ' ' + JSON.stringify(playerList).slice(0, 200));
const playerFile = await fetch(`${BASE}/api/illustrations/${item?.id}/file`, {
  headers: { Authorization: `Bearer ${player.token}` }
});
check('PJ peut afficher le fichier', playerFile.status === 200, playerFile.status);
const playerUpload = await fetch(`${BASE}/api/scenes/${scene.id}/illustrations`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${player.token}` },
  body: (() => { const fd = new FormData(); fd.append('file', new Blob([PNG], { type: 'image/png' }), 'interdit.png'); return fd; })()
});
check('PJ ne peut pas importer', playerUpload.status === 403, playerUpload.status);

// ---- le co-MJ hérite du droit d'écriture, puis on restaure le rôle joueur
const playerMe = await fetch(`${BASE}/api/me`, {
  headers: { Authorization: `Bearer ${player.token}` }
}).then((response) => response.json());
const setRole = (role) => apiFetch(`/api/campaigns/1/members/${playerMe.id}`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/merge-patch+json' },
  body: JSON.stringify({ role })
});
const promoted = await setRole('gm');
check('Le MJ promeut le PJ en co-MJ', promoted.status === 200, promoted.status);
if (promoted.status === 200) {
  const coForm = new FormData();
  coForm.append('file', new Blob([PNG], { type: 'image/png' }), 'co-mj.png');
  coForm.append('type', 'autre');
  coForm.append('caption', 'Ajout co-MJ e2e');
  const coUpload = await fetch(`${BASE}/api/scenes/${scene.id}/illustrations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${player.token}` },
    body: coForm
  });
  check('Le co-MJ peut importer une illustration', coUpload.status === 201, coUpload.status);
  if (coUpload.ok) {
    const coItem = await coUpload.json();
    const cleanup = await apiFetch(`/api/illustrations/${coItem.id}`, { method: 'DELETE' });
    check('Illustration du co-MJ nettoyée', cleanup.status === 204, cleanup.status);
  }
  const demoted = await setRole('player');
  check('Le co-MJ est restauré joueur', demoted.status === 200, demoted.status);
}

// ---- mise à jour des métadonnées via l’UI
const editButton = doc.querySelector(`[data-illustration-edit="${item?.id}"]`);
editButton?.click();
await waitFor(() => !!doc.querySelector('.modal input[name="caption"]'));
check('Formulaire d’édition ouvert', !!doc.querySelector('.modal input[name="caption"]'));
setVal('.modal input[name="caption"]', 'Plan commenté');
setVal('.modal select[name="type"]', 'objet');
doc.querySelector('.modal [data-act="save"]').click();
await waitFor(() => /Plan commenté/.test(doc.body.textContent));
const afterEdit = await apiFetch(`/api/scenes/${scene.id}/illustrations`).then((r) => r.json());
const edited = asArray(afterEdit).find((x) => x?.id === item?.id);
check('Légende et type persistés', edited?.caption === 'Plan commenté' && edited?.type === 'objet', JSON.stringify(edited));

// ---- remplacement du binaire
const replace = new FormData();
replace.append('file', new Blob([PNG], { type: 'image/png' }), 'remplace.png');
const replaced = await apiFetch(`/api/illustrations/${item?.id}/file`, { method: 'POST', body: replace });
check('Remplacement du fichier accepté', replaced.status === 200, replaced.status);

// ---- suppression via confirmation et non-régression du tri
doc.querySelector(`[data-illustration-delete="${item?.id}"]`).click();
await waitFor(() => !!doc.querySelector('[data-act="ok"]'));
check('Confirmation affichée', !!doc.querySelector('[data-act="ok"]'));
doc.querySelector('[data-act="ok"]').click();
await waitFor(() => !doc.querySelector(`[data-illustration="${item?.id}"]`));
check('Illustration retirée de la galerie', !doc.querySelector(`[data-illustration="${item?.id}"]`));
const deletedFile = await fetch(`${BASE}/api/illustrations/${item?.id}/file`, {
  headers: { Authorization: `Bearer ${mjToken()}` }
});
check('Fichier supprimé du stockage', deletedFile.status === 404, deletedFile.status);
check('Tri des scènes toujours disponible après suppression', count('[data-scene-up]') === sceneCount, count('[data-scene-up]'));

check('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed === results.length ? 0 : 1);
