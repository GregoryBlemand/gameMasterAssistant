import { escapeHtml } from '../utils.js';
import { SPELL_LEVEL_LABEL } from '../labels.js';

export async function render(ctx) {
  const { api, state } = ctx;
  const abilities = await api.abilities(state.campaignId);

  const characters = new Map();
  for (const ability of abilities) {
    if (!characters.has(ability.character_id)) {
      characters.set(ability.character_id, {
        name: ability.character_name,
        color: ability.character_color
      });
    }
  }

  ctx.setHeader({
    title: 'Capacités & sorts',
    subtitle: `${abilities.length} entrée${abilities.length > 1 ? 's' : ''} · ${characters.size} personnage${characters.size > 1 ? 's' : ''}`,
    actions: `<button class="btn btn-ghost" data-act="characters">♟ Voir les fiches</button>`
  });

  const state_ = { search: '', kind: 'all', character: 'all' };

  ctx.container.innerHTML = `
    <div class="filter-bar">
      <input class="search" id="ab-search" type="search" placeholder="Rechercher une capacité, un sort, une description…" />
      <div class="segmented" id="ab-kind">
        <button data-kind="all" class="active">Tout</button>
        <button data-kind="feature">Capacités</button>
        <button data-kind="spell">Sorts</button>
      </div>
      <select id="ab-char" style="max-width:220px">
        <option value="all">Tout le groupe</option>
        ${[...characters.entries()]
          .map(([id, c]) => `<option value="${id}">${escapeHtml(c.name)}</option>`)
          .join('')}
      </select>
    </div>
    <div class="row between mb-2">
      <span class="muted small" id="ab-count"></span>
      <span class="muted tiny">Astuce : cliquez sur un nom de personnage pour ouvrir sa fiche.</span>
    </div>
    <div class="ability-grid" id="ab-list"></div>`;

  const listEl = ctx.container.querySelector('#ab-list');
  const countEl = ctx.container.querySelector('#ab-count');
  const searchEl = ctx.container.querySelector('#ab-search');
  const charEl = ctx.container.querySelector('#ab-char');

  const draw = () => {
    const term = state_.search.trim().toLowerCase();
    const filtered = abilities.filter((a) => {
      if (state_.kind !== 'all' && a.kind !== state_.kind) return false;
      if (state_.character !== 'all' && String(a.character_id) !== String(state_.character)) return false;
      if (!term) return true;
      const haystack = [a.name, a.description, a.character_name, a.school, a.source]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });

    countEl.textContent = `${filtered.length} résultat${filtered.length > 1 ? 's' : ''} sur ${abilities.length}`;

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="panel" style="grid-column:1/-1"><div class="empty">
          <div class="empty-icon">✦</div>
          <div class="empty-title">Aucune entrée trouvée</div>
          <p class="muted">Modifiez vos filtres ou ajoutez des capacités aux fiches de personnages.</p>
        </div></div>`;
      return;
    }

    listEl.innerHTML = filtered.map(card).join('');
    listEl.querySelectorAll('[data-open-char]').forEach((node) => {
      node.addEventListener('click', () => ctx.navigate(`characters/${node.dataset.openChar}`));
    });
  };

  searchEl.addEventListener('input', () => {
    state_.search = searchEl.value;
    draw();
  });

  charEl.addEventListener('change', () => {
    state_.character = charEl.value;
    draw();
  });

  for (const btn of ctx.container.querySelectorAll('#ab-kind button')) {
    btn.addEventListener('click', () => {
      state_.kind = btn.dataset.kind;
      ctx.container.querySelectorAll('#ab-kind button').forEach((b) => b.classList.toggle('active', b === btn));
      draw();
    });
  }

  ctx.actionsEl.querySelector('[data-act="characters"]')?.addEventListener('click', () => ctx.navigate('characters'));

  draw();
}

function card(ability) {
  const isSpell = ability.kind === 'spell';
  const color = ability.character_color || '#d9b25e';
  const tags = [];

  if (isSpell) {
    tags.push(`<span class="pill">${SPELL_LEVEL_LABEL[ability.spell_level] || `Niv. ${ability.spell_level}`}</span>`);
    if (ability.school) tags.push(`<span class="pill">${escapeHtml(ability.school)}</span>`);
    if (ability.casting_time) tags.push(`<span class="pill">⏱ ${escapeHtml(ability.casting_time)}</span>`);
    if (ability.range) tags.push(`<span class="pill">➶ ${escapeHtml(ability.range)}</span>`);
    if (ability.concentration) tags.push('<span class="pill blue">Concentration</span>');
    if (ability.ritual) tags.push('<span class="pill purple">Rituel</span>');
    if (ability.prepared === false) tags.push('<span class="pill">Non préparé</span>');
  } else {
    if (ability.uses) tags.push(`<span class="pill">${escapeHtml(ability.uses)}</span>`);
    if (ability.source) tags.push(`<span class="pill">${escapeHtml(ability.source)}</span>`);
  }

  return `
    <article class="ability-card ${isSpell ? 'spell-card' : ''}" style="--char-color:${escapeHtml(color)}">
      <div class="ab-head">
        <h3>${escapeHtml(ability.name)}</h3>
        <span class="kind-tag ${isSpell ? 'spell' : ''}">${isSpell ? 'Sort' : 'Capacité'}</span>
      </div>
      <div class="owner">pour <b data-open-char="${ability.character_id}" style="cursor:pointer;text-decoration:underline dotted">${escapeHtml(ability.character_name)}</b></div>
      ${ability.description ? `<p>${escapeHtml(ability.description)}</p>` : ''}
      <div class="tags">${tags.join('')}</div>
    </article>`;
}
