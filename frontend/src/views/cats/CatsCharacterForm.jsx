import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Modal } from '../../components/Modal.jsx';
import { useConfirm } from '../../components/DialogProvider.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import { useApp } from '../../lib/app-context.js';
import { readForm } from '../../lib/utils.js';
import {
  CATS_CHILDHOODS,
  CATS_QUALITIES,
  CATS_TALENTS,
  CATS_VOIES,
  catsData,
  catsFriendshipMax,
  catsHeartMax
} from '../../systems/cats.js';

let keyCounter = 0;
const nextKey = () => `cats-row-${++keyCounter}`;

function withKeys(items) {
  return (items || []).map((item) => ({ ...item, __key: nextKey() }));
}

function collectRows(form, name) {
  const container = form.querySelector(`[data-rep="${name}"]`);
  if (!container) return [];
  return [...container.querySelectorAll('.repeater-row')]
    .map((row) => {
      const item = {};
      row.querySelectorAll('[data-field]').forEach((input) => {
        const field = input.dataset.field;
        if (input.type === 'checkbox') item[field] = input.checked;
        else if (input.type === 'number') item[field] = input.value === '' ? 0 : Number(input.value);
        else item[field] = input.value;
      });
      return item;
    })
    .filter((item) => String(item.name || '').trim() !== '');
}

function SpellRow({ item, onRemove }) {
  const spell = item;
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <div className="field mini">
          <label>Nom du sort</label>
          <input data-field="name" defaultValue={spell.name || ''} placeholder="Patte légère" />
        </div>
        <div className="field mini">
          <label>Voie</label>
          <select data-field="voie" defaultValue={spell.voie || 'Tours'}>
            {Object.keys(CATS_VOIES).map((voie) => (
              <option key={voie} value={voie}>
                {voie}
              </option>
            ))}
          </select>
        </div>
        <div className="field mini">
          <label>Difficulté</label>
          <input type="number" data-field="difficulty" defaultValue={spell.difficulty ?? 1} min="1" max="4" />
        </div>
        <div className="field mini">
          <label>Description</label>
          <input data-field="description" defaultValue={spell.description || ''} placeholder="Effet du sort…" />
        </div>
        <input type="checkbox" data-field="used" defaultChecked={Boolean(spell.used)} hidden />
      </div>
      <button className="row-remove" type="button" data-remove title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
}

function EquipmentRow({ item, onRemove }) {
  const entry = item;
  return (
    <div className="repeater-row">
      <div className="rep-grid">
        <div className="field mini">
          <label>Objet</label>
          <input data-field="name" defaultValue={entry.name || ''} placeholder="Vieille corde de chanvre" />
        </div>
        <div className="field mini">
          <label>Qté</label>
          <input type="number" data-field="qty" defaultValue={entry.qty ?? 1} min="0" />
        </div>
        <div className="field mini full">
          <label>Notes</label>
          <input data-field="notes" defaultValue={entry.notes || ''} placeholder="À quoi sert cet objet ?" />
        </div>
      </div>
      <button className="row-remove" type="button" data-remove title="Supprimer" onClick={onRemove}>
        ×
      </button>
    </div>
  );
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
  const { api, campaignId, navigate, refreshChrome, isGameMaster } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(character?.id);
  const data = catsData(character);
  const model = { ...blankCatsCharacter(), ...(character || {}), system_data: data };
  const [spells, setSpells] = useState(() => withKeys(data.spells));
  const [equipment, setEquipment] = useState(() => withKeys(data.equipment));
  const selectedTalents = new Set(Array.isArray(data.talents) ? data.talents : []);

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
      if (name === 'spells') setSpells((items) => [...items, { __key: nextKey() }]);
      else setEquipment((items) => [...items, { __key: nextKey() }]);
    });
  };

  const removeRow = (name, key) => {
    flushSync(() => {
      if (name === 'spells') setSpells((items) => items.filter((item) => item.__key !== key));
      else setEquipment((items) => items.filter((item) => item.__key !== key));
    });
  };

  const collectSystemData = (form) => {
    const values = readForm(form);
    const costaud = clamp(Number(values.costaud), 1, 5, 3);
    const malin = clamp(Number(values.malin), 1, 5, 3);
    const mignon = clamp(Number(values.mignon), 1, 5, 3);
    const heartMax = costaud + malin;
    const friendshipMax = mignon;

    const rawTalents = form.querySelector('[data-talents]');
    const talents = rawTalents
      ? [...rawTalents.querySelectorAll('input[type="checkbox"]')]
          .filter((input) => input.checked)
          .map((input) => input.value)
      : [...selectedTalents];

    const spellRows = collectRows(form, 'spells').map((spell) => ({
      name: spell.name.trim(),
      voie: spell.voie || 'Tours',
      quality: CATS_VOIES[spell.voie] || 'costaud',
      difficulty: clamp(Number(spell.difficulty), 1, 4, 1),
      description: spell.description || '',
      used: Boolean(spell.used)
    }));

    const equipmentRows = collectRows(form, 'equipment').map((entry) => ({
      name: entry.name.trim(),
      qty: Math.max(0, Number(entry.qty) || 0),
      notes: entry.notes || ''
    }));

    return {
      costaud,
      malin,
      mignon,
      heart_current: clamp(Number(values.heart_current), 0, heartMax, heartMax),
      friendship_current: clamp(Number(values.friendship_current), 0, friendshipMax, friendshipMax),
      childhood: values.childhood || '',
      gift: values.gift || '',
      trait: values.trait || '',
      talents,
      spells: spellRows,
      equipment: equipmentRows,
      experience: Math.max(0, Number(values.experience) || 0)
    };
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
      xp: systemData.experience,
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

  const heartMax = catsHeartMax(data);
  const friendshipMax = catsFriendshipMax(data);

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
            <div className="field">
              <label htmlFor="cat-childhood">Enfance</label>
              <select id="cat-childhood" name="childhood" defaultValue={data.childhood || ''}>
                <option value="">— Choisir une enfance —</option>
                {CATS_CHILDHOODS.map((childhood) => (
                  <option key={childhood} value={childhood}>
                    {childhood}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="cat-experience">Expérience</label>
              <input id="cat-experience" type="number" name="experience" defaultValue={data.experience ?? 0} min="0" />
            </div>
            <div className="field span-2">
              <label htmlFor="cat-gift">Don</label>
              <input id="cat-gift" name="gift" defaultValue={data.gift || ''} placeholder="Retomber sur ses pattes…" />
            </div>
            <div className="field span-2">
              <label htmlFor="cat-trait">Trait de caractère</label>
              <input id="cat-trait" name="trait" defaultValue={data.trait || ''} placeholder="Curieux comme pas possible" />
            </div>
          </div>
        </div>

        <div className="form-section" data-form-section="qualities">
          <div className="form-section-title">Qualités</div>
          <div className="form-grid cols-3">
            {CATS_QUALITIES.map((quality) => (
              <div className="field" key={quality.key}>
                <label htmlFor={`cat-${quality.key}`}>{quality.label}</label>
                <input
                  id={`cat-${quality.key}`}
                  type="number"
                  name={quality.key}
                  defaultValue={data[quality.key] ?? 3}
                  min="1"
                  max="5"
                />
                <span className="tiny muted">{quality.description}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="form-section" data-form-section="points">
          <div className="form-section-title">Cœurs &amp; amitié</div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="cat-heart">Points de cœur actuels</label>
              <input id="cat-heart" type="number" name="heart_current" defaultValue={data.heart_current ?? 6} min="0" max={heartMax} />
              <span className="tiny muted">Maximum : Costaud + Malin ({heartMax}).</span>
            </div>
            <div className="field">
              <label htmlFor="cat-friendship">Points d’amitié actuels</label>
              <input
                id="cat-friendship"
                type="number"
                name="friendship_current"
                defaultValue={data.friendship_current ?? 3}
                min="0"
                max={friendshipMax}
              />
              <span className="tiny muted">Maximum : Mignon ({friendshipMax}).</span>
            </div>
          </div>
        </div>

        <div className="form-section" data-form-section="talents">
          <div className="form-section-title">Talents</div>
          <div className="talent-picker" data-talents>
            {CATS_TALENTS.map((talent) => (
              <label className="checkbox" key={talent}>
                <input type="checkbox" value={talent} defaultChecked={selectedTalents.has(talent)} />
                {talent}
              </label>
            ))}
          </div>
        </div>

        <div className="form-section" data-form-section="spells">
          <div className="form-section-title">
            Sorts de miagie
            <button className="btn btn-ghost btn-sm" type="button" data-add="spells" onClick={() => addRow('spells')}>
              ＋ Ajouter
            </button>
          </div>
          <div className="repeater" data-rep="spells">
            {spells.map((spell) => (
              <SpellRow key={spell.__key} item={spell} onRemove={() => removeRow('spells', spell.__key)} />
            ))}
          </div>
          {!spells.length ? <p className="muted tiny">Aucun sort. La miagie s’apprend au fil des aventures.</p> : null}
        </div>

        <div className="form-section" data-form-section="equipment">
          <div className="form-section-title">
            Objets importants
            <button className="btn btn-ghost btn-sm" type="button" data-add="equipment" onClick={() => addRow('equipment')}>
              ＋ Ajouter
            </button>
          </div>
          <div className="repeater" data-rep="equipment">
            {equipment.map((entry) => (
              <EquipmentRow key={entry.__key} item={entry} onRemove={() => removeRow('equipment', entry.__key)} />
            ))}
          </div>
          {!equipment.length ? <p className="muted tiny">Aucun objet important pour l’instant.</p> : null}
        </div>

        <div className="form-section" data-form-section="personality">
          <div className="form-section-title">Personnalité &amp; notes</div>
          <div className="form-grid">
            {[
              ['cat-appearance', 'appearance', 'Apparence', 2, 'span-2'],
              ['cat-personality', 'personality', 'Personnalité', 2, 'span-2'],
              ['cat-backstory', 'backstory', 'Historique', 3, 'span-2'],
              ...(isGameMaster ? [['cat-notes', 'notes', 'Notes du MJ', 3, 'span-2']] : [])
            ].map(([id, name, label, rows, className]) => (
              <div className={`field ${className}`} key={id}>
                <label htmlFor={id}>{label}</label>
                <textarea id={id} name={name} rows={rows} defaultValue={model[name] || ''} />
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
