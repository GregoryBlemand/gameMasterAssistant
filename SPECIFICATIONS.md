# Spécifications — Table du Maître

## 1. Objet et périmètre

Application locale d'assistance au Maître de jeu, multi-systèmes. Chaque campagne choisit un système de jeu qui détermine les fiches de personnage, les capacités, le vocabulaire et les outils de table.
Elle permet de gérer plusieurs campagnes, leurs personnages joueurs, PNJ, scènes, quêtes et notes de session, ainsi que des outils de table (dés, initiative).

Systèmes pris en charge :

- **Donjons & Dragons 5e** (`dnd5e`) : système historique, qui conserve les colonnes dédiées de `Character` ;
- **Donjons & Chatons** (`cats`) : système 3D6, qualités, cœurs, amitié, talents et miagie, stocké dans `Character::systemData`.

Le backend a été migré de Node.js/Express vers **Symfony 7.4 LTS + API Platform 4.1**. Le frontend est une application **React 19** construite avec **Vite 8** ; elle consomme l'API HTTP JSON-LD.

Contraintes :

- fonctionnement 100 % local, sans authentification ;
- base SQLite unique : `data/gamemaster.db` ;
- conservation des données et de la sémantique de l'ancienne application Node pour D&D 5e ;
- build frontend obligatoire pour être servi par Symfony sur `/` ; le développement utilise le serveur Vite avec proxy `/api` ;
- architecture extensible : noyau commun + rulepacks (`App\GameSystem`), afin d'ajouter d'autres systèmes sans modifier le cœur.

## 2. Stack et environnement

| Élément | Version / choix |
| --- | --- |
| Langage backend | PHP 8.5 |
| Framework | Symfony 7.4 LTS |
| API | API Platform 4.1 |
| ORM | Doctrine ORM 3.7 |
| Base | SQLite |
| Frontend | React 19, Vite 8, CSS existant |
| Node | Node 26 en Docker ; 20.19+ ou 22.12+ en local |
| Documentation API | OpenAPI 3.1, Swagger UI, ReDoc |
| Développement | Docker Compose, PHP 8.5 CLI, Node 26 |
| Tests UI | harnais jsdom externe (`/tmp/gm-test`, non versionné) |

Extensions PHP nécessaires : `ctype`, `iconv`, `pdo_sqlite`, `sqlite3`, `xml`, `dom`, `simplexml`, `xmlreader`, `xmlwriter`, `curl`, `mbstring`.

Le wrapper `bin/php` sélectionne un binaire PHP 8.5 : variable `PHP85_BIN`, puis `$HOME/.local/php85/php`, puis commande `php8.5`, puis commande `php` si sa version est au moins 8.5. Il charge `docker/php.ini`. L'environnement Docker fournit PHP 8.5 et ses extensions directement dans l'image et ne dépend pas du wrapper.

## 3. Architecture

```text
Navigateur
  ├── développement : Vite (port 5173) → frontend/src/* (React)
  │     └── proxy /api
  └── production : public/index.html → public/build/app.js + app.css
        └── fetch JSON-LD → /api
              └── Symfony 7.4 LTS
                    ├── API Platform (CRUD des ressources)
                    ├── contrôleurs personnalisés (stats, réordonnancement, santé)
                    ├── Doctrine ORM
                    └── SQLite (data/gamemaster.db)
```

Points clés :

- `public/index.php` est le front controller Symfony.
- `HomeController` sert `public/index.html` sur `/` après avoir vérifié la présence de `public/build/app.js`.
- Les routes `/api/*` sont gérées par API Platform ou par des contrôleurs Symfony.
- Le filtre Doctrine `CampaignFilterExtension` restreint les collections à `?campaignId={id}`.
- Le frontend React utilise un routage par fragment (`#/dashboard`, `#/characters/1`, etc.) implémenté sans dépendance de routage.
- En développement, `frontend/vite.config.js` proxyfie `/api` vers le backend (`VITE_API_PROXY`, `http://app:8000` sous Docker).

### 3.1 Systèmes de jeu (rulepacks)

Le noyau ne connaît qu'une interface et un registre ; chaque système fournit ses règles et son schéma.

```text
src/GameSystem/
├── GameSystemInterface.php   # contrat d'un système
├── AbstractGameSystem.php    # implémentations par défaut
├── Dnd5eSystem.php           # D&D 5e (colonnes legacy)
├── CatsSystem.php            # Donjons & Chatons (system_data)
└── GameSystemRegistry.php    # catalogue ordonné, défaut dnd5e
```

`GameSystemInterface` expose :

| Méthode | Rôle |
| --- | --- |
| `getId()` / `getLabel()` / `getShortLabel()` / `getDescription()` / `getIcon()` | identité du système |
| `getAbilityKinds()` | types d'entrées de la vue agrégée (`feature`/`spell`, `talent`/`spell`) |
| `getCharacterDefaults()` | valeurs par défaut des données système |
| `getCharacterSchema()` | schéma déclaratif de la fiche |
| `validateCharacterData(array $data)` | validation métier, retourne une liste de messages |
| `collectAbilities(Character $character)` | extraction des capacités pour `/abilities` |
| `toArray()` | sérialisation pour `/api/game-systems` |

Le registre est injecté par autoconfiguration Symfony (`GameSystemInterface`), avec `dnd5e` comme système par défaut ; `all()` place le système par défaut en tête puis trie par identifiant.

`GameSystemValidationSubscriber` s'abonne à `prePersist` / `preUpdate` via `#[AsDoctrineListener]` et :

- refuse un système de campagne inconnu ;
- valide `Character::systemData` avec le rulepack de la campagne ;
- refuse le changement de système d'une campagne dès qu'elle contient au moins un personnage.

Côté frontend, `frontend/src/systems/` duplique le catalogue minimal (`index.js`, `dnd5e.js`, `cats.js`) pour adapter la navigation, les libellés et les formulaires sans aller-retour API à chaque rendu. Les métadonnées complètes restent servies par l'API.

### 3.2 Environnement de développement Docker

- `compose.yaml` définit deux services : `app` (PHP 8.5 CLI, port `8000`) et `frontend` (Node 26, Vite, port `5173`).
- Le code source est monté en bind mount (`.:/app`) ; `data/` et `var/` restent donc sur l'hôte.
- Le service `app` tourne avec l'UID/GID de l'hôte (1000 par défaut, surchargeable via `HOST_UID`/`HOST_GID`).
- `docker/entrypoint.sh` installe les dépendances si `vendor/autoload.php` est absent, applique les migrations, puis lance `app:seed` uniquement si `data/gamemaster.db` n'existait pas avant la migration.
- Le serveur utilisé est le serveur PHP intégré : `php -S 0.0.0.0:8000 -t public`.
- Le service `frontend` installe les dépendances npm puis lance `vite --host 0.0.0.0` ; `frontend/node_modules` est isolé dans un volume Docker nommé.
- Le build de production (`public/build/`) est généré par `npm run build` et servi statiquement par le serveur PHP.
- Le healthcheck du backend interroge `GET /api/health`.

## 4. Modèle de données

### 4.1 `BaseEntity` (MappedSuperclass)

Toutes les entités héritent de `BaseEntity` :

| Champ | Type | Sérialisation | Rôle |
| --- | --- | --- | --- |
| `id` | integer, auto | `id` | Identifiant |
| `createdAt` | datetime_immutable | `created_at` | Création |
| `updatedAt` | datetime_immutable | `updated_at` | Dernière modification |

`onPrePersist()` initialise `created_at` et `updated_at` ; `onPreUpdate()` met à jour `updated_at`.

### 4.2 `Campaign` (table `campaigns`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | obligatoire |
| `description` | text | `description` | `''` |
| `setting` | string(180) | `setting` | `''` |
| `levelRange` | string(40) | `level_range` | `''` |
| `status` | string(20) | `status` | `active` |
| `system` | string(50) | `system` | `dnd5e` |

`system` identifie le rulepack de la campagne (`dnd5e` ou `cats`). Il est validé par le registre et verrouillé dès qu'un personnage existe.

Relations : `characters`, `npcs`, `scenes`, `quests`, `notes` en `OneToMany`, avec `cascade: ['remove']` et `orphanRemoval: true`. La suppression d'une campagne supprime donc ses données liées.

### 4.3 `Character` (table `characters`)

Champs scalaires :

| Champ | Type | Sérialisation |
| --- | --- | --- |
| `name` | string(180) | `name` |
| `playerName` | string(120) | `player_name` |
| `race` | string(80) | `race` |
| `class` | string(80) | `class` |
| `subclass` | string(120) | `subclass` |
| `level` | integer | `level` |
| `background` | string(80) | `background` |
| `alignment` | string(60) | `alignment` |
| `xp` | integer | `xp` |
| `armorClass` | integer | `armor_class` |
| `speed` | integer | `speed` |
| `maxHp` | integer | `max_hp` |
| `currentHp` | integer | `current_hp` |
| `tempHp` | integer | `temp_hp` |
| `hitDiceMax` | string(20) | `hit_dice_max` |
| `hitDiceUsed` | integer | `hit_dice_used` |
| `initiativeBonus` | integer | `initiative_bonus` |
| `str`, `dex`, `con`, `int`, `wis`, `cha` | integer | `str`, `dex`, `con`, `int`, `wis`, `cha` |
| `spellcastingAbility` | string(3) | `spellcasting_ability` |
| `appearance`, `personality`, `ideals`, `bonds`, `flaws`, `backstory`, `notes` | text | mêmes noms |
| `color` | string(9) | `color` |

Champs JSON :

| Champ | Sérialisation | Structure |
| --- | --- | --- |
| `savingThrowProfs` | `saving_throw_profs` | tableau de clés : `["str","dex",...]` |
| `skillProfs` | `skill_profs` | objet `{ "athletics": "proficient", "stealth": "expertise" }` |
| `attacks` | `attacks` | `{ name, ability, proficient, damage, damage_type, notes }` |
| `features` | `features` | `{ name, source, uses, description }` |
| `spells` | `spells` | `{ name, level, school, casting_time, range, components, duration, description, prepared, concentration, ritual }` |
| `spellSlots` | `spell_slots` | objet `{ "1": { "max": 4, "used": 0 }, "2": { "max": 3, "used": 0 } }` |
| `equipment` | `equipment` | `{ name, qty, weight, notes }` |
| `currencies` | `currencies` | `{ pp, gp, ep, sp, cp }` |
| `conditions` | `conditions` | tableau de chaînes |
| `deathSaves` | `death_saves` | `{ successes, failures }` |
| `systemData` | `system_data` | objet libre validé par le rulepack (D&C : qualités, cœurs, amitié, talents, sorts, objets, expérience) |

Règles métier :

- `getSystem()` retourne le système de la campagne liée, ou `dnd5e` par défaut.
- Pour `dnd5e`, les colonnes historiques restent la source de vérité ; `system_data` reste vide.
- Pour `cats`, les données de fiche vivent dans `system_data` ; les colonnes legacy ne sont pas utilisées (seuls `name`, `player_name`, `color`, `notes` et les textes de personnalité sont partagés).
- Les données système sont validées à l'écriture par `GameSystemInterface::validateCharacterData()`.
- La initiative affichée est calculée à partir du modificateur de Dextérité ; `initiative_bonus` reste un bonus additionnel (0 par défaut dans les données d'exemple). Pour D&C, l'initiative est un d20 sans modificateur de caractéristique.
- Les modificateurs de caractéristiques et le bonus d'attaque sont calculés côté client.
- `setMaxHp()` initialise `current_hp` à la nouvelle valeur si les PV courants n'ont pas été explicitement modifiés lors de la création ou de la mise à jour.

### 4.4 `Npc` (table `npcs`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `name` | string(180) | `name` | `''` |
| `role` | string(180) | `role` | `''` |
| `description` | text | `description` | `''` |
| `secret` | text | `secret` | `''` |
| `attitude` | string(40) | `attitude` | `neutre` |
| `location` | string(180) | `location` | `''` |

### 4.5 `Scene` (table `scenes`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | `''` |
| `summary` | text | `summary` | `''` |
| `content` | text | `content` | `''` |
| `status` | string(20) | `status` | `planned` |
| `location` | string(180) | `location` | `''` |
| `orderIndex` | integer | `order_index` | `0` |

Statuts utilisés par l'interface : `planned`, `active`, `done`.

### 4.6 `Quest` (table `quests`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | `''` |
| `description` | text | `description` | `''` |
| `status` | string(20) | `status` | `open` |
| `reward` | string(180) | `reward` | `''` |
| `notes` | text | `notes` | `''` |

Statuts utilisés : `open`, `active`, `done`, `failed`.

### 4.7 `Note` (table `session_notes`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | `''` |
| `content` | text | `content` | `''` |
| `sessionDate` | string(20) | `session_date` | `''` |

### 4.8 `system_data` Donjons & Chatons

Structure validée par `CatsSystem` :

| Clé | Type | Contrainte |
| --- | --- | --- |
| `costaud`, `malin`, `mignon` | entier | 1 à 5 |
| `heart_current` | entier | 0 à `costaud + malin` |
| `friendship_current` | entier | 0 à `mignon` |
| `childhood` | chaîne | enfance parmi la liste du jeu |
| `gift`, `trait` | chaîne | libres |
| `talents` | liste de chaînes | noms de talents non vides |
| `spells` | liste | `{ name, voie, quality, difficulty (1-4), description, used }` |
| `equipment` | liste | `{ name, qty ≥ 0, notes }` |
| `experience` | entier | ≥ 0 |

Règles du système 3D6 :

- un jet utilise 3d6 ; **avantage** → 4d6, **désavantage** → 2d6 (ils s'annulent) ;
- un dé est un succès si son résultat est **inférieur ou égal** à la qualité choisie ;
- la difficulté est un nombre de succès requis (1 à 4) ;
- trois dés identiques déclenchent un **heureux imprévu**, que le jet réussisse ou non.

## 5. API HTTP

### 5.1 Conventions

- Préfixe : `/api`.
- Format de lecture : **JSON-LD** (`Accept: application/ld+json`) pour les ressources API Platform ; **JSON standard** pour les endpoints personnalisés.
- Format d'écriture : `application/ld+json` pour `POST`, `application/merge-patch+json` pour `PATCH`.
- Pagination désactivée : les collections renvoient tous les éléments dans `member`.
- Les dates sont sérialisées au format ISO 8601.
- Les erreurs utilisent le format Problem Details d'API Platform (`detail`, `title`, `violations`).
- Les relations s'écrivent sous forme d'IRI : `"campaign": "/api/campaigns/1"`.

Exemple de lecture :

```bash
curl -H 'Accept: application/ld+json' \
  'http://127.0.0.1:8000/api/characters?campaignId=1'
```

### 5.2 Ressources API Platform

Chaque ressource expose `GetCollection`, `Post`, `Get`, `Patch`, `Delete`.

| Ressource | Collection | Filtre |
| --- | --- | --- |
| Campaign | `/api/campaigns` | — |
| Character | `/api/characters` | `?campaignId={id}` |
| Npc | `/api/npcs` | `?campaignId={id}` |
| Scene | `/api/scenes` | `?campaignId={id}` |
| Quest | `/api/quests` | `?campaignId={id}` |
| Note | `/api/notes` | `?campaignId={id}` |

Ordres par défaut :

- campagnes : `title ASC` ;
- personnages, PNJ : `name ASC` ;
- scènes : `order_index ASC`, puis `id ASC` ;
- quêtes, notes : `id ASC` (les notes du tableau de bord sont triées par `session_date DESC`).

### 5.3 Filtre campagne

`CampaignFilterExtension` s'applique à toute entité implémentant `CampaignScopedInterface`. Si le paramètre `campaignId` est un entier valide, la requête ajoute :

```sql
IDENTITY(root.campaign) = :campaignId
```

Sans paramètre, la collection complète est renvoyée.

### 5.4 Endpoints personnalisés

#### `GET /api/game-systems`

Catalogue des systèmes, le système par défaut (`dnd5e`) en premier. Chaque entrée contient `id`, `label`, `short_label`, `description`, `icon`, `ability_kinds`, `character_defaults`, `character_schema` et, pour D&C, `meta` (qualités, talents, enfances, voies).

#### `GET /api/game-systems/{id}`

Détail d'un système (`dnd5e` ou `cats`). Un identifiant inconnu renvoie `404`.

#### `GET /api/health`

Réponse :

```json
{ "ok": true, "time": "2026-11-04T12:00:00+00:00" }
```

#### `GET /api/campaigns/{id}/overview`

Réponse :

```json
{
  "campaign": { ... },
  "counts": {
    "characters": 4,
    "npcs": 5,
    "scenes": 6,
    "scenesDone": 0,
    "quests": 4,
    "questsActive": 0,
    "notes": 2
  },
  "characters": [ ... ],
  "currentScene": { ... } ,
  "activeQuests": [ ... ],
  "lastNote": { ... }
}
```

`currentScene` est la première scène `active`, sinon la première scène `planned`. `activeQuests` contient les quêtes `active` ou `open`.

#### `GET /api/campaigns/{id}/full`

Export complet :

```json
{
  "campaign": { ... },
  "characters": [ ... ],
  "npcs": [ ... ],
  "scenes": [ ... ],
  "quests": [ ... ],
  "notes": [ ... ]
}
```

#### `GET /api/campaigns/{id}/abilities`

Renvoie un tableau agrégé des capacités et sorts de tous les personnages de la campagne. Les types dépendent du système (`ability_kinds`) : `feature`/`spell` pour D&D 5e, `talent`/`spell` pour Donjons & Chatons. Chaque entrée contient les informations de la capacité ou du sort, plus `character_id`, `character_name`, `character_color` et `level`. Pour D&C, les entrées de type `talent` portent `source`, et les sorts portent `voie`, `quality`, `difficulty` et `used`.

#### `POST /api/scenes/reorder`

Corps :

```json
{ "order": [3, 1, 2] }
```

Chaque identifiant reçoit `order_index` selon sa position dans le tableau. Les campagnes concernées voient leur `updated_at` rafraîchi. Réponse : `{ "ok": true }`. Un corps invalide renvoie `400`.

### 5.5 Données d'exemple et seed

`app:seed` charge **par défaut les deux campagnes d'exemple**. Il lit `data/seed.json` et `data/seed-cats.json`, puis crée :

- une campagne D&D 5e : « Les Ombres de Valmore » (`system: "dnd5e"`) ;
- 4 personnages : Elara, Thorin, Lyra, Kael ;
- 5 PNJ, 6 scènes, 4 quêtes et 2 notes de session ;
- une campagne Donjons & Chatons : « Sur les toits de Ronceval » (`system: "cats"`) ;
- 3 chatons avec leurs qualités, cœurs, amitié, talents, sorts et objets ;
- 3 PNJ, 4 scènes, 3 quêtes et 2 notes.

Options :

- `--dnd` : charge uniquement l'exemple D&D 5e ;
- `--cats` : charge uniquement l'exemple Donjons & Chatons ;
- `--force` : supprime d'abord toutes les campagnes (et, par cascade, leurs données), remet les séquences SQLite à zéro, puis recharge la sélection.

`--dnd` et `--cats` sont incompatibles. Sans `--force`, chaque campagne est ajoutée uniquement si son titre n'existe pas déjà ; les campagnes absentes de la sélection sont conservées.

## 6. Frontend

### 6.1 Routage

Routage par hash :

| Fragment | Vue |
| --- | --- |
| `#/dashboard` | Tableau de bord |
| `#/characters` | Liste des personnages |
| `#/characters/{id}` | Fiche personnage |
| `#/abilities` | Capacités et sorts |
| `#/adventure` | Aventure (trame, PNJ, quêtes, journal) |
| `#/tools` | Outils du MJ |

Sans campagne sélectionnée, un écran d'accueil est affiché.

Le rendu dépend du système de la campagne :

- la barre latérale et les titres changent (Personnages/Chatons, Capacités & sorts/Talents & miagie) ;
- `#/characters` rend `CharactersView` (D&D 5e) ou `CatsCharactersView` (D&C) ;
- le tableau de bord affiche les PV ou les cœurs et l'amitié selon le système ;
- les outils proposent le lanceur de dés D&D et/ou le jet de qualité 3D6.

### 6.2 État et persistance locale

- Campagne sélectionnée : `localStorage["gamemaster.campaignId"]`.
- État d'initiative : conservé par campagne dans le navigateur.
- La campagne est rechargée au démarrage ; si l'identifiant stocké n'existe plus, la première campagne disponible est sélectionnée.

### 6.3 Organisation React

- `frontend/src/App.jsx` : chargement des campagnes, catalogue des systèmes, barre latérale, en-tête, sélection de campagne et routage. Le contexte expose `systems`, `system` et `refreshChrome`.
- `frontend/src/views/` : `DashboardView`, `CharactersView`, `AbilitiesView`, `AdventureView`, `ToolsView` et formulaires de création/édition.
- `frontend/src/views/cats/` : `CatsCharactersView` (liste + fiche complète) et `CatsCharacterForm` (formulaire complet D&C).
- `frontend/src/systems/` : registre local (`index.js`), `dnd5e.js`, `cats.js` (qualités, talents, voies, enfances, helpers de calcul des maximums).
- `frontend/src/components/` : modale, toasts, confirmation, formulaire de campagne, barre de PV, état vide.
- `frontend/src/lib/api.js` : client HTTP JSON-LD, dont `gameSystems()`.
- `frontend/src/lib/hash.js` : routage par fragment.
- `frontend/src/lib/labels.js` et `utils.js` : libellés métier et calculs D&D.
- `frontend/src/styles.css` : feuille de style de l'application, y compris les composants D&C.

Le build Vite produit `public/build/app.js` et `public/build/app.css`, chargés par `public/index.html`.

### 6.4 Client API (`frontend/src/lib/api.js`)

- Envoie `Accept: application/ld+json` sur toutes les requêtes.
- Normalise les collections `hydra:member` ou `member`.
- Déduit `id` depuis `@id` (`/api/characters/12` → `12`).
- Injecte automatiquement `campaign: "/api/campaigns/{id}"` à la création d'une ressource liée.
- Expose `gameSystems()` pour charger le catalogue (`GET /api/game-systems`).
- Convertit les erreurs API (`detail`, `title`, `violations`) en messages affichables.
- Gère `204 No Content` pour les suppressions.

### 6.5 Contrats d'interface stables

Identifiants utilisés par les tests et les formulaires :

- personnages : `#f-name`, `#f-player`, `#f-hpmax`, `#f-hpcur`, `#f-level`, `#f-dex`, `#f-spell-ability`, `[data-rep]`, `[data-add]` ;
- chatons (D&C) : `#cats-character-form`, `#cat-name`, `#cat-childhood`, `#cat-costaud`, `#cat-malin`, `#cat-mignon`, `#cat-heart`, `#cat-friendship`, `[data-talents]`, `[data-rep="spells"]`, `[data-rep="equipment"]`, `#cat-roll`, `#cat-roll-quality`, `#cat-roll-difficulty` ;
- campagne : `#campaign-form`, `#c-system` (sélection), `#c-system-locked` (verrouillage), `#campaign-select` ;
- aventure : `[data-tab]`, `[data-act="new-scene"]`, `[data-act="new-npc"]`, `[data-act="new-quest"]`, `[data-act="new-note"]`, `[data-scene-*]`, `[data-npc-*]`, `[data-quest-*]`, `[data-note-*]` ;
- outils : `#dice-count`, `#dice-mod`, `[data-die]`, `.dice-total`, `#cat-roll`, `.cats-die`, `#init-party`, `#init-next`, `.init-row`, `.init-row.turn` ;
- boutons de sauvegarde de modale : `.modal [data-act="save"]`.

Le champ `initiative_bonus` reste à `0` dans les données d'exemple ; l'initiative est calculée à partir de la Dextérité.

## 7. Sécurité et limites

- Application prévue pour un usage local ou un réseau de confiance.
- Aucune authentification ni gestion de rôles.
- Le serveur PHP intégré n'est pas destiné à une exposition publique.
- Les secrets de campagne (PNJ, notes MJ) ne sont pas protégés.

## 8. Tests et critères d'acceptation

Le harnais jsdom externe couvre 94 scénarios et cible `http://127.0.0.1:8000`, que le serveur soit local ou Docker :

| Suite | Couverture | Résultat attendu |
| --- | --- | --- |
| `test.mjs` | rendu des vues, formulaires, navigation, états vides (D&D 5e) | 31/31 |
| `flows.mjs` | création/édition/suppression de personnage, scène, PNJ, campagne | 19/19 |
| `detail.mjs` | fiche personnage, PV, emplacements de sorts | 7/7 |
| `cats.mjs` | parcours D&C : dashboard, fiches, talents, miagie, jet de qualité, verrouillage, CRUD chaton | 37/37 |

Après une modification du frontend, reconstruire le bundle puis relancer les tests :

```bash
cd frontend
npm run build
cp ../public/build/app.js /tmp/gm-test/app.bundle.js
cd /tmp/gm-test
node test.mjs
node flows.mjs
node detail.mjs
node cats.mjs
```

Critères d'acceptation principaux :

1. Les campagnes d'exemple (D&D 5e et Donjons & Chatons) et leurs données sont chargées par `app:seed`.
2. Le tableau de bord affiche les compteurs et la scène en cours.
3. Les CRUD personnages, PNJ, scènes, quêtes et notes fonctionnent via l'API JSON-LD.
4. Les collections sont filtrées par `campaignId`.
5. La suppression d'une campagne supprime ses données liées.
6. Le réordonnancement des scènes persiste `order_index`.
7. Les PV courants sont initialisés à `max_hp` si non fournis.
8. Le système d'une campagne est validé, exposé par l'API et verrouillé dès qu'un personnage existe.
9. Les données D&C (`system_data`) sont validées et les vues s'adaptent au système de la campagne.
10. Aucune erreur JavaScript n'est émise pendant les parcours testés.

## 9. Exploitation

### Avec Docker

```bash
HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up --build -d

docker compose logs -f app
docker compose logs -f frontend
docker compose exec app sh
docker compose exec frontend sh
docker compose exec app php bin/console app:seed --force
docker compose exec app php bin/console app:seed --dnd --force
docker compose exec app php bin/console app:seed --cats
docker compose exec app php bin/console doctrine:migrations:migrate -n
docker compose run --rm app composer install
docker compose run --rm frontend sh -c "npm install && npm run build"
docker compose down
```

Développement : ouvrir `http://127.0.0.1:5173` (Vite, proxy `/api`).
Build servi par Symfony : générer `public/build` puis ouvrir `http://127.0.0.1:8000`.

### Sans Docker

```bash
# Serveur de développement (après npm run build)
composer start
# ou
php -S 127.0.0.1:8000 -t public

# Développement frontend avec rechargement à chaud
cd frontend && npm run dev

# Build frontend
cd frontend && npm install && npm run build

# Base
php bin/console doctrine:migrations:migrate --no-interaction
php bin/console app:seed           # D&D 5e + Donjons & Chatons
php bin/console app:seed --dnd     # D&D 5e seul
php bin/console app:seed --cats    # Donjons & Chatons seul
php bin/console app:seed --force   # recharge les deux

# Cache
php bin/console cache:clear
```

Avec le wrapper local :

```bash
composer start:local
composer setup:local
bin/php bin/console cache:clear
```

Logs : `var/log/dev.log`. Le serveur PHP intégré écrit également sur la sortie standard.

## 10. Évolutions possibles

- Ajout d'autres rulepacks (ex. Powered by the Apocalypse, Blades in the Dark) via `GameSystemInterface`.
- Fiche D&C pilotée par `character_schema` plutôt que par un formulaire dédié.
- Abonnement Doctrine pour rafraîchir `updated_at` de la campagne lors des modifications de ses enfants.
- Authentification et partage multi-utilisateurs.
- Export/import de campagne au format JSON depuis l'interface.
- Pagination ou recherche serveur si le volume de données augmente.
- Tests automatisés versionnés dans le dépôt.
