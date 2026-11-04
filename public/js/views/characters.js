import {
  escapeHtml,
  initials,
  abilityMod,
  fmtMod,
  proficiencyBonus,
  hpBar,
  hpPercent,
  toast
} from '../utils.js';
import { ABILITIES, SKILLS, SPELL_LEVEL_LABEL } from '../labels.js';
import { openCharacterForm } from './character-form.js';

export async function render(ctx, params = []) {
  if (params[0]) return renderDetail(ctx, params[0]);
  return renderList(ctx);
}

/* ------------------------------------------------------------------- List */

async function renderList(ctx) {
  const { api, state } = ctx;
  const characters = await api.characters(state.campaignId);

  ctx.setHeader({
    title: 'Personnages',
    subtitle: `${characters.length} fiche${characters.length > 1 ? 's' : ''} · ${state.campaign?.title || ''}`,
    actions: `<button class="btn btn-primary" data-act="new">＋ Nouveau personnage</button>`
  });

  if (!characters.length) {
    ctx.container.innerHTML = `
      <div class="panel"><div class="empty">
        <div class="empty-icon">♟</div>
        <div class="empty-title">Aucun personnage pour l'instant</div>
        <p class="muted">Créez la fiche de votre premier joueur pour suivre ses capacités et ses points de vie.</p>
        <button class="btn btn-primary" data-act="new">Créer un personnage</button>
      </div></div>`;
    ctx.container.querySelectorAll('[data-act="new"]').forEach((b) =>
      b.addEventListener('click', () => openCharacterForm(ctx))
    );
    return;
  }

  ctx.container.innerHTML = `
    <div class="char-grid">
      ${characters
        .map((c) => {
          const dexMod = abilityMod(c.dex);
          const init = dexMod + Number(c.initiative_bonus || 0);
          const pb = proficiencyBonus(c.level);
          return `
          <article class="char-card" data-char="${c.id}" style="--char-color:${escapeHtml(c.color || '#d9b25e')}">
            <div class="char-card-head">
              <div class="avatar" style="background:${escapeHtml(c.color || '#d9b25e')}">${escapeHtml(initials(c.name))}</div>
              <div>
                <h3>${escapeHtml(c.name)}</h3>
                <p>${escapeHtml(c.race || '—')} · ${escapeHtml(c.class || '—')} ${c.level}${c.subclass ? ` · ${escapeHtml(c.subclass)}` : ''}</p>
              </div>
            </div>
            <div class="char-badges">
              <span class="pill gold">Niv. ${c.level}</span>
              <span class="pill">Maîtrise ${fmtMod(pb)}</span>
              ${c.player_name ? `<span class="pill purple">${escapeHtml(c.player_name)}</span>` : ''}
            </div>
            <div class="char-stats">
              <div class="char-stat"><b>${c.armor_class}</b><span>CA</span></div>
              <div class="char-stat"><b>${c.current_hp}</b><span>PV</span></div>
              <div class="char-stat"><b>${fmtMod(init)}</b><span>Init.</span></div>
            </div>
            <div class="char-card-foot">
              ${hpBar(c.current_hp, c.max_hp)}
              <span class="small muted nowrap">${c.current_hp}/${c.max_hp} PV</span>
            </div>
          </article>`;
        })
        .join('')}
    </div>`;

  ctx.container.querySelector('[data-act="new"]')?.addEventListener('click', () => openCharacterForm(ctx));
  ctx.actionsEl.querySelector('[data-act="new"]')?.addEventListener('click', () => openCharacterForm(ctx));
  ctx.container.querySelectorAll('[data-char]').forEach((card) => {
    card.addEventListener('click', () => ctx.navigate(`characters/${card.dataset.char}`));
  });
}

/* ----------------------------------------------------------------- Detail */

async function renderDetail(ctx, id) {
  const { api } = ctx;
  const c = await api.character(id);
  const pb = proficiencyBonus(c.level);
  const dexMod = abilityMod(c.dex);
  const initiative = dexMod + Number(c.initiative_bonus || 0);

  const perception = SKILLS.find((s) => s.key === 'perception');
  const perceptionBonus = skillTotal(c, perception, pb);
  const passivePerception = 10 + perceptionBonus;

  ctx.setHeader({
    title: c.name,
    subtitle: `${c.race || ''}${c.race && c.class ? ' · ' : ''}${c.class || ''} ${c.level}${c.subclass ? ` · ${c.subclass}` : ''}`,
    actions: `
      <button class="btn btn-ghost" data-act="back">← Retour</button>
      <button class="btn btn-ghost" data-act="print">🖨 Imprimer</button>
      <button class="btn btn-primary" data-act="edit">✎ Modifier</button>`
  });

  const conditions = (c.conditions || [])
    .map((cond) => `<span class="pill red">${escapeHtml(cond)}</span>`)
    .join('');

  ctx.container.innerHTML = `
    <section class="sheet-head">
      <div class="avatar" style="background:${escapeHtml(c.color || '#d9b25e')}">${escapeHtml(initials(c.name))}</div>
      <div class="sheet-id">
        <div class="row wrap gap-sm">
          <h2>${escapeHtml(c.name)}</h2>
          <span class="pill gold">Niveau ${c.level}</span>
        </div>
        <div class="sub">${[c.race, c.class, c.subclass, c.background, c.alignment].filter(Boolean).map(escapeHtml).join(' · ') || 'Fiche de personnage'}</div>
        <div class="sheet-badges">
          ${c.player_name ? `<span class="pill purple">Joueur : ${escapeHtml(c.player_name)}</span>` : ''}
          <span class="pill">XP ${c.xp}</span>
          <span class="pill">Maîtrise ${fmtMod(pb)}</span>
          ${conditions}
        </div>
      </div>
    </section>

    <section class="abilities-row">
      ${ABILITIES.map((a) => {
        const mod = abilityMod(c[a.key]);
        return `
        <div class="ability-box">
          <div class="name">${a.short}</div>
          <div class="score">${c[a.key]}</div>
          <div class="mod">${fmtMod(mod)}</div>
        </div>`;
      }).join('')}
    </section>

    <section class="combat-strip">
      <div class="combat-box"><div class="label">Classe d'armure</div><div class="val">${c.armor_class}</div><div class="sub">Défense</div></div>
      <div class="combat-box"><div class="label">Initiative</div><div class="val">${fmtMod(initiative)}</div><div class="sub">DEX ${fmtMod(dexMod)}</div></div>
      <div class="combat-box"><div class="label">Vitesse</div><div class="val">${c.speed}</div><div class="sub">mètres</div></div>
      <div class="combat-box"><div class="label">Perception passive</div><div class="val">${passivePerception}</div><div class="sub">SAG ${fmtMod(abilityMod(c.wis))}</div></div>
    </section>

    <section class="hp-panel mb-2">
      <div class="row between wrap">
        <div>
          <div class="label tiny muted" style="text-transform:uppercase;letter-spacing:.12em">Points de vie</div>
          <div class="hp-big"><span class="cur">${c.current_hp}</span> <span class="max">/ ${c.max_hp}</span>${c.temp_hp ? ` <span class="pill blue">+${c.temp_hp} temp.</span>` : ''}</div>
        </div>
        <div class="row wrap gap-sm">
          <span class="pill">Dés de vie ${c.hit_dice_used}/${escapeHtml(c.hit_dice_max || '—')}</span>
          <div class="death-saves">
            <div class="death-track success">
              <span class="tiny muted">Réussites</span>
              ${[0, 1, 2].map((i) => `<span class="pip ${i < (c.death_saves?.successes || 0) ? 'filled' : ''}"></span>`).join('')}
            </div>
            <div class="death-track fail">
              <span class="tiny muted">Échecs</span>
              ${[0, 1, 2].map((i) => `<span class="pip ${i < (c.death_saves?.failures || 0) ? 'filled' : ''}"></span>`).join('')}
            </div>
          </div>
        </div>
      </div>
      ${hpBar(c.current_hp, c.max_hp, true)}
      <div class="hp-controls">
        <button class="btn btn-ghost btn-sm" data-hp="-1" title="Retirer 1 PV">−1</button>
        <input id="hp-set" type="number" value="${c.current_hp}" min="0" max="${c.max_hp}" aria-label="PV actuels" />
        <button class="btn btn-ghost btn-sm" data-hp="1" title="Ajouter 1 PV">+1</button>
        <button class="btn btn-sm" data-hp="set">Appliquer</button>
      </div>
    </section>

    <div class="sheet-columns">
      <div>
        <section class="panel sheet-section">
          <div class="panel-head"><div class="panel-title"><span class="dot">◈</span> Jets de sauvegarde</div></div>
          <div class="panel-body tight">
            ${ABILITIES.map((a) => {
              const proficient = (c.saving_throw_profs || []).includes(a.key);
              const total = abilityMod(c[a.key]) + (proficient ? pb : 0);
              return `
              <div class="stat-line">
                <span class="skill-name"><span class="prof ${proficient ? 'on' : ''}"></span>${escapeHtml(a.name)}<span class="skill-ability">${a.short}</span></span>
                <span class="v">${fmtMod(total)}</span>
              </div>`;
            }).join('')}
          </div>
        </section>

        <section class="panel sheet-section">
          <div class="panel-head"><div class="panel-title"><span class="dot">◈</span> Compétences</div></div>
          <div class="panel-body tight">
            ${SKILLS.map((skill) => {
              const prof = c.skill_profs?.[skill.key];
              const total = skillTotal(c, skill, pb);
              const ability = ABILITIES.find((a) => a.key === skill.ability);
              return `
              <div class="stat-line">
                <span class="skill-name"><span class="prof ${prof === 'expertise' ? 'expertise' : prof === 'proficient' ? 'on' : ''}"></span>${escapeHtml(skill.name)}<span class="skill-ability">${ability?.short || ''}</span></span>
                <span class="v">${fmtMod(total)}</span>
              </div>`;
            }).join('')}
          </div>
        </section>

        <section class="panel sheet-section">
          <div class="panel-head"><div class="panel-title"><span class="dot">⚔</span> Attaques</div></div>
          <div class="panel-body">
            ${renderAttacks(c, pb)}
          </div>
        </section>

        <section class="panel sheet-section">
          <div class="panel-head"><div class="panel-title"><span class="dot">🎒</span> Équipement</div></div>
          <div class="panel-body">${renderEquipment(c)}</div>
        </section>
      </div>

      <div>
        <section class="panel sheet-section">
          <div class="panel-head"><div class="panel-title"><span class="dot">✦</span> Capacités &amp; traits</div></div>
          <div class="panel-body">${renderFeatures(c)}</div>
        </section>

        ${renderSpellsPanel(c, pb)}

        <section class="panel sheet-section">
          <div class="panel-head"><div class="panel-title"><span class="dot">❖</span> Personnalité</div></div>
          <div class="panel-body">${renderPersonality(c)}</div>
        </section>

        ${c.notes ? `
        <section class="panel sheet-section">
          <div class="panel-head"><div class="panel-title"><span class="dot">✎</span> Notes du MJ</div></div>
          <div class="panel-body"><div class="prose">${escapeHtml(c.notes)}</div></div>
        </section>` : ''}
      </div>
    </div>`;

  ctx.actionsEl.querySelector('[data-act="back"]').addEventListener('click', () => ctx.navigate('characters'));
  ctx.actionsEl.querySelector('[data-act="edit"]').addEventListener('click', () => openCharacterForm(ctx, c));
  ctx.actionsEl.querySelector('[data-act="print"]').addEventListener('click', () => window.print());

  const patchHp = async (value) => {
    const next = Math.max(0, Math.min(Number(c.max_hp), Number(value) || 0));
    try {
      await api.updateCharacter(c.id, { current_hp: next });
      ctx.navigate(`characters/${c.id}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const hpInput = ctx.container.querySelector('#hp-set');
  ctx.container.querySelectorAll('[data-hp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.hp;
      if (act === 'set') patchHp(hpInput.value);
      else patchHp(Number(hpInput.value) + Number(act));
    });
  });

  const slots = c.spell_slots || {};
  ctx.container.querySelectorAll('[data-slot]').forEach((box) => {
    box.addEventListener('click', async () => {
      const level = box.dataset.slot;
      const index = Number(box.dataset.index);
      const current = Number(slots[level]?.used || 0);
      const used = index < current ? index : index + 1;
      const updated = { ...slots, [level]: { ...slots[level], used } };
      try {
        await api.updateCharacter(c.id, { spell_slots: updated });
        ctx.navigate(`characters/${c.id}`);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}

/* ---------------------------------------------------------------- Helpers */

function skillTotal(character, skill, pb) {
  if (!skill) return 0;
  const mod = abilityMod(character[skill.ability]);
  const prof = character.skill_profs?.[skill.key];
  return mod + (prof === 'proficient' ? pb : prof === 'expertise' ? pb * 2 : 0);
}

function renderAttacks(c, pb) {
  const attacks = c.attacks || [];
  if (!attacks.length) return '<p class="muted small" style="margin:0">Aucune attaque enregistrée.</p>';
  return attacks
    .map((a) => {
      const mod = abilityMod(c[a.ability || 'str']);
      const bonus = mod + (a.proficient !== false ? pb : 0);
      const ability = ABILITIES.find((x) => x.key === (a.ability || 'str'));
      return `
        <div class="feature">
          <div class="feature-head">
            <strong>${escapeHtml(a.name || 'Attaque')}</strong>
            <span class="uses">${fmtMod(bonus)} au toucher${ability ? ` · ${ability.short}` : ''}</span>
          </div>
          <p>${escapeHtml([a.damage, a.damage_type].filter(Boolean).join(' '))}${a.notes ? ` — ${escapeHtml(a.notes)}` : ''}</p>
        </div>`;
    })
    .join('');
}

function renderFeatures(c) {
  const features = c.features || [];
  if (!features.length) return '<p class="muted small" style="margin:0">Aucune capacité enregistrée.</p>';
  return features
    .map(
      (f) => `
      <div class="feature">
        <div class="feature-head">
          <strong>${escapeHtml(f.name || 'Capacité')}</strong>
          ${f.uses ? `<span class="uses">${escapeHtml(f.uses)}</span>` : ''}
        </div>
        ${f.source ? `<div class="src">${escapeHtml(f.source)}</div>` : ''}
        ${f.description ? `<p>${escapeHtml(f.description)}</p>` : ''}
      </div>`
    )
    .join('');
}

function renderSpellsPanel(c, pb) {
  const spells = c.spells || [];
  const slots = c.spell_slots || {};
  const slotLevels = Object.keys(slots)
    .map(Number)
    .filter((lvl) => lvl > 0 && Number(slots[lvl]?.max) > 0)
    .sort((a, b) => a - b);

  if (!spells.length && !slotLevels.length) return '';

  const abilityKey = c.spellcasting_ability;
  const ability = ABILITIES.find((a) => a.key === abilityKey);
  const spellMod = abilityKey ? abilityMod(c[abilityKey]) : 0;
  const dc = 8 + pb + spellMod;
  const atk = pb + spellMod;

  const groups = {};
  for (const spell of spells) {
    const level = Number(spell.level || 0);
    (groups[level] = groups[level] || []).push(spell);
  }
  const levels = Object.keys(groups)
    .map(Number)
    .sort((a, b) => a - b);

  const spellHtml = levels
    .map((level) => {
      const list = groups[level]
        .map(
          (s) => `
        <div class="spell">
          <div class="spell-head">
            <strong>${escapeHtml(s.name)}</strong>
            <span class="meta">${escapeHtml([s.school, s.casting_time, s.range].filter(Boolean).join(' · '))}</span>
          </div>
          ${s.description ? `<p>${escapeHtml(s.description)}</p>` : ''}
          <div class="spell-tags">
            ${s.prepared === false ? '<span class="pill">Non préparé</span>' : ''}
            ${s.concentration ? '<span class="pill blue">Concentration</span>' : ''}
            ${s.ritual ? '<span class="pill purple">Rituel</span>' : ''}
            ${s.duration ? `<span class="pill">${escapeHtml(s.duration)}</span>` : ''}
            ${s.components ? `<span class="pill">${escapeHtml(s.components)}</span>` : ''}
          </div>
        </div>`
        )
        .join('');
      return `
        <div class="spell-group">
          <div class="spell-group-head"><span>${SPELL_LEVEL_LABEL[level] || `Niveau ${level}`}</span><span>${list ? '' : ''}</span></div>
          ${list}
        </div>`;
    })
    .join('');

  const slotsHtml = slotLevels.length
    ? `<div class="slot-row mb-2">${slotLevels
        .map((level) => {
          const slot = slots[level] || slots[String(level)];
          const max = Number(slot.max || 0);
          const used = Number(slot.used || 0);
          return `
          <div class="slot">
            <b>Niv. ${level}</b>
            <div class="boxes">${Array.from({ length: max }, (_, i) => `<span class="box ${i < used ? 'filled' : ''}" data-slot="${level}" data-index="${i}" title="Cliquer pour cocher / décocher"></span>`).join('')}</div>
            <div class="nums">${used}/${max}</div>
          </div>`;
        })
        .join('')}</div>`
    : '';

  return `
    <section class="panel sheet-section">
      <div class="panel-head">
        <div class="panel-title"><span class="dot">✨</span> Sorts</div>
        ${ability ? `<span class="pill">DD ${dc} · Attaque ${fmtMod(atk)} (${ability.short})</span>` : ''}
      </div>
      <div class="panel-body">
        ${slotsHtml}
        ${spellHtml || '<p class="muted small" style="margin:0">Aucun sort enregistré.</p>'}
      </div>
    </section>`;
}

function renderEquipment(c) {
  const equipment = c.equipment || [];
  const totalWeight = equipment.reduce(
    (sum, item) => sum + Number(item.weight || 0) * Number(item.qty || 1),
    0
  );
  const cur = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...(c.currencies || {}) };

  return `
    ${equipment.length
      ? `<table class="inventory">
          <thead><tr><th>Objet</th><th class="qty">Qté</th><th class="weight">Poids</th><th>Notes</th></tr></thead>
          <tbody>
            ${equipment
              .map(
                (item) => `
              <tr>
                <td>${escapeHtml(item.name || '—')}</td>
                <td class="qty">${Number(item.qty || 1)}</td>
                <td class="weight">${Number(item.weight || 0) ? `${Number(item.weight)} kg` : '—'}</td>
                <td class="muted small">${escapeHtml(item.notes || '')}</td>
              </tr>`
              )
              .join('')}
          </tbody>
          <tfoot><tr><td colspan="2" class="small muted">Poids total</td><td class="weight strong">${totalWeight.toFixed(1)} kg</td><td></td></tr></tfoot>
        </table>`
      : '<p class="muted small" style="margin:0 0 10px">Aucun objet enregistré.</p>'}
    <div class="divider"></div>
    <div class="currency">
      ${['pp', 'gp', 'ep', 'sp', 'cp'].map((coin) => `<span class="coin"><span class="c ${coin}"></span><b>${cur[coin] ?? 0}</b> ${coin.toUpperCase()}</span>`).join('')}
    </div>`;
}

function renderPersonality(c) {
  const blocks = [
    ['Apparence', c.appearance],
    ['Personnalité', c.personality],
    ['Idéaux', c.ideals],
    ['Liens', c.bonds],
    ['Défauts', c.flaws],
    ['Historique', c.backstory]
  ].filter(([, value]) => value && String(value).trim());

  if (!blocks.length) return '<p class="muted small" style="margin:0">Aucune information de personnalité.</p>';

  return blocks
    .map(
      ([label, value]) => `
      <div class="mb-2">
        <div class="tiny muted" style="text-transform:uppercase;letter-spacing:.12em;margin-bottom:3px">${label}</div>
        <div class="prose">${escapeHtml(value)}</div>
      </div>`
    )
    .join('');
}
