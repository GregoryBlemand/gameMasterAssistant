import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';
const errors=[]; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const dom=new JSDOM(html,{url:BASE+'/',runScripts:'outside-only',pretendToBeVisual:true});
const {window}=dom; const doc=window.document;
window.fetch=(i,o)=>fetch(typeof i==='string'&&i.startsWith('/')?BASE+i:i,o);
window.print=()=>{};
window.HTMLFormElement.prototype.reportValidity=function(){return true;};
window.addEventListener('error',e=>errors.push('window.error: '+(e.error?.stack||e.message)));
window.addEventListener('unhandledrejection',e=>errors.push('unhandled: '+(e.reason?.stack||e.reason)));
window.console.error=(...a)=>errors.push('console.error: '+a.map(String).join(' '));
window.console.warn=()=>{};
async function waitFor(fn,timeout=5000){const s=Date.now();while(Date.now()-s<timeout){try{if(fn())return true;}catch{}await sleep(40);}return false;}
function nav(hash){ if(window.location.hash===hash) window.dispatchEvent(new window.HashChangeEvent('hashchange')); else window.location.hash=hash; }
const count=(s)=>doc.querySelectorAll(s).length;
const text=(s)=>doc.querySelector(s)?.textContent?.replace(/\s+/g,' ').trim()||'';
const results=[]; function check(l,c,e=''){results.push({ok:!!c,l,e});console.log((c?'PASS':'FAIL')+' — '+l+(c?'':'  '+e));}
function setInput(sel,val){
  const el=doc.querySelector(sel); if(!el) throw new Error('champ absent '+sel);
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  setter.call(el,String(val));
  el.dispatchEvent(new window.Event('input',{bubbles:true}));
  return el;
}
function setSelect(sel,val){
  const el=doc.querySelector(sel); if(!el) throw new Error('select absent '+sel);
  const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set;
  setter.call(el,val);
  el.dispatchEvent(new window.Event('change',{bubbles:true}));
  return el;
}

const authData = await fetch(BASE+'/api/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'mj@exemple.test', password: 'motdepasse' })
}).then((r) => r.json());
if (!authData.token) throw new Error('Connexion MJ impossible: ' + JSON.stringify(authData));
const api = (path, options = {}) => fetch(BASE + path, {
  ...options,
  headers: { Authorization: `Bearer ${authData.token}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
});
const me = await api('/api/me').then((r) => r.json());
const catsCampaign = (me.campaigns || []).find((c) => c.system === 'cats' && /Ronceval/.test(c.title || ''));
if (!catsCampaign) throw new Error('Campagne D&C introuvable: ' + JSON.stringify(me.campaigns));
const before = await api(`/api/characters?campaignId=${catsCampaign.id}`).then((r) => r.json());
const beforeCount = (before.member || []).length;

window.localStorage.setItem('gamemaster.token', authData.token);
window.localStorage.setItem('gamemaster.campaignId', String(catsCampaign.id));
window.eval(bundle); await sleep(700);

nav('#/characters');
await waitFor(()=>count('.char-card')===beforeCount && beforeCount>0);
check('Liste des chatons affichée', count('.char-card')===beforeCount, count('.char-card'));

doc.querySelector('#view-actions [data-act="new"]').click();
await waitFor(()=>!!doc.querySelector('#cats-character-form'));
check('Formulaire D&C ouvert', !!doc.querySelector('#cats-character-form'));

// ---- sections générées depuis character_schema
check('Section Identité générée', !!doc.querySelector('[data-form-section="identity"]'));
check('Section Qualités générée', !!doc.querySelector('[data-form-section="qualities"]'));
check('Section Points générée', !!doc.querySelector('[data-form-section="points"]'));
check('Section Talents générée', !!doc.querySelector('[data-form-section="talents"]'));
check('Section Miagie générée', !!doc.querySelector('[data-form-section="spells"]'));
check('Section Équipement générée', !!doc.querySelector('[data-form-section="equipment"]'));
check('Section Progression générée depuis le schéma', !!doc.querySelector('[data-form-section="progression"]'));
check('Expérience dans Progression', doc.querySelector('#cat-experience')?.closest('[data-form-section]')?.dataset.formSection==='progression');

// ---- champs pilotés par le schéma
check('Qualité Costaud numérique', doc.querySelector('#cat-costaud')?.type==='number');
check('Bornes de Costaud reprises du schéma', doc.querySelector('#cat-costaud')?.min==='1' && doc.querySelector('#cat-costaud')?.max==='5', doc.querySelector('#cat-costaud')?.outerHTML);
check('Enfance générée en liste', doc.querySelector('#cat-childhood')?.tagName==='SELECT');
check('Enfances proposées par le schéma', doc.querySelectorAll('#cat-childhood option').length===31, doc.querySelectorAll('#cat-childhood option').length);
check('Cœurs reliés à l’identifiant historique', !!doc.querySelector('#cat-heart'));
check('Amitié reliée à l’identifiant historique', !!doc.querySelector('#cat-friendship'));
check('Expérience bornée à 0', doc.querySelector('#cat-experience')?.min==='0');
check('Talents générés en multi-sélection', count('.talent-picker input[type="checkbox"]')===24, count('.talent-picker input[type="checkbox"]'));
check('Répéteur de sorts généré', !!doc.querySelector('[data-rep="spells"]'));
check('Répéteur d’objets généré', !!doc.querySelector('[data-rep="equipment"]'));
check('Champs cachés du schéma absents de l’interface', doc.querySelector('[data-field="used"]')===null);

// ---- max_formula recalculé en direct
check('Maximum de cœurs initial (3 + 3)', doc.querySelector('#cat-heart')?.max==='6', doc.querySelector('#cat-heart')?.max);
setInput('#cat-costaud','4');
await sleep(100);
check('Maximum de cœurs recalculé (4 + 3)', doc.querySelector('#cat-heart')?.max==='7', doc.querySelector('#cat-heart')?.max);
check('Maximum d’amitié recalculé (Mignon)', doc.querySelector('#cat-friendship')?.max==='3', doc.querySelector('#cat-friendship')?.max);
setInput('#cat-mignon','2');
await sleep(100);
check('Maximum d’amitié suit Mignon', doc.querySelector('#cat-friendship')?.max==='2', doc.querySelector('#cat-friendship')?.max);

// ---- création complète via les champs générés
setInput('#cat-name','Chaton Schéma');
setInput('#cat-player','Testeur');
setSelect('#cat-childhood','Chapprenti');
setInput('#cat-malin','3');
setInput('#cat-heart','7');
setInput('#cat-friendship','2');
setInput('#cat-experience','12');
setInput('#cat-gift','Retomber sur ses pattes');
setInput('#cat-trait','Curieux');

const talent=doc.querySelector('.talent-picker input[type="checkbox"]');
talent.checked=true;
const talentName=talent.value;

doc.querySelector('[data-add="spells"]').click();
await waitFor(()=>count('[data-rep="spells"] .repeater-row')===1);
const spellRow=doc.querySelector('[data-rep="spells"] .repeater-row');
const spellVoie=spellRow.querySelector('[data-field="voie"]');
check('Voie du sort initialisée sur la 1re option', spellVoie?.value==='Tours', spellVoie?.value);
spellRow.querySelector('[data-field="name"]').value='Patte de velours';
spellRow.querySelector('[data-field="difficulty"]').value='3';
spellRow.querySelector('[data-field="description"]').value='Un pas silencieux.';

doc.querySelector('[data-add="equipment"]').click();
await waitFor(()=>count('[data-rep="equipment"] .repeater-row')===1);
const equipmentRow=doc.querySelector('[data-rep="equipment"] .repeater-row');
equipmentRow.querySelector('[data-field="name"]').value='Corde de chanvre';
equipmentRow.querySelector('[data-field="qty"]').value='2';
equipmentRow.querySelector('[data-field="notes"]').value='Pour grimper.';

doc.querySelector('.modal [data-act="save"]').click();
await waitFor(()=>/Chaton Schéma/.test(text('.sheet-head h2')));
check('Chaton créé et fiche ouverte', /Chaton Schéma/.test(text('.sheet-head h2')), text('.sheet-head h2'));
const createdId=(window.location.hash.match(/characters\/(\d+)/)||[])[1];
check('Identifiant du chaton récupéré', !!createdId, window.location.hash);

// ---- persistance des valeurs lues par type
const saved = createdId ? await api(`/api/characters/${createdId}`).then((r) => r.json()) : null;
const data = saved?.system_data || {};
check('Qualité Costaud persistée', data.costaud===4, data.costaud);
check('Qualité Malin persistée', data.malin===3, data.malin);
check('Qualité Mignon persistée', data.mignon===2, data.mignon);
check('Cœurs persistés avec le bon maximum', data.heart_current===7, data.heart_current);
check('Amitié persistée avec le bon maximum', data.friendship_current===2, data.friendship_current);
check('Expérience persistée', data.experience===12, data.experience);
check('Enfance persistée', data.childhood==='Chapprenti', data.childhood);
check('Don et trait persistés', data.gift==='Retomber sur ses pattes' && data.trait==='Curieux', JSON.stringify([data.gift,data.trait]));
check('Talent sélectionné persisté', Array.isArray(data.talents) && data.talents.includes(talentName), JSON.stringify(data.talents));
check('Sort persisté depuis le répéteur', data.spells?.[0]?.name==='Patte de velours', JSON.stringify(data.spells));
check('Voie et difficulté du sort persistées', data.spells?.[0]?.voie==='Tours' && data.spells?.[0]?.difficulty===3, JSON.stringify(data.spells?.[0]));
check('Qualité du sort dérivée de la voie', data.spells?.[0]?.quality==='costaud', data.spells?.[0]?.quality);
check('Objet persisté depuis le répéteur', data.equipment?.[0]?.name==='Corde de chanvre' && data.equipment?.[0]?.qty===2, JSON.stringify(data.equipment));
check('Enfance recopiée dans classe et historique', saved?.class==='Chapprenti' && saved?.background==='Chapprenti', JSON.stringify([saved?.class,saved?.background]));
check('Expérience recopiée dans xp', saved?.xp===12, saved?.xp);
check('Fiche affichée avec les valeurs générées', /Costaud[\s\S]*4/.test(text('.abilities-row')) && /Patte de velours/.test(text('#view')), text('.abilities-row'));

// ---- nettoyage
if (createdId) {
  const del = await api(`/api/characters/${createdId}`, { method: 'DELETE' });
  check('Chaton de test supprimé', del.status===204 || del.status===200, del.status);
}
check('Aucune erreur JavaScript', errors.length===0, errors.join(' | '));

const passed=results.filter(r=>r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed===results.length?0:1);
