import { useEffect, useState } from 'react';
import { useApp } from '../../lib/app-context.js';
import { initials } from '../../lib/utils.js';
import { HpBar } from '../../components/HpBar.jsx';
import { EditButton } from '../../components/EditButton.jsx';
import { InlinePanel } from '../../components/InlinePanel.jsx';
import { GmNotesPanel } from '../../components/GmNotesPanel.jsx';
import { PlayerNotesPanel } from '../../components/PlayerNotesPanel.jsx';
import { useConfirm } from '../../components/DialogProvider.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import { ProposeModal } from '../../components/ProposeModal.jsx';
import { CyberpunkCharacterForm } from './CyberpunkCharacterForm.jsx';
import {
  CYBERPUNK_ROLES,
  CYBERPUNK_SKILLS,
  CYBERPUNK_STATS,
  cyberpunkData,
  cyberpunkHpMax,
  cyberpunkHumanityMax,
  cyberpunkRoleAbility,
  cyberpunkSkillStat,
  cyberpunkSkillTotal
} from '../../systems/cyberpunk.js';

const CYBER_COLOR = '#e05a5a';

const statShort = (key) =>
  CYBERPUNK_STATS.find((stat) => stat.key === key)?.short || String(key).toUpperCase();

export function CyberpunkCharactersView({ params = [] }) {
  if (params[0]) return <CyberpunkCharacterDetail id={params[0]} />;
  return <CyberpunkCharacterList />;
}

function CyberpunkCharacterList() {
  const { api, campaign, campaignId, navigate, refreshKey, setHeader, refreshChrome, refresh } = useApp();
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
          title: 'L’équipe',
          subtitle: `${list.length} fiche${list.length > 1 ? 's' : ''} · ${campaign?.title || ''}`,
          actions: (
            <button className="btn btn-primary" data-act="new" type="button" onClick={() => setFormOpen(true)}>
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
            <div className="empty-icon">🌆</div>
            <div className="empty-title">Aucun personnage pour l’instant</div>
            <p className="muted">
              Créez la fiche de votre premier edgerunner pour suivre ses caractéristiques, son humanité et son
              cyberware.
            </p>
            <button className="btn btn-primary" data-act="new" type="button" onClick={() => setFormOpen(true)}>
              Créer un personnage
            </button>
          </div>
        </div>
      ) : (
        <div className="char-grid">
          {characters.map((character) => {
            const data = cyberpunkData(character);
            const hpMax = cyberpunkHpMax(data);
            const humanityMax = cyberpunkHumanityMax(data);
            return (
              <article
                key={character.id}
                className="char-card cp-card"
                data-char={character.id}
                style={{ '--char-color': character.color || CYBER_COLOR }}
                onClick={() => navigate(`characters/${character.id}`)}
              >
                <div className="char-card-head">
                  <div className="avatar" style={{ background: character.color || CYBER_COLOR }}>
                    {initials(character.name)}
                  </div>
                  <div>
                    <h3>{character.name}</h3>
                    <p>{[data.role, character.player_name].filter(Boolean).join(' · ') || 'Edgerunner'}</p>
                  </div>
                </div>
                <div className="char-badges">
                  <span className="pill gold">🌆 {data.role || 'Solo'}</span>
                  {data.armor ? <span className="pill">🛡 SP {data.armor}</span> : null}
                  {character.player_display_name ? (
                    <span className="pill purple">👤 {character.player_display_name}</span>
                  ) : (
                    <span className="pill">À attribuer</span>
                  )}
                  {character.proposed_to_id ? <span className="pill blue">Annonce en attente</span> : null}
                </div>
                <div className="cp-stat-mini">
                  {CYBERPUNK_STATS.map((stat) => (
                    <div className="cp-stat-mini-box" key={stat.key} title={stat.label}>
                      <b>{data[stat.key]}</b>
                      <span>{stat.short}</span>
                    </div>
                  ))}
                </div>
                <div className="cats-points-mini">
                  <div>
                    <div className="hp-mini-top">
                      <span>❤ PV</span>
                      <span>
                        {data.hp_current}/{hpMax}
                      </span>
                    </div>
                    <HpBar current={data.hp_current} max={hpMax} />
                  </div>
                  <div>
                    <div className="hp-mini-top">
                      <span>🧠 Humanité</span>
                      <span>
                        {data.humanity_current}/{humanityMax}
                      </span>
                    </div>
                    <HpBar current={data.humanity_current} max={humanityMax} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {formOpen ? (
        <CyberpunkCharacterForm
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

function CyberpunkCharacterDetail({ id }) {
  const { api, navigate, refreshKey, setHeader, refreshChrome, isGameMaster, refresh } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [character, setCharacter] = useState(null);
  const [error, setError] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const data = await api.character(id);
        if (cancelled) return;
        setCharacter(data);
        const sheet = cyberpunkData(data);
        setHeader({
          title: data.name,
          subtitle: [sheet.role, data.player_name ? `Joueur : ${data.player_name}` : ''].filter(Boolean).join(' · '),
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
                <>
                  <button className="btn btn-ghost" data-act="edit" type="button" onClick={() => setFormOpen(true)}>
                    ✎ Modifier
                  </button>
                  <button
                    className="btn btn-ghost"
                    data-act="delete-character"
                    type="button"
                    onClick={() => removeCharacter(data.id, data.name)}
                  >
                    🗑 Supprimer
                  </button>
                </>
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id, isGameMaster, navigate, refreshKey, setHeader]);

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

  const patchSystemData = async (partial) => {
    if (!character || saving) return;
    const next = { ...cyberpunkData(character), ...partial };
    setSaving(true);
    try {
      const saved = await api.updateCharacter(character.id, { system_data: next });
      setCharacter(saved);
      await refreshChrome();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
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

  const data = cyberpunkData(character);
  const hpMax = cyberpunkHpMax(data);
  const humanityMax = cyberpunkHumanityMax(data);
  const skills = Array.isArray(data.skills) ? data.skills : [];
  const weapons = Array.isArray(data.weapons) ? data.weapons : [];
  const cyberware = Array.isArray(data.cyberware) ? data.cyberware : [];

  const clampSet = (key, value, max) =>
    patchSystemData({ [key]: Math.max(0, Math.min(max, Number(value) || 0)) });

  const roleAbility = cyberpunkRoleAbility(data);

  return (
    <>
      <section className="sheet-head">
        <div className="avatar" style={{ background: character.color || CYBER_COLOR }}>
          {initials(character.name)}
        </div>
        <div className="sheet-id">
          <div className="row wrap gap-sm">
            <h2>{character.name}</h2>
            <span className="pill gold">🌆 {data.role || 'Solo'}</span>
            {data.improvement_points ? <span className="pill purple">{data.improvement_points} IP</span> : null}
            {isGameMaster ? (
              <EditButton data-act="edit-section" label="Modifier la fiche" onClick={() => setFormOpen(true)} />
            ) : null}
          </div>
          <div className="sub">
            {[data.role, character.player_name ? `Joueur : ${character.player_name}` : '']
              .filter(Boolean)
              .join(' · ') || 'Fiche Cyberpunk RED'}
          </div>
          <div className="sheet-badges">
            {character.player_display_name ? (
              <span className="pill purple">👤 {character.player_display_name}</span>
            ) : null}
            {character.proposed_to_id ? <span className="pill blue">✉ Proposition en attente</span> : null}
            {!character.player_id && !character.proposed_to_id ? <span className="pill">Fiche libre</span> : null}
            {roleAbility ? <span className="pill">{roleAbility}</span> : null}
            {cyberware.length ? <span className="pill blue">{cyberware.length} implants</span> : null}
            {weapons.length ? <span className="pill">{weapons.length} armes</span> : null}
          </div>
        </div>
      </section>

      <section className="abilities-row sheet-strip">
        {CYBERPUNK_STATS.map((stat) => (
          <div className="ability-box cp-stat" data-stat={stat.key} title={stat.description} key={stat.key}>
            <div className="name">{stat.label}</div>
            <div className="score">{data[stat.key]}</div>
            <div className="mod">{stat.short}</div>
          </div>
        ))}
      </section>

      <section className="combat-strip">
        <div className="combat-box">
          <div className="label">Points de vie</div>
          <div className="val">
            {data.hp_current}/{hpMax}
          </div>
          <div className="sub">10 + 5 × BODY/2</div>
        </div>
        <div className="combat-box">
          <div className="label">Humanité</div>
          <div className="val">
            {data.humanity_current}/{humanityMax}
          </div>
          <div className="sub">EMP × 10</div>
        </div>
        <div className="combat-box">
          <div className="label">Armure</div>
          <div className="val">{data.armor}</div>
          <div className="sub">SP</div>
        </div>
        <div className="combat-box">
          <div className="label">Eurobucks</div>
          <div className="val">{data.eurobucks}</div>
          <div className="sub">Crédits</div>
        </div>
      </section>

      <section className="hp-panel mb-2 cats-points-panel sheet-strip">
        <div className="cats-point-row">
          <div className="cats-point-block">
            <div className="cats-point-head">
              <span>❤ Points de vie</span>
              <b>
                {data.hp_current} / {hpMax}
              </b>
            </div>
            <HpBar current={data.hp_current} max={hpMax} large />
            <div className="cats-point-controls">
              <button
                className="btn btn-ghost btn-sm"
                data-cp-hp-minus
                type="button"
                disabled={saving}
                onClick={() => clampSet('hp_current', data.hp_current - 1, hpMax)}
              >
                −1
              </button>
              <button
                className="btn btn-ghost btn-sm"
                data-cp-hp-plus
                type="button"
                disabled={saving}
                onClick={() => clampSet('hp_current', data.hp_current + 1, hpMax)}
              >
                +1
              </button>
            </div>
          </div>
          <div className="cats-point-block">
            <div className="cats-point-head">
              <span>🧠 Humanité</span>
              <b>
                {data.humanity_current} / {humanityMax}
              </b>
            </div>
            <HpBar current={data.humanity_current} max={humanityMax} large />
            <div className="cats-point-controls">
              <button
                className="btn btn-ghost btn-sm"
                data-cp-humanity-minus
                type="button"
                disabled={saving}
                onClick={() => clampSet('humanity_current', data.humanity_current - 1, humanityMax)}
              >
                −1
              </button>
              <button
                className="btn btn-ghost btn-sm"
                data-cp-humanity-plus
                type="button"
                disabled={saving}
                onClick={() => clampSet('humanity_current', data.humanity_current + 1, humanityMax)}
              >
                +1
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="sheet-columns">
        <div>
          <InlinePanel
            section="skills"
            title="Compétences"
            icon="◈"
            aside={<span className="pill">{skills.length}</span>}
            view={
              skills.length ? (
                <table className="inventory cp-skills">
                  <thead>
                    <tr>
                      <th>Compétence</th>
                      <th>Carac.</th>
                      <th className="qty">Niv.</th>
                      <th className="qty">Total</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {skills.map((skill, index) => {
                      const stat = cyberpunkSkillStat(skill.name);
                      return (
                        <tr key={`${skill.name}-${index}`} data-skill={skill.name}>
                          <td>{skill.name || '—'}</td>
                          <td className="muted small">{statShort(stat)}</td>
                          <td className="qty">{Number(skill.level || 0)}</td>
                          <td className="qty">
                            <b>d10 + {cyberpunkSkillTotal(data, skill.name)}</b>
                          </td>
                          <td className="muted small">{skill.notes || ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  Aucune compétence enregistrée.
                </p>
              )
            }
          />

          <InlinePanel
            section="weapons"
            title="Armes"
            icon="⚔"
            aside={<span className="pill">{weapons.length}</span>}
            view={
              weapons.length ? (
                <table className="inventory" data-weapons>
                  <thead>
                    <tr>
                      <th>Arme</th>
                      <th>Dégâts</th>
                      <th>Portée</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weapons.map((weapon, index) => (
                      <tr key={`${weapon.name}-${index}`} data-weapon={weapon.name}>
                        <td>{weapon.name || '—'}</td>
                        <td>{weapon.damage || '—'}</td>
                        <td>{weapon.range || '—'}</td>
                        <td className="muted small">{weapon.notes || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  Aucune arme enregistrée.
                </p>
              )
            }
          />
        </div>

        <div>
          <InlinePanel
            section="identity"
            title="Rôle & capacité"
            icon="❖"
            view={
              <div className="cats-identity">
                <div>
                  <span className="tiny muted">Rôle</span>
                  <strong>{data.role || '—'}</strong>
                </div>
                <div>
                  <span className="tiny muted">Capacité de rôle</span>
                  <strong>{roleAbility || '—'}</strong>
                </div>
                <div>
                  <span className="tiny muted">Notes</span>
                  <strong>{data.role_ability_notes || CYBERPUNK_ROLES[data.role]?.description || '—'}</strong>
                </div>
                <div>
                  <span className="tiny muted">Compétences connues</span>
                  <strong>
                    {Object.keys(CYBERPUNK_SKILLS).length} compétences · {Object.keys(CYBERPUNK_ROLES).length} rôles
                  </strong>
                </div>
              </div>
            }
          />

          <InlinePanel
            section="cyberware"
            title="Cyberware"
            icon="🦾"
            aside={<span className="pill">{cyberware.length}</span>}
            view={
              cyberware.length ? (
                <div className="cp-cyberware-list">
                  {cyberware.map((implant, index) => (
                    <div className="feature" data-cyberware={implant.name} key={`${implant.name}-${index}`}>
                      <div className="feature-head">
                        <strong>{implant.name}</strong>
                        <span className="pill red">−{Number(implant.humanity_cost || 0)} humanité</span>
                      </div>
                      {implant.notes ? <p>{implant.notes}</p> : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  Aucun implant installé.
                </p>
              )
            }
          />

          <InlinePanel
            section="personality"
            title="Personnalité"
            icon="❖"
            view={<CyberpunkPersonality character={character} />}
          />

          <PlayerNotesPanel character={character} onSaved={setCharacter} />
          <GmNotesPanel character={character} onSaved={setCharacter} />
        </div>
      </div>

      {formOpen ? (
        <CyberpunkCharacterForm
          character={character}
          onClose={() => setFormOpen(false)}
          onSaved={(saved) => setCharacter(saved)}
          onDeleted={refresh}
        />
      ) : null}

      {proposeOpen ? (
        <ProposeModal character={character} onClose={() => setProposeOpen(false)} onProposed={refresh} />
      ) : null}
    </>
  );
}

function CyberpunkPersonality({ character }) {
  const blocks = [
    ['Apparence', character.appearance],
    ['Personnalité', character.personality],
    ['Historique', character.backstory]
  ].filter(([, value]) => value && String(value).trim());

  if (!blocks.length) {
    return (
      <p className="muted small" style={{ margin: 0 }}>
        Aucune information de personnalité.
      </p>
    );
  }

  return blocks.map(([label, value]) => (
    <div className="mb-2" key={label}>
      <div className="tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '.12em', marginBottom: 3 }}>
        {label}
      </div>
      <div className="prose">{value}</div>
    </div>
  ));
}
