import { useState } from 'react';
import { SectionActions } from '../components/InlinePanel.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { ABILITIES, ALIGNMENTS, CLASSES, RACES, SKILLS } from '../lib/labels.js';

const COINS = ['pp', 'gp', 'ep', 'sp', 'cp'];

let editorKey = 0;
const nextKey = () => `inline-${++editorKey}`;

function useDraft(initial) {
  const [draft, setDraft] = useState(initial);
  const update = (key) => (event) => {
    const { type, checked, value } = event.target;
    setDraft((current) => ({ ...current, [key]: type === 'checkbox' ? checked : value }));
  };
  return [draft, update];
}

function Field({ label, className = '', children }) {
  return (
    <div className={`field ${className}`.trim()}>
      <label>{label}</label>
      {children}
    </div>
  );
}

function useRows(items) {
  const [rows, setRows] = useState(() =>
    (items || []).map((item) => ({ ...item, __key: nextKey() }))
  );

  const updateRow = (index, patch) =>
    setRows((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  const removeRow = (index) => setRows((current) => current.filter((_, itemIndex) => itemIndex !== index));
  const addRow = (item = {}) => setRows((current) => [...current, { ...item, __key: nextKey() }]);
  const cleanRows = () => rows.map(({ __key, ...item }) => item);

  return { rows, updateRow, removeRow, addRow, cleanRows };
}

function RepeaterToolbar({ addLabel, onAdd, onCancel, saving }) {
  return (
    <div className="inline-section-toolbar">
      <button className="btn btn-ghost btn-sm" type="button" onClick={onAdd}>
        ＋ {addLabel}
      </button>
      <SectionActions onCancel={onCancel} saving={saving} />
    </div>
  );
}

export function IdentityEditor({ character, onSave, onCancel, saving }) {
  const toast = useToast();
  const [draft, update] = useDraft({
    name: character.name || '',
    player_name: character.player_name || '',
    level: character.level ?? 1,
    race: character.race || '',
    class: character.class || '',
    subclass: character.subclass || '',
    background: character.background || '',
    alignment: character.alignment || '',
    xp: character.xp ?? 0,
    color: character.color || '#d9b25e',
    spellcasting_ability: character.spellcasting_ability || ''
  });

  const submit = (event) => {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      toast('Le nom du personnage est obligatoire.', 'error');
      return;
    }
    onSave({
      name,
      player_name: draft.player_name,
      level: Number(draft.level) || 1,
      race: draft.race,
      class: draft.class,
      subclass: draft.subclass,
      background: draft.background,
      alignment: draft.alignment,
      xp: Number(draft.xp) || 0,
      color: draft.color,
      spellcasting_ability: draft.spellcasting_ability
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Nom du personnage *" className="span-2">
          <input value={draft.name} onChange={update('name')} required placeholder="Ex. Elara Vent-d'Argent" />
        </Field>
        <Field label="Joueur">
          <input value={draft.player_name} onChange={update('player_name')} placeholder="Prénom du joueur" />
        </Field>
        <Field label="Niveau">
          <input type="number" min="1" max="20" value={draft.level} onChange={update('level')} />
        </Field>
        <Field label="Race">
          <input list="inline-races-list" value={draft.race} onChange={update('race')} placeholder="Demi-elfe" />
        </Field>
        <Field label="Classe">
          <input list="inline-classes-list" value={draft.class} onChange={update('class')} placeholder="Barde" />
        </Field>
        <Field label="Sous-classe">
          <input value={draft.subclass} onChange={update('subclass')} placeholder="Collège du Savoir" />
        </Field>
        <Field label="Historique">
          <input value={draft.background} onChange={update('background')} placeholder="Artiste" />
        </Field>
        <Field label="Alignement">
          <input list="inline-alignments-list" value={draft.alignment} onChange={update('alignment')} placeholder="Chaotique Bon" />
        </Field>
        <Field label="Points d'expérience">
          <input type="number" min="0" value={draft.xp} onChange={update('xp')} />
        </Field>
        <Field label="Couleur">
          <input type="color" value={draft.color} onChange={update('color')} />
        </Field>
        <Field label="Caractéristique d'incantation">
          <select value={draft.spellcasting_ability} onChange={update('spellcasting_ability')}>
            <option value="">— Aucune —</option>
            {ABILITIES.map((ability) => (
              <option key={ability.key} value={ability.key}>
                {ability.short} — {ability.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
      <datalist id="inline-classes-list">
        {CLASSES.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
      <datalist id="inline-races-list">
        {RACES.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
      <datalist id="inline-alignments-list">
        {ALIGNMENTS.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
    </form>
  );
}

export function AbilitiesEditor({ character, onSave, onCancel, saving }) {
  const [draft, update] = useDraft(
    Object.fromEntries(ABILITIES.map((ability) => [ability.key, character[ability.key] ?? 10]))
  );

  const submit = (event) => {
    event.preventDefault();
    onSave(Object.fromEntries(ABILITIES.map((ability) => [ability.key, Number(draft[ability.key]) || 0])));
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="form-grid cols-3">
        {ABILITIES.map((ability) => (
          <Field key={ability.key} label={`${ability.short} — ${ability.name}`}>
            <input
              type="number"
              min="1"
              max="30"
              value={draft[ability.key]}
              onChange={update(ability.key)}
            />
          </Field>
        ))}
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

export function CombatEditor({ character, onSave, onCancel, saving }) {
  const [draft, update] = useDraft({
    armor_class: character.armor_class ?? 10,
    initiative_bonus: character.initiative_bonus ?? 0,
    speed: character.speed ?? 9,
    max_hp: character.max_hp ?? 10,
    current_hp: character.current_hp ?? 10,
    temp_hp: character.temp_hp ?? 0,
    hit_dice_max: character.hit_dice_max || '1d8',
    hit_dice_used: character.hit_dice_used ?? 0
  });

  const submit = (event) => {
    event.preventDefault();
    onSave({
      armor_class: Number(draft.armor_class) || 0,
      initiative_bonus: Number(draft.initiative_bonus) || 0,
      speed: Number(draft.speed) || 0,
      max_hp: Number(draft.max_hp) || 0,
      current_hp: Number(draft.current_hp) || 0,
      temp_hp: Number(draft.temp_hp) || 0,
      hit_dice_max: draft.hit_dice_max,
      hit_dice_used: Number(draft.hit_dice_used) || 0
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="form-grid cols-3">
        <Field label="Classe d'armure">
          <input type="number" min="0" value={draft.armor_class} onChange={update('armor_class')} />
        </Field>
        <Field label="Bonus d'initiative">
          <input type="number" value={draft.initiative_bonus} onChange={update('initiative_bonus')} />
        </Field>
        <Field label="Vitesse (m)">
          <input type="number" min="0" value={draft.speed} onChange={update('speed')} />
        </Field>
        <Field label="PV maximum">
          <input type="number" min="0" value={draft.max_hp} onChange={update('max_hp')} />
        </Field>
        <Field label="PV actuels">
          <input type="number" min="0" value={draft.current_hp} onChange={update('current_hp')} />
        </Field>
        <Field label="PV temporaires">
          <input type="number" min="0" value={draft.temp_hp} onChange={update('temp_hp')} />
        </Field>
        <Field label="Dés de vie">
          <input value={draft.hit_dice_max} onChange={update('hit_dice_max')} placeholder="4d8" />
        </Field>
        <Field label="Dés de vie utilisés">
          <input type="number" min="0" value={draft.hit_dice_used} onChange={update('hit_dice_used')} />
        </Field>
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

export function SavesEditor({ character, onSave, onCancel, saving }) {
  const [profs, setProfs] = useState(() => new Set(character.saving_throw_profs || []));

  const toggle = (key) =>
    setProfs((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const submit = (event) => {
    event.preventDefault();
    onSave({ saving_throw_profs: [...profs] });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="save-grid">
        {ABILITIES.map((ability) => (
          <label className="checkbox" key={ability.key}>
            <input type="checkbox" checked={profs.has(ability.key)} onChange={() => toggle(ability.key)} />
            {ability.short} — {ability.name}
          </label>
        ))}
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

export function SkillsEditor({ character, onSave, onCancel, saving }) {
  const [profs, setProfs] = useState(() => ({ ...(character.skill_profs || {}) }));

  const setSkill = (key, value) =>
    setProfs((current) => {
      const next = { ...current };
      if (value === 'none') delete next[key];
      else next[key] = value;
      return next;
    });

  const submit = (event) => {
    event.preventDefault();
    onSave({ skill_profs: profs });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="skill-form-grid">
        {SKILLS.map((skill) => {
          const ability = ABILITIES.find((item) => item.key === skill.ability);
          return (
            <div className="skill-form-row" key={skill.key}>
              <div className="skill-form-name">
                <span>{skill.name}</span>
                <span className="skill-ability">{ability?.short || ''}</span>
              </div>
              <select
                value={profs[skill.key] || 'none'}
                onChange={(event) => setSkill(skill.key, event.target.value)}
              >
                <option value="none">—</option>
                <option value="proficient">Maîtrise</option>
                <option value="expertise">Expertise</option>
              </select>
            </div>
          );
        })}
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

function AttackRow({ item, onChange, onRemove }) {
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <Field label="Nom" className="mini">
          <input value={item.name || ''} onChange={(event) => onChange({ name: event.target.value })} placeholder="Épée longue" />
        </Field>
        <Field label="Caractéristique" className="mini">
          <select value={item.ability || 'str'} onChange={(event) => onChange({ ability: event.target.value })}>
            {ABILITIES.map((ability) => (
              <option key={ability.key} value={ability.key}>
                {ability.short} — {ability.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Dégâts" className="mini">
          <input value={item.damage || ''} onChange={(event) => onChange({ damage: event.target.value })} placeholder="1d8+3" />
        </Field>
        <Field label="Type" className="mini">
          <input value={item.damage_type || ''} onChange={(event) => onChange({ damage_type: event.target.value })} placeholder="tranchant" />
        </Field>
        <Field label="Notes" className="mini">
          <input value={item.notes || ''} onChange={(event) => onChange({ notes: event.target.value })} placeholder="Finesse, portée…" />
        </Field>
        <label className="checkbox" style={{ alignSelf: 'end', marginBottom: 9 }}>
          <input
            type="checkbox"
            checked={item.proficient !== false}
            onChange={(event) => onChange({ proficient: event.target.checked })}
          />{' '}
          Maîtrise
        </label>
      </div>
      <button className="row-remove" type="button" title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

export function AttacksEditor({ character, onSave, onCancel, saving }) {
  const { rows, updateRow, removeRow, addRow, cleanRows } = useRows(character.attacks);

  const submit = (event) => {
    event.preventDefault();
    onSave({ attacks: cleanRows().filter((item) => String(item.name || '').trim() !== '') });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="repeater">
        {rows.map((row, index) => (
          <AttackRow
            key={row.__key}
            item={row}
            onChange={(patch) => updateRow(index, patch)}
            onRemove={() => removeRow(index)}
          />
        ))}
      </div>
      <RepeaterToolbar
        addLabel="Ajouter une attaque"
        onAdd={() => addRow()}
        onCancel={onCancel}
        saving={saving}
      />
    </form>
  );
}

function FeatureRow({ item, onChange, onRemove }) {
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <Field label="Nom" className="mini">
          <input value={item.name || ''} onChange={(event) => onChange({ name: event.target.value })} placeholder="Inspiration bardique" />
        </Field>
        <Field label="Source" className="mini">
          <input value={item.source || ''} onChange={(event) => onChange({ source: event.target.value })} placeholder="Barde 1" />
        </Field>
        <Field label="Utilisations" className="mini">
          <input value={item.uses || ''} onChange={(event) => onChange({ uses: event.target.value })} placeholder="2 / repos court" />
        </Field>
        <Field label="Description" className="mini full">
          <textarea rows="2" value={item.description || ''} onChange={(event) => onChange({ description: event.target.value })} placeholder="Effet de la capacité…" />
        </Field>
      </div>
      <button className="row-remove" type="button" title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

export function FeaturesEditor({ character, onSave, onCancel, saving }) {
  const { rows, updateRow, removeRow, addRow, cleanRows } = useRows(character.features);

  const submit = (event) => {
    event.preventDefault();
    onSave({ features: cleanRows().filter((item) => String(item.name || '').trim() !== '') });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="repeater">
        {rows.map((row, index) => (
          <FeatureRow
            key={row.__key}
            item={row}
            onChange={(patch) => updateRow(index, patch)}
            onRemove={() => removeRow(index)}
          />
        ))}
      </div>
      <RepeaterToolbar
        addLabel="Ajouter une capacité"
        onAdd={() => addRow()}
        onCancel={onCancel}
        saving={saving}
      />
    </form>
  );
}

function SpellRow({ item, onChange, onRemove }) {
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <Field label="Nom" className="mini">
          <input value={item.name || ''} onChange={(event) => onChange({ name: event.target.value })} placeholder="Boule de feu" />
        </Field>
        <Field label="Niveau" className="mini">
          <select value={String(Number(item.level ?? 0))} onChange={(event) => onChange({ level: Number(event.target.value) })}>
            {Array.from({ length: 10 }, (_, level) => (
              <option key={level} value={level}>
                {level === 0 ? 'Tour de magie' : `Niv. ${level}`}
              </option>
            ))}
          </select>
        </Field>
        <Field label="École" className="mini">
          <input value={item.school || ''} onChange={(event) => onChange({ school: event.target.value })} placeholder="Évocation" />
        </Field>
        <Field label="Incantation" className="mini">
          <input value={item.casting_time || ''} onChange={(event) => onChange({ casting_time: event.target.value })} placeholder="1 action" />
        </Field>
        <Field label="Portée" className="mini">
          <input value={item.range || ''} onChange={(event) => onChange({ range: event.target.value })} placeholder="18 m" />
        </Field>
        <Field label="Composantes" className="mini">
          <input value={item.components || ''} onChange={(event) => onChange({ components: event.target.value })} placeholder="V, S, M" />
        </Field>
        <Field label="Durée" className="mini">
          <input value={item.duration || ''} onChange={(event) => onChange({ duration: event.target.value })} placeholder="Instantanée" />
        </Field>
        <Field label="Description" className="mini full">
          <textarea rows="2" value={item.description || ''} onChange={(event) => onChange({ description: event.target.value })} placeholder="Effet du sort…" />
        </Field>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={Boolean(item.concentration)}
            onChange={(event) => onChange({ concentration: event.target.checked })}
          />{' '}
          Concentration
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={Boolean(item.ritual)} onChange={(event) => onChange({ ritual: event.target.checked })} /> Rituel
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={item.prepared !== false}
            onChange={(event) => onChange({ prepared: event.target.checked })}
          />{' '}
          Préparé
        </label>
      </div>
      <button className="row-remove" type="button" title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

export function SpellsEditor({ character, onSave, onCancel, saving }) {
  const { rows, updateRow, removeRow, addRow, cleanRows } = useRows(character.spells);
  const [slots, setSlots] = useState(() => ({ ...(character.spell_slots || {}) }));

  const setSlot = (level, field, value) =>
    setSlots((current) => ({
      ...current,
      [level]: { ...(current[level] || current[String(level)] || { max: 0, used: 0 }), [field]: Number(value) || 0 }
    }));

  const submit = (event) => {
    event.preventDefault();
    const spellSlots = {};
    for (let level = 1; level <= 9; level += 1) {
      const slot = slots[level] || slots[String(level)] || { max: 0, used: 0 };
      const max = Number(slot.max) || 0;
      const used = Math.min(Number(slot.used) || 0, max);
      if (max > 0 || used > 0) spellSlots[level] = { max, used };
    }
    onSave({
      spells: cleanRows().filter((item) => String(item.name || '').trim() !== ''),
      spell_slots: spellSlots
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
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
                  min="0"
                  title="Emplacements max"
                  value={slot.max ?? 0}
                  onChange={(event) => setSlot(level, 'max', event.target.value)}
                />
                <input
                  type="number"
                  min="0"
                  title="Utilisés"
                  value={slot.used ?? 0}
                  onChange={(event) => setSlot(level, 'used', event.target.value)}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="form-section-title" style={{ marginTop: 18 }}>
        Sorts
      </div>
      <div className="repeater">
        {rows.map((row, index) => (
          <SpellRow
            key={row.__key}
            item={row}
            onChange={(patch) => updateRow(index, patch)}
            onRemove={() => removeRow(index)}
          />
        ))}
      </div>
      <RepeaterToolbar
        addLabel="Ajouter un sort"
        onAdd={() => addRow()}
        onCancel={onCancel}
        saving={saving}
      />
    </form>
  );
}

function EquipmentRow({ item, onChange, onRemove }) {
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <Field label="Objet" className="mini">
          <input value={item.name || ''} onChange={(event) => onChange({ name: event.target.value })} placeholder="Corde de soie" />
        </Field>
        <Field label="Qté" className="mini">
          <input type="number" min="0" value={item.qty ?? 1} onChange={(event) => onChange({ qty: Number(event.target.value) })} />
        </Field>
        <Field label="Poids (kg)" className="mini">
          <input
            type="number"
            min="0"
            step="0.1"
            value={item.weight ?? 0}
            onChange={(event) => onChange({ weight: Number(event.target.value) })}
          />
        </Field>
        <Field label="Notes" className="mini">
          <input value={item.notes || ''} onChange={(event) => onChange({ notes: event.target.value })} placeholder="Description" />
        </Field>
      </div>
      <button className="row-remove" type="button" title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

export function EquipmentEditor({ character, onSave, onCancel, saving }) {
  const { rows, updateRow, removeRow, addRow, cleanRows } = useRows(character.equipment);
  const [currencies, setCurrencies] = useState(() => ({
    pp: 0,
    gp: 0,
    ep: 0,
    sp: 0,
    cp: 0,
    ...(character.currencies || {})
  }));

  const setCoin = (coin, value) => setCurrencies((current) => ({ ...current, [coin]: Number(value) || 0 }));

  const submit = (event) => {
    event.preventDefault();
    onSave({
      equipment: cleanRows().filter((item) => String(item.name || '').trim() !== ''),
      currencies: Object.fromEntries(COINS.map((coin) => [coin, Number(currencies[coin]) || 0]))
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="repeater">
        {rows.map((row, index) => (
          <EquipmentRow
            key={row.__key}
            item={row}
            onChange={(patch) => updateRow(index, patch)}
            onRemove={() => removeRow(index)}
          />
        ))}
      </div>
      <div className="form-section-title" style={{ marginTop: 18 }}>
        Bourse
      </div>
      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
        {COINS.map((coin) => (
          <Field key={coin} label={coin.toUpperCase()} className="mini">
            <input type="number" min="0" value={currencies[coin] ?? 0} onChange={(event) => setCoin(coin, event.target.value)} />
          </Field>
        ))}
      </div>

      <RepeaterToolbar
        addLabel="Ajouter un objet"
        onAdd={() => addRow()}
        onCancel={onCancel}
        saving={saving}
      />
    </form>
  );
}

export function PersonalityEditor({ character, onSave, onCancel, saving }) {
  const [draft, update] = useDraft({
    conditions_text: (character.conditions || []).join(', '),
    appearance: character.appearance || '',
    personality: character.personality || '',
    ideals: character.ideals || '',
    bonds: character.bonds || '',
    flaws: character.flaws || '',
    backstory: character.backstory || ''
  });

  const submit = (event) => {
    event.preventDefault();
    onSave({
      conditions: String(draft.conditions_text || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
      appearance: draft.appearance,
      personality: draft.personality,
      ideals: draft.ideals,
      bonds: draft.bonds,
      flaws: draft.flaws,
      backstory: draft.backstory
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <Field label="Conditions / états (séparés par des virgules)">
        <input
          value={draft.conditions_text}
          onChange={update('conditions_text')}
          placeholder="À terre, Empoisonné…"
        />
      </Field>
      <div className="form-grid">
        <Field label="Apparence" className="span-2">
          <textarea rows="2" value={draft.appearance} onChange={update('appearance')} />
        </Field>
        <Field label="Personnalité" className="span-2">
          <textarea rows="2" value={draft.personality} onChange={update('personality')} />
        </Field>
        <Field label="Idéaux">
          <textarea rows="2" value={draft.ideals} onChange={update('ideals')} />
        </Field>
        <Field label="Liens">
          <textarea rows="2" value={draft.bonds} onChange={update('bonds')} />
        </Field>
        <Field label="Défauts" className="span-2">
          <textarea rows="2" value={draft.flaws} onChange={update('flaws')} />
        </Field>
        <Field label="Historique" className="span-2">
          <textarea rows="3" value={draft.backstory} onChange={update('backstory')} />
        </Field>
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}
