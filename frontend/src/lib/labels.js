export const ABILITIES = [
  { key: 'str', short: 'FOR', name: 'Force' },
  { key: 'dex', short: 'DEX', name: 'Dextérité' },
  { key: 'con', short: 'CON', name: 'Constitution' },
  { key: 'int', short: 'INT', name: 'Intelligence' },
  { key: 'wis', short: 'SAG', name: 'Sagesse' },
  { key: 'cha', short: 'CHA', name: 'Charisme' }
];

export const ABILITY_BY_KEY = Object.fromEntries(ABILITIES.map((a) => [a.key, a]));

export const SKILLS = [
  { key: 'acrobatics', name: 'Acrobatie', ability: 'dex' },
  { key: 'animal_handling', name: 'Dressage', ability: 'wis' },
  { key: 'arcana', name: 'Arcanes', ability: 'int' },
  { key: 'athletics', name: 'Athlétisme', ability: 'str' },
  { key: 'deception', name: 'Tromperie', ability: 'cha' },
  { key: 'history', name: 'Histoire', ability: 'int' },
  { key: 'insight', name: 'Intuition', ability: 'wis' },
  { key: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { key: 'investigation', name: 'Investigation', ability: 'int' },
  { key: 'medicine', name: 'Médecine', ability: 'wis' },
  { key: 'nature', name: 'Nature', ability: 'int' },
  { key: 'perception', name: 'Perception', ability: 'wis' },
  { key: 'performance', name: 'Représentation', ability: 'cha' },
  { key: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { key: 'religion', name: 'Religion', ability: 'int' },
  { key: 'sleight_of_hand', name: 'Escamotage', ability: 'dex' },
  { key: 'stealth', name: 'Discrétion', ability: 'dex' },
  { key: 'survival', name: 'Survie', ability: 'wis' }
];

export const SKILL_BY_KEY = Object.fromEntries(SKILLS.map((s) => [s.key, s]));

/** Doit rester aligné avec App\Entity\Illustration::TYPES. */
export const ILLUSTRATION_TYPES = {
  lieu: 'Lieu',
  pnj: 'PNJ',
  objet: 'Objet',
  autre: 'Autre'
};

export const SCENE_STATUS = {
  planned: { label: 'À venir', css: 'blue' },
  active: { label: 'En cours', css: 'gold' },
  done: { label: 'Terminé', css: 'green' }
};

export const QUEST_STATUS = {
  open: { label: 'Ouverte', css: 'blue' },
  active: { label: 'En cours', css: 'gold' },
  done: { label: 'Terminée', css: 'green' },
  failed: { label: 'Échouée', css: 'red' }
};

export const ATTITUDES = {
  amical: { label: 'Amical', css: 'green' },
  neutre: { label: 'Neutre', css: 'blue' },
  intéressé: { label: 'Intéressé', css: 'gold' },
  'méfiant': { label: 'Méfiant', css: 'gold' },
  hostile: { label: 'Hostile', css: 'red' }
};

export const CAMPAIGN_STATUS = {
  active: { label: 'En cours', css: 'green' },
  paused: { label: 'En pause', css: 'gold' },
  done: { label: 'Terminée', css: 'blue' }
};

export const SPELL_LEVEL_LABEL = [
  'Tours de magie',
  'Niveau 1',
  'Niveau 2',
  'Niveau 3',
  'Niveau 4',
  'Niveau 5',
  'Niveau 6',
  'Niveau 7',
  'Niveau 8',
  'Niveau 9'
];

export const CLASSES = [
  'Barbare', 'Barde', 'Clerc', 'Druide', 'Ensorceleur', 'Guerrier',
  'Magicien', 'Moine', 'Occultiste', 'Paladin', 'Rôdeur', 'Roublard'
];

export const RACES = [
  'Humain', 'Demi-elfe', 'Elfe', 'Nain', 'Demi-orc', 'Halfelin',
  'Gnome', 'Tieffelin', 'Drakéide', 'Aasimar', 'Goliath', 'Autre'
];

export const ALIGNMENTS = [
  'Loyal Bon', 'Neutre Bon', 'Chaotique Bon',
  'Loyal Neutre', 'Neutre', 'Chaotique Neutre',
  'Loyal Mauvais', 'Neutre Mauvais', 'Chaotique Mauvais'
];
