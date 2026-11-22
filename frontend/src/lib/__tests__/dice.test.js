import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendHistory,
  catsDiceCount,
  clamp,
  formatDiceRoll,
  parseNumber,
  resolveCatsQuality,
  resolveCyberpunkRollInputs,
  rollCatsQuality,
  rollCyberpunkSkill,
  rollDice
} from '../dice.js';

const sequence = (...values) => {
  let index = 0;
  return () => values[index++];
};

test('parseNumber et clamp figent la conversion des champs de formulaire', () => {
  assert.equal(parseNumber('12'), 12);
  assert.equal(parseNumber(''), 0);
  assert.equal(parseNumber('abc', 7), 7);
  assert.equal(parseNumber(null, 3), 0);
  assert.equal(parseNumber(undefined, 3), 3);
  assert.equal(clamp(31, 1, 30), 30);
  assert.equal(clamp(-2, 1, 30), 1);
});

test('rollDice borne le nombre de dés, applique le modificateur et injecte le rng', () => {
  assert.deepEqual(rollDice({ faces: 20, count: 0, rng: () => 0.5 }), {
    rolls: [11], base: 11, mod: 0, total: 11
  });
  assert.deepEqual(rollDice({ faces: 20, count: 31, rng: () => 0.5 }), {
    rolls: Array(30).fill(11), base: 330, mod: 0, total: 330
  });
  const roll = rollDice({ faces: 20, count: 3, modifier: -2, rng: sequence(0, 0.5, 0.999) });
  assert.deepEqual(roll.rolls, [1, 11, 20]);
  assert.equal(roll.base, 32);
  assert.equal(roll.total, 30);
  assert.equal(roll.mod, -2);
});

test('formatDiceRoll produit la formule et le détail affichés', () => {
  assert.deepEqual(formatDiceRoll({ count: 2, faces: 6, rolls: [3, 5] }), {
    formula: '2d6', detail: '[3, 5]'
  });
  assert.deepEqual(formatDiceRoll({ count: 1, faces: 20, modifier: -1, rolls: [7] }), {
    formula: '1d20 -1', detail: '[7]'
  });
  assert.deepEqual(formatDiceRoll({ count: 2, faces: 10, modifier: 2, rolls: [4, 6] }), {
    formula: '2d10 +2', detail: '[4, 6]'
  });
});

test('appendHistory garde les 12 derniers jets, le plus récent en tête', () => {
  const history = Array.from({ length: 12 }, (_, index) => ({ total: index }));
  const next = appendHistory(history, { total: 99 });
  assert.equal(next.length, 12);
  assert.equal(next[0].total, 99);
  assert.equal(next[11].total, 10);
  assert.equal(history.length, 12);
});

test('catsDiceCount traduit l’avantage et le désavantage', () => {
  assert.equal(catsDiceCount('advantage'), 4);
  assert.equal(catsDiceCount('disadvantage'), 2);
  assert.equal(catsDiceCount('normal'), 3);
  assert.equal(catsDiceCount(undefined), 3);
});

test('resolveCatsQuality lit la fiche ou la valeur libre et borne entre 1 et 5', () => {
  assert.equal(resolveCatsQuality({ sheet: { costaud: 4 }, qualityKey: 'costaud', freeValue: 1 }), 4);
  assert.equal(resolveCatsQuality({ sheet: { costaud: 0 }, qualityKey: 'costaud', freeValue: 1 }), 1);
  assert.equal(resolveCatsQuality({ sheet: null, qualityKey: 'costaud', freeValue: 7 }), 5);
  assert.equal(resolveCatsQuality({ sheet: null, qualityKey: 'costaud', freeValue: '' }), 1);
});

test('rollCatsQuality compte les succès, applique la difficulté et détecte le triple', () => {
  const roll = rollCatsQuality({
    qualityValue: 3,
    difficulty: 2,
    rng: sequence(1 / 6, 3 / 6, 0)
  });
  assert.deepEqual(roll.rolls, [2, 4, 1]);
  assert.equal(roll.successes, 2);
  assert.equal(roll.difficulty, 2);
  assert.equal(roll.success, true);
  assert.equal(roll.triple, false);

  const impossible = rollCatsQuality({ qualityValue: 2, difficulty: 4, rng: () => 0 });
  assert.equal(impossible.successes, 3);
  assert.equal(impossible.success, false);

  const triple = rollCatsQuality({ qualityValue: 5, difficulty: 1, rng: () => 4 / 6 });
  assert.equal(triple.triple, true);

  const advantage = rollCatsQuality({
    qualityValue: 5, modifier: 'advantage', difficulty: 1, rng: () => 4 / 6
  });
  assert.equal(advantage.rolls.length, 4);
  assert.equal(advantage.triple, false);

  assert.equal(rollCatsQuality({ qualityValue: 5, difficulty: 0, rng: () => 0 }).difficulty, 1);
});

test('resolveCyberpunkRollInputs récupère statistique et niveau depuis la fiche ou la valeur libre', () => {
  const sheet = { int: 7, skills: [{ name: 'Informatique', level: 6 }] };
  assert.deepEqual(
    resolveCyberpunkRollInputs({ sheet, skill: 'Informatique', freeStat: 1, freeSkill: 2 }),
    { statKey: 'int', statValue: 7, skillValue: 6 }
  );
  assert.deepEqual(
    resolveCyberpunkRollInputs({ sheet: null, skill: 'Informatique', freeStat: '-3', freeSkill: '' }),
    { statKey: 'int', statValue: 0, skillValue: 0 }
  );
});

test('rollCyberpunkSkill gère explosion, fumble et bornes de difficulté', () => {
  const critical = rollCyberpunkSkill({
    statValue: 7, skillValue: 6, difficulty: 13, rng: sequence(0.9, 0.9, 0.5)
  });
  assert.deepEqual(critical.rolls, [10, 10, 6]);
  assert.equal(critical.die, 26);
  assert.equal(critical.total, 39);
  assert.equal(critical.exploding, true);
  assert.equal(critical.fumble, false);
  assert.equal(critical.success, true);

  const fumble = rollCyberpunkSkill({
    statValue: 7, skillValue: 6, difficulty: 13, rng: sequence(0, 0.2)
  });
  assert.deepEqual(fumble.rolls, [1, 3]);
  assert.equal(fumble.die, -2);
  assert.equal(fumble.fumble, true);
  assert.equal(fumble.exploding, false);
  assert.equal(fumble.success, false);

  assert.equal(rollCyberpunkSkill({ statValue: 0, skillValue: 0, difficulty: '', rng: () => 0.5 }).dv, 13);
  assert.equal(rollCyberpunkSkill({ statValue: 0, skillValue: 0, difficulty: 0, rng: () => 0.5 }).dv, 13);
  assert.equal(rollCyberpunkSkill({ statValue: 0, skillValue: 0, difficulty: -2, rng: () => 0.5 }).dv, 1);
  assert.equal(rollCyberpunkSkill({ statValue: 0, skillValue: 0, difficulty: 15, rng: () => 0.5 }).dv, 15);
});
