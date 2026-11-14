import { catsFallback } from './cats.js';
import { cyberpunkFallback } from './cyberpunk.js';
import { dnd5eFallback } from './dnd5e.js';

export const FALLBACK_SYSTEMS = [dnd5eFallback, catsFallback, cyberpunkFallback];

const FALLBACK_BY_ID = Object.fromEntries(FALLBACK_SYSTEMS.map((system) => [system.id, system]));

export function resolveSystem(systems, id) {
  const list = Array.isArray(systems) && systems.length ? systems : FALLBACK_SYSTEMS;
  return list.find((system) => system.id === id) || FALLBACK_BY_ID[id] || list[0] || dnd5eFallback;
}

export function abilityKindLabel(system, kind) {
  const match = system?.ability_kinds?.find((item) => item.id === kind);
  if (match) return match.label;
  if (kind === 'spell') return 'Sorts';
  if (kind === 'talent') return 'Talents';
  if (kind === 'role_ability') return 'Capacités de rôle';
  if (kind === 'cyberware') return 'Cyberware';
  return 'Capacités';
}

export function singularKindLabel(kind) {
  if (kind === 'spell') return 'Sort';
  if (kind === 'talent') return 'Talent';
  if (kind === 'role_ability') return 'Capacité de rôle';
  if (kind === 'cyberware') return 'Cyberware';
  return 'Capacité';
}
