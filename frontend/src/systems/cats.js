export const CATS_QUALITIES = [
  { key: 'costaud', label: 'Costaud', short: 'COU', description: 'Force, rapidité et agilité.' },
  { key: 'malin', label: 'Malin', short: 'MAL', description: 'Vigilance, réflexion et inventivité.' },
  { key: 'mignon', label: 'Mignon', short: 'MIG', description: 'Charme, attention et diplomatie.' }
];

export const CATS_TALENTS = [
  'Bouger son popotin',
  'Bricoler des trucs et des machins',
  'Connaître les lois et les légendes',
  'Connaître les pays et les peuples',
  'Convaincre et baratiner',
  'Cueillir et chasser',
  'Cuisiner',
  'Dessiner et peindre',
  'Faire de la musique',
  'Faire les poches',
  'Feuler et menacer',
  'Griffer',
  'Herboriser',
  'Lire, écrire et compter',
  'Lire le ciel et les étoiles',
  'Observer et fouiller',
  'Rester calme et impassible',
  'S’occuper des bêtes',
  'Se cacher dans les ombres',
  'Se déplacer en silence',
  'Séduire et charmer',
  'Soigner blessures et maladies',
  'Trouver son chemin',
  'Trouver une information'
];

export const CATS_CHILDHOODS = [
  'Jeune noble', 'Chaton de la campagne', 'Chaton marchand', 'Enfant de soldat',
  'Chapprenti', 'Chaton abandonné', 'Miage', 'Chaton-Huant', 'Loup-miaou',
  'Miaoumie', 'Chat-teigne', 'Chaton du futur', 'Chiot', 'Moinillon', 'Raton',
  'Ourson', 'Poisson-Chaton', 'Choupisson', 'Moussaillon', 'Pigeonneau',
  'Tortillon', 'Lapereau de Garanne', 'Binturong', 'Chaton Robot', 'Musicien',
  'Chamane', 'Chagrine', 'Ornithon', 'Écureuillon', 'Chaltimbanque'
];

export const CATS_VOIES = {
  Tours: 'costaud',
  "Grand'salles": 'costaud',
  Ateliers: 'malin',
  Champs: 'malin',
  Villes: 'mignon',
  Caravanes: 'mignon'
};

export const CATS_CHARACTER_DEFAULTS = {
  costaud: 3,
  malin: 3,
  mignon: 3,
  heart_current: 6,
  friendship_current: 3,
  childhood: '',
  gift: '',
  trait: '',
  talents: [],
  spells: [],
  equipment: [],
  experience: 0
};

export const CATS_CHARACTER_SCHEMA = [
  ...CATS_QUALITIES.map((quality) => ({
    key: quality.key,
    label: quality.label,
    type: 'integer',
    min: 1,
    max: 5,
    group: 'Qualités',
    description: quality.description
  })),
  {
    key: 'heart_current',
    label: 'Points de cœur actuels',
    type: 'integer',
    min: 0,
    max_formula: 'costaud + malin',
    group: 'Points'
  },
  {
    key: 'friendship_current',
    label: 'Points d’amitié actuels',
    type: 'integer',
    min: 0,
    max_formula: 'mignon',
    group: 'Points'
  },
  { key: 'childhood', label: 'Enfance', type: 'select', options: CATS_CHILDHOODS, group: 'Identité' },
  { key: 'gift', label: 'Don', type: 'text', group: 'Identité' },
  { key: 'trait', label: 'Trait de caractère', type: 'text', group: 'Identité' },
  {
    key: 'talents',
    label: 'Talents',
    type: 'multi_select',
    options: CATS_TALENTS,
    group: 'Talents'
  },
  {
    key: 'spells',
    label: 'Sorts de miagie',
    type: 'collection',
    group: 'Miagie',
    fields: [
      { key: 'name', label: 'Nom', type: 'text' },
      { key: 'voie', label: 'Voie', type: 'select', options: Object.keys(CATS_VOIES) },
      { key: 'difficulty', label: 'Difficulté', type: 'integer', min: 1, max: 4 },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'used', label: 'Utilisé', type: 'boolean' }
    ]
  },
  {
    key: 'equipment',
    label: 'Objets importants',
    type: 'collection',
    group: 'Équipement',
    fields: [
      { key: 'name', label: 'Objet', type: 'text' },
      { key: 'qty', label: 'Quantité', type: 'integer', min: 0 },
      { key: 'notes', label: 'Notes', type: 'text' }
    ]
  },
  { key: 'experience', label: 'Expérience', type: 'integer', min: 0, group: 'Progression' }
];

export function catsData(character) {
  return {
    ...CATS_CHARACTER_DEFAULTS,
    ...(character?.system_data || {})
  };
}

export function catsHeartMax(data) {
  return Math.max(0, Number(data.costaud || 0) + Number(data.malin || 0));
}

export function catsFriendshipMax(data) {
  return Math.max(0, Number(data.mignon || 0));
}

export function catsQualityLabel(data, key) {
  const quality = CATS_QUALITIES.find((item) => item.key === key);
  return quality ? quality.label : key;
}

export const catsFallback = {
  id: 'cats',
  label: 'Donjons & Chatons',
  short_label: 'D&C',
  description: 'Aventures félines au Royaume des Chats : système 3D6, qualités Costaud/Malin/Mignon, points de cœur et d’amitié, talents et miagie.',
  icon: '🐱',
  ability_kinds: [
    { id: 'talent', label: 'Talents' },
    { id: 'spell', label: 'Sorts de miagie' }
  ],
  character_defaults: CATS_CHARACTER_DEFAULTS,
  character_schema: CATS_CHARACTER_SCHEMA,
  meta: {
    qualities: CATS_QUALITIES,
    talents: Object.fromEntries(CATS_TALENTS.map((talent) => [talent, ''])),
    childhoods: CATS_CHILDHOODS,
    voies: CATS_VOIES
  }
};
