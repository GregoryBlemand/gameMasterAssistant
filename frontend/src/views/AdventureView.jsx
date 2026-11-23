import { useEffect, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { useConfirm } from '../components/DialogProvider.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatDate, hpClass, hpPercent } from '../lib/utils.js';
import { ATTITUDES, ILLUSTRATION_TYPES, QUEST_STATUS, SCENE_STATUS } from '../lib/labels.js';
import { IllustrationForm, NoteForm, NpcForm, QuestForm, SceneForm } from './AdventureForms.jsx';

const TABS = [
  { key: 'trame', label: 'Trame' },
  { key: 'pnj', label: 'PNJ' },
  { key: 'quetes', label: 'Quêtes' },
  { key: 'notes', label: 'Journal de session' }
];

const NEW_ACTIONS = {
  trame: { type: 'scene', act: 'new-scene', label: '＋ Nouvelle scène' },
  pnj: { type: 'npc', act: 'new-npc', label: '＋ Nouveau PNJ' },
  quetes: { type: 'quest', act: 'new-quest', label: '＋ Nouvelle quête' },
  notes: { type: 'note', act: 'new-note', label: '＋ Nouvelle note' }
};

export function AdventureView({ params = [] }) {
  const { api, campaign, campaignId, navigate, refresh, refreshKey, setHeader } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const tab = TABS.some((item) => item.key === params[0]) ? params[0] : 'trame';
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const [illustrations, setIllustrations] = useState({});
  const [illustrationForm, setIllustrationForm] = useState(null);

  const loadIllustrations = async (scenes) => {
    try {
      const entries = await Promise.all(
        scenes.map(async (scene) => [scene.id, await api.illustrations(scene.id)])
      );
      setIllustrations(Object.fromEntries(entries));
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    (async () => {
      try {
        const [scenes, npcs, quests, notes] = await Promise.all([
          api.scenes(campaignId),
          api.npcs(campaignId),
          api.quests(campaignId),
          api.notes(campaignId)
        ]);
        if (cancelled) return;
        setData({ scenes, npcs, quests, notes });
        if (tab === 'trame') void loadIllustrations(scenes);
        const newAction = NEW_ACTIONS[tab];
        setHeader({
          title: 'Aventure',
          subtitle: `${campaign?.title || ''} · ${scenes.length} scènes · ${quests.length} quêtes · ${npcs.length} PNJ`,
          actions: (
            <button
              className="btn btn-primary"
              data-act={newAction.act}
              type="button"
              onClick={() => setForm({ type: newAction.type, entity: null })}
            >
              {newAction.label}
            </button>
          )
        });
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, campaign?.title, campaignId, refreshKey, setHeader, tab]);

  const openNew = () => setForm({ type: NEW_ACTIONS[tab].type, entity: null });

  const removeEntity = async ({ title, message, action, success, after }) => {
    const ok = await confirm({ title, message, confirmLabel: 'Supprimer', danger: true });
    if (!ok) return;
    try {
      await action();
      toast(success);
      if (after) await after();
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const setSceneStatus = async (scene, status) => {
    try {
      await api.updateScene(scene.id, { status });
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const moveScene = async (id, direction) => {
    if (!data) return;
    const order = data.scenes.map((scene) => Number(scene.id));
    const index = order.indexOf(Number(id));
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    try {
      await api.reorderScenes(order);
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const setQuestStatus = async (quest, status) => {
    try {
      await api.updateQuest(quest.id, { status });
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  if (error) {
    return (
      <div className="panel">
        <div className="empty">
          <div className="empty-icon">⚠</div>
          <div className="empty-title">Impossible de charger cette page</div>
          <p className="muted">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="empty">
        <div className="empty-icon">⏳</div>
        <div className="empty-title">Chargement…</div>
      </div>
    );
  }

  const counts = {
    trame: data.scenes.length,
    pnj: data.npcs.length,
    quetes: data.quests.length,
    notes: data.notes.length
  };

  return (
    <>
      <div className="tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`tab ${item.key === tab ? 'active' : ''}`}
            data-tab={item.key}
            onClick={() => navigate(`adventure/${item.key}`)}
          >
            {item.label}
            <span className="count">{counts[item.key]}</span>
          </button>
        ))}
      </div>

      <div id="tab-content">
        {tab === 'trame' ? (
          <Scenes
            scenes={data.scenes}
            npcs={data.npcs}
            onNew={openNew}
            onEdit={(scene) => setForm({ type: 'scene', entity: scene })}
            onDelete={(scene) =>
              removeEntity({
                title: 'Supprimer la scène',
                message: `Supprimer « ${scene.title} » de la trame ?`,
                action: () => api.deleteScene(scene.id),
                success: 'Scène supprimée.'
              })
            }
            onStatus={setSceneStatus}
            onMove={moveScene}
            illustrations={illustrations}
            npcsFull={data.npcs}
            onIllustrationAdd={(scene) => setIllustrationForm({ scene, illustration: null })}
            onIllustrationEdit={(scene, illustration) => setIllustrationForm({ scene, illustration })}
            onIllustrationDelete={(scene, illustration) =>
              removeEntity({
                title: 'Supprimer l’illustration',
                message: `Supprimer « ${illustration.caption || illustration.original_name} » ?`,
                action: () => api.deleteIllustration(illustration.id),
                success: 'Illustration supprimée.',
                after: () => loadIllustrations(data.scenes)
              })
            }
          />
        ) : null}

        {tab === 'pnj' ? (
          <Npcs
            npcs={data.npcs}
            onNew={openNew}
            onEdit={(npc) => setForm({ type: 'npc', entity: npc })}
            onDelete={(npc) =>
              removeEntity({
                title: 'Supprimer le PNJ',
                message: `Supprimer « ${npc.name} » ?`,
                action: () => api.deleteNpc(npc.id),
                success: 'PNJ supprimé.'
              })
            }
          />
        ) : null}

        {tab === 'quetes' ? (
          <Quests
            quests={data.quests}
            onNew={openNew}
            onEdit={(quest) => setForm({ type: 'quest', entity: quest })}
            onDelete={(quest) =>
              removeEntity({
                title: 'Supprimer la quête',
                message: `Supprimer « ${quest.title} » ?`,
                action: () => api.deleteQuest(quest.id),
                success: 'Quête supprimée.'
              })
            }
            onStatus={setQuestStatus}
          />
        ) : null}

        {tab === 'notes' ? (
          <Notes
            notes={data.notes}
            onNew={openNew}
            onEdit={(note) => setForm({ type: 'note', entity: note })}
            onDelete={(note) =>
              removeEntity({
                title: 'Supprimer la note',
                message: `Supprimer « ${note.title} » ?`,
                action: () => api.deleteNote(note.id),
                success: 'Note supprimée.'
              })
            }
          />
        ) : null}
      </div>

      {form?.type === 'scene' ? (
        <SceneForm
          scene={form.entity}
          npcs={data.npcs}
          orderCount={data.scenes.length}
          onClose={() => setForm(null)}
          onSaved={refresh}
        />
      ) : null}
      {form?.type === 'npc' ? (
        <NpcForm npc={form.entity} onClose={() => setForm(null)} onSaved={refresh} />
      ) : null}
      {form?.type === 'quest' ? (
        <QuestForm quest={form.entity} onClose={() => setForm(null)} onSaved={refresh} />
      ) : null}
      {form?.type === 'note' ? (
        <NoteForm note={form.entity} onClose={() => setForm(null)} onSaved={refresh} />
      ) : null}
      {illustrationForm ? (
        <IllustrationForm
          scene={illustrationForm.scene}
          illustration={illustrationForm.illustration}
          npcs={data.npcs}
          onClose={() => setIllustrationForm(null)}
          onSaved={async () => {
            setIllustrationForm(null);
            await loadIllustrations(data.scenes);
          }}
        />
      ) : null}
    </>
  );
}

function EmptyPanel({ icon, title, text, action, actionLabel, onAction }) {
  return (
    <div className="panel">
      <div className="empty">
        <div className="empty-icon">{icon}</div>
        <div className="empty-title">{title}</div>
        <p className="muted">{text}</p>
        <button className="btn btn-primary" data-act={action} type="button" onClick={onAction}>
          {actionLabel}
        </button>
      </div>
    </div>
  );
}

function Scenes({
  scenes,
  npcs = [],
  onNew,
  onEdit,
  onDelete,
  onStatus,
  onMove,
  illustrations = {},
  npcsFull = [],
  onIllustrationAdd,
  onIllustrationEdit,
  onIllustrationDelete
}) {
  const npcNames = new Map(npcs.map((npc) => [Number(npc.id), npc.name]));
  if (!scenes.length) {
    return (
      <EmptyPanel
        icon="🗺"
        title="Aucune scène"
        text="Construisez la trame de votre aventure scène par scène."
        action="new-scene"
        actionLabel="Créer la première scène"
        onAction={onNew}
      />
    );
  }

  return (
    <div className="timeline">
      {scenes.map((scene, index) => {
        const status = SCENE_STATUS[scene.status] || SCENE_STATUS.planned;
        const isFirst = index === 0;
        const isLast = index === scenes.length - 1;
        const quick =
          scene.status === 'planned'
            ? { label: '▶ Démarrer', status: 'active' }
            : scene.status === 'active'
              ? { label: '✓ Terminer', status: 'done' }
              : { label: '↺ Rouvrir', status: 'active' };

        return (
          <article className={`scene ${scene.status}`} key={scene.id}>
            <div className="scene-head">
              <div>
                <div className="row wrap gap-sm mb-1">
                  <span className={`pill ${status.css}`}>{status.label}</span>
                  {scene.location ? <span className="pill">📍 {scene.location}</span> : null}
                  <span className="pill">Scène {index + 1}</span>
                  {scene.npc_ids?.length ? (
                    <span className="pill" data-scene-npcs={scene.id}>
                      👤 {scene.npc_ids
                        .map((id) => npcNames.get(Number(id)))
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  ) : null}
                </div>
                <h3>{scene.title}</h3>
                {scene.summary ? <p className="scene-summary">{scene.summary}</p> : null}
              </div>
              <div className="scene-actions">
                <button
                  className="btn btn-ghost btn-sm"
                  data-scene-up={scene.id}
                  type="button"
                  title="Monter"
                  disabled={isFirst}
                  onClick={() => onMove(scene.id, -1)}
                >
                  ↑
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  data-scene-down={scene.id}
                  type="button"
                  title="Descendre"
                  disabled={isLast}
                  onClick={() => onMove(scene.id, 1)}
                >
                  ↓
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  data-scene-edit={scene.id}
                  type="button"
                  title="Modifier"
                  onClick={() => onEdit(scene)}
                >
                  ✎
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  data-illustration-add={scene.id}
                  type="button"
                  title="Ajouter une illustration"
                  onClick={() => onIllustrationAdd(scene)}
                >
                  🖼
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  data-scene-delete={scene.id}
                  type="button"
                  title="Supprimer"
                  onClick={() => onDelete(scene)}
                >
                  🗑
                </button>
              </div>
            </div>
            <IllustrationGallery
              items={illustrations[scene.id] || []}
              npcs={npcsFull}
              onAdd={() => onIllustrationAdd(scene)}
              onEdit={(illustration) => onIllustrationEdit(scene, illustration)}
              onDelete={(illustration) => onIllustrationDelete(scene, illustration)}
            />
            {scene.content ? (
              <details className="scene-body">
                <summary className="scene-toggle">Contenu de la scène</summary>
                <div className="prose mt-1">{scene.content}</div>
              </details>
            ) : null}
            <div className="row wrap gap-sm mt-1">
              <button
                className="btn btn-ghost btn-sm"
                data-scene-status={quick.status}
                data-id={scene.id}
                type="button"
                onClick={() => onStatus(scene, quick.status)}
              >
                {quick.label}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function IllustrationGallery({ items, npcs, onAdd, onEdit, onDelete }) {
  const [preview, setPreview] = useState(null);
  const names = new Map(npcs.map((npc) => [Number(npc.id), npc.name]));
  if (!items.length) {
    return (
      <div className="illustration-gallery empty-gallery">
        <button className="btn btn-ghost btn-sm" type="button" onClick={onAdd}>
          ＋ Ajouter une illustration
        </button>
      </div>
    );
  }

  return (
    <div className="illustration-gallery" data-illustrations>
      {items.map((item) => (
        <figure className="illustration" key={item.id} data-illustration={item.id}>
          <button
            className="illustration-preview"
            type="button"
            title={item.caption || item.original_name}
            onClick={() => setPreview(item)}
          >
            <IllustrationImage item={item} />
          </button>
          <figcaption>
            <span className="pill">{ILLUSTRATION_TYPES[item.type] || item.type}</span>
            {item.npc_id ? <span className="pill tiny">👤 {names.get(Number(item.npc_id)) || ''}</span> : null}
            <span className="tiny muted">{item.caption || item.original_name}</span>
          </figcaption>
          <div className="row gap-sm">
            <button className="btn btn-ghost btn-sm" type="button" data-illustration-edit={item.id} onClick={() => onEdit(item)}>
              ✎
            </button>
            <button className="btn btn-ghost btn-sm" type="button" data-illustration-delete={item.id} onClick={() => onDelete(item)}>
              🗑
            </button>
          </div>
        </figure>
      ))}
      {preview ? (
        <div className="illustration-lightbox" role="dialog" aria-modal="true" onClick={() => setPreview(null)}>
          <IllustrationImage item={preview} />
          <p>{preview.caption || preview.original_name}</p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Les vignettes sont chargées avec le token JWT : une balise <img> classique
 * n'enverrait pas l'en-tête Authorization et recevrait un 401.
 */
function IllustrationImage({ item }) {
  const { api } = useApp();
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = null;
    setSrc(null);
    api
      .illustrationFile(item.id)
      .then((blob) => {
        if (cancelled || typeof URL.createObjectURL !== 'function') return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (objectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(objectUrl);
    };
  }, [api, item.id]);

  return (
    <img
      data-illustration-image={item.id}
      src={src || undefined}
      alt={item.caption || item.original_name}
      loading="lazy"
    />
  );
}

const NPC_COLUMN_KEYS = new Set(['max_hp', 'current_hp', 'armor_class', 'role']);

function formatSheetValue(value) {
  if (Array.isArray(value)) {
    if (!value.length) return '';
    return value
      .map((item) => (item && typeof item === 'object' ? item.name || JSON.stringify(item) : item))
      .filter(Boolean)
      .join(', ');
  }
  if (value && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** N'affiche que les valeurs renseignées : aucun tiret ni zéro artificiel. */
function NpcSheetSummary({ npc, schema }) {
  const data = npc.system_data && typeof npc.system_data === 'object' ? npc.system_data || {} : {};
  const entries = [];

  for (const field of schema) {
    if (NPC_COLUMN_KEYS.has(field.key)) continue;
    const display = formatSheetValue(data[field.key]);
    if (display === '') continue;
    entries.push({ key: field.key, label: field.label, display });
  }
  if (npc.armor_class !== null && npc.armor_class !== undefined) {
    entries.unshift({ key: 'armor_class', label: "Classe d'armure", display: String(npc.armor_class) });
  }
  if (npc.initiative_bonus !== null && npc.initiative_bonus !== undefined) {
    const bonus = Number(npc.initiative_bonus);
    entries.unshift({
      key: 'initiative_bonus',
      label: 'Initiative',
      display: `${bonus > 0 ? '+' : ''}${bonus}`
    });
  }
  if (!entries.length) return null;

  return (
    <div className="npc-sheet-summary" data-npc-sheet={npc.id}>
      <div className="lbl">Fiche {npc.system || ''}</div>
      <div className="npc-sheet-values">
        {entries.map((entry) => (
          <span className="pill tiny" key={entry.key} data-npc-sheet-field={entry.key}>
            {entry.label} : {entry.display}
          </span>
        ))}
      </div>
    </div>
  );
}

function Npcs({ npcs, onNew, onEdit, onDelete }) {
  const { system } = useApp();
  const schema = Array.isArray(system?.character_schema) ? system.character_schema : [];

  if (!npcs.length) {
    return (
      <EmptyPanel
        icon="👤"
        title="Aucun PNJ"
        text="Ajoutez les personnages secondaires, leurs secrets et leur attitude."
        action="new-npc"
        actionLabel="Créer un PNJ"
        onAction={onNew}
      />
    );
  }

  return (
    <div className="npc-grid">
      {npcs.map((npc) => {
        const attitude = ATTITUDES[npc.attitude] || ATTITUDES.neutre;
        const hasMaxHp = npc.max_hp !== null && npc.max_hp !== undefined;
        const maxHp = hasMaxHp ? Number(npc.max_hp) : null;
        const currentHp = npc.current_hp !== null && npc.current_hp !== undefined ? Number(npc.current_hp) : maxHp;
        const resistances = npc.resistances || [];
        const immunities = npc.immunities || [];
        const abilities = npc.abilities || [];
        return (
          <article className="npc-card" key={npc.id}>
            <div className="row between wrap gap-sm">
              <h3>{npc.name}</h3>
              <span className={`pill ${attitude.css}`}>{attitude.label}</span>
            </div>
            {npc.role ? <div className="role">{npc.role}</div> : null}
            {npc.location ? <div className="tiny muted mb-1">📍 {npc.location}</div> : null}
            {hasMaxHp ? (
              <div className="npc-hp hp-mini" data-npc-hp={npc.id}>
                <div className="hp-mini-top">
                  <span>❤️ PV</span>
                  <span>
                    {currentHp} / {maxHp}
                  </span>
                </div>
                <div className="hp-bar">
                  <div className={`hp-fill ${hpClass(currentHp, maxHp)}`} style={{ width: `${hpPercent(currentHp, maxHp)}%` }} />
                </div>
              </div>
            ) : null}
            {resistances.length || immunities.length ? (
              <div className="npc-badges">
                {resistances.length ? (
                  <div className="npc-badge-row" data-npc-resistances={npc.id}>
                    <span className="lbl">Résistances</span>
                    {resistances.map((item, index) => (
                      <span className="pill blue" key={`res-${index}`}>
                        {item}
                      </span>
                    ))}
                  </div>
                ) : null}
                {immunities.length ? (
                  <div className="npc-badge-row" data-npc-immunities={npc.id}>
                    <span className="lbl">Immunités</span>
                    {immunities.map((item, index) => (
                      <span className="pill gold" key={`imm-${index}`}>
                        {item}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            <NpcSheetSummary npc={npc} schema={schema} />
            {npc.description ? <p>{npc.description}</p> : null}
            {abilities.length ? (
              <div className="npc-abilities" data-npc-abilities={npc.id}>
                <div className="lbl">Capacités</div>
                <ul>
                  {abilities.map((ability, index) => (
                    <li key={`ability-${index}`}>
                      <strong>{ability.name || 'Capacité'}</strong>
                      {ability.description ? <span> — {ability.description}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {npc.secret ? (
              <div className="secret">
                <div className="lbl">Secret du MJ</div>
                <p>{npc.secret}</p>
              </div>
            ) : null}
            <div className="row gap-sm mt-2">
              <button className="btn btn-ghost btn-sm" data-npc-edit={npc.id} type="button" onClick={() => onEdit(npc)}>
                ✎ Modifier
              </button>
              <button
                className="btn btn-ghost btn-sm"
                data-npc-delete={npc.id}
                type="button"
                onClick={() => onDelete(npc)}
              >
                🗑 Supprimer
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Quests({ quests, onNew, onEdit, onDelete, onStatus }) {
  if (!quests.length) {
    return (
      <EmptyPanel
        icon="✦"
        title="Aucune quête"
        text="Suivez les objectifs, leur avancement et les récompenses."
        action="new-quest"
        actionLabel="Créer une quête"
        onAction={onNew}
      />
    );
  }

  return (
    <div className="grid grid-auto">
      {quests.map((quest) => {
        const status = QUEST_STATUS[quest.status] || QUEST_STATUS.open;
        return (
          <article className={`quest-card ${quest.status}`} key={quest.id}>
            <div className="row between wrap gap-sm">
              <h3>{quest.title}</h3>
              <span className={`pill ${status.css}`}>{status.label}</span>
            </div>
            {quest.description ? <p>{quest.description}</p> : null}
            {quest.reward ? (
              <div className="quest-meta">
                <span className="pill gold">Récompense : {quest.reward}</span>
              </div>
            ) : null}
            {quest.notes ? (
              <details className="mt-1">
                <summary className="scene-toggle">Notes du MJ</summary>
                <div className="prose mt-1">{quest.notes}</div>
              </details>
            ) : null}
            <div className="row gap-sm mt-2">
              {quest.status === 'open' ? (
                <button
                  className="btn btn-ghost btn-sm"
                  data-quest-status="active"
                  data-id={quest.id}
                  type="button"
                  onClick={() => onStatus(quest, 'active')}
                >
                  ▶ Démarrer
                </button>
              ) : null}
              {quest.status === 'active' ? (
                <>
                  <button
                    className="btn btn-ghost btn-sm"
                    data-quest-status="done"
                    data-id={quest.id}
                    type="button"
                    onClick={() => onStatus(quest, 'done')}
                  >
                    ✓ Terminer
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    data-quest-status="failed"
                    data-id={quest.id}
                    type="button"
                    onClick={() => onStatus(quest, 'failed')}
                  >
                    ✗ Échouer
                  </button>
                </>
              ) : null}
              {quest.status === 'done' || quest.status === 'failed' ? (
                <button
                  className="btn btn-ghost btn-sm"
                  data-quest-status="active"
                  data-id={quest.id}
                  type="button"
                  onClick={() => onStatus(quest, 'active')}
                >
                  ↺ Rouvrir
                </button>
              ) : null}
              <button className="btn btn-ghost btn-sm" data-quest-edit={quest.id} type="button" onClick={() => onEdit(quest)}>
                ✎ Modifier
              </button>
              <button
                className="btn btn-ghost btn-sm"
                data-quest-delete={quest.id}
                type="button"
                onClick={() => onDelete(quest)}
              >
                🗑
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Notes({ notes, onNew, onEdit, onDelete }) {
  if (!notes.length) {
    return (
      <EmptyPanel
        icon="✎"
        title="Journal vide"
        text="Consignez le déroulé de vos sessions, les décisions et les conséquences."
        action="new-note"
        actionLabel="Écrire une note"
        onAction={onNew}
      />
    );
  }

  return (
    <div className="grid">
      {notes.map((note) => (
        <article className="note-card" key={note.id}>
          <div className="row between wrap gap-sm">
            <div>
              {note.session_date ? <div className="date">{formatDate(note.session_date)}</div> : null}
              <h3>{note.title}</h3>
            </div>
            <div className="row gap-sm">
              <button className="btn btn-ghost btn-sm" data-note-edit={note.id} type="button" onClick={() => onEdit(note)}>
                ✎ Modifier
              </button>
              <button
                className="btn btn-ghost btn-sm"
                data-note-delete={note.id}
                type="button"
                onClick={() => onDelete(note)}
              >
                🗑
              </button>
            </div>
          </div>
          <div className="prose">{note.content || ''}</div>
        </article>
      ))}
    </div>
  );
}
