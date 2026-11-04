# Table du Maître — Assistant de Donjon

Application web pour **Maître de Donjon / Game Master** de Donjons & Dragons 5e.
Elle regroupe sur un seul écran tout ce qu'il faut pour animer une partie :

- les **fiches complètes des personnages** joueurs ;
- leurs **capacités, traits et sorts** réunis dans une vue d'ensemble ;
- la **trame de l'aventure** en cours (scènes, PNJ, quêtes, journal de session) ;
- des **outils de table** : lanceur de dés et suivi d'initiative.

Les données sont enregistrées dans une base SQLite locale (`data/gamemaster.db`) : aucune connexion internet ni compte n'est nécessaire. Une campagne d'exemple complète (« Les Ombres de Valmore ») est fournie pour découvrir l'outil immédiatement.

![D&D 5e](https://img.shields.io/badge/D%26D-5e-c9a227) ![Symfony](https://img.shields.io/badge/Symfony-7.4-000000) ![API Platform](https://img.shields.io/badge/API%20Platform-4.1-38a3d1) ![PHP](https://img.shields.io/badge/PHP-8.2%2B-777bb4)

## Fonctionnalités

### Tableau de bord
- Vue d'ensemble de la campagne (résumé, lieu, niveaux).
- Compteurs : personnages, PNJ, scènes jouées, quêtes actives.
- Scène en cours, groupe et points de vie, quêtes ouvertes, dernière note de session.

### Fiches de personnages (D&D 5e)
- Identité : joueur, race, classe, sous-classe, niveau, historique, alignement, XP.
- Six caractéristiques avec modificateurs calculés automatiquement.
- Classe d'armure, initiative, vitesse, perception passive.
- Points de vie (barre, PV temporaires, dés de vie, jets de mort).
- Jets de sauvegarde et 18 compétences avec maîtrise / expertise.
- Attaques (bonus au toucher calculé), capacités et traits, sorts par niveau.
- Emplacements de sorts interactifs (cliquer pour cocher/décocher).
- Équipement, bourse, apparence, personnalité, historique et notes du MJ.
- Création, modification, suppression et impression de la fiche.

### Capacités & sorts
- Vue agrégée de tout le groupe, filtrable par personnage, par type (capacité / sort) et par recherche.
- Détail des sorts : niveau, école, incantation, portée, concentration, rituel.

### Aventure
- **Trame** : scènes ordonnées, statuts (à venir / en cours / terminé), réordonnancement, contenu de préparation.
- **PNJ** : rôle, attitude, description et **secrets du MJ**.
- **Quêtes** : statuts (ouverte / en cours / terminée / échouée), récompenses, notes.
- **Journal de session** : compte rendu daté de chaque partie.

### Outils du MJ
- Lanceur de dés (d4 à d100, nombre de dés, modificateur, historique).
- Suivi d'initiative : ajout du groupe en un clic, initiative aléatoire, round et tour en cours, PV, combattants hors combat. L'état est conservé par campagne.

## Stack technique

- **Backend** : Symfony 7.4 LTS, API Platform 4.1, Doctrine ORM 3, SQLite.
- **Développement** : Docker Compose (PHP 8.2 + serveur intégré).
- **Frontend** : HTML/CSS/JavaScript natifs (modules ES), sans étape de build.
- **Documentation API** : OpenAPI 3.1 + Swagger UI.
- **Thème** : sombre, inspiré des parchemins et du métal, responsive et imprimable.

## Prérequis

### Avec Docker (recommandé)

- **Docker 24+** et **Docker Compose v2**.
- Aucun PHP, Composer ou Node.js sur la machine hôte.

### Sans Docker

- **PHP 8.2 ou supérieur** avec les extensions `ctype`, `iconv`, `pdo_sqlite`, `sqlite3`, `xml`, `dom`, `simplexml`, `xmlreader`, `xmlwriter`, `curl` et `mbstring`.
- **Composer 2.x**.
- Aucun serveur Node.js ni service externe.

Vérification rapide :

```bash
php -m | grep -E 'pdo_sqlite|sqlite3|xml|dom|curl'
```

## Développement avec Docker

Le projet fournit une stack de développement dans `compose.yaml` :

- PHP 8.2 CLI avec les extensions nécessaires (`pdo_sqlite`, `sqlite3`, `xml`, `curl`, `mbstring`, `opcache`) ;
- Composer ;
- serveur PHP intégré sur le port `8000` ;
- code source monté depuis l'hôte ;
- base SQLite persistée dans `data/gamemaster.db`.

### Démarrage

```bash
HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up --build -d
```

Sous Linux avec l'UID/GID `1000` (cas courant), `docker compose up --build -d` suffit.

Au premier démarrage, le conteneur :

1. installe les dépendances si `vendor/autoload.php` est absent ;
2. applique les migrations Doctrine ;
3. charge les données d'exemple lors de la première initialisation (base absente).

Ouvrez ensuite **http://127.0.0.1:8000**.

### Commandes utiles

```bash
docker compose logs -f app                    # logs
docker compose exec app sh                    # shell dans le conteneur
docker compose exec app php bin/console app:seed --force
docker compose exec app php bin/console doctrine:migrations:migrate -n
docker compose exec app composer require ...  # si le conteneur tourne
docker compose run --rm app composer install  # sans conteneur actif
docker compose down                           # arrêt
```

Les fichiers `vendor/`, `var/` et `data/` restent sur l'hôte : l'environnement Docker ne modifie pas la structure du projet.

### Permissions

Le conteneur tourne avec l'UID/GID de l'hôte (`1000` par défaut). Si votre UID/GID diffère, utilisez la commande avec `HOST_UID=$(id -u) HOST_GID=$(id -g)`.

### Réinitialiser la base

```bash
docker compose exec app php bin/console app:seed --force
```

Pour repartir d'une base vide : `docker compose down`, supprimez `data/gamemaster.db`, puis relancez `docker compose up -d` (les migrations et le seed sont rejoués).

## Installation sans Docker

À utiliser si vous préférez PHP local ou si Docker n'est pas disponible.

```bash
cd gameMasterAssistant
composer install
```

La configuration par défaut se trouve dans `.env` :

```dotenv
APP_ENV=dev
APP_SECRET=...
DATABASE_URL="sqlite:///%kernel.project_dir%/data/gamemaster.db"
DEFAULT_URI=http://127.0.0.1:8000
```

### Initialiser la base et les données d'exemple

```bash
mkdir -p data
php bin/console doctrine:migrations:migrate --no-interaction
php bin/console app:seed
```

Ou, en une commande :

```bash
composer setup
```

> SQLite ne supporte pas `doctrine:database:create` dans cette configuration : ne pas lancer cette commande. La migration crée le fichier de base si le dossier `data/` existe.

## Lancement sans Docker

```bash
composer start
```

ou directement :

```bash
php -S 127.0.0.1:8000 -t public
```

Puis ouvrez **http://127.0.0.1:8000** dans votre navigateur.

L'API est disponible sous **http://127.0.0.1:8000/api** et sa documentation sous **http://127.0.0.1:8000/api/docs** (nécessite `Accept: text/html`).

### Environnement sans extensions PHP système (wrapper local)

Certains environnements n'ont pas les extensions PHP nécessaires. Un wrapper `bin/php` charge alors des extensions locales (répertoire `$HOME/.local/php-ext/20220829` ou variable `PHP_EXT_DIR`). Dans ce cas, utilisez les commandes `local` :

```bash
bin/php "$(command -v composer)" install --no-scripts
bin/php bin/console cache:clear
composer setup:local
composer start:local
```

Le wrapper est un contournement local : si les extensions système sont installées, utilisez simplement `php` et les commandes Composer standard.

## API

Toutes les routes sont préfixées par `/api`. Les ressources API Platform utilisent **JSON-LD** : l'en-tête `Accept: application/ld+json` est obligatoire (une requête avec `Accept: application/json` renvoie `406`). Les endpoints personnalisés (`/api/health`, `/overview`, `/full`, `/abilities`, `/reorder`) renvoient du JSON standard.

```bash
curl -H 'Accept: application/ld+json' http://127.0.0.1:8000/api/campaigns
```

### Documentation

```bash
# Swagger UI
curl -H 'Accept: text/html' http://127.0.0.1:8000/api/docs

# OpenAPI 3.1
curl -H 'Accept: application/vnd.openapi+json' http://127.0.0.1:8000/api/docs
```

### Ressources et opérations

| Méthode | Route | Description |
| --- | --- | --- |
| GET / POST | `/api/campaigns` | Lister / créer une campagne |
| GET / PATCH / DELETE | `/api/campaigns/{id}` | Lire / modifier / supprimer |
| GET | `/api/campaigns/{id}/overview` | Données du tableau de bord |
| GET | `/api/campaigns/{id}/full` | Export complet (JSON) |
| GET | `/api/campaigns/{id}/abilities` | Capacités et sorts agrégés |
| GET / POST | `/api/characters?campaignId={id}` | Personnages de la campagne |
| GET / PATCH / DELETE | `/api/characters/{id}` | Fiche d'un personnage |
| GET / POST | `/api/npcs?campaignId={id}` | PNJ |
| GET / PATCH / DELETE | `/api/npcs/{id}` | Fiche d'un PNJ |
| GET / POST | `/api/scenes?campaignId={id}` | Scènes |
| GET / PATCH / DELETE | `/api/scenes/{id}` | Fiche d'une scène |
| POST | `/api/scenes/reorder` | Réordonner la trame |
| GET / POST | `/api/quests?campaignId={id}` | Quêtes |
| GET / PATCH / DELETE | `/api/quests/{id}` | Fiche d'une quête |
| GET / POST | `/api/notes?campaignId={id}` | Notes de session |
| GET / PATCH / DELETE | `/api/notes/{id}` | Fiche d'une note |
| GET | `/api/health` | État du serveur |

La pagination est désactivée : les collections sont retournées intégralement dans `member`.

### Créer une ressource liée à une campagne

```bash
curl -X POST http://127.0.0.1:8000/api/characters \
  -H 'Accept: application/ld+json' \
  -H 'Content-Type: application/ld+json' \
  -d '{"campaign":"/api/campaigns/1","name":"Nouveau personnage","max_hp":12}'
```

- `POST` : `Content-Type: application/ld+json`
- `PATCH` : `Content-Type: application/merge-patch+json`
- La relation `campaign` s'envoie sous forme d'IRI : `/api/campaigns/{id}`.
- Si `max_hp` est fourni sans `current_hp`, les PV courants sont initialisés à `max_hp`.

## Structure du projet

```text
gameMasterAssistant/
├── bin/
│   ├── console                # Console Symfony
│   └── php                    # Wrapper local (extensions PHP)
├── docker/
│   ├── entrypoint.sh          # Installation/migrations/seed au démarrage
│   └── php.ini                # Configuration PHP de développement
├── compose.yaml               # Stack Docker de développement
├── Dockerfile
├── config/
│   ├── packages/              # API Platform, Doctrine, Twig...
│   └── routes.yaml
├── data/
│   ├── seed.json              # Données d'exemple
│   ├── gamemaster.db          # Base SQLite (non versionnée)
│   └── legacy-node.db         # Ancienne base Node (archive)
├── migrations/                # Migrations Doctrine
├── public/
│   ├── index.php              # Front controller Symfony
│   ├── index.html             # Coquille de l'application
│   ├── css/styles.css
│   └── js/
│       ├── app.js             # Routage, navigation, barre latérale
│       ├── api.js             # Client HTTP JSON-LD
│       ├── utils.js
│       ├── labels.js
│       └── views/
├── src/
│   ├── Command/               # SeedCommand (app:seed)
│   ├── Controller/            # Accueil, santé, statistiques, réordonnancement
│   ├── Doctrine/              # Filtre campaignId
│   ├── Entity/                # Campaign, Character, Npc, Scene, Quest, Note
│   └── Repository/
├── templates/                 # Templates Twig (Swagger UI)
└── var/                       # Cache et logs
```

## Données et sauvegarde

- Base de données : `data/gamemaster.db` (SQLite).
- Pour sauvegarder : copiez le fichier `data/gamemaster.db` lorsque le serveur est arrêté.
- Pour restaurer : replacez le fichier au même emplacement.
- **Réinitialiser les données d'exemple** :

```bash
php bin/console app:seed --force
# ou, avec Docker :
docker compose exec app php bin/console app:seed --force
```

L'option `--force` supprime les campagnes existantes, remet les identifiants SQLite à zéro et recharge `data/seed.json`.

## Vérifications et tests

Le harnais de tests d'interface utilisé pendant la migration (jsdom + esbuild) se trouve hors du dépôt, dans `/tmp/gm-test`. Il cible `http://127.0.0.1:8000` : le serveur peut être local ou lancé avec Docker. Il couvre 57 scénarios :

```bash
cd /tmp/gm-test
node test.mjs
node flows.mjs
node detail.mjs
```

Après une modification du frontend, rebundler avant de relancer les tests :

```bash
/tmp/gm-test/node_modules/.bin/esbuild \
  public/js/app.js --bundle --format=iife \
  --outfile=/tmp/gm-test/app.bundle.js
```

Vérification manuelle minimale :

```bash
curl -H 'Accept: application/ld+json' http://127.0.0.1:8000/api/health
curl -H 'Accept: application/ld+json' http://127.0.0.1:8000/api/campaigns
```

## Dépannage

- **Docker : port 8000 déjà utilisé** : arrêtez le serveur local (`docker compose down` ou le processus PHP), puis relancez.
- **Docker : permissions refusées dans `var/` ou `data/`** : relancez avec `HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up --build`.
- **Docker : dépendances obsolètes** : `docker compose run --rm app composer install`.
- **Docker : le healthcheck reste `starting`** : le premier `composer install` peut prendre plusieurs minutes ; suivez `docker compose logs -f app`.
- **406 `Requested format "application/json" is not supported`** : utilisez `Accept: application/ld+json`.
- **Port 8000 déjà utilisé** : lancez `php -S 127.0.0.1:8001 -t public`.
- **`doctrine:database:create` échoue** : normal avec SQLite, sautez cette étape.
- **Les scripts Composer échouent sur `@php`** : utilisez `composer install --no-scripts`, puis `bin/php bin/console cache:clear`.
- **Swagger UI renvoie 500** : vérifiez que `symfony/twig-bundle` et `symfony/asset` sont installés.
- **Extension PHP manquante** : installez `php8.2-sqlite3 php8.2-xml php8.2-curl` ou utilisez `bin/php` / `composer setup:local`.
- **Repartir de zéro** : arrêtez le serveur, supprimez `data/gamemaster.db`, puis relancez la migration et `app:seed`.

## Licence

MIT. Les règles de Donjons & Dragons 5e appartiennent à Wizards of the Coast ; cette application est un outil d'assistance non officiel.
