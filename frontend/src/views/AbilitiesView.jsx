import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { SPELL_LEVEL_LABEL } from '../lib/labels.js';
import { singularKindLabel } from '../systems/index.js';
import { catsQualityLabel } from '../systems/cats.js';

export function AbilitiesView() {
  const { api, campaignId, navigate, refreshKey, setHeader, system } = useApp();
  const [abilities, setAbilities] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [character, setCharacter] = useState('all');
  const isCats = system?.id === 'cats';
  const isCyberpunk = system?.id === 'cyberpunk';
  const kinds = system?.ability_kinds || [];

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const list = await api.abilities(campaignId);
        if (cancelled) return;
        setAbilities(list);
        const characters = new Set(list.map((item) => item.character_id));
        setHeader({
          title: isCats ? 'Talents & miagie' : isCyberpunk ? 'Capacités & cyberware' : 'Capacités & sorts',
          subtitle: `${list.length} entrée${list.length > 1 ? 's' : ''} · ${characters.size} ${
            isCats ? 'chaton' : 'personnage'
          }${characters.size > 1 ? 's' : ''}`,
          actions: (
            <button className="btn btn-ghost" data-act="characters" type="button" onClick={() => navigate('characters')}>
              ♟ {isCats ? 'Voir les chatons' : isCyberpunk ? 'Voir l’équipe' : 'Voir les fiches'}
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
  }, [api, campaignId, isCats, isCyberpunk, navigate, refreshKey, setHeader]);

  const characters = useMemo(() => {
    const map = new Map();
    for (const ability of abilities || []) {
      if (!map.has(ability.character_id)) {
        map.set(ability.character_id, { name: ability.character_name, color: ability.character_color });
      }
    }
    return map;
  }, [abilities]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (abilities || []).filter((ability) => {
      if (kind !== 'all' && ability.kind !== kind) return false;
      if (character !== 'all' && String(ability.character_id) !== String(character)) return false;
      if (!term) return true;
      const haystack = [
        ability.name,
        ability.description,
        ability.character_name,
        ability.school,
        ability.source,
        ability.voie,
        ability.quality,
        ability.difficulty,
        ability.humanity_cost
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [abilities, character, kind, search]);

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

  if (!abilities) {
    return (
      <div className="empty">
        <div className="empty-icon">⏳</div>
        <div className="empty-title">Chargement…</div>
      </div>
    );
  }

  return (
    <>
      <div className="filter-bar">
        <input
          className="search"
          id="ab-search"
          type="search"
          placeholder={
            isCats
              ? 'Rechercher un talent, un sort de miagie…'
              : isCyberpunk
                ? 'Rechercher une capacité, un implant, un rôle…'
                : 'Rechercher une capacité, un sort, une description…'
          }
          value={search}
          onInput={(event) => setSearch(event.target.value)}
        />
        <div className="segmented" id="ab-kind">
          {[['all', 'Tout'], ...kinds.map((item) => [item.id, item.label])].map(([value, label]) => (
            <button
              key={value}
              type="button"
              data-kind={value}
              className={kind === value ? 'active' : ''}
              onClick={() => setKind(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          id="ab-char"
          style={{ maxWidth: 220 }}
          value={character}
          onChange={(event) => setCharacter(event.target.value)}
        >
          <option value="all">{isCats ? 'Toute la bande' : isCyberpunk ? 'Toute l’équipe' : 'Tout le groupe'}</option>
          {[...characters.entries()].map(([id, item]) => (
            <option key={id} value={id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      <div className="row between mb-2">
        <span className="muted small" id="ab-count">
          {filtered.length} résultat{filtered.length > 1 ? 's' : ''} sur {abilities.length}
        </span>
        <span className="muted tiny">
          Astuce : cliquez sur un nom de {isCats ? 'chaton' : 'personnage'} pour ouvrir sa fiche.
        </span>
      </div>

      <div className="ability-grid" id="ab-list">
        {filtered.length ? (
          filtered.map((ability, index) => (
            <AbilityCard
              key={`${ability.character_id}-${ability.kind}-${ability.name}-${index}`}
              ability={ability}
              isCats={isCats}
              isCyberpunk={isCyberpunk}
              onOpenCharacter={() => navigate(`characters/${ability.character_id}`)}
            />
          ))
        ) : (
          <div className="panel" style={{ gridColumn: '1/-1' }}>
            <div className="empty">
              <div className="empty-icon">✦</div>
              <div className="empty-title">Aucune entrée trouvée</div>
              <p className="muted">
                Modifiez vos filtres ou ajoutez des{' '}
                {isCats ? 'talents et sorts' : isCyberpunk ? 'capacités de rôle et cyberware' : 'capacités'} aux fiches.
              </p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function AbilityCard({ ability, isCats, isCyberpunk, onOpenCharacter }) {
  const isSpell = ability.kind === 'spell';
  const tags = [];

  if (isCyberpunk) {
    if (ability.kind === 'cyberware') {
      tags.push(
        <span className="pill red" key="humanity">
          −{Number(ability.humanity_cost || 0)} humanité
        </span>
      );
      tags.push(<span className="pill" key="source">Cyberware</span>);
    } else {
      tags.push(<span className="pill gold" key="role">{ability.source || 'Rôle'}</span>);
    }
  } else if (isCats) {
    if (isSpell) {
      if (ability.voie) tags.push(<span className="pill" key="voie">{ability.voie}</span>);
      if (ability.quality) {
        tags.push(
          <span className="pill blue" key="quality">
            {catsQualityLabel(null, ability.quality)}
          </span>
        );
      }
      if (ability.difficulty) tags.push(<span className="pill" key="difficulty">Difficulté {ability.difficulty}</span>);
      tags.push(
        <span className={`pill ${ability.used ? 'red' : 'green'}`} key="used">
          {ability.used ? 'Utilisé' : 'Disponible'}
        </span>
      );
    } else {
      tags.push(<span className="pill" key="source">{ability.source || 'Talent'}</span>);
    }
  } else if (isSpell) {
    tags.push(
      <span className="pill" key="level">
        {SPELL_LEVEL_LABEL[ability.spell_level] || `Niv. ${ability.spell_level}`}
      </span>
    );
    if (ability.school) tags.push(<span className="pill" key="school">{ability.school}</span>);
    if (ability.casting_time) tags.push(<span className="pill" key="time">⏱ {ability.casting_time}</span>);
    if (ability.range) tags.push(<span className="pill" key="range">➶ {ability.range}</span>);
    if (ability.concentration) tags.push(<span className="pill blue" key="conc">Concentration</span>);
    if (ability.ritual) tags.push(<span className="pill purple" key="ritual">Rituel</span>);
    if (ability.prepared === false) tags.push(<span className="pill" key="prepared">Non préparé</span>);
    tags.push(
      <span className={`pill ${ability.used ? 'red' : 'green'}`} key="used">
        {ability.used ? 'Utilisé' : 'Disponible'}
      </span>
    );
  } else {
    if (ability.uses) tags.push(<span className="pill" key="uses">{ability.uses}</span>);
    if (ability.source) tags.push(<span className="pill" key="source">{ability.source}</span>);
    tags.push(
      <span className={`pill ${ability.used ? 'red' : 'green'}`} key="used">
        {ability.used ? 'Utilisé' : 'Disponible'}
      </span>
    );
  }

  const kindLabel = singularKindLabel(ability.kind);

  return (
    <article
      className={`ability-card ${isSpell ? 'spell-card' : ''}`}
      style={{ '--char-color': ability.character_color || '#d9b25e' }}
    >
      <div className="ab-head">
        <h3>{ability.name}</h3>
        <span className={`kind-tag ${isSpell ? 'spell' : ''}`}>{kindLabel}</span>
      </div>
      <div className="owner">
        {isCats ? 'de' : 'pour'}{' '}
        <b
          data-open-char={ability.character_id}
          style={{ cursor: 'pointer', textDecoration: 'underline dotted' }}
          onClick={onOpenCharacter}
        >
          {ability.character_name}
        </b>
      </div>
      {ability.description ? <p>{ability.description}</p> : null}
      <div className="tags">{tags}</div>
    </article>
  );
}
