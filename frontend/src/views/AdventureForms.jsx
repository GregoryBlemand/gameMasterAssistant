import { useRef, useState } from 'react';
import { Modal } from '../components/Modal.jsx';
import { SchemaCollection, SchemaField, groupSchemaFields } from '../components/CharacterSchemaFields.jsx';
import { useConfirm } from '../components/DialogProvider.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { useApp } from '../lib/app-context.js';
import { ATTITUDES, ILLUSTRATION_TYPES, QUEST_STATUS, SCENE_STATUS } from '../lib/labels.js';
import { readForm } from '../lib/utils.js';

function Footer({ isEdit, saveLabel, onCancel, onSave, onDelete, saving }) {
  return (
    <>
      {isEdit ? (
        <button className="btn btn-danger" data-act="delete" type="button" onClick={onDelete}>
          Supprimer
        </button>
      ) : null}
      <div className="spacer" />
      <button className="btn btn-ghost" data-act="cancel" type="button" onClick={onCancel}>
        Annuler
      </button>
      <button className="btn btn-primary" data-act="save" type="button" onClick={onSave} disabled={saving}>
        {saveLabel}
      </button>
    </>
  );
}

function useEntityForm({ entity, create, update, remove, onClose, onSaved, buildPayload, deleteLabel, successCreate, successUpdate, successDelete }) {
  const { api } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(entity?.id);

  const save = async () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    setSaving(true);
    try {
      const payload = buildPayload(readForm(form));
      if (isEdit) await update(entity.id, payload);
      else await create(payload);
      onClose();
      toast(isEdit ? successUpdate : successCreate);
      onSaved?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteEntity = async () => {
    const ok = await confirm({
      title: deleteLabel,
      message: 'Cette action est définitive.',
      confirmLabel: 'Supprimer',
      danger: true
    });
    if (!ok) return;
    try {
      await remove(entity.id);
      onClose();
      toast(successDelete);
      onSaved?.();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return { formRef, saving, isEdit, save, deleteEntity };
}

export function IllustrationForm({ scene, illustration = null, npcs = [], onClose, onSaved }) {
  const { api } = useApp();
  const toast = useToast();
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(illustration?.id);

  const save = async () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const file = form.elements.file.files[0];
    if (!isEdit && !file) {
      toast('Choisissez une image à importer.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = new FormData();
      if (file) payload.append('file', file);
      payload.append('type', form.elements.type.value);
      payload.append('caption', form.elements.caption.value);
      payload.append('npc_id', form.elements.npc_id.value);
      if (isEdit) {
        if (file) await api.replaceIllustrationFile(illustration.id, payload);
        await api.updateIllustration(illustration.id, {
          type: payload.get('type'),
          caption: payload.get('caption'),
          npc_id: payload.get('npc_id') || null
        });
      } else {
        await api.createIllustration(scene.id, payload);
      }
      onClose();
      toast(isEdit ? 'Illustration mise à jour.' : 'Illustration ajoutée.');
      onSaved?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit ? 'Modifier l’illustration' : 'Illustration de scène'}
      subtitle={scene.title}
      onClose={onClose}
      footer={
        <Footer
          isEdit={false}
          saveLabel={isEdit ? 'Enregistrer' : 'Importer'}
          onCancel={onClose}
          onSave={save}
          saving={saving}
        />
      }
    >
      <form ref={formRef} className="form-stack" onSubmit={(event) => event.preventDefault()}>
        <label>
          Image {isEdit ? '(laisser vide pour conserver)' : ''}
          <input name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required={!isEdit} data-act="file" />
        </label>
        <label>
          Type
          <select name="type" defaultValue={illustration?.type || 'lieu'}>
            {Object.entries(ILLUSTRATION_TYPES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          Légende
          <input name="caption" type="text" maxLength={255} defaultValue={illustration?.caption || ''} placeholder="Ex. : La tour penchée" />
        </label>
        <label>
          PNJ associé
          <select name="npc_id" defaultValue={illustration?.npc_id || ''}>
            <option value="">Aucun</option>
            {npcs.map((npc) => (
              <option key={npc.id} value={npc.id}>{npc.name}</option>
            ))}
          </select>
        </label>
        <p className="tiny muted">JPEG, PNG, WebP ou GIF · 5 Mo maximum · 5000 px maximum.</p>
      </form>
    </Modal>
  );
}

export function SceneForm({ scene = null, npcs = [], orderCount = 0, onClose, onSaved }) {
  const { api, campaignId } = useApp();
  const model = scene || {
    status: 'planned',
    order_index: orderCount,
    title: '',
    summary: '',
    content: '',
    location: '',
    npc_ids: []
  };
  const assignedNpcIds = new Set((model.npc_ids || []).map(Number));
  const helper = useEntityForm({
    entity: scene,
    create: (payload) => api.createScene(campaignId, payload),
    update: (id, payload) => api.updateScene(id, payload),
    remove: (id) => api.deleteScene(id),
    onClose,
    onSaved,
    buildPayload: (data) => {
      const selected = Array.isArray(data.npcs) ? data.npcs : data.npcs ? [data.npcs] : [];
      return {
        title: data.title.trim(),
        status: data.status,
        location: data.location,
        order_index: Number(data.order_index || 0),
        summary: data.summary,
        content: data.content,
        npcs: selected.map((id) => `/api/npcs/${id}`)
      };
    },
    deleteLabel: 'Supprimer la scène',
    successCreate: 'Scène créée.',
    successUpdate: 'Scène mise à jour.',
    successDelete: 'Scène supprimée.'
  });
  const { formRef, saving, isEdit, save, deleteEntity } = helper;

  return (
    <Modal
      title={isEdit ? 'Modifier la scène' : 'Nouvelle scène'}
      subtitle="Étape de la trame de votre aventure"
      wide
      onClose={onClose}
      footer={
        <Footer
          isEdit={isEdit}
          saveLabel={isEdit ? 'Enregistrer' : 'Créer la scène'}
          onCancel={onClose}
          onSave={save}
          onDelete={deleteEntity}
          saving={saving}
        />
      }
    >
      <form id="scene-form" ref={formRef} onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="s-title">Titre *</label>
            <input id="s-title" name="title" required autoFocus defaultValue={model.title || ''} placeholder="Ex. Les catacombes scellées" />
          </div>
          <div className="field">
            <label htmlFor="s-status">Statut</label>
            <select id="s-status" name="status" defaultValue={model.status || 'planned'}>
              {Object.entries(SCENE_STATUS).map(([key, value]) => (
                <option key={key} value={key}>{value.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="s-location">Lieu</label>
            <input id="s-location" name="location" defaultValue={model.location || ''} placeholder="Ex. Catacombes" />
          </div>
          <div className="field">
            <label htmlFor="s-order">Position dans la trame</label>
            <input id="s-order" type="number" name="order_index" defaultValue={model.order_index ?? orderCount} min="0" />
          </div>
          <div className="field span-2" id="s-npcs">
            <label>PNJ présents dans la scène</label>
            {npcs.length ? (
              <div className="npc-picker">
                {npcs.map((npc) => (
                  <label className="checkbox" key={npc.id}>
                    <input
                      type="checkbox"
                      name="npcs"
                      value={npc.id}
                      data-npc-option={npc.id}
                      defaultChecked={assignedNpcIds.has(Number(npc.id))}
                    />
                    {npc.name}
                  </label>
                ))}
              </div>
            ) : (
              <p className="muted">Aucun PNJ dans la campagne. Créez des PNJ depuis l’onglet « PNJ ».</p>
            )}
          </div>
          <div className="field span-2">
            <label htmlFor="s-summary">Résumé (visible dans la timeline)</label>
            <textarea id="s-summary" name="summary" rows="2" defaultValue={model.summary || ''} placeholder="Ce qui se joue dans cette scène…" />
          </div>
          <div className="field span-2">
            <label htmlFor="s-content">Contenu détaillé / notes de préparation</label>
            <textarea id="s-content" name="content" rows="9" defaultValue={model.content || ''} placeholder="Description, rencontres, indices, choix des joueurs…" />
          </div>
        </div>
      </form>
    </Modal>
  );
}

let abilityKeyCounter = 0;
let npcRowCounter = 0;

const npcRowKey = () => `npc-sheet-${++npcRowCounter}`;

// Ces propriétés existent déjà en colonnes dédiées sur Npc : elles ne sont pas
// dupliquées dans system_data (source unique pour l'initiative et les PV).
// `role` est également une colonne first-class : en Cyberpunk la fiche
// sélectionne un rôle dans system_data, mais l'affichage utilise npc.role.
const NPC_COLUMN_FIELDS = new Set(['max_hp', 'current_hp', 'armor_class', 'role']);

function withNpcKeys(items) {
  return (items || []).map((item) => ({ ...item, __key: npcRowKey() }));
}

function collectNpcCollection(form, field) {
  const container = form.querySelector(`[data-npc-rep="${field.key}"]`);
  if (!container) return [];

  return [...container.querySelectorAll('.repeater-row')]
    .map((row) => {
      const item = {};
      (field.fields || []).forEach((subField) => {
        const input = row.querySelector(`[data-field="${subField.key}"]`);
        if (!input) return;
        if (subField.type === 'boolean' || input.type === 'checkbox') item[subField.key] = input.checked;
        else if (subField.type === 'integer') item[subField.key] = input.value === '' ? null : Number(input.value);
        else item[subField.key] = input.value;
      });
      return item;
    })
    .filter((item) => String(item.name ?? '').trim() !== '');
}

function AbilityRow({ ability, onChange, onRemove }) {
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <div className="field mini">
          <label>Nom</label>
          <input
            data-field="name"
            data-ability-name
            value={ability.name}
            onChange={(event) => onChange('name', event.target.value)}
            placeholder="Résistance à la magie"
          />
        </div>
        <div className="field mini full">
          <label>Description</label>
          <input
            data-field="description"
            data-ability-description
            value={ability.description}
            onChange={(event) => onChange('description', event.target.value)}
            placeholder="Effet en jeu, portée, recharge…"
          />
        </div>
      </div>
      <button className="row-remove" type="button" data-remove title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

export function NpcForm({ npc = null, onClose, onSaved }) {
  const { api, campaignId, system } = useApp();
  const n = npc || {
    name: '',
    role: '',
    attitude: 'neutre',
    location: '',
    description: '',
    secret: '',
    max_hp: null,
    current_hp: null,
    abilities: [],
    resistances: [],
    immunities: [],
    armor_class: null,
    initiative_bonus: null,
    system_data: {}
  };
  const fullSchema = Array.isArray(system?.character_schema) ? system.character_schema : [];
  const roleField = fullSchema.find((field) => field.key === 'role');
  const schema = fullSchema.filter((field) => !NPC_COLUMN_FIELDS.has(field.key));
  const sheet = n.system_data && typeof n.system_data === 'object' ? n.system_data : {};
  const collectionFields = schema.filter((field) => field.type === 'collection');
  const [sheetRows, setSheetRows] = useState(() =>
    Object.fromEntries(collectionFields.map((field) => [field.key, withNpcKeys(sheet[field.key])]))
  );
  const [liveValues, setLiveValues] = useState(() => ({ ...sheet }));
  const [abilities, setAbilities] = useState(() =>
    (n.abilities || []).map((ability) => ({
      key: `ability-${++abilityKeyCounter}`,
      name: ability.name || '',
      description: ability.description || ''
    }))
  );

  const addAbility = () => {
    setAbilities((current) => [
      ...current,
      { key: `ability-${++abilityKeyCounter}`, name: '', description: '' }
    ]);
  };

  const updateAbility = (key, field, value) => {
    setAbilities((current) =>
      current.map((ability) => (ability.key === key ? { ...ability, [field]: value } : ability))
    );
  };

  const removeAbility = (key) => {
    setAbilities((current) => current.filter((ability) => ability.key !== key));
  };

  const toNullableInt = (value) => {
    if (value === '' || value == null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const toList = (value) =>
    String(value || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

  /**
   * Collecte les champs de fiche système. En mode optionnel, un champ vidé est
   * retiré de l'objet : le PATCH remplace system_data en entier, ce qui permet
   * d'effacer une valeur sans envoyer de valeur par défaut.
   */
  const collectNpcSystemData = (form) => {
    const collected = { ...sheet };

    for (const field of schema) {
      if (field.type === 'collection') {
        collected[field.key] = collectNpcCollection(form, field);
        continue;
      }

      if (field.type === 'multi_select') {
        const container = form.querySelector(`[data-schema-key="sys_${field.key}"]`);
        collected[field.key] = container
          ? [...container.querySelectorAll('input[type="checkbox"]')]
              .filter((input) => input.checked)
              .map((input) => input.value)
          : [...(collected[field.key] || [])];
        continue;
      }

      const input = form.querySelector(`[name="sys_${field.key}"]`);
      if (!input) continue;

      if (input.value === '') {
        delete collected[field.key];
        continue;
      }
      if (field.type === 'integer') {
        const parsed = Number(input.value);
        if (Number.isFinite(parsed)) collected[field.key] = parsed;
        else delete collected[field.key];
      } else {
        collected[field.key] = input.value;
      }
    }

    // Le rôle Cyberpunk est saisi dans le champ first-class mais validé par le
    // rulepack comme une clé de system_data.
    if (system?.id === 'cyberpunk') {
      const role = form.querySelector('[name="role"]')?.value || '';
      if (role) collected.role = role;
      else delete collected.role;
    }

    return collected;
  };

  const helper = useEntityForm({
    entity: npc,
    create: (payload) => api.createNpc(campaignId, payload),
    update: (id, payload) => api.updateNpc(id, payload),
    remove: (id) => api.deleteNpc(id),
    onClose,
    onSaved,
    buildPayload: (data) => ({
      name: data.name.trim(),
      role: data.role,
      attitude: data.attitude,
      location: data.location,
      description: data.description,
      secret: data.secret,
      max_hp: toNullableInt(data.max_hp),
      current_hp: toNullableInt(data.current_hp),
      armor_class: toNullableInt(data.armor_class),
      initiative_bonus: toNullableInt(data.initiative_bonus),
      system_data: collectNpcSystemData(formRef.current),
      abilities: abilities
        .map((ability) => ({ name: ability.name.trim(), description: ability.description.trim() }))
        .filter((ability) => ability.name !== '' || ability.description !== ''),
      resistances: toList(data.resistances),
      immunities: toList(data.immunities)
    }),
    deleteLabel: 'Supprimer le PNJ',
    successCreate: 'PNJ créé.',
    successUpdate: 'PNJ mis à jour.',
    successDelete: 'PNJ supprimé.'
  });
  const { formRef, saving, isEdit, save, deleteEntity } = helper;

  return (
    <Modal
      title={isEdit ? 'Modifier le PNJ' : 'Nouveau PNJ'}
      subtitle="Personnage non-joueur et secrets du MJ"
      wide
      onClose={onClose}
      footer={
        <Footer
          isEdit={isEdit}
          saveLabel={isEdit ? 'Enregistrer' : 'Créer le PNJ'}
          onCancel={onClose}
          onSave={save}
          onDelete={deleteEntity}
          saving={saving}
        />
      }
    >
      <form id="npc-form" ref={formRef} onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="n-name">Nom *</label>
            <input id="n-name" name="name" required autoFocus defaultValue={n.name || ''} placeholder="Ex. Aldric Vane" />
          </div>
          <div className="field">
            <label htmlFor="n-role">Rôle / fonction</label>
            {roleField?.options?.length ? (
              <select id="n-role" name="role" defaultValue={n.role || ''}>
                <option value="">— Choisir —</option>
                {roleField.options.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            ) : (
              <input id="n-role" name="role" defaultValue={n.role || ''} placeholder="Bourgmestre" />
            )}
          </div>
          <div className="field">
            <label htmlFor="n-attitude">Attitude</label>
            <select id="n-attitude" name="attitude" defaultValue={n.attitude || 'neutre'}>
              {Object.entries(ATTITUDES).map(([key, value]) => (
                <option key={key} value={key}>{value.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="n-location">Lieu</label>
            <input id="n-location" name="location" defaultValue={n.location || ''} placeholder="Manoir du bourgmestre" />
          </div>
          <div className="field">
            <label htmlFor="n-max-hp">PV maximum</label>
            <input id="n-max-hp" name="max_hp" type="number" min="0" defaultValue={n.max_hp ?? ''} placeholder="Vide = non combattant" />
          </div>
          <div className="field">
            <label htmlFor="n-current-hp">PV actuels</label>
            <input id="n-current-hp" name="current_hp" type="number" min="0" defaultValue={n.current_hp ?? ''} placeholder="Vide = non suivi" />
          </div>
          <div className="field">
            <label htmlFor="n-armor-class">Classe d'armure</label>
            <input id="n-armor-class" name="armor_class" type="number" min="0" defaultValue={n.armor_class ?? ''} placeholder="Optionnel" />
          </div>
          <div className="field">
            <label htmlFor="n-initiative-bonus">Bonus d'initiative</label>
            <input id="n-initiative-bonus" name="initiative_bonus" type="number" defaultValue={n.initiative_bonus ?? ''} placeholder="Vide = jet nu" />
          </div>
          <div className="field">
            <label htmlFor="n-resistances">Résistances</label>
            <input id="n-resistances" name="resistances" defaultValue={(n.resistances || []).join(', ')} placeholder="feu, poison…" />
          </div>
          <div className="field">
            <label htmlFor="n-immunities">Immunités</label>
            <input id="n-immunities" name="immunities" defaultValue={(n.immunities || []).join(', ')} placeholder="charmé, sommeil…" />
          </div>
          <div className="form-section span-2" data-form-section="abilities">
            <div className="form-section-title">
              Capacités{' '}
              <button className="btn btn-ghost btn-sm" type="button" data-add="abilities" onClick={addAbility}>
                ＋ Ajouter
              </button>
            </div>
            <div className="repeater" data-rep="abilities">
              {abilities.map((ability) => (
                <AbilityRow
                  key={ability.key}
                  ability={ability}
                  onChange={(field, value) => updateAbility(ability.key, field, value)}
                  onRemove={() => removeAbility(ability.key)}
                />
              ))}
            </div>
          </div>
          {schema.length ? (
            <div className="form-section span-2" data-form-section="npc-system">
              <div className="form-section-title">
                Données de fiche {system?.short_label ? `(${system.short_label})` : ''} — optionnelles
              </div>
              <p className="form-hint">Laissez vide ce que vous ne connaissez pas : seul le nom est obligatoire.</p>
              <div className="npc-schema-groups">
                {groupSchemaFields(schema).map((group) => (
                  <div className="npc-schema-group" key={group.name} data-npc-schema-group={group.name}>
                    <h4>{group.name}</h4>
                    <div className="npc-schema-fields">
                      {group.fields.map((field) => (
                        <div className="field" key={field.key} data-npc-field={field.key}>
                          {field.type === 'collection' ? null : (
                            <label htmlFor={`npc-sys-${field.key}`}>{field.label}</label>
                          )}
                          {field.type === 'collection' ? (
                            <>
                              <button
                                className="btn btn-ghost btn-sm"
                                type="button"
                                data-add-npc-sheet={field.key}
                                onClick={() =>
                                  setSheetRows((current) => ({
                                    ...current,
                                    [field.key]: [...(current[field.key] || []), { __key: npcRowKey() }]
                                  }))
                                }
                              >
                                ＋ Ajouter
                              </button>
                              <div data-npc-rep={field.key}>
                                <SchemaCollection
                                  field={field}
                                  rows={sheetRows[field.key] || []}
                                  onRemove={(rowKey) =>
                                    setSheetRows((current) => ({
                                      ...current,
                                      [field.key]: (current[field.key] || []).filter((row) => row.__key !== rowKey)
                                    }))
                                  }
                                />
                              </div>
                            </>
                          ) : (
                            <SchemaField
                              field={{ ...field, key: `sys_${field.key}`, max_formula: undefined }}
                              value={sheet[field.key]}
                              liveValues={liveValues}
                              emptyDefault
                              id={`npc-sys-${field.key}`}
                              onChange={(value) =>
                                setLiveValues((current) => ({
                                  ...current,
                                  [field.key]: field.type === 'integer' ? Number(value) : value
                                }))
                              }
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="field span-2">
            <label htmlFor="n-description">Description</label>
            <textarea id="n-description" name="description" rows="3" defaultValue={n.description || ''} placeholder="Apparence, personnalité, ce que voient les joueurs…" />
          </div>
          <div className="field span-2">
            <label htmlFor="n-secret">Secret du MJ</label>
            <textarea id="n-secret" name="secret" rows="3" defaultValue={n.secret || ''} placeholder="Ce que les joueurs ignorent…" />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export function QuestForm({ quest = null, onClose, onSaved }) {
  const { api, campaignId } = useApp();
  const q = quest || { title: '', status: 'open', description: '', reward: '', notes: '' };
  const helper = useEntityForm({
    entity: quest,
    create: (payload) => api.createQuest(campaignId, payload),
    update: (id, payload) => api.updateQuest(id, payload),
    remove: (id) => api.deleteQuest(id),
    onClose,
    onSaved,
    buildPayload: (data) => ({
      title: data.title.trim(),
      status: data.status,
      reward: data.reward,
      description: data.description,
      notes: data.notes
    }),
    deleteLabel: 'Supprimer la quête',
    successCreate: 'Quête créée.',
    successUpdate: 'Quête mise à jour.',
    successDelete: 'Quête supprimée.'
  });
  const { formRef, saving, isEdit, save, deleteEntity } = helper;

  return (
    <Modal
      title={isEdit ? 'Modifier la quête' : 'Nouvelle quête'}
      subtitle="Objectif et avancement"
      wide
      onClose={onClose}
      footer={
        <Footer
          isEdit={isEdit}
          saveLabel={isEdit ? 'Enregistrer' : 'Créer la quête'}
          onCancel={onClose}
          onSave={save}
          onDelete={deleteEntity}
          saving={saving}
        />
      }
    >
      <form id="quest-form" ref={formRef} onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="q-title">Titre *</label>
            <input id="q-title" name="title" required autoFocus defaultValue={q.title || ''} placeholder="Ex. Retrouver le bourgmestre" />
          </div>
          <div className="field">
            <label htmlFor="q-status">Statut</label>
            <select id="q-status" name="status" defaultValue={q.status || 'open'}>
              {Object.entries(QUEST_STATUS).map(([key, value]) => (
                <option key={key} value={key}>{value.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="q-reward">Récompense</label>
            <input id="q-reward" name="reward" defaultValue={q.reward || ''} placeholder="200 po, faveur…" />
          </div>
          <div className="field span-2">
            <label htmlFor="q-description">Description</label>
            <textarea id="q-description" name="description" rows="3" defaultValue={q.description || ''} placeholder="Ce que les joueurs savent de la quête…" />
          </div>
          <div className="field span-2">
            <label htmlFor="q-notes">Notes du MJ</label>
            <textarea id="q-notes" name="notes" rows="3" defaultValue={q.notes || ''} placeholder="Pistes, complications, conséquences…" />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export function NoteForm({ note = null, onClose, onSaved }) {
  const { api, campaignId } = useApp();
  const today = new Date().toISOString().slice(0, 10);
  const n = note || { title: '', content: '', session_date: today };
  const helper = useEntityForm({
    entity: note,
    create: (payload) => api.createNote(campaignId, payload),
    update: (id, payload) => api.updateNote(id, payload),
    remove: (id) => api.deleteNote(id),
    onClose,
    onSaved,
    buildPayload: (data) => ({
      title: data.title.trim(),
      session_date: data.session_date,
      content: data.content
    }),
    deleteLabel: 'Supprimer la note',
    successCreate: 'Note créée.',
    successUpdate: 'Note mise à jour.',
    successDelete: 'Note supprimée.'
  });
  const { formRef, saving, isEdit, save, deleteEntity } = helper;

  return (
    <Modal
      title={isEdit ? 'Modifier la note' : 'Nouvelle note de session'}
      subtitle="Journal de campagne"
      wide
      onClose={onClose}
      footer={
        <Footer
          isEdit={isEdit}
          saveLabel={isEdit ? 'Enregistrer' : 'Créer la note'}
          onCancel={onClose}
          onSave={save}
          onDelete={deleteEntity}
          saving={saving}
        />
      }
    >
      <form id="note-form" ref={formRef} onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="no-title">Titre *</label>
            <input id="no-title" name="title" required autoFocus defaultValue={n.title || ''} placeholder="Ex. Session 2 — Les portes closes" />
          </div>
          <div className="field">
            <label htmlFor="no-date">Date de session</label>
            <input id="no-date" type="date" name="session_date" defaultValue={n.session_date || ''} />
          </div>
          <div className="field span-2">
            <label htmlFor="no-content">Compte rendu</label>
            <textarea id="no-content" name="content" rows="12" defaultValue={n.content || ''} placeholder="Ce qui s'est passé, décisions, conséquences, prochaines étapes…" />
          </div>
        </div>
      </form>
    </Modal>
  );
}
