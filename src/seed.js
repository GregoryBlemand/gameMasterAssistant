import { db, stringifyJSON } from './db.js';

const campaign = {
  title: "Les Ombres de Valmore",
  description:
    "Un village de montagne voit ses nuits s'allonger et ses habitants disparaître. " +
    "Le bourgmestre a scellé un pacte ancien pour protéger Valmore… au prix de son âme. " +
    "Les aventuriers devront lever le voile sur les catacombes et réunir les trois sceaux de l'Aube avant la nouvelle lune.",
  setting: "Valmore, village fortifié des Contreforts d'Argent",
  level_range: "Niveau 3 à 6",
  status: "active"
};

const characters = [
  {
    name: "Elara Vent-d'Argent",
    player_name: "Camille",
    race: "Demi-elfe",
    class: "Barde",
    subclass: "Collège du Savoir",
    level: 4,
    background: "Artiste",
    alignment: "Chaotique Bon",
    xp: 2900,
    armor_class: 14,
    speed: 30,
    max_hp: 27,
    current_hp: 27,
    temp_hp: 0,
    hit_dice_max: "4d8",
    hit_dice_used: 0,
    initiative_bonus: 0,
    str: 8,
    dex: 15,
    con: 12,
    int: 12,
    wis: 10,
    cha: 18,
    spellcasting_ability: "cha",
    saving_throw_profs: ["dex", "cha"],
    skill_profs: {
      persuasion: "expertise",
      performance: "proficient",
      deception: "proficient",
      insight: "proficient",
      stealth: "proficient"
    },
    attacks: [
      { name: "Dague", ability: "dex", proficient: true, damage: "1d4+2", damage_type: "perforant", notes: "Finesse, légère, lancer 6/18 m" },
      { name: "Moquerie vicieuse", ability: "cha", proficient: true, damage: "1d4", damage_type: "psychique", notes: "Sort, JdS de Sagesse ou désavantage à sa prochaine attaque" }
    ],
    features: [
      { name: "Inspiration bardique", source: "Barde 1", uses: "4 / repos court", description: "Action bonus : un allié à 18 m gagne 1d8 à ajouter à un jet d'attaque, de caractéristique ou de sauvegarde." },
      { name: "Chant de repos", source: "Barde 2", uses: "repos court", description: "Les alliés qui dépensent un dé de vie pendant un repos court récupèrent 1d6 PV supplémentaires." },
      { name: "Expertise", source: "Barde 3", uses: "permanent", description: "Double le bonus de maîtrise pour Persuasion et Représentation." },
      { name: "Mots cinglants", source: "Collège du Savoir 3", uses: "réaction", description: "Réaction quand une créature à 18 m réussit un jet d'attaque : elle subit 1d8 dégâts psychiques et doit retirer 1d8 au jet." },
      { name: "Compétence supplémentaire", source: "Collège du Savoir 3", uses: "permanent", description: "Maîtrise de trois compétences au choix (Intuition, Escamotage, Discrétion)." },
      { name: "Charme", source: "Demi-elfe", uses: "permanent", description: "Avantage aux jets de sauvegarde contre l'charme ; immunité au sommeil magique." }
    ],
    spells: [
      { name: "Moquerie vicieuse", level: 0, school: "Enchantement", casting_time: "1 action", range: "18 m", components: "V", duration: "Instantanée", description: "La cible doit réussir un JdS de Sagesse ou subir 1d4 dégâts psychiques et avoir un désavantage à sa prochaine attaque.", prepared: true, concentration: false, ritual: false },
      { name: "Prestidigitation", level: 0, school: "Transmutation", casting_time: "1 action", range: "3 m", components: "V, S", duration: "1 heure", description: "Petit tour de magie : son, lumière, nettoyage, saveur, etc.", prepared: true, concentration: false, ritual: false },
      { name: "Charme-personne", level: 1, school: "Enchantement", casting_time: "1 action", range: "9 m", components: "V, S", duration: "1 heure", description: "Un humanoïde doit réussir un JdS de Sagesse ou vous considérer comme un ami chaleureux.", prepared: true, concentration: false, ritual: false },
      { name: "Mot de guérison", level: 1, school: "Évocation", casting_time: "1 action bonus", range: "18 m", components: "V", duration: "Instantanée", description: "Rend 1d4 + mod. de Charisme PV à une créature visible.", prepared: true, concentration: false, ritual: false },
      { name: "Chuchotements dissonants", level: 1, school: "Enchantement", casting_time: "1 action", range: "18 m", components: "V", duration: "Instantanée", description: "3d6 dégâts psychiques et la cible fuit si elle échoue son JdS de Sagesse.", prepared: true, concentration: false, ritual: false },
      { name: "Lueurs féeriques", level: 1, school: "Évocation", casting_time: "1 action", range: "18 m", components: "V", duration: "1 minute (concentration)", description: "Les créatures dans un cube de 6 m sont mises en évidence et attaquables avec avantage.", prepared: true, concentration: true, ritual: false },
      { name: "Suggestion", level: 2, school: "Enchantement", casting_time: "1 action", range: "9 m", components: "V, S", duration: "8 heures (concentration)", description: "Suggère une ligne de conduite raisonnable à une créature qui la suit pendant la durée.", prepared: true, concentration: true, ritual: false },
      { name: "Invisibilité", level: 2, school: "Illusion", casting_time: "1 action", range: "Toucher", components: "V, S, M", duration: "1 heure (concentration)", description: "Une créature devient invisible jusqu'à ce qu'elle attaque ou lance un sort.", prepared: true, concentration: true, ritual: false }
    ],
    spell_slots: { 1: { max: 4, used: 0 }, 2: { max: 3, used: 0 } },
    equipment: [
      { name: "Dague", qty: 2, weight: 0.5, notes: "" },
      { name: "Armure de cuir", qty: 1, weight: 5, notes: "CA 11 + DEX" },
      { name: "Violon", qty: 1, weight: 2, notes: "Instrument de musique" },
      { name: "Luth", qty: 1, weight: 2, notes: "Instrument de musique" },
      { name: "Kit d'artiste", qty: 1, weight: 1, notes: "" },
      { name: "Rations", qty: 5, weight: 1, notes: "" },
      { name: "Corde de soie (15 m)", qty: 1, weight: 1, notes: "" }
    ],
    currencies: { pp: 0, gp: 45, ep: 0, sp: 12, cp: 8 },
    conditions: [],
    death_saves: { successes: 0, failures: 0 },
    appearance: "Longue chevelure argentée, yeux verts, vêtements de voyage élégants mais usés.",
    personality: "Curieuse, bavarde et incapable de résister à une histoire. Elle préfère désamorcer un conflit avec un sourire qu'avec une lame.",
    ideals: "La beauté et la vérité méritent d'être partagées, même quand elles sont dangereuses.",
    bonds: "Elle cherche son frère disparu, un ancien musicien de Valmore.",
    flaws: "Elle sous-estime le danger et promet plus qu'elle ne peut tenir.",
    backstory: "Ancienne interprète de la cour de Hauterive, Elara a fui après un scandale. Elle parcourt les routes en quête de chansons oubliées et d'informations sur son frère.",
    notes: "Sait jouer du violon. Connaît le folklore des Contreforts d'Argent.",
    color: "#7c6cd6"
  },
  {
    name: "Thorin Marteauderoc",
    player_name: "Julien",
    race: "Nain des montagnes",
    class: "Guerrier",
    subclass: "Maître de bataille",
    level: 4,
    background: "Soldat",
    alignment: "Loyal Bon",
    xp: 2900,
    armor_class: 18,
    speed: 25,
    max_hp: 44,
    current_hp: 44,
    temp_hp: 0,
    hit_dice_max: "4d10",
    hit_dice_used: 0,
    initiative_bonus: 0,
    str: 17,
    dex: 12,
    con: 16,
    int: 10,
    wis: 12,
    cha: 8,
    spellcasting_ability: "",
    saving_throw_profs: ["str", "con"],
    skill_profs: {
      athletics: "proficient",
      intimidation: "proficient",
      perception: "proficient",
      survival: "proficient"
    },
    attacks: [
      { name: "Épée longue", ability: "str", proficient: true, damage: "1d8+3", damage_type: "tranchant", notes: "1d10+3 à deux mains ; +5 au toucher" },
      { name: "Hache de jet", ability: "str", proficient: true, damage: "1d6+3", damage_type: "tranchant", notes: "Lancer 6/18 m" },
      { name: "Bouclier", ability: "str", proficient: true, damage: "1d4+3", damage_type: "contondant", notes: "Attaque secondaire" }
    ],
    features: [
      { name: "Second souffle", source: "Guerrier 1", uses: "1 / repos court", description: "Action bonus : récupère 1d10 + niveau de guerrier PV." },
      { name: "Fougue", source: "Guerrier 2", uses: "1 / repos court", description: "Une action supplémentaire ce tour-ci." },
      { name: "Style de combat : Défense", source: "Guerrier 1", uses: "permanent", description: "+1 CA tant qu'il porte une armure." },
      { name: "Supériorité de combat", source: "Maître de bataille 3", uses: "4d8 / repos court", description: "Dés de supériorité pour les manœuvres. DD de sauvegarde 13." },
      { name: "Attaque menaçante", source: "Manœuvre", uses: "1 dé de supériorité", description: "Dégâts supplémentaires 1d8 ; la cible effrayée doit fuir si elle échoue un JdS de Sagesse. DD 13." },
      { name: "Désarmement", source: "Manœuvre", uses: "1 dé de supériorité", description: "Dégâts supplémentaires 1d8 ; la cible lâche un objet si elle échoue un JdS de Force. DD 13." },
      { name: "Riposte", source: "Manœuvre", uses: "1 dé de supériorité", description: "Réaction après une attaque ratée : attaque au corps à corps et ajoute 1d8 aux dégâts." },
      { name: "Résistance naine", source: "Nain", uses: "permanent", description: "Avantage aux JdS contre le poison ; résistance aux dégâts de poison." },
      { name: "Vision dans le noir", source: "Nain", uses: "permanent", description: "Voit dans le noir jusqu'à 18 m." },
      { name: "Sensibilité à la pierre", source: "Nain", uses: "permanent", description: "Bonus de maîtrise doublé à l'Histoire pour les ouvrages en pierre." }
    ],
    spells: [],
    spell_slots: {},
    equipment: [
      { name: "Épée longue", qty: 1, weight: 3, notes: "" },
      { name: "Cotte de mailles", qty: 1, weight: 55, notes: "CA 16, désavantage à la Discrétion" },
      { name: "Bouclier", qty: 1, weight: 6, notes: "+2 CA" },
      { name: "Hache de jet", qty: 2, weight: 2, notes: "" },
      { name: "Sac à dos", qty: 1, weight: 5, notes: "" },
      { name: "Kit d'explorateur", qty: 1, weight: 10, notes: "" },
      { name: "Outre de vin", qty: 1, weight: 5, notes: "" }
    ],
    currencies: { pp: 0, gp: 20, ep: 0, sp: 30, cp: 15 },
    conditions: [],
    death_saves: { successes: 0, failures: 0 },
    appearance: "Barbe rousse tressée, armure cabossée, regard franc. Il porte le blason élimé de son ancien régiment.",
    personality: "Loyal, bourru et protecteur. Il parle peu mais frappe fort.",
    ideals: "Protéger les innocents et tenir sa parole, quoi qu'il en coûte.",
    bonds: "Son ancien capitaine a trahi son régiment ; il cherche à laver cet honneur.",
    flaws: "Il ne recule jamais devant un défi, même stupide.",
    backstory: "Vétéran des guerres du Nord, Thorin a quitté l'armée après la chute de son régiment. Il erre avec ses compagnons en quête de rédemption.",
    notes: "Déteste les hauteurs. A une dette envers le forgeron de Valmore.",
    color: "#b4532a"
  },
  {
    name: "Lyra Sylvenn",
    player_name: "Sofia",
    race: "Elfe des bois",
    class: "Druide",
    subclass: "Cercle de la Lune",
    level: 4,
    background: "Ermite",
    alignment: "Neutre Bon",
    xp: 2900,
    armor_class: 13,
    speed: 35,
    max_hp: 35,
    current_hp: 35,
    temp_hp: 0,
    hit_dice_max: "4d8",
    hit_dice_used: 0,
    initiative_bonus: 0,
    str: 10,
    dex: 14,
    con: 14,
    int: 11,
    wis: 17,
    cha: 10,
    spellcasting_ability: "wis",
    saving_throw_profs: ["int", "wis"],
    skill_profs: {
      nature: "proficient",
      perception: "proficient",
      survival: "proficient",
      medicine: "proficient"
    },
    attacks: [
      { name: "Bâton", ability: "str", proficient: true, damage: "1d6", damage_type: "contondant", notes: "1d8 à deux mains" },
      { name: "Dague", ability: "dex", proficient: true, damage: "1d4+2", damage_type: "perforant", notes: "Finesse, légère" },
      { name: "Flamme", ability: "wis", proficient: true, damage: "1d8", damage_type: "feu", notes: "Sort mineur, 9 m" }
    ],
    features: [
      { name: "Druidique", source: "Druide 1", uses: "permanent", description: "Langage secret des druides ; connaît le druidique." },
      { name: "Forme sauvage", source: "Druide 2", uses: "2 / repos court", description: "Se transforme en bête de FP 1 maximum. Durée : niveau/2 heures." },
      { name: "Cercle de la Lune", source: "Cercle de la Lune 2", uses: "permanent", description: "Forme sauvage en action bonus ; peut devenir une bête de FP 1 (ou 2 au niveau 6)." },
      { name: "Récupération naturelle", source: "Cercle de la Lune 2", uses: "1 / repos long", description: "Récupère des emplacements de sort de niveau total ≤ 2 lors d'un repos court." },
      { name: "Vision dans le noir", source: "Elfe", uses: "permanent", description: "Voit dans le noir jusqu'à 18 m." },
      { name: "Sensibilité à la magie", source: "Elfe", uses: "permanent", description: "Avantage aux JdS contre l'charme ; immunité au sommeil magique." },
      { name: "Pas furtif", source: "Elfe des bois", uses: "permanent", description: "Peut se cacher même en étant légèrement masqué." }
    ],
    spells: [
      { name: "Druidisme", level: 0, school: "Transmutation", casting_time: "1 action", range: "9 m", components: "V, S", duration: "Instantanée", description: "Petits effets naturels : prédire le temps, faire fleurir une plante, etc.", prepared: true, concentration: false, ritual: false },
      { name: "Flamme", level: 0, school: "Évocation", casting_time: "1 action", range: "9 m", components: "V, S", duration: "Instantanée", description: "Lance une flamme : 1d8 dégâts de feu.", prepared: true, concentration: false, ritual: false },
      { name: "Enchevêtrement", level: 1, school: "Conjuration", casting_time: "1 action", range: "27 m", components: "V, S", duration: "1 minute (concentration)", description: "Des plantes entravent une zone de 6 m ; JdS de Force ou être entravé.", prepared: true, concentration: true, ritual: false },
      { name: "Soins", level: 1, school: "Évocation", casting_time: "1 action", range: "Toucher", components: "V, S", duration: "Instantanée", description: "Rend 1d8 + mod. de Sagesse PV.", prepared: true, concentration: false, ritual: false },
      { name: "Vague tonnante", level: 1, school: "Évocation", casting_time: "1 action", range: "Personnelle (cube de 4,5 m)", components: "V, S", duration: "Instantanée", description: "2d8 dégâts de tonnerre et repousse les créatures qui échouent un JdS de Constitution.", prepared: true, concentration: false, ritual: false },
      { name: "Lueurs féeriques", level: 1, school: "Évocation", casting_time: "1 action", range: "18 m", components: "V", duration: "1 minute (concentration)", description: "Met en évidence les créatures dans un cube de 6 m.", prepared: true, concentration: true, ritual: false },
      { name: "Rayon de lune", level: 2, school: "Évocation", casting_time: "1 action", range: "36 m", components: "V, S, M", duration: "1 minute (concentration)", description: "Colonne de lumière : 2d10 dégâts radiants, peut être déplacée chaque tour.", prepared: true, concentration: true, ritual: false },
      { name: "Peau d'écorce", level: 2, school: "Transmutation", casting_time: "1 action", range: "Toucher", components: "V, S, M", duration: "1 heure", description: "La cible obtient une CA de 16 minimum.", prepared: true, concentration: false, ritual: false },
      { name: "Sphère de feu", level: 2, school: "Évocation", casting_time: "1 action", range: "18 m", components: "V, S, M", duration: "1 minute (concentration)", description: "Sphère de feu de 1,5 m : 2d6 dégâts de feu, déplaçable en action bonus.", prepared: true, concentration: true, ritual: false }
    ],
    spell_slots: { 1: { max: 4, used: 0 }, 2: { max: 3, used: 0 } },
    equipment: [
      { name: "Bâton de bois", qty: 1, weight: 4, notes: "Focaliseur druidique" },
      { name: "Armure de peau", qty: 1, weight: 12, notes: "CA 12 + DEX" },
      { name: "Dague", qty: 1, weight: 1, notes: "" },
      { name: "Sac d'herboriste", qty: 1, weight: 3, notes: "" },
      { name: "Totem en os", qty: 1, weight: 0.5, notes: "Objet sacré" },
      { name: "Rations", qty: 6, weight: 1, notes: "" }
    ],
    currencies: { pp: 0, gp: 15, ep: 0, sp: 8, cp: 20 },
    conditions: [],
    death_saves: { successes: 0, failures: 0 },
    appearance: "Peau brune, cheveux verts sombres, tatouages de feuilles sur les avant-bras. Elle porte un manteau en peaux de bêtes.",
    personality: "Calme et observatrice. Elle parle aux animaux plus volontiers qu'aux humains.",
    ideals: "La nature doit être protégée, mais elle se souvient de ceux qui l'ont blessée.",
    bonds: "Son bosquet natal a été brûlé ; elle cherche les responsables.",
    flaws: "Elle méprise les citadins et leur ignorance de la nature.",
    backstory: "Recueillie par un cercle druidique après l'incendie de son bosquet, Lyra a passé des années à étudier les rituels anciens. Elle est venue à Valmore pour enquêter sur une corruption de la forêt.",
    notes: "Peut parler aux animaux. Recherche la source de la corruption des bois.",
    color: "#3f8f5b"
  },
  {
    name: "Kael Ombrelame",
    player_name: "Nadia",
    race: "Humain",
    class: "Roublard",
    subclass: "Escroc arcanique",
    level: 4,
    background: "Criminel",
    alignment: "Chaotique Neutre",
    xp: 2900,
    armor_class: 15,
    speed: 30,
    max_hp: 27,
    current_hp: 27,
    temp_hp: 0,
    hit_dice_max: "4d8",
    hit_dice_used: 0,
    initiative_bonus: 0,
    str: 9,
    dex: 18,
    con: 12,
    int: 14,
    wis: 11,
    cha: 13,
    spellcasting_ability: "int",
    saving_throw_profs: ["dex", "int"],
    skill_profs: {
      stealth: "expertise",
      sleight_of_hand: "proficient",
      acrobatics: "proficient",
      deception: "proficient",
      investigation: "proficient",
      perception: "proficient"
    },
    attacks: [
      { name: "Rapière", ability: "dex", proficient: true, damage: "1d8+4", damage_type: "perforant", notes: "Finesse ; +6 au toucher" },
      { name: "Dague", ability: "dex", proficient: true, damage: "1d4+4", damage_type: "perforant", notes: "Finesse, légère, lancer 6/18 m" },
      { name: "Arc court", ability: "dex", proficient: true, damage: "1d6+4", damage_type: "perforant", notes: "Munitions 24/96 m" }
    ],
    features: [
      { name: "Attaque sournoise", source: "Roublard 1", uses: "1 / tour", description: "1d6 dégâts supplémentaires tous les 2 niveaux (2d6) si avantage ou allié à 1,5 m de la cible." },
      { name: "Expertise", source: "Roublard 1", uses: "permanent", description: "Double le bonus de maîtrise pour Discrétion et les outils de voleur." },
      { name: "Ruse", source: "Roublard 2", uses: "1 / tour", description: "Action bonus : Se cacher, Foncer ou Se désengager." },
      { name: "Main de mage escamotrice", source: "Escroc arcanique 3", uses: "permanent", description: "Main de mage invisible ; peut manipuler des objets, crocheter des serrures à distance." },
      { name: "Jets de sauvegarde", source: "Roublard", uses: "permanent", description: "Dextérité et Intelligence." },
      { name: "Vision dans le noir", source: "Humain", uses: "permanent", description: "Pas de vision dans le noir (humain standard)." },
      { name: "Contact criminel", source: "Criminel", uses: "permanent", description: "Connaît un réseau souterrain d'informateurs et de receleurs." }
    ],
    spells: [
      { name: "Main de mage", level: 0, school: "Conjuration", casting_time: "1 action", range: "9 m", components: "V, S", duration: "1 minute", description: "Main spectrale qui peut manipuler des objets à distance.", prepared: true, concentration: false, ritual: false },
      { name: "Illusion mineure", level: 0, school: "Illusion", casting_time: "1 action", range: "9 m", components: "S, M", duration: "1 minute", description: "Petit son ou image statique.", prepared: true, concentration: false, ritual: false },
      { name: "Prestidigitation", level: 0, school: "Transmutation", casting_time: "1 action", range: "3 m", components: "V, S", duration: "1 heure", description: "Petit tour de magie.", prepared: true, concentration: false, ritual: false },
      { name: "Déguisement", level: 1, school: "Illusion", casting_time: "1 action", range: "Personnelle", components: "V, S", duration: "1 heure", description: "Modifie son apparence et ses vêtements.", prepared: true, concentration: false, ritual: false },
      { name: "Charme-personne", level: 1, school: "Enchantement", casting_time: "1 action", range: "9 m", components: "V, S", duration: "1 heure", description: "Un humanoïde vous prend pour un ami s'il échoue son JdS de Sagesse.", prepared: true, concentration: false, ritual: false },
      { name: "Image silencieuse", level: 1, school: "Illusion", casting_time: "1 action", range: "18 m", components: "V, S, M", duration: "10 minutes (concentration)", description: "Crée l'image visuelle d'un objet ou d'une créature.", prepared: true, concentration: true, ritual: false }
    ],
    spell_slots: { 1: { max: 2, used: 0 } },
    equipment: [
      { name: "Rapière", qty: 1, weight: 2, notes: "" },
      { name: "Dague", qty: 2, weight: 1, notes: "" },
      { name: "Arc court", qty: 1, weight: 1, notes: "" },
      { name: "Flèches", qty: 20, weight: 0.05, notes: "" },
      { name: "Armure de cuir cloutée", qty: 1, weight: 13, notes: "CA 12 + DEX" },
      { name: "Outils de voleur", qty: 1, weight: 1, notes: "Maîtrise" },
      { name: "Cape sombre", qty: 1, weight: 1, notes: "Avantage à la Discrétion par faible lumière" }
    ],
    currencies: { pp: 0, gp: 60, ep: 0, sp: 20, cp: 5 },
    conditions: [],
    death_saves: { successes: 0, failures: 0 },
    appearance: "Cheveux noirs coupés court, yeux gris, sourire en coin. Toujours vêtu de cuir sombre et de gants.",
    personality: "Sarcastique, prudente et pragmatique. Elle teste les gens avant de leur faire confiance.",
    ideals: "La liberté avant tout ; personne ne devrait décider à sa place.",
    bonds: "Elle doit une grosse somme à un seigneur du crime de la capitale.",
    flaws: "L'appât du gain la pousse à prendre des risques inutiles.",
    backstory: "Escroc de basse naissance, Kael a appris la magie en décryptant des parchemins volés. Elle fuit ses créanciers et cherche un moyen de s'affranchir de son passé.",
    notes: "A un contact à Valmore : le marchand Vorlag. Ne le dit pas aux autres.",
    color: "#4a6fa5"
  }
];

const npcs = [
  {
    name: "Aldric Vane",
    role: "Bourgmestre de Valmore",
    description: "Un homme âgé au dos voûté, toujours vêtu d'un manteau de velours élimé. Il connaît chaque pierre du village.",
    secret: "Il a scellé un pacte avec une entité des ombres pour épargner Valmore d'une épidémie. Le prix : un souvenir et une vie chaque nouvelle lune. Il commence à oublier les visages de ses proches.",
    attitude: "amical",
    location: "Manoir du bourgmestre"
  },
  {
    name: "Mirelle",
    role: "Prophétesse aveugle",
    description: "Une femme drapée de blanc, les yeux voilés, qui vit dans une tour en ruine à l'écart du village. Elle parle par énigmes.",
    secret: "Elle sait que le pacte se retournera contre Valmore. Elle attend que les signes s'accomplissent et teste les aventuriers.",
    attitude: "neutre",
    location: "Tour de l'Aube"
  },
  {
    name: "Bren Hardivane",
    role: "Capitaine de la garde",
    description: "Un colosse taciturne à la mâchoire carrée, loyal au bourgmestre jusqu'à l'os.",
    secret: "Il cache que deux de ses gardes ont disparu dans les catacombes ; il a peur de perdre la face.",
    attitude: "méfiant",
    location: "Caserne de la garde"
  },
  {
    name: "Vorlag",
    role: "Marchand d'ombres",
    description: "Un homme aux doigts couverts de bagues, à la voix mielleuse. Sa boutique est toujours ouverte, même la nuit.",
    secret: "Il est le contact de Kael. Il vend des artefacts contenant des fragments d'ombre et en sait plus qu'il ne le prétend sur le pacte.",
    attitude: "intéressé",
    location: "Échoppe de la Lanterne Noire"
  },
  {
    name: "La Veuve des Brumes",
    role: "Entité du pacte",
    description: "Une silhouette de brume et de plumes noires qui apparaît les nuits de nouvelle lune. Sa voix ressemble au vent dans les cheminées.",
    secret: "Ce n'est pas un démon mais une ancienne gardienne de la vallée, corrompue par le chagrin. Les trois sceaux de l'Aube peuvent la libérer ou l'anéantir.",
    attitude: "hostile",
    location: "Catacombes de Valmore"
  }
];

const scenes = [
  {
    title: "Arrivée à Valmore",
    summary: "Les aventuriers découvrent un village sur le qui-vive, des nuits anormalement longues et des disparitions inexpliquées.",
    content:
      "Les PJ arrivent au crépuscule. Les habitants se barricadent tôt et évitent de croiser leur regard. " +
      "Au centre du village, une fontaine est recouverte de sel et de runes effacées. " +
      "Elara remarque que les affiches de disparition portent toutes la même date : la dernière nouvelle lune.\n\n" +
      "Rencontres : Bren à l'entrée (méfiant), Vorlag qui propose son aide contre une faveur, un enfant qui murmure qu'« elle revient ce soir ».\n\n" +
      "Objectif : obtenir un gîte et une première piste vers le manoir du bourgmestre.",
    status: "done",
    location: "Place du village",
    order_index: 0
  },
  {
    title: "La disparition du bourgmestre",
    summary: "Aldric Vane a disparu. Son manoir est vide, mais une lettre et un passage secret attendent les PJ.",
    content:
      "Le manoir est plongé dans le silence. La table est mise pour cinq, mais un couvert est renversé. " +
      "Une lettre inachevée mentionne « les trois sceaux » et « la lune des ombres ».\n\n" +
      "Indices :\n" +
      "- Un coffre dissimulé contient un journal qui confirme le pacte.\n" +
      "- Une trappe descend vers les catacombes, verrouillée par un sceau brisé.\n" +
      "- Bren refuse d'entrer, mais finit par avouer la disparition de ses gardes.\n\n" +
      "Décision clé : faire confiance à Bren ou lui mentir pour accéder aux catacombes.",
    status: "active",
    location: "Manoir Vane",
    order_index: 1
  },
  {
    title: "Les catacombes scellées",
    summary: "Un dédale d'ossements et de portes scellées. Les PJ cherchent le premier sceau de l'Aube.",
    content:
      "Sous le manoir, les catacombes s'enfoncent dans la roche. Des chandelles noires brûlent sans se consumer. " +
      "Des ombres rampent sur les murs et murmurent les noms des PJ.\n\n" +
      "Rencontres :\n" +
      "- Deux gardes transformés en ombres (FP 1/2, vulnérables à la lumière).\n" +
      "- Une énigme des trois portes (Pierre, Racine, Plume) ; seule la Racine est sûre.\n" +
      "- Le premier sceau de l'Aube, protégé par un gardien de pierre.\n\n" +
      "Astuce : la lumière du jour et les sorts radiants révèlent les passages cachés.",
    status: "planned",
    location: "Catacombes de Valmore",
    order_index: 2
  },
  {
    title: "Le pacte de l'ombre",
    summary: "La Veuve des Brumes propose un marché aux PJ : reprendre le pacte pour sauver Valmore, ou le briser au risque de tout perdre.",
    content:
      "Dans une salle circulaire inondée de brume, la Veuve des Brumes se manifeste. Elle parle avec la voix de ceux que les PJ ont perdus.\n\n" +
      "Elle révèle : le pacte a protégé le village d'une peste, mais chaque nouvelle lune elle réclame un souvenir. Aldric a oublié sa famille ; bientôt elle prendra les noms des villageois.\n\n" +
      "Elle propose :\n" +
      "- Reprendre le pacte en échange de la vie du bourgmestre et d'un secret sur chaque PJ.\n" +
      "- Ou réunir les trois sceaux pour la libérer de son chagrin… au risque de déchaîner les ombres.\n\n" +
      "Point de bascule de la campagne : le choix des joueurs change la fin.",
    status: "planned",
    location: "Cœur des catacombes",
    order_index: 3
  },
  {
    title: "Le conclave des trois lunes",
    summary: "Les PJ doivent réunir les sceaux avec l'aide de Mirelle, Vorlag et Bren, chacun poursuivant ses propres intérêts.",
    content:
      "La prophétesse Mirelle accepte enfin de parler clairement. Elle indique que les sceaux sont dispersés : l'un dans la tour, l'autre chez Vorlag, le dernier dans le camp des ombres.\n\n" +
      "Chaque allié a un prix :\n" +
      "- Mirelle veut que les PJ renoncent à un souvenir.\n" +
      "- Vorlag veut l'anneau du bourgmestre.\n" +
      "- Bren veut que la vérité sur les gardes disparus reste cachée.\n\n" +
      "C'est le moment des négociations et des trahisons possibles.",
    status: "planned",
    location: "Tour de l'Aube",
    order_index: 4
  },
  {
    title: "L'aube de Valmore",
    summary: "Confrontation finale : new lune, rituel des trois sceaux, et le destin de la Veuve des Brumes.",
    content:
      "La nouvelle lune tombe sur Valmore. Les ombres envahissent les rues. Les PJ doivent accomplir le rituel des trois sceaux avant que la Veuve ne réclame sa dernière offrande.\n\n" +
      "Trois issues possibles :\n" +
      "- Libérer la Veuve : elle repart, mais la vallée perd sa protection.\n" +
      "- La bannir : les ombres se déchaînent, le village est sauvé au prix de vies.\n" +
      "- Prendre sa place : un PJ devient le nouveau gardien, lié à la vallée.\n\n" +
      "Épilogue à adapter selon les choix et les liens noués.",
    status: "planned",
    location: "Place du village",
    order_index: 5
  }
];

const quests = [
  {
    title: "Retrouver Aldric Vane",
    description: "Le bourgmestre a disparu. Sa dernière trace mène aux catacombes sous son manoir.",
    status: "active",
    reward: "200 po et la gratitude du village",
    notes: "Bren peut fournir une clé de la caserne si on lui promet de ne pas ébruiter la disparition de ses gardes."
  },
  {
    title: "Découvrir la source des ombres",
    description: "Les nuits s'allongent et des ombres rôdent. Comprendre le pacte avant la prochaine nouvelle lune.",
    status: "active",
    reward: "Savoir interdit",
    notes: "Le journal d'Aldric et les carnets de Vorlag se complètent."
  },
  {
    title: "Protéger les villageois",
    description: "Chaque nouvelle lune, une vie est réclamée. Trouver un moyen de rompre le cycle.",
    status: "open",
    reward: "Faveurs des familles de Valmore",
    notes: "Les villageois se méfient des étrangers ; gagner leur confiance ouvre des portes."
  },
  {
    title: "Réunir les trois sceaux de l'Aube",
    description: "Trois sceaux anciens peuvent libérer ou bannir la Veuve des Brumes.",
    status: "open",
    reward: "Le destin de la vallée",
    notes: "Un sceau dans la tour de Mirelle, un chez Vorlag, un au camp des ombres."
  }
];

const notes = [
  {
    title: "Session 0 — Création du groupe",
    content:
      "Création des personnages et des liens.\n" +
      "- Elara et Kael se connaissent d'une ancienne arnaque à Hauterive.\n" +
      "- Thorin a sauvé Lyra d'un ours corrompu ; elle lui doit la vie.\n" +
      "- Le groupe voyage ensemble vers Valmore pour enquêter sur des disparitions.\n\n" +
      "Ton de la campagne : mystère gothique, horreur douce, choix moraux.",
    session_date: "2026-01-10"
  },
  {
    title: "Session 1 — Les portes closes",
    content:
      "Arrivée à Valmore. Le groupe a convaincu Bren de les laisser entrer après une démonstration de force de Thorin.\n" +
      "Ils ont rencontré Vorlag, qui a reconnu Kael et proposé un marché douteux.\n" +
      "Fin de session : le groupe découvre le manoir vide et la trappe scellée.\n\n" +
      "À retenir : Lyra a senti une corruption dans la fontaine. Elara a entendu une voix murmurer le nom de son frère.",
    session_date: "2026-01-24"
  }
];

export function ensureSeed() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM campaigns').get().c;
  if (count > 0) return false;

  const insertCampaign = db.prepare(`
    INSERT INTO campaigns (title, description, setting, level_range, status)
    VALUES (@title, @description, @setting, @level_range, @status)
  `);

  const insertCharacter = db.prepare(`
    INSERT INTO characters (
      campaign_id, name, player_name, race, class, subclass, level, background, alignment, xp,
      armor_class, speed, max_hp, current_hp, temp_hp, hit_dice_max, hit_dice_used,
      initiative_bonus, str, dex, con, int, wis, cha, spellcasting_ability,
      saving_throw_profs, skill_profs, attacks, features, spells, spell_slots,
      equipment, currencies, conditions, death_saves, appearance, personality,
      ideals, bonds, flaws, backstory, notes, color
    ) VALUES (
      @campaign_id, @name, @player_name, @race, @class, @subclass, @level, @background, @alignment, @xp,
      @armor_class, @speed, @max_hp, @current_hp, @temp_hp, @hit_dice_max, @hit_dice_used,
      @initiative_bonus, @str, @dex, @con, @int, @wis, @cha, @spellcasting_ability,
      @saving_throw_profs, @skill_profs, @attacks, @features, @spells, @spell_slots,
      @equipment, @currencies, @conditions, @death_saves, @appearance, @personality,
      @ideals, @bonds, @flaws, @backstory, @notes, @color
    )
  `);

  const insertNpc = db.prepare(`
    INSERT INTO npcs (campaign_id, name, role, description, secret, attitude, location)
    VALUES (@campaign_id, @name, @role, @description, @secret, @attitude, @location)
  `);

  const insertScene = db.prepare(`
    INSERT INTO scenes (campaign_id, title, summary, content, status, location, order_index)
    VALUES (@campaign_id, @title, @summary, @content, @status, @location, @order_index)
  `);

  const insertQuest = db.prepare(`
    INSERT INTO quests (campaign_id, title, description, status, reward, notes)
    VALUES (@campaign_id, @title, @description, @status, @reward, @notes)
  `);

  const insertNote = db.prepare(`
    INSERT INTO session_notes (campaign_id, title, content, session_date)
    VALUES (@campaign_id, @title, @content, @session_date)
  `);

  const jsonFields = [
    'saving_throw_profs', 'skill_profs', 'attacks', 'features', 'spells',
    'spell_slots', 'equipment', 'currencies', 'conditions', 'death_saves'
  ];

  const run = db.transaction(() => {
    const campaignId = insertCampaign.run(campaign).lastInsertRowid;

    for (const character of characters) {
      const row = { ...character, campaign_id: campaignId };
      for (const field of jsonFields) row[field] = stringifyJSON(row[field]);
      insertCharacter.run(row);
    }
    for (const npc of npcs) insertNpc.run({ ...npc, campaign_id: campaignId });
    for (const scene of scenes) insertScene.run({ ...scene, campaign_id: campaignId });
    for (const quest of quests) insertQuest.run({ ...quest, campaign_id: campaignId });
    for (const note of notes) insertNote.run({ ...note, campaign_id: campaignId });
  });

  run();
  return true;
}
