import { useEffect, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { HpBar } from '../components/HpBar.jsx';
import { initials } from '../lib/utils.js';
import { useToast } from '../components/ToastProvider.jsx';
import { CharacterForm } from './CharacterForm.jsx';
import { CatsCharacterForm } from './cats/CatsCharacterForm.jsx';
import { CyberpunkCharacterForm } from './cyberpunk/CyberpunkCharacterForm.jsx';
import { catsData, catsHeartMax } from '../systems/cats.js';
import { cyberpunkData, cyberpunkHpMax } from '../systems/cyberpunk.js';

function CharacterCard({ character, isCats, isCyberpunk, onOpen }) {
  const cyberpunk = cyberpunkData(character);
  const hpCurrent = isCats
    ? character.system_data?.heart_current ?? character.current_hp
    : isCyberpunk
      ? cyberpunk.hp_current
      : character.current_hp;
  const hpMax = isCats
    ? catsHeartMax(catsData(character))
    : isCyberpunk
      ? cyberpunkHpMax(cyberpunk)
      : character.max_hp;
  const subtitle = isCats
    ? character.system_data?.childhood || 'Chaton'
    : isCyberpunk
      ? [cyberpunk.role, character.player_name].filter(Boolean).join(' · ') || 'Edgerunner'
      : `${character.race || '—'} · ${character.class || '—'} ${character.level}`;
  return (
    <article
      className="char-card"
      style={{ '--char-color': character.color || '#d9b25e' }}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onOpen();
      }}
    >
      <div className="char-card-head">
        <div className="avatar" style={{ background: character.color || '#d9b25e' }}>
          {initials(character.name)}
        </div>
        <div>
          <h3>{character.name}</h3>
          <p>{subtitle}</p>
        </div>
      </div>
      <div className="char-badges">
        <span className="pill gold">
          {isCats ? '❤ ' : isCyberpunk ? '🌆 ' : 'Niv. '}
          {isCats ? hpCurrent : isCyberpunk ? cyberpunk.role : character.level}
        </span>
        {character.player_name ? <span className="pill purple">{character.player_name}</span> : null}
      </div>
      <div className="char-card-foot">
        <HpBar current={hpCurrent} max={hpMax} />
        <span className="small muted nowrap">
          {hpCurrent}/{hpMax} {isCats ? '❤' : 'PV'}
        </span>
      </div>
    </article>
  );
}

export function PlayerSpace() {
  const { api, campaignId, campaign, navigate, refreshKey, setHeader, user, refreshChrome, system } = useApp();
  const toast = useToast();
  const isCats = system?.id === 'cats';
  const isCyberpunk = system?.id === 'cyberpunk';
  const [characters, setCharacters] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = async () => {
    try {
      const list = await api.characters(campaignId);
      setCharacters(list);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setCharacters(null);
    setError(null);
    api
      .characters(campaignId)
      .then((list) => {
        if (!cancelled) setCharacters(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [api, campaignId, refreshKey]);

  useEffect(() => {
    setHeader({
      title: 'Mes fiches',
      subtitle: campaign?.title || '',
      actions: (
        <button className="btn btn-primary" type="button" onClick={() => setFormOpen(true)}>
          ＋ Nouvelle fiche
        </button>
      )
    });
  }, [campaign?.title, navigate, setHeader]);

  const mine = (characters || []).filter((character) => character.player_id === user?.id);
  const proposed = (characters || []).filter(
    (character) => character.proposed_to_id === user?.id && character.player_id !== user?.id
  );

  const act = async (character, action) => {
    setBusy(character.id);
    try {
      if (action === 'accept') {
        await api.acceptCharacter(character.id);
        toast('Fiche acceptée : elle vous appartient désormais.');
      } else {
        await api.refuseCharacter(character.id);
        toast('Fiche refusée.');
      }
      await refreshChrome();
      await load();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (error) {
    return (
      <div className="panel">
        <div className="empty">
          <div className="empty-icon">⚠</div>
          <div className="empty-title">Impossible de charger vos fiches</div>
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
      {proposed.length ? (
        <section className="panel proposed-panel">
          <div className="panel-head">
            <div className="panel-title">
              <span className="dot">✉</span> Fiches proposées par le maître de jeu
            </div>
            <span className="pill gold">{proposed.length}</span>
          </div>
          <div className="panel-body">
            <p className="muted small" style={{ marginTop: 0 }}>
              Acceptez une fiche pour l’incarner, ou refusez-la pour la laisser au maître de jeu.
            </p>
            <div className="proposal-list">
              {proposed.map((character) => (
                <div className="proposal-row" key={character.id}>
                  <div className="avatar" style={{ background: character.color || '#d9b25e' }}>
                    {initials(character.name)}
                  </div>
                  <div className="proposal-info">
                    <strong>{character.name}</strong>
                    <span className="small muted">
                      {isCats
                        ? character.system_data?.childhood || 'Chaton'
                        : isCyberpunk
                          ? [cyberpunkData(character).role, character.player_name].filter(Boolean).join(' · ') ||
                            'Edgerunner'
                          : `${character.race || '—'} · ${character.class || '—'} ${character.level}`}
                    </span>
                  </div>
                  <div className="row gap-sm wrap">
                    <button
                      className="btn btn-primary btn-sm"
                      type="button"
                      disabled={busy === character.id}
                      onClick={() => act(character, 'accept')}
                    >
                      ✓ Accepter
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      type="button"
                      disabled={busy === character.id}
                      onClick={() => act(character, 'refuse')}
                    >
                      Refuser
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {mine.length ? (
        <>
          <div className="section-heading">
            <h2>{isCats ? 'Mes chatons' : 'Mes personnages'}</h2>
            <span className="muted small">
              {mine.length} fiche{mine.length > 1 ? 's' : ''} dans {campaign?.title || 'cette campagne'}
            </span>
          </div>
          <div className="char-grid">
            {mine.map((character) => (
              <CharacterCard
                key={character.id}
                character={character}
                isCats={isCats}
                isCyberpunk={isCyberpunk}
                onOpen={() => navigate(`characters/${character.id}`)}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="panel">
          <div className="empty">
            <div className="empty-icon">♟</div>
            <div className="empty-title">Vous n’avez pas encore de fiche</div>
            <p className="muted">
              Créez votre personnage{isCats ? ' chaton' : isCyberpunk ? ' Cyberpunk RED' : ''} pour cette campagne. Le
              maître de jeu peut aussi vous proposer une fiche à accepter ci-dessus.
            </p>
            <button className="btn btn-primary" type="button" onClick={() => setFormOpen(true)}>
              Créer ma fiche
            </button>
          </div>
        </div>
      )}

      {formOpen ? (
        isCats ? (
          <CatsCharacterForm
            character={null}
            onClose={() => setFormOpen(false)}
            onSaved={async () => {
              await refreshChrome();
              await load();
            }}
          />
        ) : isCyberpunk ? (
          <CyberpunkCharacterForm
            character={null}
            onClose={() => setFormOpen(false)}
            onSaved={async () => {
              await refreshChrome();
              await load();
            }}
          />
        ) : (
          <CharacterForm
            character={null}
            onClose={() => setFormOpen(false)}
            onSaved={async () => {
              await refreshChrome();
              await load();
            }}
          />
        )
      ) : null}
    </>
  );
}
