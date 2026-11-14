import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { HpBar } from '../components/HpBar.jsx';
import { EditButton } from '../components/EditButton.jsx';
import { InlinePanel } from '../components/InlinePanel.jsx';
import { GmNotesPanel } from '../components/GmNotesPanel.jsx';
import { PlayerNotesPanel } from '../components/PlayerNotesPanel.jsx';
import { useConfirm } from '../components/DialogProvider.jsx';
import {
  AbilitiesEditor,
  AttacksEditor,
  CombatEditor,
  EquipmentEditor,
  FeaturesEditor,
  IdentityEditor,
  PersonalityEditor,
  SavesEditor,
  SkillsEditor,
  SpellsEditor
} from './CharacterSectionEditors.jsx';
import { CharacterForm } from './CharacterForm.jsx';
import { CatsCharactersView } from './cats/CatsCharactersView.jsx';
import { CyberpunkCharactersView } from './cyberpunk/CyberpunkCharactersView.jsx';
import { PlayerSpace } from './PlayerSpace.jsx';
import { ProposeModal } from '../components/ProposeModal.jsx';
import { ABILITIES, SKILLS, SPELL_LEVEL_LABEL } from '../lib/labels.js';
import { abilityMod, fmtMod, initials, proficiencyBonus } from '../lib/utils.js';
import { useToast } from '../components/ToastProvider.jsx';

export function CharactersView({ params = [] }) {
  const { system, isGameMaster } = useApp();
  if (system?.id === 'cats') {
    if (!params[0] && !isGameMaster) return <PlayerSpace />;
    return <CatsCharactersView params={params} />;
  }
  if (system?.id === 'cyberpunk') {
    if (!params[0] && !isGameMaster) return <PlayerSpace />;
    return <CyberpunkCharactersView params={params} />;
  }
  if (params[0]) return <CharacterDetail id={params[0]} initialSection={params[1]} />;
  if (!isGameMaster) return <PlayerSpace />;
  return <CharacterList />;
}

function CharacterList() {
  const { api, campaignId, campaign, navigate, refreshKey, setHeader, refreshChrome, refresh } = useApp();
  const [characters, setCharacters] = useState(null);
  const [error, setError] = useState(null);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const list = await api.characters(campaignId);
        if (cancelled) return;
        setCharacters(list);
        setHeader({
          title: 'Personnages',
          subtitle: `${list.length} fiche${list.length > 1 ? 's' : ''} · ${campaign?.title || ''}`,
          actions: (
            <button
              className="btn btn-primary"
              data-act="new"
              type="button"
              onClick={() => setFormOpen(true)}
            >
              ＋ Nouveau personnage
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
  }, [api, campaign?.title, campaignId, refreshKey, setHeader]);

  const openForm = () => {
    setFormOpen(true);
  };

  const openEdit = (character, event) => {
    event?.stopPropagation();
    navigate(`characters/${character.id}/identity`);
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

  if (!characters) {
    return (
      <div className="empty">
        <div className="empty-icon">⏳</div>
        <div className="empty-title">Chargement…</div>
      </div>
    );
  }

  return (
    <>
      {!characters.length ? (
        <div className="panel">
          <div className="empty">
            <div className="empty-icon">♟</div>
            <div className="empty-title">Aucun personnage pour l'instant</div>
            <p className="muted">
              Créez la fiche de votre premier joueur pour suivre ses capacités et ses points de vie.
            </p>
            <button className="btn btn-primary" data-act="new" type="button" onClick={openForm}>
              Créer un personnage
            </button>
          </div>
        </div>
      ) : (
        <div className="char-grid">
          {characters.map((character) => {
            const dexMod = abilityMod(character.dex);
            const initiative = dexMod + Number(character.initiative_bonus || 0);
            const pb = proficiencyBonus(character.level);
            return (
              <article
                key={character.id}
                className="char-card has-edit"
                data-char={character.id}
                style={{ '--char-color': character.color || '#d9b25e' }}
                onClick={() => navigate(`characters/${character.id}`)}
              >
                <EditButton
                  className="char-card-edit"
                  data-act="edit-character"
                  label={`Modifier la fiche de ${character.name}`}
                  onClick={(event) => openEdit(character, event)}
                />
                <div className="char-card-head">
                  <div className="avatar" style={{ background: character.color || '#d9b25e' }}>
                    {initials(character.name)}
                  </div>
                  <div>
                    <h3>{character.name}</h3>
                    <p>
                      {character.race || '—'} · {character.class || '—'} {character.level}
                      {character.subclass ? ` · ${character.subclass}` : ''}
                    </p>
                  </div>
                </div>
                <div className="char-badges">
                  <span className="pill gold">Niv. {character.level}</span>
                  <span className="pill">Maîtrise {fmtMod(pb)}</span>
                  {character.player_display_name ? (
                    <span className="pill purple">👤 {character.player_display_name}</span>
                  ) : (
                    <span className="pill">À attribuer</span>
                  )}
                  {character.proposed_to_id ? <span className="pill blue">Annonce en attente</span> : null}
                  {character.player_name ? <span className="pill purple">{character.player_name}</span> : null}
                </div>
                <div className="char-stats">
                  <div className="char-stat">
                    <b>{character.armor_class}</b>
                    <span>CA</span>
                  </div>
                  <div className="char-stat">
                    <b>{character.current_hp}</b>
                    <span>PV</span>
                  </div>
                  <div className="char-stat">
                    <b>{fmtMod(initiative)}</b>
                    <span>Init.</span>
                  </div>
                </div>
                <div className="char-card-foot">
                  <HpBar current={character.current_hp} max={character.max_hp} />
                  <span className="small muted nowrap">
                    {character.current_hp}/{character.max_hp} PV
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {formOpen ? (
        <CharacterForm
          character={null}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            refreshChrome();
            refresh();
          }}
        />
      ) : null}
    </>
  );
}

function CharacterDetail({ id, initialSection = null }) {
  const { api, navigate, refreshKey, setHeader, refreshChrome, isGameMaster, refresh } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [character, setCharacter] = useState(null);
  const [error, setError] = useState(null);
  const [editingSection, setEditingSection] = useState(isGameMaster ? initialSection || null : null);
  const [savingSection, setSavingSection] = useState(false);
  const [proposeOpen, setProposeOpen] = useState(false);

  useEffect(() => {
    if (!isGameMaster) setEditingSection(null);
  }, [isGameMaster]);

  const startEdit = (section) => {
    if (!isGameMaster) return;
    setEditingSection(section);
  };

  const cancelEdit = () => {
    if (savingSection) return;
    setEditingSection(null);
  };

  const saveSection = async (payload) => {
    if (!isGameMaster || !character || savingSection) return;
    setSavingSection(true);
    try {
      const saved = await api.updateCharacter(character.id, payload);
      setCharacter(saved);
      setEditingSection(null);
      await refreshChrome();
      refresh();
      toast('Fiche mise à jour.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSavingSection(false);
    }
  };

  const removeCharacter = async (characterId, name) => {
    const ok = await confirm({
      title: 'Supprimer le personnage',
      message: `Supprimer définitivement « ${name} » ?`,
      confirmLabel: 'Supprimer',
      danger: true
    });
    if (!ok) return;
    try {
      await api.deleteCharacter(characterId);
      await refreshChrome();
      toast('Personnage supprimé.');
      navigate('characters');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const data = await api.character(id);
        if (cancelled) return;
        setCharacter(data);
        setHeader({
          title: data.name,
          subtitle: `${data.race || ''}${data.race && data.class ? ' · ' : ''}${data.class || ''} ${data.level}${data.subclass ? ` · ${data.subclass}` : ''}`,
          actions: (
            <>
              <button className="btn btn-ghost" data-act="back" type="button" onClick={() => navigate('characters')}>
                ← Retour
              </button>
              <button className="btn btn-ghost" data-act="print" type="button" onClick={() => window.print()}>
                🖨 Imprimer
              </button>
              {isGameMaster && !data.player_id ? (
                <button className="btn btn-ghost" data-act="propose" type="button" onClick={() => setProposeOpen(true)}>
                  ✉ Proposer
                </button>
              ) : null}
              {isGameMaster ? (
                <button
                  className="btn btn-ghost"
                  data-act="delete-character"
                  type="button"
                  onClick={() => removeCharacter(data.id, data.name)}
                >
                  🗑 Supprimer
                </button>
              ) : null}
            </>
          )
        });
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, id, isGameMaster, navigate, refreshKey, setHeader]);

  const patchHp = async (value) => {
    if (!character) return;
    const next = Math.max(0, Math.min(Number(character.max_hp), Number(value) || 0));
    try {
      await api.updateCharacter(character.id, { current_hp: next });
      navigate(`characters/${character.id}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const patchSlot = async (level, index) => {
    if (!character) return;
    const slots = character.spell_slots || {};
    const current = Number(slots[level]?.used || 0);
    const used = index < current ? index : index + 1;
    const updated = { ...slots, [level]: { ...slots[level], used } };
    try {
      await api.updateCharacter(character.id, { spell_slots: updated });
      navigate(`characters/${character.id}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const setAbilityUsed = async (kind, index, used) => {
    if (!character) return;
    try {
      const field = kind === 'feature' ? 'features' : 'spells';
      const items = [...(character[field] || [])];
      if (!items[index]) return;
      items[index] = { ...items[index], used };
      const saved = await api.updateCharacter(character.id, { [field]: items });
      setCharacter(saved);
      await refreshChrome();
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

  if (!character) {
    return (
      <div className="empty">
        <div className="empty-icon">⏳</div>
        <div className="empty-title">Chargement…</div>
      </div>
    );
  }

  const c = character;
  const pb = proficiencyBonus(c.level);
  const dexMod = abilityMod(c.dex);
  const initiative = dexMod + Number(c.initiative_bonus || 0);
  const perception = SKILLS.find((skill) => skill.key === 'perception');
  const passivePerception = 10 + skillTotal(c, perception, pb);
  const spellAbility = ABILITIES.find((item) => item.key === c.spellcasting_ability);
  const spellMod = spellAbility ? abilityMod(c[spellAbility.key]) : 0;
  const spellDc = 8 + pb + spellMod;
  const spellAtk = pb + spellMod;
  const conditions = c.conditions || [];

  return (
    <>
      <section className="sheet-head">
        <div className="avatar" style={{ background: c.color || '#d9b25e' }}>
          {initials(c.name)}
        </div>
        <div className="sheet-id">
          <div className="row wrap gap-sm">
            <h2>{c.name}</h2>
            <span className="pill gold">Niveau {c.level}</span>
            {isGameMaster && editingSection !== 'identity' ? (
              <EditButton
                data-act="edit-section"
                data-section="identity"
                label="Modifier l'identité"
                onClick={() => startEdit('identity')}
              />
            ) : null}
          </div>
          <div className="sub">
            {[c.race, c.class, c.subclass, c.background, c.alignment].filter(Boolean).join(' · ') ||
              'Fiche de personnage'}
          </div>
          <div className="sheet-badges">
            {c.player_display_name ? <span className="pill purple">👤 {c.player_display_name}</span> : null}
            {c.proposed_to_id ? <span className="pill blue">✉ Proposition en attente</span> : null}
            {!c.player_id && !c.proposed_to_id ? <span className="pill">Fiche libre</span> : null}
            {c.player_name ? <span className="pill purple">Joueur : {c.player_name}</span> : null}
            <span className="pill">XP {c.xp}</span>
            <span className="pill">Maîtrise {fmtMod(pb)}</span>
            {conditions.map((condition) => (
              <span className="pill red" key={condition}>
                {condition}
              </span>
            ))}
          </div>
        </div>
      </section>

      {isGameMaster && editingSection === 'identity' ? (
        <InlinePanel
          section="identity"
          title="Identité"
          icon="❖"
          editing
          edit={
            <IdentityEditor
              character={c}
              onSave={saveSection}
              onCancel={cancelEdit}
              saving={savingSection}
            />
          }
        />
      ) : null}

      {isGameMaster && editingSection === 'abilities' ? (
        <InlinePanel
          section="abilities"
          title="Caractéristiques"
          icon="◈"
          editing
          edit={
            <AbilitiesEditor
              character={c}
              onSave={saveSection}
              onCancel={cancelEdit}
              saving={savingSection}
            />
          }
        />
      ) : (
        <section className="abilities-row sheet-strip">
          {ABILITIES.map((ability) => (
            <div className="ability-box" key={ability.key}>
              <div className="name">{ability.short}</div>
              <div className="score">{c[ability.key]}</div>
              <div className="mod">{fmtMod(abilityMod(c[ability.key]))}</div>
            </div>
          ))}
          {isGameMaster ? (
            <EditButton
              className="strip-edit"
              data-act="edit-section"
              data-section="abilities"
              label="Modifier les caractéristiques"
              onClick={() => startEdit('abilities')}
            />
          ) : null}
        </section>
      )}

      {isGameMaster && editingSection === 'combat' ? (
        <InlinePanel
          section="combat"
          title="Combat & vitalité"
          icon="⚔"
          editing
          edit={
            <CombatEditor
              character={c}
              onSave={saveSection}
              onCancel={cancelEdit}
              saving={savingSection}
            />
          }
        />
      ) : (
        <section className="combat-strip sheet-strip">
          <div className="combat-box">
            <div className="label">Classe d'armure</div>
            <div className="val">{c.armor_class}</div>
            <div className="sub">Défense</div>
          </div>
          <div className="combat-box">
            <div className="label">Initiative</div>
            <div className="val">{fmtMod(initiative)}</div>
            <div className="sub">DEX {fmtMod(dexMod)}</div>
          </div>
          <div className="combat-box">
            <div className="label">Vitesse</div>
            <div className="val">{c.speed}</div>
            <div className="sub">mètres</div>
          </div>
          <div className="combat-box">
            <div className="label">Perception passive</div>
            <div className="val">{passivePerception}</div>
            <div className="sub">SAG {fmtMod(abilityMod(c.wis))}</div>
          </div>
          {isGameMaster ? (
            <EditButton
              className="strip-edit"
              data-act="edit-section"
              data-section="combat"
              label="Modifier le combat et la vitalité"
              onClick={() => startEdit('combat')}
            />
          ) : null}
        </section>
      )}

      <section className="hp-panel mb-2">
        <div className="row between wrap">
          <div>
            <div className="label tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '.12em' }}>
              Points de vie
            </div>
            <div className="hp-big">
              <span className="cur">{c.current_hp}</span> <span className="max">/ {c.max_hp}</span>
              {c.temp_hp ? <span className="pill blue">+{c.temp_hp} temp.</span> : null}
            </div>
          </div>
          <div className="row wrap gap-sm">
            <span className="pill">
              Dés de vie {c.hit_dice_used}/{c.hit_dice_max || '—'}
            </span>
            <div className="death-saves">
              <div className="death-track success">
                <span className="tiny muted">Réussites</span>
                {[0, 1, 2].map((index) => (
                  <span className={`pip ${index < (c.death_saves?.successes || 0) ? 'filled' : ''}`} key={index} />
                ))}
              </div>
              <div className="death-track fail">
                <span className="tiny muted">Échecs</span>
                {[0, 1, 2].map((index) => (
                  <span className={`pip ${index < (c.death_saves?.failures || 0) ? 'filled' : ''}`} key={index} />
                ))}
              </div>
            </div>
          </div>
        </div>
        <HpBar current={c.current_hp} max={c.max_hp} large />
        <HpControls current={c.current_hp} max={c.max_hp} onPatch={patchHp} />
      </section>

      <div className="sheet-columns">
        <div>
          <InlinePanel
            section="saves"
            title="Jets de sauvegarde"
            icon="◈"
            bodyClassName="tight"
            editing={isGameMaster && editingSection === 'saves'}
            onEdit={isGameMaster ? () => startEdit('saves') : undefined}
            view={ABILITIES.map((ability) => {
              const proficient = (c.saving_throw_profs || []).includes(ability.key);
              const total = abilityMod(c[ability.key]) + (proficient ? pb : 0);
              return (
                <div className="stat-line" key={ability.key}>
                  <span className="skill-name">
                    <span className={`prof ${proficient ? 'on' : ''}`} />
                    {ability.name}
                    <span className="skill-ability">{ability.short}</span>
                  </span>
                  <span className="v">{fmtMod(total)}</span>
                </div>
              );
            })}
            edit={
              <SavesEditor
                character={c}
                onSave={saveSection}
                onCancel={cancelEdit}
                saving={savingSection}
              />
            }
          />

          <InlinePanel
            section="skills"
            title="Compétences"
            icon="◈"
            bodyClassName="tight"
            editing={isGameMaster && editingSection === 'skills'}
            onEdit={isGameMaster ? () => startEdit('skills') : undefined}
            view={SKILLS.map((skill) => {
              const prof = c.skill_profs?.[skill.key];
              const ability = ABILITIES.find((item) => item.key === skill.ability);
              return (
                <div className="stat-line" key={skill.key}>
                  <span className="skill-name">
                    <span className={`prof ${prof === 'expertise' ? 'expertise' : prof === 'proficient' ? 'on' : ''}`} />
                    {skill.name}
                    <span className="skill-ability">{ability?.short || ''}</span>
                  </span>
                  <span className="v">{fmtMod(skillTotal(c, skill, pb))}</span>
                </div>
              );
            })}
            edit={
              <SkillsEditor
                character={c}
                onSave={saveSection}
                onCancel={cancelEdit}
                saving={savingSection}
              />
            }
          />

          <InlinePanel
            section="attacks"
            title="Attaques"
            icon="⚔"
            editing={isGameMaster && editingSection === 'attacks'}
            onEdit={isGameMaster ? () => startEdit('attacks') : undefined}
            view={<Attacks character={c} pb={pb} />}
            edit={
              <AttacksEditor
                character={c}
                onSave={saveSection}
                onCancel={cancelEdit}
                saving={savingSection}
              />
            }
          />

          <InlinePanel
            section="equipment"
            title="Équipement"
            icon="🎒"
            editing={isGameMaster && editingSection === 'equipment'}
            onEdit={isGameMaster ? () => startEdit('equipment') : undefined}
            view={<Equipment character={c} />}
            edit={
              <EquipmentEditor
                character={c}
                onSave={saveSection}
                onCancel={cancelEdit}
                saving={savingSection}
              />
            }
          />
        </div>

        <div>
          <InlinePanel
            section="features"
            title="Capacités & traits"
            icon="✦"
            editing={isGameMaster && editingSection === 'features'}
            onEdit={isGameMaster ? () => startEdit('features') : undefined}
            view={<Features character={c} isGameMaster={isGameMaster} onUse={setAbilityUsed} />}
            edit={
              <FeaturesEditor
                character={c}
                onSave={saveSection}
                onCancel={cancelEdit}
                saving={savingSection}
              />
            }
          />

          <InlinePanel
            section="spells"
            title="Sorts"
            icon="✨"
            editing={isGameMaster && editingSection === 'spells'}
            onEdit={isGameMaster ? () => startEdit('spells') : undefined}
            aside={
              spellAbility ? (
                <span className="pill">
                  DD {spellDc} · Attaque {fmtMod(spellAtk)} ({spellAbility.short})
                </span>
              ) : null
            }
            view={
              <SpellsPanel
                character={c}
                pb={pb}
                onSlot={patchSlot}
                isGameMaster={isGameMaster}
                onUse={setAbilityUsed}
              />
            }
            edit={
              <SpellsEditor
                character={c}
                onSave={saveSection}
                onCancel={cancelEdit}
                saving={savingSection}
              />
            }
          />

          <InlinePanel
            section="personality"
            title="Personnalité"
            icon="❖"
            editing={isGameMaster && editingSection === 'personality'}
            onEdit={isGameMaster ? () => startEdit('personality') : undefined}
            view={<Personality character={c} />}
            edit={
              <PersonalityEditor
                character={c}
                onSave={saveSection}
                onCancel={cancelEdit}
                saving={savingSection}
              />
            }
          />

          <PlayerNotesPanel character={c} onSaved={setCharacter} />
          <GmNotesPanel character={c} onSaved={setCharacter} />
        </div>
      </div>

      {proposeOpen ? (
        <ProposeModal
          character={c}
          onClose={() => setProposeOpen(false)}
          onProposed={refresh}
        />
      ) : null}
    </>
  );
}

function HpControls({ current, max, onPatch }) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (inputRef.current && document.activeElement !== inputRef.current) {
      inputRef.current.value = String(current ?? '');
    }
  }, [current]);

  const readValue = () => Number(inputRef.current?.value) || 0;

  return (
    <div className="hp-controls">
      <button className="btn btn-ghost btn-sm" data-hp="-1" type="button" title="Retirer 1 PV" onClick={() => onPatch(Number(current) - 1)}>
        −1
      </button>
      <input
        ref={inputRef}
        id="hp-set"
        type="number"
        defaultValue={current}
        min="0"
        max={max}
        aria-label="PV actuels"
      />
      <button className="btn btn-ghost btn-sm" data-hp="1" type="button" title="Ajouter 1 PV" onClick={() => onPatch(Number(current) + 1)}>
        +1
      </button>
      <button className="btn btn-sm" data-hp="set" type="button" onClick={() => onPatch(readValue())}>
        Appliquer
      </button>
    </div>
  );
}

function skillTotal(character, skill, pb) {
  if (!skill) return 0;
  const mod = abilityMod(character[skill.ability]);
  const prof = character.skill_profs?.[skill.key];
  return mod + (prof === 'proficient' ? pb : prof === 'expertise' ? pb * 2 : 0);
}

function Attacks({ character, pb }) {
  const attacks = character.attacks || [];
  if (!attacks.length) return <p className="muted small" style={{ margin: 0 }}>Aucune attaque enregistrée.</p>;

  return attacks.map((attack, index) => {
    const mod = abilityMod(character[attack.ability || 'str']);
    const bonus = mod + (attack.proficient !== false ? pb : 0);
    const ability = ABILITIES.find((item) => item.key === (attack.ability || 'str'));
    return (
      <div className="feature" key={index}>
        <div className="feature-head">
          <strong>{attack.name || 'Attaque'}</strong>
          <span className="uses">
            {fmtMod(bonus)} au toucher{ability ? ` · ${ability.short}` : ''}
          </span>
        </div>
        <p>
          {[attack.damage, attack.damage_type].filter(Boolean).join(' ')}
          {attack.notes ? ` — ${attack.notes}` : ''}
        </p>
      </div>
    );
  });
}

function AbilityUsageButton({ kind, index, used, isGameMaster, onUse }) {
  if (used) {
    return (
      <button
        className="btn btn-ghost btn-sm"
        type="button"
        data-ability={kind}
        data-index={index}
        data-action="recharge"
        disabled={!isGameMaster}
        title={isGameMaster ? undefined : 'Seul le maître du jeu peut recharger cette capacité.'}
        onClick={isGameMaster ? () => onUse(kind, index, false) : undefined}
      >
        ↺ Recharger
      </button>
    );
  }

  return (
    <button
      className="btn btn-ghost btn-sm"
      type="button"
      data-ability={kind}
      data-index={index}
      data-action="use"
      onClick={() => onUse(kind, index, true)}
    >
      ✓ Utiliser
    </button>
  );
}

function Features({ character, isGameMaster, onUse }) {
  const features = character.features || [];
  if (!features.length) return <p className="muted small" style={{ margin: 0 }}>Aucune capacité enregistrée.</p>;

  return features.map((feature, index) => (
    <div className={`feature ${feature.used ? 'used' : ''}`} key={index}>
      <div className="feature-head">
        <strong>{feature.name || 'Capacité'}</strong>
        <span className="row gap-sm" style={{ alignItems: 'center' }}>
          {feature.uses ? <span className="uses">{feature.uses}</span> : null}
          <AbilityUsageButton
            kind="feature"
            index={index}
            used={Boolean(feature.used)}
            isGameMaster={isGameMaster}
            onUse={onUse}
          />
        </span>
      </div>
      {feature.source ? <div className="src">{feature.source}</div> : null}
      {feature.description ? <p>{feature.description}</p> : null}
      {feature.used ? <span className="pill red">Utilisé — repos nécessaire</span> : null}
    </div>
  ));
}

function SpellsPanel({ character, onSlot, isGameMaster, onUse }) {
  const spells = character.spells || [];
  const slots = character.spell_slots || {};
  const slotLevels = Object.keys(slots)
    .map(Number)
    .filter((level) => level > 0 && Number(slots[level]?.max) > 0)
    .sort((a, b) => a - b);

  const groups = {};
  spells.forEach((spell, index) => {
    const level = Number(spell.level || 0);
    (groups[level] = groups[level] || []).push({ spell, index });
  });
  const levels = Object.keys(groups)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <>
      {slotLevels.length ? (
        <div className="slot-row mb-2">
          {slotLevels.map((level) => {
            const slot = slots[level] || slots[String(level)];
            const max = Number(slot.max || 0);
            const used = Number(slot.used || 0);
            return (
              <div className="slot" key={level}>
                <b>Niv. {level}</b>
                <div className="boxes">
                  {Array.from({ length: max }, (_, index) => (
                    <span
                      key={index}
                      className={`box ${index < used ? 'filled' : ''}`}
                      data-slot={level}
                      data-index={index}
                      title="Cliquer pour cocher / décocher"
                      onClick={() => onSlot(level, index)}
                    />
                  ))}
                </div>
                <div className="nums">
                  {used}/{max}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {levels.length ? (
        levels.map((level) => (
          <div className="spell-group" key={level}>
            <div className="spell-group-head">
              <span>{SPELL_LEVEL_LABEL[level] || `Niveau ${level}`}</span>
              <span />
            </div>
            {groups[level].map(({ spell, index }) => (
              <div className={`spell ${spell.used ? 'used' : ''}`} key={index}>
                <div className="spell-head">
                  <strong>{spell.name}</strong>
                  <span className="row gap-sm" style={{ alignItems: 'center' }}>
                    <span className="meta">
                      {[spell.school, spell.casting_time, spell.range].filter(Boolean).join(' · ')}
                    </span>
                    <AbilityUsageButton
                      kind="spell"
                      index={index}
                      used={Boolean(spell.used)}
                      isGameMaster={isGameMaster}
                      onUse={onUse}
                    />
                  </span>
                </div>
                {spell.description ? <p>{spell.description}</p> : null}
                <div className="spell-tags">
                  {spell.used ? <span className="pill red">Utilisé — repos nécessaire</span> : null}
                  {spell.prepared === false ? <span className="pill">Non préparé</span> : null}
                  {spell.concentration ? <span className="pill blue">Concentration</span> : null}
                  {spell.ritual ? <span className="pill purple">Rituel</span> : null}
                  {spell.duration ? <span className="pill">{spell.duration}</span> : null}
                  {spell.components ? <span className="pill">{spell.components}</span> : null}
                </div>
              </div>
            ))}
          </div>
        ))
      ) : (
        <p className="muted small" style={{ margin: 0 }}>Aucun sort enregistré.</p>
      )}
    </>
  );
}

function Equipment({ character }) {
  const equipment = character.equipment || [];
  const totalWeight = equipment.reduce(
    (sum, item) => sum + Number(item.weight || 0) * Number(item.qty || 1),
    0
  );
  const currencies = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...(character.currencies || {}) };

  return (
    <>
      {equipment.length ? (
        <table className="inventory">
          <thead>
            <tr>
              <th>Objet</th>
              <th className="qty">Qté</th>
              <th className="weight">Poids</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {equipment.map((item, index) => (
              <tr key={index}>
                <td>{item.name || '—'}</td>
                <td className="qty">{Number(item.qty || 1)}</td>
                <td className="weight">{Number(item.weight || 0) ? `${Number(item.weight)} kg` : '—'}</td>
                <td className="muted small">{item.notes || ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan="2" className="small muted">Poids total</td>
              <td className="weight strong">{totalWeight.toFixed(1)} kg</td>
              <td />
            </tr>
          </tfoot>
        </table>
      ) : (
        <p className="muted small" style={{ margin: '0 0 10px' }}>Aucun objet enregistré.</p>
      )}
      <div className="divider" />
      <div className="currency">
        {['pp', 'gp', 'ep', 'sp', 'cp'].map((coin) => (
          <span className="coin" key={coin}>
            <span className={`c ${coin}`} />
            <b>{currencies[coin] ?? 0}</b> {coin.toUpperCase()}
          </span>
        ))}
      </div>
    </>
  );
}

function Personality({ character }) {
  const blocks = [
    ['Apparence', character.appearance],
    ['Personnalité', character.personality],
    ['Idéaux', character.ideals],
    ['Liens', character.bonds],
    ['Défauts', character.flaws],
    ['Historique', character.backstory]
  ].filter(([, value]) => value && String(value).trim());

  if (!blocks.length) return <p className="muted small" style={{ margin: 0 }}>Aucune information de personnalité.</p>;

  return blocks.map(([label, value]) => (
    <div className="mb-2" key={label}>
      <div className="tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '.12em', marginBottom: 3 }}>
        {label}
      </div>
      <div className="prose">{value}</div>
    </div>
  ));
}
