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
const count=(s)=>doc.querySelectorAll(s).length;
const results=[]; function check(l,c,e=''){results.push({ok:!!c,l,e});console.log((c?'PASS':'FAIL')+' — '+l+(c?'':'  '+e));}
const setVal=(sel,val)=>{const el=doc.querySelector(sel); if(!el) throw new Error('champ absent '+sel); el.value=val;};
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

nav('#/adventure/pnj');
await waitFor(()=>count('.npc-card')>0);
const initial=count('.npc-card');
check('Onglet PNJ listé', initial===5, initial);
const plainCard=[...doc.querySelectorAll('.npc-card')].find(c=>/Aldric Vane/.test(c.textContent));
check('PNJ sans PV seedé : aucun bloc PV', plainCard && !plainCard.querySelector('[data-npc-hp]'));
check('PNJ sans PV seedé : capacité affichée', /Autorité du bourgmestre/.test(plainCard?.querySelector('[data-npc-abilities]')?.textContent||''));
const brenCard=[...doc.querySelectorAll('.npc-card')].find(c=>/Bren Hardivane/.test(c.textContent));
check('PNJ seedé blessé : PV 38 / 45', /38 \/ 45/.test(brenCard?.querySelector('[data-npc-hp]')?.textContent||''), brenCard?.querySelector('[data-npc-hp]')?.textContent);
check('PNJ seedé : résistance affichée', /contondant non magique/.test(brenCard?.querySelector('[data-npc-resistances]')?.textContent||''));
check('PNJ seedé : immunité affichée', /peur/.test(brenCard?.querySelector('[data-npc-immunities]')?.textContent||''));

// ---- création avec attributs de combat
doc.querySelector('#view-actions [data-act="new-npc"]').click();
await waitFor(()=>!!doc.querySelector('#npc-form'));
check('Formulaire PNJ ouvert', !!doc.querySelector('#npc-form'));
check('Champ PV maximum présent', !!doc.querySelector('#n-max-hp'));
check('Champ PV actuels présent', !!doc.querySelector('#n-current-hp'));
check('Champ résistances présent', !!doc.querySelector('#n-resistances'));
check('Champ immunités présent', !!doc.querySelector('#n-immunities'));
check('Bouton ajout de capacité présent', !!doc.querySelector('[data-add="abilities"]'));
check('Répéteur de capacités vide au départ', count('[data-rep="abilities"] .repeater-row')===0);
check('Section fiche système optionnelle présente', !!doc.querySelector('[data-form-section="npc-system"]'));
check('Champ système D&D niveau présent', !!doc.querySelector('#npc-sys-level'));
check('Champ système D&D dextérité présent', !!doc.querySelector('#npc-sys-dex'));
check('Classe d’armure first-class présente', !!doc.querySelector('#n-armor-class'));
check('Bonus d’initiative first-class présent', !!doc.querySelector('#n-initiative-bonus'));
check('Aucune valeur par défaut injectée dans la fiche', doc.querySelector('#npc-sys-level').value==='' && doc.querySelector('#npc-sys-dex').value==='');

setVal('#n-name','PNJ Stats UI');
setVal('#n-role','Capitaine renégat');
setVal('#n-location','Tour effondrée');
setVal('#n-max-hp','30');
setVal('#n-current-hp','18');
setVal('#n-resistances','feu, poison');
setVal('#n-immunities','charmé');
setVal('#n-armor-class','15');
setVal('#n-initiative-bonus','2');
setVal('#npc-sys-level','3');
setVal('#npc-sys-dex','14');

doc.querySelector('[data-add="abilities"]').click();
await waitFor(()=>count('[data-rep="abilities"] .repeater-row')===1);
doc.querySelector('[data-add="abilities"]').click();
await waitFor(()=>count('[data-rep="abilities"] .repeater-row')===2);
check('Deux capacités ajoutées', count('[data-rep="abilities"] .repeater-row')===2);
const rows=[...doc.querySelectorAll('[data-rep="abilities"] .repeater-row')];
setReactValue(rows[0].querySelector('[data-ability-name]'),'Résistance à la magie');
setReactValue(rows[0].querySelector('[data-ability-description]'),'Avantage aux jets contre les sorts.');
setReactValue(rows[1].querySelector('[data-ability-name]'),'Attaque sournoise');
setReactValue(rows[1].querySelector('[data-ability-description]'),'2d6 une fois par tour.');
await sleep(80);

doc.querySelector('.modal [data-act="save"]').click();
const created=await waitFor(()=>[...doc.querySelectorAll('.npc-card')].some(c=>/PNJ Stats UI/.test(c.textContent)));
check('PNJ créé et affiché dans la liste', created, count('.npc-card'));
const card=[...doc.querySelectorAll('.npc-card')].find(c=>/PNJ Stats UI/.test(c.textContent));
check('PV affichés sur la carte', /18 \/ 30/.test(card?.querySelector('[data-npc-hp]')?.textContent||''), card?.querySelector('[data-npc-hp]')?.textContent);
check('Barre de PV proportionnelle (18/30 = 60%)', card?.querySelector('[data-npc-hp] .hp-fill')?.style.width==='60%', card?.querySelector('[data-npc-hp] .hp-fill')?.style.width);
check('Résistances en badges', /feu/.test(card?.querySelector('[data-npc-resistances]')?.textContent||'') && /poison/.test(card?.querySelector('[data-npc-resistances]')?.textContent||''), card?.querySelector('[data-npc-resistances]')?.textContent);
check('Immunités en badges', /charmé/.test(card?.querySelector('[data-npc-immunities]')?.textContent||''), card?.querySelector('[data-npc-immunities]')?.textContent);
check('Capacités listées sur la carte', /Résistance à la magie/.test(card?.querySelector('[data-npc-abilities]')?.textContent||'') && /Avantage aux jets/.test(card?.querySelector('[data-npc-abilities]')?.textContent||''), card?.querySelector('[data-npc-abilities]')?.textContent);
const sheetText=card?.querySelector('[data-npc-sheet]')?.textContent||'';
check('Résumé de fiche partielle affiché', /Niveau : 3/.test(sheetText) && /Dextérité : 14/.test(sheetText), sheetText);
check('Résumé inclut les champs first-class renseignés', /Classe d'armure : 15/.test(sheetText) && /Initiative : \+2/.test(sheetText), sheetText);

// ---- relecture via l'API
// Le navigateur a rafraîchi la session : utiliser son jeton courant, sinon le
// jeton initial est rejeté (rotation = nouvel identifiant de session).
const token=browserSession.token || authData.token;
const list=await fetch(BASE + '/api/npcs?campaignId=1',{headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json());
const npc=(list.member||[]).find(n=>n.name==='PNJ Stats UI');
check('PNJ retrouvé par l\'API', !!npc);
check('PV maximum persistés', npc?.max_hp===30, npc?.max_hp);
check('PV actuels persistés', npc?.current_hp===18, npc?.current_hp);
check('Résistances persistées', JSON.stringify(npc?.resistances)===JSON.stringify(['feu','poison']), JSON.stringify(npc?.resistances));
check('Immunités persistées', JSON.stringify(npc?.immunities)===JSON.stringify(['charmé']), JSON.stringify(npc?.immunities));
check('Deux capacités persistées', npc?.abilities?.length===2, npc?.abilities?.length);
check('Première capacité complète', npc?.abilities?.[0]?.name==='Résistance à la magie' && /Avantage/.test(npc?.abilities?.[0]?.description||''), JSON.stringify(npc?.abilities?.[0]));
check('Données système partielles persistées', npc?.system_data?.level===3 && npc?.system_data?.dex===14 && Object.keys(npc?.system_data||{}).length===2, JSON.stringify(npc?.system_data));
check('Classe d’armure persistée', npc?.armor_class===15, npc?.armor_class);
check('Bonus d’initiative persisté', npc?.initiative_bonus===2, npc?.initiative_bonus);
check('Système hérité de la campagne exposé', npc?.system==='dnd5e', npc?.system);

// ---- réédition : les valeurs sont rechargées
const editBtn=[...doc.querySelectorAll('[data-npc-edit]')].find(b=>b.dataset.npcEdit===String(npc.id));
editBtn.click();
await waitFor(()=>!!doc.querySelector('#npc-form'));
check('Formulaire d\'édition ouvert', !!doc.querySelector('#npc-form'));
check('PV maximum rechargés', doc.querySelector('#n-max-hp').value==='30', doc.querySelector('#n-max-hp').value);
check('PV actuels rechargés', doc.querySelector('#n-current-hp').value==='18', doc.querySelector('#n-current-hp').value);
check('Fiche partielle rechargée', doc.querySelector('#npc-sys-level').value==='3' && doc.querySelector('#npc-sys-dex').value==='14', [doc.querySelector('#npc-sys-level').value, doc.querySelector('#npc-sys-dex').value].join(' | '));
check('Résistances rechargées', doc.querySelector('#n-resistances').value==='feu, poison', doc.querySelector('#n-resistances').value);
check('Immunités rechargées', doc.querySelector('#n-immunities').value==='charmé', doc.querySelector('#n-immunities').value);
check('Deux lignes de capacités rechargées', count('[data-rep="abilities"] .repeater-row')===2, count('[data-rep="abilities"] .repeater-row'));
const editRows=[...doc.querySelectorAll('[data-rep="abilities"] .repeater-row')];
check('Noms de capacités rechargés', editRows[0]?.querySelector('[data-ability-name]')?.value==='Résistance à la magie' && editRows[1]?.querySelector('[data-ability-name]')?.value==='Attaque sournoise', editRows.map(r=>r.querySelector('[data-ability-name]')?.value).join(' | '));

// ---- modification : vider un champ optionnel et retirer une capacité
setVal('#n-current-hp','');
setVal('#npc-sys-dex','');
[...doc.querySelectorAll('[data-rep="abilities"] [data-remove]')][1].click();
await waitFor(()=>count('[data-rep="abilities"] .repeater-row')===1);
doc.querySelector('.modal [data-act="save"]').click();
let updatedNpc=null;
for(let i=0;i<50;i++){
  await sleep(120);
  const l=await fetch(BASE + '/api/npcs?campaignId=1',{headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json());
  updatedNpc=(l.member||[]).find(x=>x.id===npc.id);
  if(updatedNpc && updatedNpc.current_hp == null && (updatedNpc.abilities||[]).length===1) break;
}
check('PV actuels effacés (null)', updatedNpc?.current_hp == null, JSON.stringify(updatedNpc?.current_hp));
check('Capacité retirée', (updatedNpc?.abilities||[]).length===1, JSON.stringify(updatedNpc?.abilities));
check('Clé de fiche vidée supprimée', updatedNpc?.system_data?.level===3 && !('dex' in (updatedNpc?.system_data||{})), JSON.stringify(updatedNpc?.system_data));
const updatedCard=[...doc.querySelectorAll('.npc-card')].find(c=>/PNJ Stats UI/.test(c.textContent));
check('PV non suivis affichés au maximum', /30 \/ 30/.test(updatedCard?.querySelector('[data-npc-hp]')?.textContent||''), updatedCard?.querySelector('[data-npc-hp]')?.textContent);

// ---- nettoyage
await fetch(`${BASE}/api/npcs/${npc.id}`,{method:'DELETE',headers:{Authorization:`Bearer ${token}`}});
check('Aucune erreur JavaScript', errors.length===0, errors.join(' | '));

const passed=results.filter(r=>r.ok).length;
console.log(`\n${passed}/${results.length} tests réussis`);
process.exit(passed===results.length?0:1);
