import test from 'node:test';
import assert from 'node:assert/strict';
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
  setInitiativeScore,
  sortCombatants
} from '../initiative.js';

const stateWith = (combatants, currentId = null, round = 1) => ({ combatants, currentId, round });

test('sortCombatants trie par initiative décroissante puis par nom, sans muter', () => {
  const combatants = [
    { id: 'b', name: 'Zora', initiative: 15 },
    { id: 'c', name: 'Axel', initiative: 15 },
    { id: 'a', name: 'Bob', initiative: 20 }
  ];
  const sorted = sortCombatants(combatants);
  assert.deepEqual(sorted.map((item) => item.id), ['a', 'c', 'b']);
  assert.deepEqual(combatants.map((item) => item.id), ['b', 'c', 'a']);
});

test('parseInitiative fournit des valeurs par défaut et ignore un JSON invalide', () => {
  assert.deepEqual(parseInitiative(null), emptyInitiative());
  assert.deepEqual(parseInitiative('{}'), emptyInitiative());
  assert.deepEqual(parseInitiative('not json'), emptyInitiative());
  assert.deepEqual(
    parseInitiative('{"combatants":[],"round":"3","currentId":"x"}'),
    { combatants: [], currentId: 'x', round: 3 }
  );
  assert.equal(parseInitiative('{"combatants":[],"round":0}').round, 1);
  assert.equal(initiativeStorageKey(42), 'gamemaster.initiative.42');
});

test('createCombatant normalise nom, initiative et PV', () => {
  const combatant = createCombatant({ id: 'c1', name: '  Bob  ', value: '', hp: '', rng: () => 0.5 });
  assert.deepEqual(combatant, { id: 'c1', name: 'Bob', initiative: 11, hp: 0, down: false });
  assert.equal(createCombatant({ id: 'c2', name: '', value: '12.9', hp: '24', rng: () => 0 }).initiative, 12.9);
  assert.equal(createCombatant({ id: 'c3', name: '', value: '12.9', hp: '24', rng: () => 0 }).name, 'Combattant');
});

test('addCombatants ajoute la liste et élit le premier combattant courant', () => {
  const combatants = [{ id: 'a', name: 'A', initiative: 10 }];
  const next = addCombatants(stateWith([]), combatants);
  assert.equal(next.currentId, 'a');
  assert.equal(next.combatants.length, 1);
  const merged = addCombatants(next, [{ id: 'b', name: 'B', initiative: 5 }]);
  assert.equal(merged.currentId, 'a');
  assert.equal(merged.combatants.length, 2);
});

test('buildPartyCombatants applique les règles de chaque système et évite les doublons', () => {
  const characters = [
    { name: 'Elara', dex: 16, initiative_bonus: 1, current_hp: 24 },
    { name: 'Étincelle', system_data: { heart_current: 4 } },
    { name: 'Vex', system_data: { ref: 8, hp_current: 30 } },
    { name: 'Elara', dex: 10, current_hp: 5 }
  ];
  let id = 0;
  const idFactory = () => `p${++id}`;
  const rng = () => 0.5;

  id = 0;
  const dnd = buildPartyCombatants({
    characters: [characters[0]], systemId: 'dnd5e', rng, idFactory
  });
  assert.deepEqual(dnd, [{ id: 'p1', name: 'Elara', initiative: 15, hp: 24, down: false }]);

  id = 0;
  const cats = buildPartyCombatants({
    characters: [characters[1]], systemId: 'cats', rng, idFactory
  });
  assert.deepEqual(cats, [{ id: 'p1', name: 'Étincelle', initiative: 11, hp: 4, down: false }]);

  id = 0;
  const cyberpunk = buildPartyCombatants({
    characters: [characters[2]], systemId: 'cyberpunk', rng, idFactory
  });
  assert.deepEqual(cyberpunk, [{ id: 'p1', name: 'Vex', initiative: 14, hp: 30, down: false }]);

  const withExisting = buildPartyCombatants({
    characters: [{ name: 'Vex', system_data: { ref: 8 } }],
    systemId: 'cyberpunk',
    rng,
    idFactory,
    existing: [{ name: 'Vex' }]
  });
  assert.deepEqual(withExisting, []);
});

test('buildNpcCombatant distingue PV non suivis et détecte un PNJ déjà ajouté', () => {
  const rng = () => 0.5;
  const idFactory = () => 'n1';
  assert.deepEqual(
    buildNpcCombatant({ npc: { id: 7, name: 'Garde', current_hp: 0, max_hp: 45 }, rng, idFactory }),
    { id: 'n1', kind: 'npc', npcId: 7, name: 'Garde', initiative: 11, hp: 0, hpTracked: true, down: false }
  );
  assert.equal(
    buildNpcCombatant({ npc: { id: 8, name: 'Ombre', max_hp: 45 }, rng, idFactory }).hp,
    45
  );
  const untracked = buildNpcCombatant({ npc: { id: 9, name: 'Passant' }, rng, idFactory });
  assert.equal(untracked.hpTracked, false);
  assert.equal(untracked.hp, 0);

  const state = stateWith([{ id: 'n1', kind: 'npc', npcId: 7, name: 'Garde', initiative: 11 }]);
  assert.equal(isNpcAlreadyAdded(state, 7), true);
  assert.equal(isNpcAlreadyAdded(state, '7'), true);
  assert.equal(isNpcAlreadyAdded(state, 8), false);
});

test('buildNpcCombatant utilise la fiche système et le bonus d’initiative', () => {
  const rng = () => 0.5;
  const idFactory = () => 'n1';
  const roll = (npc, systemId) => buildNpcCombatant({ npc, rng, idFactory, systemId }).initiative;

  assert.equal(roll({ id: 1, name: 'Bob', system_data: { dex: 14 } }, 'dnd5e'), 25);
  assert.equal(roll({ id: 2, name: 'Vex', system_data: { ref: 8 } }, 'cyberpunk'), 14);
  assert.equal(roll({ id: 3, name: 'Fix', initiative_bonus: 3, system_data: { ref: 8 } }, 'cyberpunk'), 9);
  assert.equal(roll({ id: 4, name: 'Chat', system_data: { costaud: 5 } }, 'cats'), 11);
  assert.equal(roll({ id: 5, name: 'Nul', initiative_bonus: null, system_data: null }, 'dnd5e'), 11);
});

test('advanceTurn saute les combattants hors combat et incrémente le round', () => {
  const combatants = [
    { id: 'a', name: 'A', initiative: 20, down: false },
    { id: 'b', name: 'B', initiative: 15, down: true },
    { id: 'c', name: 'C', initiative: 10, down: false }
  ];
  assert.deepEqual(advanceTurn(stateWith(combatants, 'a')).currentId, 'c');
  const wrapped = advanceTurn(stateWith(combatants, 'c', 2));
  assert.equal(wrapped.currentId, 'a');
  assert.equal(wrapped.round, 3);
  assert.equal(advanceTurn(stateWith(combatants, null)).currentId, 'a');
  const allDown = stateWith(combatants.map((item) => ({ ...item, down: true })), 'a');
  assert.equal(advanceTurn(allDown), allDown);
});

test('setInitiativeScore ignore les valeurs invalides et tronque sans muter', () => {
  const original = stateWith([{ id: 'a', name: 'A', initiative: 12, down: false }], 'a');
  assert.deepEqual(setInitiativeScore(original, 'a', ''), { state: original, inputValue: '12' });
  assert.deepEqual(setInitiativeScore(original, 'a', 'abc'), { state: original, inputValue: '12' });
  assert.deepEqual(setInitiativeScore(original, 'a', '12.9'), { state: original, inputValue: '12' });

  const updated = setInitiativeScore(original, 'a', '-3.7');
  assert.equal(updated.inputValue, '-3');
  assert.equal(updated.state.combatants[0].initiative, -3);
  assert.equal(original.combatants[0].initiative, 12);
});

test('applyRowAction gère PV, hors combat et suppression du combattant courant', () => {
  const original = stateWith([
    { id: 'a', name: 'A', initiative: 20, hp: 10, down: false },
    { id: 'b', name: 'B', initiative: 15, hp: 5, down: true }
  ], 'a');
  assert.equal(applyRowAction(original, 'a', 'hp-minus').combatants[0].hp, 5);
  assert.equal(applyRowAction(original, 'a', 'hp-plus').combatants[0].hp, 15);
  assert.equal(applyRowAction(original, 'a', 'down').combatants[0].down, true);
  assert.equal(applyRowAction(original, 'a', 'unknown'), original);

  const removedCurrent = applyRowAction(original, 'a', 'remove');
  assert.equal(removedCurrent.combatants.length, 1);
  assert.equal(removedCurrent.currentId, null);
  const removedOther = applyRowAction(original, 'b', 'remove');
  assert.equal(removedOther.currentId, 'a');
  assert.equal(original.combatants.length, 2);
});

test('normalizeRound borne le round affiché', () => {
  assert.equal(normalizeRound(emptyInitiative()), 1);
  assert.equal(normalizeRound({ round: '4' }), 4);
  assert.equal(normalizeRound({ round: 0 }), 1);
});
