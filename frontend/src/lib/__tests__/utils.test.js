import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityMod, fmtMod, hpClass, hpPercent, initials, proficiencyBonus } from '../utils.js';

test('abilityMod et proficiencyBonus suivent les règles D&D', () => {
  assert.equal(abilityMod(10), 0);
  assert.equal(abilityMod(16), 3);
  assert.equal(abilityMod(8), -1);
  assert.equal(proficiencyBonus(1), 2);
  assert.equal(proficiencyBonus(5), 3);
  assert.equal(proficiencyBonus(9), 4);
});

test('fmtMod prefixe les valeurs positives et conserve le signe négatif', () => {
  assert.equal(fmtMod(0), '+0');
  assert.equal(fmtMod(3), '+3');
  assert.equal(fmtMod(-3), '-3');
});

test('hpPercent et hpClass bornent et classent la jauge de PV', () => {
  assert.equal(hpPercent(0, 0), 0);
  assert.equal(hpPercent(5, 20), 25);
  assert.equal(hpPercent(30, 20), 100);
  assert.equal(hpPercent(-2, 20), 0);
  assert.equal(hpClass(5, 20), 'low');
  assert.equal(hpClass(10, 20), 'warn');
  assert.equal(hpClass(20, 20), '');
});

test('initials gère les noms simples et composés', () => {
  assert.equal(initials('Elara'), 'EL');
  assert.equal(initials('Vex Nakamura'), 'VN');
  assert.equal(initials(''), '?');
});
