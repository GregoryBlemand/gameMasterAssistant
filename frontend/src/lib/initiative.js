import { abilityMod } from './utils.js';
import { catsData } from '../systems/cats.js';
import { cyberpunkData } from '../systems/cyberpunk.js';

export function sortCombatants(combatants) {
  return [...combatants].sort((a, b) => b.initiative - a.initiative || a.name.localeCompare(b.name));
}

export function emptyInitiative() {
  return { combatants: [], currentId: null, round: 1 };
}

export function initiativeStorageKey(campaignId) {
  return `gamemaster.initiative.${campaignId}`;
}

export function parseInitiative(raw) {
  try {
    const saved = JSON.parse(raw || 'null');
    if (saved && Array.isArray(saved.combatants)) {
      return {
        combatants: saved.combatants,
        currentId: saved.currentId ?? null,
        round: Number(saved.round) || 1
      };
    }
  } catch {
    /* état illisible : on repart d'une initiative vide */
  }
  return emptyInitiative();
}

export function createCombatant({ id, name, value, hp, rng = Math.random }) {
  return {
    id,
    name: String(name).trim() || 'Combattant',
    initiative: value !== '' && Number.isFinite(Number(value)) ? Number(value) : 1 + Math.floor(rng() * 20),
    hp: hp !== '' && Number.isFinite(Number(hp)) ? Number(hp) : 0,
    down: false
  };
}

export function addCombatants(state, combatants) {
  const next = { ...state, combatants: [...state.combatants, ...combatants] };
  if (!next.currentId && next.combatants.length) next.currentId = next.combatants[0].id;
  return next;
}

export function buildPartyCombatants({ characters, systemId, rng, idFactory, existing = [] }) {
  const names = new Set(existing.map((combatant) => combatant.name));
  const combatants = [];
  for (const character of characters) {
    if (names.has(character.name)) continue;
    names.add(character.name);
    const sheet = cyberpunkData(character);
    const random = systemId === 'cyberpunk' ? 1 + Math.floor(rng() * 10) : 1 + Math.floor(rng() * 20);
    const bonus =
      systemId === 'cats'
        ? 0
        : systemId === 'cyberpunk'
          ? Number(sheet.ref || 0)
          : abilityMod(character.dex) + Number(character.initiative_bonus || 0);
    const hp =
      systemId === 'cats'
        ? Number(catsData(character).heart_current || 0)
        : systemId === 'cyberpunk'
          ? Number(sheet.hp_current || 0)
          : Number(character.current_hp || 0);
    combatants.push({ id: idFactory(), name: character.name, initiative: random + bonus, hp, down: false });
  }
  return combatants;
}

export function buildNpcCombatant({ npc, rng, idFactory, systemId = 'dnd5e' }) {
  const hpSource = npc.current_hp ?? npc.max_hp ?? null;
  const hpTracked = hpSource !== null && hpSource !== undefined;
  const sheet = npc.system_data && typeof npc.system_data === 'object' ? npc.system_data : {};
  const sheetBonus = Number(
    systemId === 'cyberpunk' ? sheet.ref ?? sheet.dex ?? 0 : systemId === 'dnd5e' ? sheet.dex ?? 0 : 0
  );
  const bonus = Number.isFinite(npc.initiative_bonus) ? Number(npc.initiative_bonus) : Number.isFinite(sheetBonus) ? sheetBonus : 0;
  const die = systemId === 'cyberpunk' ? 10 : 20;

  return {
    id: idFactory(),
    kind: 'npc',
    npcId: npc.id,
    name: npc.name,
    initiative: 1 + Math.floor(rng() * die) + bonus,
    hp: hpTracked ? Number(hpSource) || 0 : 0,
    hpTracked,
    down: false
  };
}

export function isNpcAlreadyAdded(state, npcId) {
  return state.combatants.some(
    (combatant) => combatant.kind === 'npc' && String(combatant.npcId) === String(npcId)
  );
}

export function advanceTurn(state) {
  const rows = sortCombatants(state.combatants).filter((combatant) => !combatant.down);
  if (!rows.length) return state;
  const currentIndex = rows.findIndex((combatant) => combatant.id === state.currentId);
  const nextIndex = currentIndex < 0 ? 0 : currentIndex + 1;
  if (nextIndex >= rows.length) {
    return { ...state, round: (Number(state.round) || 1) + 1, currentId: rows[0].id };
  }
  return { ...state, currentId: rows[nextIndex].id };
}

export function setInitiativeScore(state, id, rawValue) {
  const target = state.combatants.find((combatant) => String(combatant.id) === String(id));
  const value = Number(rawValue);
  if (rawValue === '' || !Number.isFinite(value)) {
    return { state, inputValue: target ? String(target.initiative) : '' };
  }
  const nextValue = Math.trunc(value);
  if (!target || nextValue === target.initiative) return { state, inputValue: String(nextValue) };
  const combatants = state.combatants.map((item) =>
    item.id === target.id ? { ...item, initiative: nextValue } : { ...item }
  );
  return { state: { ...state, combatants }, inputValue: String(nextValue) };
}

export function applyRowAction(state, id, action) {
  const combatants = state.combatants.map((item) => ({ ...item }));
  const target = combatants.find((item) => item.id === id);
  if (!target) return state;

  const next = { ...state, combatants };
  if (action === 'hp-minus') target.hp = Math.max(0, Number(target.hp || 0) - 5);
  else if (action === 'hp-plus') target.hp = Number(target.hp || 0) + 5;
  else if (action === 'down') target.down = !target.down;
  else if (action === 'remove') {
    next.combatants = combatants.filter((item) => item.id !== id);
    if (next.currentId === id) {
      next.currentId = sortCombatants(next.combatants).find((item) => !item.down)?.id || null;
    }
  } else return state;

  return next;
}

export function normalizeRound(state) {
  return Number(state.round) || 1;
}
