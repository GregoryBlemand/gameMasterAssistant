# Spécifications — Table du Maître

## 1. Objet et périmètre

Application locale multi-utilisateurs d'assistance au Maître de jeu, multi-systèmes. Chaque campagne choisit un système de jeu qui détermine les fiches de personnage, les capacités, le vocabulaire et les outils de table.
Elle permet de gérer plusieurs campagnes, leurs personnages joueurs, PNJ, scènes, quêtes et notes de session, ainsi que des outils de table (dés, initiative).

Trois rôles existent **par campagne** :

- **MJ propriétaire** : il possède la campagne, accède au tableau de bord complet, gère le contenu, invite des joueurs et gère les membres (rôles, retrait) ;
- **Co-MJ** : membre promu par le propriétaire, il accède au même contenu que lui (fiches, PNJ, scènes, quêtes, notes, invitations, assignation de fiches) mais ne peut ni supprimer la campagne, ni gérer les membres ;
- **PJ membre** : il accède uniquement aux campagnes qu'il a rejointes et aux fiches de personnage qui lui appartiennent ou qui lui sont proposées.

Un même compte peut être MJ d'une campagne et PJ d'une autre. L'accès est toujours calculé pour la campagne concernée. Le propriétaire est protégé : son rôle ne peut pas changer et il ne peut pas être retiré de sa propre campagne.

Systèmes pris en charge :

- **Donjons & Dragons 5e** (`dnd5e`) : système historique, qui conserve les colonnes dédiées de `Character` ;
- **Donjons & Chatons** (`cats`) : système 3D6, qualités, cœurs, amitié, talents et miagie, stocké dans `Character::systemData` ;
- **Cyberpunk RED** (`cyberpunk`) : rôles, dix caractéristiques, compétences, jets de d10, humanité et cyberware, stocké dans `Character::systemData`.

Le backend a été migré de Node.js/Express vers **Symfony 7.4 LTS + API Platform 4.1**. Le frontend est une application **React 19** construite avec **Vite 8** ; elle consomme l'API HTTP JSON-LD protégée par JWT.

Contraintes :

- fonctionnement 100 % local, avec authentification JWT obligatoire ;
- base SQLite unique par défaut : `data/gamemaster.db` ; un conteneur MySQL 8.4 de développement est disponible depuis la phase P10 pour migrer les données ;
- conservation des données et de la sémantique de l'ancienne application Node pour D&D 5e ;
- build frontend obligatoire pour être servi par Symfony sur `/` ; le développement utilise le serveur Vite avec proxy `/api` ;
- architecture extensible : noyau commun + rulepacks (`App\GameSystem`), afin d'ajouter d'autres systèmes sans modifier le cœur ;
- aucune donnée de campagne n'est accessible sans authentification, hors santé, connexion, inscription et aperçu d'invitation.

## 2. Stack et environnement

| Élément | Version / choix |
| --- | --- |
| Langage backend | PHP 8.5.13 (branche 8.5 retenue pour compatibilité hébergeurs) |
| Framework | Symfony 7.4 LTS |
| API | API Platform 4.1 |
| ORM | Doctrine ORM 3.7 |
| Base | SQLite (défaut et production) ; MySQL 8.4 optionnel en dev (P10) |
| Frontend | React 19, Vite 8, CSS existant |
| Node | Node 26.13.1 en Docker et pour le build ; 20.19+ ou 22.12+ en local |
| Authentification | Symfony Security + service JWT HS256 maison (`src/Security/JwtService.php`) + sessions de rafraîchissement persistées (`RefreshTokenService`) |
| JWT | Bearer, HS256, access token 15 min (claim `sub` = identifiant utilisateur, `sid` = session) conservé en mémoire côté navigateur + refresh token opaque 30 jours dans un cookie `HttpOnly`/`Secure`/`SameSite=Strict`, révocable |
| Hachage des mots de passe | `PasswordHasher` Symfony (Argon2id ou bcrypt) |
| QR code | npm `qrcode`, génération locale sans service externe |
| Documentation API | OpenAPI 3.1, Swagger UI, ReDoc |
| Développement | Docker Compose, PHP 8.5 CLI, Node 26.13.1 |
| Production | Image multi-stage `Dockerfile.prod` : build Node 26.13.1, Composer `--no-dev`, runtime PHP 8.5 FPM + Nginx |
| Tests | suites end-to-end versionnées (`tests/e2e`, jsdom + runner Node) |

Extensions PHP nécessaires : `ctype`, `iconv`, `pdo_sqlite`, `sqlite3`, `xml`, `dom`, `simplexml`, `xmlreader`, `xmlwriter`, `curl`, `mbstring`. L'extension `openssl` est requise si l'algorithme JWT retenu est asymétrique ; l'implémentation de référence utilise HS256 avec `JWT_SECRET`.

Le wrapper `bin/php` sélectionne un binaire PHP 8.5 : variable `PHP85_BIN`, puis `$HOME/.local/php85/php`, puis commande `php8.5`, puis commande `php` si sa version est dans la branche 8.5. Il charge `docker/php.ini`. L'environnement Docker fournit PHP 8.5 et ses extensions directement dans l'image et ne dépend pas du wrapper.

## 3. Architecture

```text
Navigateur
  ├── développement : Vite (port 5173) → frontend/src/* (React)
  │     └── proxy /api
  └── production : public/index.html → public/build/app.js + app.css
        └── fetch JSON-LD + Authorization: Bearer <jwt> → /api
              └── Symfony 7.4 LTS
                    ├── Security / JWT HS256 maison (`JwtService`)
                    ├── Voters d'autorisation par campagne
                    ├── API Platform (CRUD des ressources)
                    ├── contrôleurs personnalisés (stats, réordonnancement, santé, auth, invitations)
                    ├── Doctrine ORM
                    └── SQLite (data/gamemaster.db)
```

Points clés :

- `public/index.php` est le front controller Symfony.
- `HomeController` sert `public/index.html` sur `/` après avoir vérifié la présence de `public/build/app.js`.
- Les routes `/api/*` sont gérées par API Platform ou par des contrôleurs Symfony.
- Toute route protégée exige `Authorization: Bearer <jwt>` ; l'absence de token valide renvoie `401`, un accès non autorisé renvoie `403`.
- Le filtre Doctrine `CampaignFilterExtension` restreint les collections à `?campaignId={id}` **et** aux campagnes accessibles à l'utilisateur connecté.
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
├── CyberpunkSystem.php       # Cyberpunk RED (system_data)
└── GameSystemRegistry.php    # catalogue ordonné, défaut dnd5e
```

`GameSystemInterface` expose :

| Méthode | Rôle |
| --- | --- |
| `getId()` / `getLabel()` / `getShortLabel()` / `getDescription()` / `getIcon()` | identité du système |
| `getAbilityKinds()` | types d'entrées de la vue agrégée (`feature`/`spell`, `talent`/`spell`, `role_ability`/`cyberware`) |
| `getCharacterDefaults()` | valeurs par défaut des données système |
| `getCharacterSchema()` | schéma déclaratif de la fiche |
| `validateCharacterData(array $data)` | validation métier complète d'une fiche PJ, retourne une liste de messages |
| `validatePartialData(array $data)` | validation des seules clés présentes, pour une fiche PNJ optionnelle (aucune valeur par défaut injectée) |
| `collectAbilities(Character $character)` | extraction des capacités pour `/abilities` |
| `toArray()` | sérialisation pour `/api/game-systems` |

Le registre est injecté par autoconfiguration Symfony (`GameSystemInterface`), avec `dnd5e` comme système par défaut ; `all()` place le système par défaut en tête puis trie par identifiant.

`GameSystemValidationSubscriber` s'abonne à `prePersist` / `preUpdate` via `#[AsDoctrineListener]` et :

- refuse un système de campagne inconnu ;
- valide `Character::systemData` avec le rulepack de la campagne ;
- valide `Npc::systemData` avec `validatePartialData()` du même rulepack ;
- refuse le changement de système d'une campagne dès qu'elle contient au moins un personnage, ou au moins un PNJ avec des données système.

Côté frontend, `frontend/src/systems/` duplique le catalogue minimal (`index.js`, `dnd5e.js`, `cats.js`, `cyberpunk.js`) pour adapter la navigation, les libellés et les formulaires sans aller-retour API à chaque rendu. Les métadonnées complètes restent servies par l'API.

### 3.2 Authentification et autorisations

- `Symfony SecurityBundle` gère l'authentification ; `JwtService` (implémentation HS256 maison, sans dépendance JWT externe) émet et vérifie les access tokens.
- `POST /api/auth/register` crée un `User` non vérifié, hache le mot de passe, envoie un email de vérification et retourne `201` **sans session** (`verification_required: true`).
- `POST /api/auth/verify-email` consomme le jeton reçu par email, marque l'adresse comme vérifiée et retourne une paire de jetons (connexion immédiate). `POST /api/auth/resend-verification` émet un nouveau lien sans révéler l'existence du compte (`202` constant).
- `POST /api/auth/login` vérifie les identifiants, retourne l'access token dans le JSON et pose le refresh token dans le cookie `gma_refresh` (`HttpOnly`, `Path=/api/auth`, `SameSite=Strict`, `Secure` dès que `APP_URL` est HTTPS). Si la 2FA est active, aucun jeton ni cookie n'est émis : la réponse contient `two_factor_required: true`, `code: "two_factor_required"` et un `challenge_token` opaque à échanger via `POST /api/auth/2fa/verify`. Un compte dont l'email n'est pas vérifié reçoit `403` avec `code: "email_not_verified"`. L'access token vit 15 minutes ; le refresh token opaque vit 30 jours et est stocké sous forme d'empreinte SHA-256 (`refresh_tokens`).
- `POST /api/auth/forgot-password` envoie un lien de réinitialisation (réponse `202` constante, sans énumération) ; `POST /api/auth/reset-password` consomme le jeton (1 heure, usage unique), révoque toutes les sessions de l'utilisateur **et désactive sa 2FA**, puis retourne une nouvelle paire (connexion immédiate). Un email de sécurité « désactivée » est envoyé si la 2FA était active.
- `POST /api/auth/refresh` effectue une rotation : l'ancien refresh token est révoqué et remplacé. `POST /api/auth/logout` révoque la session (`sid`) et le refresh token transmis.
- L'access token contient `sub` (identifiant utilisateur), `email`, `iat`, `exp`, `roles` (`ROLE_USER`) et `sid` (identifiant de la session de rafraîchissement). L'authentificateur refuse un token dont la session est révoquée ou expirée, ce qui rend la révocation serveur immédiate.
- Les rôles métier (`gm`, `player`) ne sont **pas** figés dans le token : ils sont résolus à chaque requête via `Campaign.owner` et `CampaignMembership`, afin qu'une invitation ou un changement de campagne soit immédiatement pris en compte.
- Voters :
  - `CampaignVoter` : `VIEW`, `EDIT`, `DELETE`, `MANAGE_MEMBERS`, `INVITE` ;
  - `CharacterVoter` : `VIEW`, `EDIT`, `DELETE`, `PROPOSE`, `ACCEPT` ;
  - `CampaignResourceVoter` : PNJ, scènes, quêtes, notes, dashboard, exports et réordonnancement.
- Les collections API sont filtrées côté serveur ; un PJ ne peut jamais lister les personnages d'un autre joueur, même en manipulant les paramètres de requête.
- Les routes publiques sont limitées à `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/refresh`, `POST /api/auth/logout` (idempotent, sans effet sans jeton valide), `POST /api/auth/2fa/verify` et `GET /api/invitations/{token}`.
- Les tokens d'invitation sont générés avec `random_bytes` (URL-safe), stockés avec leur date d'expiration et ne sont jamais réutilisables au-delà de leur quota.
- **Limitation de débit** (`App\Security\RateLimiter`, cache applicatif à fenêtre fixe) : échecs de `login` comptés par IP + email (5 / 300 s) et par IP (20 / 300 s, remis à zéro après succès) ; vérification 2FA par utilisateur (5 / 300 s) et par IP (20 / 300 s, remis à zéro après succès) ; `register` par IP (10 / 3 600 s) ; renvoi de vérification et mot de passe oublié par IP et par email (5 / 900 s) ; réinitialisation par IP (5 / 900 s). Le dépassement renvoie `429` avec `Retry-After`. `TWO_FACTOR_RATE_LIMIT`/`TWO_FACTOR_RATE_WINDOW` surchargent les valeurs 2FA.
- **Double authentification** (`App\Security\TwoFactorService`) : secret Base32 chiffré en AES-256-GCM avec une clé dérivée d'`APP_SECRET`, TOTP HMAC-SHA1 à 6 chiffres et fenêtre de ±30 s avec anti-rejeux par compteur (90 s). Les challenges d'activation et de connexion sont des jetons opaques non-JWT, stockés sous empreinte dans `cache.app` pendant 5 min et consommés une seule fois. Dix codes de secours SHA-256 à usage unique sont générés à l'activation et affichés une seule fois.
- **Emails transactionnels** : `App\Mail\MailService` rend les templates texte `templates/email/{verification,reset-password,two-factor-enabled,two-factor-disabled,two-factor-recovery-regenerated}.txt.twig` (liens `{APP_URL}/#/...`) et délègue l'envoi à un transport. En dev/test, `FileMailTransport` écrit des messages RFC 822 dans `var/mail/` ; en production, `SmtpMailTransport` utilise Symfony Mailer avec `MAILER_DSN`.

### 3.3 Environnement de développement Docker

- `compose.yaml` définit deux services : `app` (PHP 8.5 CLI, port `8000`) et `frontend` (Node 26.13.1, Vite, port `5173`).
- Le code source est monté en bind mount (`.:/app`) ; `data/` et `var/` restent donc sur l'hôte.
- Le service `app` tourne avec l'UID/GID de l'hôte (1000 par défaut, surchargeable via `HOST_UID`/`HOST_GID`).
- `docker/entrypoint.sh` installe les dépendances si `vendor/autoload.php` est absent, applique les migrations, puis lance `app:seed` uniquement si `data/gamemaster.db` n'existait pas avant la migration.
- Le serveur utilisé est le serveur PHP intégré : `php -S 0.0.0.0:8000 -t public`.
- Le service `frontend` installe les dépendances npm puis lance `vite --host 0.0.0.0` ; `frontend/node_modules` est isolé dans un volume Docker nommé.
- Le build de production (`public/build/`) est généré par `npm run build` et servi statiquement par le serveur PHP.
- Le healthcheck du backend interroge `GET /api/health`.

### 3.4 Environnement de production

- `compose.prod.yaml` lance l'application (image `Dockerfile.prod`) derrière un reverse proxy Nginx, avec volumes nommés pour `data/`, `var/` (y compris `var/storage/illustrations`) et le cache Nginx.
- Le profil `tls` active l'exposition HTTPS avec HSTS ; le proxy HTTP par défaut reste limité à `127.0.0.1`.
- `docker/entrypoint-prod.sh` applique les migrations et régénère le cache, **sans lancer de seed**.
- La configuration est fournie par `.env.prod` (modèle `.env.prod.example`, jamais versionné). `docker/check-prod-env.sh` valide au démarrage : `APP_ENV=prod`, `APP_DEBUG=0`, `APP_SECRET`/`JWT_SECRET` distincts d'au moins 64 caractères et sans valeur de dev, URL `APP_URL`/`DEFAULT_URI`, `MAIL_FROM`, `MAILER_DSN` SMTP sans valeur d'exemple et `DATABASE_URL` SQLite absolue.
- `.env`, `.env.local`, `.env.local.php` et `.env.prod` sont ignorés par Git et par le contexte Docker ; `ALLOW_INSECURE_SECRETS=1` ne réduit que la longueur minimale des secrets pour un smoke test local.
- `app:seed --prod` charge les campagnes d'exemple pour un compte vérifié existant (`--owner` ou `SEED_OWNER_EMAIL`) : aucun compte de démonstration n'est créé et `--force` est refusé.
- Supervision : Monolog journalise en JSON sur stderr, le driver Docker `json-file` limite les logs à `10m` × `5` par service, et un subscriber émet sur le canal `alert` les réponses `5xx`/`429` (déduplication 60 s par signature). `bin/smoke-prod` valide le déploiement ; la procédure de monitoring et de rollback est dans `docs/runbook-prod.md`.
- Performance : l'entrypoint pose `PRAGMA journal_mode=WAL` sur la base persistée et préchauffe le cache (`cache:warmup`) avant le démarrage de PHP-FPM. La migration `Version20261122183000` ajoute les index de lecture utilisés par `/api/me` et `/api/campaigns/{id}/overview`. `npm run test:load` mesure le débit, les percentiles et le taux d'erreur ; les budgets sont documentés dans le README.

## 4. Modèle de données

### 4.1 `BaseEntity` (MappedSuperclass)

Toutes les entités héritent de `BaseEntity` :

| Champ | Type | Sérialisation | Rôle |
| --- | --- | --- | --- |
| `id` | integer, auto | `id` | Identifiant |
| `createdAt` | datetime_immutable | `created_at` | Création |
| `updatedAt` | datetime_immutable | `updated_at` | Dernière modification |

`onPrePersist()` initialise `created_at` et `updated_at` ; `onPreUpdate()` met à jour `updated_at`.

Un abonné Doctrine (`CampaignTouchSubscriber`, événement `onFlush`) rafraîchit `updated_at` de la campagne dès qu'une entité `CampaignScopedInterface` (personnage, PNJ, scène, quête, note) est créée, modifiée ou supprimée. Le changement est intégré au flush courant via `recomputeSingleEntityChangeSet`, sans second `flush()` ni boucle ; une campagne elle-même créée ou supprimée est ignorée. Une modification d'enfant d'une autre campagne ne touche donc que sa propre campagne.

### 4.2 `Campaign` (table `campaigns`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | obligatoire |
| `description` | text | `description` | `''` |
| `setting` | string(180) | `setting` | `''` |
| `levelRange` | string(40) | `level_range` | `''` |
| `status` | string(20) | `status` | `active` |
| `system` | string(50) | `system` | `dnd5e` |
| `owner` | ManyToOne `User` | `owner` | obligatoire |

`owner` est le MJ propriétaire de la campagne. Il reçoit automatiquement une membership `gm` ; il peut modifier et supprimer la campagne et gérer les membres. Un membre promu `gm` (co-MJ) peut modifier la campagne et inviter, mais ne peut ni la supprimer ni gérer les membres.

`system` identifie le rulepack de la campagne (`dnd5e`, `cats` ou `cyberpunk`). Il est validé par le registre et verrouillé dès qu'un personnage existe, ou dès qu'un PNJ porte des données système.

Relations : `owner` (`ManyToOne`), `characters`, `npcs`, `scenes`, `quests`, `notes`, `memberships`, `invitations` en `OneToMany`, avec `cascade: ['remove']` et `orphanRemoval: true`. La suppression d'une campagne supprime donc ses données liées **et** ses adhésions et invitations : SQLite n'applique pas les clés étrangères (`ON DELETE CASCADE` inopérant), la purge est assurée par l'ORM. Sans cette cascade, une adhésion orpheline faisait échouer la sérialisation de `GET /api/me` et de la connexion (`EntityNotFoundException`).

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
| `playerNotes` | text | `player_notes` |
| `color` | string(9) | `color` |
| `player` | ManyToOne `User`, nullable | `player` |
| `proposedTo` | ManyToOne `User`, nullable | `proposed_to` |

`player` est le compte PJ propriétaire de la fiche. `proposedTo` identifie le PJ à qui le MJ propose une fiche non encore attribuée. Un PJ peut posséder plusieurs fiches dans une même campagne (personnage principal, familier, compagnon).

Champs JSON :

| Champ | Sérialisation | Structure |
| --- | --- | --- |
| `savingThrowProfs` | `saving_throw_profs` | tableau de clés : `["str","dex",...]` |
| `skillProfs` | `skill_profs` | objet `{ "athletics": "proficient", "stealth": "expertise" }` |
| `attacks` | `attacks` | `{ name, ability, proficient, damage, damage_type, notes }` |
| `features` | `features` | `{ name, source, uses, description, used }` |
| `spells` | `spells` | `{ name, level, school, casting_time, range, components, duration, description, prepared, concentration, ritual, used }` |
| `spellSlots` | `spell_slots` | objet `{ "1": { "max": 4, "used": 0 }, "2": { "max": 3, "used": 0 } }` |
| `equipment` | `equipment` | `{ name, qty, weight, notes }` |
| `currencies` | `currencies` | `{ pp, gp, ep, sp, cp }` |
| `conditions` | `conditions` | tableau de chaînes |
| `deathSaves` | `death_saves` | `{ successes, failures }` |
| `systemData` | `system_data` | objet libre validé par le rulepack (D&C : qualités, cœurs, amitié, talents, sorts, objets, expérience ; Cyberpunk RED : caractéristiques, PV, humanité, armure, eurobucks, rôle, compétences, armes, cyberware) |

Règles métier :

- `getSystem()` retourne le système de la campagne liée, ou `dnd5e` par défaut.
- Pour `dnd5e`, les colonnes historiques restent la source de vérité ; `system_data` reste vide.
- Pour `cats`, les données de fiche vivent dans `system_data` ; les colonnes legacy ne sont pas utilisées (seuls `name`, `player_name`, `color`, `notes`, `player_notes` et les textes de personnalité sont partagés).
- Pour `cyberpunk`, les données de fiche vivent dans `system_data` ; `class` reçoit le rôle et `xp` les points d'amélioration. Les colonnes legacy ne sont pas utilisées pour le reste (seuls `name`, `player_name`, `color`, `notes`, `player_notes` et les textes de personnalité sont partagés).
- Les données système sont validées à l'écriture par `GameSystemInterface::validateCharacterData()`.
- Chaque sort ou capacité peut porter `used` (`true` = utilisé). Le joueur propriétaire de la fiche peut passer l'état à `true` (« Utiliser ») ; seul le MJ propriétaire ou un co-MJ peut le repasser à `false` (« Recharger »). Une tentative de rechargement par un PJ renvoie `403`. Pour D&C, l'état vit dans `system_data.spells[].used`.
- La initiative affichée est calculée à partir du modificateur de Dextérité ; `initiative_bonus` reste un bonus additionnel (0 par défaut dans les données d'exemple). Pour D&C, l'initiative est un d20 sans modificateur de caractéristique. Pour Cyberpunk RED, elle vaut `d10 + REF`.
- Les modificateurs de caractéristiques et le bonus d'attaque sont calculés côté client.
- `setMaxHp()` initialise `current_hp` à la nouvelle valeur si les PV courants n'ont pas été explicitement modifiés lors de la création ou de la mise à jour.
- Le `player` d'une fiche doit être membre de la campagne (`CampaignMembership`) ; le MJ ou un co-MJ peut attribuer ou retirer un joueur, ou assigner immédiatement une fiche.
- Un PJ peut créer ses propres fiches. Dans l'interface, sa fiche est en **lecture seule** à l'exception de la section « Notes du joueur » (`player_notes`) ; il ne peut ni changer la campagne, ni réassigner la fiche, ni la supprimer.
- `notes` (notes du MJ) n'est lisible que par le MJ propriétaire ou un co-MJ (`CHARACTER_GM_NOTES`). `player_notes` est lisible par le MJ/co-MJ et par le joueur propriétaire (`CHARACTER_PLAYER_NOTES`), mais seul ce dernier peut l'écrire (`CHARACTER_PLAYER_NOTES_WRITE`).
- Une fiche avec `proposedTo` est visible par le PJ destinataire, qui peut l'accepter (`player` = `proposedTo`, puis `proposedTo` = `null`) ou la refuser (`proposedTo` = `null`).
- La suppression d'une fiche est réservée au MJ propriétaire ou à un co-MJ. Les campagnes et personnages sont filtrés côté serveur selon l'utilisateur authentifié.

### 4.4 `Npc` (table `npcs`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `name` | string(180) | `name` | `''` |
| `role` | string(180) | `role` | `''` |
| `description` | text | `description` | `''` |
| `secret` | text | `secret` | `''` |
| `attitude` | string(40) | `attitude` | `neutre` |
| `location` | string(180) | `location` | `''` |
| `max_hp` | integer nullable | `max_hp` | `null` |
| `current_hp` | integer nullable | `current_hp` | `null` |
| `abilities` | JSON `[{ name, description }]` | `abilities` | `[]` |
| `resistances` | JSON `string[]` | `resistances` | `[]` |
| `immunities` | JSON `string[]` | `immunities` | `[]` |
| `system_data` | JSON objet (clés optionnelles) | `system_data` | `[]` (tableau vide sérialisé) |
| `armor_class` | integer nullable | `armor_class` | `null` |
| `initiative_bonus` | integer nullable | `initiative_bonus` | `null` |
| `system` | string calculé depuis la campagne (lecture seule) | `system` | `dnd5e` |
| `scene_ids` | ManyToMany `Scene` (côté inverse) | `scene_ids` | `[]` |

Un PNJ est rattaché à une campagne et peut être **assigné à plusieurs scènes** de cette campagne. La relation `ManyToMany` est portée par `Scene::$npcs` (côté propriétaire, table de jointure `scenes_npcs`) ; `Npc` expose le côté inverse via `scene_ids`, une liste d'identifiants en lecture seule (groupe `npc:read`).

Les attributs de combat sont **optionnels** : `max_hp` et `current_hp` valent `null` pour un PNJ non combattant ou dont les PV ne sont pas suivis. `abilities` contient des objets `{ name, description }`, `resistances` et `immunities` des libellés libres (types de dégâts ou états, ex. « feu », « charmé »). Les listes sont nettoyées à l'écriture (espaces superflus retirés, entrées vides ignorées). Si `current_hp` est `null` alors que `max_hp` est renseigné, l'interface affiche les PV courants au maximum.

La fiche système est alignée sur `Character` sans devenir obligatoire : **seul `name` est requis**. `system_data` est un objet dont chaque clé est facultative et validée par le rulepack de la campagne via `validatePartialData()` : les clés absentes ne sont ni contrôlées ni complétées par les valeurs par défaut du PJ. `armor_class` et `initiative_bonus` sont des colonnes first-class nullable qui prévalent sur les clés équivalentes de `system_data` pour l'affichage et l'initiative. L'UI n'affiche que les valeurs renseignées et n'injecte aucun tiret ni zéro artificiel. Le secret MJ reste protégé en profondeur par `ApiProperty(security: "object == null or is_granted('CAMPAIGN_EDIT', object.getCampaign())")`. Le système d'une campagne ne peut plus changer dès qu'un PNJ porte des données système (comme dès qu'un PJ existe) ; un PNJ sans fiche ne bloque pas ce changement. Les seeds historiques, sans ces clés, restent valides.

### 4.5 `Scene` (table `scenes`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | `''` |
| `summary` | text | `summary` | `''` |
| `content` | text | `content` | `''` |
| `status` | string(20) | `status` | `planned` |
| `location` | string(180) | `location` | `''` |
| `orderIndex` | integer | `order_index` | `0` |
| `npcs` | ManyToMany `Npc` (côté propriétaire) | `npc_ids` | `[]` |

Statuts utilisés par l'interface : `planned`, `active`, `done`.

La relation `Scene::$npcs` (`ManyToMany`, table `scenes_npcs`, côté propriétaire) sérialise en lecture `npc_ids` (liste d'identifiants, groupe `scene:read`) et s'écrit via la clé `npcs` (liste d'IRI, groupe `scene:write`). Une scène peut référencer zéro ou plusieurs PNJ ; un même PNJ peut apparaître dans plusieurs scènes. Une contrainte `Assert\Callback` vérifie que tous les PNJ appartiennent à la même campagne que la scène et renvoie une erreur de validation unique (422) sinon. La suppression d'une scène purge ses lignes de jointure (SQLite n'applique pas les clés étrangères, la purge est faite par l'ORM).

### 4.6 `Illustration` (table `illustrations`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `campaign` | ManyToOne `Campaign` | — | obligatoire |
| `scene` | ManyToOne `Scene` | `scene_id` (lecture) | obligatoire |
| `npc` | ManyToOne `Npc` nullable | `npc_id` (lecture) | `null` |
| `type` | string(20) | `type` | `autre` |
| `caption` | string(255) nullable | `caption` | `null` |
| `originalName` | string(180) | `original_name` | — |
| `fileName` | string(180) | **jamais exposé** | — |
| `mimeType` | string(100) | `mime_type` | — |
| `size`, `width`, `height` | integer | `size`, `width`, `height` | — |
| `createdAt`, `updatedAt` | datetime | horodatages hérités | — |

Types autorisés : `lieu`, `pnj`, `objet`, `autre`. Une scène accepte plusieurs illustrations ; la campagne est dupliquée par rapport à la scène pour accélérer les requêtes et les voters. Un `Assert\Callback` interdit toute référence croisée (scène ou PNJ d'une autre campagne), y compris sur une requête forgée.

Règles de fichiers :

- JPEG, PNG, WebP et GIF uniquement (SVG refusé), ≤ 5 Mo et ≤ 5000 px par côté ; le type est vérifié avec `fileinfo` **et** `getimagesize`, jamais avec l'extension fournie ;
- nom opaque `32 hex + extension`, stockage dans `%kernel.project_dir%/var/storage/illustrations` (hors base, hors document root, volume `gma_var` en production) ; `file_name` n'est jamais sérialisé dans l'API ;
- `CAMPAIGN_EDIT` est requis pour upload, remplacement, métadonnées et suppression ; `CAMPAIGN_VIEW` suffit pour le listing et le fichier, afin que les PJ lisent selon les règles de campagne ;
- le remplacement et la suppression nettoient le fichier via `IllustrationFileSubscriber` après `postFlush` ; les cascades de campagne/scène suppriment les illustrations, la suppression d'un PNJ met seulement `npc_id` à `null` ;
- les vignettes du frontend sont chargées avec `fetch` authentifié puis une URL d'objet : une balise `<img>` directe n'enverrait pas l'en-tête `Authorization` et recevrait un `401`.

### 4.7 `Quest` (table `quests`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | `''` |
| `description` | text | `description` | `''` |
| `status` | string(20) | `status` | `open` |
| `reward` | string(180) | `reward` | `''` |
| `notes` | text | `notes` | `''` |

Statuts utilisés : `open`, `active`, `done`, `failed`.

### 4.8 `Note` (table `session_notes`)

| Champ | Type | Sérialisation | Défaut |
| --- | --- | --- | --- |
| `title` | string(180) | `title` | `''` |
| `content` | text | `content` | `''` |
| `sessionDate` | string(20) | `session_date` | `''` |

### 4.9 `system_data` Donjons & Chatons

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

### 4.10 `system_data` Cyberpunk RED

Structure validée par `CyberpunkSystem` :

| Clé | Type | Contrainte |
| --- | --- | --- |
| `int`, `ref`, `dex`, `tech`, `cool`, `will`, `luck`, `move`, `body`, `emp` | entier | 1 à 10 |
| `hp_current` | entier | 0 à `10 + 5 × ceil(body / 2)` |
| `humanity_current` | entier | 0 à `emp × 10` |
| `armor` | entier | 0 à 20 (SP) |
| `eurobucks`, `improvement_points` | entier | ≥ 0 |
| `role` | chaîne | l'un des 10 rôles du jeu (Solo, Netrunner, Technicien, Medtech, Média, Agent de la loi, Cadre, Fixer, Nomade, Rockerboy) |
| `role_ability_notes` | chaîne | notes et améliorations de la capacité de rôle |
| `skills` | liste | `{ name (23 compétences), level (0-10), notes }` |
| `weapons` | liste | `{ name (obligatoire), damage, range, notes }` |
| `cyberware` | liste | `{ name (obligatoire), humanity_cost (≥ 0), notes }` |

Règles du système :

- un jet de compétence vaut **d10 + caractéristique + niveau de compétence** comparé à une difficulté (DV) ;
- un **10** est un critique explosif : chaque d10 supplémentaire obtenu sur 10 est relancé et ajouté ;
- un **1** est un échec critique : un second d10 est soustrait du résultat ;
- les points de vie maximaux valent `10 + 5 × ceil(body / 2)` et l'humanité maximale `emp × 10` ; le cyberware réduit l'humanité ;
- la vue agrégée expose la **capacité de rôle** (`role_ability`, source = rôle) et le **cyberware** (`cyberware`, avec `humanity_cost`).

### 4.11 `User` (table `users`)

| Champ | Type | Sérialisation | Rôle |
| --- | --- | --- | --- |
| `email` | string(180), unique | `email` | identifiant de connexion |
| `password` | string(255) | jamais sérialisé | hash du mot de passe |
| `displayName` | string(120) | `display_name` | nom affiché |
| `roles` | JSON | `roles` | rôles techniques globaux (`ROLE_USER`, futurs `ROLE_ADMIN`) |
| `emailVerifiedAt` | datetime nullable | `email_verified_at` | date de vérification de l'adresse email (`null` = non vérifiée) |
| `emailVerificationTokenHash` | string(64) nullable | jamais sérialisé | empreinte SHA-256 du jeton de vérification en cours |
| `emailVerificationExpiresAt` | datetime nullable | jamais sérialisé | expiration du jeton de vérification (24 h) |
| `twoFactorSecret` | string(255) nullable | jamais sérialisé | secret TOTP chiffré (AES-256-GCM) ; `null` = 2FA inactive |
| `twoFactorEnabledAt` | datetime nullable | `two_factor_configured_at` | date d'activation de la 2FA |
| `createdAt`, `updatedAt` | datetime | `created_at`, `updated_at` | audit |

Règles :

- email unique et normalisé en minuscules ;
- mot de passe haché avec `PasswordHasher` Symfony, jamais renvoyé par l'API ;
- l'inscription est libre ; un utilisateur devient MJ en créant une campagne et PJ en acceptant une invitation ;
- la connexion est refusée (`403`) tant que `emailVerifiedAt` est nul ; la vérification marque l'adresse et efface le jeton ;
- le secret TOTP n'est jamais exposé par l'API ; seul l'état `two_factor_enabled` et la date de configuration le sont ;
- l'activation, la désactivation, la régénération des codes de secours et la réinitialisation du mot de passe révoquent toutes les sessions ouvertes et envoient un email de sécurité ;
- les rôles métier ne sont pas stockés sur `User` : ils dépendent de la campagne.

### 4.12 `CampaignMembership` (table `campaign_memberships`)

| Champ | Type | Sérialisation | Rôle |
| --- | --- | --- | --- |
| `campaign` | ManyToOne `Campaign` | `campaign` | campagne |
| `user` | ManyToOne `User` | `user` | membre |
| `role` | string(20) | `role` | `gm` ou `player` |
| `joinedAt` | datetime | `joined_at` | date d'arrivée |

Contraintes et règles :

- `UNIQUE(campaign_id, user_id)` ;
- le propriétaire reçoit automatiquement une membership `gm` ;
- une invitation acceptée crée une membership `player` ;
- le propriétaire peut promouvoir un membre en `gm` (co-MJ) ou le rétrograder en `player` ; son propre rôle est immuable (`422`) ;
- le propriétaire peut retirer un membre (`DELETE`) ; le retrait libère ses fiches (`player = null`) et annule les propositions qui lui étaient destinées (`proposed_to = null`) sans supprimer les fiches ;
- le propriétaire ne peut pas être retiré de sa campagne (`422`) ;
- l'acceptation est idempotente si l'utilisateur est déjà membre ;
- une membership est supprimée avec la campagne ou le compte.

### 4.13 `CampaignInvitation` (table `campaign_invitations`)

| Champ | Type | Sérialisation | Rôle |
| --- | --- | --- | --- |
| `campaign` | ManyToOne `Campaign` | `campaign` | campagne invitée |
| `token` | string(64), unique | `token` | token URL-safe non devinable |
| `createdBy` | ManyToOne `User` | `created_by` | MJ émetteur |
| `maxUses` | integer nullable | `max_uses` | `1` = usage unique, `null` = réutilisable |
| `usedCount` | integer | `used_count` | nombre d'acceptations |
| `expiresAt` | datetime | `expires_at` | expiration, 7 jours par défaut |
| `revokedAt` | datetime nullable | `revoked_at` | révocation |
| `createdAt` | datetime | `created_at` | création |

Règles :

- une invitation expirée, révoquée ou épuisée est refusée ;
- le MJ peut lister et révoquer les invitations de ses campagnes ;
- l'URL d'invitation est `{APP_URL}/#/invite/{token}` ;
- l'aperçu public ne révèle que le titre, le système et le nom du MJ, jamais les données de campagne.

### 4.14 `RefreshToken` (table `refresh_tokens`)

| Champ | Type | Rôle |
| --- | --- | --- |
| `user` | ManyToOne `User` | propriétaire de la session |
| `tokenHash` | string(64), unique | empreinte SHA-256 du jeton opaque |
| `expiresAt` | datetime | expiration (30 jours) |
| `revokedAt` | datetime nullable | révocation (logout ou rotation) |
| `createdAt`, `updatedAt` | datetime | audit |

Règles :

- le jeton opaque (32 octets aléatoires, 64 caractères hexadécimaux) n'est jamais stocké en clair ;
- l'access token porte `sid` = identifiant de la ligne ; une session révoquée ou expirée invalide immédiatement les access tokens associés ;
- chaque `POST /api/auth/refresh` révoque l'ancien jeton et en crée un nouveau (rotation) ;
- les jetons expirés ou révoqués depuis plus de 7 jours sont purgés à l'émission d'un nouveau jeton pour l'utilisateur ;
- `revokeAllForUser` révoque toutes les sessions actives lors d'une réinitialisation de mot de passe.

### 4.15 `PasswordResetToken` (table `password_reset_tokens`)

| Champ | Type | Rôle |
| --- | --- | --- |
| `user` | ManyToOne `User`, cascade | propriétaire du jeton |
| `tokenHash` | string(64), unique | empreinte SHA-256 du jeton opaque |
| `expiresAt` | datetime | expiration (1 heure) |
| `usedAt` | datetime nullable | consommation du jeton (usage unique) |
| `createdAt`, `updatedAt` | datetime | audit |

Règles :

- le jeton en clair (32 octets, 64 caractères hexadécimaux) est envoyé par email et jamais stocké ;
- chaque nouvelle demande invalide les jetons encore actifs de l'utilisateur ;
- un jeton expiré ou déjà utilisé est refusé (`400`) ;
- la consommation réussie révoque toutes les sessions de l'utilisateur avant d'en ouvrir une nouvelle.

### 4.16 `TwoFactorRecoveryCode` (table `two_factor_recovery_codes`)

| Champ | Type | Rôle |
| --- | --- | --- |
| `user` | ManyToOne `User` | propriétaire des codes |
| `codeHash` | string(64) | empreinte SHA-256 du code en clair |
| `usedAt` | datetime nullable | consommation du code (usage unique) |
| `createdAt`, `updatedAt` | datetime | audit |

Règles :

- dix codes `XXXX-XXXX-XXXX` (alphabet hexadécimal) sont générés à l'activation ou à la régénération ;
- seul le hash est persisté ; les codes en clair ne sont renvoyés qu'une seule fois, dans la réponse qui les génère ;
- une régénération révoque tous les codes précédents ;
- la consommation est atomique (mise à jour conditionnelle sur `usedAt IS NULL`) pour empêcher le rejeu simultané.

## 5. API HTTP

### 5.1 Conventions

- Préfixe : `/api`.
- Format de lecture : **JSON-LD** (`Accept: application/ld+json`) pour les ressources API Platform ; **JSON standard** pour les endpoints personnalisés.
- Format d'écriture : `application/ld+json` pour `POST`, `application/merge-patch+json` pour `PATCH`.
- Authentification : `Authorization: Bearer <jwt>` sur toutes les routes protégées.
- Absence ou invalidité du token : `401`. Token valide mais accès interdit à la ressource : `403`.
- Pagination désactivée : les collections renvoient tous les éléments accessibles à l'utilisateur dans `member`.
- Les dates sont sérialisées au format ISO 8601.
- Les erreurs utilisent le format Problem Details d'API Platform (`detail`, `title`, `violations`).
- Les relations s'écrivent sous forme d'IRI : `"campaign": "/api/campaigns/1"`.

Routes publiques : `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout` et `GET /api/invitations/{token}`. Toutes les autres routes exigent un access token valide (15 min, renouvelable via le refresh token).

Exemple de lecture authentifiée :

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"mj@exemple.test","password":"motdepasse"}' | jq -r '.token')

curl -H 'Accept: application/ld+json' \
  -H "Authorization: Bearer $TOKEN" \
  'http://127.0.0.1:8000/api/characters?campaignId=1'
```

### 5.2 Ressources API Platform

Chaque ressource expose `GetCollection`, `Post`, `Get`, `Patch`, `Delete`, avec des règles d'accès différentes selon le rôle.

| Ressource | Collection | Filtre | Accès |
| --- | --- | --- | --- |
| Campaign | `/api/campaigns` | selon owner/membership | MJ propriétaire et co-MJ : leurs campagnes ; PJ : lecture des campagnes rejointes |
| Character | `/api/characters` | `?campaignId={id}` + scope utilisateur | MJ/co-MJ : tous ceux de leurs campagnes ; PJ : ses fiches et propositions |
| Npc | `/api/npcs` | `?campaignId={id}` | MJ propriétaire ou co-MJ |
| Scene | `/api/scenes` | `?campaignId={id}` | MJ propriétaire ou co-MJ |
| Quest | `/api/quests` | `?campaignId={id}` | MJ propriétaire ou co-MJ |
| Note | `/api/notes` | `?campaignId={id}` | MJ propriétaire ou co-MJ |

Ordres par défaut :

- campagnes : `title ASC` ;
- personnages, PNJ : `name ASC` ;
- scènes : `order_index ASC`, puis `id ASC` ;
- quêtes, notes : `id ASC` (les notes du tableau de bord sont triées par `session_date DESC`).

Règles d'écriture :

- `Campaign` : création par tout utilisateur authentifié (il devient owner) ; modification par le propriétaire ou un co-MJ ; suppression par le propriétaire uniquement.
- `Character` : création par le MJ/co-MJ ou par un PJ pour lui-même ; modification par le MJ/co-MJ ou par le `player` ; suppression par le MJ/co-MJ. L'interface réserve l'édition des sections au MJ/co-MJ ; le PJ ne dispose que de l'édition de `player_notes`.
- `Npc`, `Scene`, `Quest`, `Note` : MJ propriétaire ou co-MJ.
- `Npc` (attributs de combat) : `max_hp`, `current_hp` et `armor_class` sont des entiers positifs ou nuls ; une valeur négative renvoie `422` sur le champ concerné. `initiative_bonus` est un entier signé. Si les deux PV sont renseignés, `current_hp` ne peut pas dépasser `max_hp` (`422` sur `current_hp`). `abilities`, `resistances`, `immunities` et `system_data` s'écrivent en JSON et sont nettoyées/validées côté entité et par le rulepack. Comme pour toute propriété `null`, API Platform omet `max_hp`, `current_hp`, `armor_class` et `initiative_bonus` de la réponse lorsqu'ils valent `null`.
- `Scene::$npcs` : la relation s'écrit sous la clé `npcs`, avec une liste d'IRI JSON-LD (`"npcs": ["/api/npcs/5", "/api/npcs/7"]`), comme toute relation API Platform. Un tableau vide (`"npcs": []`) retire toutes les assignations ; l'omettre laisse la relation inchangée. Si un PNJ référencé appartient à une autre campagne, la requête est rejetée en `422` avec une violation sur la propriété `npcs` (`Le PNJ « … » n'appartient pas à la même campagne que la scène.`).
- Les changements de `player` ou de `proposedTo` sont réservés au MJ/co-MJ (ou via les endpoints d'acceptation/refus et d'assignation pour les cas prévus).

### 5.3 Filtre campagne et portée utilisateur

`CampaignFilterExtension` s'applique à toute entité implémentant `CampaignScopedInterface`. Si le paramètre `campaignId` est un entier valide, la requête ajoute :

```sql
IDENTITY(root.campaign) = :campaignId
```

Le filtre est combiné à un scope utilisateur :

- un MJ propriétaire ou un co-MJ voit les campagnes où il possède une `CampaignMembership` avec le rôle `gm` ;
- un PJ ne voit que les campagnes où il possède une `CampaignMembership` avec le rôle `player` ;
- pour `Character`, le PJ est en plus restreint à `player = utilisateur` ou `proposed_to = utilisateur` ;
- sans `campaignId`, la collection reste limitée à ce périmètre ;
- une requête sur une campagne inaccessible renvoie `403` (ou une collection vide selon l'opération de collection), jamais les données d'une autre campagne.

### 5.4 Endpoints personnalisés

Sauf mention contraire, toutes les routes de cette section exigent un access token valide. Seules `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/2fa/verify` et `GET /api/invitations/{token}` sont publiques.

#### `POST /api/auth/register`

Corps :

```json
{ "email": "pj@exemple.test", "password": "motdepasse", "display_name": "Camille" }
```

Crée un compte (`ROLE_USER`) non vérifié, hache le mot de passe, écrit un email de vérification dans `var/mail/` et retourne `201` **sans session** :

```json
{
  "user": { "id": 3, "email": "pj@exemple.test", "display_name": "Camille", "email_verified": false, "campaigns": [] },
  "email_verified": false,
  "verification_required": true,
  "message": "Un email de vérification a été envoyé. Consultez votre boîte pour activer votre compte."
}
```

Un email déjà utilisé renvoie `409` (ou `422` avec violation sur `email`). Un mot de passe trop court renvoie `422`. Au-delà de 10 inscriptions par heure et par IP, la réponse est `429` avec `Retry-After`.

#### `POST /api/auth/verify-email`

Corps : `{ "token": "<jeton reçu par email>" }`. Valide le jeton (24 h, usage unique), marque l'adresse comme vérifiée, retourne `token` + `user` (`email_verified: true`) et pose le cookie `gma_refresh` : la connexion est immédiate. Un jeton inconnu, expiré ou déjà consommé renvoie `400`.

#### `POST /api/auth/resend-verification`

Corps : `{ "email": "..." }`. Émet un nouveau lien pour un compte existant non vérifié. La réponse est toujours `202 { "ok": true, "message": "..." }`, qu'un compte corresponde ou non (pas d'énumération). Limitée à 5 demandes par IP et par email toutes les 15 minutes.

#### `POST /api/auth/forgot-password`

Corps : `{ "email": "..." }`. Émet un jeton de réinitialisation (1 heure, usage unique) et envoie le lien `#/reset-password/{token}`. La réponse est toujours `202 { "ok": true, "message": "..." }` pour ne pas révéler l'existence du compte. Limitée à 5 demandes par IP et par email toutes les 15 minutes.

#### `POST /api/auth/reset-password`

Corps : `{ "token": "<jeton reçu par email>", "password": "nouveaupass" }`. Consomme le jeton, remplace le mot de passe, révoque **toutes** les sessions de l'utilisateur puis retourne une nouvelle paire de jetons (auto-login). Un jeton inconnu, expiré ou déjà utilisé renvoie `400` ; un mot de passe trop court `422` ; au-delà de 5 tentatives par IP et par 15 minutes, `429`.

#### `POST /api/auth/login`

Corps :

```json
{ "email": "mj@exemple.test", "password": "motdepasse" }
```

Réponse de session : `token`, `expires_in`, `refresh_expires_in`, `user` ; le refresh token n'apparaît jamais dans le corps, seulement dans le cookie `gma_refresh`. Si la 2FA est active, la réponse est `200 { "two_factor_required": true, "code": "two_factor_required", "challenge_token": "...", "expires_in": 300, "email": "..." }` : aucun token ni cookie n'est émis avant validation du second facteur. Des identifiants invalides renvoient `401` avec un message générique, sans révéler si l'email existe. Un compte non vérifié renvoie `403 { "code": "email_not_verified", "email": "..." }`. Le compteur d'échecs est remis à zéro après une connexion réussie ; au-delà de 5 échecs pour un couple IP + email (ou 20 pour une IP) en 5 minutes, la réponse est `429` avec `Retry-After`.

#### `POST /api/auth/refresh`

Le refresh token est lu dans le cookie `gma_refresh` (un corps `{ "refresh_token": "..." }` reste accepté pour les anciens clients). Valide le jeton, le révoque et en émet un nouveau (rotation), puis retourne `token`, `user`, `expires_in`/`refresh_expires_in` et remplace le cookie. Un jeton inconnu, expiré ou déjà tourné renvoie `401` et efface le cookie. Un `Origin` d'un autre hôte est refusé (`403`) sur tous les endpoints d'authentification qui posent ou consomment le cookie. Les access tokens rattachés à l'ancienne session (`sid`) sont immédiatement refusés.

#### `POST /api/auth/logout`

Révoque la session portée par l'access token (`sid`) et le refresh token du cookie `gma_refresh` (ou du corps pour les anciens clients). Réponse `{ "ok": true }` avec effacement du cookie ; l'appel est idempotent et n'échoue pas sans jeton. Un `Origin` hostile est refusé (`403`). Après révocation, l'access token et le refresh token de la session renvoient `401`.

#### Double authentification (TOTP)

| Méthode | Route | Corps | Réponse |
| --- | --- | --- | --- |
| POST | `/api/auth/2fa/enable` | `{}` | `challenge_token`, `secret` (Base32), `otpauth_url`, `expires_in`. Le secret provisionnel est chiffré dans le challenge et n'est affiché qu'ici. |
| POST | `/api/auth/2fa/confirm` | `challenge_token`, `code` | Active la 2FA, révoque les sessions, renvoie une nouvelle paire et les 10 codes de secours en clair (une seule fois). |
| POST | `/api/auth/2fa/verify` | `challenge_token`, `code` (TOTP ou code de secours) | Échange le challenge de connexion contre une session (`token` + cookie). Public. |
| POST | `/api/auth/2fa/disable` | `password`, `code` | Désactive la 2FA et renouvelle la session. |
| POST | `/api/auth/2fa/recovery-codes` | `password`, `code` | Régénère 10 codes de secours (`recovery_codes`, `count`, `message`) ; la session courante reste valide. |

Un challenge invalide, expiré ou déjà consommé renvoie `400 { "code": "invalid_challenge" }` ; un mauvais code `400 { "code": "invalid_2fa_code" }` ; des identifiants de protection invalides `400 { "code": "invalid_2fa_credentials" }`. Au-delà de 5 essais par utilisateur (ou 20 par IP) en 5 minutes sur `/verify`, la réponse est `429` avec `Retry-After`. L'activation, la désactivation et la régénération envoient un email de sécurité contenant un lien `reset-password`.

#### `GET /api/me`

Retourne l'utilisateur connecté et ses appartenances :

```json
{
  "id": 1,
  "email": "mj@exemple.test",
  "display_name": "Maître de jeu",
  "two_factor_enabled": false,
  "two_factor_configured_at": null,
  "campaigns": [
    { "id": 1, "title": "Les Ombres de Valmore", "role": "gm", "owner": true },
    { "id": 2, "title": "Sur les toits de Ronceval", "role": "player", "owner": false }
  ]
}
```

`campaigns[].role` vaut `gm` pour le propriétaire et les co-MJ, `player` pour les campagnes rejointes. `campaigns[].owner` distingue le propriétaire (`true`) d'un co-MJ (`false`). Un utilisateur peut cumuler les rôles sur des campagnes différentes.

Budget de réponse (T-PROD-11) : p95 <= 150 ms et taux d'erreur <= 1 % avec 10 requêtes concurrentes sur 30 s, sur une instance prod-like avec jeu de données de référence. Mesure via `npm run test:load -- --endpoint=me`.

#### `GET /api/game-systems`

Catalogue des systèmes, le système par défaut (`dnd5e`) en premier. Chaque entrée contient `id`, `label`, `short_label`, `description`, `icon`, `ability_kinds`, `character_defaults`, `character_schema` et, pour D&C et Cyberpunk RED, `meta` (qualités, talents, enfances, voies ; caractéristiques, rôles, compétences).

#### `GET /api/game-systems/{id}`

Détail d'un système (`dnd5e`, `cats` ou `cyberpunk`). Un identifiant inconnu renvoie `404`.

#### `GET /api/health`

Route publique. Réponse :

```json
{ "ok": true, "time": "2026-11-04T12:00:00+00:00" }
```

Ce healthcheck indique seulement que PHP répond ; il ne teste pas la base. En production, `bin/smoke-prod` vérifie aussi le proxy, la coquille/les assets frontend et le refus `401` des routes protégées appelées anonymement. Toute réponse `5xx` ou `429` émet une entrée immédiate sur le canal Monolog `alert` (`status`, `signature`, `ip`, `user_agent`, `window_seconds`), dédupliquée 60 secondes par signature, sans corps ni jeton journalisé. Les logs sont en JSON sur stderr avec rotation Docker `json-file` (`10m` × `5`). Voir `docs/runbook-prod.md`.

#### `GET /api/campaigns/{id}/overview`

Réservé au MJ propriétaire ou à un co-MJ (`403` sinon). Réponse :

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

Budget de réponse (T-PROD-11) : p95 <= 300 ms et taux d'erreur <= 1 % avec 10 requêtes concurrentes sur 30 s, sur une instance prod-like avec jeu de données de référence. Les index composites `(campaign_id, …)` créés par la migration `Version20261122183000` couvrent les tris de cette route. Mesure via `npm run test:load -- --endpoint=overview`.

#### `GET /api/campaigns/{id}/full`

Réservé au MJ propriétaire ou à un co-MJ. Export complet :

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

Réservé au MJ propriétaire ou à un co-MJ. Renvoie un tableau agrégé des capacités et sorts de tous les personnages de la campagne. Les types dépendent du système (`ability_kinds`) : `feature`/`spell` pour D&D 5e, `talent`/`spell` pour Donjons & Chatons, `role_ability`/`cyberware` pour Cyberpunk RED. Chaque entrée contient les informations de la capacité ou du sort, plus `character_id`, `character_name`, `character_color` et `level`. Les capacités et sorts D&D portent `used` ; pour D&C, les entrées de type `talent` portent `source`, et les sorts portent `voie`, `quality`, `difficulty` et `used`. Pour Cyberpunk RED, les capacités de rôle portent `source` (le rôle) et le cyberware porte `humanity_cost`.

#### `POST /api/scenes/reorder`

Réservé au MJ propriétaire ou à un co-MJ. Corps :

```json
{ "order": [3, 1, 2] }
```

Chaque identifiant reçoit `order_index` selon sa position dans le tableau. Les campagnes concernées voient leur `updated_at` rafraîchi. Réponse : `{ "ok": true }`. Un corps invalide renvoie `400`.

#### Illustrations de scène

Ces routes sont définies par contrôleur dédié, et non par API Platform : `CampaignFilterExtension` refuserait sinon les collections `?campaignId=` aux PJ. Le listing et le fichier exigent `CAMPAIGN_VIEW`, toutes les mutations exigent `CAMPAIGN_EDIT`.

| Méthode | Route | Corps / réponse | Accès |
| --- | --- | --- | --- |
| `GET` | `/api/scenes/{sceneId}/illustrations` | liste JSON-LD des illustrations de la scène | MJ, co-MJ ou PJ de la campagne |
| `POST` | `/api/scenes/{sceneId}/illustrations` | multipart `file`, `type`, `caption`, `npc_id` ; `201` | MJ ou co-MJ |
| `GET` | `/api/illustrations/{id}/file` | octets de l'image, `Content-Disposition: inline`, `Cache-Control: private` | lecteur de la campagne |
| `PATCH` | `/api/illustrations/{id}` | `type`, `caption`, `npc_id` (merge-patch JSON) | MJ ou co-MJ |
| `POST` | `/api/illustrations/{id}/file` | multipart `file` pour remplacer l'image | MJ ou co-MJ |
| `DELETE` | `/api/illustrations/{id}` | `204`, fichier supprimé après flush | MJ ou co-MJ |

Un fichier absent, invalide, trop volumineux ou trop grand renvoie `400` ; un type inconnu `400` ; un PNJ d'une autre campagne ou une violation du modèle `422` ; une scène/illustration introuvable `404`. Le nom de stockage n'est jamais renvoyé : le navigateur affiche les vignettes via un `fetch` authentifié transformé en URL d'objet.

#### Membres de campagne

| Méthode | Route | Accès |
| --- | --- | --- |
| `GET` | `/api/campaigns/{id}/members` | MJ propriétaire ou co-MJ |
| `PATCH` | `/api/campaigns/{id}/members/{userId}` | MJ propriétaire |
| `DELETE` | `/api/campaigns/{id}/members/{userId}` | MJ propriétaire |

La liste retourne un tableau de membres :

```json
[
  { "id": 1, "display_name": "Maître de jeu", "email": "mj@exemple.test", "role": "gm", "is_owner": true },
  { "id": 2, "display_name": "Camille", "email": "pj@exemple.test", "role": "player", "is_owner": false }
]
```

Le propriétaire figure toujours en tête avec `is_owner: true`, même si sa membership manque. Un co-MJ consulte la liste mais reçoit `403` sur `PATCH` et `DELETE`.

`PATCH` attend `{ "role": "gm" }` ou `{ "role": "player" }`. Un rôle inconnu renvoie `422`. Le rôle du propriétaire est immuable (`422`), de même que son retrait. `DELETE` retire la membership (`204`), libère ses fiches (`player = null`) et annule les propositions qui lui étaient destinées (`proposed_to = null`) sans supprimer les fiches.

#### Invitations de campagne

| Méthode | Route | Accès |
| --- | --- | --- |
| `POST` | `/api/campaigns/{id}/invitations` | MJ propriétaire ou co-MJ |
| `GET` | `/api/campaigns/{id}/invitations` | MJ propriétaire ou co-MJ |
| `DELETE` | `/api/campaigns/{id}/invitations/{invitationId}` | MJ propriétaire ou co-MJ |
| `GET` | `/api/invitations/{token}` | public |
| `POST` | `/api/invitations/{token}/accept` | authentifié |

Création :

```json
{ "max_uses": 1, "expires_in_days": 7 }
```

`max_uses` vaut `1` (usage unique) ou `null` (lien réutilisable). `expires_in_days` vaut `7` par défaut. Réponse :

```json
{
  "id": 12,
  "token": "e8f4…",
  "url": "http://127.0.0.1:8000/#/invite/e8f4…",
  "max_uses": 1,
  "used_count": 0,
  "expires_at": "2026-11-13T12:00:00+00:00",
  "revoked_at": null,
  "created_at": "2026-11-06T12:00:00+00:00"
}
```

Aperçu public (`GET /api/invitations/{token}`) :

```json
{
  "valid": true,
  "reason": null,
  "campaign": { "id": 2, "title": "Sur les toits de Ronceval", "system": "cats" },
  "gm": { "display_name": "Maître de jeu" },
  "expires_at": "2026-11-13T12:00:00+00:00"
}
```

L'aperçu ne révèle ni les PNJ, ni les notes, ni les personnages. Une invitation expirée, révoquée ou épuisée renvoie `valid: false` avec `reason` (`expired`, `revoked`, `exhausted`).

Acceptation : crée une `CampaignMembership` `player` si elle n'existe pas, incrémente `used_count` et retourne la campagne. L'opération est idempotente : un utilisateur déjà membre n'obtient pas de doublon. Une invitation invalide renvoie `410 Gone` (ou `403` selon l'implémentation) avec un message explicite.

#### Propositions et assignation de fiches

| Méthode | Route | Accès |
| --- | --- | --- |
| `POST` | `/api/characters/{id}/propose` | MJ propriétaire ou co-MJ |
| `POST` | `/api/characters/{id}/assign` | MJ propriétaire ou co-MJ |
| `POST` | `/api/characters/{id}/accept` | PJ destinataire (`proposedTo`) |
| `POST` | `/api/characters/{id}/refuse` | PJ destinataire (`proposedTo`) |

- `propose` associe `proposedTo` à un utilisateur membre de la campagne ; la fiche reste non attribuée (`player` inchangé ou `null`).
- `accept` assigne `player = proposedTo`, efface `proposedTo` et retourne la fiche.
- `refuse` efface `proposedTo` et laisse la fiche libre pour le MJ.
- Une fiche déjà attribuée ne peut pas être proposée sans que le MJ la libère au préalable.
- `assign` attribue immédiatement la fiche, sans acceptation du joueur : corps `{ "user_id": 2 }`, ou `{ "user_id": null }` pour la libérer. La cible doit être membre de la campagne (`422` sinon, `404` si le compte n'existe pas) et `user_id` est requis (`422`). L'assignation efface toute proposition en attente ; la libération efface `player` et `proposedTo`. La réponse contient `id`, `name`, `player_id`, `player_display_name` et `proposed_to_id`.

### 5.5 Données d'exemple et seed

`app:seed` charge **par défaut les quatre campagnes d'exemple**. Il lit `data/seed.json`, `data/seed-cats.json`, `data/seed-cats-box.json` et `data/seed-cyberpunk.json`, puis crée :

- une campagne D&D 5e : « Les Ombres de Valmore » (`system: "dnd5e"`) ;
- 4 personnages : Elara, Thorin, Lyra, Kael ;
- 5 PNJ, 6 scènes, 4 quêtes et 2 notes de session ;
- les scènes peuvent assigner des PNJ via leur clé `npcs` (liste de noms de PNJ de la même campagne), ce qui alimente la table de jointure `scenes_npcs` ;
- les PNJ peuvent porter des attributs de combat optionnels (`max_hp`, `current_hp`, `abilities`, `resistances`, `immunities`) et une fiche système partielle (`system_data`, `armor_class`, `initiative_bonus`) ; certains profils restent volontairement sans PV ni fiche ;
- une campagne Donjons & Chatons : « Sur les toits de Ronceval » (`system: "cats"`) ;
- 3 chatons avec leurs qualités, cœurs, amitié, talents, sorts et objets ;
- 3 PNJ, 4 scènes, 3 quêtes et 2 notes ;
- une campagne Donjons & Chatons : « La Boîte de découverte » (`system: "cats"`), inspirée de la boîte d'initiation officielle ;
- les 5 prétirés Étincelle, Bobine, Carmélia Bellefleur, Flèche et Fromage, avec leurs qualités, dons, grimoires et objets ;
- 8 PNJ, 11 scènes, 7 quêtes et 2 notes ;
- une campagne Cyberpunk RED : « Nuit rouge à Night City » (`system: "cyberpunk"`), dans le secteur de Watson ;
- 3 personnages (Vex « V » Nakamura, Solo ; Iris Chen, Netrunner ; Dante Ortiz, Medtech) avec caractéristiques, PV, humanité, armure, compétences, armes et cyberware ;
- 3 PNJ, 3 scènes, 2 quêtes et 1 note de session.

Comptes de démonstration :

| Compte | Mot de passe | Rôle |
| --- | --- | --- |
| `mj@exemple.test` | `motdepasse` | propriétaire (`gm`) des quatre campagnes |
| `pj@exemple.test` | `motdepasse` | `player` dans les quatre campagnes, rattaché à un personnage de chacune |

- Les quatre campagnes ont `owner = mj@exemple.test` et une membership `gm` correspondante.
- `pj@exemple.test` reçoit une membership `player` dans chaque campagne et devient `player` d'un personnage de chaque campagne (Elara pour D&D 5e, Moustache de Ronceval pour la campagne D&C libre, Étincelle pour la boîte de découverte, Vex « V » Nakamura pour Cyberpunk RED).
- Les autres personnages restent sans `player`, pour tester les propositions de fiches et les invitations.
- Les comptes sont créés uniquement s'ils n'existent pas déjà ; `--force` recharge les campagnes mais ne supprime pas les comptes.

Options :

- `--dnd` : charge uniquement l'exemple D&D 5e ;
- `--cats` : charge les deux campagnes Donjons & Chatons ;
- `--cats-box` : charge uniquement la boîte de découverte Donjons & Chatons ;
- `--cyberpunk` : charge uniquement la campagne Cyberpunk RED ;
- `--force` : supprime d'abord toutes les campagnes (et, par cascade, leurs données liées, adhésions et invitations), vide la table de jointure `scenes_npcs`, remet les séquences SQLite à zéro, puis recharge la sélection.

`--dnd`, `--cats`, `--cats-box` et `--cyberpunk` sont incompatibles entre elles. Sans `--force`, chaque campagne est ajoutée uniquement si son titre n'existe pas déjà ; les campagnes absentes de la sélection sont conservées.

Le fichier `seed-cats-box.json` peut définir `assigned_character` pour choisir le prétiré rattaché au compte PJ de démonstration ; `seed-cyberpunk.json` accepte la même clé. À défaut, le seed utilise les noms historiques (`Elara Vent-d'Argent` pour D&D 5e, `Moustache de Ronceval` pour D&C).

## 6. Frontend

### 6.1 Routage et espaces par rôle

Routage par hash :

| Fragment | Vue | Accès |
| --- | --- | --- |
| `#/login` | Connexion | public |
| `#/register` | Inscription | public |
| `#/verify-email/{token}` | Vérification d'email et connexion | public |
| `#/forgot-password` | Demande de réinitialisation | public |
| `#/reset-password/{token}` | Choix d'un nouveau mot de passe | public |
| `#/invite/{token}` | Aperçu et acceptation d'invitation | public (aperçu) / authentifié (acceptation) |
| `#/campaigns` | Liste des campagnes de l'utilisateur | authentifié |
| `#/2fa` | Activation, codes de secours et désactivation de la 2FA | authentifié |
| `#/dashboard` | Tableau de bord de la campagne | MJ ou co-MJ |
| `#/characters` | Personnages (MJ) ou mes fiches (PJ) | authentifié |
| `#/characters/{id}` | Fiche personnage | MJ, co-MJ ou PJ propriétaire/destinataire |
| `#/abilities` | Capacités (sorts, talents, cyberware) | MJ ou co-MJ |
| `#/adventure` | Aventure (trame, PNJ, quêtes, journal) | MJ ou co-MJ |
| `#/tools` | Outils du MJ | MJ ou co-MJ |

Sans token valide, toute route autre que `#/login`, `#/register`, `#/verify-email/{token}`, `#/forgot-password`, `#/reset-password/{token}` et `#/invite/{token}` redirige vers `#/login`. Sans campagne sélectionnée, `#/campaigns` sert d'écran d'accueil.

**Compte** : l'inscription affiche un écran « Vérifiez votre boîte mail » avec un bouton de renvoi ; une connexion sur un compte non vérifié (`403`) propose le même renvoi. Le lien de vérification ouvre une session. `#/forgot-password` affiche une confirmation identique que le compte existe ou non, et `#/reset-password/{token}` connecte l'utilisateur après validation. Si le compte a la 2FA active, `POST /api/auth/login` renvoie un challenge : l'écran de connexion bascule alors sur un formulaire de code TOTP/code de secours, sans stocker le challenge hors mémoire.

**Double authentification** : l'icône 🔐 de la barre de compte ouvre `#/2fa`. L'activation génère un QR code via `qrcode`, affiche le secret manuel une seule fois, puis demande un code de l'application avant d'enregistrer l'état et de révéler les 10 codes de secours (une seule fois également). La désactivation et la régénération exigent le mot de passe et un code 2FA. Un lien « Ce n'est pas moi : changer mon mot de passe » renvoie vers `#/reset-password`.

**Liste des campagnes** : deux sections si l'utilisateur cumule les rôles :

- « Mes campagnes de MJ » : chaque ligne ouvre le tableau de bord (`#/dashboard`) ;
- « Campagnes où je joue » : chaque ligne ouvre les fiches du joueur (`#/characters` ou `#/characters/{id}`).

Chaque carte de campagne de MJ porte un badge « MJ propriétaire » ou « Co-MJ ». Un clic sur une campagne MJ sélectionne la campagne et affiche le tableau de bord actuel. Un clic sur une campagne PJ sélectionne la campagne et affiche directement la fiche unique du joueur, ou la liste de ses fiches s'il en possède plusieurs.

**Assistant de création de campagne (MJ)** : bouton « Nouvelle campagne » sur `#/campaigns`, en deux étapes obligatoires :

1. choix du système de jeu (`dnd5e`, `cats` ou `cyberpunk`) ;
2. détails de la campagne (titre, description, cadre, niveau, statut).

La campagne créée appartient à l'utilisateur (`owner`) et s'ouvre sur son tableau de bord.

**Suppression MJ** : action disponible sur chaque campagne possédée, avec confirmation explicite rappelant le titre et le statut. La suppression est autorisée même si la campagne est `active`.

**Invitation MJ** : modale accessible depuis le tableau de bord. Le MJ choisit l'usage (`1` utilisation ou lien réutilisable), la durée (7 jours par défaut), puis obtient un QR code, un lien copiable, la date d'expiration et la liste des invitations actives avec révocation.

**Membres & fiches** : modale accessible depuis chaque carte de campagne de MJ (propriétaire ou co-MJ) par le bouton « 👥 Membres ». Elle liste les membres (nom, email, badge de rôle) et les fiches de la campagne (assignation courante, proposition en attente ou « Non assignée »).

- Le propriétaire peut changer le rôle d'un membre (joueur·se / co-MJ) et le retirer après confirmation ; son propre rôle n'est pas modifiable et il ne peut pas se retirer.
- Un co-MJ consulte la liste mais ne voit ni sélecteur de rôle ni bouton de retrait ; un rappel indique que seul le propriétaire gère les membres.
- Tout MJ/co-MJ peut assigner une fiche à un membre ou la libérer (« Non assignée »), et supprimer une fiche libre après confirmation. La suppression d'une fiche non assignée la retire définitivement de la campagne.

**Espace PJ** :

- aucune fiche : écran d'attente avec « Créer ma fiche » et, le cas échéant, les fiches proposées ;
- une fiche : ouverture directe ;
- plusieurs fiches : liste « Mes personnages » (personnage principal, familier, compagnon) ;
- fiche proposée : boutons « Accepter » et « Refuser » ;
- fiche en **lecture seule** : aucune section n'est éditable, à l'exception de « Notes du joueur » (`player_notes`), sans pouvoir changer la campagne, réassigner la fiche, modifier les notes du MJ ou la supprimer ;
- bouton « Utiliser » sur ses sorts et capacités (l'état « utilisé » est persisté) ; le bouton « Recharger » reste affiché une fois l'élément utilisé, mais il est désactivé et son clic ne déclenche aucune action ; seul le MJ peut recharger.

**Édition d'une fiche (MJ)** : la fiche existante s'édite **section par section, directement dans la page**. Chaque panneau éditable (Identité, Caractéristiques, Combat & vitalité, Jets de sauvegarde, Compétences, Attaques, Capacités & traits, Sorts, Équipement et Personnalité pour D&D 5e ; Identité, Qualités, Cœurs & amitié, Talents, Sorts de miagie, Objets importants et Personnalité pour D&C) expose un bouton crayon qui bascule uniquement ce panneau en mode édition, avec les boutons « Annuler » et « Enregistrer ». Une seule section peut être éditée à la fois ; l'enregistrement envoie uniquement les champs de cette section via `PATCH /api/characters/{id}` et rafraîchit le bandeau. Les cartes de la liste des personnages (MJ) exposent un crayon qui ouvre la fiche directement sur l'identité en édition. Le formulaire complet (popin) n'est plus utilisé que pour **créer** un personnage. Pour un PJ, aucun crayon ni éditeur de section n'est rendu : la fiche est en lecture seule, seules les actions de jeu (Utiliser, PV, cœurs, amitié, humanité) restent disponibles.

**Édition Cyberpunk RED** : la fiche ne s'édite pas par section. Le MJ ou co-MJ ouvre la **modale complète** `CyberpunkCharacterForm`, pilotée par `character_schema`, qui regroupe Identité, État, Caractéristiques, Compétences, Combat et Cyberware. Le PJ consulte la fiche en lecture seule (notes du MJ masquées) et peut ajuster directement ses PV et son humanité.

**Notes du MJ** : le MJ peut modifier ses notes directement depuis la fiche, sans ouvrir le formulaire complet. La section reste affichée même lorsque les notes sont vides, avec un bouton crayon pour les créer. L'édition se fait dans un champ multiligne avec les boutons « Annuler » et « Enregistrer » (raccourcis : `Échap` pour annuler, `Ctrl/⌘ + Entrée` pour enregistrer). Les notes restent invisibles et non modifiables pour les joueurs.

**Notes du joueur** : le PJ propriétaire dispose d'une section « Notes du joueur » éditable directement sur sa fiche, avec un champ multiligne et les boutons « Annuler » et « Enregistrer » (mêmes raccourcis). Le MJ voit cette section en lecture seule, mais ne peut pas la modifier. Elle est enregistrée dans `player_notes` ; ses contrôles d'édition sont masqués à l'impression, comme ceux des notes du MJ.

La navigation masque les entrées MJ (tableau de bord, aventure, outils) pour un PJ et n'affiche jamais une campagne où l'utilisateur n'a pas de rôle.

Le rendu dépend du système de la campagne :

- la barre latérale et les titres changent (Personnages/Chatons/Équipe, Capacités & sorts/Talents & miagie/Capacités & cyberware) ;
- `#/characters` rend `CharactersView` (D&D 5e), `CatsCharactersView` (D&C) ou `CyberpunkCharactersView` (Cyberpunk RED) côté MJ, et les vues PJ correspondantes côté joueur ;
- le tableau de bord affiche les PV, ou les cœurs et l'amitié, ou les PV / humanité / armure selon le système ;
- les outils proposent le lanceur de dés D&D, le jet de qualité 3D6 et/ou le jet de compétence Cyberpunk (d10) avec initiative adaptée.

### 6.2 État, session et persistance locale

- Access token : variable en mémoire dans `frontend/src/lib/api.js`, envoyée en `Authorization: Bearer` ; aucune copie dans `localStorage`.
- Refresh token : cookie `HttpOnly` `gma_refresh`, envoyé automatiquement sur `/api/auth/refresh` et `/api/auth/logout`. Sur `401`, le frontend appelle le refresh (une seule requête même en cas d'appels parallèles), puis rejoue la requête initiale.
- Utilisateur courant : chargé via `GET /api/me` au démarrage, conservé en mémoire (contexte React).
- Campagne sélectionnée : `localStorage["gamemaster.campaignId"]`, revalidée parmi les campagnes accessibles à l'utilisateur.
- État d'initiative : conservé par campagne dans le navigateur (`localStorage["gamemaster.initiative.{campaignId}"]`), y compris les PNJ ajoutés (`kind: "npc"`, `npcId`, nom, PV, `hpTracked`). Changer de campagne charge l'initiative de la campagne cible et ne propose que ses PNJ. Le MJ peut corriger un score (jets réalisés hors application) ; la correction est persistée dans le même état. Le jet d'un PNJ est un d20 nu par défaut, puis `initiative_bonus` (prioritaire), puis `system_data.dex` (D&D) ou `system_data.ref`/`dex` (Cyberpunk) ; le dé reste un d10 en Cyberpunk.
- Déconnexion : révocation serveur de la session, effacement du cookie par l'API, vidage du jeton en mémoire et de la campagne sélectionnée, retour à `#/login`.
- Réponse `401` : tentative de rafraîchissement via le cookie ; en cas d'échec, vidage du jeton en mémoire et redirection vers `#/login`. Réponse `403` : message d'accès refusé sans fuite de données ; le code `email_not_verified` affiche le bouton de renvoi de l'email de vérification.
- Vérification d'email : le jeton est consommé une seule fois (garde `useRef` contre la double exécution de `StrictMode`) ; la paire de jetons renvoyée est stockée puis l'utilisateur est redirigé vers `#/campaigns`.
- Réinitialisation : le jeton est lu dans le fragment, jamais persisté ; la paire renvoyée remplace l'ancienne session (les autres sessions ont été révoquées côté serveur).
- 2FA : le `challenge_token` de connexion, le secret provisionnel et les codes de secours ne vivent que dans l'état React du composant ; aucun n'est écrit dans `localStorage`/`sessionStorage`. Le client `api.js` expose `twoFactorEnable`, `twoFactorConfirm`, `twoFactorVerify` (sans Authorization ni refresh automatique), `twoFactorDisable` et `regenerateRecoveryCodes`.

### 6.3 Organisation React

- `frontend/src/App.jsx` : chargement de la session, des campagnes accessibles et du catalogue des systèmes, barre latérale, en-tête, sélection de campagne et routage. Le contexte expose `user`, `campaigns`, `systems`, `system`, `role`, `login`, `logout` et `refreshChrome`.
- `frontend/src/views/AuthView.jsx` : connexion et inscription (écran de vérification, renvoi, accès au mot de passe oublié, challenge 2FA à la connexion).
- `frontend/src/views/VerifyEmailView.jsx`, `ForgotPasswordView.jsx`, `ResetPasswordView.jsx` : parcours de compte (activation, demande et choix d'un nouveau mot de passe).
- `frontend/src/views/TwoFactorView.jsx` : gestion de la 2FA (QR code, secret manuel, confirmation, codes de secours, régénération, désactivation).
- `frontend/src/views/CampaignsView.jsx` : liste MJ/PJ, assistant de création et suppression.
- `frontend/src/views/InviteView.jsx` : aperçu public et acceptation d'invitation.
- `frontend/src/views/` : `DashboardView`, `CharactersView`, `AbilitiesView`, `AdventureView`, `ToolsView`, formulaires de création et éditeurs de sections (`CharacterSectionEditors.jsx`).
- `frontend/src/views/player/` : espace PJ (liste de fiches, fiche, création, propositions).
- `frontend/src/views/cats/` : `CatsCharactersView` (liste + fiche complète), `CatsCharacterForm` (création D&C pilotée par `character_schema`) et `CatsSectionEditors.jsx` (éditeurs de sections), avec variantes MJ/PJ.
- `frontend/src/views/cyberpunk/` : `CyberpunkCharactersView` (liste + fiche complète), `CyberpunkCharacterForm` (création et édition pilotées par `character_schema`).
- `frontend/src/systems/` : registre local (`index.js`), `dnd5e.js`, `cats.js` (qualités, talents, voies, enfances, `character_defaults`/`character_schema` et helpers de calcul des maximums) et `cyberpunk.js` (caractéristiques, rôles, compétences, schéma, valeurs par défaut et helpers).
- `frontend/src/components/` : modale, toasts, confirmation, formulaire de campagne, assistant système, modale d'invitation QR, modale « Membres & fiches » (`MembersModal.jsx`), barre de PV, état vide, `CharacterSchemaFields.jsx` (rendu générique des champs du schéma).
- `frontend/src/lib/api.js` : client HTTP JSON-LD authentifié.
- `frontend/src/lib/hash.js` : routage par fragment.
- `frontend/src/lib/labels.js` et `utils.js` : libellés métier et calculs D&D.
- `frontend/src/lib/dice.js` et `initiative.js` : helpers purs des jets (D&D, D&C, Cyberpunk) et de l'initiative (tri, tours, pondération PJ/PNJ, bonus PNJ issu de la fiche) ; `frontend/src/lib/__tests__/` contient leurs 24 tests `node:test`.
- `frontend/src/styles.css` : feuille de style de l'application, y compris les composants D&C et les écrans d'authentification.

Le build Vite produit `public/build/app.js` et `public/build/app.css`, chargés par `public/index.html`.

### 6.4 Client API (`frontend/src/lib/api.js`)

- Envoie `Accept: application/ld+json` sur toutes les requêtes.
- Ajoute `Authorization: Bearer <token>` dès qu'un token est présent.
- Expose `register()`, `login()`, `verifyEmail()`, `resendVerification()`, `forgotPassword()`, `resetPassword()`, `refresh()`, `me()`, `logout()` pour l'authentification.
- Enregistre l'access token en mémoire (`setSession`) et rafraîchit automatiquement sur `401` via le cookie HttpOnly avant de rejouer la requête ; en cas d'échec, vide la session et émet `auth:expired`.
- Expose `invitation(token)`, `acceptInvitation(token)`, `createInvitation()`, `listInvitations()`, `revokeInvitation()`.
- Expose `proposeCharacter()`, `acceptCharacter()`, `refuseCharacter()`, `assignCharacter()`, `campaignMembers()`, `updateMemberRole()`, `removeMember()`.
- Normalise les collections `hydra:member` ou `member`.
- Déduit `id` depuis `@id` (`/api/characters/12` → `12`).
- Injecte automatiquement `campaign: "/api/campaigns/{id}"` à la création d'une ressource liée.
- Expose `gameSystems()` pour charger le catalogue (`GET /api/game-systems`).
- Convertit les erreurs API (`detail`, `title`, `violations`) en messages affichables.
- Gère `204 No Content` pour les suppressions.
- Sur `401`, déclenche la déconnexion côté client.

### 6.5 Contrats d'interface stables

Identifiants utilisés par les tests et les formulaires :

- authentification : `#auth-form`, `#auth-email`, `#auth-password`, `#auth-display-name`, `[data-auth="login"]`, `[data-auth="register"]`, `#auth-logout` ; challenge 2FA à la connexion : `#2fa-login-form`, `#2fa-login-code`, `#2fa-login-error`, `#2fa-login-submit` ; gestion du compte : `#account-2fa` ;
- double authentification : `#2fa-status`, `#2fa-enable`, `#2fa-qr`, `#2fa-secret`, `#2fa-setup-form`, `#2fa-confirm`, `#2fa-protected-form`, `#2fa-password`, `#2fa-recovery-codes`, `[data-recovery-code]`, `#2fa-ack`, `#2fa-ack-check`, `#2fa-regenerate`, `#2fa-disable`, `#2fa-error`, `#2fa-not-me` ;
- campagnes : `#campaigns-view`, `[data-campaign-id]`, `[data-role="gm"]`, `[data-role="player"]`, `[data-act="new-campaign"]`, `[data-act="open-members"]`, `#campaign-system-picker`, `#c-system-option-{id}`, `#campaign-form`, `#c-system` (sélection), `#c-system-locked` (verrouillage), `#campaign-select` ;
- membres : `.member-row[data-member-id]`, `[data-act="member-role"]` (sélecteur de rôle), `[data-act="member-remove"]` (retirer un membre), `.member-row[data-character-id]`, `[data-act="character-assign"]` (assigner/libérer une fiche), `[data-role="character-owner"]` (libellé d'assignation), `[data-act="character-remove"]` (supprimer une fiche libre) ;
- suppression : `[data-act="delete-campaign"]`, `.modal [data-act="confirm"]` ;
- invitations : `#invitation-modal`, `#invite-max-uses`, `#invite-expires-days`, `#invite-qr`, `#invite-link`, `[data-act="copy-invite"]`, `[data-act="revoke-invite"]`, `#invite-accept`, `#invite-refuse` ;
- espace PJ : `#player-campaigns`, `#player-characters`, `[data-character-id]`, `[data-act="new-player-character"]`, `[data-act="propose-character"]`, `#proposal-actions` ;
- personnages : `#f-name`, `#f-player`, `#f-hpmax`, `#f-hpcur`, `#f-level`, `#f-dex`, `#f-spell-ability`, `[data-rep]`, `[data-add]` ;
- édition de fiche : `[data-act="edit-character"]` (carte de liste), `[data-act="edit-section"][data-section="..."]` (crayon de panneau ou de bandeau), `[data-act="save-section"]` (enregistrer une section), `[data-act="cancel-section"]` (annuler une section), `[data-act="delete-character"]` (supprimer la fiche), `[data-form-section]` (ancre de section dans le formulaire de création) ;
- notes du MJ : `[data-act="edit-notes"]` (ouvrir l'éditeur), `#gm-notes-editor` (champ multiligne), `[data-act="save-notes"]`, `[data-act="cancel-notes"]` ;
- notes du joueur : `[data-player-notes]` (panneau), `[data-act="edit-player-notes"]` (ouvrir l'éditeur), `#player-notes-editor` (champ multiligne), `[data-act="save-player-notes"]`, `[data-act="cancel-player-notes"]` ;
- chatons (D&C) : `#cats-character-form`, `#cat-name`, `#cat-childhood`, `#cat-costaud`, `#cat-malin`, `#cat-mignon`, `#cat-heart`, `#cat-friendship`, `[data-talents]`, `[data-rep="spells"]`, `[data-rep="equipment"]`, `#cat-roll`, `#cat-roll-quality`, `#cat-roll-difficulty` ; les identifiants `#cat-*` du formulaire de création sont dérivés du schéma (`cat-{key}`, avec `heart_current` → `#cat-heart` et `friendship_current` → `#cat-friendship`), les sections restent ancrées par `[data-form-section]`, et les collections utilisent `[data-add="{key}"]`/`[data-rep="{key}"]` ;
- cyberpunk (Cyberpunk RED) : `#cyberpunk-character-form`, `#cp-name`, `#cp-player`, `#cp-role`, `#cp-int` … `#cp-emp`, `#cp-hp_current`, `#cp-humanity_current`, `#cp-armor`, `#cp-eurobucks`, `#cp-improvement_points`, `#cp-role_ability_notes`, `[data-rep="skills"]`, `[data-rep="weapons"]`, `[data-rep="cyberware"]`, `[data-add="{key}"]`, `[data-field="{key}"]` ; les identifiants `#cp-*` sont dérivés du schéma (`cp-{key}` avec le préfixe `cp`) ; la fiche expose `.cp-stat[data-stat="{key}"]`, `.cp-skills`, `[data-weapons]`, `[data-cyberware="{nom}"]` et les boutons `[data-cp-hp-minus]` / `[data-cp-hp-plus]` ;
- outils Cyberpunk : `#cp-roll-char`, `#cp-roll-skill`, `#cp-roll-stat`, `#cp-roll-skill-level`, `#cp-roll-dv`, `#cp-roll`, `#cp-roll-result` ;
- aventure : `[data-tab]`, `[data-act="new-scene"]`, `[data-act="new-npc"]`, `[data-act="new-quest"]`, `[data-act="new-note"]`, `[data-scene-*]`, `[data-npc-*]`, `[data-quest-*]`, `[data-note-*]` ;
- assignation PNJ ↔ scène : `#s-npcs` (sélecteur de PNJ du formulaire de scène), `[data-npc-option]` (case à cocher par PNJ, `value` = id), `[data-scene-npcs]` (pastille listant les PNJ assignés sur une carte de scène) ;
- attributs de combat PNJ : `#n-max-hp`, `#n-current-hp`, `#n-armor-class`, `#n-initiative-bonus`, `#n-resistances`, `#n-immunities`, `[data-add="abilities"]` (ajouter une capacité), `[data-rep="abilities"]` (conteneur du répéteur), `[data-ability-name]`, `[data-ability-description]`, `[data-remove]` (retirer une ligne) ; section optionnelle `[data-form-section="npc-system"]` avec `#npc-sys-{clé}` et `[data-npc-rep]` pour les répéteurs ; sur les cartes : `[data-npc-hp]` (PV courants / max et barre), `[data-npc-resistances]`, `[data-npc-immunities]`, `[data-npc-abilities]`, `[data-npc-sheet]` / `[data-npc-sheet-field]` (résumé conditionnel) ;
- outils : `#dice-count`, `#dice-mod`, `[data-die]`, `.dice-total`, `#cat-roll`, `.cats-die`, `#init-party`, `#init-next`, `.init-row`, `.init-row.turn` ;
- édition des scores : `.init-val[data-init-edit]` (champ numérique par ligne ; validation sur Entrée ou perte de focus, Échap annule, valeur vide ou invalide ignorée) ;
- initiative PNJ : `#init-npc` (`[data-npc-picker]`, sélection d'un PNJ), `#init-add-npc` (`[data-add-npc]`), `.init-row[data-kind="npc"]`, `[data-npc-tag]` (badge PNJ), `[data-hp-minus]` / `[data-hp-plus]` (désactivés si « PV non suivis ») ;
- boutons de sauvegarde de modale : `.modal [data-act="save"]`.

Le champ `initiative_bonus` reste à `0` dans les données d'exemple ; l'initiative est calculée à partir de la Dextérité.

## 7. Sécurité et limites

### 7.1 Modèle de sécurité

- **Authentification** : access token JWT Bearer signé en HS256 avec `JWT_SECRET`, durée de vie 15 min, claims `sub`, `email`, `iat`, `exp`, `roles` et `sid`. Refresh token opaque de 30 jours, stocké uniquement sous forme d'empreinte SHA-256, avec rotation à chaque rafraîchissement.
- **Vérification d'email** : jeton aléatoire de 32 octets stocké en SHA-256 sur `User`, expiration 24 h, usage unique. Tant que l'adresse n'est pas vérifiée, la connexion est refusée (`403`). Les comptes antérieurs à la migration sont marqués vérifiés (`email_verified_at = created_at`).
- **Réinitialisation** : jeton aléatoire de 32 octets stocké en SHA-256 (`password_reset_tokens`), expiration 1 h, usage unique ; chaque demande invalide les jetons actifs précédents et le succès révoque toutes les sessions.
- **Limitation de débit** : compteur à fenêtre fixe sur `cache.app`, clé hachée (aucune donnée personnelle en clair dans le cache). En-tête `Retry-After` sur `429`. Les compteurs d'échecs de connexion sont remis à zéro après une authentification réussie.
- **Emails** : templates texte rendus par `MailService` ; transport `var/mail/` hors production (hors arborescence publique) ou SMTP via `MAILER_DSN` en production, avec l'expéditeur `MAIL_FROM` ; les jetons ne sont jamais journalisés.
- **Révocation serveur** : l'authentificateur vérifie que la session `sid` existe encore, n'est ni révoquée ni expirée. Révoquer un refresh token (logout, rotation) invalide immédiatement les access tokens associés.
- **Hachage** : `PasswordHasher` Symfony (Argon2id si disponible, sinon bcrypt). Aucun mot de passe n'est renvoyé par l'API ni journalisé.
- **Autorisation** : calculée à chaque requête par des voters, jamais figée dans le token.
  - `CampaignVoter` : `VIEW` (owner ou membre), `EDIT`/`INVITE`/`VIEW_MEMBERS` (owner ou co-MJ), `DELETE`/`MANAGE_MEMBERS` (owner uniquement) ;
  - `CharacterVoter` : `VIEW`/`EDIT` (MJ/co-MJ, `player` ou `proposedTo`), `DELETE`/`PROPOSE`/`ASSIGN` (MJ/co-MJ), `ACCEPT`/`REFUSE` (`proposedTo`), `GM_NOTES` (MJ/co-MJ), `PLAYER_NOTES` (MJ/co-MJ ou `player`), `PLAYER_NOTES_WRITE` (`player` uniquement) ;
  - `CampaignResourceVoter` : PNJ, scènes, quêtes, notes, dashboard, exports et réordonnancement réservés au MJ propriétaire ou à un co-MJ.
- **Filtrage des collections** : assuré côté serveur par Doctrine, pas seulement par l'interface. Un PJ ne peut pas lister les personnages des autres joueurs même en modifiant `campaignId`.
- **Invitations** : token de 32 octets généré par `random_bytes`, URL-safe, unique, expirant (7 jours par défaut), avec quota `maxUses` (`1` ou `null`) et révocation.
- **Routes publiques** : `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/refresh`, `POST /api/auth/logout` et `GET /api/invitations/{token}`. Toutes les autres exigent un access token valide.
- **Réponses** : `401` sans token ou token invalide/expiré, `403` pour un accès interdit ou un email non vérifié, `429` (avec `Retry-After`) au-delà des limites de débit, `410 Gone` pour une invitation épuisée/révoquée/expirée.

### 7.2 Limites connues

- Application prévue pour un usage local ou un réseau de confiance ; le serveur PHP intégré n'est pas destiné à une exposition publique.
- Access token court (15 min) et refresh token de 30 jours avec rotation : une session multi-onglets peut rarement nécessiter une reconnexion si deux onglets rafraîchissent simultanément ; la rotation invalide l'ancien jeton.
- Access token conservé uniquement en mémoire et refresh token dans un cookie HttpOnly : une faille XSS ne peut lire aucun des deux jetons (le frontend n'injecte pas de HTML non échappé). L'access token reste néanmoins transmis en `Authorization: Bearer` et doit donc être protégé par HTTPS en production.
- La limitation de débit utilise une fenêtre fixe sur le cache local (mono-serveur) : elle freine les attaques en ligne mais ne remplace pas un pare-feu ou un reverse proxy en production.
- Les emails sont écrits dans `var/mail/` en développement/test ; la production utilise `MAILER_DSN` pour un envoi SMTP réel. Les liens utilisent `APP_URL`, à ajuster si le port ou l'hôte change.
- Une panne du cache applicatif remet les compteurs à zéro ; un redémarrage du serveur PHP ne les efface pas (cache fichier).
- Le QR code encode une URL d'invitation ; sa confidentialité dépend du canal de partage choisi par le MJ.
- SQLite reste mono-serveur ; les accès concurrents importants ne sont pas couverts.
- Les secrets de campagne (PNJ, notes MJ) sont protégés par les voters mais restent lisibles par le MJ propriétaire et ses co-MJ.

## 8. Tests et critères d'acceptation

### 8.1 Suites existantes

Le harnais jsdom des suites de référence est versionné dans `tests/e2e` (voir §8.2) ; il démarre lui-même le serveur PHP sur un port libre. Les anciennes suites historiques, conservées hors dépôt dans `/tmp/gm-test`, ciblaient `http://127.0.0.1:8000` et s'authentifient d'abord avec le compte MJ de démonstration.

| Suite | Couverture | Résultat attendu |
| --- | --- | --- |
| `test.mjs` | rendu des vues, formulaires, navigation, états vides (D&D 5e) | 31/31 |
| `flows.mjs` | création/édition/suppression de personnage, scène, PNJ, campagne | 19/19 |
| `detail.mjs` | fiche personnage, PV, emplacements de sorts | 7/7 |
| `cats.mjs` | parcours D&C : dashboard, fiches, talents, miagie, jet de qualité, verrouillage, CRUD chaton | 37/37 |

> **État des suites historiques.** Ces quatre suites précèdent l'ajout de l'authentification JWT (7 novembre) : elles n'injectent pas de token et échouent donc à la connexion. Elles restent à migrer ; leur échec n'est pas une régression applicative. Des variantes auth-injectées ont servi de référence (`test-auth.mjs`, `flows-auth.mjs`, `cats-auth.mjs`) ; `flows-auth.mjs` est désormais versionnée dans `tests/e2e/suites`. `test-auth.mjs` et `cats-auth.mjs` butent encore sur l'ancien bouton `[data-act="edit"]`, remplacé par l'édition de fiche par sections (dérive du harnais, pas du produit).

### 8.2 Nouvelles suites

Les douze suites locales suivantes sont **versionnées dans `tests/e2e/suites`** et lancées par `npm test` (543 contrôles au total, rejoués le 23/11/2026). Une treizième suite, `prod-smoke.mjs` (22 contrôles), cible l'image de production et n'est pas lancée par défaut. Les calculs de jets et d'initiative sont par ailleurs couverts par 24 tests unitaires JS (`npm run test:unit:frontend`, harnais `node:test`) sur les helpers purs `frontend/src/lib/dice.js`, `initiative.js` et `__tests__/utils.test.js` :

| Suite | Couverture | Assertions |
| --- | --- | --- |
| `npc-stats.mjs` | attributs de combat PNJ : formulaire (PV, capacités, résistances, immunités, fiche système optionnelle), persistance API, relecture à l'édition, affichage sur les cartes (barre de PV, badges, capacités, résumé de fiche), cas limites (sans PV, PV au maximum, clé vidée) | 52 |
| `npc-system-data.mjs` | fiches partielles D&D/D&C/Cyberpunk : nom seul requis, absence de défaut PJ, bornes des clés présentes, champs first-class, secrets MJ préservés, verrouillage du système, secret et droits PJ | 26 |
| `initiative.mjs` | initiative : sélection et ajout d'un PNJ (PV, badge, doublon, PV non suivis), édition des scores (Entrée, perte de focus, Échap, valeur vide ou non numérique, décimales, négatifs), re-tri et tour courant, persistance au rechargement, isolation par campagne | 41 |
| `cats-schema.mjs` | formulaire D&C généré depuis `character_schema` : sections et champs par type, `min`/`max`, sélection multiple, répéteurs, `max_formula` recalculé en direct (cœurs, amitié), création complète et persistance des `system_data` | 46 |
| `cyberpunk.mjs` | rulepack Cyberpunk RED : descripteur et métadonnées, validation des `system_data`, formulaire généré (sections, bornes, répéteurs, formules de PV et d'humanité), création et persistance, fiche détaillée, capacités et cyberware, jet d10 + caractéristique + compétence, tableau de bord, outils et espace PJ | 82 |
| `campaign-touch.mjs` | rafraîchissement de `updated_at` de la campagne : création/modification/suppression de personnage, PNJ, scène, quête et note, isolation entre campagnes, réordonnancement des scènes, suppression d'une campagne avec enfants | 28 |
| `auth-refresh.mjs` | émission et durée des jetons, rotation du refresh token, rejet de l'ancien access token et de l'ancien refresh token, révocation ciblée au logout, sessions indépendantes, inscription sans session, rejeu automatique côté client et retour à la connexion sur refresh invalide | 36 |
| `auth-account.mjs` | vérification d'email (inscription sans session, email dans `var/mail/`, `403` avant vérification, jeton à usage unique, auto-login), renvoi sans énumération, mot de passe oublié, réinitialisation (révocation de toutes les sessions, ancien mot de passe refusé), limitation de débit (`429` + `Retry-After`), parcours frontend des trois nouvelles vues | 59 |
| `flows-auth.mjs` | parcours complet authentifié : assistant de campagne en 2 étapes (choix du système, retour, `system` transmis), section MJ unique en liste, création d'une scène avec plusieurs PNJ, pastille d'assignation, conservation à la réédition, PNJ sur deux scènes, retrait, suppression de scène sans orphelin et de campagne | 34 |
| `members.mjs` | membres et fiches : droits du propriétaire et du co-MJ, protection du propriétaire, assignation/libération, retrait d'un membre avec libération des fiches et propositions, suppression d'une fiche libre, cumul des rôles avec sections MJ/PJ et badge « Co-MJ », modale « Membres & fiches » | 58 |
| `two-factor.mjs` | activation TOTP et QR, mauvais code, challenge à la connexion, code de secours, désactivation, rate limit, reset password | 55 |
| `illustrations.mjs` | galerie d'aventure : upload multipart, types, vignette chargée avec le token, lecture PJ, promotion/rétrogradation co-MJ, métadonnées, remplacement, confirmation de suppression, fichier et cascade, non-régression du tri des scènes | 26 |
| `prod-smoke.mjs` | image prod : proxy `/health`, `/api/health`, coquille et assets `/build/*`, `/api/docs` et `/api/me` anonymes en `401`, connexion d'un compte vérifié non-démo, cookie de refresh, absence des comptes `mj@exemple.test` / `pj@exemple.test` | 22 |

Après une modification du frontend, reconstruire le bundle avant de lancer les tests. Les suites de référence sont versionnées dans `tests/e2e` : le runner démarre un serveur PHP sur un port libre, purge `cache.app`, applique le seed attendu par chaque suite puis exécute les fichiers de `tests/e2e/suites` séquentiellement.

Prérequis : dépendances Composer installées, base migrée, Node ≥ 20.19, `npm install` à la racine et bundle frontend construit. Les seeds `--force` réinitialisent les campagnes d'exemple (les comptes utilisateurs sont conservés) ; les tests utilisent donc la base locale et non une base dédiée.

```bash
npm install              # jsdom (une fois)
npm run test:e2e:build   # construit le frontend puis lance les suites locales
npm test                 # bundle déjà construit
node tests/e2e/run.mjs --only=auth  # filtre les suites par nom
```

Le runner affiche le détail de chaque assertion, le journal du serveur dans `var/log/e2e-server.log` et un code de sortie non nul en cas d'échec. `E2E_TIMEOUT` (millisecondes, 180 000 par défaut) borne chaque suite ; une suite peut aussi être lancée seule contre un serveur déjà démarré : `BASE_URL=http://127.0.0.1:8123 node tests/e2e/suites/auth-refresh.mjs`.

Les seeds utilisés par le runner sont déclarés par suite (`tests/e2e/run.mjs`) : `app:seed --force` pour `campaign-touch`, `initiative`, `cats-schema` et `members`, `app:seed --cyberpunk --force` pour `cyberpunk`, `app:seed --dnd --force` pour `auth-refresh`, `npc-stats` et `flows-auth`, aucune réinitialisation pour `auth-account` (qui purge seulement le cache et `var/mail`). `prod-smoke.mjs` est marquée `external` : le runner ne démarre aucun serveur, ne purge aucun cache et n'applique aucun seed pour elle.

```bash
PROD_BASE_URL=http://127.0.0.1:8080 \
  PROD_TEST_EMAIL=ops@votre-domaine.example PROD_TEST_PASSWORD='…' \
  npm run test:prod-smoke
```

`PROD_TEST_EMAIL` doit être un compte vérifié non-démo existant ; la suite échoue explicitement si les identifiants sont absents. Elle vérifie aussi que les comptes de démonstration ne peuvent pas se connecter, ce qui détecte un seed accidentel dans l'image de production.

### 8.2.1 Tests unitaires de production

PHPUnit 13 (`tests/Unit`, `phpunit.dist.xml`, `composer test:unit`) couvre sans Docker ni base de données :

- `ProdEnvCheckTest` : présence des neuf variables requises, refus des valeurs d'exemple et de développement, et fait que `ALLOW_INSECURE_SECRETS=1` ne lève que la contrainte de longueur des secrets ;
- `SeedCommandTest` : refus de `--prod --force`, propriétaire requis et vérifié, aucun compte démo ni joueur assigné créé en mode `--prod` ;
- `ProdArtifactsTest` : artefacts `public/build/app.{js,css}`, références dans la coquille, versions Node/PHP figées et copie du bundle dans `Dockerfile.prod` ;
- `ProdEntrypointTest` : ordre des étapes de `docker/entrypoint-prod.sh`, absence de `app:seed`, arrêt sur configuration invalide.

### 8.3 Critères d'acceptation

**Authentification**

1. Un visiteur non authentifié est redirigé vers `#/login` pour toute route protégée.
2. `POST /api/auth/register` crée un compte non vérifié, hache le mot de passe, envoie un email de vérification et ne retourne **aucune session** (`201`, `verification_required: true`).
3. `POST /api/auth/login` retourne une paire de jetons valide pour un compte vérifié ; des identifiants incorrects renvoient `401` sans indiquer si l'email existe ; un compte non vérifié renvoie `403` avec `code: "email_not_verified"`.
4. Toute route protégée sans access token valide ou dont la session est révoquée renvoie `401`.
5. `GET /api/me` retourne l'identité de l'utilisateur et ses campagnes avec leur rôle (`gm` ou `player`).
6. La déconnexion révoque la session côté serveur, efface le cookie `gma_refresh` via l'API, vide l'access token conservé en mémoire et ramène à `#/login`.
7. Aucun mot de passe en clair n'est stocké, sérialisé ou journalisé.

**Vérification d'email et réinitialisation**

68. `POST /api/auth/verify-email` consomme un jeton valide (24 h, usage unique), marque l'adresse comme vérifiée et ouvre une session ; un jeton inconnu, expiré ou réutilisé renvoie `400`.
69. `POST /api/auth/resend-verification` et `POST /api/auth/forgot-password` renvoient toujours `202` avec le même message, que le compte existe ou non ; aucun email n'est envoyé à un compte déjà vérifié.
70. `POST /api/auth/reset-password` consomme un jeton valide (1 h, usage unique), remplace le mot de passe, révoque toutes les sessions existantes et ouvre une nouvelle session ; l'ancien mot de passe et l'ancien refresh token sont refusés.
71. Les emails de vérification et de réinitialisation sont écrits dans `var/mail/` avec des liens `#/verify-email/{token}` et `#/reset-password/{token}`.
72. Le frontend expose `#/verify-email/{token}`, `#/forgot-password` et `#/reset-password/{token}`, affiche l'écran « Vérifiez votre boîte mail » après inscription et propose un renvoi après un refus `403`.

**Limitation de débit**

73. La 6e tentative de connexion échouée pour un même couple IP + email en 5 minutes renvoie `429` avec `Retry-After` ; une connexion réussie remet le compteur à zéro.
74. Les inscriptions sont limitées à 10 par heure et par IP ; les demandes de renvoi et de réinitialisation à 5 par 15 minutes et par IP/email ; les tentatives de réinitialisation à 5 par 15 minutes et par IP.

**Jetons de rafraîchissement**

65. `POST /api/auth/refresh` lit le refresh token dans le cookie `gma_refresh`, le valide, le révoque, en émet un nouveau (cookie remplacé) et renvoie un nouvel access token ; l'ancien refresh token et l'access token de l'ancienne session sont refusés. Un `Origin` hostile est rejeté (`403`).
66. `POST /api/auth/logout` révoque la session courante (access token `sid`) et le refresh token du cookie ; les autres sessions du même utilisateur restent valides et le cookie est effacé.
67. Le frontend rafraîchit automatiquement l'access token sur `401` via le cookie HttpOnly et rejoue la requête ; si le refresh échoue, il vide le jeton en mémoire puis revient à la connexion. Aucun token n'est écrit dans `localStorage`.

**Campagnes et rôles**

8. `#/campaigns` n'affiche que les campagnes possédées ou rejointes.
9. Un MJ qui clique sur une campagne obtient le tableau de bord actuel.
10. Un PJ qui clique sur une campagne obtient ses fiches, ou sa fiche unique.
11. La création commence obligatoirement par le choix du système ; le créateur devient MJ propriétaire.
12. Un MJ peut supprimer sa campagne après confirmation, même si son statut est `active`.
13. La suppression est refusée (`403`) pour toute campagne dont l'utilisateur n'est pas propriétaire.
14. Les collections API sont filtrées côté serveur : un PJ ne peut pas lister les personnages des autres.
15. Un PJ reçoit `403` sur le tableau de bord, les PNJ, scènes, quêtes, notes, exports et réordonnancement.
16. Un même compte peut être MJ d'une campagne et PJ d'une autre.

**Gestion des membres et des fiches**

75. `GET /api/me` expose `owner: true` pour une campagne possédée et `owner: false` pour une campagne rejointe, avec `role: "gm"` pour le propriétaire comme pour un co-MJ.
76. Le propriétaire et les co-MJ peuvent lister les membres (`GET /api/campaigns/{id}/members`) ; un PJ reçoit `403`.
77. Un co-MJ accède au contenu de la campagne (dashboard, PNJ, scènes, quêtes, notes, invitations, assignation et suppression de fiches) sans pouvoir gérer les membres.
78. Seul le propriétaire change un rôle (`PATCH`) ou retire un membre (`DELETE`) ; un co-MJ reçoit `403`. Le rôle du propriétaire est immuable et son retrait est refusé (`422`).
79. Un rôle autre que `gm` ou `player` renvoie `422` ; une promotion en co-MJ est immédiatement visible dans `/api/me` et les droits associés.
80. `POST /api/characters/{id}/assign` assigne immédiatement une fiche à un membre (`200`), libère la fiche avec `user_id: null`, refuse une cible non membre et exige `user_id`.
81. Le retrait d'un membre libère ses fiches (`player = null`) et annule les propositions qui lui étaient destinées (`proposed_to = null`) sans supprimer les fiches ; le membre perd l'accès à la campagne.
82. Depuis la modale « Membres & fiches », le propriétaire change un rôle, retire un membre, assigne ou libère une fiche, et supprime une fiche libre après confirmation ; un co-MJ voit la liste sans les contrôles de gestion des membres ; aucune erreur JavaScript n'est émise.

**Cyberpunk RED**

83. `GET /api/game-systems/cyberpunk` expose le libellé « Cyberpunk RED », les types `role_ability`/`cyberware`, dix caractéristiques, dix rôles, 23 compétences et un `character_schema` d'au moins 20 champs.
84. Les `system_data` Cyberpunk sont validés : caractéristique hors de 1–10, humanité supérieure à `EMP × 10`, PV supérieurs à `10 + 5 × ceil(BODY / 2)`, rôle inconnu ou compétence inconnue renvoient `422`.
85. Le formulaire de création et d'édition est généré depuis `character_schema` (sections Identité, État, Caractéristiques, Compétences, Combat, Cyberware) ; les maximums de PV et d'humanité sont recalculés à la saisie et les collections (`skills`, `weapons`, `cyberware`) sont persistées.
86. La fiche affiche les dix caractéristiques, les compétences avec leur total, les armes, le cyberware et son coût d'humanité, ainsi que la capacité de rôle ; le MJ/co-MJ peut ajuster les PV et l'humanité, et la vue « Capacités & cyberware » agrège les capacités de rôle et le cyberware.
87. L'outil de jet calcule `d10 + caractéristique + compétence` contre un DV, gère le critique explosif sur 10 et l'échec critique sur 1 ; l'initiative Cyberpunk vaut `d10 + REF` et le tableau de bord affiche PV, humanité et armure.
88. Le seed `--cyberpunk` crée la campagne « Nuit rouge à Night City », trois PJ, trois PNJ, trois scènes, deux quêtes et une note, et rattache Vex « V » Nakamura à `pj@exemple.test` ; le PJ consulte sa fiche en lecture seule, sans notes du MJ, et peut ajuster ses PV et son humanité.

**Espace PJ**

17. Un PJ peut créer plusieurs fiches dans une campagne (personnage, familier, compagnon).
18. Un PJ ne voit que les fiches dont il est `player` et celles qui lui sont `proposedTo`.
19. Côté interface, la fiche d'un PJ est en lecture seule : aucun crayon ni éditeur de section n'est affiché. Seule la section « Notes du joueur » (`player_notes`) est éditable par le PJ propriétaire ; les notes du MJ restent invisibles. L'API n'autorise l'écriture de `player_notes` que pour le joueur propriétaire.
20. Un PJ ne peut ni changer la campagne d'une fiche, ni la réassigner à un autre utilisateur, ni changer `proposedTo`.
21. La suppression d'une fiche reste réservée au MJ.
22. Accepter une proposition assigne la fiche au PJ ; refuser la libère.
23. Sans fiche, le PJ peut en créer une ; avec une proposition, il peut l'accepter ou la refuser.
24. Un PJ peut marquer ses sorts et capacités comme utilisés (« Utiliser »), y compris les sorts de miagie ; il ne peut pas les recharger.
25. Le MJ peut recharger les sorts et capacités utilisés depuis la fiche du personnage concerné ; un rechargement tenté par un PJ renvoie `403`.
26. Côté PJ, le bouton « Recharger » reste visible mais désactivé : son clic ne déclenche aucune requête ni navigation, y compris pour les sorts de miagie.

**Invitations QR**

24. Le MJ peut générer un QR à usage unique ou réutilisable, expirant après 7 jours par défaut.
25. Le QR encode une URL `#/invite/{token}`.
26. L'aperçu public affiche le titre de la campagne, le système et le nom du MJ, sans données sensibles.
27. L'acceptation crée une membership PJ et est idempotente si l'utilisateur est déjà membre.
28. Une invitation expirée, révoquée ou épuisée est refusée avec un message explicite.
29. Le MJ peut lister et révoquer les invitations de ses campagnes.
30. Après acceptation, le PJ peut créer sa fiche ou accepter une fiche proposée.

**Sécurité et compatibilité**

31. Toutes les routes API sont protégées sauf `health`, `register`, `login` et l'aperçu d'invitation.
32. Les secrets de PNJ et les notes MJ ne sont jamais sérialisés pour un PJ.
33. Les tokens d'invitation sont aléatoires, non devinables, expirants et révocables.
34. Les campagnes d'exemple (D&D 5e, Donjons & Chatons, boîte de découverte D&C et Cyberpunk RED) et leurs données sont chargées par `app:seed`.
35. Le tableau de bord affiche les compteurs et la scène en cours.
36. Les CRUD personnages, PNJ, scènes, quêtes et notes fonctionnent via l'API JSON-LD.
37. Les collections restent filtrées par `campaignId`, en plus du périmètre utilisateur.
38. La suppression d'une campagne supprime ses données liées, ses adhésions et ses invitations ; `GET /api/me` et la connexion restent fonctionnels après suppression (aucune adhésion orpheline).
39. Le réordonnancement des scènes persiste `order_index`.
40. Les PV courants sont initialisés à `max_hp` si non fournis.
41. Le système d'une campagne est validé, exposé par l'API et verrouillé dès qu'un personnage existe.
42. Les données D&C (`system_data`) sont validées et les vues s'adaptent au système de la campagne.
43. Aucune erreur JavaScript n'est émise pendant les parcours testés.

**Assignation des PNJ aux scènes**

44. Le formulaire de scène liste les PNJ de la campagne et permet d'en cocher plusieurs, ou aucun.
45. Un PNJ peut être assigné à plusieurs scènes de la même campagne ; `GET /api/npcs` expose `scene_ids` et `GET /api/scenes` expose `npc_ids`.
46. La carte d'une scène affiche les PNJ assignés (`[data-scene-npcs]`) ; rouvrir le formulaire reflète les cases cochées et décocher retire l'assignation.
47. Écrire `npcs` avec un PNJ d'une autre campagne renvoie `422` avec une violation sur `npcs`.
48. La suppression d'une scène purge ses lignes `scenes_npcs` (aucun orphelin) et un PNJ reste assignable dans les autres scènes.

**Attributs de combat des PNJ**

49. Un PNJ peut être créé ou modifié avec des PV maximum et courants optionnels ; un PNJ non combattant conserve `max_hp` et `current_hp` à `null`.
50. `max_hp` ou `current_hp` négatif renvoie `422` sur le champ concerné ; `current_hp > max_hp` renvoie un `422` unique sur `current_hp`.
51. Les capacités (`abilities`, nom + description), résistances et immunités sont persistées, rechargées à l'édition et nettoyées (libellés vides ou espaces superflus écartés).
52. La carte d'un PNJ affiche ses PV (`[data-npc-hp]`, barre proportionnelle et code couleur), ses badges de résistances (`[data-npc-resistances]`) et d'immunités (`[data-npc-immunities]`), ainsi que ses capacités (`[data-npc-abilities]`). Aucun bloc PV n'apparaît si `max_hp` est absent ; des PV courants `null` s'affichent au maximum.
53. Le seed enrichit les PNJ d'exemple des campagnes, en conservant des PNJ sans PV pour illustrer l'optionnalité.

**PNJ dans l'initiative**

54. L'écran d'initiative liste les PNJ de la campagne courante ; « + PNJ » ajoute le PNJ sélectionné avec ses PV (`current_hp`, sinon `max_hp`, sinon 0) et une initiative aléatoire de 1 à 20.
55. Un même PNJ ne peut pas être ajouté deux fois ; son ajout est persisté dans l'état d'initiative de la campagne.
56. La ligne d'un PNJ est identifiée (`data-kind="npc"`, badge `PNJ`) ; un PNJ sans PV affiche « PV non suivis » et ses boutons `−5`/`+5` sont désactivés. Changer de campagne isole l'initiative et ne propose que les PNJ de la campagne cible.

**Scores d'initiative éditables**

57. Chaque ligne d'initiative expose un champ numérique `.init-val[data-init-edit]` ; sa validation (Entrée ou perte de focus) met à jour le score, re-trie la liste et persiste l'état de la campagne.
58. Une valeur vide ou non numérique est ignorée et le champ revient au score précédent ; les décimales sont tronquées et les entiers négatifs acceptés.
59. Échap annule la saisie en cours ; le tour courant reste attaché au même combattant (`currentId`) après un re-tri.

**Formulaire D&C généré depuis le schéma**

60. Le formulaire de création D&C affiche une section par `group` du `character_schema` (Identité, Qualités, Points, Talents, Miagie, Équipement, Progression) ; chaque champ est rendu selon son `type` (`integer`, `text`, `select`, `multi_select`, `boolean`, `collection`) et les bornes `min`/`max` du schéma sont appliquées.
61. Les maximums exprimés par `max_formula` (`heart_current` = `costaud + malin`, `friendship_current` = `mignon`) sont recalculés en direct à la saisie ; les valeurs collectées sont bornées avant l'envoi et les collections sont filtrées sur un nom non vide.
62. Les identifiants stables (`#cat-*`, `[data-add]`, `[data-rep]`) sont conservés, les identifiants absents du schéma n'apparaissent pas, et la création via le formulaire généré persiste les `system_data` attendus (`quality` d'un sort dérivée de sa voie, enfance recopiée dans `class`/`background`, `experience` recopiée dans `xp`).

**Horodatage des campagnes**

63. Créer, modifier ou supprimer un personnage, un PNJ, une scène, une quête ou une note rafraîchit `updated_at` de la campagne concernée, dans le même flush que l'écriture de l'enfant.
64. L'horodatage reste isolé par campagne ; le réordonnancement des scènes continue de rafraîchir la campagne et la création/suppression d'une campagne avec enfants ne provoque ni boucle ni erreur.

## 9. Exploitation

### 9.1 Configuration JWT

Variables d'environnement :

```dotenv
# .env.local
JWT_SECRET=<chaîne aléatoire de 64 caractères>
APP_URL=http://127.0.0.1:8000
MAIL_FROM="Table du Maître <no-reply@exemple.test>"
LOGIN_RATE_LIMIT=5
LOGIN_RATE_WINDOW=300
REGISTER_RATE_LIMIT=10
REGISTER_RATE_WINDOW=3600
RECOVERY_RATE_LIMIT=5
RECOVERY_RATE_WINDOW=900
```

Les emails transactionnels sont écrits dans `var/mail/` (format `.eml`) : ouvrir le fichier le plus récent pour récupérer le lien de vérification ou de réinitialisation. Les compteurs de limitation de débit vivent dans `cache.app` ; `bin/console cache:pool:clear cache.app` les remet à zéro (utile avant de rejouer les tests).

- `JWT_SECRET` signe les tokens HS256 ; il doit rester secret et être différent en production.
- `APP_URL` construit les URL d'invitation (`{APP_URL}/#/invite/{token}`).
- Générer un secret : `openssl rand -hex 32`.
- Les access tokens ont une durée de vie de 15 min (`JwtService` : TTL de 900 s) et les refresh tokens de 30 jours (`RefreshTokenService::TTL`), avec rotation et révocation serveur.

### 9.2 Avec Docker

```bash
HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up --build -d

docker compose logs -f app
docker compose logs -f frontend
docker compose exec app sh
docker compose exec frontend sh
docker compose exec app php bin/console doctrine:migrations:migrate -n
docker compose exec app php bin/console app:seed --force
docker compose exec app php bin/console app:seed --dnd --force
docker compose exec app php bin/console app:seed --cats
docker compose exec app php bin/console app:seed --cats-box
docker compose exec app php bin/console app:seed --cyberpunk
docker compose run --rm app composer install
docker compose run --rm frontend sh -c "npm install && npm run build"
docker compose down
```

Développement : ouvrir `http://127.0.0.1:5173` (Vite, proxy `/api`).
Build servi par Symfony : générer `public/build` puis ouvrir `http://127.0.0.1:8000`.

### 9.3 Sans Docker

```bash
# Dépendances (une fois)
composer install
# Le JWT HS256 est fourni par src/Security/JwtService.php (symfony/security-bundle
# et symfony/expression-language sont déjà déclarés dans composer.json).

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
php bin/console app:seed            # D&D 5e + Donjons & Chatons (dont la boîte) + Cyberpunk RED + comptes de démo
php bin/console app:seed --dnd      # D&D 5e seul
php bin/console app:seed --cats     # les deux campagnes Donjons & Chatons
php bin/console app:seed --cats-box # boîte de découverte seule
php bin/console app:seed --cyberpunk # campagne Cyberpunk RED seule
php bin/console app:seed --force    # recharge les quatre campagnes

# Cache
php bin/console cache:clear

# Tests end-to-end (Node ≥ 20, jsdom à la racine, bundle construit)
npm install
npm run test:e2e:build   # reconstruit le frontend puis exécute les 9 suites
npm test                 # bundle déjà construit
node tests/e2e/run.mjs --only=auth
```

Avec le wrapper local :

```bash
composer start:local
composer setup:local
bin/php bin/console cache:clear
```

Logs : `var/log/dev.log`. Le serveur PHP intégré écrit également sur la sortie standard.

### 9.4 Vérification rapide

```bash
# Connexion et récupération du token
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"mj@exemple.test","password":"motdepasse"}' | jq -r '.token')

# Identité
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8000/api/me

# Refus sans token
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/api/campaigns   # 401
```

## 10. Évolutions possibles

- Export/import de campagne au format JSON depuis l'interface.
- Pagination ou recherche serveur si le volume de données augmente.
- Application mobile ou client tiers s'appuyant sur l'API JWT.
