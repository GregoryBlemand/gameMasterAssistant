# Spécifications — Table du Maître

## 1. Objet et périmètre

Application locale d'assistance au Maître de Donjon pour Donjons & Dragons 5e.
Elle permet de gérer plusieurs campagnes, leurs personnages joueurs, PNJ, scènes, quêtes et notes de session, ainsi que des outils de table (dés, initiative).

Le backend a été migré de Node.js/Express vers **Symfony 7.4 LTS + API Platform 4.1**. Le frontend reste en HTML/CSS/JavaScript natifs et consomme l'API HTTP.

Contraintes :

- fonctionnement 100 % local, sans authentification ;
- base SQLite unique : `data/gamemaster.db` ;
- conservation des données et de la sémantique de l'ancienne application Node ;
- aucune étape de build obligatoire pour le frontend.

## 2. Stack et environnement

| Élément | Version / choix |
| --- | --- |
| Langage backend | PHP 8.2+ |
| Framework | Symfony 7.4 LTS |
| API | API Platform 4.1 |
| ORM | Doctrine ORM 3.7 |
| Base | SQLite |
| Frontend | HTML, CSS, modules ES |
| Documentation API | OpenAPI 3.1, Swagger UI, ReDoc |
| Développement | Docker Compose, PHP 8.2 CLI |
| Tests UI | harnais jsdom externe (`/tmp/gm-test`, non versionné) |

Extensions PHP nécessaires : `ctype`, `iconv`, `pdo_sqlite`, `sqlite3`, `xml`, `dom`, `simplexml`, `xmlreader`, `xmlwriter`, `curl`, `mbstring`.

Le wrapper `bin/php` permet de charger des extensions locales dans les environnements où elles ne sont pas installées globalement. Il lit `PHP_EXT_DIR` ou, par défaut, `$HOME/.local/php-ext/20220829`. L'environnement Docker installe ces extensions directement dans l'image et ne dépend pas du wrapper.

## 3. Architecture

```text
Navigateur
  └── public/index.html + public/js/* (modules ES)
        └── fetch JSON-LD → /api
              └── Symfony 7.4 LTS
                    ├── API Platform (CRUD des ressources)
                    ├── contrôleurs personnalisés (stats, réordonnancement, santé)
                    ├── Doctrine ORM
                    └── SQLite (data/gamemaster.db)
```

Points clés :

- `public/index.php` est le front controller Symfony.
- `HomeController` sert `public/index.html` sur `/`.
- Les routes `/api/*` sont gérées par API Platform ou par des contrôleurs Symfony.
- Le filtre Doctrine `CampaignFilterExtension` restreint les collections à `?campaignId={id}`.
- Le frontend utilise un routage par fragment (`#/dashboard`, `#/characters/1`, etc.).

### 3.1 Environnement de développement Docker

- `compose.yaml` définit un unique service `app` (PHP 8.2 CLI) exposé sur le port `8000`.
- Le code source est monté en bind mount (`.:/app`) ; `data/` et `var/` restent donc sur l'hôte.
- Le conteneur tourne avec l'UID/GID de l'hôte (1000 par défaut, surchargeable via `HOST_UID`/`HOST_GID`).
- `docker/entrypoint.sh` installe les dépendances si `vendor/autoload.php` est absent, applique les migrations, puis lance `app:seed` uniquement si `data/gamemaster.db` n'existait pas avant la migration.
- Le serveur utilisé est le serveur PHP intégré : `php -S 0.0.0.0:8000 -t public`.
- Le healthcheck interroge `GET /api/health`.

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

Règles métier :

- La initiative affichée est calculée à partir du modificateur de Dextérité ; `initiative_bonus` reste un bonus additionnel (0 par défaut dans les données d'exemple).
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

Renvoie un tableau agrégé des capacités (`kind: "feature"`) et sorts (`kind: "spell"`) de tous les personnages de la campagne. Chaque entrée contient les informations de la capacité ou du sort, plus `character_id`, `character_name`, `character_color` et `level`.

#### `POST /api/scenes/reorder`

Corps :

```json
{ "order": [3, 1, 2] }
```

Chaque identifiant reçoit `order_index` selon sa position dans le tableau. Les campagnes concernées voient leur `updated_at` rafraîchi. Réponse : `{ "ok": true }`. Un corps invalide renvoie `400`.

### 5.5 Données d'exemple et seed

`app:seed` lit `data/seed.json` et crée :

- 1 campagne : « Les Ombres de Valmore » ;
- 4 personnages : Elara, Thorin, Lyra, Kael ;
- 5 PNJ ;
- 6 scènes ;
- 4 quêtes ;
- 2 notes de session.

`app:seed --force` supprime d'abord toutes les campagnes (et, par cascade, leurs données), remet les séquences SQLite à zéro, puis recharge le fichier. Les identifiants repartent ainsi à `1`.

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

### 6.2 État et persistance locale

- Campagne sélectionnée : `localStorage["gamemaster.campaignId"]`.
- État d'initiative : conservé par campagne dans le navigateur.
- La campagne est rechargée au démarrage ; si l'identifiant stocké n'existe plus, la première campagne disponible est sélectionnée.

### 6.3 Client API (`public/js/api.js`)

- Envoie `Accept: application/ld+json` sur toutes les requêtes.
- Normalise les collections `hydra:member` ou `member`.
- Déduit `id` depuis `@id` (`/api/characters/12` → `12`).
- Injecte automatiquement `campaign: "/api/campaigns/{id}"` à la création d'une ressource liée.
- Convertit les erreurs API (`detail`, `title`, `violations`) en messages affichables.
- Gère `204 No Content` pour les suppressions.

### 6.4 Contrats d'interface stables

Identifiants utilisés par les tests et le formulaire :

- `#f-name`, `#f-player`, `#f-hpmax`, `#f-hpcur`, `#f-level`, `#f-dex`, `#f-spell-ability` ;
- boutons de sauvegarde de modale : `.modal [data-act="save"]`.

Le champ `initiative_bonus` reste à `0` dans les données d'exemple ; l'initiative est calculée à partir de la Dextérité.

## 7. Sécurité et limites

- Application prévue pour un usage local ou un réseau de confiance.
- Aucune authentification ni gestion de rôles.
- Le serveur PHP intégré n'est pas destiné à une exposition publique.
- Les secrets de campagne (PNJ, notes MJ) ne sont pas protégés.

## 8. Tests et critères d'acceptation

Le harnais jsdom externe couvre 57 scénarios et cible `http://127.0.0.1:8000`, que le serveur soit local ou Docker :

| Suite | Couverture | Résultat attendu |
| --- | --- | --- |
| `test.mjs` | rendu des vues, formulaires, navigation, états vides | 31/31 |
| `flows.mjs` | création/édition/suppression de personnage, scène, PNJ, campagne | 19/19 |
| `detail.mjs` | fiche personnage, PV, emplacements de sorts | 7/7 |

Critères d'acceptation principaux :

1. La campagne d'exemple et ses données sont chargées par `app:seed`.
2. Le tableau de bord affiche les compteurs et la scène en cours.
3. Les CRUD personnages, PNJ, scènes, quêtes et notes fonctionnent via l'API JSON-LD.
4. Les collections sont filtrées par `campaignId`.
5. La suppression d'une campagne supprime ses données liées.
6. Le réordonnancement des scènes persiste `order_index`.
7. Les PV courants sont initialisés à `max_hp` si non fournis.
8. Aucune erreur JavaScript n'est émise pendant les parcours testés.

## 9. Exploitation

### Avec Docker

```bash
HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up --build -d

docker compose logs -f app
docker compose exec app sh
docker compose exec app php bin/console app:seed --force
docker compose exec app php bin/console doctrine:migrations:migrate -n
docker compose run --rm app composer install
docker compose down
```

### Sans Docker

```bash
# Serveur de développement
composer start
# ou
php -S 127.0.0.1:8000 -t public

# Base
php bin/console doctrine:migrations:migrate --no-interaction
php bin/console app:seed
php bin/console app:seed --force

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

- Abonnement Doctrine pour rafraîchir `updated_at` de la campagne lors des modifications de ses enfants.
- Authentification et partage multi-utilisateurs.
- Export/import de campagne au format JSON depuis l'interface.
- Pagination ou recherche serveur si le volume de données augmente.
- Tests automatisés versionnés dans le dépôt.
