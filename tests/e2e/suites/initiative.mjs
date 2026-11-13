import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';
const errors=[]; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const dom=new JSDOM(html,{url:BASE + '/',runScripts:'outside-only',pretendToBeVisual:true});
const {window}=dom; const doc=window.document;
window.fetch=(i,o)=>fetch(typeof i==='string'&&i.startsWith('/')?BASE + i:i,o);
window.print=()=>{};
window.HTMLFormElement.prototype.reportValidity=function(){return true;};
window.addEventListener('error',e=>errors.push('window.error: '+(e.error?.stack||e.message)));
window.addEventListener('unhandledrejection',e=>errors.push('unhandled: '+(e.reason?.stack||e.reason)));
window.console.error=(...a)=>errors.push('console.error: '+a.map(String).join(' '));
async function waitFor(fn,timeout=5000){const s=Date.now();while(Date.now()-s<timeout){try{if(fn())return true;}catch{}await sleep(40);}return false;}
function nav(hash){ if(window.location.hash===hash) window.dispatchEvent(new window.HashChangeEvent('hashchange')); else window.location.hash=hash; }
const count=(s)=>doc.querySelectorAll(s).length;
const text=(s)=>doc.querySelector(s)?.textContent?.replace(/\s+/g,' ').trim()||'';
const results=[]; function check(l,c,e=''){results.push({ok:!!c,l,e});console.log((c?'PASS':'FAIL')+' — '+l+(c?'':'  '+e));}
function setReactSelect(el,val){
  const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set;
  setter.call(el,val);
  el.dispatchEvent(new window.Event('change',{bubbles:true}));
}
const rowsNamed=(name)=>[...doc.querySelectorAll('.init-row')].filter(r=>new RegExp(name).test(r.textContent));
function setInputValue(el,val){
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  setter.call(el,val);
}
function commitInit(row,val,key){
  const input=row.querySelector('[data-init-edit]');
  input.focus();
  setInputValue(input,String(val));
  if(key==='Enter') input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  else if(key==='Escape') input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  else input.dispatchEvent(new window.FocusEvent('focusout',{bubbles:true}));
  return input;
}

const authData = await fetch(BASE + '/api/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'mj@exemple.test', password: 'motdepasse' })
}).then((r) => r.json());
if (!authData.token) throw new Error('Connexion MJ impossible: ' + JSON.stringify(authData));
window.localStorage.setItem('gamemaster.token', authData.token);
window.localStorage.setItem('gamemaster.campaignId', '1');
window.localStorage.removeItem('gamemaster.initiative.1');

window.eval(bundle); await sleep(700);

nav('#/tools');
await waitFor(()=>!!doc.querySelector('#init-list'));
check('Écran d\'initiative affiché', !!doc.querySelector('#init-list'));
check('Sélecteur de PNJ présent', !!doc.querySelector('#init-npc'));
await waitFor(()=>doc.querySelectorAll('#init-npc option').length>=6);
const options=[...doc.querySelectorAll('#init-npc option')].map(o=>({value:o.value,label:o.textContent}));
check('PNJ de la campagne listés', options.filter(o=>o.value).length===5, JSON.stringify(options.map(o=>o.label)));
check('Option neutre au départ', options[0]?.value==='');
check('Bren Hardivane sélectionnable', options.some(o=>/Bren Hardivane/.test(o.label)));

// ---- ajout de Bren (38/45 PV)
const bren=options.find(o=>/Bren Hardivane/.test(o.label));
setReactSelect(doc.querySelector('#init-npc'), bren.value);
doc.querySelector('#init-add-npc').click();
await waitFor(()=>rowsNamed('Bren Hardivane').length===1);
check('PNJ ajouté à l\'initiative', rowsNamed('Bren Hardivane').length===1);
check('Ligne marquée comme PNJ', rowsNamed('Bren Hardivane')[0]?.dataset.kind==='npc', rowsNamed('Bren Hardivane')[0]?.dataset.kind);
check('Badge PNJ affiché', /PNJ/.test(rowsNamed('Bren Hardivane')[0]?.querySelector('[data-npc-tag]')?.textContent||''));
check('PV courants repris (38 PV)', /38 PV/.test(rowsNamed('Bren Hardivane')[0]?.textContent||''), rowsNamed('Bren Hardivane')[0]?.textContent);
const initVal=Number(doc.querySelector('.init-row .init-val')?.value);
check('Initiative aléatoire entre 1 et 20', initVal>=1 && initVal<=20, initVal);
check('Sélection réinitialisée après ajout', doc.querySelector('#init-npc').value==='');

// ---- persistance locale
const saved=JSON.parse(window.localStorage.getItem('gamemaster.initiative.1')||'{}');
const savedNpc=(saved.combatants||[]).find(c=>c.name==='Bren Hardivane');
check('Combattant PNJ persisté', savedNpc?.kind==='npc' && String(savedNpc?.npcId)===String(bren.value), JSON.stringify(savedNpc));

// ---- doublon refusé
setReactSelect(doc.querySelector('#init-npc'), bren.value);
doc.querySelector('#init-add-npc').click();
await sleep(200);
check('Même PNJ non ajouté deux fois', rowsNamed('Bren Hardivane').length===1, rowsNamed('Bren Hardivane').length);

// ---- PNJ sans PV -> 0
const aldric=options.find(o=>/Aldric Vane/.test(o.label));
setReactSelect(doc.querySelector('#init-npc'), aldric.value);
doc.querySelector('#init-add-npc').click();
await waitFor(()=>rowsNamed('Aldric Vane').length===1);
check('PNJ sans PV : PV non suivis', /PV non suivis/.test(rowsNamed('Aldric Vane')[0]?.textContent||''), rowsNamed('Aldric Vane')[0]?.textContent);
check('PNJ sans PV : boutons de PV désactivés', rowsNamed('Aldric Vane')[0]?.querySelector('[data-hp-minus]')?.disabled===true && rowsNamed('Aldric Vane')[0]?.querySelector('[data-hp-plus]')?.disabled===true);
check('Deux combattants dans l\'initiative', count('.init-row')===2, count('.init-row'));

// ---- conservation après rechargement de la vue
nav('#/characters');
await waitFor(()=>!doc.querySelector('#init-list'));
nav('#/tools');
await waitFor(()=>count('.init-row')===2);
await waitFor(()=>doc.querySelectorAll('#init-npc option').length>=6);
check('Initiative conservée après rechargement', count('.init-row')===2, count('.init-row'));
check('Badge PNJ conservé', rowsNamed('Bren Hardivane')[0]?.dataset.kind==='npc');

// ---- édition inline des scores d'initiative
const storedInit=()=>JSON.parse(window.localStorage.getItem('gamemaster.initiative.1')||'{}');
const storedScore=(name)=>storedInit().combatants?.find(c=>c.name===name)?.initiative;
const brenInitInput=()=>rowsNamed('Bren Hardivane')[0]?.querySelector('[data-init-edit]');
check('Score exposé dans un champ numérique', brenInitInput()?.type==='number' && brenInitInput()?.dataset.initEdit===rowsNamed('Bren Hardivane')[0]?.dataset.id, brenInitInput()?.outerHTML);

// Entrée : nouveau score, re-tri et persistance
commitInit(rowsNamed('Bren Hardivane')[0], 25, 'Enter');
await waitFor(()=>storedScore('Bren Hardivane')===25);
check('Entrée applique le nouveau score', storedScore('Bren Hardivane')===25, storedScore('Bren Hardivane'));
await waitFor(()=>/Bren Hardivane/.test(doc.querySelector('#init-list .init-row')?.textContent||''));
check('Liste re-triée après édition', /Bren Hardivane/.test(doc.querySelector('#init-list .init-row')?.textContent||''), doc.querySelector('#init-list .init-row')?.textContent);
check('Champ affiche le score validé', brenInitInput()?.value==='25', brenInitInput()?.value);

// Perte de focus : validation aussi
commitInit(rowsNamed('Bren Hardivane')[0], 18, 'blur');
await waitFor(()=>storedScore('Bren Hardivane')===18);
check('Perte de focus applique le score', storedScore('Bren Hardivane')===18, storedScore('Bren Hardivane'));

// Échap : annule la saisie en cours
const escapeInput=commitInit(rowsNamed('Bren Hardivane')[0], 99, 'Escape');
await sleep(120);
check('Échap restaure la valeur précédente', escapeInput.value==='18', escapeInput.value);
check('Échap ne persiste rien', storedScore('Bren Hardivane')===18, storedScore('Bren Hardivane'));

// Valeur vide : ignorée, retour à la valeur précédente
const emptyInput=commitInit(rowsNamed('Bren Hardivane')[0], '', 'blur');
await sleep(120);
check('Valeur vide ignorée', emptyInput.value==='18', emptyInput.value);
check('Valeur vide non persistée', storedScore('Bren Hardivane')===18, storedScore('Bren Hardivane'));

// Valeur non numérique : ignorée, retour à la valeur précédente
const textInput=rowsNamed('Bren Hardivane')[0].querySelector('[data-init-edit]');
textInput.type='text';
setInputValue(textInput,'abc');
textInput.focus();
textInput.dispatchEvent(new window.FocusEvent('focusout',{bubbles:true}));
await sleep(120);
check('Valeur non numérique ignorée', storedScore('Bren Hardivane')===18, storedScore('Bren Hardivane'));
check('Valeur non numérique restaurée', textInput.value==='18', textInput.value);

// Décimales : tronquées à l'entier
commitInit(rowsNamed('Bren Hardivane')[0], 12.9, 'Enter');
await waitFor(()=>storedScore('Bren Hardivane')===12);
check('Décimale tronquée à l\'entier', storedScore('Bren Hardivane')===12, storedScore('Bren Hardivane'));

// Entiers négatifs acceptés
commitInit(rowsNamed('Bren Hardivane')[0], -3, 'Enter');
await waitFor(()=>storedScore('Bren Hardivane')===-3);
check('Score négatif accepté', storedScore('Bren Hardivane')===-3, storedScore('Bren Hardivane'));
await waitFor(()=>/Bren Hardivane/.test(doc.querySelector('#init-list .init-row:last-child')?.textContent||''));
check('Score négatif classé en dernier', /Bren Hardivane/.test(doc.querySelector('#init-list .init-row:last-child')?.textContent||''), doc.querySelector('#init-list .init-row:last-child')?.textContent);
commitInit(rowsNamed('Bren Hardivane')[0], 25, 'Enter');
await waitFor(()=>storedScore('Bren Hardivane')===25);

// Tour courant conservé après re-tri
const brenId=rowsNamed('Bren Hardivane')[0].dataset.id;
check('Tour courant sur le combattant ajouté en premier', doc.querySelector('.init-row.turn')?.dataset.id===brenId, doc.querySelector('.init-row.turn')?.dataset.id);
commitInit(rowsNamed('Aldric Vane')[0], 40, 'Enter');
await waitFor(()=>storedScore('Aldric Vane')===40);
await waitFor(()=>/Aldric Vane/.test(doc.querySelector('#init-list .init-row')?.textContent||''));
check('Re-tri place Aldric en tête', /Aldric Vane/.test(doc.querySelector('#init-list .init-row')?.textContent||''), doc.querySelector('#init-list .init-row')?.textContent);
check('Tour courant conservé après re-tri', doc.querySelector('.init-row.turn')?.dataset.id===brenId, doc.querySelector('.init-row.turn')?.dataset.id);

// ---- ajout du groupe de personnages : lignes non marquées PNJ
doc.querySelector('#init-party').click();
await waitFor(()=>count('.init-row')===6);
const charRows=[...doc.querySelectorAll('.init-row')].filter(r=>r.dataset.kind==='character');
check('Personnages sans badge PNJ', charRows.length===4 && charRows.every(r=>!r.querySelector('[data-npc-tag]')), charRows.length);

// ---- changement de campagne : initiative et PNJ propres à la campagne
const me=await fetch(BASE + '/api/me',{headers:{Authorization:`Bearer ${authData.token}`}}).then(r=>r.json());
const catCampaign=(me.campaigns||[]).find(c=>/Ronceval/.test(c.title||''));
check('Campagne D&C disponible pour le test', !!catCampaign, JSON.stringify((me.campaigns||[]).map(c=>c.title)));
if(catCampaign){
  nav('#/campaigns');
  await waitFor(()=>doc.querySelectorAll('.campaign-card').length>0);
  [...doc.querySelectorAll('.campaign-card')].find(c=>/Ronceval/.test(c.textContent))?.querySelector('.campaign-card-main')?.click();
  await waitFor(()=>String(window.localStorage.getItem('gamemaster.campaignId'))===String(catCampaign.id));
  nav('#/tools');
  await waitFor(()=>doc.querySelector('#init-npc') && [...doc.querySelectorAll('#init-npc option')].filter(o=>o.value).length===3);
  check('PNJ de la nouvelle campagne seuls proposés', [...doc.querySelectorAll('#init-npc option')].filter(o=>o.value).length===3);
  check('Initiative propre à la nouvelle campagne', count('.init-row')===0, count('.init-row'));

  nav('#/campaigns');
  await waitFor(()=>doc.querySelectorAll('.campaign-card').length>0);
  [...doc.querySelectorAll('.campaign-card')].find(c=>/Ombres de Valmore/.test(c.textContent))?.querySelector('.campaign-card-main')?.click();
  await waitFor(()=>String(window.localStorage.getItem('gamemaster.campaignId'))==='1');
  nav('#/tools');
  await waitFor(()=>count('.init-row')===6);
  check('Initiative D&D retrouvée au retour', count('.init-row')===6, count('.init-row'));
}

// ---- nettoyage
doc.querySelector('#init-clear').click();
await waitFor(()=>count('.init-row')===0);
check('Aucune erreur JavaScript', errors.length===0, errors.join(' | '));

const passed=results.filter(r=>r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed===results.length?0:1);
