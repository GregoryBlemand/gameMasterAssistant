import {
  escapeHtml,
  initials,
  hpBar,
  formatDate
} from '../utils.js';
import { SCENE_STATUS, QUEST_STATUS, CAMPAIGN_STATUS } from '../labels.js';

function pill(statusMap, key) {
  const value = statusMap[key];
  if (!value) return '';
  return `<span class="pill ${value.css}">${value.label}</span>`;
}

export async function render(ctx) {
  const { state, api } = ctx;
  const data = await api.overview(state.campaignId);
  const { campaign, counts, characters, currentScene, activeQuests, lastNote } = data;

  ctx.setHeader({
    title: 'Tableau de bord',
    subtitle: campaign.title,
    actions: `
      <button class="btn btn-ghost" data-act="characters">♟ Personnages</button>
      <button class="btn btn-primary" data-act="adventure">Ouvrir la trame</button>`
  });

  const partyHtml = characters.length
    ? characters
        .map(
          (c) => `
        <div class="party-chip" data-char="${c.id}">
          <div class="avatar" style="background:${escapeHtml(c.color || '#d9b25e')}">${escapeHtml(initials(c.name))}</div>
          <div class="who">
            <strong>${escapeHtml(c.name)}</strong>
            <span>${escapeHtml(c.race || '')} · ${escapeHtml(c.class || '')} ${c.level}${c.player_name ? ` · ${escapeHtml(c.player_name)}` : ''}</span>
          </div>
          <div class="hp-mini">
            <div class="hp-mini-top"><span>PV</span><span>${c.current_hp}/${c.max_hp}</span></div>
            ${hpBar(c.current_hp, c.max_hp)}
          </div>
        </div>`
        )
        .join('')
    : `<div class="empty" style="padding:24px"><div class="empty-icon">♟</div><div class="empty-title">Aucun personnage</div><p class="muted">Ajoutez les fiches de vos joueurs.</p></div>`;

  const questsHtml = activeQuests.length
    ? activeQuests
        .slice(0, 6)
        .map(
          (q) => `
        <div class="quest-mini">
          <span class="q-dot" style="background:${q.status === 'active' ? 'var(--gold)' : 'var(--blue)'}"></span>
          <div>
            <strong>${escapeHtml(q.title)}</strong>
            ${q.description ? `<p>${escapeHtml(q.description)}</p>` : ''}
          </div>
          ${pill(QUEST_STATUS, q.status)}
        </div>`
        )
        .join('')
    : `<div class="empty" style="padding:24px"><div class="empty-icon">✦</div><div class="empty-title">Aucune quête active</div></div>`;

  const sceneHtml = currentScene
    ? `
      <div class="current-scene">
        <div class="row wrap gap-sm mb-1">
          ${pill(SCENE_STATUS, currentScene.status)}
          ${currentScene.location ? `<span class="pill">📍 ${escapeHtml(currentScene.location)}</span>` : ''}
        </div>
        <h3>${escapeHtml(currentScene.title)}</h3>
        <p class="soft small">${escapeHtml(currentScene.summary || '')}</p>
        ${currentScene.content ? `<p class="muted small" style="margin-top:8px">${escapeHtml(currentScene.content.slice(0, 260))}${currentScene.content.length > 260 ? '…' : ''}</p>` : ''}
        <button class="btn btn-ghost btn-sm mt-1" data-act="open-scene">Voir la scène →</button>
      </div>`
    : `<div class="empty" style="padding:24px"><div class="empty-icon">🗺</div><div class="empty-title">Aucune scène en cours</div><p class="muted">Construisez la trame de votre aventure.</p></div>`;

  const noteHtml = lastNote
    ? `
      <div class="small muted mb-1">${lastNote.session_date ? escapeHtml(formatDate(lastNote.session_date)) : 'Dernière note'}</div>
      <h3 style="font-size:18px;margin-bottom:8px">${escapeHtml(lastNote.title)}</h3>
      <div class="note-preview">${escapeHtml(lastNote.content || '')}</div>`
    : `<div class="empty" style="padding:24px"><div class="empty-icon">✎</div><div class="empty-title">Aucune note de session</div><p class="muted">Consignez le récit de vos parties.</p></div>`;

  ctx.container.innerHTML = `
    <section class="hero">
      <div class="hero-eyebrow">Aventure en cours</div>
      <h2 class="hero-title">${escapeHtml(campaign.title)}</h2>
      <p class="hero-desc">${escapeHtml(campaign.description || 'Aucune description pour le moment.')}</p>
      <div class="hero-meta">
        ${pill(CAMPAIGN_STATUS, campaign.status)}
        ${campaign.setting ? `<span class="pill">📍 ${escapeHtml(campaign.setting)}</span>` : ''}
        ${campaign.level_range ? `<span class="pill">⚔ ${escapeHtml(campaign.level_range)}</span>` : ''}
        <span class="pill">${counts.characters} joueur${counts.characters > 1 ? 's' : ''}</span>
      </div>
    </section>

    <section class="kpi-grid">
      <div class="kpi"><div class="kpi-value">${counts.characters}</div><div class="kpi-label">Personnages</div></div>
      <div class="kpi"><div class="kpi-value">${counts.npcs}</div><div class="kpi-label">PNJ</div></div>
      <div class="kpi"><div class="kpi-value">${counts.scenesDone}/${counts.scenes}</div><div class="kpi-label">Scènes jouées</div></div>
      <div class="kpi"><div class="kpi-value">${counts.questsActive}</div><div class="kpi-label">Quêtes actives</div></div>
    </section>

    <div class="dash-grid">
      <div class="grid">
        <section class="panel">
          <div class="panel-head">
            <div class="panel-title"><span class="dot">◆</span> Scène en cours</div>
            <button class="btn btn-ghost btn-sm" data-act="adventure">Toute la trame</button>
          </div>
          <div class="panel-body">${sceneHtml}</div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div class="panel-title"><span class="dot">♟</span> Le groupe</div>
            <button class="btn btn-ghost btn-sm" data-act="characters">Toutes les fiches</button>
          </div>
          <div class="panel-body"><div class="party-strip">${partyHtml}</div></div>
        </section>
      </div>

      <div class="grid">
        <section class="panel">
          <div class="panel-head">
            <div class="panel-title"><span class="dot">✦</span> Quêtes en cours</div>
            <button class="btn btn-ghost btn-sm" data-act="adventure-quests">Gérer</button>
          </div>
          <div class="panel-body tight" style="padding:14px 18px">${questsHtml}</div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div class="panel-title"><span class="dot">✎</span> Dernière session</div>
            <button class="btn btn-ghost btn-sm" data-act="adventure-notes">Journal</button>
          </div>
          <div class="panel-body">${noteHtml}</div>
        </section>
      </div>
    </div>`;

  ctx.container.querySelectorAll('[data-char]').forEach((node) => {
    node.addEventListener('click', () => ctx.navigate(`characters/${node.dataset.char}`));
  });

  const handle = (act) => {
    if (act === 'characters') ctx.navigate('characters');
    else if (act === 'adventure' || act === 'open-scene') ctx.navigate('adventure');
    else if (act === 'adventure-quests') ctx.navigate('adventure/quetes');
    else if (act === 'adventure-notes') ctx.navigate('adventure/notes');
  };

  for (const btn of ctx.container.querySelectorAll('[data-act]')) {
    btn.addEventListener('click', () => handle(btn.dataset.act));
  }
  for (const btn of ctx.actionsEl.querySelectorAll('[data-act]')) {
    btn.addEventListener('click', () => handle(btn.dataset.act));
  }
}
