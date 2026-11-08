import { useEffect, useState } from 'react';
import { useApp } from '../../lib/app-context.js';
import { initials } from '../../lib/utils.js';
import { HpBar } from '../../components/HpBar.jsx';
import { CatsCharacterForm } from './CatsCharacterForm.jsx';
import { ProposeModal } from '../../components/ProposeModal.jsx';
import {
  CATS_QUALITIES,
  CATS_VOIES,
  catsData,
  catsFriendshipMax,
  catsHeartMax,
  catsQualityLabel
} from '../../systems/cats.js';

export function CatsCharactersView({ params = [] }) {
  if (params[0]) return <CatsCharacterDetail id={params[0]} />;
  return <CatsCharacterList />;
}

function CatsCharacterList() {
  const { api, campaign, campaignId, navigate, refreshKey, setHeader, refreshChrome } = useApp();
  const [characters, setCharacters] = useState(null);
  const [error, setError] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const list = await api.characters(campaignId);
        if (cancelled) return;
        setCharacters(list);
        setHeader({
          title: 'Chatons',
          subtitle: `${list.length} fiche${list.length > 1 ? 's' : ''} · ${campaign?.title || ''}`,
          actions: (
            <button
              className="btn btn-primary"
              data-act="new"
              type="button"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              ＋ Nouveau chaton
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
    setEditing(null);
    setFormOpen(true);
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
            <div className="empty-icon">🐱</div>
            <div className="empty-title">Aucun chaton pour l’instant</div>
            <p className="muted">
              Créez la fiche de votre premier chaton pour suivre ses qualités, ses cœurs et ses talents.
            </p>
            <button className="btn btn-primary" data-act="new" type="button" onClick={openForm}>
              Créer un chaton
            </button>
          </div>
        </div>
      ) : (
        <div className="char-grid">
          {characters.map((character) => {
            const data = catsData(character);
            const heartMax = catsHeartMax(data);
            const friendshipMax = catsFriendshipMax(data);
            return (
              <article
                key={character.id}
                className="char-card cats-card"
                data-char={character.id}
                style={{ '--char-color': character.color || '#e8a33d' }}
                onClick={() => navigate(`characters/${character.id}`)}
              >
                <div className="char-card-head">
                  <div className="avatar" style={{ background: character.color || '#e8a33d' }}>
                    {initials(character.name)}
                  </div>
                  <div>
                    <h3>{character.name}</h3>
                    <p>{[data.childhood, character.player_name].filter(Boolean).join(' · ') || 'Chaton aventurier'}</p>
                  </div>
                </div>
                <div className="char-badges">
                  <span className="pill gold">🐾 {data.experience || 0} XP</span>
                  {character.player_display_name ? (
                    <span className="pill purple">👤 {character.player_display_name}</span>
                  ) : (
                    <span className="pill">À attribuer</span>
                  )}
                  {character.proposed_to_id ? <span className="pill blue">Annonce en attente</span> : null}
                  {data.gift ? <span className="pill purple">Don</span> : null}
                  <span className="pill">{data.talents?.length || 0} talent{(data.talents?.length || 0) > 1 ? 's' : ''}</span>
                </div>
                <div className="cats-qualities-mini">
                  {CATS_QUALITIES.map((quality) => (
                    <div className="cats-quality-mini" key={quality.key}>
                      <b>{data[quality.key]}</b>
                      <span>{quality.label}</span>
                    </div>
                  ))}
                </div>
                <div className="cats-points-mini">
                  <div>
                    <div className="hp-mini-top">
                      <span>❤ Cœurs</span>
                      <span>
                        {data.heart_current}/{heartMax}
                      </span>
                    </div>
                    <HpBar current={data.heart_current} max={heartMax} />
                  </div>
                  <div>
                    <div className="hp-mini-top">
                      <span>🤝 Amitié</span>
                      <span>
                        {data.friendship_current}/{friendshipMax}
                      </span>
                    </div>
                    <HpBar current={data.friendship_current} max={friendshipMax} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {formOpen ? (
        <CatsCharacterForm
          character={editing}
          onClose={() => setFormOpen(false)}
          onSaved={() => refreshChrome()}
        />
      ) : null}
    </>
  );
}

function CatsCharacterDetail({ id }) {
  const { api, navigate, refreshKey, setHeader, refreshChrome, isGameMaster, refresh } = useApp();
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
        const sheet = catsData(data);
        setHeader({
          title: data.name,
          subtitle: [sheet.childhood, data.player_name ? `Joueur : ${data.player_name}` : ''].filter(Boolean).join(' · '),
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
              <button className="btn btn-primary" data-act="edit" type="button" onClick={() => setFormOpen(true)}>
                ✎ Modifier
              </button>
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

  const patchSystemData = async (partial) => {
    if (!character || saving) return;
    const next = { ...catsData(character), ...partial };
    setSaving(true);
    try {
      const saved = await api.updateCharacter(character.id, { system_data: next });
      setCharacter(saved);
      await refreshChrome();
    } catch (err) {
      setError(err.message);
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

  const data = catsData(character);
  const heartMax = catsHeartMax(data);
  const friendshipMax = catsFriendshipMax(data);
  const spells = Array.isArray(data.spells) ? data.spells : [];
  const equipment = Array.isArray(data.equipment) ? data.equipment : [];
  const talents = Array.isArray(data.talents) ? data.talents : [];

  const setHeart = (value) =>
    patchSystemData({ heart_current: Math.max(0, Math.min(heartMax, Number(value) || 0)) });
  const setFriendship = (value) =>
    patchSystemData({ friendship_current: Math.max(0, Math.min(friendshipMax, Number(value) || 0)) });
  const toggleSpell = (index, used) => {
    // Un joueur peut utiliser un sort, mais seul le maître du jeu peut le recharger.
    if (!isGameMaster && !used) return;
    const next = spells.map((spell, spellIndex) =>
      spellIndex === index ? { ...spell, used } : spell
    );
    patchSystemData({ spells: next });
  };

  return (
    <>
      <section className="sheet-head">
        <div className="avatar" style={{ background: character.color || '#e8a33d' }}>
          {initials(character.name)}
        </div>
        <div className="sheet-id">
          <div className="row wrap gap-sm">
            <h2>{character.name}</h2>
            <span className="pill gold">🐾 Chaton</span>
            <span className="pill purple">{data.experience || 0} XP</span>
          </div>
          <div className="sub">
            {[data.childhood, character.player_name ? `Joueur : ${character.player_name}` : ''].filter(Boolean).join(' · ') ||
              'Fiche de chaton'}
          </div>
          <div className="sheet-badges">
            {character.player_display_name ? (
              <span className="pill purple">👤 {character.player_display_name}</span>
            ) : null}
            {character.proposed_to_id ? <span className="pill blue">✉ Proposition en attente</span> : null}
            {!character.player_id && !character.proposed_to_id ? <span className="pill">Fiche libre</span> : null}
            {data.talent ? <span className="pill">{data.talent}</span> : null}
            {data.gift ? <span className="pill blue">Don : {data.gift}</span> : null}
            {talents.length ? <span className="pill">{talents.length} talents</span> : null}
            {spells.length ? <span className="pill purple">{spells.length} sorts</span> : null}
          </div>
        </div>
      </section>

      <section className="abilities-row">
        {CATS_QUALITIES.map((quality) => (
          <div className="ability-box cats-quality-box" key={quality.key}>
            <div className="name">{quality.label}</div>
            <div className="score">{data[quality.key]}</div>
            <div className="mod">3d6 ≤ {data[quality.key]}</div>
          </div>
        ))}
      </section>

      <section className="combat-strip">
        <div className="combat-box">
          <div className="label">Cœurs</div>
          <div className="val">
            {data.heart_current}/{heartMax}
          </div>
          <div className="sub">Costaud + Malin</div>
        </div>
        <div className="combat-box">
          <div className="label">Amitié</div>
          <div className="val">
            {data.friendship_current}/{friendshipMax}
          </div>
          <div className="sub">Mignon</div>
        </div>
        <div className="combat-box">
          <div className="label">Talents</div>
          <div className="val">{talents.length}</div>
          <div className="sub">Apprentissages</div>
        </div>
        <div className="combat-box">
          <div className="label">Expérience</div>
          <div className="val">{data.experience || 0}</div>
          <div className="sub">Progression</div>
        </div>
      </section>

      <section className="hp-panel mb-2 cats-points-panel">
        <div className="cats-point-row">
          <div className="cats-point-block">
            <div className="cats-point-head">
              <span>❤ Points de cœur</span>
              <b>
                {data.heart_current} / {heartMax}
              </b>
            </div>
            <HpBar current={data.heart_current} max={heartMax} large />
            <div className="cats-point-controls">
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setHeart(data.heart_current - 1)}>
                −1
              </button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setHeart(data.heart_current + 1)}>
                +1
              </button>
            </div>
          </div>
          <div className="cats-point-block">
            <div className="cats-point-head">
              <span>🤝 Points d’amitié</span>
              <b>
                {data.friendship_current} / {friendshipMax}
              </b>
            </div>
            <HpBar current={data.friendship_current} max={friendshipMax} large />
            <div className="cats-point-controls">
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={() => setFriendship(data.friendship_current - 1)}
              >
                −1
              </button>
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={() => setFriendship(data.friendship_current + 1)}
              >
                +1
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="sheet-columns">
        <div>
          <section className="panel sheet-section">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">✦</span> Talents
              </div>
              <span className="pill">{talents.length}</span>
            </div>
            <div className="panel-body">
              {talents.length ? (
                <div className="cats-talent-list">
                  {talents.map((talent) => (
                    <span className="pill cats-talent" key={talent}>
                      {talent}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  Aucun talent enregistré.
                </p>
              )}
            </div>
          </section>

          <section className="panel sheet-section">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">✨</span> Sorts de miagie
              </div>
              <span className="muted tiny">
                {isGameMaster
                  ? 'Cliquez sur Recharger pour rendre un sort disponible.'
                  : 'Cliquez sur Utiliser pour marquer un sort comme utilisé.'}
              </span>
            </div>
            <div className="panel-body">
              {spells.length ? (
                spells.map((spell, index) => (
                  <div className={`feature cats-spell ${spell.used ? 'used' : ''}`} key={`${spell.name}-${index}`}>
                    <div className="feature-head">
                      <strong>{spell.name}</strong>
                      {spell.used ? (
                        <button
                          className="btn btn-ghost btn-sm"
                          type="button"
                          data-ability="spell"
                          data-index={index}
                          data-action="recharge"
                          disabled={saving || !isGameMaster}
                          title={isGameMaster ? undefined : 'Seul le maître du jeu peut recharger ce sort.'}
                          onClick={isGameMaster ? () => toggleSpell(index, false) : undefined}
                        >
                          ↺ Recharger
                        </button>
                      ) : (
                        <button
                          className="btn btn-ghost btn-sm"
                          type="button"
                          data-ability="spell"
                          data-index={index}
                          data-action="use"
                          disabled={saving}
                          onClick={() => toggleSpell(index, true)}
                        >
                          ✓ Utiliser
                        </button>
                      )}
                    </div>
                    <div className="src">
                      {[spell.voie, catsQualityLabel(data, spell.quality), `Difficulté ${spell.difficulty || 1}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    {spell.description ? <p>{spell.description}</p> : null}
                    {spell.used ? <span className="pill">Utilisé — repos nécessaire</span> : null}
                  </div>
                ))
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  Aucun sort de miagie enregistré.
                </p>
              )}
            </div>
          </section>

          <section className="panel sheet-section">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">🎒</span> Objets importants
              </div>
            </div>
            <div className="panel-body">
              {equipment.length ? (
                <table className="inventory">
                  <thead>
                    <tr>
                      <th>Objet</th>
                      <th className="qty">Qté</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {equipment.map((item, index) => (
                      <tr key={`${item.name}-${index}`}>
                        <td>{item.name || '—'}</td>
                        <td className="qty">{Number(item.qty || 0)}</td>
                        <td className="muted small">{item.notes || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  Aucun objet important enregistré.
                </p>
              )}
            </div>
          </section>
        </div>

        <div>
          <section className="panel sheet-section">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">❖</span> Identité
              </div>
            </div>
            <div className="panel-body">
              <div className="cats-identity">
                <div>
                  <span className="tiny muted">Enfance</span>
                  <strong>{data.childhood || '—'}</strong>
                </div>
                <div>
                  <span className="tiny muted">Don</span>
                  <strong>{data.gift || '—'}</strong>
                </div>
                <div>
                  <span className="tiny muted">Trait de caractère</span>
                  <strong>{data.trait || '—'}</strong>
                </div>
              </div>
              {Object.keys(CATS_VOIES).length ? (
                <p className="muted tiny" style={{ marginTop: 12, marginBottom: 0 }}>
                  Voies de miagie : {Object.keys(CATS_VOIES).join(', ')}.
                </p>
              ) : null}
            </div>
          </section>

          <section className="panel sheet-section">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">❖</span> Personnalité
              </div>
            </div>
            <div className="panel-body">
              <CatsPersonality character={character} />
            </div>
          </section>

          {isGameMaster && character.notes ? (
            <section className="panel sheet-section">
              <div className="panel-head">
                <div className="panel-title">
                  <span className="dot">✎</span> Notes du MJ
                </div>
              </div>
              <div className="panel-body">
                <div className="prose">{character.notes}</div>
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {formOpen ? (
        <CatsCharacterForm
          character={character}
          onClose={() => setFormOpen(false)}
          onSaved={() => refreshChrome()}
          onDeleted={() => refreshChrome()}
        />
      ) : null}

      {proposeOpen ? (
        <ProposeModal
          character={character}
          onClose={() => setProposeOpen(false)}
          onProposed={refresh}
        />
      ) : null}
    </>
  );
}

function CatsPersonality({ character }) {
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
