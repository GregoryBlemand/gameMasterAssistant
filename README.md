# Table du Maître — Assistant de JDR

Application web pour **Maître de jeu / Game Master**, pensée pour animer des parties de rôle sur plusieurs systèmes. Chaque campagne choisit son système de jeu, qui adapte les fiches, les vues et les outils.
Elle regroupe sur un seul écran tout ce qu'il faut pour animer une partie :

- les **fiches complètes des personnages** joueurs ;
- leurs **capacités, traits et sorts** réunis dans une vue d'ensemble ;
- la **trame de l'aventure** en cours (scènes, PNJ, quêtes, journal de session) ;
- des **outils de table** : lanceur de dés et suivi d'initiative.

Systèmes pris en charge :

- **Donjons & Dragons 5e** (`dnd5e`) — fiches complètes D&D 5e ;
- **Donjons & Chatons** (`cats`) — système 3D6, qualités, cœurs, amitié, talents et miagie ;
- **Cyberpunk RED** (`cyberpunk`) — rôles, compétences, jets de d10 explosifs, humanité et cyberware.

Les données sont enregistrées dans une base SQLite locale (`data/gamemaster.db`) ; un conteneur MySQL de développement est également disponible pour migrer la base (phase P10). L'application est **multi-utilisateurs** : chaque compte se connecte par email et mot de passe, et accède à un espace adapté à son rôle **dans chaque campagne**. Quatre campagnes d'exemple complètes sont fournies : « Les Ombres de Valmore » (D&D 5e), « Sur les toits de Ronceval » (Donjons & Chatons), « La Boîte de découverte » (Donjons & Chatons) et « Nuit rouge à Night City » (Cyberpunk RED), avec des comptes de démonstration.

![D&D 5e](https://img.shields.io/badge/D%26D-5e-c9a227) ![Donjons %26 Chatons](https://img.shields.io/badge/Donjons%20%26%20Chatons-3D6-e8a33d) ![Cyberpunk RED](https://img.shields.io/badge/Cyberpunk-RED-e2231a) ![Symfony](https://img.shields.io/badge/Symfony-7.4-000000) ![API Platform](https://img.shields.io/badge/API%20Platform-4.1-38a3d1) ![PHP](https://img.shields.io/badge/PHP-8.5-777bb4) ![React](https://img.shields.io/badge/React-19-61dafb) ![Vite](https://img.shields.io/badge/Vite-8-646cff) ![Node](https://img.shields.io/badge/Node-26.13.1-339933)

## Fonctionnalités

### Comptes, rôles et invités
- **Inscription libre** et connexion par email + mot de passe ; access token JWT de 15 min conservé en mémoire et refresh token de 30 jours dans un cookie **HttpOnly / Secure / SameSite=Strict**, renouvelé automatiquement.
- **Vérification d'email obligatoire** : l'inscription envoie un lien d'activation (24 h) ; la connexion est refusée tant que l'adresse n'est pas vérifiée, avec renvoi possible du message.
- **Mot de passe oublié** : lien de réinitialisation à usage unique (1 h) ; le changement révoque toutes les sessions ouvertes.
- **Double authentification TOTP** optionnelle : secret chiffré au repos, QR code local, codes de secours à usage unique, challenge court lors de la connexion, désactivation protégée par mot de passe + code, et révocation automatique lors d'un reset de mot de passe.
- **Limitation de débit** sur la connexion (5 échecs / 5 min par IP + email), la vérification 2FA (5 essais / 5 min par utilisateur et par IP), les inscriptions (10 / h) et les demandes de récupération (5 / 15 min), avec réponse `429` et `Retry-After`.
- Les emails sont écrits localement dans `var/mail/` : aucun serveur SMTP n'est nécessaire pour développer.
- **Rôles calculés par campagne** : un même compte peut être MJ d'une campagne et PJ d'une autre. Le propriétaire peut promouvoir un membre en **co-MJ** : celui-ci gère alors tout le contenu (fiches, PNJ, scènes, quêtes, notes, invitations), mais seul le propriétaire supprime la campagne et gère les membres.
- Les **MJ** voient la liste de leurs campagnes et ouvrent le tableau de bord d'un clic.
- **Gestion des membres** : depuis la carte de campagne, le propriétaire ouvre « Membres & fiches » pour changer un rôle, retirer un joueur, assigner ou libérer une fiche, et supprimer une fiche non assignée. Le retrait d'un membre libère ses fiches et ses propositions sans les supprimer.
- Les **PJ** voient uniquement les campagnes rejointes ; un clic ouvre directement leur fiche (ou la liste de leurs fiches).
- **Invitation par QR code** : le MJ génère un lien à usage unique ou réutilisable, expirant après 7 jours par défaut, avec aperçu public de la campagne et révocation.
- Après acceptation, le PJ peut **créer sa fiche** ou accepter une fiche **proposée par le MJ**.
- **Déconnexion** et redirection automatique vers la connexion en cas de session expirée.

### Systèmes de jeu et campagnes
- **Assistant de création en deux étapes** : choix du système de jeu, puis détails de la campagne.
- Le créateur devient **MJ propriétaire** de la campagne.
- Le système s'applique à toute la campagne : fiches, navigation, vocabulaire et outils s'adaptent automatiquement.
- **Verrouillage du système** dès qu'un personnage existe dans la campagne (contrôlé par l'API et par l'interface).
- **Suppression d'une campagne** par son MJ propriétaire, après confirmation, même si elle est en cours.
- Catalogue exposé par l'API (`/api/game-systems`) : identité, types de capacités et schéma de fiche de chaque système.
- **Horodatage automatique** : `updated_at` d'une campagne est rafraîchi dès qu'un de ses enfants (personnage, PNJ, scène, quête, note) est créé, modifié ou supprimé, via un abonnement Doctrine `onFlush`.
- Architecture **noyau commun + rulepacks** : ajouter un système consiste à implémenter `GameSystemInterface` et à enregistrer le service.

### Espace joueur (PJ)
- Liste des campagnes rejointes et de ses fiches par campagne.
- **Plusieurs fiches** possibles par campagne : personnage principal, familier ou compagnon.
- **Fiche en lecture seule** : le PJ consulte l'ensemble de sa fiche mais ne peut modifier que sa section « Notes du joueur ».
- Toutes les autres sections (identité, caractéristiques, équipement, données de jeu, notes du MJ…) sont réservées au MJ.
- Acceptation ou refus d'une fiche proposée par le MJ.
- Le PJ ne peut ni réassigner une fiche, ni la déplacer vers une autre campagne, ni la supprimer.

### Tableau de bord (MJ)
- Vue d'ensemble de la campagne (résumé, lieu, niveaux).
- Rappel du système de jeu de la campagne.
- Compteurs : personnages, PNJ, scènes jouées, quêtes actives.
- Scène en cours, groupe et points de vie (ou cœurs et amitié pour D&C, PV / humanité / armure pour Cyberpunk), quêtes ouvertes, dernière note de session.

### Fiches de personnages (D&D 5e)
- Identité : joueur, race, classe, sous-classe, niveau, historique, alignement, XP.
- Six caractéristiques avec modificateurs calculés automatiquement.
- Classe d'armure, initiative, vitesse, perception passive.
- Points de vie (barre, PV temporaires, dés de vie, jets de mort).
- Jets de sauvegarde et 18 compétences avec maîtrise / expertise.
- Attaques (bonus au toucher calculé), capacités et traits, sorts par niveau.
- Emplacements de sorts interactifs (cliquer pour cocher/décocher).
- Sorts et capacités marquables comme « utilisés » par le joueur ; le bouton « Recharger » reste visible mais désactivé pour lui, tandis que le MJ recharge depuis la fiche.
- Équipement, bourse, apparence, personnalité, historique et notes du MJ (visibles par le MJ uniquement).
- **Édition par section directement sur la fiche (MJ)** : chaque panneau (Identité, Caractéristiques, Combat & vitalité, Jets de sauvegarde, Compétences, Attaques, Capacités, Sorts, Équipement, Personnalité) possède un crayon qui bascule uniquement cette section en édition ; une seule section est modifiable à la fois. Le formulaire complet ne sert plus qu'à la création.
- **Notes du MJ éditables directement** depuis la fiche, sans passer par le formulaire complet (même quand aucune note n'existe encore).
- **Notes du joueur** : le PJ propriétaire dispose d'une section éditable dédiée pour ses notes personnelles ; le MJ la consulte en lecture seule.
- Création via formulaire, édition par section réservée au MJ, suppression et impression de la fiche.

### Fiches de personnages (Donjons & Chatons)
- Identité : joueur, enfance, don, trait de caractère, expérience.
- **Qualités** Costaud, Malin et Mignon (1 à 5), utilisées comme seuil des jets 3D6.
- **Points de cœur** (maximum = Costaud + Malin) et **points d'amitié** (maximum = Mignon), avec jauges et ajustement rapide.
- **Talents** (24 talents du jeu) et **sorts de miagie** organisés par voie (Tours, Grand'salles, Ateliers, Champs, Villes, Caravanes), avec difficulté et état « utilisé » ; le joueur utilise un sort, le MJ le recharge.
- Objets importants, apparence, personnalité, historique et notes du MJ (visibles par le MJ uniquement).
- **Édition par section directement sur la fiche (MJ)** : Identité, Qualités, Cœurs & amitié, Talents, Sorts de miagie, Objets importants et Personnalité s'éditent sur place via leur crayon ; une seule section est modifiable à la fois. Le formulaire complet ne sert plus qu'à la création.
- **Formulaire de création généré depuis `character_schema`** : les sections et les champs (qualités, points, enfance, talents, sorts, objets, expérience) sont rendus à partir du schéma exposé par le système `cats`, avec les bornes `min`/`max` et les maximums dynamiques (`cœurs = Costaud + Malin`, `amitié = Mignon`) recalculés à la saisie.
- **Notes du MJ éditables directement** depuis la fiche, sans passer par le formulaire complet (même quand aucune note n'existe encore).
- **Notes du joueur** : le PJ propriétaire dispose d'une section éditable dédiée pour ses notes personnelles ; le MJ la consulte en lecture seule.
- Création via formulaire, édition par section réservée au MJ, suppression et impression de la fiche.
- Les capacités de D&C sont agrégées comme des **talents** et des **sorts de miagie** dans la vue commune.

### Fiches de personnages (Cyberpunk RED)
- Identité : joueur, nom de rue, rôle (Solo, Netrunner, Technicien, Medtech, Média, Agent de la loi, Cadre, Fixer, Nomade, Rockerboy) et capacité de rôle.
- **Dix caractéristiques** (INT, REF, DEX, TECH, COOL, WILL, LUCK, MOVE, BODY, EMP) de 1 à 10.
- **Points de vie** (maximum `10 + 5 × ceil(BODY / 2)`), **humanité** (maximum `EMP × 10`, réduite par le cyberware), **armure** (SP), **eurobucks** et **points d'amélioration**, ajustables par le MJ et le PJ propriétaire.
- **Compétences** (23 compétences rattachées à une caractéristique, niveau 0 à 10), **armes** (dégâts, portée, notes) et **cyberware** (coût d'humanité, notes).
- Apparence, personnalité, historique, notes du MJ et notes du joueur.
- **Formulaire de création et d'édition piloté par `character_schema`** : les sections Identité, État, Caractéristiques, Compétences, Combat et Cyberware sont générées depuis le schéma du système, avec les bornes `min`/`max` et les maximums dynamiques de PV et d'humanité recalculés à la saisie.
- **Édition via une modale complète** réservée au MJ/co-MJ ; le PJ consulte sa fiche en lecture seule (hors notes du joueur) et peut ajuster ses PV et son humanité.
- Les capacités de rôle et le cyberware sont agrégés dans la vue commune « Capacités & cyberware ».

### Capacités & sorts (MJ)
- Vue agrégée de tout le groupe, filtrable par personnage, par type (capacité / sort, talent / miagie, capacité de rôle / cyberware) et par recherche.
- Détail des sorts D&D (niveau, école, incantation, portée, concentration, rituel) et des sorts de miagie (voie, qualité, difficulté, disponibilité). L'état « utilisé / disponible » est reflété pour les sorts et capacités D&D comme pour les sorts de miagie.

### Aventure (MJ)
- **Trame** : scènes ordonnées, statuts (à venir / en cours / terminé), réordonnancement, contenu de préparation.
- **PNJ** : rôle, attitude, description et **secrets du MJ**. La fiche système est **optionnelle** : seul le nom est obligatoire. Les champs `system_data`, `armor_class` et `initiative_bonus` peuvent rester vides ; les valeurs renseignées sont validées par le rulepack de la campagne, affichées uniquement si présentes, et un PNJ sans fiche ne verrouille pas le système de jeu.
- **Quêtes** : statuts (ouverte / en cours / terminée / échouée), récompenses, notes.
- **Journal de session** : compte rendu daté de chaque partie.
- **Illustrations** : plusieurs images par scène (type `lieu`/`pnj`/`objet`/`autre`, légende et PNJ optionnel), aperçu, remplacement et suppression confirmée. Les fichiers JPEG, PNG, WebP et GIF sont validés (≤ 5 Mo, ≤ 5000 px) puis stockés hors base dans `var/storage/illustrations` sous un nom opaque ; l'écriture est réservée au MJ/co-MJ et la lecture suit les droits de campagne du PJ.

### Outils du MJ
- D&D 5e : lanceur de dés (d4 à d100, nombre de dés, modificateur, historique) et initiative calculée avec la Dextérité.
- Donjons & Chatons : **jet de qualité 3D6** (2d6 désavantage, 4d6 avantage), un dé ≤ qualité = un succès, détection des triples (heureux imprévu), difficulté de 1 à 4 succès.
- Cyberpunk RED : **jet de compétence d10 + caractéristique + compétence** contre une difficulté (DV), critique explosif sur 10 (relance et addition), échec critique sur 1 (second d10 soustrait). L'initiative se calcule en **d10 + REF** et les PV initiaux viennent de `hp_current`.
- Suivi d'initiative commun : ajout du groupe en un clic, sélection d'un PNJ de la campagne (PV préremplis, badge PNJ, « PV non suivis » si aucun PV), initiative aléatoire, scores corrigeables en ligne (jets réalisés hors application), round et tour en cours, points de vie, cœurs ou humanité, combattants hors combat. L'état est conservé par campagne. Le jet PNJ reste un d20 nu par défaut, puis utilise `initiative_bonus` ou la fiche système (`dex` D&D, `ref` Cyberpunk) ; le d10 Cyberpunk est conservé pour ce système.

## Stack technique

- **Backend** : Symfony 7.4 LTS, API Platform 4.1, Doctrine ORM 3, SQLite.
- **Authentification** : Symfony Security, service JWT HS256 maison (`src/Security/JwtService.php`), access tokens de 15 min et refresh tokens opaques de 30 jours (`src/Security/RefreshTokenService.php`) avec rotation et révocation serveur. Le refresh token transite uniquement par cookie HttpOnly (`gma_refresh`) ; le navigateur n'en a jamais connaissance via JavaScript.
- **Frontend** : React 19, Vite 8, CSS existant, routage par hash sans dépendance de routage.
- **QR code** : bibliothèque npm `qrcode`, génération locale sans service externe.
- **Build frontend** : Vite produit `public/build/app.js` et `public/build/app.css`.
- **Développement** : Docker Compose avec un service PHP 8.5 (`app`) et un service Node 26.13.1 (`frontend`).
- **Production** : image multi-stage `Dockerfile.prod` (build Node 26.13.1, Composer `--no-dev`, runtime PHP 8.5 FPM + Nginx).
- **Documentation API** : OpenAPI 3.1 + Swagger UI.
- **Thème** : sombre, inspiré des parchemins et du métal, responsive et imprimable.

Versions cibles vérifiées le 22/11/2026 : PHP **8.5.13** (dernier patch de la branche 8.5, retenue pour sa compatibilité hébergeurs) et Node **26.13.1** (LTS stable ; la branche 27 est encore alpha). PHP 8.6 existe mais est volontairement écarté pour l'instant.

## Prérequis

### Avec Docker (recommandé)

- **Docker 24+** et **Docker Compose v2**.
- Aucun PHP, Composer ou Node.js sur la machine hôte.

### Sans Docker

- **PHP 8.5** avec les extensions `ctype`, `iconv`, `pdo_sqlite`, `sqlite3`, `xml`, `dom`, `simplexml`, `xmlreader`, `xmlwriter`, `curl` et `mbstring`.
- **Composer 2.x**.
- **Node.js 20.19+ ou 22.12+** (Node 26.13.1 recommandé) pour installer les dépendances et compiler le frontend React.

Vérification rapide :

```bash
php -m | grep -E 'pdo_sqlite|sqlite3|xml|dom|curl'
```

## Développement avec Docker

Le projet fournit une stack de développement dans `compose.yaml` :

- PHP 8.5 CLI avec les extensions nécessaires (`pdo_sqlite`, `pdo_mysql`, `sqlite3`, `xml`, `curl`, `mbstring`, `opcache`) ;
- Composer ;
- serveur PHP intégré sur le port `8000` ;
- service Node 26.13.1 avec Vite sur le port `5173` ;
- service MySQL 8.4 optionnel, volume persistant `mysql_data`, port hôte `${MYSQL_HOST_PORT:-3306}` ;
- code source monté depuis l'hôte ;
- base SQLite persistée dans `data/gamemaster.db` (par défaut).

### Démarrage

```bash
HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up --build -d
```

Sous Linux avec l'UID/GID `1000` (cas courant), `docker compose up --build -d` suffit.

Au premier démarrage, le conteneur `app` :

1. installe les dépendances si `vendor/autoload.php` est absent ;
2. applique les migrations Doctrine ;
3. charge les données d'exemple lors de la première initialisation (base absente).

Le service `frontend` installe les dépendances npm puis démarre le serveur Vite.

Ouvrez ensuite **http://127.0.0.1:5173** pour le serveur de développement React (proxy `/api` vers le backend).
L'adresse **http://127.0.0.1:8000** sert le build compilé depuis `public/build` ; il faut l'avoir généré au préalable (voir ci-dessous).

### MySQL de développement (P10 / `T-DB-01` → `T-DB-UT-01`)

Le service `mysql` (`mysql:8.4`) démarre avec la stack mais reste **optionnel** : sans surcharge, l'application continue d'utiliser SQLite. Les identifiants par défaut sont réservés au développement (`gma` / `gma_dev_only`) et peuvent être remplacés via `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` et `MYSQL_HOST_PORT` dans `.env` ou l'environnement. Aucune valeur de production n'est versionnée.

Pour activer MySQL côté `app`, ajoutez cette ligne dans `.env.local` (fichier ignoré par Git) puis relancez `docker compose up -d --build` afin d'embarquer `pdo_mysql` :

```dotenv
DATABASE_URL="mysql://gma:gma_dev_only@mysql:3306/gamemaster?serverVersion=8.4&charset=utf8mb4"
```

Au premier démarrage sur une base MySQL vide :

1. les dix migrations historiques générées pour SQLite sont **ignorées** (`SqliteOnlyMigration`) ;
2. la baseline `Version20261123110000` crée le schéma MySQL complet depuis les métadonnées Doctrine ;
3. la migration `Version20261123120000` ajoute la table `illustrations` sur SQLite et MySQL ;
4. la migration `Version20261123130000` ajoute `system_data`, `armor_class` et `initiative_bonus` aux PNJ sur SQLite et MySQL ;
5. l'entrypoint rejoue `app:seed` **sans `--force`** (idempotent). Posez `GMA_SKIP_SEED=1` pour démarrer avec une base volontairement vide.

Pour importer le contenu de la base SQLite existante vers cette base MySQL (qui doit être vide) :

```bash
docker compose exec app php bin/console doctrine:migrations:migrate --no-interaction
docker compose exec app php bin/console app:db:migrate-to-mysql \
  --to 'mysql://gma:gma_dev_only@mysql:3306/gamemaster?serverVersion=8.4&charset=utf8mb4'
```

La commande copie les 14 tables, dont `illustrations`, dans l'ordre des clés étrangères, préserve les identifiants, vérifie les comptages et annule la transaction en cas d'erreur. Elle n'écrit jamais le mot de passe dans les logs. Pour repartir de zéro : `docker compose down -v` (supprime aussi le volume `mysql_data`).

> `doctrine:schema:validate` signale cinq écarts de `DEFAULT` sur les colonnes JSON (`characters.system_data`, `npcs.system_data`, `npcs.abilities`, `npcs.resistances`, `npcs.immunities`) : MySQL 8.4 interdit les valeurs par défaut sur `JSON`. Les tableaux vides sont fournis par les entités Doctrine et par la commande de migration ; cet écart est attendu en développement MySQL et n'affecte pas les données.

Pour compiler le frontend et le servir depuis le port `8000` :

```bash
bin/build-frontend                       # npm ci && npm run build avec Node 26.13.1 (local ou Docker)
composer build:frontend                  # équivalent via Composer
composer build:frontend:check            # build + vérification que GET / sert le bundle (200)
```

Le script `bin/build-frontend` fige l'étape de build : `npm ci` (lockfile), Node 26.13.1 (binaire local ou image `node:26.13.1-alpine` via Docker), puis contrôle des artefacts `public/build/app.js` et `public/build/app.css`. L'option `--check` démarre un serveur PHP éphémère et vérifie que `HomeController` renvoie `200` avec le bundle référencé. Équivalent npm : `npm run build:frontend`.

### Stack de production (`T-PROD-02` / `T-PROD-03` / `T-PROD-06`)

`Dockerfile.prod` construit l'application en trois étapes : build React avec Node 26.13.1, dépendances Composer `--no-dev` sous PHP 8.5.13, puis image runtime PHP-FPM 8.5 + Nginx. `compose.prod.yaml` ajoute un reverse proxy, des volumes persistants et `restart: unless-stopped`. Aucun secret ni montage du code source de l'hôte n'est requis.

Copiez `.env.prod.example` vers `.env.prod` (**non versionné**) puis remplacez toutes les valeurs :

```bash
cp .env.prod.example .env.prod
openssl rand -hex 32  # APP_SECRET
openssl rand -hex 32  # JWT_SECRET
```

#### Matrice de configuration

| Variable | Requise | Rôle | Contrôle au démarrage |
| --- | --- | --- | --- |
| `APP_ENV` | oui | Environnement Symfony | doit valoir `prod` |
| `APP_DEBUG` | oui | Mode debug | doit valoir `0` |
| `APP_SECRET` | oui | Secret Symfony | >= 64 caractères, distinct de `JWT_SECRET`, pas de valeur de dev/exemple |
| `JWT_SECRET` | oui | Signature HS256 des tokens | >= 64 caractères, distinct de `APP_SECRET`, pas de valeur de dev/exemple |
| `APP_URL` | oui | Liens d'invitation et d'email | URL `http://` ou `https://` |
| `DEFAULT_URI` | oui | URL absolue utilisée par le routeur | URL `http://` ou `https://` |
| `MAIL_FROM` | oui | Expéditeur des emails | doit contenir `@` |
| `MAILER_DSN` | oui | Transport SMTP de production | `smtp://` ou `smtps://`, pas une valeur d’exemple |
| `DATABASE_URL` | oui | Base SQLite | URL absolue `sqlite:////...` |
| `SEED_OWNER_EMAIL` | non | Propriétaire vérifié pour `app:seed --prod` | email valide si utilisé |
| `ALLOW_INSECURE_SECRETS` | non | Assouplit uniquement la **longueur** des secrets pour un smoke test local | les valeurs de dev restent refusées |
| `PROXY_HTTP_PORT` | non | Port du proxy HTTP (`127.0.0.1`) | défaut `8080` |
| `CERT_DIR` | non | Répertoire des certificats du profil `tls` | défaut `./certs` |

Le script `docker/check-prod-env.sh`, copié dans l'image et appelé par l'entrypoint, applique ces contrôles avant toute migration. Il peut aussi être lancé localement :

```bash
set -a
. ./.env.prod
set +a
sh docker/check-prod-env.sh
```

`.env`, `.env.test` et `.env.prod.example` sont versionnés (valeurs de développement ou modèle sans secret) ; `.env.local`, `.env.local.php`, `.env.prod` et `.env.*.local` sont ignorés par Git **et** par le contexte Docker. Aucune valeur de production n'est figée dans l'image.

#### Smoke test HTTP (par défaut)

Le service `proxy` écoute sur `127.0.0.1:${PROXY_HTTP_PORT:-8080}` (localhost uniquement) et attend que l'application soit `healthy` :

```bash
docker compose --env-file .env.prod -f compose.prod.yaml up -d --build
curl -fsS http://127.0.0.1:8080/api/health

# Contrôle complet post-déploiement (proxy, app, bundle, sécurité)
bin/smoke-prod
```

`bin/smoke-prod` accepte `--base-url=…`, `--insecure` (certificat auto-signé) et `--app-only` (ignore le `/health` du proxy). Il sort avec un code non nul dès qu'un contrôle échoue.

#### Déploiement HTTPS

Placez vos certificats dans `./certs/fullchain.pem` et `./certs/privkey.pem` (répertoire ignoré par Git), puis activez le profil `tls` :

```bash
docker compose --env-file .env.prod -f compose.prod.yaml --profile tls up -d --build
```

Le proxy TLS redirige le port `80` vers `443`, active HTTP/2 et HSTS, et transmet `X-Forwarded-Proto: https` à l'application. Le proxy HTTP local reste disponible sur `127.0.0.1:8080` pour le smoke test. Le répertoire des certificats peut être surchargé avec `CERT_DIR=/chemin/vers/certs`.

Au démarrage, l'entrypoint refuse les secrets de développement et les DSN d'exemple, applique les migrations, active `PRAGMA journal_mode=WAL` sur la base persistée, régénère et préchauffe le cache (`cache:warmup`), puis lance PHP-FPM + Nginx. Aucune donnée d'exemple n'est chargée. Le healthcheck de l'application interroge `GET /api/health` ; le proxy expose `GET /health`. Pour un test local uniquement, `ALLOW_INSECURE_SECRETS=1` désactive le contrôle de longueur des secrets.

#### Supervision et alertes (`T-PROD-10`)

En production, Symfony journalise en JSON sur stderr (Monolog), tout comme PHP-FPM, Nginx et Supervisor. `compose.prod.yaml` applique à tous les services le driver `json-file` avec rotation (`10m` × `5`) ; aucun fichier de log n'est écrit dans `var/log`.

Un subscriber dédié émet sur le canal `alert` une entrée immédiate pour chaque réponse `5xx` ou `429`, avec `status`, `signature`, `ip`, `user_agent` et `window_seconds`. Une seule alerte par signature est produite par fenêtre de 60 secondes ; aucun corps, jeton ou en-tête d'autorisation n'est journalisé. Le collecteur de logs doit alerter sur tout `channel: "alert"` avec `status >= 500`, sur un pic de `429` et sur l'indisponibilité prolongée de `/health`.

```bash
docker compose --env-file .env.prod -f compose.prod.yaml logs -f app proxy
docker compose --env-file .env.prod -f compose.prod.yaml logs app | grep '"channel":"alert"'
```

Le healthcheck applicatif teste seulement que PHP répond : la santé de la base se vérifie avec `bin/backup-db --json` (contrôle `integrity_check`). La procédure complète de déploiement, de monitoring et de rollback est dans [`docs/runbook-prod.md`](docs/runbook-prod.md).

#### Performance et budget de réponse (`T-PROD-11`)

La migration `Version20261122183000` ajoute les index composites utilisés par les lectures triées de `/api/campaigns/{id}/overview` (`campaign_id, name` / `order_index, id` / `session_date, id`) et l'index de vérification de jeton sur `users`. Le cache Symfony est préchauffé à chaque démarrage ; l'OPcache de production est configuré sans contrôle d'horodatage, donc tout déploiement recrée le conteneur.

Budget cible, mesuré sur une instance prod-like (PHP-FPM 8.5, SQLite en WAL, jeu de données de référence), avec 10 requêtes concurrentes pendant 30 secondes :

| Endpoint | p95 | Taux d'erreur |
| --- | --- | --- |
| `GET /api/me` | ≤ 150 ms | ≤ 1 % |
| `GET /api/campaigns/{id}/overview` | ≤ 300 ms | ≤ 1 % |

Le banc `tests/load/bench.mjs` se connecte avec un compte existant, conserve le refresh token dans son cookie HttpOnly et rafraîchit l'access token si nécessaire. Il ne crée aucune donnée.

```bash
BENCH_EMAIL=mj@votre-domaine.example BENCH_PASSWORD='…' \
  npm run test:load -- --base-url=http://127.0.0.1:8080 --endpoint=me
npm run test:load -- --endpoint=overview --campaign-id=1 --duration=30 --concurrency=10
npm run test:load -- --endpoint=me --json   # sortie JSON pour un tableau de bord
```

Les options `--max-p95` et `--max-error-rate` surchargent le budget ; la commande sort avec un code non nul si le budget est dépassé. Le serveur `php -S` mono-processus du développement n'est pas représentatif : mesurez derrière PHP-FPM (idéalement dans le conteneur de production).

#### Emails transactionnels

En production, `MAILER_DSN` doit pointer vers un serveur SMTP réel (`smtp://…` ou `smtps://…`). Les messages de vérification et de réinitialisation utilisent les templates texte `templates/email/{verification,reset-password}.txt.twig` et sont envoyés via Symfony Mailer.

En développement et dans les tests, le transport par défaut reste `var/mail/` : chaque email est écrit au format `.eml`, sans SMTP requis. Ce transport n'est jamais utilisé en production.

#### En-têtes de sécurité et statiques

Nginx sert directement `/build/*` avec `Cache-Control: max-age=3600` (les noms de fichiers `app.js`/`app.css` ne sont pas hashés, donc pas de cache immuable). Les en-têtes suivants sont posés par l'application :

- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` ;
- CSP stricte pour l'application (`script-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`) ;
- CSP dédiée, plus permissive, pour `/api/docs` et `/api/graphql/graphiql` afin de préserver Swagger UI/ReDoc/GraphiQL (`'unsafe-inline'` et `'unsafe-eval'` nécessaires à ces outils) ;
- `Strict-Transport-Security` ajouté uniquement par le profil TLS, avec `X-Forwarded-Proto: https`.

Les en-têtes ne sont pas dupliqués entre l'application et les proxy : ces derniers ne transmettent que HSTS en HTTPS.

#### Seed optionnel en production

L'entrypoint applique uniquement les migrations : aucun seed n'est lancé automatiquement. Si vous souhaitez charger les campagnes d'exemple sans créer `mj@exemple.test` / `pj@exemple.test`, utilisez un compte vérifié existant :

```bash
# Le compte doit déjà exister (inscription classique), avec un mot de passe choisi.
docker compose --env-file .env.prod -f compose.prod.yaml run --rm app \
  php bin/console app:seed --prod --owner=mj@votre-domaine.example
```

`SEED_OWNER_EMAIL` peut remplacer `--owner`. Le mode `--prod` refuse `--force`, ne crée aucun compte de démonstration et n'assigne pas de joueur aux campagnes. `--force` reste disponible uniquement en développement.

#### Sauvegarde et restauration SQLite (`T-PROD-08`)

Le volume `gma_data` est monté sur `/app/data`, **hors du document root** (`/app/public`). Les sauvegardes sont écrites dans `/app/data/backups`, donc persistées avec la base et jamais servies par Nginx.

```bash
# Instantané cohérent à chaud (WAL inclus, application en service)
docker compose --env-file .env.prod -f compose.prod.yaml exec app \
  php bin/backup-db --keep=7 --json

# Copie à froid (uniquement pendant une fenêtre d'arrêt)
docker compose --env-file .env.prod -f compose.prod.yaml stop app
docker compose --env-file .env.prod -f compose.prod.yaml run --rm --entrypoint php app \
  bin/backup-db --cold --keep=7
docker compose --env-file .env.prod -f compose.prod.yaml start app
```

Le mode par défaut utilise `VACUUM INTO` : il produit un fichier single-file cohérent sans arrêter l'écriture, même avec un journal WAL actif. Le mode `--cold` force un checkpoint `TRUNCATE`, vérifie que le WAL est vide puis copie le fichier principal ; il refuse de continuer si des écritures sont actives. Dans les deux cas, l'intégrité (`PRAGMA integrity_check`) et le schéma sont vérifiés avant publication, avec un SHA-256 en sortie. `--keep=0` désactive la rotation (défaut : 7).

La restauration exige l'arrêt de l'application (instance writer unique) et contourne l'entrypoint pour ne pas rejouer les migrations avant la copie :

```bash
docker compose --env-file .env.prod -f compose.prod.yaml stop app
docker compose --env-file .env.prod -f compose.prod.yaml run --rm --entrypoint php app \
  bin/restore-db /app/data/backups/<sauvegarde>.db --force
docker compose --env-file .env.prod -f compose.prod.yaml start app
```

`--force` archive la base remplacée dans `data/backups/gamemaster.pre-restore-*.db` et supprime les fichiers `-wal`/`-shm` obsolètes. Sans `--force`, la commande refuse d'écraser une base existante. La procédure complète, y compris le rollback, est décrite dans [`docs/runbook-prod.md`](docs/runbook-prod.md). Le test automatisé de restauration s'exécute avec `php tests/backup-db-test.php` (nécessite `ext-pdo_sqlite`).

### Configuration de l'authentification

L'API signe les tokens en HS256. Configurez un secret dans `.env.local` (ou dans l'environnement du conteneur) :

```dotenv
JWT_SECRET=<chaîne aléatoire de 64 caractères>
APP_URL=http://127.0.0.1:8000
MAIL_FROM="Table du Maître <no-reply@exemple.test>"
```

```bash
# générer un secret
openssl rand -hex 32
```

- `JWT_SECRET` ne doit jamais être versionné ni partagé.
- `APP_URL` sert à construire les liens d'invitation (`{APP_URL}/#/invite/{token}`) et ceux des emails de vérification/réinitialisation.
- `MAIL_FROM` est l'expéditeur des emails transactionnels, écrits au format RFC 822 dans `var/mail/` (ouvrir le fichier le plus récent pour récupérer le lien).
- Les access tokens expirent après **15 min** ; le frontend les conserve uniquement en mémoire et les renouvelle automatiquement via le cookie de refresh (valable **30 jours**). Chaque rafraîchissement effectue une rotation : l'ancien refresh token est révoqué et le cookie est remplacé.
- Le cookie `gma_refresh` est posé sur `/api/auth`, en `HttpOnly`, `SameSite=Strict` et `Secure` dès que `APP_URL` utilise HTTPS. Les réponses d'authentification sont en `Cache-Control: no-store`. Un `Origin` hostile est rejeté sur tous les endpoints d'authentification qui posent ou consomment le cookie (`login`, `verify-email`, `reset-password`, `refresh`, `logout`).
- La déconnexion révoque la session côté serveur et efface le cookie : l'access token et le refresh token associés ne sont plus acceptés, même s'ils n'ont pas encore expiré.
- Aucun token n'est écrit dans `localStorage` : une faille XSS ne peut lire ni le refresh token (HttpOnly) ni le jeton d'accès (mémoire uniquement). Les valeurs déjà présentes dans `localStorage` lors d'une migration sont ignorées.
- Les refresh tokens ne sont stockés qu'en empreinte SHA-256 dans la table `refresh_tokens` (migration `Version20261112181842`).
- Les jetons de vérification et de réinitialisation ne sont stockés qu'en empreinte SHA-256 (`users`, `password_reset_tokens`).
- Limites de débit configurables : `LOGIN_RATE_LIMIT`/`LOGIN_RATE_WINDOW`, `REGISTER_RATE_LIMIT`/`REGISTER_RATE_WINDOW`, `RECOVERY_RATE_LIMIT`/`RECOVERY_RATE_WINDOW`, `TWO_FACTOR_RATE_LIMIT`/`TWO_FACTOR_RATE_WINDOW`. Elles s'appuient sur `cache.app` ; vider le pool remet les compteurs à zéro.
- La 2FA dérive sa clé de chiffrement d'`APP_SECRET` (aucune nouvelle variable à produire) : secret TOTP en AES-256-GCM dans `users.two_factor_secret`, codes de secours en SHA-256 dans `two_factor_recovery_codes`. Les challenges `enable`/`login` sont opaques, non-JWT, stockés sous empreinte dans `cache.app` pendant 5 min et consommés une seule fois. Les codes TOTP acceptent une fenêtre de ±30 s, avec anti-rejeux par compteur mémorisé 90 s. L'activation et la désactivation envoient un email de sécurité avec un lien « ce n'est pas moi » vers la réinitialisation du mot de passe.

### Première connexion

Après `app:seed`, utilisez un compte de démonstration :

| Compte | Mot de passe | Rôle |
| --- | --- | --- |
| `mj@exemple.test` | `motdepasse` | MJ propriétaire des quatre campagnes |
| `pj@exemple.test` | `motdepasse` | PJ membre des quatre campagnes |

Les comptes de démonstration créés par le seed sont marqués comme vérifiés : ils se connectent directement. Un compte créé depuis l'interface doit d'abord ouvrir le lien reçu dans `var/mail/`. Les autres personnages ne sont pas attribués : ils permettent de tester les propositions de fiches et les invitations.

### Commandes utiles

```bash
docker compose logs -f app                    # logs backend
docker compose logs -f frontend               # logs Vite
docker compose exec app sh                    # shell dans le conteneur PHP
docker compose exec frontend sh               # shell dans le conteneur Node
docker compose exec app php bin/console app:seed --force          # D&D 5e + D&C + Cyberpunk RED
docker compose exec app php bin/console app:seed --dnd --force    # D&D 5e seul
docker compose exec app php bin/console app:seed --cats           # les deux campagnes D&C (ajout)
docker compose exec app php bin/console app:seed --cats-box       # boîte de découverte seule (ajout)
docker compose exec app php bin/console app:seed --cyberpunk      # campagne Cyberpunk RED (ajout)
docker compose exec app php bin/console doctrine:migrations:migrate -n
docker compose exec app composer require ...  # si le conteneur tourne
docker compose run --rm app composer install  # sans conteneur actif
docker compose run --rm frontend sh -c "npm install && npm run build"
docker compose down                           # arrêt
```

Les fichiers `vendor/`, `var/`, `data/`, `frontend/node_modules/` (volume Docker) et `public/build/` restent sur l'hôte : l'environnement Docker ne modifie pas la structure du projet.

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

Installez et compilez le frontend React :

```bash
cd frontend
npm install
npm run build
cd ..
```

`npm ci` peut remplacer `npm install` lorsque `frontend/package-lock.json` est présent.

La configuration par défaut se trouve dans `.env` :

```dotenv
APP_ENV=dev
APP_SECRET=...
DATABASE_URL="sqlite:///%kernel.project_dir%/data/gamemaster.db"
DEFAULT_URI=http://127.0.0.1:8000
JWT_SECRET=...
APP_URL=http://127.0.0.1:8000
```

### Initialiser la base et les données d'exemple

```bash
mkdir -p data
php bin/console doctrine:migrations:migrate --no-interaction
php bin/console app:seed           # D&D 5e + Donjons & Chatons (dont la boîte) + Cyberpunk RED
php bin/console app:seed --dnd     # D&D 5e uniquement
php bin/console app:seed --cats    # les deux campagnes Donjons & Chatons
php bin/console app:seed --cats-box # boîte de découverte Donjons & Chatons uniquement
php bin/console app:seed --cyberpunk # campagne Cyberpunk RED uniquement
```

Ou, en une commande :

```bash
composer setup
```

> SQLite ne supporte pas `doctrine:database:create` dans cette configuration : ne pas lancer cette commande. La migration crée le fichier de base si le dossier `data/` existe.

Le seed crée les comptes `mj@exemple.test` et `pj@exemple.test` (mot de passe `motdepasse`). Connectez-vous via `#/login` après le démarrage.

## Lancement sans Docker

```bash
composer start
```

ou directement :

```bash
php -S 127.0.0.1:8000 -t public
```

Puis ouvrez **http://127.0.0.1:8000** dans votre navigateur. Le serveur sert le build présent dans `public/build` ; relancez `npm run build` après chaque modification du frontend.

Pour un développement frontend avec rechargement à chaud, lancez Vite dans un second terminal :

```bash
cd frontend
npm run dev
```

Ouvrez alors **http://127.0.0.1:5173** : Vite sert React et redirige les appels `/api` vers `http://127.0.0.1:8000` (modifiable via `VITE_API_PROXY`).

L'API est disponible sous **http://127.0.0.1:8000/api** et sa documentation sous **http://127.0.0.1:8000/api/docs** (nécessite `Accept: text/html`).

### Environnement sans PHP 8.5 dans le `PATH` (wrapper local)

Le wrapper `bin/php` sélectionne un binaire PHP 8.5 dans cet ordre :

1. la variable `PHP85_BIN` ;
2. `$HOME/.local/php85/php` ;
3. la commande `php8.5` ;
4. la commande `php` si sa version est dans la branche 8.5.

Il charge également `docker/php.ini`. Si PHP 8.5 n'est pas votre interpréteur par défaut, préfixez Composer et les commandes Symfony :

```bash
bin/php "$(command -v composer)" install
bin/php bin/console cache:clear
bin/php bin/console doctrine:migrations:migrate --no-interaction
```

Les scripts Composer `setup:local` et `start:local` utilisent déjà ce wrapper. Si PHP 8.5 est votre version par défaut, utilisez simplement `php`, `composer setup` et `composer start`.

## API

Toutes les routes sont préfixées par `/api`. Les ressources API Platform utilisent **JSON-LD** : l'en-tête `Accept: application/ld+json` est obligatoire (une requête avec `Accept: application/json` renvoie `406`). Les endpoints personnalisés (`/api/health`, `/api/auth/*`, `/api/me`, `/overview`, `/full`, `/abilities`, `/reorder`, invitations) renvoient du JSON standard.

L'API est protégée par **JWT Bearer**. Seules `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/2fa/verify` et `GET /api/invitations/{token}` sont publiques.

```bash
# Connexion : l'access token est dans le JSON, le refresh token dans le cookie
curl -s -c cookies.txt -o login.json -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"mj@exemple.test","password":"motdepasse"}'
TOKEN=$(jq -r '.token' login.json)

# Requête authentifiée
curl -H 'Accept: application/ld+json' \
  -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:8000/api/campaigns

# Renouvellement (rotation) et déconnexion : le cookie est renvoyé à chaque appel
curl -s -b cookies.txt -c cookies.txt -o refresh.json -X POST \
  http://127.0.0.1:8000/api/auth/refresh \
  -H 'Content-Type: application/json' -d '{}'
TOKEN=$(jq -r '.token' refresh.json)

curl -b cookies.txt -X POST http://127.0.0.1:8000/api/auth/logout \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{}'
```

Le corps des réponses d'authentification ne contient **jamais** `refresh_token` : les clients non-navigateur doivent conserver le fichier de cookies renvoyé par `-c`. Sans token valide — ou si la session a été révoquée — l'API renvoie `401` ; un accès interdit renvoie `403` et un email non vérifié `403` avec `code: "email_not_verified"`. Le client peut alors appeler `/api/auth/refresh` avec son cookie pour obtenir un nouvel access token. Au-delà des limites de débit, l'API renvoie `429` avec un en-tête `Retry-After`.

Parcours de compte (les emails sont écrits dans `var/mail/`) :

```bash
# Inscription : 201 sans session, un email de vérification est écrit
curl -X POST http://127.0.0.1:8000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"nouveau@exemple.test","password":"motdepasse","display_name":"Nouveau"}'

# Le lien du dernier email contient le jeton
grep -o 'verify-email/[0-9a-f]*' var/mail/*.eml | tail -1

# Vérification : ouvre directement une session
curl -X POST http://127.0.0.1:8000/api/auth/verify-email \
  -H 'Content-Type: application/json' \
  -d '{"token":"<jeton>"}'

# Mot de passe oublié : réponse 202 constante
curl -X POST http://127.0.0.1:8000/api/auth/forgot-password \
  -H 'Content-Type: application/json' \
  -d '{"email":"nouveau@exemple.test"}'

# Réinitialisation : révoque les autres sessions, la 2FA et ouvre une nouvelle paire
curl -X POST http://127.0.0.1:8000/api/auth/reset-password \
  -H 'Content-Type: application/json' \
  -d '{"token":"<jeton>","password":"nouveaupass"}'
```

Parcours 2FA (le secret n'est affiché qu'une fois, à l'activation) :

```bash
# 1. Activer : renvoie challenge_token, secret et otpauth_url (QR généré côté client)
curl -X POST http://127.0.0.1:8000/api/auth/2fa/enable \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{}'

# 2. Confirmer avec le code de l'application : renvoie une nouvelle session et 10 codes de secours
curl -X POST http://127.0.0.1:8000/api/auth/2fa/confirm \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"challenge_token":"<jeton>","code":"123456"}'

# 3. Connexion : plus de token ni de cookie, seulement un challenge
curl -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"nouveau@exemple.test","password":"motdepasse"}'

# 4. Échanger challenge + code (ou code de secours) contre la paire access/refresh
curl -c cookies.txt -X POST http://127.0.0.1:8000/api/auth/2fa/verify \
  -H 'Content-Type: application/json' \
  -d '{"challenge_token":"<jeton>","code":"123456"}'
```

### Documentation

```bash
# Swagger UI
curl -H 'Accept: text/html' http://127.0.0.1:8000/api/docs

# OpenAPI 3.1
curl -H 'Accept: application/vnd.openapi+json' http://127.0.0.1:8000/api/docs
```

### Ressources et opérations

| Méthode | Route | Description | Accès |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Créer un compte (email de vérification, aucune session) | public |
| POST | `/api/auth/login` | Se connecter : access token JSON + cookie `gma_refresh` HttpOnly | public |
| POST | `/api/auth/refresh` | Renouveler l'access token via le cookie (rotation) | public |
| POST | `/api/auth/logout` | Révoquer la session et effacer le cookie (idempotent) | public |
| POST | `/api/auth/2fa/enable` | Générer un secret TOTP et un challenge d'activation (QR) | authentifié |
| POST | `/api/auth/2fa/confirm` | Valider le code, activer la 2FA et renvoyer les codes de secours | authentifié |
| POST | `/api/auth/2fa/verify` | Échanger un challenge de connexion + un code contre une session | public |
| POST | `/api/auth/2fa/disable` | Désactiver avec mot de passe + code et renouveler la session | authentifié |
| POST | `/api/auth/2fa/recovery-codes` | Régénérer les 10 codes de secours avec mot de passe + code | authentifié |
| GET | `/api/me` | Identité, campagnes et état 2FA (jamais le secret) | authentifié |
| GET / POST | `/api/campaigns` | Lister ses campagnes / créer une campagne | authentifié (le créateur devient MJ propriétaire) |
| GET / PATCH / DELETE | `/api/campaigns/{id}` | Lire / modifier / supprimer | lecture : membres ; modification : MJ ou co-MJ ; suppression : propriétaire |
| GET | `/api/game-systems` | Catalogue des systèmes de jeu | authentifié |
| GET | `/api/game-systems/{id}` | Détail d'un système (`dnd5e`, `cats`, `cyberpunk`) | authentifié |
| GET | `/api/campaigns/{id}/overview` | Données du tableau de bord | MJ ou co-MJ |
| GET | `/api/campaigns/{id}/full` | Export complet (JSON) | MJ ou co-MJ |
| GET | `/api/campaigns/{id}/abilities` | Capacités et sorts agrégés | MJ ou co-MJ |
| GET | `/api/campaigns/{id}/members` | Membres de la campagne | MJ ou co-MJ |
| PATCH / DELETE | `/api/campaigns/{id}/members/{userId}` | Changer le rôle / retirer un membre | propriétaire (le propriétaire est protégé) |
| GET / POST | `/api/characters?campaignId={id}` | Personnages de la campagne | MJ ou co-MJ : tous ; PJ : ses fiches et propositions |
| GET / PATCH / DELETE | `/api/characters/{id}` | Fiche d'un personnage | MJ ou co-MJ, ou PJ propriétaire (suppression MJ) |
| POST | `/api/characters/{id}/propose` | Proposer une fiche à un PJ | MJ ou co-MJ |
| POST | `/api/characters/{id}/assign` | Assigner ou libérer une fiche (`user_id: null`) | MJ ou co-MJ |
| POST | `/api/characters/{id}/accept` | Accepter une fiche proposée | PJ destinataire |
| POST | `/api/characters/{id}/refuse` | Refuser une fiche proposée | PJ destinataire |
| GET / POST | `/api/npcs?campaignId={id}` | PNJ | MJ ou co-MJ |
| GET / PATCH / DELETE | `/api/npcs/{id}` | Fiche d'un PNJ | MJ ou co-MJ |
| GET / POST | `/api/scenes?campaignId={id}` | Scènes | MJ ou co-MJ |
| GET / PATCH / DELETE | `/api/scenes/{id}` | Fiche d'une scène | MJ ou co-MJ |
| POST | `/api/scenes/reorder` | Réordonner la trame | MJ ou co-MJ |
| GET / POST | `/api/quests?campaignId={id}` | Quêtes | MJ ou co-MJ |
| GET / PATCH / DELETE | `/api/quests/{id}` | Fiche d'une quête | MJ ou co-MJ |
| GET / POST | `/api/notes?campaignId={id}` | Notes de session | MJ ou co-MJ |
| GET / PATCH / DELETE | `/api/notes/{id}` | Fiche d'une note | MJ ou co-MJ |
| POST | `/api/campaigns/{id}/invitations` | Créer une invitation (QR) | MJ ou co-MJ |
| GET | `/api/campaigns/{id}/invitations` | Lister les invitations | MJ ou co-MJ |
| DELETE | `/api/campaigns/{id}/invitations/{invitationId}` | Révoquer une invitation | MJ ou co-MJ |
| GET | `/api/invitations/{token}` | Aperçu public d'une invitation | public |
| POST | `/api/invitations/{token}/accept` | Rejoindre la campagne | authentifié |
| GET | `/api/health` | État du serveur | public |

La pagination est désactivée : les collections sont retournées intégralement dans `member`, déjà filtrées selon l'utilisateur connecté.

### Systèmes de jeu

Chaque campagne porte un champ `system` (`dnd5e` par défaut, `cats` ou `cyberpunk`). Chaque personnage porte un champ `system_data` (JSON) pour les données propres au système ; les colonnes historiques D&D restent disponibles et sont utilisées par le système `dnd5e`.

```bash
curl -H 'Accept: application/ld+json' \
  -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:8000/api/game-systems
curl -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:8000/api/game-systems/cats
```

Le catalogue renvoie pour chaque système : `id`, `label`, `short_label`, `description`, `icon`, `ability_kinds`, `character_defaults`, `character_schema` et, pour D&C et Cyberpunk RED, des `meta` (qualités, talents, enfances, voies ; caractéristiques, rôles, compétences).

Règles de validation appliquées par l'API (réponse `422`) :

- le système d'une campagne doit exister dans le registre ;
- les `system_data` d'un personnage doivent respecter le schéma de son système ;
- le système d'une campagne ne peut plus être changé dès qu'elle contient un personnage.

### Créer une ressource liée à une campagne

```bash
curl -X POST http://127.0.0.1:8000/api/characters \
  -H 'Accept: application/ld+json' \
  -H 'Content-Type: application/ld+json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"campaign":"/api/campaigns/1","name":"Nouveau personnage","max_hp":12}'
```

- `POST` : `Content-Type: application/ld+json`
- `PATCH` : `Content-Type: application/merge-patch+json`
- La relation `campaign` s'envoie sous forme d'IRI : `/api/campaigns/{id}`.
- Si `max_hp` est fourni sans `current_hp`, les PV courants sont initialisés à `max_hp`.
- Un PJ ne peut créer une fiche que dans une campagne où il est membre, et pour lui-même.

### Invitations QR

```bash
# Créer une invitation à usage unique, valable 7 jours
curl -X POST http://127.0.0.1:8000/api/campaigns/2/invitations \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"max_uses":1,"expires_in_days":7}'

# Aperçu public (sans token)
curl http://127.0.0.1:8000/api/invitations/{token}

# Accepter une invitation en tant que PJ
curl -X POST http://127.0.0.1:8000/api/invitations/{token}/accept \
  -H "Authorization: Bearer $PLAYER_TOKEN"
```

- `max_uses: 1` : usage unique ; `max_uses: null` : lien réutilisable.
- `expires_in_days` vaut `7` par défaut.
- L'URL encodée dans le QR code est `{APP_URL}/#/invite/{token}`.
- L'acceptation crée une membership `player` et est idempotente.

## Structure du projet

```text
gameMasterAssistant/
├── bin/
│   ├── backup-db              # Sauvegarde SQLite (script PHP)
│   ├── build-frontend         # Build Vite vérifié
│   ├── composer               # Wrapper Composer
│   ├── console                # Console Symfony
│   ├── php                    # Wrapper local (PHP 8.5 / extensions)
│   └── smoke-prod             # Smoke HTTP de production
├── docker/
│   ├── check-prod-env.sh      # Contrôle des variables de production
│   ├── entrypoint.sh          # Installation/migrations/seed au démarrage
│   └── php.ini                # Configuration PHP de développement
├── docs/
│   ├── checklist-livraison.md # Contrôles datés de livraison
│   ├── recette-v1.md          # Recette manuelle (4 campagnes, 3 systèmes)
│   ├── revue-securite.md      # Revue sécurité/exploitation datée
│   └── runbook-prod.md        # Exploitation, alertes, sauvegardes
├── compose.yaml               # Stack Docker de développement (app + frontend + MySQL de dev)
├── compose.prod.yaml          # Stack de production (FPM + Nginx + TLS optionnel)
├── Dockerfile                 # Image de développement PHP 8.5
├── Dockerfile.prod            # Image multi-stage Node → Composer → FPM/Nginx
├── Backlog.md                 # Évolutions et dette à arbitrer
├── config/
│   ├── packages/              # API Platform, Doctrine, Security, JWT maison, Twig...
│   └── routes.yaml
├── data/
│   ├── seed.json              # Données d'exemple D&D 5e
│   ├── seed-cats.json         # Données d'exemple Donjons & Chatons
│   ├── seed-cats-box.json     # Boîte de découverte Donjons & Chatons
│   ├── seed-cyberpunk.json    # Données d'exemple Cyberpunk RED
│   ├── gamemaster.db          # Base SQLite (non versionnée)
│   └── legacy-node.db         # Ancienne base Node (archive)
├── frontend/
│   ├── index.html             # Entrée Vite de développement
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx            # Session, routage, navigation, barre latérale
│       ├── components/        # Modale, toasts, confirmations, QR, formulaires
│       ├── lib/               # Client API authentifié, labels, utilitaires, hash
│       ├── systems/           # Registre local, dnd5e.js, cats.js, cyberpunk.js
│       ├── styles.css         # CSS de l'application
│       └── views/             # Auth (dont challenge 2FA), TwoFactorView, campagnes, etc.
│           ├── cats/          # Liste, fiche et formulaire Donjons & Chatons
│           ├── cyberpunk/     # Liste, fiche et formulaire Cyberpunk RED
│           └── player/        # Espace PJ : fiches et propositions
├── migrations/                # Migrations Doctrine
├── public/
│   ├── index.php              # Front controller Symfony
│   ├── index.html             # Coquille HTML du build React
│   └── build/                 # app.js + app.css générés par Vite (non versionnés)
├── src/
│   ├── Command/               # SeedCommand + MigrateToMysqlCommand (app:db:migrate-to-mysql)
│   ├── Controller/            # Accueil, santé, auth, invitations, statistiques...
│   ├── Doctrine/              # Filtre campaignId + portée utilisateur
│   ├── Entity/                # Campaign, Character, Npc, Scene, Quest, Note, User, TwoFactorRecoveryCode
│   ├── EventSubscriber/       # Validation des systèmes et verrouillage
│   ├── GameSystem/            # Interface, registre, Dnd5eSystem, CatsSystem, CyberpunkSystem
│   ├── Migrations/            # Migrations historiques SQLite neutralisées sur MySQL
│   ├── Repository/            # Dont TwoFactorRecoveryCodeRepository
│   └── Security/              # JWT, refresh, rate limits, 2FA (TOTP/challenges/codes), voters
├── templates/                 # Templates Twig (Swagger UI)
├── tests/
│   ├── Integration/           # Base SQLite isolée, idempotence du seed, repositories
│   ├── Smoke/                 # Kernel, route health, wiring des services
│   ├── Support/               # Traits et helpers partagés
│   ├── Unit/                  # Tests sans kernel ni base (dont validation migration MySQL)
│   └── e2e/                   # 13 suites Node (dont prod-smoke)
└── var/                       # Cache et logs
```

## Données et sauvegarde

- Base de données : `data/gamemaster.db` (SQLite par défaut, journal WAL en production) ou MySQL 8.4 en développement optionnel (voir ci-dessus).
- **Ne copiez jamais seulement le fichier `.db`** pendant que l'application tourne : les transactions en cours peuvent résider dans le `-wal`. Utilisez `bin/backup-db`, qui produit un instantané cohérent, vérifié et horodaté.
- Restauration : `bin/restore-db <sauvegarde> --force` après arrêt de l'application (voir [procédure production](#sauvegarde-et-restauration-sqlite-t-prod-08) et [`docs/runbook-prod.md`](docs/runbook-prod.md)).
- Les sauvegardes sont ignorées par Git et stockées dans `data/backups/`, hors du document root.
- **Réinitialiser les données d'exemple** :

```bash
php bin/console app:seed --force
# uniquement D&D 5e
php bin/console app:seed --dnd --force
# les deux campagnes Donjons & Chatons
php bin/console app:seed --cats --force
# uniquement la boîte de découverte Donjons & Chatons
php bin/console app:seed --cats-box --force
# uniquement la campagne Cyberpunk RED
php bin/console app:seed --cyberpunk --force
# ajouter les campagnes Donjons & Chatons sans toucher aux autres
php bin/console app:seed --cats
# ajouter uniquement la boîte de découverte
php bin/console app:seed --cats-box
# ajouter uniquement la campagne Cyberpunk RED
php bin/console app:seed --cyberpunk
# ou, avec Docker :
docker compose exec app php bin/console app:seed --force
docker compose exec app php bin/console app:seed --dnd --force
docker compose exec app php bin/console app:seed --cats --force
docker compose exec app php bin/console app:seed --cats-box --force
docker compose exec app php bin/console app:seed --cyberpunk --force
docker compose exec app php bin/console app:seed --cats
docker compose exec app php bin/console app:seed --cats-box
docker compose exec app php bin/console app:seed --cyberpunk
```

Par défaut, `app:seed` charge **les quatre campagnes d'exemple** : « Les Ombres de Valmore » (D&D 5e), « Sur les toits de Ronceval » (Donjons & Chatons), « La Boîte de découverte » (Donjons & Chatons) et « Nuit rouge à Night City » (Cyberpunk RED). L'option `--dnd` limite le chargement à D&D 5e ; `--cats` charge les deux campagnes Donjons & Chatons ; `--cats-box` ne charge que la boîte de découverte ; `--cyberpunk` ne charge que la campagne Cyberpunk RED. Ces options sont incompatibles entre elles. L'option `--force` supprime d'abord toutes les campagnes existantes, remet les identifiants SQLite à zéro, puis recharge la sélection. Sans `--force`, chaque campagne est ajoutée uniquement si son titre n'existe pas déjà.

Le seed crée aussi les comptes de démonstration `mj@exemple.test` et `pj@exemple.test` (mot de passe `motdepasse`) s'ils n'existent pas. `mj@exemple.test` est propriétaire des quatre campagnes ; `pj@exemple.test` est membre et rattaché à un personnage de chaque campagne (Étincelle pour la boîte de découverte, Vex « V » Nakamura pour Cyberpunk RED). `--force` recharge les campagnes mais **ne supprime pas les comptes**.

## Vérifications et tests

### Tests PHP (`T-PROD-UT-01`, `T-FIX-05`, `T-DB-UT-01`)

PHPUnit 13 est installé en dépendance de développement. Trois suites sont séparées :

```bash
composer test                       # Unit + Smoke (défaut, sans base)
composer test:unit                  # 275 tests / 1193 assertions
composer test:smoke                 # 3 tests / 13 assertions (kernel sans base)
composer test:integration           # 7 tests / 59 assertions (SQLite dédié)
composer test:all                   # les trois suites
bin/php vendor/bin/phpunit --testsuite Unit --testdox
```

`composer test` n'est **pas** `npm test` : le premier lance PHPUnit, le second les suites e2e Node. Les tests unitaires (`tests/Unit`) ne nécessitent ni Docker, ni base, ni `pdo_sqlite`. La suite `Smoke` (`tests/Smoke`) démarre le kernel pour vérifier la route `/api/health` et le câblage du registre des systèmes, sans ouvrir de connexion DB. La suite `Integration` (`tests/Integration`) exige **PHP 8.5 avec `pdo_sqlite`** ; sur cet environnement, la lancer dans le conteneur :

```bash
newgrp docker
docker-compose exec -T -e APP_ENV=test app composer test:integration
```

Elle utilise `data/gamemaster_test<TEST_TOKEN>.db` (jamais `data/gamemaster.db`), applique les migrations au début de la classe, isole chaque test par transaction rollback et supprime ses fichiers `.db`/`-wal`/`-shm` à la fin. `TEST_TOKEN` permet de paralléliser. Les factories et doubles partagés sont dans `tests/Support` (`EntityIdsTrait`, `ControllerTestTrait`, `DoctrineMockTrait`, `DoctrineEventArgsTrait`).

Les suites couvrent au total **303 tests / 1370 assertions** (289/1273 en unitaire, 3/13 en smoke, 11/84 en intégration SQLite) :

- `TwoFactorServiceTest`, `TwoFactorChallengeTest`, `TwoFactorRecoveryCodeTest` et `TwoFactorRateLimiterTest` : vecteurs RFC 6238, fenêtre ±30 s, anti-rejeux, chiffrement AES-256-GCM, challenges opaques à usage unique, codes de secours et limitation 5/5 min ;
- `ProdEnvCheckTest` : variables requises, refus des valeurs de développement et d'exemple (DSN, secrets, URLs), et fait que `ALLOW_INSECURE_SECRETS=1` n'assouplit que la longueur des secrets ;
- `SeedCommandTest` : incompatibilité `--prod`/`--force` et des options de sélection, propriétaire requis/vérifié, absence de comptes démo en `--prod`, idempotence du second passage, ordre des `DELETE` et reset de `sqlite_sequence` en `--force` ;
- `SeedCommandIdempotenceTest` (intégration) : deux runs sans `--force` sans changement de comptages ni de séquences, `--force` qui reconstruit la baseline, sélection partielle qui conserve les autres campagnes ;
- `CampaignMembershipRepositoryIntegrationTest` (intégration) : rôles et adhésions sur SQLite réel (propriétaire, co-MJ, joueur, étranger), création automatique de l'adhésion GM du propriétaire, isolement et ordre de `findByCampaign`, requêtes de campagnes filtrées par propriétaire ou adhésion ;
- `MigrateToMysqlCommandTest` : ordre de copie des 14 tables dont `illustrations` (parents avant jointure), validation des URLs SQLite → MySQL/MariaDB, refus d'une cible non MySQL et présence de la baseline ;
- `IllustrationStorageTest`, `IllustrationTest` et `IllustrationRepositoryIntegrationTest` : formats/taille/dimensions refusés, noms opaques, validation inter-campagnes, isolation et nettoyage disque en cascade ;
- `HealthControllerTest` et `HealthWiringTest` : contrat JSON de `/api/health`, route publique enregistrée, réponse sans base et registre `dnd5e`/`cats`/`cyberpunk` câblé par les tags de services ;
- `ProdArtifactsTest` : présence de `public/build/app.{js,css}`, références dans `public/index.html`, versions figées du `Dockerfile.prod` ;
- `ProdEntrypointTest` : exécution de l'entrypoint avec des commandes factices, ordre des étapes, absence de `app:seed`, arrêt immédiat sur configuration invalide ;
- `JwtServiceTest` : claims émis, durée de vie configurable, jetons malformés/expirés, signature altérée ou signée avec un autre secret, algorithme `none` refusé ;
- `RefreshTokenServiceTest`, `EmailVerificationServiceTest`, `PasswordResetServiceTest` : empreintes SHA-256 stockées, expirations, rotation et révocation, usage unique, messages d'erreur non divulgateurs ;
- `RateLimiterTest` et `AuthNonDisclosureTest` : comptage par clé/fenêtre, réinitialisation, clés de cache hachées, réponses identiques pour les emails connus et inconnus sur les parcours d'envoi ;
- `EntitiesTest`, `CampaignTouchSubscriberTest` et `SecurityEntitySubscriberTest` : horodatages, normalisations et invariants métier, rafraîchissement de campagne, protections des fiches joueur (réassignation, notes MJ, recharge des capacités), champs de fiche PNJ optionnels (nom seul obligatoire, `system_data` vide, `armor_class`/`initiative_bonus` nuls, système hérité de la campagne) ;
- `VotersTest`, `CampaignFilterExtensionTest` et `CampaignMembershipRepositoryTest` : matrice de droits, filtrage par campagne et rôle effectif des membres ;
- `GameSystemRegistryTest`, `GameSystemsTest` et `GameSystemValidationSubscriberTest` : registre, rulepacks D&D 5e/D&C/Cyberpunk RED, validation `system_data` et verrouillage du système d'une campagne ; `validatePartialData()` ne contrôle que les clés présentes et n'injecte aucun défaut PJ, pour les personnages comme pour les PNJ (le verrouillage PNJ ne porte que sur les fiches renseignées) ;
- `CharacterAssignmentControllerTest`, `CharacterProposalControllerTest` et `CampaignMembersControllerTest` : attribution/libération par le MJ, proposition/acceptation/refus par le PJ, rôles des membres et libération des fiches lors d'un retrait ;
- `InvitationControllerTest` : génération du token, limites d'usage et d'expiration, consultation, révocation, erreurs `410` et acceptation idempotente ;
- `CampaignStatsControllerTest`, `SceneOrderControllerTest` et `CharacterAbilitiesTest` : agrégation du dashboard (scène courante, quêtes, compteurs), collecte des capacités enrichies, réordonnancement des scènes et slots D&D.

Les preuves d’exécution sont regroupées dans `docs/checklist-livraison.md`, la recette humaine dans `docs/recette-v1.md` et la revue datée dans `docs/revue-securite.md`.

### Tests unitaires frontend (`T-FIX-06`)

La logique de jets et d’initiative est extraite dans des helpers purs (`frontend/src/lib/dice.js`, `frontend/src/lib/initiative.js`) : `rng`, générateur d’identifiants et `localStorage` restent dans `ToolsView.jsx`, ce qui rend les calculs testables sans navigateur. Les tests utilisent le harnais natif `node:test` (aucune dépendance ajoutée, aucun lockfile modifié) :

```bash
npm run test:unit:frontend   # 24 tests / 24 réussis
```

Ils couvrent les dés (formats, historique, avantage/désavantage D&C, critique/fumble Cyberpunk), l’initiative (tri, tours/rounds, édition des scores, ajout PJ/PNJ, persistance) et les utilitaires partagés. `CampaignForm` est un assistant en deux étapes en création (choix du système puis détails, retour sans perte du choix) et reste mono-écran en édition ; `CampaignsView` sépare « Mes campagnes de MJ » et « Campagnes où je joue », y compris lorsque le même compte cumule les deux rôles.

### Tests end-to-end

Les suites end-to-end sont versionnées dans `tests/e2e`. Pour les douze suites locales, le runner démarre un serveur PHP éphémère sur un port libre, purge `cache.app` (compteurs de limitation de débit), applique le seed attendu par chaque suite, puis les exécute séquentiellement. La suite locale complète dure environ 1 min et totalise 543 contrôles, dont 26 pour `illustrations.mjs` et 26 pour `npc-system-data.mjs`. La treizième suite, `prod-smoke.mjs`, est **externe** : elle cible une image de production déjà démarrée et ne lance ni serveur PHP local, ni seed, ni email de test.

Prérequis : dépendances Composer installées, base migrée, Node ≥ 20.19 pour lancer les suites, et bundle frontend construit (`public/build/app.js`).

```bash
npm install              # jsdom (une fois)
npm run test:e2e:build   # reconstruit le frontend puis lance les suites
npm test                 # bundle déjà construit
node tests/e2e/run.mjs --only=auth  # filtre les suites par nom
npm run test:load -- --endpoint=me  # banc de charge (voir « Performance »)

# Suite prod (image déjà démarrée, compte vérifié non-démo) :
PROD_BASE_URL=http://127.0.0.1:8080 \
  PROD_TEST_EMAIL=ops@votre-domaine.example PROD_TEST_PASSWORD='…' \
  npm run test:prod-smoke
```

| Suite | Couverture | Assertions |
| --- | --- | --- |
| `auth-account.mjs` | vérification d'email, mot de passe oublié, réinitialisation, limitation de débit | 59 |
| `auth-refresh.mjs` | refresh tokens, rotation, révocation serveur, rejeu client | 36 |
| `flows-auth.mjs` | parcours complet, assistant de création de campagne en 2 étapes, sections MJ/PJ, assignation des PNJ aux scènes | 34 |
| `npc-stats.mjs` | attributs de combat et fiche système optionnelle des PNJ : formulaire, API, cartes | 52 |
| `npc-system-data.mjs` | fiches partielles des trois systèmes, bornes, secrets MJ, verrouillage et droits | 26 |
| `initiative.mjs` | initiative : PNJ, édition des scores, persistance | 41 |
| `cats-schema.mjs` | formulaire D&C généré depuis `character_schema` | 46 |
| `cyberpunk.mjs` | rulepack Cyberpunk RED : descripteur, validation, formulaire généré, fiche, jets d10, outils, espace PJ | 82 |
| `campaign-touch.mjs` | `updated_at` de la campagne rafraîchi par ses enfants | 28 |
| `illustrations.mjs` | illustrations de scène : upload, droits, fichiers, vignettes, nettoyage | 26 |
| `members.mjs` | rôles et co-MJ (cumul MJ/PJ visible en liste), retrait d'un membre, assignation/libération et suppression de fiches, modale « Membres & fiches » | 58 |
| `two-factor.mjs` | activation TOTP et QR, mauvais code, challenge de connexion, code de secours, régénération, désactivation, limite 5/5 min, reset de mot de passe | 55 |
| `prod-smoke.mjs` | image prod : proxy, `/api/health`, bundle, assets, routes protégées, connexion non-démo, absence des comptes démo | 22 |

> `two-factor.mjs` crée ses propres comptes vérifiés et purge `var/mail` au préalable pour lire les jetons d'email ; `prod-smoke.mjs` n'utilise jamais `var/mail`. Les seeds du runner utilisent `--force` : ils réinitialisent les campagnes d'exemple (les comptes utilisateurs sont conservés). Ne lancez pas les tests sur une base dont vous voulez préserver les campagnes. Le journal du serveur est écrit dans `var/log/e2e-server.log` ; `E2E_TIMEOUT` (millisecondes, 180 000 par défaut) borne chaque suite. Une suite peut aussi être lancée seule contre un serveur déjà démarré : `BASE_URL=http://127.0.0.1:8123 node tests/e2e/suites/auth-refresh.mjs`. `prod-smoke.mjs` n'est incluse dans un `npm test` que si `PROD_BASE_URL` est défini (sinon seul `--only=prod-smoke` la sélectionne) : la production envoie ses emails par SMTP réel. `PROD_TEST_EMAIL`/`PROD_TEST_PASSWORD` doivent désigner un compte vérifié existant ; `E2E_HTTP_TIMEOUT` (10 000 ms) borne chaque requête.

`flows-auth.mjs` vérifie notamment : assistant de création en deux étapes (sélection du système, retour sans perte du choix, `system` transmis), unique section MJ dans la liste, création d'une scène avec plusieurs PNJ, pastille d'assignation sur la carte, cases conservées à la réédition, même PNJ sur deux scènes, retrait d'assignation, suppression de scène sans orphelin, puis suppression de campagne. `npc-stats.mjs` couvre les PV optionnels, le répéteur de capacités, les résistances et immunités, leur persistance et leur affichage sur les cartes (barre de PV, badges, cas sans PV), ainsi que la section de fiche système optionnelle : valeurs partielles D&D, classe d'armure/bonus d'initiative first-class, vidage d'une clé et résumé conditionnel. `npc-system-data.mjs` vérifie l'API des trois systèmes : nom seul requis, absence de valeurs par défaut PJ, bornes des clés présentes, secret MJ préservé, verrouillage du système uniquement si un PNJ a des données, et refus `403` pour un PJ sur les PNJ. `initiative.mjs` couvre la sélection d'un PNJ, ses PV préremplis, le badge PNJ, le refus des doublons, les PV non suivis, l'édition des scores (Entrée, perte de focus, Échap, valeur vide ou non numérique, décimales, négatifs), le re-tri avec conservation du tour courant, la persistance au rechargement et l'isolation par campagne. `cats-schema.mjs` vérifie que le formulaire de création D&C est bien généré depuis `character_schema` : sections et champs par type, bornes `min`/`max`, sélection multiple, répéteurs, maximums dynamiques recalculés en direct, création complète et persistance des `system_data`. `cyberpunk.mjs` couvre le rulepack Cyberpunk RED : descripteur exposé par l'API (dix caractéristiques, dix rôles, 23 compétences, types de capacités), validation des `system_data` (caractéristique hors bornes, humanité au-delà du maximum, compétence inconnue), formulaire généré depuis le schéma (sections, bornes, répéteurs, formules de PV et d'humanité recalculées), création complète et persistance, fiche détaillée (caractéristiques, compétences, armes, cyberware, capacité de rôle), ajustement des PV, vues capacités et tableau de bord, jet d10 + caractéristique + compétence, puis parcours PJ (fiche en lecture seule, notes du MJ masquées, PV ajustables). `campaign-touch.mjs` vérifie que `updated_at` de la campagne est rafraîchi à la création, la modification et la suppression d'un personnage, d'un PNJ, d'une scène, d'une quête et d'une note, avec isolation entre campagnes, réordonnancement des scènes et suppression d'une campagne contenant des enfants. `auth-refresh.mjs` couvre l'émission des deux jetons et leurs durées, la rotation du refresh token, le rejet de l'ancien access token et de l'ancien refresh token, la révocation ciblée au logout, l'indépendance des sessions, l'inscription sans session, puis côté client le rejeu automatique après expiration de l'access token et le retour à la connexion lorsque le refresh échoue. `auth-account.mjs` couvre l'inscription sans session avec email écrit dans `var/mail/`, le refus `403` avant vérification, la vérification à usage unique avec auto-login, le renvoi sans énumération, le mot de passe oublié, la réinitialisation (jeton à usage unique, révocation de toutes les sessions, ancien mot de passe refusé), la limitation de débit (`429` + `Retry-After`) et les parcours frontend des vues `#/verify-email`, `#/forgot-password` et `#/reset-password`. Le runner purge `cache.app` avant chaque suite, ce qui réinitialise les compteurs de limitation de débit. Les anciennes suites historiques (rendu D&D 5e, rôles, invitations) restent hors dépôt dans `/tmp/gm-test` ; elles précèdent l'authentification JWT et ne font pas partie de la couverture versionnée. `members.mjs` couvre les droits du propriétaire et des co-MJ, la protection du propriétaire (`422`), l'assignation immédiate et la libération d'une fiche, le retrait d'un membre avec libération de ses fiches et propositions, la suppression d'une fiche libre, le cumul des rôles MJ/PJ qui affiche les deux sections de campagnes et le badge « Co-MJ », puis le parcours complet de la modale « Membres & fiches » (rôle, assignation, retrait, confirmation).

Vérification manuelle minimale :

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"mj@exemple.test","password":"motdepasse"}' | jq -r '.token')

curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8000/api/health
curl -H 'Accept: application/ld+json' \
  -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:8000/api/campaigns

# Doit renvoyer 401 sans token
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/api/campaigns
```

## Dépannage

- **Docker : port 8000 déjà utilisé** : arrêtez le serveur local (`docker compose down` ou le processus PHP), puis relancez.
- **Docker : port 5173 déjà utilisé** : arrêtez le serveur Vite local ou modifiez le mapping de ports du service `frontend`.
- **Docker : permissions refusées dans `var/` ou `data/`** : relancez avec `HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up --build`.
- **Docker : dépendances obsolètes** : `docker compose run --rm app composer install` et `docker compose run --rm frontend sh -c "npm install"`.
- **Docker : le healthcheck reste `starting`** : le premier `composer install` peut prendre plusieurs minutes ; suivez `docker compose logs -f app`.
- **Frontend non compilé sur le port 8000** : lancez `cd frontend && npm install && npm run build`, ou utilisez Vite sur le port 5173.
- **Version de Node trop ancienne** : Vite 8 exige Node 20.19+ ou 22.12+ ; utilisez Node 26.13.1 ou le conteneur `frontend`.
- **406 `Requested format "application/json" is not supported`** : utilisez `Accept: application/ld+json`.
- **401 sur toutes les requêtes API** : l'access token est absent, expiré (15 min) ou sa session a été révoquée. Le frontend tente un `/api/auth/refresh` transparent via le cookie puis rejoue la requête ; si le refresh échoue, il vide le jeton en mémoire et revient à la connexion. En `curl`, reconnectez-vous via `/api/auth/login` avec `-c cookies.txt`.
- **403 sur une ressource** : le compte n'a pas le rôle requis sur cette campagne (par exemple un PJ sur le tableau de bord ou les PNJ).
- **`JWT_SECRET` manquant ou invalide** : définissez un secret de 64 caractères dans `.env.local`, puis videz le cache.
- **Invitation refusée** : le lien est expiré, révoqué ou a atteint son quota `max_uses`. Générez-en un nouveau.
- **QR code non affiché** : vérifiez que la dépendance `qrcode` est installée (`cd frontend && npm install`) et que le frontend a été recompilé.
- **Port 8000 déjà utilisé** : lancez `php -S 127.0.0.1:8001 -t public`.
- **`doctrine:database:create` échoue** : normal avec SQLite, sautez cette étape.
- **Les scripts Composer échouent sur `@php`** : utilisez `composer install --no-scripts`, puis `bin/php bin/console cache:clear`.
- **Swagger UI renvoie 500** : vérifiez que `symfony/twig-bundle` et `symfony/asset` sont installés.
- **Extension PHP manquante** : installez `php8.5-sqlite3 php8.5-xml php8.5-curl` ou utilisez `bin/php` / `composer setup:local`.
- **Repartir de zéro** : arrêtez le serveur, supprimez `data/gamemaster.db`, puis relancez la migration et `app:seed`.

## Licence

MIT. Les règles de Donjons & Dragons 5e appartiennent à Wizards of the Coast, celles de Donjons & Chatons à leurs auteurs et celles de Cyberpunk RED à R. Talsorian Games ; cette application est un outil d'assistance non officiel, sans contenu de règle reproduit au-delà de ce qui est nécessaire au jeu.
