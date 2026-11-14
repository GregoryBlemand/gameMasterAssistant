export const CYBERPUNK_STATS = [
  { key: 'int', label: 'Intelligence', short: 'INT', description: 'Mémoire, déduction et maîtrise des systèmes.' },
  { key: 'ref', label: 'Réflexes', short: 'REF', description: 'Coordination, visée et réactivité au combat.' },
  { key: 'dex', label: 'Dextérité', short: 'DEX', description: 'Agilité, équilibre et précision des gestes.' },
  { key: 'tech', label: 'Technique', short: 'TECH', description: 'Bricolage, réparation et manipulation du matériel.' },
  { key: 'cool', label: 'Sang-froid', short: 'COOL', description: 'Négociation, intimidation et résistance à la pression.' },
  { key: 'will', label: 'Volonté', short: 'WILL', description: 'Détermination, concentration et résistance mentale.' },
  { key: 'luck', label: 'Chance', short: 'LUCK', description: 'Points de chance dépensés pour améliorer un jet.' },
  { key: 'move', label: 'Mouvement', short: 'MOVE', description: 'Vitesse de course et mobilité générale.' },
  { key: 'body', label: 'Corps', short: 'BODY', description: 'Force physique, endurance et points de vie.' },
  { key: 'emp', label: 'Empathie', short: 'EMP', description: 'Sociabilité, charisme et humanité disponible.' }
];

export const CYBERPUNK_ROLES = {
  Solo: {
    ability: 'Sens du combat',
    description: 'Mercenaire de combat, spécialiste des armes et de la survie.'
  },
  Netrunner: {
    ability: 'Interface',
    description: 'Pirate des réseaux et plongeur dans la Matrice.'
  },
  Technicien: {
    ability: 'Fabrication',
    description: 'Ingénieur de terrain, réparateur et inventeur de gadgets.'
  },
  Medtech: {
    ability: 'Médecine',
    description: 'Chirurgien de rue, spécialiste des implants et des urgences.'
  },
  Média: {
    ability: 'Crédibilité',
    description: 'Journaliste ou influenceur en quête de vérité.'
  },
  'Agent de la loi': {
    ability: 'Renforts',
    description: 'Flic, garde-frontière ou agent d’une corpo.'
  },
  Cadre: {
    ability: 'Travail d’équipe',
    description: 'Dirigeant d’entreprise ou de faction, expert en ressources.'
  },
  Fixer: {
    ability: 'Opérateur',
    description: 'Intermédiaire du marché noir, roi des contacts.'
  },
  Nomade: {
    ability: 'Moto',
    description: 'Membre d’une famille nomade, pilote et logisticien.'
  },
  Rockerboy: {
    ability: 'Impact charismatique',
    description: 'Musicien rebelle capable de soulever les foules.'
  }
};

export const CYBERPUNK_SKILLS = {
  Athlétisme: 'dex',
  Bagarre: 'dex',
  'Corps à corps': 'dex',
  Discrétion: 'dex',
  Évasion: 'dex',
  'Armes de poing': 'ref',
  'Armes longues': 'ref',
  'Armes lourdes': 'ref',
  Conduite: 'ref',
  Pilotage: 'ref',
  Informatique: 'int',
  Perception: 'int',
  Expertise: 'int',
  Survie: 'int',
  Électronique: 'tech',
  'Premiers secours': 'tech',
  Crochetage: 'tech',
  Parole: 'emp',
  Charme: 'emp',
  Intimidation: 'cool',
  Persuasion: 'cool',
  Marchandage: 'cool',
  Résistance: 'will'
};

export const CYBERPUNK_DEFAULTS = {
  int: 5,
  ref: 5,
  dex: 5,
  tech: 5,
  cool: 5,
  will: 5,
  luck: 5,
  move: 5,
  body: 5,
  emp: 5,
  hp_current: 25,
  humanity_current: 50,
  armor: 0,
  eurobucks: 500,
  improvement_points: 0,
  role: 'Solo',
  role_ability_notes: '',
  skills: [],
  weapons: [],
  cyberware: []
};

export const CYBERPUNK_SCHEMA = [
  ...CYBERPUNK_STATS.map((stat) => ({
    key: stat.key,
    label: stat.label,
    type: 'integer',
    min: 1,
    max: 10,
    group: 'Caractéristiques',
    description: stat.description
  })),
  {
    key: 'hp_current',
    label: 'Points de vie actuels',
    type: 'integer',
    min: 0,
    max_formula: '10 + 5 * ceil(body / 2)',
    group: 'État'
  },
  {
    key: 'humanity_current',
    label: 'Humanité actuelle',
    type: 'integer',
    min: 0,
    max_formula: 'emp * 10',
    group: 'État'
  },
  { key: 'armor', label: 'Armure (SP)', type: 'integer', min: 0, max: 20, group: 'État' },
  { key: 'eurobucks', label: 'Eurobucks', type: 'integer', min: 0, group: 'État' },
  { key: 'improvement_points', label: 'Points d’amélioration', type: 'integer', min: 0, group: 'État' },
  { key: 'role', label: 'Rôle', type: 'select', options: Object.keys(CYBERPUNK_ROLES), group: 'Identité' },
  {
    key: 'role_ability_notes',
    label: 'Capacité de rôle',
    type: 'text',
    group: 'Identité',
    description: 'Notes et améliorations de la capacité propre au rôle.'
  },
  {
    key: 'skills',
    label: 'Compétences',
    type: 'collection',
    group: 'Compétences',
    fields: [
      { key: 'name', label: 'Compétence', type: 'select', options: Object.keys(CYBERPUNK_SKILLS) },
      { key: 'level', label: 'Niveau', type: 'integer', min: 0, max: 10 },
      { key: 'notes', label: 'Notes', type: 'text' }
    ]
  },
  {
    key: 'weapons',
    label: 'Armes',
    type: 'collection',
    group: 'Combat',
    fields: [
      { key: 'name', label: 'Arme', type: 'text' },
      { key: 'damage', label: 'Dégâts', type: 'text' },
      { key: 'range', label: 'Portée', type: 'text' },
      { key: 'notes', label: 'Notes', type: 'text' }
    ]
  },
  {
    key: 'cyberware',
    label: 'Cyberware',
    type: 'collection',
    group: 'Cyberware',
    fields: [
      { key: 'name', label: 'Implant', type: 'text' },
      { key: 'humanity_cost', label: 'Coût d’humanité', type: 'integer', min: 0 },
      { key: 'notes', label: 'Notes', type: 'text' }
    ]
  }
];

export function cyberpunkData(character) {
  return {
    ...CYBERPUNK_DEFAULTS,
    ...(character?.system_data || {})
  };
}

export function cyberpunkHpMax(data) {
  const body = Number(data?.body ?? CYBERPUNK_DEFAULTS.body);
  return 10 + 5 * Math.ceil(body / 2);
}

export function cyberpunkHumanityMax(data) {
  return Math.max(0, Number(data?.emp ?? CYBERPUNK_DEFAULTS.emp) * 10);
}

export function cyberpunkRoleLabel(data) {
  const role = data?.role;
  return Object.prototype.hasOwnProperty.call(CYBERPUNK_ROLES, role) ? role : CYBERPUNK_DEFAULTS.role;
}

export function cyberpunkRoleAbility(data) {
  return CYBERPUNK_ROLES[cyberpunkRoleLabel(data)]?.ability || '';
}

export function cyberpunkSkillStat(skillName) {
  return CYBERPUNK_SKILLS[skillName] || 'int';
}

export function cyberpunkSkillLevel(data, skillName) {
  const skills = Array.isArray(data?.skills) ? data.skills : [];
  const entry = skills.find((skill) => skill?.name === skillName);
  return Number(entry?.level) || 0;
}

export function cyberpunkSkillTotal(data, skillName) {
  const stat = cyberpunkSkillStat(skillName);
  return Number(data?.[stat] ?? 0) + cyberpunkSkillLevel(data, skillName);
}

export const cyberpunkFallback = {
  id: 'cyberpunk',
  label: 'Cyberpunk RED',
  short_label: 'Cyberpunk',
  description:
    'Night City et au-delà : jets de d10 + caractéristique + compétence, rôles, humanité, cyberware et eurobucks.',
  icon: '🌆',
  ability_kinds: [
    { id: 'role_ability', label: 'Capacités de rôle' },
    { id: 'cyberware', label: 'Cyberware' }
  ],
  character_defaults: CYBERPUNK_DEFAULTS,
  character_schema: CYBERPUNK_SCHEMA,
  meta: {
    stats: Object.fromEntries(CYBERPUNK_STATS.map((stat) => [stat.key, stat])),
    roles: CYBERPUNK_ROLES,
    skills: CYBERPUNK_SKILLS
  }
};
