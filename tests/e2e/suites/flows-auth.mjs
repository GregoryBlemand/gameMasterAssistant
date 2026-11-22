import { JSDOM } from 'jsdom';
import { BASE, HTML as html, BUNDLE as bundle } from '../lib/env.mjs';
import { loginCookie, installBrowserFetch } from '../lib/session.mjs';
const errors=[]; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const dom=new JSDOM(html,{url:BASE + '/',runScripts:'outside-only',pretendToBeVisual:true});
const {window}=dom; const doc=window.document;
const browserSession=installBrowserFetch(window);
window.print=()=>{};
window.HTMLFormElement.prototype.reportValidity=function(){return true;};
window.addEventListener('error',e=>errors.push('window.error: '+(e.error?.stack||e.message)));
window.addEventListener('unhandledrejection',e=>errors.push('unhandled: '+(e.reason?.stack||e.reason)));
window.console.error=(...a)=>errors.push('console.error: '+a.map(String).join(' '));
async function waitFor(fn,timeout=5000){const s=Date.now();while(Date.now()-s<timeout){try{if(fn())return true;}catch{}await sleep(40);}return false;}
function nav(hash){ if(window.location.hash===hash) window.dispatchEvent(new window.HashChangeEvent('hashchange')); else window.location.hash=hash; }
const count=(s)=>doc.querySelectorAll(s).length; const text=(s)=>doc.querySelector(s)?.textContent?.replace(/\s+/g,' ').trim()||'';
const results=[]; function check(l,c,e=''){results.push({ok:!!c,l,e});console.log((c?'PASS':'FAIL')+' — '+l+(c?'':'  '+e));}
const setVal=(sel,val)=>{const el=doc.querySelector(sel); if(!el) throw new Error('champ absent '+sel); el.value=val;};
// React controlled input : passer par le setter natif puis déclencher l'évènement.
function setReactValue(el,val){
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  setter.call(el,val);
  el.dispatchEvent(new window.Event('input',{bubbles:true}));
}

const session = await loginCookie('mj@exemple.test');
const authData = { token: session.token };
browserSession.cookie = session.cookie;
window.localStorage.setItem('gamemaster.campaignId', '1');

window.eval(bundle); await sleep(700);

// ---- create character through UI
nav('#/characters'); await waitFor(()=>count('.char-card')===4);
doc.querySelector('#view-actions [data-act="new"]').click();
await waitFor(()=>!!doc.querySelector('#character-form'));
check('Formulaire création personnage ouvert', !!doc.querySelector('#character-form'));
setVal('#f-name','PJ Test UI'); setVal('#f-player','Testeur'); setVal('#f-class','Rôdeur'); setVal('#f-level','3'); setVal('#f-dex','16'); setVal('#f-hpmax','25'); setVal('#f-hpcur','25');
// add a feature through repeater
doc.querySelector('[data-add="features"]').click();
await waitFor(()=>count('[data-rep="features"] .repeater-row')===1);
check('Repeater capacité ajoute une ligne', count('[data-rep="features"] .repeater-row')===1);
const featRow=doc.querySelector('[data-rep="features"] .repeater-row');
featRow.querySelector('[data-field="name"]').value='Vision de chasse';
featRow.querySelector('[data-field="description"]').value='Avantage en Perception.';
// add an attack
doc.querySelector('[data-add="attacks"]').click();
const atkRow=doc.querySelector('[data-rep="attacks"] .repeater-row');
atkRow.querySelector('[data-field="name"]').value='Arc long';
atkRow.querySelector('[data-field="damage"]').value='1d8+3';
doc.querySelector('.modal [data-act="save"]').click();
const created=await waitFor(()=>/PJ Test UI/.test(text('.sheet-head h2')));
check('Personnage créé et fiche ouverte', created, text('#view-title'));
const createdId=(window.location.hash.match(/characters\/(\d+)/)||[])[1];
check('ID récupéré dans l\'URL', !!createdId, window.location.hash);
check('Capacité affichée sur la fiche', /Vision de chasse/.test(text('#view')));
check('Attaque affichée sur la fiche', /Arc long/.test(text('#view')));
check('Caractéristiques calculées (DEX 16 = +3)', /DEX[\s\S]*16/.test(text('.abilities-row')));

// ---- edit name via section editor (crayon de la carte => identité en édition)
nav('#/characters'); await waitFor(()=>count('.char-card')===5);
const editBtn=[...doc.querySelectorAll('[data-act="edit-character"]')].find(b=>/PJ Test UI/.test(b.closest('.char-card')?.textContent||''));
editBtn.click();
await waitFor(()=>!!doc.querySelector('.inline-section-form'));
check('Éditeur de section identité ouvert', !!doc.querySelector('.inline-section-form'));
const nameInput=doc.querySelector('.inline-section-form input');
setReactValue(nameInput,'PJ Test UI Modifié');
doc.querySelector('[data-act="save-section"]').click();
check('Personnage édité', await waitFor(()=>/PJ Test UI Modifié/.test(text('.sheet-head h2'))), text('#view-title'));

// ---- delete character from sheet header
doc.querySelector('#view-actions [data-act="delete-character"]').click();
await waitFor(()=>!!doc.querySelector('.modal [data-act="ok"]'));
check('Confirmation de suppression affichée', !!doc.querySelector('.modal [data-act="ok"]'));
doc.querySelector('.modal [data-act="ok"]').click();
check('Retour à la liste après suppression', await waitFor(()=>count('.char-card')===4), count('.char-card'));

// ---- create scene with NPC assignment
nav('#/adventure/trame'); await waitFor(()=>count('.scene')===6);
doc.querySelector('#view-actions [data-act="new-scene"]').click();
await waitFor(()=>!!doc.querySelector('#scene-form'));
check('Sélecteur PNJ listé dans le formulaire scène', count('#s-npcs [data-npc-option]')===5, count('#s-npcs [data-npc-option]'));
// cocher deux PNJ de la campagne (Aldric Vane et La Veuve des Brumes par nom)
const npcChecks=[...doc.querySelectorAll('#s-npcs [data-npc-option]')];
const aldric=npcChecks.find(c=>/Aldric Vane/.test(c.closest('label').textContent));
const veuve=npcChecks.find(c=>/Veuve des Brumes/.test(c.closest('label').textContent));
check('PNJ de la campagne présents dans le sélecteur', !!aldric && !!veuve);
aldric.click(); veuve.click();
setVal('#s-title','Scène UI Test'); setVal('#s-summary','Résumé de test'); setVal('#s-status','active');
doc.querySelector('.modal [data-act="save"]').click();
check('Scène créée visible dans la trame', await waitFor(()=>/Scène UI Test/.test(text('#tab-content'))), count('.scene'));
check('Trame contient 7 scènes', count('.scene')===7, count('.scene'));
const sceneEl=[...doc.querySelectorAll('.scene')].find(s=>/Scène UI Test/.test(s.textContent));
check('PNJ assignés affichés sur la carte de scène', sceneEl && /Aldric Vane/.test(sceneEl.querySelector('[data-scene-npcs]').textContent) && /Veuve des Brumes/.test(sceneEl.querySelector('[data-scene-npcs]').textContent), sceneEl?.querySelector('[data-scene-npcs]')?.textContent);
const createdSceneId=sceneEl?.querySelector('[data-scene-edit]')?.dataset.sceneEdit;
check('ID de scène récupéré', !!createdSceneId, createdSceneId);

// ---- assign the same NPC to a second scene (multi-scène) via le formulaire d'édition
const editSceneBtn=[...doc.querySelectorAll('[data-scene-edit]')].find(b=>b.dataset.sceneEdit!==createdSceneId && /Catacombes/.test(b.closest('.scene')?.textContent||''));
editSceneBtn.click();
await waitFor(()=>!!doc.querySelector('#scene-form'));
const npcChecks2=[...doc.querySelectorAll('#s-npcs [data-npc-option]')];
const aldric2=npcChecks2.find(c=>/Aldric Vane/.test(c.closest('label').textContent));
check('PNJ déjà assigné coché à l\'édition', aldric2?.checked===false, String(aldric2?.checked));
aldric2.click();
doc.querySelector('.modal [data-act="save"]').click();
const pillOf=(re)=>{const el=[...doc.querySelectorAll('.scene')].find(s=>re.test(s.textContent||'')); return el?.querySelector('[data-scene-npcs]')?.textContent||'';};
check('Même PNJ assigné à deux scènes', await waitFor(()=>/Aldric Vane/.test(pillOf(/Catacombes/)) && /Aldric Vane/.test(pillOf(/Scène UI Test/))), pillOf(/Catacombes/)+' | '+pillOf(/Scène UI Test/));

// ---- uncheck all NPCs on the test scene (retrait d'assignation)
const editBtn2=[...doc.querySelectorAll('[data-scene-edit]')].find(b=>b.dataset.sceneEdit===createdSceneId);
editBtn2.click();
await waitFor(()=>!!doc.querySelector('#scene-form'));
const npcChecks3=[...doc.querySelectorAll('#s-npcs [data-npc-option]')];
check('Cases PNJ cochées à l\'ouverture', npcChecks3.filter(c=>c.checked).length===2, npcChecks3.filter(c=>c.checked).length);
npcChecks3.filter(c=>c.checked).forEach(c=>c.click());
doc.querySelector('.modal [data-act="save"]').click();
const testScene=()=>[...doc.querySelectorAll('.scene')].find(s=>/Scène UI Test/.test(s.textContent||''));
check('Pill PNJ retiré après décochage', await waitFor(()=>{const el=testScene(); return Boolean(el) && !el.querySelector('[data-scene-npcs]');}), 'scène ou pill manquante');
// delete scene
await waitFor(()=>[...doc.querySelectorAll('[data-scene-delete]')].some(b=>{const row=b.closest('.scene'); return /Scène UI Test/.test(row?.textContent||'');}));
const delBtn=[...doc.querySelectorAll('[data-scene-delete]')].find(b=>{const row=b.closest('.scene'); return /Scène UI Test/.test(row?.textContent||'');});
delBtn.click();
await waitFor(()=>!!doc.querySelector('.modal [data-act="ok"]'));
doc.querySelector('.modal [data-act="ok"]').click();
check('Scène supprimée', await waitFor(()=>count('.scene')===6), count('.scene'));

// ---- create NPC
nav('#/adventure/pnj'); await waitFor(()=>count('.npc-card')===5);
doc.querySelector('#view-actions [data-act="new-npc"]').click();
await waitFor(()=>!!doc.querySelector('#npc-form'));
setVal('#n-name','PNJ UI Test'); setVal('#n-role','Espion'); setVal('#n-secret','Secret de test');
doc.querySelector('.modal [data-act="save"]').click();
check('PNJ créé', await waitFor(()=>/PNJ UI Test/.test(text('#tab-content'))), count('.npc-card'));

// ---- create campaign (assistant en deux étapes, T-FIX-06)
doc.querySelector('#new-campaign').click();
await waitFor(()=>!!doc.querySelector('#campaign-form'));
check('Assistant : étape 1 avec choix du système', count('[data-system]')===3 && !!doc.querySelector('.modal [data-act="next"]') && !doc.querySelector('#c-title'), 'systèmes='+count('[data-system]')+' next='+count('.modal [data-act="next"]')+' titre='+count('#c-title'));
doc.querySelector('[data-system="dnd5e"]').click();
check('Système dnd5e sélectionné', doc.querySelector('[data-system="dnd5e"]')?.getAttribute('aria-checked')==='true', doc.querySelector('[data-system="dnd5e"]')?.getAttribute('aria-checked'));
doc.querySelector('#campaign-form').closest('.modal').querySelector('[data-act="next"]').click();
await waitFor(()=>!!doc.querySelector('#c-title'));
check('Assistant : étape 2 avec détails', !!doc.querySelector('.wizard-summary') && /Donjons & Dragons/.test(text('.wizard-summary')) && !!doc.querySelector('#campaign-form input[name="system"][value="dnd5e"]'), text('.wizard-summary'));
doc.querySelector('#campaign-form').closest('.modal').querySelector('[data-act="back"]').click();
await waitFor(()=>!!doc.querySelector('[data-system="dnd5e"]'));
check('Retour à l’étape 1 : système conservé', doc.querySelector('[data-system="dnd5e"]')?.getAttribute('aria-checked')==='true', doc.querySelector('[data-system="dnd5e"]')?.getAttribute('aria-checked'));
doc.querySelector('#campaign-form').closest('.modal').querySelector('[data-act="next"]').click();
await waitFor(()=>!!doc.querySelector('#c-title'));
setVal('#c-title','Campagne UI Test');
doc.querySelector('#campaign-form').closest('.modal').querySelector('[data-act="save"]').click();
check('Campagne créée et sélectionnée', await waitFor(()=>/Campagne UI Test/.test(text('.hero-title'))), text('.hero-title'));
check('Sélecteur a 2 campagnes', doc.querySelectorAll('#campaign-select option').length===2, doc.querySelectorAll('#campaign-select option').length);
// delete test campaign
doc.querySelector('#edit-campaign').click();
await waitFor(()=>!!doc.querySelector('#campaign-form'));
doc.querySelector('#campaign-form').closest('.modal').querySelector('[data-act="delete"]').click();
await waitFor(()=>!!doc.querySelector('.modal [data-act="ok"]'));
doc.querySelector('.modal [data-act="ok"]').click();
// Après suppression, l'application redirige vers la liste des campagnes (#/campaigns).
check('Redirection vers la liste des campagnes', await waitFor(()=>window.location.hash.replace(/\/+$/,'')==='#/campaigns' && /Bonjour/.test(text('.hero-title'))), window.location.hash+' | '+text('.hero-title'));
check('Campagne supprimée, seule la campagne d\'origine reste', await waitFor(()=>count('.campaign-card')===1 && /Les Ombres de Valmore/.test(text('.campaign-grid'))), 'cartes='+count('.campaign-card')+' | sélecteur='+doc.querySelectorAll('#campaign-select option').length+' | '+text('.campaign-grid'));
check('Liste : une seule section MJ', count('.campaign-section')===1 && /Mes campagnes de MJ/.test(text('.section-heading h2')), 'sections='+count('.campaign-section')+' | '+text('.section-heading h2'));
// Rouvrir la campagne d'origine depuis la liste.
doc.querySelector('.campaign-card-main').click();
check('Retour à la campagne d\'origine', await waitFor(()=>/Les Ombres de Valmore/.test(text('.hero-title')) && window.location.hash.replace(/\/+$/,'')==='#/dashboard'), window.location.hash+' | '+text('.hero-title'));

check('Aucune erreur JavaScript', errors.length===0, '\n  '+errors.slice(0,8).join('\n  '));
console.log('\n'+results.filter(r=>r.ok).length+'/'+results.length+' tests réussis');
if(errors.length){console.log('ERREURS:');for(const e of errors.slice(0,10))console.log(' -',e);}
process.exit(results.some(r=>!r.ok)?1:0);
