import {
  escapeHtml,
  escapeAttr,
  openModal,
  confirmDialog,
  toast,
  readForm
} from '../utils.js';
import { ABILITIES, SKILLS, CLASSES, RACES, ALIGNMENTS } from '../labels.js';

const NUMERIC_FIELDS = [
  'level', 'xp', 'armor_class', 'speed', 'max_hp', 'current_hp', 'temp_hp',
  'hit_dice_used', 'initiative_bonus', 'str', 'dex', 'con', 'int', 'wis', 'cha'
];

export function blankCharacter() {
  return {
    name: '',
    player_name: '',
    race: '',
    class: '',
    subclass: '',
    level: 1,
    background: '',
    alignment: '',
    xp: 0,
    armor_class: 10,
    speed: 30,
    max_hp: 10,
    current_hp: 10,
    temp_hp: 0,
    hit_dice_max: '1d8',
    hit_dice_used: 0,
    initiative_bonus: 0,
    str: 10,
    dex: 10,
    con: 10,
    int: 10,
    wis: 10,
    cha: 10,
    spellcasting_ability: '',
    saving_throw_profs: [],
    skill_profs: {},
    attacks: [],
    features: [],
    spells: [],
    spell_slots: {},
    equipment: [],
    currencies: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
    conditions: [],
    appearance: '',
    personality: '',
    ideals: '',
    bonds: '',
    flaws: '',
    backstory: '',
    notes: '',
    color: '#d9b25e'
  };
}

function options(list, selected) {
  return list
    .map((value) => `<option value="${escapeAttr(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(value)}</option>`)
    .join('');
}

function abilityOptions(selected) {
  return ABILITIES.map(
    (a) => `<option value="${a.key}" ${a.key === selected ? 'selected' : ''}>${a.short} — ${escapeHtml(a.name)}</option>`
  ).join('');
}

/* ------------------------------------------------------------- Row forms */

function attackRow(a = {}) {
  return `
    <div class="repeater-row">
      <div class="rep-grid">
        <div class="field mini"><label>Nom</label><input data-field="name" value="${escapeAttr(a.name || '')}" placeholder="Épée longue" /></div>
        <div class="field mini"><label>Caractéristique</label><select data-field="ability">${abilityOptions(a.ability || 'str')}</select></div>
        <div class="field mini"><label>Dégâts</label><input data-field="damage" value="${escapeAttr(a.damage || '')}" placeholder="1d8+3" /></div>
        <div class="field mini"><label>Type</label><input data-field="damage_type" value="${escapeAttr(a.damage_type || '')}" placeholder="tranchant" /></div>
        <div class="field mini"><label>Notes</label><input data-field="notes" value="${escapeAttr(a.notes || '')}" placeholder="Finesse, portée…" /></div>
        <label class="checkbox" style="align-self:end;margin-bottom:9px"><input type="checkbox" data-field="proficient" ${a.proficient !== false ? 'checked' : ''} /> Maîtrise</label>
      </div>
      <button class="row-remove" type="button" data-remove title="Supprimer">×</button>
    </div>`;
}

function featureRow(f = {}) {
  return `
    <div class="repeater-row">
      <div class="rep-grid">
        <div class="field mini"><label>Nom</label><input data-field="name" value="${escapeAttr(f.name || '')}" placeholder="Inspiration bardique" /></div>
        <div class="field mini"><label>Source</label><input data-field="source" value="${escapeAttr(f.source || '')}" placeholder="Barde 1" /></div>
        <div class="field mini"><label>Utilisations</label><input data-field="uses" value="${escapeAttr(f.uses || '')}" placeholder="2 / repos court" /></div>
        <div class="field mini full"><label>Description</label><textarea data-field="description" rows="2" placeholder="Effet de la capacité…">${escapeHtml(f.description || '')}</textarea></div>
      </div>
      <button class="row-remove" type="button" data-remove title="Supprimer">×</button>
    </div>`;
}

function spellRow(s = {}) {
  const levels = Array.from({ length: 10 }, (_, i) => i);
  return `
    <div class="repeater-row">
      <div class="rep-grid">
        <div class="field mini"><label>Nom</label><input data-field="name" value="${escapeAttr(s.name || '')}" placeholder="Boule de feu" /></div>
        <div class="field mini"><label>Niveau</label><select data-field="level">${levels
          .map((l) => `<option value="${l}" ${Number(s.level ?? 0) === l ? 'selected' : ''}>${l === 0 ? 'Tour de magie' : `Niv. ${l}`}</option>`)
          .join('')}</select></div>
        <div class="field mini"><label>École</label><input data-field="school" value="${escapeAttr(s.school || '')}" placeholder="Évocation" /></div>
        <div class="field mini"><label>Incantation</label><input data-field="casting_time" value="${escapeAttr(s.casting_time || '')}" placeholder="1 action" /></div>
        <div class="field mini"><label>Portée</label><input data-field="range" value="${escapeAttr(s.range || '')}" placeholder="18 m" /></div>
        <div class="field mini"><label>Composantes</label><input data-field="components" value="${escapeAttr(s.components || '')}" placeholder="V, S, M" /></div>
        <div class="field mini"><label>Durée</label><input data-field="duration" value="${escapeAttr(s.duration || '')}" placeholder="Instantanée" /></div>
        <div class="field mini full"><label>Description</label><textarea data-field="description" rows="2" placeholder="Effet du sort…">${escapeHtml(s.description || '')}</textarea></div>
        <label class="checkbox"><input type="checkbox" data-field="concentration" ${s.concentration ? 'checked' : ''} /> Concentration</label>
        <label class="checkbox"><input type="checkbox" data-field="ritual" ${s.ritual ? 'checked' : ''} /> Rituel</label>
        <label class="checkbox"><input type="checkbox" data-field="prepared" ${s.prepared !== false ? 'checked' : ''} /> Préparé</label>
      </div>
      <button class="row-remove" type="button" data-remove title="Supprimer">×</button>
    </div>`;
}

function equipmentRow(e = {}) {
  return `
    <div class="repeater-row">
      <div class="rep-grid">
        <div class="field mini"><label>Objet</label><input data-field="name" value="${escapeAttr(e.name || '')}" placeholder="Corde de soie" /></div>
        <div class="field mini"><label>Qté</label><input type="number" data-field="qty" value="${escapeAttr(e.qty ?? 1)}" min="0" /></div>
        <div class="field mini"><label>Poids (kg)</label><input type="number" step="0.1" data-field="weight" value="${escapeAttr(e.weight ?? 0)}" min="0" /></div>
        <div class="field mini"><label>Notes</label><input data-field="notes" value="${escapeAttr(e.notes || '')}" placeholder="Description" /></div>
      </div>
      <button class="row-remove" type="button" data-remove title="Supprimer">×</button>
    </div>`;
}

const REPEATERS = {
  attacks: { items: (c) => c.attacks, row: attackRow },
  features: { items: (c) => c.features, row: featureRow },
  spells: { items: (c) => c.spells, row: spellRow },
  equipment: { items: (c) => c.equipment, row: equipmentRow }
};

/* ---------------------------------------------------------------- Collect */

function collectItems(root, name) {
  const container = root.querySelector(`[data-rep="${name}"]`);
  if (!container) return [];
  return [...container.querySelectorAll('.repeater-row')]
    .map((row) => {
      const item = {};
      row.querySelectorAll('[data-field]').forEach((input) => {
        const field = input.dataset.field;
        if (input.type === 'checkbox') item[field] = input.checked;
        else if (field === 'level' || input.type === 'number') {
          item[field] = input.value === '' ? 0 : Number(input.value);
        } else item[field] = input.value;
      });
      return item;
    })
    .filter((item) => {
      if ((item.name || '').trim() !== '') return true;
      return (item.description || '').trim() !== '';
    });
}

function collectPayload(form) {
  const data = readForm(form);
  const payload = {
    name: (data.name || '').trim(),
    player_name: data.player_name || '',
    race: data.race || '',
    class: data.class || '',
    subclass: data.subclass || '',
    background: data.background || '',
    alignment: data.alignment || '',
    hit_dice_max: data.hit_dice_max || '',
    spellcasting_ability: data.spellcasting_ability || '',
    color: data.color || '#d9b25e',
    appearance: data.appearance || '',
    personality: data.personality || '',
    ideals: data.ideals || '',
    bonds: data.bonds || '',
    flaws: data.flaws || '',
    backstory: data.backstory || '',
    notes: data.notes || ''
  };

  for (const field of NUMERIC_FIELDS) payload[field] = Number(data[field] || 0);

  payload.saving_throw_profs = ABILITIES.filter(
    (a) => form.querySelector(`[name="save_${a.key}"]`)?.checked
  ).map((a) => a.key);

  payload.skill_profs = {};
  for (const skill of SKILLS) {
    const value = form.querySelector(`[name="skill_${skill.key}"]`)?.value;
    if (value && value !== 'none') payload.skill_profs[skill.key] = value;
  }

  payload.attacks = collectItems(form, 'attacks');
  payload.features = collectItems(form, 'features');
  payload.spells = collectItems(form, 'spells');
  payload.equipment = collectItems(form, 'equipment');

  payload.spell_slots = {};
  for (let level = 1; level <= 9; level += 1) {
    const max = Number(form.querySelector(`[name="slot_max_${level}"]`)?.value || 0);
    const used = Number(form.querySelector(`[name="slot_used_${level}"]`)?.value || 0);
    if (max > 0 || used > 0) payload.spell_slots[level] = { max, used: Math.min(used, max) };
  }

  payload.currencies = {
    pp: Number(data.cur_pp || 0),
    gp: Number(data.cur_gp || 0),
    ep: Number(data.cur_ep || 0),
    sp: Number(data.cur_sp || 0),
    cp: Number(data.cur_cp || 0)
  };

  payload.conditions = String(data.conditions_text || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  return payload;
}

/* ------------------------------------------------------------------- Body */

function formBody(c) {
  const saves = new Set(c.saving_throw_profs || []);
  const skills = c.skill_profs || {};
  const slots = c.spell_slots || {};
  const cur = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...(c.currencies || {}) };

  const skillRows = SKILLS.map((skill) => {
    const ability = ABILITIES.find((a) => a.key === skill.ability);
    return `
      <div class="skill-form-row">
        <div class="skill-form-name">
          <span>${escapeHtml(skill.name)}</span>
          <span class="skill-ability">${ability?.short || ''}</span>
        </div>
        <select name="skill_${skill.key}">
          <option value="none">—</option>
          <option value="proficient" ${skills[skill.key] === 'proficient' ? 'selected' : ''}>Maîtrise</option>
          <option value="expertise" ${skills[skill.key] === 'expertise' ? 'selected' : ''}>Expertise</option>
        </select>
      </div>`;
  }).join('');

  const saveBoxes = ABILITIES.map(
    (a) => `
      <label class="checkbox">
        <input type="checkbox" name="save_${a.key}" ${saves.has(a.key) ? 'checked' : ''} />
        ${a.short} — ${escapeHtml(a.name)}
      </label>`
  ).join('');

  const abilityInputs = ABILITIES.map(
    (a) => `
      <div class="field">
        <label for="f-${a.key}">${a.short}</label>
        <input id="f-${a.key}" type="number" name="${a.key}" value="${escapeAttr(c[a.key] ?? 10)}" min="1" max="30" />
      </div>`
  ).join('');

  const slotRows = Array.from({ length: 9 }, (_, i) => i + 1)
    .map((level) => {
      const slot = slots[level] || slots[String(level)] || { max: 0, used: 0 };
      return `
        <div class="slot-form-row">
          <span>Niveau ${level}</span>
          <div class="inline-fields">
            <input type="number" name="slot_max_${level}" value="${escapeAttr(slot.max ?? 0)}" min="0" title="Emplacements max" />
            <input type="number" name="slot_used_${level}" value="${escapeAttr(slot.used ?? 0)}" min="0" title="Utilisés" />
          </div>
        </div>`;
    })
    .join('');

  const currencyInputs = ['pp', 'gp', 'ep', 'sp', 'cp']
    .map(
      (coin) => `
      <div class="field mini">
        <label for="cur-${coin}">${coin.toUpperCase()}</label>
        <input id="cur-${coin}" type="number" name="cur_${coin}" value="${escapeAttr(cur[coin] ?? 0)}" min="0" />
      </div>`
    )
    .join('');

  return `
    <form id="character-form">
      <div class="form-section">
        <div class="form-section-title">Identité</div>
        <div class="form-grid">
          <div class="field span-2">
            <label for="f-name">Nom du personnage *</label>
            <input id="f-name" name="name" required value="${escapeAttr(c.name || '')}" placeholder="Ex. Elara Vent-d'Argent" />
          </div>
          <div class="field"><label for="f-player">Joueur</label><input id="f-player" name="player_name" value="${escapeAttr(c.player_name || '')}" placeholder="Prénom du joueur" /></div>
          <div class="field"><label for="f-level">Niveau</label><input id="f-level" type="number" name="level" value="${escapeAttr(c.level ?? 1)}" min="1" max="20" /></div>
          <div class="field">
            <label for="f-race">Race</label>
            <input id="f-race" name="race" list="races-list" value="${escapeAttr(c.race || '')}" placeholder="Demi-elfe" />
          </div>
          <div class="field">
            <label for="f-class">Classe</label>
            <input id="f-class" name="class" list="classes-list" value="${escapeAttr(c.class || '')}" placeholder="Barde" />
          </div>
          <div class="field"><label for="f-subclass">Sous-classe</label><input id="f-subclass" name="subclass" value="${escapeAttr(c.subclass || '')}" placeholder="Collège du Savoir" /></div>
          <div class="field"><label for="f-background">Historique</label><input id="f-background" name="background" value="${escapeAttr(c.background || '')}" placeholder="Artiste" /></div>
          <div class="field">
            <label for="f-alignment">Alignement</label>
            <input id="f-alignment" name="alignment" list="alignments-list" value="${escapeAttr(c.alignment || '')}" placeholder="Chaotique Bon" />
          </div>
          <div class="field"><label for="f-xp">Points d'expérience</label><input id="f-xp" type="number" name="xp" value="${escapeAttr(c.xp ?? 0)}" min="0" /></div>
          <div class="field"><label for="f-color">Couleur</label><input id="f-color" type="color" name="color" value="${escapeAttr(c.color || '#d9b25e')}" /></div>
          <div class="field">
            <label for="f-spell-ability">Caractéristique d'incantation</label>
            <select id="f-spell-ability" name="spellcasting_ability">
              <option value="">— Aucune —</option>
              ${ABILITIES.map((a) => `<option value="${a.key}" ${c.spellcasting_ability === a.key ? 'selected' : ''}>${a.short} — ${escapeHtml(a.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Caractéristiques</div>
        <div class="form-grid cols-3">${abilityInputs}</div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Combat &amp; vitalité</div>
        <div class="form-grid cols-3">
          <div class="field"><label for="f-ac">Classe d'armure</label><input id="f-ac" type="number" name="armor_class" value="${escapeAttr(c.armor_class ?? 10)}" min="0" /></div>
          <div class="field"><label for="f-init">Bonus d'initiative</label><input id="f-init" type="number" name="initiative_bonus" value="${escapeAttr(c.initiative_bonus ?? 0)}" /></div>
          <div class="field"><label for="f-speed">Vitesse (m)</label><input id="f-speed" type="number" name="speed" value="${escapeAttr(c.speed ?? 9)}" min="0" /></div>
          <div class="field"><label for="f-hpmax">PV maximum</label><input id="f-hpmax" type="number" name="max_hp" value="${escapeAttr(c.max_hp ?? 10)}" min="0" /></div>
          <div class="field"><label for="f-hpcur">PV actuels</label><input id="f-hpcur" type="number" name="current_hp" value="${escapeAttr(c.current_hp ?? 10)}" min="0" /></div>
          <div class="field"><label for="f-hptemp">PV temporaires</label><input id="f-hptemp" type="number" name="temp_hp" value="${escapeAttr(c.temp_hp ?? 0)}" min="0" /></div>
          <div class="field"><label for="f-hitdice">Dés de vie</label><input id="f-hitdice" name="hit_dice_max" value="${escapeAttr(c.hit_dice_max || '1d8')}" placeholder="4d8" /></div>
          <div class="field"><label for="f-hitused">Dés de vie utilisés</label><input id="f-hitused" type="number" name="hit_dice_used" value="${escapeAttr(c.hit_dice_used ?? 0)}" min="0" /></div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Jets de sauvegarde maîtrisés</div>
        <div class="save-grid">${saveBoxes}</div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Compétences</div>
        <div class="skill-form-grid">${skillRows}</div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Attaques <button class="btn btn-ghost btn-sm" type="button" data-add="attacks">＋ Ajouter</button></div>
        <div class="repeater" data-rep="attacks"></div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Capacités &amp; traits <button class="btn btn-ghost btn-sm" type="button" data-add="features">＋ Ajouter</button></div>
        <div class="repeater" data-rep="features"></div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Sorts <button class="btn btn-ghost btn-sm" type="button" data-add="spells">＋ Ajouter</button></div>
        <div class="repeater" data-rep="spells"></div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Emplacements de sorts</div>
        <div class="slot-form-grid">${slotRows}</div>
        <p class="muted tiny" style="margin-top:8px">Colonne de gauche : emplacements maximum · colonne de droite : emplacements utilisés.</p>
      </div>

      <div class="form-section">
        <div class="form-section-title">Équipement <button class="btn btn-ghost btn-sm" type="button" data-add="equipment">＋ Ajouter</button></div>
        <div class="repeater" data-rep="equipment"></div>
        <div class="form-section-title" style="margin-top:16px">Bourse</div>
        <div class="form-grid cols-3" style="grid-template-columns:repeat(5,1fr)">${currencyInputs}</div>
      </div>

      <div class="form-section">
        <div class="form-section-title">État &amp; personnalité</div>
        <div class="field">
          <label for="f-conditions">Conditions / états (séparés par des virgules)</label>
          <input id="f-conditions" name="conditions_text" value="${escapeAttr((c.conditions || []).join(', '))}" placeholder="À terre, Empoisonné…" />
        </div>
        <div class="form-grid">
          <div class="field span-2"><label for="f-appearance">Apparence</label><textarea id="f-appearance" name="appearance" rows="2">${escapeHtml(c.appearance || '')}</textarea></div>
          <div class="field span-2"><label for="f-personality">Personnalité</label><textarea id="f-personality" name="personality" rows="2">${escapeHtml(c.personality || '')}</textarea></div>
          <div class="field"><label for="f-ideals">Idéaux</label><textarea id="f-ideals" name="ideals" rows="2">${escapeHtml(c.ideals || '')}</textarea></div>
          <div class="field"><label for="f-bonds">Liens</label><textarea id="f-bonds" name="bonds" rows="2">${escapeHtml(c.bonds || '')}</textarea></div>
          <div class="field span-2"><label for="f-flaws">Défauts</label><textarea id="f-flaws" name="flaws" rows="2">${escapeHtml(c.flaws || '')}</textarea></div>
          <div class="field span-2"><label for="f-backstory">Historique</label><textarea id="f-backstory" name="backstory" rows="3">${escapeHtml(c.backstory || '')}</textarea></div>
          <div class="field span-2"><label for="f-notes">Notes du MJ</label><textarea id="f-notes" name="notes" rows="3">${escapeHtml(c.notes || '')}</textarea></div>
        </div>
      </div>

      <datalist id="classes-list">${options(CLASSES)}</datalist>
      <datalist id="races-list">${options(RACES)}</datalist>
      <datalist id="alignments-list">${options(ALIGNMENTS)}</datalist>
    </form>`;
}

/* ---------------------------------------------------------------- Repeat */

function initRepeaters(root, character) {
  for (const [name, def] of Object.entries(REPEATERS)) {
    const container = root.querySelector(`[data-rep="${name}"]`);
    const addBtn = root.querySelector(`[data-add="${name}"]`);
    if (!container) continue;

    const add = (item = {}) => {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = def.row(item);
      const row = wrapper.firstElementChild;
      row.querySelector('[data-remove]')?.addEventListener('click', () => {
        row.remove();
      });
      container.appendChild(row);
      const first = row.querySelector('input, textarea');
      if (first) first.focus();
    };

    for (const item of def.items(character) || []) add(item);
    addBtn?.addEventListener('click', () => add({}));
  }
}

/* -------------------------------------------------------------- Open form */

export function openCharacterForm(ctx, character = null) {
  const isEdit = Boolean(character?.id);
  const model = { ...blankCharacter(), ...(character || {}) };

  openModal({
    title: isEdit ? 'Modifier la fiche' : 'Nouveau personnage',
    subtitle: isEdit ? model.name : 'Renseignez la fiche de votre joueur',
    wide: true,
    body: formBody(model),
    footer: `
      ${isEdit ? '<button class="btn btn-danger" data-act="delete" type="button">Supprimer</button>' : ''}
      <div class="spacer"></div>
      <button class="btn btn-ghost" data-act="cancel" type="button">Annuler</button>
      <button class="btn btn-primary" data-act="save" type="button">${isEdit ? 'Enregistrer' : 'Créer le personnage'}</button>`,
    onMount: ({ modal, close }) => {
      const form = modal.querySelector('#character-form');
      initRepeaters(form, model);

      const save = async () => {
        if (!form.reportValidity()) return;
        const payload = collectPayload(form);
        if (!payload.name) {
          toast('Le nom du personnage est obligatoire.', 'error');
          return;
        }
        try {
          let saved;
          if (isEdit) saved = await apiUpdate(ctx, character.id, payload);
          else saved = await apiCreate(ctx, payload);
          close();
          await ctx.refreshChrome();
          toast(isEdit ? 'Fiche mise à jour.' : 'Personnage créé.');
          ctx.navigate(`characters/${saved.id}`);
        } catch (err) {
          toast(err.message, 'error');
        }
      };

      modal.querySelector('[data-act="save"]').addEventListener('click', save);
      modal.querySelector('[data-act="cancel"]').addEventListener('click', close);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        save();
      });

      modal.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        close();
        const ok = await confirmDialog({
          title: 'Supprimer le personnage',
          message: `Supprimer définitivement « ${model.name} » ?`,
          confirmLabel: 'Supprimer',
          danger: true
        });
        if (!ok) return;
        try {
          await ctx.api.deleteCharacter(character.id);
          await ctx.refreshChrome();
          toast('Personnage supprimé.');
          ctx.navigate('characters');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  });
}

async function apiCreate(ctx, payload) {
  return ctx.api.createCharacter(ctx.state.campaignId, payload);
}

async function apiUpdate(ctx, id, payload) {
  return ctx.api.updateCharacter(id, payload);
}
