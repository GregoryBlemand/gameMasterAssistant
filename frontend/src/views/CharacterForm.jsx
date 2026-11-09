import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Modal } from '../components/Modal.jsx';
import { useConfirm } from '../components/DialogProvider.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { useApp } from '../lib/app-context.js';
import { ABILITIES, ALIGNMENTS, CLASSES, RACES, SKILLS } from '../lib/labels.js';
import { readForm } from '../lib/utils.js';

const NUMERIC_FIELDS = [
  'level', 'xp', 'armor_class', 'speed', 'max_hp', 'current_hp', 'temp_hp',
  'hit_dice_used', 'initiative_bonus', 'str', 'dex', 'con', 'int', 'wis', 'cha'
];

const COINS = ['pp', 'gp', 'ep', 'sp', 'cp'];

let keyCounter = 0;
const nextKey = () => `row-${++keyCounter}`;

function withKeys(items) {
  return (items || []).map((item) => ({ ...item, __key: nextKey() }));
}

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
    speed: 9,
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

function abilityOptions() {
  return ABILITIES.map((ability) => (
    <option key={ability.key} value={ability.key}>
      {ability.short} — {ability.name}
    </option>
  ));
}

function collectItems(form, name) {
  const container = form.querySelector(`[data-rep="${name}"]`);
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
    .filter((item) => (item.name || '').trim() !== '' || (item.description || '').trim() !== '');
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
    backstory: data.backstory || ''
  };
  // Les notes du MJ ne sont visibles et modifiables que par le maître du jeu.
  if (form.querySelector('#f-notes')) payload.notes = data.notes || '';

  for (const field of NUMERIC_FIELDS) payload[field] = Number(data[field] || 0);

  payload.saving_throw_profs = ABILITIES.filter(
    (ability) => form.querySelector(`[name="save_${ability.key}"]`)?.checked
  ).map((ability) => ability.key);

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

  payload.currencies = Object.fromEntries(COINS.map((coin) => [coin, Number(data[`cur_${coin}`] || 0)]));

  payload.conditions = String(data.conditions_text || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  return payload;
}

function AttackRow({ item, onRemove }) {
  const a = item;
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <div className="field mini">
          <label>Nom</label>
          <input data-field="name" defaultValue={a.name || ''} placeholder="Épée longue" />
        </div>
        <div className="field mini">
          <label>Caractéristique</label>
          <select data-field="ability" defaultValue={a.ability || 'str'}>
            {abilityOptions()}
          </select>
        </div>
        <div className="field mini">
          <label>Dégâts</label>
          <input data-field="damage" defaultValue={a.damage || ''} placeholder="1d8+3" />
        </div>
        <div className="field mini">
          <label>Type</label>
          <input data-field="damage_type" defaultValue={a.damage_type || ''} placeholder="tranchant" />
        </div>
        <div className="field mini">
          <label>Notes</label>
          <input data-field="notes" defaultValue={a.notes || ''} placeholder="Finesse, portée…" />
        </div>
        <label className="checkbox" style={{ alignSelf: 'end', marginBottom: 9 }}>
          <input type="checkbox" data-field="proficient" defaultChecked={a.proficient !== false} /> Maîtrise
        </label>
      </div>
      <button className="row-remove" type="button" data-remove title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

function FeatureRow({ item, onRemove }) {
  const f = item;
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <div className="field mini">
          <label>Nom</label>
          <input data-field="name" defaultValue={f.name || ''} placeholder="Inspiration bardique" />
        </div>
        <div className="field mini">
          <label>Source</label>
          <input data-field="source" defaultValue={f.source || ''} placeholder="Barde 1" />
        </div>
        <div className="field mini">
          <label>Utilisations</label>
          <input data-field="uses" defaultValue={f.uses || ''} placeholder="2 / repos court" />
        </div>
        <div className="field mini full">
          <label>Description</label>
          <textarea data-field="description" rows="2" defaultValue={f.description || ''} placeholder="Effet de la capacité…" />
        </div>
        <input type="checkbox" data-field="used" defaultChecked={Boolean(f.used)} hidden />
      </div>
      <button className="row-remove" type="button" data-remove title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

function SpellRow({ item, onRemove }) {
  const s = item;
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <div className="field mini">
          <label>Nom</label>
          <input data-field="name" defaultValue={s.name || ''} placeholder="Boule de feu" />
        </div>
        <div className="field mini">
          <label>Niveau</label>
          <select data-field="level" defaultValue={String(Number(s.level ?? 0))}>
            {Array.from({ length: 10 }, (_, level) => (
              <option key={level} value={level}>
                {level === 0 ? 'Tour de magie' : `Niv. ${level}`}
              </option>
            ))}
          </select>
        </div>
        <div className="field mini">
          <label>École</label>
          <input data-field="school" defaultValue={s.school || ''} placeholder="Évocation" />
        </div>
        <div className="field mini">
          <label>Incantation</label>
          <input data-field="casting_time" defaultValue={s.casting_time || ''} placeholder="1 action" />
        </div>
        <div className="field mini">
          <label>Portée</label>
          <input data-field="range" defaultValue={s.range || ''} placeholder="18 m" />
        </div>
        <div className="field mini">
          <label>Composantes</label>
          <input data-field="components" defaultValue={s.components || ''} placeholder="V, S, M" />
        </div>
        <div className="field mini">
          <label>Durée</label>
          <input data-field="duration" defaultValue={s.duration || ''} placeholder="Instantanée" />
        </div>
        <div className="field mini full">
          <label>Description</label>
          <textarea data-field="description" rows="2" defaultValue={s.description || ''} placeholder="Effet du sort…" />
        </div>
        <label className="checkbox">
          <input type="checkbox" data-field="concentration" defaultChecked={Boolean(s.concentration)} /> Concentration
        </label>
        <label className="checkbox">
          <input type="checkbox" data-field="ritual" defaultChecked={Boolean(s.ritual)} /> Rituel
        </label>
        <label className="checkbox">
          <input type="checkbox" data-field="prepared" defaultChecked={s.prepared !== false} /> Préparé
        </label>
        <input type="checkbox" data-field="used" defaultChecked={Boolean(s.used)} hidden />
      </div>
      <button className="row-remove" type="button" data-remove title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

function EquipmentRow({ item, onRemove }) {
  const e = item;
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <div className="field mini">
          <label>Objet</label>
          <input data-field="name" defaultValue={e.name || ''} placeholder="Corde de soie" />
        </div>
        <div className="field mini">
          <label>Qté</label>
          <input type="number" data-field="qty" defaultValue={e.qty ?? 1} min="0" />
        </div>
        <div className="field mini">
          <label>Poids (kg)</label>
          <input type="number" step="0.1" data-field="weight" defaultValue={e.weight ?? 0} min="0" />
        </div>
        <div className="field mini">
          <label>Notes</label>
          <input data-field="notes" defaultValue={e.notes || ''} placeholder="Description" />
        </div>
      </div>
      <button className="row-remove" type="button" data-remove title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

const REPEATERS = {
  attacks: { label: 'Attaques', row: AttackRow, items: (character) => character.attacks },
  features: { label: 'Capacités & traits', row: FeatureRow, items: (character) => character.features },
  spells: { label: 'Sorts', row: SpellRow, items: (character) => character.spells },
  equipment: { label: 'Équipement', row: EquipmentRow, items: (character) => character.equipment }
};

export function CharacterForm({ character = null, focusSection = null, onClose, onSaved, onDeleted }) {
  const { api, campaignId, navigate, refreshChrome, isGameMaster } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(character?.id);
  const model = { ...blankCharacter(), ...(character || {}) };
  const [repeaters, setRepeaters] = useState(() =>
    Object.fromEntries(Object.entries(REPEATERS).map(([name, def]) => [name, withKeys(def.items(model))]))
  );

  useEffect(() => {
    if (!focusSection) return undefined;
    const section = formRef.current?.querySelector(`[data-form-section="${focusSection}"]`);
    if (!section) return undefined;

    // Laisse la modale s'ouvrir et se positionner avant de défiler vers la section demandée.
    const scrollTimer = window.setTimeout(() => {
      section.scrollIntoView({ block: 'start', behavior: 'smooth' });
      section.classList.add('form-section-focus');
      const target = section.querySelector(
        'input:not([type="hidden"]):not([type="checkbox"]), select, textarea, button'
      );
      target?.focus({ preventScroll: true });
    }, 80);
    const highlightTimer = window.setTimeout(() => section.classList.remove('form-section-focus'), 1800);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(highlightTimer);
      section.classList.remove('form-section-focus');
    };
  }, [focusSection]);

  const addRow = (name) => {
    flushSync(() => {
      setRepeaters((current) => ({ ...current, [name]: [...current[name], { __key: nextKey() }] }));
    });
  };

  const removeRow = (name, key) => {
    flushSync(() => {
      setRepeaters((current) => ({ ...current, [name]: current[name].filter((item) => item.__key !== key) }));
    });
  };

  const save = async () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const payload = collectPayload(form);
    if (!payload.name) {
      toast('Le nom du personnage est obligatoire.', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = isEdit
        ? await api.updateCharacter(character.id, payload)
        : await api.createCharacter(campaignId, payload);
      onClose();
      await refreshChrome();
      toast(isEdit ? 'Fiche mise à jour.' : 'Personnage créé.');
      onSaved?.(saved);
      navigate(`characters/${saved.id}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Supprimer le personnage',
      message: `Supprimer définitivement « ${model.name} » ?`,
      confirmLabel: 'Supprimer',
      danger: true
    });
    if (!ok) return;
    try {
      await api.deleteCharacter(character.id);
      onClose();
      await refreshChrome();
      toast('Personnage supprimé.');
      onDeleted?.();
      navigate('characters');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const skills = model.skill_profs || {};
  const saves = new Set(model.saving_throw_profs || []);
  const slots = model.spell_slots || {};
  const currencies = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...(model.currencies || {}) };

  return (
    <Modal
      title={isEdit ? 'Modifier la fiche' : 'Nouveau personnage'}
      subtitle={isEdit ? model.name : 'Renseignez la fiche de votre joueur'}
      wide
      onClose={onClose}
      footer={
        <>
          {isEdit && isGameMaster ? (
            <button className="btn btn-danger" data-act="delete" type="button" onClick={remove}>
              Supprimer
            </button>
          ) : null}
          <div className="spacer" />
          <button className="btn btn-ghost" data-act="cancel" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn btn-primary" data-act="save" type="button" onClick={save} disabled={saving}>
            {isEdit ? 'Enregistrer' : 'Créer le personnage'}
          </button>
        </>
      }
    >
      <form
        id="character-form"
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="form-section" data-form-section="identity">
          <div className="form-section-title">Identité</div>
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="f-name">Nom du personnage *</label>
              <input id="f-name" name="name" required autoFocus defaultValue={model.name} placeholder="Ex. Elara Vent-d'Argent" />
            </div>
            <div className="field">
              <label htmlFor="f-player">Joueur</label>
              <input id="f-player" name="player_name" defaultValue={model.player_name} placeholder="Prénom du joueur" />
            </div>
            <div className="field">
              <label htmlFor="f-level">Niveau</label>
              <input id="f-level" type="number" name="level" defaultValue={model.level} min="1" max="20" />
            </div>
            <div className="field">
              <label htmlFor="f-race">Race</label>
              <input id="f-race" name="race" list="races-list" defaultValue={model.race} placeholder="Demi-elfe" />
            </div>
            <div className="field">
              <label htmlFor="f-class">Classe</label>
              <input id="f-class" name="class" list="classes-list" defaultValue={model.class} placeholder="Barde" />
            </div>
            <div className="field">
              <label htmlFor="f-subclass">Sous-classe</label>
              <input id="f-subclass" name="subclass" defaultValue={model.subclass} placeholder="Collège du Savoir" />
            </div>
            <div className="field">
              <label htmlFor="f-background">Historique</label>
              <input id="f-background" name="background" defaultValue={model.background} placeholder="Artiste" />
            </div>
            <div className="field">
              <label htmlFor="f-alignment">Alignement</label>
              <input id="f-alignment" name="alignment" list="alignments-list" defaultValue={model.alignment} placeholder="Chaotique Bon" />
            </div>
            <div className="field">
              <label htmlFor="f-xp">Points d'expérience</label>
              <input id="f-xp" type="number" name="xp" defaultValue={model.xp} min="0" />
            </div>
            <div className="field">
              <label htmlFor="f-color">Couleur</label>
              <input id="f-color" type="color" name="color" defaultValue={model.color || '#d9b25e'} />
            </div>
            <div className="field">
              <label htmlFor="f-spell-ability">Caractéristique d'incantation</label>
              <select id="f-spell-ability" name="spellcasting_ability" defaultValue={model.spellcasting_ability || ''}>
                <option value="">— Aucune —</option>
                {ABILITIES.map((ability) => (
                  <option key={ability.key} value={ability.key}>
                    {ability.short} — {ability.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="form-section" data-form-section="abilities">
          <div className="form-section-title">Caractéristiques</div>
          <div className="form-grid cols-3">
            {ABILITIES.map((ability) => (
              <div className="field" key={ability.key}>
                <label htmlFor={`f-${ability.key}`}>{ability.short}</label>
                <input
                  id={`f-${ability.key}`}
                  type="number"
                  name={ability.key}
                  defaultValue={model[ability.key] ?? 10}
                  min="1"
                  max="30"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="form-section" data-form-section="combat">
          <div className="form-section-title">Combat &amp; vitalité</div>
          <div className="form-grid cols-3">
            {[
              ['f-ac', 'armor_class', "Classe d'armure", model.armor_class ?? 10],
              ['f-init', 'initiative_bonus', "Bonus d'initiative", model.initiative_bonus ?? 0],
              ['f-speed', 'speed', 'Vitesse (m)', model.speed ?? 9],
              ['f-hpmax', 'max_hp', 'PV maximum', model.max_hp ?? 10],
              ['f-hpcur', 'current_hp', 'PV actuels', model.current_hp ?? 10],
              ['f-hptemp', 'temp_hp', 'PV temporaires', model.temp_hp ?? 0],
              ['f-hitdice', 'hit_dice_max', 'Dés de vie', model.hit_dice_max || '1d8'],
              ['f-hitused', 'hit_dice_used', 'Dés de vie utilisés', model.hit_dice_used ?? 0]
            ].map(([id, name, label, value]) => (
              <div className="field" key={id}>
                <label htmlFor={id}>{label}</label>
                <input
                  id={id}
                  type={name === 'hit_dice_max' ? 'text' : 'number'}
                  name={name}
                  defaultValue={value}
                  min={name === 'hit_dice_max' ? undefined : 0}
                  placeholder={name === 'hit_dice_max' ? '4d8' : undefined}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="form-section" data-form-section="saves">
          <div className="form-section-title">Jets de sauvegarde maîtrisés</div>
          <div className="save-grid">
            {ABILITIES.map((ability) => (
              <label className="checkbox" key={ability.key}>
                <input type="checkbox" name={`save_${ability.key}`} defaultChecked={saves.has(ability.key)} />
                {ability.short} — {ability.name}
              </label>
            ))}
          </div>
        </div>

        <div className="form-section" data-form-section="skills">
          <div className="form-section-title">Compétences</div>
          <div className="skill-form-grid">
            {SKILLS.map((skill) => {
              const ability = ABILITIES.find((item) => item.key === skill.ability);
              return (
                <div className="skill-form-row" key={skill.key}>
                  <div className="skill-form-name">
                    <span>{skill.name}</span>
                    <span className="skill-ability">{ability?.short || ''}</span>
                  </div>
                  <select name={`skill_${skill.key}`} defaultValue={skills[skill.key] || 'none'}>
                    <option value="none">—</option>
                    <option value="proficient">Maîtrise</option>
                    <option value="expertise">Expertise</option>
                  </select>
                </div>
              );
            })}
          </div>
        </div>

        {Object.entries(REPEATERS).map(([name, def]) => {
          const Row = def.row;
          return (
            <div className="form-section" data-form-section={name} key={name}>
              <div className="form-section-title">
                {def.label}{' '}
                <button className="btn btn-ghost btn-sm" type="button" data-add={name} onClick={() => addRow(name)}>
                  ＋ Ajouter
                </button>
              </div>
              <div className="repeater" data-rep={name}>
                {repeaters[name].map((item) => (
                  <Row key={item.__key} item={item} onRemove={() => removeRow(name, item.__key)} />
                ))}
              </div>
            </div>
          );
        })}

        <div className="form-section" data-form-section="slots">
          <div className="form-section-title">Emplacements de sorts</div>
          <div className="slot-form-grid">
            {Array.from({ length: 9 }, (_, index) => index + 1).map((level) => {
              const slot = slots[level] || slots[String(level)] || { max: 0, used: 0 };
              return (
                <div className="slot-form-row" key={level}>
                  <span>Niveau {level}</span>
                  <div className="inline-fields">
                    <input
                      type="number"
                      name={`slot_max_${level}`}
                      defaultValue={slot.max ?? 0}
                      min="0"
                      title="Emplacements max"
                    />
                    <input
                      type="number"
                      name={`slot_used_${level}`}
                      defaultValue={slot.used ?? 0}
                      min="0"
                      title="Utilisés"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="muted tiny" style={{ marginTop: 8 }}>
            Colonne de gauche : emplacements maximum · colonne de droite : emplacements utilisés.
          </p>
        </div>

        <div className="form-section" data-form-section="currency">
          <div className="form-section-title">Bourse</div>
          <div className="form-grid cols-3" style={{ gridTemplateColumns: 'repeat(5,1fr)' }}>
            {COINS.map((coin) => (
              <div className="field mini" key={coin}>
                <label htmlFor={`cur-${coin}`}>{coin.toUpperCase()}</label>
                <input id={`cur-${coin}`} type="number" name={`cur_${coin}`} defaultValue={currencies[coin] ?? 0} min="0" />
              </div>
            ))}
          </div>
        </div>

        <div className="form-section" data-form-section="personality">
          <div className="form-section-title">État &amp; personnalité</div>
          <div className="field">
            <label htmlFor="f-conditions">Conditions / états (séparés par des virgules)</label>
            <input
              id="f-conditions"
              name="conditions_text"
              defaultValue={(model.conditions || []).join(', ')}
              placeholder="À terre, Empoisonné…"
            />
          </div>
          <div className="form-grid">
            {[
              ['f-appearance', 'appearance', 'Apparence', 2, 'span-2'],
              ['f-personality', 'personality', 'Personnalité', 2, 'span-2'],
              ['f-ideals', 'ideals', 'Idéaux', 2, ''],
              ['f-bonds', 'bonds', 'Liens', 2, ''],
              ['f-flaws', 'flaws', 'Défauts', 2, 'span-2'],
              ['f-backstory', 'backstory', 'Historique', 3, 'span-2'],
              ...(isGameMaster ? [['f-notes', 'notes', 'Notes du MJ', 3, 'span-2']] : [])
            ].map(([id, name, label, rows, className]) => (
              <div className={`field ${className}`} key={id}>
                <label htmlFor={id}>{label}</label>
                <textarea id={id} name={name} rows={rows} defaultValue={model[name] || ''} />
              </div>
            ))}
          </div>
        </div>

        <datalist id="classes-list">
          {CLASSES.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
        <datalist id="races-list">
          {RACES.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
        <datalist id="alignments-list">
          {ALIGNMENTS.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
      </form>
    </Modal>
  );
}
