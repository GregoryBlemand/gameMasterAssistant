import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Modal } from '../../components/Modal.jsx';
import { useConfirm } from '../../components/DialogProvider.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import { useApp } from '../../lib/app-context.js';
import { readForm } from '../../lib/utils.js';
import {
  SchemaCollection,
  SchemaField,
  groupSchemaFields,
  resolveMax,
  schemaFieldId
} from '../../components/CharacterSchemaFields.jsx';
import { CATS_VOIES, catsData } from '../../systems/cats.js';

let keyCounter = 0;
const nextKey = () => `cats-row-${++keyCounter}`;

function withKeys(items) {
  return (items || []).map((item) => ({ ...item, __key: nextKey() }));
}

const SECTION_SLUGS = {
  Identité: 'identity',
  Qualités: 'qualities',
  Points: 'points',
  Talents: 'talents',
  Miagie: 'spells',
  Équipement: 'equipment',
  Progression: 'progression'
};

const EMPTY_COLLECTIONS = {
  spells: 'Aucun sort. La miagie s’apprend au fil des aventures.',
  equipment: 'Aucun objet important pour l’instant.'
};

function sectionSlug(groupName) {
  if (SECTION_SLUGS[groupName]) return SECTION_SLUGS[groupName];
  return String(groupName)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function collectCollection(form, field) {
  const container = form.querySelector(`[data-rep="${field.key}"]`);
  if (!container) return [];

  return [...container.querySelectorAll('.repeater-row')]
    .map((row) => {
      const item = {};
      (field.fields || []).forEach((subField) => {
        const input = row.querySelector(`[data-field="${subField.key}"]`);
        if (!input) return;
        if (subField.type === 'boolean' || input.type === 'checkbox') item[subField.key] = input.checked;
        else if (subField.type === 'integer') item[subField.key] = input.value === '' ? subField.min ?? 0 : Number(input.value);
        else item[subField.key] = input.value;
      });
      return item;
    })
    .filter((item) => String(item.name ?? '').trim() !== '');
}

export function blankCatsCharacter() {
  return {
    name: '',
    player_name: '',
    color: '#e8a33d',
    appearance: '',
    personality: '',
    backstory: '',
    notes: '',
    system_data: catsData(null)
  };
}

export function CatsCharacterForm({ character = null, focusSection = null, onClose, onSaved, onDeleted }) {
  const { api, campaignId, navigate, refreshChrome, isGameMaster, system } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(character?.id);
  const schema = Array.isArray(system?.character_schema) ? system.character_schema : [];
  const data = {
    ...catsData(null),
    ...(system?.character_defaults || {}),
    ...(character?.system_data || {})
  };
  const model = { ...blankCatsCharacter(), ...(character || {}), system_data: data };
  const groups = groupSchemaFields(schema);
  const identityGroup = groups.find((group) => group.name === 'Identité');
  const otherGroups = groups.filter((group) => group.name !== 'Identité');
  const collectionFields = schema.filter((field) => field.type === 'collection');
  const [rows, setRows] = useState(() =>
    Object.fromEntries(collectionFields.map((field) => [field.key, withKeys(data[field.key])]))
  );
  // Valeurs « live » uniquement pour recalculer les maximums (formules du schéma).
  const [liveValues, setLiveValues] = useState(() => ({ ...data }));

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

  const updateLive = (field, value) => {
    setLiveValues((current) => ({
      ...current,
      [field.key]: field.type === 'integer' ? Number(value) : value
    }));
  };

  const addRow = (key) => {
    flushSync(() => {
      setRows((current) => ({ ...current, [key]: [...(current[key] || []), { __key: nextKey() }] }));
    });
  };

  const removeRow = (key, rowKey) => {
    flushSync(() => {
      setRows((current) => ({
        ...current,
        [key]: (current[key] || []).filter((row) => row.__key !== rowKey)
      }));
    });
  };

  const collectSystemData = (form) => {
    const collected = { ...data };

    for (const field of schema) {
      if (field.type === 'collection') {
        collected[field.key] = collectCollection(form, field);
        continue;
      }

      if (field.type === 'multi_select') {
        const container = form.querySelector(`[data-schema-key="${field.key}"]`);
        collected[field.key] = container
          ? [...container.querySelectorAll('input[type="checkbox"]')]
              .filter((input) => input.checked)
              .map((input) => input.value)
          : [...(collected[field.key] || [])];
        continue;
      }

      const input = form.querySelector(`[name="${field.key}"]`);
      if (!input) continue;

      if (field.type === 'integer') {
        // La borne haute peut dépendre d'autres champs déjà collectés (ex. cœurs).
        const max = resolveMax(field, collected);
        collected[field.key] = clamp(
          Number(input.value),
          field.min ?? 0,
          max ?? Number.POSITIVE_INFINITY,
          field.min ?? 0
        );
      } else {
        collected[field.key] = input.value;
      }
    }

    // La qualité d'un sort est dérivée de sa voie, comme dans les données historiques.
    if (Array.isArray(collected.spells)) {
      collected.spells = collected.spells.map((spell) => ({
        ...spell,
        quality: CATS_VOIES[spell.voie] || spell.quality || 'costaud'
      }));
    }

    return collected;
  };

  const save = async () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const values = readForm(form);
    const name = String(values.name || '').trim();
    if (!name) {
      toast('Le nom du chaton est obligatoire.', 'error');
      return;
    }

    const systemData = collectSystemData(form);
    const payload = {
      name,
      player_name: values.player_name || '',
      color: values.color || '#e8a33d',
      race: 'Chaton',
      class: systemData.childhood || '',
      background: systemData.childhood || '',
      appearance: values.appearance || '',
      personality: values.personality || '',
      backstory: values.backstory || '',
      level: 1,
      xp: Number(systemData.experience) || 0,
      system_data: systemData
    };
    // Les notes du MJ ne sont visibles et modifiables que par le maître du jeu.
    if (form.querySelector('#cat-notes')) payload.notes = values.notes || '';

    setSaving(true);
    try {
      const saved = isEdit
        ? await api.updateCharacter(character.id, payload)
        : await api.createCharacter(campaignId, payload);
      onClose();
      await refreshChrome();
      toast(isEdit ? 'Fiche mise à jour.' : 'Chaton créé.');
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
      title: 'Supprimer le chaton',
      message: `Supprimer définitivement « ${model.name} » ?`,
      confirmLabel: 'Supprimer',
      danger: true
    });
    if (!ok) return;
    try {
      await api.deleteCharacter(character.id);
      onClose();
      await refreshChrome();
      toast('Chaton supprimé.');
      onDeleted?.();
      navigate('characters');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const focusable = (field) => field.type === 'integer' || field.type === 'text' || field.type === 'select';

  const renderGroup = (group) => {
    const scalarFields = group.fields.filter((field) => field.type !== 'collection');
    const collections = group.fields.filter((field) => field.type === 'collection');
    const sections = [];

    if (scalarFields.length) {
      sections.push(
        <div className="form-section" data-form-section={sectionSlug(group.name)} key={`group-${group.name}`}>
          <div className="form-section-title">{group.name}</div>
          <div className={group.name === 'Qualités' ? 'form-grid cols-3' : 'form-grid'}>
            {scalarFields.map((field) => (
              <div className={`field ${field.type === 'multi_select' ? 'span-2' : ''}`.trim()} key={field.key}>
                {field.type !== 'multi_select' ? (
                  <label htmlFor={schemaFieldId(field.key)}>{field.label}</label>
                ) : null}
                <SchemaField
                  field={field}
                  value={data[field.key]}
                  liveValues={liveValues}
                  id={schemaFieldId(field.key)}
                  onChange={focusable(field) ? (value) => updateLive(field, value) : undefined}
                />
                {field.description ? <span className="tiny muted">{field.description}</span> : null}
                {field.max_formula ? (
                  <span className="tiny muted">Maximum : {resolveMax(field, liveValues)}.</span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      );
    }

    for (const field of collections) {
      const items = rows[field.key] || [];
      sections.push(
        <div className="form-section" data-form-section={sectionSlug(group.name)} key={field.key}>
          <div className="form-section-title">
            {field.label}
            <button className="btn btn-ghost btn-sm" type="button" data-add={field.key} onClick={() => addRow(field.key)}>
              ＋ Ajouter
            </button>
          </div>
          <SchemaCollection
            field={field}
            rows={items}
            onRemove={(rowKey) => removeRow(field.key, rowKey)}
          />
          {!items.length ? (
            <p className="muted tiny">{EMPTY_COLLECTIONS[field.key] || 'Aucun élément pour l’instant.'}</p>
          ) : null}
        </div>
      );
    }

    return sections;
  };

  return (
    <Modal
      title={isEdit ? 'Modifier le chaton' : 'Nouveau chaton'}
      subtitle={isEdit ? model.name : 'Renseignez la fiche de votre chaton'}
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
            {isEdit ? 'Enregistrer' : 'Créer le chaton'}
          </button>
        </>
      }
    >
      <form
        id="cats-character-form"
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
              <label htmlFor="cat-name">Nom du chaton *</label>
              <input id="cat-name" name="name" required autoFocus defaultValue={model.name} placeholder="Ex. Moustache de Ronceval" />
            </div>
            <div className="field">
              <label htmlFor="cat-player">Joueur</label>
              <input id="cat-player" name="player_name" defaultValue={model.player_name} placeholder="Prénom du joueur" />
            </div>
            <div className="field">
              <label htmlFor="cat-color">Couleur</label>
              <input id="cat-color" type="color" name="color" defaultValue={model.color || '#e8a33d'} />
            </div>
            {(identityGroup?.fields || []).map((field) => (
              <div
                className={`field ${field.type === 'text' ? 'span-2' : ''}`.trim()}
                key={field.key}
              >
                <label htmlFor={schemaFieldId(field.key)}>{field.label}</label>
                <SchemaField
                  field={field}
                  value={data[field.key]}
                  liveValues={liveValues}
                  id={schemaFieldId(field.key)}
                  onChange={focusable(field) ? (value) => updateLive(field, value) : undefined}
                />
              </div>
            ))}
          </div>
        </div>

        {otherGroups.flatMap(renderGroup)}

        <div className="form-section" data-form-section="personality">
          <div className="form-section-title">Personnalité &amp; notes</div>
          <div className="form-grid">
            {[
              ['cat-appearance', 'appearance', 'Apparence', 2, 'span-2'],
              ['cat-personality', 'personality', 'Personnalité', 2, 'span-2'],
              ['cat-backstory', 'backstory', 'Historique', 3, 'span-2'],
              ...(isGameMaster ? [['cat-notes', 'notes', 'Notes du MJ', 3, 'span-2']] : [])
            ].map(([id, name, label, rowsCount, className]) => (
              <div className={`field ${className}`} key={id}>
                <label htmlFor={id}>{label}</label>
                <textarea id={id} name={name} rows={rowsCount} defaultValue={model[name] || ''} />
              </div>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}

function clamp(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}
