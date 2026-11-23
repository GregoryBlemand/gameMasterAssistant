import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { CATS_QUALITIES, catsData } from '../systems/cats.js';
import { CYBERPUNK_SKILLS, CYBERPUNK_STATS, cyberpunkData } from '../systems/cyberpunk.js';
import {
  appendHistory,
  catsDiceCount,
  formatDiceRoll,
  resolveCatsQuality,
  resolveCyberpunkRollInputs,
  rollCatsQuality,
  rollCyberpunkSkill,
  rollDice
} from '../lib/dice.js';
import {
  addCombatants,
  advanceTurn,
  applyRowAction,
  buildNpcCombatant,
  buildPartyCombatants,
  createCombatant,
  emptyInitiative,
  initiativeStorageKey,
  isNpcAlreadyAdded,
  normalizeRound,
  parseInitiative,
  setInitiativeScore as setScore,
  sortCombatants
} from '../lib/initiative.js';

const cpStatShort = (key) => CYBERPUNK_STATS.find((stat) => stat.key === key)?.short || String(key).toUpperCase();

const DICE = [4, 6, 8, 10, 12, 20, 100];

const newId = () => `c${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

const loadInitiative = (campaignId) =>
  parseInitiative(localStorage.getItem(initiativeStorageKey(campaignId)));

export function ToolsView() {
  const { api, campaignId, refreshKey, setHeader, toast, system } = useApp();
  const isCats = system?.id === 'cats';
  const isCyberpunk = system?.id === 'cyberpunk';
  const [characters, setCharacters] = useState([]);
  const [npcs, setNpcs] = useState([]);
  const [npcSelection, setNpcSelection] = useState('');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [initiative, setInitiative] = useState(() => loadInitiative(campaignId));
  const [catChar, setCatChar] = useState('');
  const [catQuality, setCatQuality] = useState('costaud');
  const [catFree, setCatFree] = useState(3);
  const [catModifier, setCatModifier] = useState('normal');
  const [catDifficulty, setCatDifficulty] = useState(1);
  const [catResult, setCatResult] = useState(null);
  const [cpChar, setCpChar] = useState('');
  const [cpSkill, setCpSkill] = useState('Perception');
  const [cpFreeStat, setCpFreeStat] = useState(5);
  const [cpFreeSkill, setCpFreeSkill] = useState(0);
  const [cpDifficulty, setCpDifficulty] = useState(13);
  const [cpResult, setCpResult] = useState(null);

  const countRef = useRef(null);
  const modRef = useRef(null);
  const nameRef = useRef(null);
  const valueRef = useRef(null);
  const hpRef = useRef(null);

  useEffect(() => {
    setHeader({
      title: 'Outils du MJ',
      subtitle: isCats
        ? 'Jets de qualité 3D6 et suivi d’initiative'
        : isCyberpunk
          ? 'Jets d10 + caractéristique + compétence et suivi d’initiative'
          : 'Lancer de dés et suivi d’initiative',
      actions: null
    });
  }, [isCats, isCyberpunk, setHeader]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [characterList, npcList] = await Promise.all([
          api.characters(campaignId),
          api.npcs(campaignId)
        ]);
        if (!cancelled) {
          setCharacters(characterList);
          setNpcs(npcList);
        }
      } catch (err) {
        if (!cancelled) toast(err.message, 'error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, campaignId, refreshKey, toast]);

  useEffect(() => {
    setInitiative(loadInitiative(campaignId));
    setNpcSelection('');
    // Évite de proposer les PNJ de la campagne précédente le temps du chargement.
    setNpcs([]);
  }, [campaignId]);

  const applyInitiative = (next) => {
    setInitiative(next);
    localStorage.setItem(initiativeStorageKey(campaignId), JSON.stringify(next));
  };

  /* ------------------------------------------------------------- Dés */

  const roll = (faces) => {
    const { rolls, base, mod, total } = rollDice({
      faces,
      count: countRef.current?.value,
      modifier: modRef.current?.value
    });
    const { formula, detail } = formatDiceRoll({ count: rolls.length, faces, modifier: mod, rolls });
    setResult({ total, formula, detail, base, mod });
    setHistory((items) => appendHistory(items, { total, formula, detail }));
  };

  /* ------------------------------------------------- Jets de qualité */

  const selectedCat = characters.find((character) => String(character.id) === String(catChar));
  const selectedSheet = selectedCat ? catsData(selectedCat) : null;
  const qualityValue = resolveCatsQuality({
    sheet: selectedSheet,
    qualityKey: catQuality,
    freeValue: catFree
  });
  const catDiceCount = catsDiceCount(catModifier);

  const rollQuality = () => {
    setCatResult({
      ...rollCatsQuality({ qualityValue, modifier: catModifier, difficulty: catDifficulty }),
      quality: CATS_QUALITIES.find((item) => item.key === catQuality)?.label || catQuality,
      qualityValue,
      name: selectedCat?.name || 'Valeur libre'
    });
  };

  /* ------------------------------------------------ Jets Cyberpunk RED */

  const selectedCp = characters.find((character) => String(character.id) === String(cpChar));
  const cpSheet = selectedCp ? cyberpunkData(selectedCp) : null;
  const cpInputs = resolveCyberpunkRollInputs({
    sheet: cpSheet,
    skill: cpSkill,
    freeStat: cpFreeStat,
    freeSkill: cpFreeSkill
  });
  const { statKey: cpStatKey, statValue: cpStatValue, skillValue: cpSkillValue } = cpInputs;

  const rollCyberpunk = () => {
    setCpResult({
      ...rollCyberpunkSkill({ statValue: cpStatValue, skillValue: cpSkillValue, difficulty: cpDifficulty }),
      stat: cpStatKey,
      statValue: cpStatValue,
      skillValue: cpSkillValue,
      skill: cpSkill,
      name: selectedCp?.name || 'Valeur libre'
    });
  };

  /* ------------------------------------------------------ Initiative */

  const addCombatant = (name, value, hp) => {
    const combatant = createCombatant({ id: newId(), name, value, hp });
    applyInitiative(addCombatants(initiative, [combatant]));
  };

  const handleAdd = () => {
    const nameEl = nameRef.current;
    if (!nameEl?.value.trim()) {
      nameEl?.focus();
      return;
    }
    addCombatant(nameEl.value, valueRef.current?.value ?? '', hpRef.current?.value ?? '');
    nameEl.value = '';
    if (valueRef.current) valueRef.current.value = '';
    if (hpRef.current) hpRef.current.value = '';
    nameEl.focus();
  };

  const addParty = () => {
    if (!characters.length) {
      toast('Aucun personnage dans cette campagne.', 'error');
      return;
    }

    const combatants = buildPartyCombatants({
      characters,
      systemId: system?.id,
      rng: Math.random,
      idFactory: newId,
      existing: initiative.combatants
    });
    applyInitiative(addCombatants(initiative, combatants));
  };

  const addNpc = () => {
    const npc = npcs.find((item) => String(item.id) === String(npcSelection));
    if (!npc) {
      toast('Sélectionnez un PNJ à ajouter.', 'error');
      return;
    }
    if (isNpcAlreadyAdded(initiative, npc.id)) {
      toast(`${npc.name} est déjà dans l'initiative.`, 'error');
      return;
    }

    const combatant = buildNpcCombatant({ npc, rng: Math.random, idFactory: newId, systemId: system?.id });
    applyInitiative(addCombatants(initiative, [combatant]));
    setNpcSelection('');
  };

  const nextTurn = () => applyInitiative(advanceTurn(initiative));

  const clearInitiative = () => applyInitiative(emptyInitiative());

  // Édition manuelle du score (jets réalisés IRL) : valeur vide ou invalide
  // ignorée, l'entier saisi est persisté et la liste est re-triée par `rows`.
  const editInitiativeScore = (combatant, rawValue, input) => {
    const { state, inputValue } = setScore(initiative, combatant.id, rawValue);
    if (input) input.value = inputValue;
    if (state !== initiative) applyInitiative(state);
  };

  const rowAction = (combatant, action) =>
    applyInitiative(applyRowAction(initiative, combatant.id, action));

  const rows = sortCombatants(initiative.combatants);
  const round = normalizeRound(initiative);

  return (
    <div className="tool-grid">
      {isCats ? (
        <section className="panel cats-roll-panel">
          <div className="panel-head">
            <div className="panel-title">
              <span className="dot">🐾</span> Jet de qualité <span className="pill">3D6</span>
            </div>
            <span className="muted tiny">Chaque dé ≤ la qualité compte comme un succès.</span>
          </div>
          <div className="panel-body">
            <div className="cats-roll-controls">
              <div className="field mini">
                <label htmlFor="cat-roll-char">Chaton</label>
                <select id="cat-roll-char" value={catChar} onChange={(event) => setCatChar(event.target.value)}>
                  <option value="">— Valeur libre —</option>
                  {characters.map((character) => (
                    <option key={character.id} value={character.id}>
                      {character.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field mini">
                <label htmlFor="cat-roll-quality">Qualité</label>
                <select id="cat-roll-quality" value={catQuality} onChange={(event) => setCatQuality(event.target.value)}>
                  {CATS_QUALITIES.map((quality) => (
                    <option key={quality.key} value={quality.key}>
                      {quality.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field mini">
                <label htmlFor="cat-roll-value">Valeur</label>
                {selectedSheet ? (
                  <div className="locked-field">
                    <strong>{qualityValue}</strong>
                    <span className="muted tiny">qualité de {selectedCat.name}</span>
                  </div>
                ) : (
                  <input
                    id="cat-roll-value"
                    type="number"
                    min="1"
                    max="5"
                    value={catFree}
                    onChange={(event) => setCatFree(event.target.value)}
                  />
                )}
              </div>
              <div className="field mini">
                <label htmlFor="cat-roll-difficulty">Difficulté</label>
                <select
                  id="cat-roll-difficulty"
                  value={catDifficulty}
                  onChange={(event) => setCatDifficulty(Number(event.target.value))}
                >
                  {[1, 2, 3, 4].map((value) => (
                    <option key={value} value={value}>
                      {value} succès
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="row wrap gap-sm mt-2">
              <div className="segmented" id="cat-roll-modifier">
                {[
                  ['disadvantage', 'Désavantage 2d6'],
                  ['normal', 'Normal 3d6'],
                  ['advantage', 'Avantage 4d6']
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={catModifier === value ? 'active' : ''}
                    onClick={() => setCatModifier(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button className="btn btn-primary" id="cat-roll" type="button" onClick={rollQuality}>
                🎲 Lancer {catDiceCount}d6
              </button>
            </div>

            <div className="dice-result cats-roll-result mt-2" id="cat-roll-result">
              {catResult ? (
                <>
                  <div className="cats-dice-row">
                    {catResult.rolls.map((value, index) => (
                      <span className={`cats-die ${value <= catResult.qualityValue ? 'success' : ''}`} key={index}>
                        {value}
                      </span>
                    ))}
                  </div>
                  <div className="cats-roll-summary">
                    <div className="dice-total">{catResult.successes}</div>
                    <div>
                      <div className="dice-formula">
                        succès · {catResult.quality} {catResult.qualityValue} · difficulté {catResult.difficulty}
                      </div>
                      <div className="row wrap gap-sm mt-1">
                        <span className={`pill ${catResult.success ? 'green' : 'red'}`}>
                          {catResult.success ? 'Réussi' : 'Échoué'}
                        </span>
                        {catResult.triple ? <span className="pill gold">Triple ! Un heureux imprévu.</span> : null}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="empty" style={{ padding: 10 }}>
                  <div className="empty-icon">🐱</div>
                  <div className="muted small">Choisissez un chaton et lancez les dés.</div>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {isCyberpunk ? (
        <section className="panel cats-roll-panel cp-roll-panel">
          <div className="panel-head">
            <div className="panel-title">
              <span className="dot">🌆</span> Jet de compétence <span className="pill">d10</span>
            </div>
            <span className="muted tiny">10 = critique explosif · 1 = échec critique.</span>
          </div>
          <div className="panel-body">
            <div className="cats-roll-controls cp-roll-controls">
              <div className="field mini">
                <label htmlFor="cp-roll-char">Personnage</label>
                <select id="cp-roll-char" value={cpChar} onChange={(event) => setCpChar(event.target.value)}>
                  <option value="">— Valeur libre —</option>
                  {characters.map((character) => (
                    <option key={character.id} value={character.id}>
                      {character.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field mini">
                <label htmlFor="cp-roll-skill">Compétence</label>
                <select id="cp-roll-skill" value={cpSkill} onChange={(event) => setCpSkill(event.target.value)}>
                  {Object.keys(CYBERPUNK_SKILLS).map((name) => (
                    <option key={name} value={name}>
                      {name} ({cpStatShort(CYBERPUNK_SKILLS[name])})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field mini">
                <label htmlFor="cp-roll-stat">Caractéristique</label>
                {cpSheet ? (
                  <div className="locked-field">
                    <strong>{cpStatValue}</strong>
                    <span className="muted tiny">
                      {cpStatShort(cpStatKey)} · {selectedCp.name}
                    </span>
                  </div>
                ) : (
                  <input
                    id="cp-roll-stat"
                    type="number"
                    min="0"
                    max="10"
                    value={cpFreeStat}
                    onChange={(event) => setCpFreeStat(event.target.value)}
                  />
                )}
              </div>
              <div className="field mini">
                <label htmlFor="cp-roll-skill-level">Niveau</label>
                {cpSheet ? (
                  <div className="locked-field">
                    <strong>{cpSkillValue}</strong>
                    <span className="muted tiny">compétence</span>
                  </div>
                ) : (
                  <input
                    id="cp-roll-skill-level"
                    type="number"
                    min="0"
                    max="10"
                    value={cpFreeSkill}
                    onChange={(event) => setCpFreeSkill(event.target.value)}
                  />
                )}
              </div>
              <div className="field mini">
                <label htmlFor="cp-roll-dv">Difficulté (DV)</label>
                <input
                  id="cp-roll-dv"
                  type="number"
                  min="1"
                  value={cpDifficulty}
                  onChange={(event) => setCpDifficulty(event.target.value)}
                />
              </div>
            </div>

            <div className="row wrap gap-sm mt-2">
              <span className="muted small">
                Total de base : <b>{cpStatValue + cpSkillValue}</b> ({cpStatShort(cpStatKey)} {cpStatValue} +{' '}
                {cpSkill} {cpSkillValue})
              </span>
              <div className="spacer" />
              <button className="btn btn-primary" id="cp-roll" type="button" onClick={rollCyberpunk}>
                🎲 Lancer 1d10
              </button>
            </div>

            <div className="dice-result cats-roll-result mt-2" id="cp-roll-result">
              {cpResult ? (
                <>
                  <div className="cats-dice-row">
                    {cpResult.rolls.map((value, index) => (
                      <span
                        className={`cats-die ${
                          index === 0 && cpResult.fumble ? 'fail' : index === 0 && value === 10 ? 'crit' : ''
                        }`.trim()}
                        key={index}
                      >
                        {value}
                      </span>
                    ))}
                  </div>
                  <div className="cats-roll-summary">
                    <div className="dice-total">{cpResult.total}</div>
                    <div>
                      <div className="dice-formula">
                        d10 ({cpResult.die}) + {cpStatShort(cpResult.stat)} {cpResult.statValue} + {cpResult.skill}{' '}
                        {cpResult.skillValue} · DV {cpResult.dv}
                      </div>
                      <div className="row wrap gap-sm mt-1">
                        <span className={`pill ${cpResult.success ? 'green' : 'red'}`}>
                          {cpResult.success ? 'Réussi' : 'Échoué'}
                        </span>
                        {cpResult.fumble ? <span className="pill red">Échec critique</span> : null}
                        {cpResult.exploding ? <span className="pill gold">Critique explosif</span> : null}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="empty" style={{ padding: 10 }}>
                  <div className="empty-icon">🌆</div>
                  <div className="muted small">Choisissez un personnage et une compétence, puis lancez le d10.</div>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      <section className="panel">
        <div className="panel-head">
          <div className="panel-title">
            <span className="dot">⚄</span> Lanceur de dés
          </div>
        </div>
        <div className="panel-body">
          <div className="dice-controls">
            <label htmlFor="dice-count">Dés</label>
            <input ref={countRef} id="dice-count" type="number" defaultValue={1} min="1" max="30" />
            <label htmlFor="dice-mod">Mod.</label>
            <input ref={modRef} id="dice-mod" type="number" defaultValue={0} />
          </div>
          <div className="dice-pool">
            {DICE.map((faces) => (
              <button className="die-btn" data-die={faces} type="button" key={faces} onClick={() => roll(faces)}>
                d{faces}
              </button>
            ))}
          </div>
          <div className="dice-result mt-2" id="dice-result">
            {result ? (
              <>
                <div className="dice-total">{result.total}</div>
                <div className="dice-formula">
                  {result.formula} · {result.detail}
                  {result.mod ? ` · base ${result.base}` : ''}
                </div>
              </>
            ) : (
              <div className="empty" style={{ padding: 10 }}>
                <div className="empty-icon">🎲</div>
                <div className="muted small">Choisissez un dé pour lancer.</div>
              </div>
            )}
          </div>
          <div className="dice-history" id="dice-history">
            {history.map((item, index) => (
              <div className="h" key={`${item.formula}-${item.total}-${index}`}>
                <span>
                  {item.formula} <span className="muted">· {item.detail}</span>
                </span>
                <b>{item.total}</b>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div className="panel-title">
            <span className="dot">⚔</span> Initiative <span className="pill gold" id="round-pill">Round {round}</span>
          </div>
          <div className="row gap-sm">
            <button className="btn btn-ghost btn-sm" id="init-party" type="button" onClick={addParty}>
              ＋ Groupe
            </button>
            <button className="btn btn-primary btn-sm" id="init-next" type="button" onClick={nextTurn}>
              Tour suivant →
            </button>
          </div>
        </div>
        <div className="panel-body">
          <div className="initiative-add">
            <input ref={nameRef} id="init-name" placeholder="Nom du combattant" onKeyDown={(event) => {
              if (event.key === 'Enter') handleAdd();
            }} />
            <input ref={valueRef} id="init-value" className="init-num" type="number" placeholder="Init." />
            <input ref={hpRef} id="init-hp" className="init-num" type="number" placeholder={isCats ? '❤' : 'PV'} min="0" />
            <button className="btn btn-primary" id="init-add" type="button" title="Ajouter (initiative aléatoire si vide)" onClick={handleAdd}>
              ＋
            </button>
          </div>
          <div className="initiative-add npc-add">
            <select
              id="init-npc"
              data-npc-picker
              value={npcSelection}
              onChange={(event) => setNpcSelection(event.target.value)}
            >
              <option value="">
                {npcs.length ? '— Choisir un PNJ de la campagne —' : 'Aucun PNJ dans cette campagne'}
              </option>
              {npcs.map((npc) => (
                <option key={npc.id} value={npc.id}>
                  {npc.name}
                </option>
              ))}
            </select>
            <button
              className="btn btn-primary"
              id="init-add-npc"
              data-add-npc
              type="button"
              onClick={addNpc}
              disabled={!npcs.length}
            >
              ＋ PNJ
            </button>
          </div>
          <div className="initiative-list" id="init-list">
            {rows.length ? (
              rows.map((combatant) => (
                <div
                  className={`init-row ${combatant.id === initiative.currentId ? 'turn' : ''} ${combatant.down ? 'down' : ''}`}
                  data-id={combatant.id}
                  data-kind={combatant.kind === 'npc' ? 'npc' : 'character'}
                  key={combatant.id}
                >
                  <input
                    className="init-val"
                    data-init-edit={combatant.id}
                    key={`${combatant.id}:${combatant.initiative}`}
                    type="number"
                    defaultValue={combatant.initiative}
                    aria-label={`Initiative de ${combatant.name}`}
                    title="Score d'initiative (Entrée pour valider, Échap pour annuler)"
                    autoComplete="off"
                    onFocus={(event) => event.currentTarget.select()}
                    onBlur={(event) => editInitiativeScore(combatant, event.currentTarget.value, event.currentTarget)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        event.currentTarget.blur();
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        event.currentTarget.value = String(combatant.initiative);
                        event.currentTarget.blur();
                      }
                    }}
                  />
                  <div className="init-name">
                    <div className="init-name-line">
                      <strong>{combatant.name}</strong>
                      {combatant.kind === 'npc' ? (
                        <span className="pill gold init-tag" data-npc-tag>
                          PNJ
                        </span>
                      ) : null}
                    </div>
                    <span>
                      {combatant.down
                        ? 'Hors combat'
                        : combatant.hpTracked === false
                          ? 'PV non suivis'
                          : `${combatant.hp ?? 0} ${isCats ? '❤' : 'PV'}`}
                    </span>
                  </div>
                  <div className="init-hp">
                    <button
                      className="btn btn-ghost btn-sm"
                      data-hp-minus
                      type="button"
                      title="-5 PV"
                      disabled={combatant.hpTracked === false}
                      onClick={() => rowAction(combatant, 'hp-minus')}
                    >
                      −5
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      data-hp-plus
                      type="button"
                      title="+5 PV"
                      disabled={combatant.hpTracked === false}
                      onClick={() => rowAction(combatant, 'hp-plus')}
                    >
                      +5
                    </button>
                    <button className="btn btn-ghost btn-sm" data-down type="button" title="Basculer hors combat" onClick={() => rowAction(combatant, 'down')}>
                      {combatant.down ? '↺' : '☠'}
                    </button>
                    <button className="btn btn-ghost btn-sm" data-remove type="button" title="Retirer" onClick={() => rowAction(combatant, 'remove')}>
                      ×
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="init-empty">Aucun combattant. Ajoutez le groupe ou un adversaire.</div>
            )}
          </div>
          <div className="row between mt-2">
            <button className="btn btn-ghost btn-sm" id="init-clear" type="button" onClick={clearInitiative}>
              Tout effacer
            </button>
            <span className="tiny muted">L’initiative est conservée pour cette campagne.</span>
          </div>
        </div>
      </section>
    </div>
  );
}
