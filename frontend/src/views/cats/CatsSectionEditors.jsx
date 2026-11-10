import { useState } from 'react';
import { SectionActions } from '../../components/InlinePanel.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import {
  CATS_CHILDHOODS,
  CATS_QUALITIES,
  CATS_TALENTS,
  CATS_VOIES,
  catsData,
  catsFriendshipMax,
  catsHeartMax
} from '../../systems/cats.js';

let editorKey = 0;
const nextKey = () => `cats-inline-${++editorKey}`;

function clamp(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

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

export function CatsIdentityEditor({ character, onSave, onCancel, saving }) {
  const toast = useToast();
  const data = catsData(character);
  const [draft, update] = useDraft({
    name: character.name || '',
    player_name: character.player_name || '',
    color: character.color || '#e8a33d',
    childhood: data.childhood || '',
    experience: data.experience ?? 0,
    gift: data.gift || '',
    trait: data.trait || ''
  });

  const submit = (event) => {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      toast('Le nom du chaton est obligatoire.', 'error');
      return;
    }
    const experience = Math.max(0, Number(draft.experience) || 0);
    onSave({
      name,
      player_name: draft.player_name,
      color: draft.color,
      race: 'Chaton',
      class: draft.childhood || '',
      background: draft.childhood || '',
      level: 1,
      xp: experience,
      system_data: {
        ...data,
        childhood: draft.childhood,
        gift: draft.gift,
        trait: draft.trait,
        experience
      }
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Nom du chaton *" className="span-2">
          <input value={draft.name} onChange={update('name')} required placeholder="Ex. Moustache de Ronceval" />
        </Field>
        <Field label="Joueur">
          <input value={draft.player_name} onChange={update('player_name')} placeholder="Prénom du joueur" />
        </Field>
        <Field label="Couleur">
          <input type="color" value={draft.color} onChange={update('color')} />
        </Field>
        <Field label="Enfance">
          <select value={draft.childhood} onChange={update('childhood')}>
            <option value="">— Choisir une enfance —</option>
            {CATS_CHILDHOODS.map((childhood) => (
              <option key={childhood} value={childhood}>
                {childhood}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Expérience">
          <input type="number" min="0" value={draft.experience} onChange={update('experience')} />
        </Field>
        <Field label="Don" className="span-2">
          <input value={draft.gift} onChange={update('gift')} placeholder="Retomber sur ses pattes…" />
        </Field>
        <Field label="Trait de caractère" className="span-2">
          <input value={draft.trait} onChange={update('trait')} placeholder="Curieux comme pas possible" />
        </Field>
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

export function CatsQualitiesEditor({ character, onSave, onCancel, saving }) {
  const data = catsData(character);
  const [draft, update] = useDraft({
    costaud: data.costaud ?? 3,
    malin: data.malin ?? 3,
    mignon: data.mignon ?? 3
  });

  const submit = (event) => {
    event.preventDefault();
    const costaud = clamp(Number(draft.costaud), 1, 5, 3);
    const malin = clamp(Number(draft.malin), 1, 5, 3);
    const mignon = clamp(Number(draft.mignon), 1, 5, 3);
    const heartMax = costaud + malin;
    onSave({
      system_data: {
        ...data,
        costaud,
        malin,
        mignon,
        heart_current: Math.min(Number(data.heart_current) || 0, heartMax),
        friendship_current: Math.min(Number(data.friendship_current) || 0, mignon)
      }
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="form-grid cols-3">
        {CATS_QUALITIES.map((quality) => (
          <Field key={quality.key} label={quality.label}>
            <input type="number" min="1" max="5" value={draft[quality.key]} onChange={update(quality.key)} />
            <span className="tiny muted">{quality.description}</span>
          </Field>
        ))}
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

export function CatsPointsEditor({ character, onSave, onCancel, saving }) {
  const data = catsData(character);
  const heartMax = catsHeartMax(data);
  const friendshipMax = catsFriendshipMax(data);
  const [draft, update] = useDraft({
    heart_current: data.heart_current ?? heartMax,
    friendship_current: data.friendship_current ?? friendshipMax
  });

  const submit = (event) => {
    event.preventDefault();
    onSave({
      system_data: {
        ...data,
        heart_current: clamp(Number(draft.heart_current), 0, heartMax, heartMax),
        friendship_current: clamp(Number(draft.friendship_current), 0, friendshipMax, friendshipMax)
      }
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Points de cœur actuels">
          <input type="number" min="0" max={heartMax} value={draft.heart_current} onChange={update('heart_current')} />
          <span className="tiny muted">Maximum : Costaud + Malin ({heartMax}).</span>
        </Field>
        <Field label="Points d’amitié actuels">
          <input
            type="number"
            min="0"
            max={friendshipMax}
            value={draft.friendship_current}
            onChange={update('friendship_current')}
          />
          <span className="tiny muted">Maximum : Mignon ({friendshipMax}).</span>
        </Field>
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

export function CatsTalentsEditor({ character, onSave, onCancel, saving }) {
  const data = catsData(character);
  const [selected, setSelected] = useState(() => new Set(Array.isArray(data.talents) ? data.talents : []));

  const toggle = (talent) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(talent)) next.delete(talent);
      else next.add(talent);
      return next;
    });

  const submit = (event) => {
    event.preventDefault();
    onSave({ system_data: { ...data, talents: [...selected] } });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="talent-picker">
        {CATS_TALENTS.map((talent) => (
          <label className="checkbox" key={talent}>
            <input type="checkbox" checked={selected.has(talent)} onChange={() => toggle(talent)} />
            {talent}
          </label>
        ))}
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}

function SpellRow({ item, onChange, onRemove }) {
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <Field label="Nom du sort" className="mini">
          <input value={item.name || ''} onChange={(event) => onChange({ name: event.target.value })} placeholder="Patte légère" />
        </Field>
        <Field label="Voie" className="mini">
          <select value={item.voie || 'Tours'} onChange={(event) => onChange({ voie: event.target.value })}>
            {Object.keys(CATS_VOIES).map((voie) => (
              <option key={voie} value={voie}>
                {voie}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Difficulté" className="mini">
          <input
            type="number"
            min="1"
            max="4"
            value={item.difficulty ?? 1}
            onChange={(event) => onChange({ difficulty: Number(event.target.value) })}
          />
        </Field>
        <Field label="Description" className="mini">
          <input value={item.description || ''} onChange={(event) => onChange({ description: event.target.value })} placeholder="Effet du sort…" />
        </Field>
      </div>
      <button className="row-remove" type="button" title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

export function CatsSpellsEditor({ character, onSave, onCancel, saving }) {
  const data = catsData(character);
  const { rows, updateRow, removeRow, addRow, cleanRows } = useRows(data.spells);

  const submit = (event) => {
    event.preventDefault();
    const spells = cleanRows()
      .filter((spell) => String(spell.name || '').trim() !== '')
      .map((spell) => ({
        name: spell.name.trim(),
        voie: spell.voie || 'Tours',
        quality: CATS_VOIES[spell.voie] || 'costaud',
        difficulty: clamp(Number(spell.difficulty), 1, 4, 1),
        description: spell.description || '',
        used: Boolean(spell.used)
      }));
    onSave({ system_data: { ...data, spells } });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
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
          <input value={item.name || ''} onChange={(event) => onChange({ name: event.target.value })} placeholder="Vieille corde de chanvre" />
        </Field>
        <Field label="Qté" className="mini">
          <input type="number" min="0" value={item.qty ?? 1} onChange={(event) => onChange({ qty: Number(event.target.value) })} />
        </Field>
        <Field label="Notes" className="mini full">
          <input value={item.notes || ''} onChange={(event) => onChange({ notes: event.target.value })} placeholder="À quoi sert cet objet ?" />
        </Field>
      </div>
      <button className="row-remove" type="button" title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

export function CatsEquipmentEditor({ character, onSave, onCancel, saving }) {
  const data = catsData(character);
  const { rows, updateRow, removeRow, addRow, cleanRows } = useRows(data.equipment);

  const submit = (event) => {
    event.preventDefault();
    const equipment = cleanRows()
      .filter((entry) => String(entry.name || '').trim() !== '')
      .map((entry) => ({
        name: entry.name.trim(),
        qty: Math.max(0, Number(entry.qty) || 0),
        notes: entry.notes || ''
      }));
    onSave({ system_data: { ...data, equipment } });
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
      <RepeaterToolbar
        addLabel="Ajouter un objet"
        onAdd={() => addRow()}
        onCancel={onCancel}
        saving={saving}
      />
    </form>
  );
}

export function CatsPersonalityEditor({ character, onSave, onCancel, saving }) {
  const [draft, update] = useDraft({
    appearance: character.appearance || '',
    personality: character.personality || '',
    backstory: character.backstory || ''
  });

  const submit = (event) => {
    event.preventDefault();
    onSave({
      appearance: draft.appearance,
      personality: draft.personality,
      backstory: draft.backstory
    });
  };

  return (
    <form className="inline-section-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Apparence" className="span-2">
          <textarea rows="2" value={draft.appearance} onChange={update('appearance')} />
        </Field>
        <Field label="Personnalité" className="span-2">
          <textarea rows="2" value={draft.personality} onChange={update('personality')} />
        </Field>
        <Field label="Historique" className="span-2">
          <textarea rows="3" value={draft.backstory} onChange={update('backstory')} />
        </Field>
      </div>
      <SectionActions onCancel={onCancel} saving={saving} />
    </form>
  );
}
