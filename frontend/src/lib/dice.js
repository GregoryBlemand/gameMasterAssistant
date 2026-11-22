import { cyberpunkSkillLevel, cyberpunkSkillStat } from '../systems/cyberpunk.js';
import { fmtMod } from './utils.js';

export function parseNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function rollDice({ faces, count, modifier = 0, rng = Math.random }) {
  const diceCount = clamp(parseNumber(count, 1), 1, 30);
  const mod = parseNumber(modifier, 0);
  const rolls = Array.from({ length: diceCount }, () => 1 + Math.floor(rng() * faces));
  const base = rolls.reduce((sum, value) => sum + value, 0);
  return { rolls, base, mod, total: base + mod };
}

export function formatDiceRoll({ count, faces, modifier = 0, rolls = [] }) {
  const mod = parseNumber(modifier, 0);
  return {
    formula: `${count}d${faces}${mod ? ` ${fmtMod(mod)}` : ''}`,
    detail: `[${rolls.join(', ')}]`
  };
}

export function appendHistory(history, entry, limit = 12) {
  return [entry, ...history].slice(0, limit);
}

export function catsDiceCount(modifier) {
  if (modifier === 'advantage') return 4;
  if (modifier === 'disadvantage') return 2;
  return 3;
}

export function resolveCatsQuality({ sheet = null, qualityKey, freeValue }) {
  const raw = sheet ? sheet[qualityKey] : freeValue;
  return clamp(parseNumber(raw, 1), 1, 5);
}

export function rollCatsQuality({ qualityValue, modifier = 'normal', difficulty, rng = Math.random }) {
  const rolls = Array.from({ length: catsDiceCount(modifier) }, () => 1 + Math.floor(rng() * 6));
  const successes = rolls.filter((value) => value <= qualityValue).length;
  const dv = clamp(parseNumber(difficulty, 1), 1, 4);
  const triple = rolls.length === 3 && rolls.every((value) => value === rolls[0]);
  return { rolls, successes, difficulty: dv, triple, success: successes >= dv };
}

export function resolveCyberpunkRollInputs({ sheet = null, skill, freeStat, freeSkill }) {
  const statKey = cyberpunkSkillStat(skill);
  return {
    statKey,
    statValue: sheet ? Math.max(0, parseNumber(sheet[statKey], 0)) : Math.max(0, parseNumber(freeStat, 0)),
    skillValue: sheet ? cyberpunkSkillLevel(sheet, skill) : Math.max(0, parseNumber(freeSkill, 0))
  };
}

export function rollCyberpunkSkill({ statValue, skillValue, difficulty, rng = Math.random }) {
  const rolls = [1 + Math.floor(rng() * 10)];
  let die = rolls[0];
  const fumble = die === 1;
  let exploding = die === 10;

  if (fumble) {
    // Échec critique : le second d10 est soustrait au résultat.
    const penalty = 1 + Math.floor(rng() * 10);
    rolls.push(penalty);
    die -= penalty;
  } else {
    // Critique : chaque 10 fait relancer un d10 et s'ajoute au total.
    while (exploding) {
      const extra = 1 + Math.floor(rng() * 10);
      rolls.push(extra);
      die += extra;
      exploding = extra === 10;
    }
  }

  const total = die + statValue + skillValue;
  // `Number('') || 13` et `Number(0) || 13` sont la règle historique de l'UI.
  const dv = Math.max(1, parseNumber(difficulty || 13, 13));
  return {
    rolls,
    die,
    fumble,
    exploding: rolls.length > 1 && !fumble,
    total,
    dv,
    success: !fumble && total >= dv
  };
}
