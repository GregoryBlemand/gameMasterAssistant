import { useEffect, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { formatDate, initials } from '../lib/utils.js';
import { CAMPAIGN_STATUS, QUEST_STATUS, SCENE_STATUS } from '../lib/labels.js';
import { HpBar } from '../components/HpBar.jsx';
import { catsData, catsFriendshipMax, catsHeartMax } from '../systems/cats.js';
import { cyberpunkData, cyberpunkHpMax, cyberpunkHumanityMax } from '../systems/cyberpunk.js';

function Pill({ map, status }) {
  const value = map[status];
  if (!value) return null;
  return <span className={`pill ${value.css}`}>{value.label}</span>;
}

export function DashboardView() {
  const { api, campaignId, navigate, refreshKey, setHeader, campaign: currentCampaign, system } = useApp();
  const isCats = system?.id === 'cats';
  const isCyberpunk = system?.id === 'cyberpunk';
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    setHeader({ title: 'Tableau de bord', subtitle: currentCampaign?.title || '', actions: null });

    (async () => {
      try {
        const overview = await api.overview(campaignId);
        if (cancelled) return;
        setData(overview);
        setHeader({
          title: 'Tableau de bord',
          subtitle: overview.campaign.title,
          actions: (
            <>
              <button className="btn btn-ghost" type="button" onClick={() => navigate('characters')}>
                ♟ {isCats ? 'Chatons' : isCyberpunk ? 'L’équipe' : 'Personnages'}
              </button>
              <button className="btn btn-primary" type="button" onClick={() => navigate('adventure')}>
                Ouvrir la trame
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
  }, [api, campaignId, currentCampaign?.title, isCats, isCyberpunk, navigate, refreshKey, setHeader]);
  if (error) {
    return (
      <div className="panel">
        <div className="empty">
          <div className="empty-icon">⚠</div>
          <div className="empty-title">Impossible de charger cette page</div>
          <p className="muted">{error}</p>
          <button className="btn btn-primary" type="button" onClick={() => navigate('dashboard')}>
            Réessayer
          </button>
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

  const { campaign, counts, characters, currentScene, activeQuests, lastNote } = data;

  return (
    <>
      <section className="hero">
        <div className="hero-eyebrow">Aventure en cours</div>
        <h2 className="hero-title">{campaign.title}</h2>
        <p className="hero-desc">{campaign.description || 'Aucune description pour le moment.'}</p>
        <div className="hero-meta">
          <Pill map={CAMPAIGN_STATUS} status={campaign.status} />
          {system ? (
            <span className="pill blue">
              {system.icon} {system.short_label || system.label}
            </span>
          ) : null}
          {campaign.setting ? <span className="pill">📍 {campaign.setting}</span> : null}
          {campaign.level_range ? <span className="pill">⚔ {campaign.level_range}</span> : null}
          <span className="pill">
            {counts.characters} joueur{counts.characters > 1 ? 's' : ''}
          </span>
        </div>
      </section>

      <section className="kpi-grid">
        <div className="kpi">
          <div className="kpi-value">{counts.characters}</div>
          <div className="kpi-label">{isCats ? 'Chatons' : isCyberpunk ? 'Équipe' : 'Personnages'}</div>
        </div>
        <div className="kpi">
          <div className="kpi-value">{counts.npcs}</div>
          <div className="kpi-label">PNJ</div>
        </div>
        <div className="kpi">
          <div className="kpi-value">
            {counts.scenesDone}/{counts.scenes}
          </div>
          <div className="kpi-label">Scènes jouées</div>
        </div>
        <div className="kpi">
          <div className="kpi-value">{counts.questsActive}</div>
          <div className="kpi-label">Quêtes actives</div>
        </div>
      </section>

      <div className="dash-grid">
        <div className="grid">
          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">◆</span> Scène en cours
              </div>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => navigate('adventure')}>
                Toute la trame
              </button>
            </div>
            <div className="panel-body">
              {currentScene ? (
                <div className="current-scene">
                  <div className="row wrap gap-sm mb-1">
                    <Pill map={SCENE_STATUS} status={currentScene.status} />
                    {currentScene.location ? <span className="pill">📍 {currentScene.location}</span> : null}
                  </div>
                  <h3>{currentScene.title}</h3>
                  <p className="soft small">{currentScene.summary || ''}</p>
                  {currentScene.content ? (
                    <p className="muted small" style={{ marginTop: 8 }}>
                      {currentScene.content.slice(0, 260)}
                      {currentScene.content.length > 260 ? '…' : ''}
                    </p>
                  ) : null}
                  <button className="btn btn-ghost btn-sm mt-1" type="button" onClick={() => navigate('adventure')}>
                    Voir la scène →
                  </button>
                </div>
              ) : (
                <div className="empty" style={{ padding: 24 }}>
                  <div className="empty-icon">🗺</div>
                  <div className="empty-title">Aucune scène en cours</div>
                  <p className="muted">Construisez la trame de votre aventure.</p>
                </div>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">♟</span> Le groupe
              </div>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => navigate('characters')}>
                Toutes les fiches
              </button>
            </div>
            <div className="panel-body">
              <div className="party-strip">
                {characters.length ? (
                  characters.map((character) => {
                    if (isCats) {
                      const sheet = catsData(character);
                      const heartMax = catsHeartMax(sheet);
                      const friendshipMax = catsFriendshipMax(sheet);
                      return (
                        <div
                          key={character.id}
                          className="party-chip"
                          data-char={character.id}
                          onClick={() => navigate(`characters/${character.id}`)}
                        >
                          <div className="avatar" style={{ background: character.color || '#e8a33d' }}>
                            {initials(character.name)}
                          </div>
                          <div className="who">
                            <strong>{character.name}</strong>
                            <span>
                              {[sheet.childhood, character.player_name].filter(Boolean).join(' · ') || 'Chaton'}
                            </span>
                          </div>
                          <div className="hp-mini cats-party-points">
                            <div className="hp-mini-top">
                              <span>❤</span>
                              <span>
                                {sheet.heart_current}/{heartMax}
                              </span>
                            </div>
                            <HpBar current={sheet.heart_current} max={heartMax} />
                            <div className="hp-mini-top">
                              <span>🤝</span>
                              <span>
                                {sheet.friendship_current}/{friendshipMax}
                              </span>
                            </div>
                            <HpBar current={sheet.friendship_current} max={friendshipMax} />
                          </div>
                        </div>
                      );
                    }

                    if (isCyberpunk) {
                      const sheet = cyberpunkData(character);
                      const hpMax = cyberpunkHpMax(sheet);
                      const humanityMax = cyberpunkHumanityMax(sheet);
                      return (
                        <div
                          key={character.id}
                          className="party-chip cp-party-chip"
                          data-char={character.id}
                          onClick={() => navigate(`characters/${character.id}`)}
                        >
                          <div className="avatar" style={{ background: character.color || '#e05a5a' }}>
                            {initials(character.name)}
                          </div>
                          <div className="who">
                            <strong>{character.name}</strong>
                            <span>
                              {[sheet.role, `SP ${sheet.armor ?? 0}`, character.player_name]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </div>
                          <div className="hp-mini cats-party-points">
                            <div className="hp-mini-top">
                              <span>❤</span>
                              <span>
                                {sheet.hp_current}/{hpMax}
                              </span>
                            </div>
                            <HpBar current={sheet.hp_current} max={hpMax} />
                            <div className="hp-mini-top">
                              <span>🧠</span>
                              <span>
                                {sheet.humanity_current}/{humanityMax}
                              </span>
                            </div>
                            <HpBar current={sheet.humanity_current} max={humanityMax} />
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={character.id}
                        className="party-chip"
                        data-char={character.id}
                        onClick={() => navigate(`characters/${character.id}`)}
                      >
                        <div className="avatar" style={{ background: character.color || '#d9b25e' }}>
                          {initials(character.name)}
                        </div>
                        <div className="who">
                          <strong>{character.name}</strong>
                          <span>
                            {character.race || ''} · {character.class || ''} {character.level}
                            {character.player_name ? ` · ${character.player_name}` : ''}
                          </span>
                        </div>
                        <div className="hp-mini">
                          <div className="hp-mini-top">
                            <span>PV</span>
                            <span>
                              {character.current_hp}/{character.max_hp}
                            </span>
                          </div>
                          <HpBar current={character.current_hp} max={character.max_hp} />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="empty" style={{ padding: 24 }}>
                    <div className="empty-icon">♟</div>
                    <div className="empty-title">Aucun personnage</div>
                    <p className="muted">Ajoutez les fiches de vos joueurs.</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        <div className="grid">
          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">✦</span> Quêtes en cours
              </div>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => navigate('adventure/quetes')}>
                Gérer
              </button>
            </div>
            <div className="panel-body tight" style={{ padding: '14px 18px' }}>
              {activeQuests.length ? (
                activeQuests.slice(0, 6).map((quest) => (
                  <div key={quest.id} className="quest-mini">
                    <span
                      className="q-dot"
                      style={{ background: quest.status === 'active' ? 'var(--gold)' : 'var(--blue)' }}
                    />
                    <div>
                      <strong>{quest.title}</strong>
                      {quest.description ? <p>{quest.description}</p> : null}
                    </div>
                    <Pill map={QUEST_STATUS} status={quest.status} />
                  </div>
                ))
              ) : (
                <div className="empty" style={{ padding: 24 }}>
                  <div className="empty-icon">✦</div>
                  <div className="empty-title">Aucune quête active</div>
                </div>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <span className="dot">✎</span> Dernière session
              </div>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => navigate('adventure/notes')}>
                Journal
              </button>
            </div>
            <div className="panel-body">
              {lastNote ? (
                <>
                  <div className="small muted mb-1">
                    {lastNote.session_date ? formatDate(lastNote.session_date) : 'Dernière note'}
                  </div>
                  <h3 style={{ fontSize: 18, marginBottom: 8 }}>{lastNote.title}</h3>
                  <div className="note-preview">{lastNote.content || ''}</div>
                </>
              ) : (
                <div className="empty" style={{ padding: 24 }}>
                  <div className="empty-icon">✎</div>
                  <div className="empty-title">Aucune note de session</div>
                  <p className="muted">Consignez le récit de vos parties.</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
