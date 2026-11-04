import { escapeHtml, fmtMod, abilityMod } from '../utils.js';

const DICE = [4, 6, 8, 10, 12, 20, 100];

export async function render(ctx) {
  const { api, state } = ctx;
  const characters = await api.characters(state.campaignId);

  ctx.setHeader({
    title: 'Outils du MJ',
    subtitle: 'Lancer de dés et suivi d’initiative',
    actions: ''
  });

  ctx.container.innerHTML = `
    <div class="tool-grid">
      <section class="panel">
        <div class="panel-head"><div class="panel-title"><span class="dot">⚄</span> Lanceur de dés</div></div>
        <div class="panel-body">
          <div class="dice-controls">
            <label for="dice-count">Dés</label>
            <input id="dice-count" type="number" value="1" min="1" max="30" />
            <label for="dice-mod">Mod.</label>
            <input id="dice-mod" type="number" value="0" />
          </div>
          <div class="dice-pool">
            ${DICE.map((faces) => `<button class="die-btn" data-die="${faces}">d${faces}</button>`).join('')}
          </div>
          <div class="dice-result mt-2" id="dice-result">
            <div class="empty" style="padding:10px"><div class="empty-icon">🎲</div><div class="muted small">Choisissez un dé pour lancer.</div></div>
          </div>
          <div class="dice-history" id="dice-history"></div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div class="panel-title"><span class="dot">⚔</span> Initiative <span class="pill gold" id="round-pill">Round 1</span></div>
          <div class="row gap-sm">
            <button class="btn btn-ghost btn-sm" id="init-party">＋ Groupe</button>
            <button class="btn btn-primary btn-sm" id="init-next">Tour suivant →</button>
          </div>
        </div>
        <div class="panel-body">
          <div class="initiative-add">
            <input id="init-name" placeholder="Nom du combattant" />
            <input id="init-value" class="init-num" type="number" placeholder="Init." />
            <input id="init-hp" class="init-num" type="number" placeholder="PV" min="0" />
            <button class="btn btn-primary" id="init-add" title="Ajouter (initiative aléatoire si vide)">＋</button>
          </div>
          <div class="initiative-list" id="init-list"></div>
          <div class="row between mt-2">
            <button class="btn btn-ghost btn-sm" id="init-clear">Tout effacer</button>
            <span class="tiny muted">L’initiative est conservée pour cette campagne.</span>
          </div>
        </div>
      </section>
    </div>`;

  /* ------------------------------------------------------------- Dice */

  const countEl = ctx.container.querySelector('#dice-count');
  const modEl = ctx.container.querySelector('#dice-mod');
  const resultEl = ctx.container.querySelector('#dice-result');
  const historyEl = ctx.container.querySelector('#dice-history');
  const history = [];

  const drawHistory = () => {
    historyEl.innerHTML = history
      .slice(0, 12)
      .map(
        (h) =>
          `<div class="h"><span>${escapeHtml(h.formula)} <span class="muted">· ${escapeHtml(h.detail)}</span></span><b>${h.total}</b></div>`
      )
      .join('');
  };

  const roll = (faces) => {
    const count = Math.max(1, Math.min(30, Number(countEl.value) || 1));
    const mod = Number(modEl.value) || 0;
    const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * faces));
    const total = rolls.reduce((a, b) => a + b, 0) + mod;
    const formula = `${count}d${faces}${mod ? ` ${fmtMod(mod)}` : ''}`;
    const detail = count > 1 ? `[${rolls.join(', ')}]` : `[${rolls[0]}]`;

    resultEl.innerHTML = `
      <div class="dice-total">${total}</div>
      <div class="dice-formula">${escapeHtml(formula)} · ${escapeHtml(detail)}${mod ? ` · base ${rolls.reduce((a, b) => a + b, 0)}` : ''}</div>`;

    history.unshift({ total, formula, detail });
    drawHistory();
  };

  for (const btn of ctx.container.querySelectorAll('[data-die]')) {
    btn.addEventListener('click', () => roll(Number(btn.dataset.die)));
  }

  /* -------------------------------------------------------- Initiative */

  const storeKey = `gamemaster.initiative.${state.campaignId}`;
  let initState = { combatants: [], currentId: null, round: 1 };
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey) || 'null');
    if (saved && Array.isArray(saved.combatants)) initState = saved;
  } catch {
    /* ignore */
  }

  const listEl = ctx.container.querySelector('#init-list');
  const roundEl = ctx.container.querySelector('#round-pill');

  const save = () => localStorage.setItem(storeKey, JSON.stringify(initState));

  const sorted = () =>
    [...initState.combatants].sort((a, b) => b.initiative - a.initiative || a.name.localeCompare(b.name));

  const newId = () => `c${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

  const drawInit = () => {
    const rows = sorted();
    roundEl.textContent = `Round ${initState.round}`;

    if (!rows.length) {
      listEl.innerHTML = '<div class="init-empty">Aucun combattant. Ajoutez le groupe ou un adversaire.</div>';
      save();
      return;
    }

    listEl.innerHTML = rows
      .map(
        (c) => `
      <div class="init-row ${c.id === initState.currentId ? 'turn' : ''} ${c.down ? 'down' : ''}" data-id="${c.id}">
        <div class="init-val">${c.initiative}</div>
        <div class="init-name">
          <strong>${escapeHtml(c.name)}</strong>
          <span>${c.down ? 'Hors combat' : `${c.hp ?? 0} PV`}</span>
        </div>
        <div class="init-hp">
          <button class="btn btn-ghost btn-sm" data-hp-minus title="-5 PV">−5</button>
          <button class="btn btn-ghost btn-sm" data-hp-plus title="+5 PV">+5</button>
          <button class="btn btn-ghost btn-sm" data-down title="Basculer hors combat">${c.down ? '↺' : '☠'}</button>
          <button class="btn btn-ghost btn-sm" data-remove title="Retirer">×</button>
        </div>
      </div>`
      )
      .join('');

    save();
  };

  const add = (name, initiative, hp) => {
    const combatant = {
      id: newId(),
      name: name.trim() || 'Combattant',
      initiative: Number.isFinite(Number(initiative)) && initiative !== '' ? Number(initiative) : 1 + Math.floor(Math.random() * 20),
      hp: Number.isFinite(Number(hp)) && hp !== '' ? Number(hp) : 0,
      down: false
    };
    initState.combatants.push(combatant);
    if (!initState.currentId) initState.currentId = combatant.id;
    drawInit();
  };

  ctx.container.querySelector('#init-add').addEventListener('click', () => {
    const nameEl = ctx.container.querySelector('#init-name');
    const valueEl = ctx.container.querySelector('#init-value');
    const hpEl = ctx.container.querySelector('#init-hp');
    if (!nameEl.value.trim()) {
      nameEl.focus();
      return;
    }
    add(nameEl.value, valueEl.value, hpEl.value);
    nameEl.value = '';
    valueEl.value = '';
    hpEl.value = '';
    nameEl.focus();
  });

  ctx.container.querySelector('#init-name').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') ctx.container.querySelector('#init-add').click();
  });

  ctx.container.querySelector('#init-party').addEventListener('click', () => {
    for (const character of characters) {
      if (initState.combatants.some((c) => c.name === character.name)) continue;
      const init = 1 + Math.floor(Math.random() * 20) + abilityMod(character.dex) + Number(character.initiative_bonus || 0);
      add(character.name, init, character.current_hp);
    }
    if (!characters.length) {
      ctx.toast('Aucun personnage dans cette campagne.', 'error');
    }
  });

  ctx.container.querySelector('#init-next').addEventListener('click', () => {
    const rows = sorted().filter((c) => !c.down);
    if (!rows.length) return;
    const currentIndex = rows.findIndex((c) => c.id === initState.currentId);
    const nextIndex = currentIndex < 0 ? 0 : currentIndex + 1;
    if (nextIndex >= rows.length) {
      initState.round += 1;
      initState.currentId = rows[0].id;
    } else {
      initState.currentId = rows[nextIndex].id;
    }
    drawInit();
  });

  ctx.container.querySelector('#init-clear').addEventListener('click', () => {
    initState = { combatants: [], currentId: null, round: 1 };
    drawInit();
  });

  listEl.addEventListener('click', (event) => {
    const row = event.target.closest('[data-id]');
    if (!row) return;
    const combatant = initState.combatants.find((c) => c.id === row.dataset.id);
    if (!combatant) return;

    const action = event.target.closest('button')?.dataset;
    if (!action) return;

    if ('hpMinus' in action) combatant.hp = Math.max(0, Number(combatant.hp || 0) - 5);
    else if ('hpPlus' in action) combatant.hp = Number(combatant.hp || 0) + 5;
    else if ('down' in action) combatant.down = !combatant.down;
    else if ('remove' in action) {
      initState.combatants = initState.combatants.filter((c) => c.id !== combatant.id);
      if (initState.currentId === combatant.id) {
        initState.currentId = sorted().find((c) => !c.down)?.id || null;
      }
    } else return;

    drawInit();
  });

  drawInit();
}
