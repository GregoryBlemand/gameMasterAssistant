import {
  escapeHtml,
  escapeAttr,
  openModal,
  confirmDialog,
  toast,
  formatDate,
  readForm
} from '../utils.js';
import { SCENE_STATUS, QUEST_STATUS, ATTITUDES } from '../labels.js';

const TABS = [
  { key: 'trame', label: 'Trame' },
  { key: 'pnj', label: 'PNJ' },
  { key: 'quetes', label: 'Quêtes' },
  { key: 'notes', label: 'Journal de session' }
];

export async function render(ctx, params = []) {
  const { api, state } = ctx;
  const tab = TABS.some((t) => t.key === params[0]) ? params[0] : 'trame';

  const [scenes, npcs, quests, notes] = await Promise.all([
    api.scenes(state.campaignId),
    api.npcs(state.campaignId),
    api.quests(state.campaignId),
    api.notes(state.campaignId)
  ]);

  const counts = { trame: scenes.length, pnj: npcs.length, quetes: quests.length, notes: notes.length };

  const actions = {
    trame: '<button class="btn btn-primary" data-act="new-scene">＋ Nouvelle scène</button>',
    pnj: '<button class="btn btn-primary" data-act="new-npc">＋ Nouveau PNJ</button>',
    quetes: '<button class="btn btn-primary" data-act="new-quest">＋ Nouvelle quête</button>',
    notes: '<button class="btn btn-primary" data-act="new-note">＋ Nouvelle note</button>'
  };

  ctx.setHeader({
    title: 'Aventure',
    subtitle: `${state.campaign?.title || ''} · ${scenes.length} scènes · ${quests.length} quêtes · ${npcs.length} PNJ`,
    actions: actions[tab]
  });

  const tabsHtml = TABS.map(
    (t) => `
    <button class="tab ${t.key === tab ? 'active' : ''}" data-tab="${t.key}">
      ${t.label}<span class="count">${counts[t.key]}</span>
    </button>`
  ).join('');

  ctx.container.innerHTML = `
    <div class="tabs">${tabsHtml}</div>
    <div id="tab-content"></div>`;

  for (const btn of ctx.container.querySelectorAll('[data-tab]')) {
    btn.addEventListener('click', () => ctx.navigate(`adventure/${btn.dataset.tab}`));
  }

  const content = ctx.container.querySelector('#tab-content');

  if (tab === 'trame') content.innerHTML = renderScenes(scenes);
  else if (tab === 'pnj') content.innerHTML = renderNpcs(npcs);
  else if (tab === 'quetes') content.innerHTML = renderQuests(quests);
  else content.innerHTML = renderNotes(notes);

  bindTab(ctx, tab, { scenes, npcs, quests, notes, content });
}

/* ------------------------------------------------------------------ Trame */

function renderScenes(scenes) {
  if (!scenes.length) {
    return emptyState('🗺', 'Aucune scène', 'Construisez la trame de votre aventure scène par scène.', 'new-scene', 'Créer la première scène');
  }

  return `
    <div class="timeline">
      ${scenes
        .map((scene, index) => {
          const status = SCENE_STATUS[scene.status] || SCENE_STATUS.planned;
          const isFirst = index === 0;
          const isLast = index === scenes.length - 1;
          const quick =
            scene.status === 'planned'
              ? '<button class="btn btn-ghost btn-sm" data-scene-status="active" data-id="' + scene.id + '">▶ Démarrer</button>'
              : scene.status === 'active'
                ? '<button class="btn btn-ghost btn-sm" data-scene-status="done" data-id="' + scene.id + '">✓ Terminer</button>'
                : '<button class="btn btn-ghost btn-sm" data-scene-status="active" data-id="' + scene.id + '">↺ Rouvrir</button>';

          return `
          <article class="scene ${scene.status}">
            <div class="scene-head">
              <div>
                <div class="row wrap gap-sm mb-1">
                  <span class="pill ${status.css}">${status.label}</span>
                  ${scene.location ? `<span class="pill">📍 ${escapeHtml(scene.location)}</span>` : ''}
                  <span class="pill">Scène ${index + 1}</span>
                </div>
                <h3>${escapeHtml(scene.title)}</h3>
                ${scene.summary ? `<p class="scene-summary">${escapeHtml(scene.summary)}</p>` : ''}
              </div>
              <div class="scene-actions">
                <button class="btn btn-ghost btn-sm" data-scene-up="${scene.id}" ${isFirst ? 'disabled' : ''} title="Monter">↑</button>
                <button class="btn btn-ghost btn-sm" data-scene-down="${scene.id}" ${isLast ? 'disabled' : ''} title="Descendre">↓</button>
                <button class="btn btn-ghost btn-sm" data-scene-edit="${scene.id}" title="Modifier">✎</button>
                <button class="btn btn-ghost btn-sm" data-scene-delete="${scene.id}" title="Supprimer">🗑</button>
              </div>
            </div>
            ${scene.content
              ? `<details class="scene-body">
                   <summary class="scene-toggle">Contenu de la scène</summary>
                   <div class="prose mt-1">${escapeHtml(scene.content)}</div>
                 </details>`
              : ''}
            <div class="row wrap gap-sm mt-1">${quick}</div>
          </article>`;
        })
        .join('')}
    </div>`;
}

/* -------------------------------------------------------------------- PNJ */

function renderNpcs(npcs) {
  if (!npcs.length) {
    return emptyState('👤', 'Aucun PNJ', 'Ajoutez les personnages secondaires, leurs secrets et leur attitude.', 'new-npc', 'Créer un PNJ');
  }

  return `
    <div class="npc-grid">
      ${npcs
        .map((npc) => {
          const attitude = ATTITUDES[npc.attitude] || ATTITUDES.neutre;
          return `
          <article class="npc-card">
            <div class="row between wrap gap-sm">
              <h3>${escapeHtml(npc.name)}</h3>
              <span class="pill ${attitude.css}">${attitude.label}</span>
            </div>
            ${npc.role ? `<div class="role">${escapeHtml(npc.role)}</div>` : ''}
            ${npc.location ? `<div class="tiny muted mb-1">📍 ${escapeHtml(npc.location)}</div>` : ''}
            ${npc.description ? `<p>${escapeHtml(npc.description)}</p>` : ''}
            ${npc.secret
              ? `<div class="secret"><div class="lbl">Secret du MJ</div><p>${escapeHtml(npc.secret)}</p></div>`
              : ''}
            <div class="row gap-sm mt-2">
              <button class="btn btn-ghost btn-sm" data-npc-edit="${npc.id}">✎ Modifier</button>
              <button class="btn btn-ghost btn-sm" data-npc-delete="${npc.id}">🗑 Supprimer</button>
            </div>
          </article>`;
        })
        .join('')}
    </div>`;
}

/* ----------------------------------------------------------------- Quêtes */

function renderQuests(quests) {
  if (!quests.length) {
    return emptyState('✦', 'Aucune quête', 'Suivez les objectifs, leur avancement et les récompenses.', 'new-quest', 'Créer une quête');
  }

  return `
    <div class="grid grid-auto">
      ${quests
        .map((quest) => {
          const status = QUEST_STATUS[quest.status] || QUEST_STATUS.open;
          return `
          <article class="quest-card ${quest.status}">
            <div class="row between wrap gap-sm">
              <h3>${escapeHtml(quest.title)}</h3>
              <span class="pill ${status.css}">${status.label}</span>
            </div>
            ${quest.description ? `<p>${escapeHtml(quest.description)}</p>` : ''}
            <div class="quest-meta">
              ${quest.reward ? `<span class="pill gold">Récompense : ${escapeHtml(quest.reward)}</span>` : ''}
            </div>
            ${quest.notes ? `<details class="mt-1"><summary class="scene-toggle">Notes du MJ</summary><div class="prose mt-1">${escapeHtml(quest.notes)}</div></details>` : ''}
            <div class="row gap-sm mt-2">
              ${quest.status === 'open' ? `<button class="btn btn-ghost btn-sm" data-quest-status="active" data-id="${quest.id}">▶ Démarrer</button>` : ''}
              ${quest.status === 'active' ? `<button class="btn btn-ghost btn-sm" data-quest-status="done" data-id="${quest.id}">✓ Terminer</button><button class="btn btn-ghost btn-sm" data-quest-status="failed" data-id="${quest.id}">✗ Échouer</button>` : ''}
              ${quest.status === 'done' || quest.status === 'failed' ? `<button class="btn btn-ghost btn-sm" data-quest-status="active" data-id="${quest.id}">↺ Rouvrir</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-quest-edit="${quest.id}">✎ Modifier</button>
              <button class="btn btn-ghost btn-sm" data-quest-delete="${quest.id}">🗑</button>
            </div>
          </article>`;
        })
        .join('')}
    </div>`;
}

/* ------------------------------------------------------------------ Notes */

function renderNotes(notes) {
  if (!notes.length) {
    return emptyState('✎', 'Journal vide', 'Consignez le déroulé de vos sessions, les décisions et les conséquences.', 'new-note', 'Écrire une note');
  }

  return `
    <div class="grid">
      ${notes
        .map(
          (note) => `
        <article class="note-card">
          <div class="row between wrap gap-sm">
            <div>
              ${note.session_date ? `<div class="date">${escapeHtml(formatDate(note.session_date))}</div>` : ''}
              <h3>${escapeHtml(note.title)}</h3>
            </div>
            <div class="row gap-sm">
              <button class="btn btn-ghost btn-sm" data-note-edit="${note.id}">✎ Modifier</button>
              <button class="btn btn-ghost btn-sm" data-note-delete="${note.id}">🗑</button>
            </div>
          </div>
          <div class="prose">${escapeHtml(note.content || '')}</div>
        </article>`
        )
        .join('')}
    </div>`;
}

function emptyState(icon, title, text, action, label) {
  return `
    <div class="panel"><div class="empty">
      <div class="empty-icon">${icon}</div>
      <div class="empty-title">${escapeHtml(title)}</div>
      <p class="muted">${escapeHtml(text)}</p>
      <button class="btn btn-primary" data-act="${action}">${escapeHtml(label)}</button>
    </div></div>`;
}

/* ---------------------------------------------------------------- Binding */

function bindTab(ctx, tab, data) {
  const { api, container } = ctx;

  const openers = {
    'new-scene': () => openSceneForm(ctx, null, data.scenes.length),
    'new-npc': () => openNpcForm(ctx),
    'new-quest': () => openQuestForm(ctx),
    'new-note': () => openNoteForm(ctx)
  };
  const actionButtons = [
    ...container.querySelectorAll('[data-act]'),
    ...ctx.actionsEl.querySelectorAll('[data-act]')
  ];
  for (const btn of actionButtons) {
    const opener = openers[btn.dataset.act];
    if (opener) btn.addEventListener('click', opener);
  }

  const rerender = () => ctx.navigate(`adventure/${tab}`);

  for (const btn of container.querySelectorAll('[data-scene-edit]')) {
    const scene = data.scenes.find((s) => String(s.id) === btn.dataset.sceneEdit);
    btn.addEventListener('click', () => openSceneForm(ctx, scene, data.scenes.length));
  }
  for (const btn of container.querySelectorAll('[data-scene-delete]')) {
    btn.addEventListener('click', async () => {
      const scene = data.scenes.find((s) => String(s.id) === btn.dataset.sceneDelete);
      const ok = await confirmDialog({
        title: 'Supprimer la scène',
        message: `Supprimer « ${scene.title} » de la trame ?`,
        confirmLabel: 'Supprimer',
        danger: true
      });
      if (!ok) return;
      try {
        await api.deleteScene(scene.id);
        toast('Scène supprimée.');
        rerender();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }
  for (const btn of container.querySelectorAll('[data-scene-status]')) {
    btn.addEventListener('click', async () => {
      try {
        await api.updateScene(btn.dataset.id, { status: btn.dataset.sceneStatus });
        rerender();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }
  const move = async (id, direction) => {
    const order = data.scenes.map((s) => s.id);
    const index = order.indexOf(Number(id));
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    try {
      await api.reorderScenes(order);
      rerender();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  for (const btn of container.querySelectorAll('[data-scene-up]')) {
    btn.addEventListener('click', () => move(btn.dataset.sceneUp, -1));
  }
  for (const btn of container.querySelectorAll('[data-scene-down]')) {
    btn.addEventListener('click', () => move(btn.dataset.sceneDown, 1));
  }

  for (const btn of container.querySelectorAll('[data-npc-edit]')) {
    const npc = data.npcs.find((n) => String(n.id) === btn.dataset.npcEdit);
    btn.addEventListener('click', () => openNpcForm(ctx, npc));
  }
  for (const btn of container.querySelectorAll('[data-npc-delete]')) {
    const npc = data.npcs.find((n) => String(n.id) === btn.dataset.npcDelete);
    btn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Supprimer le PNJ',
        message: `Supprimer « ${npc.name} » ?`,
        confirmLabel: 'Supprimer',
        danger: true
      });
      if (!ok) return;
      try {
        await api.deleteNpc(npc.id);
        toast('PNJ supprimé.');
        rerender();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  for (const btn of container.querySelectorAll('[data-quest-edit]')) {
    const quest = data.quests.find((q) => String(q.id) === btn.dataset.questEdit);
    btn.addEventListener('click', () => openQuestForm(ctx, quest));
  }
  for (const btn of container.querySelectorAll('[data-quest-delete]')) {
    const quest = data.quests.find((q) => String(q.id) === btn.dataset.questDelete);
    btn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Supprimer la quête',
        message: `Supprimer « ${quest.title} » ?`,
        confirmLabel: 'Supprimer',
        danger: true
      });
      if (!ok) return;
      try {
        await api.deleteQuest(quest.id);
        toast('Quête supprimée.');
        rerender();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }
  for (const btn of container.querySelectorAll('[data-quest-status]')) {
    btn.addEventListener('click', async () => {
      try {
        await api.updateQuest(btn.dataset.id, { status: btn.dataset.questStatus });
        rerender();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  for (const btn of container.querySelectorAll('[data-note-edit]')) {
    const note = data.notes.find((n) => String(n.id) === btn.dataset.noteEdit);
    btn.addEventListener('click', () => openNoteForm(ctx, note));
  }
  for (const btn of container.querySelectorAll('[data-note-delete]')) {
    const note = data.notes.find((n) => String(n.id) === btn.dataset.noteDelete);
    btn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Supprimer la note',
        message: `Supprimer « ${note.title} » ?`,
        confirmLabel: 'Supprimer',
        danger: true
      });
      if (!ok) return;
      try {
        await api.deleteNote(note.id);
        toast('Note supprimée.');
        rerender();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }
}

/* ------------------------------------------------------------------ Forms */

const footer = (saveLabel, isEdit = false) => `
  ${isEdit ? '<button class="btn btn-danger" data-act="delete" type="button">Supprimer</button>' : ''}
  <div class="spacer"></div>
  <button class="btn btn-ghost" data-act="cancel" type="button">Annuler</button>
  <button class="btn btn-primary" data-act="save" type="button">${saveLabel}</button>`;

function wireForm(modal, close, formId, onSave, { deleteLabel, onDelete } = {}) {
  const form = modal.querySelector(`#${formId}`);
  modal.querySelector('[data-act="cancel"]').addEventListener('click', close);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onSave(form);
  });
  modal.querySelector('[data-act="save"]').addEventListener('click', () => {
    if (!form.reportValidity()) return;
    onSave(form);
  });
  if (onDelete) {
    modal.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
      close();
      const ok = await confirmDialog({
        title: deleteLabel,
        message: 'Cette action est définitive.',
        confirmLabel: 'Supprimer',
        danger: true
      });
      if (ok) onDelete();
    });
  }
}

function openSceneForm(ctx, scene = null, orderCount = 0) {
  const isEdit = Boolean(scene?.id);
  const s = scene || { status: 'planned', order_index: orderCount, title: '', summary: '', content: '', location: '' };

  openModal({
    title: isEdit ? 'Modifier la scène' : 'Nouvelle scène',
    subtitle: 'Étape de la trame de votre aventure',
    wide: true,
    body: `
      <form id="scene-form">
        <div class="form-grid">
          <div class="field span-2">
            <label for="s-title">Titre *</label>
            <input id="s-title" name="title" required value="${escapeAttr(s.title || '')}" placeholder="Ex. Les catacombes scellées" />
          </div>
          <div class="field">
            <label for="s-status">Statut</label>
            <select id="s-status" name="status">
              ${Object.entries(SCENE_STATUS).map(([key, value]) => `<option value="${key}" ${s.status === key ? 'selected' : ''}>${value.label}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="s-location">Lieu</label>
            <input id="s-location" name="location" value="${escapeAttr(s.location || '')}" placeholder="Ex. Catacombes" />
          </div>
          <div class="field">
            <label for="s-order">Position dans la trame</label>
            <input id="s-order" type="number" name="order_index" value="${escapeAttr(s.order_index ?? orderCount)}" min="0" />
          </div>
          <div class="field span-2">
            <label for="s-summary">Résumé (visible dans la timeline)</label>
            <textarea id="s-summary" name="summary" rows="2" placeholder="Ce qui se joue dans cette scène…">${escapeHtml(s.summary || '')}</textarea>
          </div>
          <div class="field span-2">
            <label for="s-content">Contenu détaillé / notes de préparation</label>
            <textarea id="s-content" name="content" rows="9" placeholder="Description, rencontres, indices, choix des joueurs…">${escapeHtml(s.content || '')}</textarea>
          </div>
        </div>
      </form>`,
    footer: footer(isEdit ? 'Enregistrer' : 'Créer la scène', isEdit),
    onMount: ({ modal, close }) => {
      wireForm(
        modal,
        close,
        'scene-form',
        async (form) => {
          const data = readForm(form);
          const payload = {
            title: data.title.trim(),
            status: data.status,
            location: data.location,
            order_index: Number(data.order_index || 0),
            summary: data.summary,
            content: data.content
          };
          try {
            if (isEdit) await ctx.api.updateScene(scene.id, payload);
            else await ctx.api.createScene(ctx.state.campaignId, payload);
            close();
            toast(isEdit ? 'Scène mise à jour.' : 'Scène créée.');
            ctx.navigate('adventure/trame');
          } catch (err) {
            toast(err.message, 'error');
          }
        },
        {
          deleteLabel: 'Supprimer la scène',
          onDelete: async () => {
            try {
              await ctx.api.deleteScene(scene.id);
              toast('Scène supprimée.');
              ctx.navigate('adventure/trame');
            } catch (err) {
              toast(err.message, 'error');
            }
          }
        }
      );
    }
  });
}

function openNpcForm(ctx, npc = null) {
  const isEdit = Boolean(npc?.id);
  const n = npc || { name: '', role: '', attitude: 'neutre', location: '', description: '', secret: '' };

  openModal({
    title: isEdit ? 'Modifier le PNJ' : 'Nouveau PNJ',
    subtitle: 'Personnage non-joueur et secrets du MJ',
    wide: true,
    body: `
      <form id="npc-form">
        <div class="form-grid">
          <div class="field"><label for="n-name">Nom *</label><input id="n-name" name="name" required value="${escapeAttr(n.name || '')}" placeholder="Ex. Aldric Vane" /></div>
          <div class="field"><label for="n-role">Rôle / fonction</label><input id="n-role" name="role" value="${escapeAttr(n.role || '')}" placeholder="Bourgmestre" /></div>
          <div class="field">
            <label for="n-attitude">Attitude</label>
            <select id="n-attitude" name="attitude">
              ${Object.entries(ATTITUDES).map(([key, value]) => `<option value="${key}" ${n.attitude === key ? 'selected' : ''}>${value.label}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label for="n-location">Lieu</label><input id="n-location" name="location" value="${escapeAttr(n.location || '')}" placeholder="Manoir du bourgmestre" /></div>
          <div class="field span-2"><label for="n-description">Description</label><textarea id="n-description" name="description" rows="3" placeholder="Apparence, personnalité, ce que voient les joueurs…">${escapeHtml(n.description || '')}</textarea></div>
          <div class="field span-2"><label for="n-secret">Secret du MJ</label><textarea id="n-secret" name="secret" rows="3" placeholder="Ce que les joueurs ignorent…">${escapeHtml(n.secret || '')}</textarea></div>
        </div>
      </form>`,
    footer: footer(isEdit ? 'Enregistrer' : 'Créer le PNJ', isEdit),
    onMount: ({ modal, close }) => {
      wireForm(
        modal,
        close,
        'npc-form',
        async (form) => {
          const data = readForm(form);
          const payload = {
            name: data.name.trim(),
            role: data.role,
            attitude: data.attitude,
            location: data.location,
            description: data.description,
            secret: data.secret
          };
          try {
            if (isEdit) await ctx.api.updateNpc(npc.id, payload);
            else await ctx.api.createNpc(ctx.state.campaignId, payload);
            close();
            toast(isEdit ? 'PNJ mis à jour.' : 'PNJ créé.');
            ctx.navigate('adventure/pnj');
          } catch (err) {
            toast(err.message, 'error');
          }
        },
        {
          deleteLabel: 'Supprimer le PNJ',
          onDelete: async () => {
            try {
              await ctx.api.deleteNpc(npc.id);
              toast('PNJ supprimé.');
              ctx.navigate('adventure/pnj');
            } catch (err) {
              toast(err.message, 'error');
            }
          }
        }
      );
    }
  });
}

function openQuestForm(ctx, quest = null) {
  const isEdit = Boolean(quest?.id);
  const q = quest || { title: '', status: 'open', description: '', reward: '', notes: '' };

  openModal({
    title: isEdit ? 'Modifier la quête' : 'Nouvelle quête',
    subtitle: 'Objectif et avancement',
    wide: true,
    body: `
      <form id="quest-form">
        <div class="form-grid">
          <div class="field span-2"><label for="q-title">Titre *</label><input id="q-title" name="title" required value="${escapeAttr(q.title || '')}" placeholder="Ex. Retrouver le bourgmestre" /></div>
          <div class="field">
            <label for="q-status">Statut</label>
            <select id="q-status" name="status">
              ${Object.entries(QUEST_STATUS).map(([key, value]) => `<option value="${key}" ${q.status === key ? 'selected' : ''}>${value.label}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label for="q-reward">Récompense</label><input id="q-reward" name="reward" value="${escapeAttr(q.reward || '')}" placeholder="200 po, faveur…" /></div>
          <div class="field span-2"><label for="q-description">Description</label><textarea id="q-description" name="description" rows="3" placeholder="Ce que les joueurs savent de la quête…">${escapeHtml(q.description || '')}</textarea></div>
          <div class="field span-2"><label for="q-notes">Notes du MJ</label><textarea id="q-notes" name="notes" rows="3" placeholder="Pistes, complications, conséquences…">${escapeHtml(q.notes || '')}</textarea></div>
        </div>
      </form>`,
    footer: footer(isEdit ? 'Enregistrer' : 'Créer la quête', isEdit),
    onMount: ({ modal, close }) => {
      wireForm(
        modal,
        close,
        'quest-form',
        async (form) => {
          const data = readForm(form);
          const payload = {
            title: data.title.trim(),
            status: data.status,
            reward: data.reward,
            description: data.description,
            notes: data.notes
          };
          try {
            if (isEdit) await ctx.api.updateQuest(quest.id, payload);
            else await ctx.api.createQuest(ctx.state.campaignId, payload);
            close();
            toast(isEdit ? 'Quête mise à jour.' : 'Quête créée.');
            ctx.navigate('adventure/quetes');
          } catch (err) {
            toast(err.message, 'error');
          }
        },
        {
          deleteLabel: 'Supprimer la quête',
          onDelete: async () => {
            try {
              await ctx.api.deleteQuest(quest.id);
              toast('Quête supprimée.');
              ctx.navigate('adventure/quetes');
            } catch (err) {
              toast(err.message, 'error');
            }
          }
        }
      );
    }
  });
}

function openNoteForm(ctx, note = null) {
  const isEdit = Boolean(note?.id);
  const today = new Date().toISOString().slice(0, 10);
  const n = note || { title: '', content: '', session_date: today };

  openModal({
    title: isEdit ? 'Modifier la note' : 'Nouvelle note de session',
    subtitle: 'Journal de campagne',
    wide: true,
    body: `
      <form id="note-form">
        <div class="form-grid">
          <div class="field span-2"><label for="no-title">Titre *</label><input id="no-title" name="title" required value="${escapeAttr(n.title || '')}" placeholder="Ex. Session 2 — Les portes closes" /></div>
          <div class="field"><label for="no-date">Date de session</label><input id="no-date" type="date" name="session_date" value="${escapeAttr(n.session_date || '')}" /></div>
          <div class="field span-2"><label for="no-content">Compte rendu</label><textarea id="no-content" name="content" rows="12" placeholder="Ce qui s'est passé, décisions, conséquences, prochaines étapes…">${escapeHtml(n.content || '')}</textarea></div>
        </div>
      </form>`,
    footer: footer(isEdit ? 'Enregistrer' : 'Créer la note', isEdit),
    onMount: ({ modal, close }) => {
      wireForm(
        modal,
        close,
        'note-form',
        async (form) => {
          const data = readForm(form);
          const payload = {
            title: data.title.trim(),
            session_date: data.session_date,
            content: data.content
          };
          try {
            if (isEdit) await ctx.api.updateNote(note.id, payload);
            else await ctx.api.createNote(ctx.state.campaignId, payload);
            close();
            toast(isEdit ? 'Note mise à jour.' : 'Note créée.');
            ctx.navigate('adventure/notes');
          } catch (err) {
            toast(err.message, 'error');
          }
        },
        {
          deleteLabel: 'Supprimer la note',
          onDelete: async () => {
            try {
              await ctx.api.deleteNote(note.id);
              toast('Note supprimée.');
              ctx.navigate('adventure/notes');
            } catch (err) {
              toast(err.message, 'error');
            }
          }
        }
      );
    }
  });
}
