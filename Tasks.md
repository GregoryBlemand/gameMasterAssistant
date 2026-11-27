# Rétro-planning de reproduction — Table du Maître

> Document de travail réorganisé le 16/11/2026 (perspective Product Manager).
> **Extension du 21/11/2026** : ajout des epics **E14 — Préparation du mode prod ready** et **E15 — Double authentification par OTP**, avec phases P7/P8, backlog, risques et annexes associés.
> **Alignement des versions du 22/11/2026** : PHP **8.5.13** (dernier patch stable de la branche 8.5) et Node **26.13.1** (LTS stable) vérifiés sur php.net/nodejs.org et les tags d'images Docker officielles. PHP 8.6 existe mais est écarté : sa disponibilité chez les hébergeurs reste insuffisante ; la branche Node 27 reste alpha.
> **État du 23/11/2026 :** phases **P7/P8/P9 livrées et commitées localement**, **lots A/B/C de P10 livrés** (53 commits en avance sur `origin/main`, aucun push) ; `T-FIX-01` → `T-FIX-08` sont terminées (rejeu des validations, TU auth, TU noyau/droits/rulepacks, TU métier jouable, socle de tests isolé, helpers frontend testés, documentation/recette puis clôture de la DoD §7 entièrement cochée). Ce fichier reste un document de suivi hors dépôt.
> Sources : `README.md`, `SPECIFICATIONS.md`, `Backlog.md`, `src/`, `frontend/src/`, `tests/e2e/`, `migrations/`, `data/seed*.json`, historique Git.

## 0. Synthèse

| Indicateur | Valeur constatée / cible |
| --- | --- |
| Produit | Assistant de JDR multi-campagnes et multi-systèmes |
| Backend | Symfony 7.4 LTS, API Platform 4.1, Doctrine ORM 3, SQLite par défaut ; conteneur MySQL de dev et migration SQLite → MySQL livrés (E16/P10) |
| Runtime cible (dev) | **PHP 8.5.13** (CLI, FPM et conteneur ; branche 8.5 retenue pour compatibilité hébergeurs) |
| Runtime cible (prod) | PHP 8.5.13 FPM + Nginx, Node 26.13.1 pour le build, image multi-stage livrée (E14/P7) |
| Frontend | React 19, Vite 8, routage par hash, CSS maison |
| Authentification | JWT HS256 maison + refresh tokens opaques avec rotation ; **2FA TOTP livrée (E15/P8)** |
| Rôles | Propriétaire, co-MJ, joueur (rôle calculé **par campagne**) |
| Systèmes | D&D 5e, Donjons & Chatons, Cyberpunk RED |
| Campagnes d'exemple | 4 en seed de dev ; aucun compte démo en prod (`app:seed --prod`) |
| Stratégie de tests | **Tests unitaires versionnés avec chaque domaine/feature** + suites e2e de non-régression/intégration |
| Tests unitaires | 289 tests / 1273 assertions verts (Unit) + 3/13 (Smoke) + 11/84 (Intégration SQLite), soit 303 tests / 1370 assertions |
| Suites e2e | 13 suites versionnées, 565 contrôles exécutés (543 locaux + 22 `prod-smoke`) |
| Migrations | 13 migrations appliquées (2FA, baseline MySQL, illustrations et fiches PNJ optionnelles) ; bascule MySQL opérationnelle en dev (E16/P10) |
| Domaines retenus | 15 |
| Personas produit | 4 (+ 2 personas techniques : DEV, OPS) |
| Stories | 113, priorisées Must / Should / Could (les stories E16/E17/E18 sont livrées) |

**Principes de réorganisation :**
- **Infrastructure d'abord** : environnement de développement standardisé sur PHP 8.5 avant toute feature métier.
- **Chaîne de dépendance logique** : chaque phase ne démarre que lorsque ses prérequis techniques et métier sont livrés.
- **Shift-left qualité** : les tests unitaires du domaine sont créés et versionnés **dans la même phase** que les features du domaine (pas en fin de projet).
- **Intégration continue locale** : harnais de tests unitaires et e2e disponibles dès le socle ; les suites e2e s'enrichissent au fil des phases, la recette finale valide l'ensemble.
- **Sécurité par couches** : durcissement de l'exposition (E14/P7) avant l'ajout d'un second facteur (E15/P8), qui s'appuie sur la configuration, le mail et le stockage sécurisés mis en place en P7.

**Chemin critique :** infrastructure & outillage → noyau métier/persistance → authentification/sessions → autorisation/campagnes/rulepacks → personnages D&D & aventure → espace joueur/invitations/membres/dashboard → outils & systèmes Cats/Cyberpunk → intégration e2e, documentation & recette → **durcissement prod ready** → **authentification forte OTP** → **consolidation immédiate (dette d'audit)**.

**Jalons utiles :**
- **Jalon technique** (fin P0) : environnement PHP 8.5 reproductible, PHPUnit opérationnel, CI locale exécutable.
- **MVP reproduit** (fin P4) : D&D 5e, campagnes, rôles, fiches, aventure, espace joueur, invitations, tableau de bord, outils de base ; la dette TU P0-P6 a depuis été soldée en P9 (`T-FIX-03`/`04`).
- **V1 complète** (fin P6) : Cats et Cyberpunk, attributs de combat PNJ, initiative avancée, 11 suites e2e à cette date (13 après P10), seed complet, documentation et Docker durcis (TU P0-P6 depuis soldés en P9).
- **Prod ready** (fin P7) : image de production multi-stage, secrets externalisés, HTTPS/reverse proxy, sauvegardes SQLite, SMTP, runbook et smoke test `prod-smoke.mjs`.
- **V1.1 sécurisée** (fin P8) : 2FA TOTP activable avec codes de secours, challenge à la connexion, limitation des tentatives et suite `two-factor.mjs`.
- **Consolidation** (fin P9) : dette TU P0-P6 résorbée, partiels corrigés, validations Docker/SQLite rejouées et **DoD §7 entièrement cochée**.

---

## 1. Domaines fonctionnels

| Code | Domaine | Responsabilités | Artefacts principaux |
| --- | --- | --- | --- |
| D0 | Socle et environnement | Symfony, API Platform, SQLite, Vite, Docker, healthcheck | `composer.json`, `compose.yaml`, `config/`, `src/Kernel.php` |
| D1 | Identité et comptes | Inscription, vérification email, connexion, mot de passe oublié, emails locaux | `User`, `AuthController`, `MailService`, `EmailVerificationService`, `PasswordResetService` |
| D2 | Sessions et sécurité | JWT, refresh tokens, rotation, révocation, limitation de débit | `JwtService`, `JwtAuthenticator`, `RefreshTokenService`, `RateLimiter` |
| D3 | Autorisation par campagne | Propriétaire, co-MJ, PJ, voters, filtrage serveur des collections | `CampaignVoter`, `CharacterVoter`, `CampaignFilterExtension`, `SecurityEntitySubscriber` |
| D4 | Campagnes | CRUD, assistant de création, choix du système, verrouillage, horodatage | `Campaign`, `CampaignForm`, `CampaignsView`, `CampaignTouchSubscriber` |
| D5 | Systèmes de jeu (rulepacks) | Contrat, registre, schémas, validation, capacités, catalogue API | `src/GameSystem/`, `frontend/src/systems/`, `GameSystemController` |
| D6 | Personnages | D&D 5e, Donjons & Chatons, Cyberpunk RED, édition par section, notes | `Character`, vues et formulaires par système |
| D7 | Aventure | Scènes, PNJ, quêtes, journal de session, assignation PNJ ↔ scènes | `Npc`, `Scene`, `Quest`, `Note`, `AdventureView`, `AdventureForms` |
| D8 | Tableau de bord et capacités | Vue d'ensemble, compteurs, agrégation des sorts/talents/cyberware | `CampaignStatsController`, `DashboardView`, `AbilitiesView` |
| D9 | Outils de table | Dés D&D, jet 3D6 Cats, jet d10 Cyberpunk, initiative | `ToolsView`, état local par campagne |
| D10 | Invitations et membres | QR/lien, aperçu public, acceptation, rôles, retrait, assignation de fiches | `CampaignInvitation`, `CampaignMembership`, `InvitationController`, `CampaignMembersController` |
| D11 | Persistance et données | Entités, migrations, cascades, seeds, comptes de démonstration | `src/Entity/`, `migrations/`, `data/seed*.json`, `SeedCommand` |
| D12 | Frontend et UX | Routage hash, contexte, client API, composants, thème sombre, impression | `frontend/src/`, `public/index.html`, `styles.css` |
| D13 | Qualité et exploitation | Tests e2e, documentation, sécurité, Docker, logs, sauvegarde | `tests/e2e/`, `README.md`, `SPECIFICATIONS.md`, `var/log/` |
| D14 | Production & déploiement | Build reproductible, image prod multi-stage, secrets, Nginx/PHP-FPM, HTTPS, sauvegardes, SMTP, monitoring, runbook | `Dockerfile.prod`, `compose.prod.yaml`, `docker/nginx.conf`, `bin/backup-db`, `bin/restore-db`, `docs/runbook-prod.md` |
| D15 | Authentification forte (OTP/TOTP) | Secret TOTP chiffré, challenge à la connexion, codes de secours, anti-rejeu, limitation, notifications | `TwoFactorService`, `TwoFactorController`, `TwoFactorRecoveryCode`, `TwoFactorView.jsx` |

**Points structurants constatés :**

- Le noyau ne connaît qu'une interface `GameSystemInterface` et un registre ; chaque système apporte son schéma et ses règles.
- Les rôles métier ne sont **pas** dans le JWT : ils sont recalculés à chaque requête via `Campaign.owner` et `CampaignMembership`.
- Les collections sont filtrées côté serveur, pas seulement par l'interface.
- SQLite n'applique pas les clés étrangères : les cascades et purges sont portées par l'ORM et doivent être testées.
- Le frontend duplique volontairement un catalogue minimal de systèmes pour adapter la navigation sans attendre l'API.
- La production reste **mono-instance** : SQLite + volume persistant, une seule instance applicative ; le basculement vers un SGBD serveur reste hors périmètre.
- Le refresh token ne transite **jamais** par JavaScript : cookie `HttpOnly`/`Secure`/`SameSite=Strict` sur `/api/auth`, tandis que l'access token JWT reste en mémoire dans le bundle. Un `Origin` hostile est rejeté sur tous les endpoints d'authentification concernés.
- La 2FA retenue est **TOTP** (RFC 6238, SHA-1, 6 chiffres, 30 s, fenêtre ±1) avec secret chiffré au repos et codes de secours hashés ; WebAuthn et SMS sont hors périmètre.

---

## 2. Personas

| Persona | Code | Contexte | Objectifs | Contraintes / besoins |
| --- | --- | --- | --- | --- |
| Visiteur | `VIS` | Arrive sans compte, souvent via un lien ou un QR d'invitation | Comprendre la campagne proposée, créer un compte, vérifier son email, rejoindre | Aperçu public sans données sensibles, parcours d'inscription clair, aucune énumération de comptes |
| Joueur (PJ) | `PJ` | Membre d'une ou plusieurs campagnes ; peut être MJ ailleurs | Consulter ses fiches, jouer ses sorts/capacités, tenir ses notes, accepter une fiche proposée | Lecture seule hors notes du joueur et actions de jeu ; ne voit ni les notes MJ, ni les fiches des autres |
| MJ propriétaire | `MJ` | Crée et possède une ou plusieurs campagnes | Préparer et animer les parties, gérer tout le contenu, inviter, assigner les fiches, gérer les membres | Accès complet ; seul à pouvoir supprimer une campagne et gérer les rôles |
| Co-MJ | `CO` | Membre promu par le propriétaire | Co-animer, gérer le contenu, inviter, assigner des fiches | Même accès que le propriétaire sur le contenu, mais pas de suppression de campagne ni de gestion des membres |
| Développeur / mainteneur | `DEV` | Fait évoluer l'application, ajoute un système ou un test | Comprendre le noyau, ajouter un rulepack, rejouer les tests | Architecture extensible, seed reproductible, documentation à jour |
| Exploitant | `OPS` | Déploie et surveille l'instance en production | Build reproductible, secrets, HTTPS, sauvegardes, monitoring, runbook | Aucun secret versionné, instance SQLite unique, fenêtres de maintenance documentées |

### 2.1 Matrice des droits par domaine

| Domaine | Visiteur | PJ | Co-MJ | Propriétaire |
| --- | --- | --- | --- | --- |
| Authentification | Inscription, vérification, login, reset | Login, refresh, logout, reset | Idem | Idem |
| Authentification forte (2FA) | — | Activer, confirmer, désactiver sa 2FA ; consulter et régénérer ses codes de secours | Idem | Idem |
| Campagnes | Aperçu d'invitation uniquement | Lire les campagnes rejointes | Lire et modifier le contenu | CRUD complet + suppression |
| Personnages | — | Lire ses fiches/propositions, créer une fiche, écrire `player_notes`, utiliser sorts/capacités | CRUD complet, recharger, assigner, proposer | Idem |
| PNJ / scènes / quêtes / notes | — | — | CRUD complet | CRUD complet |
| Tableau de bord / capacités / outils | — | — | Accès complet | Accès complet |
| Invitations | Aperçu public | Accepter | Créer, lister, révoquer | Idem |
| Membres | — | — | Lister | Lister, changer les rôles, retirer |
| Suppression de campagne | — | — | — | Oui |

---

## 3. Epics et user stories

> Format : `En tant que <persona>, je veux <action> afin de <bénéfice>.`
> Priorité : **M** = Must (MVP), **S** = Should (V1), **C** = Could (confort).
> Les critères sont volontairement courts ; ils renvoient aux détails du backlog technique (§5) et aux critères d'acceptation de `SPECIFICATIONS.md`.

### E0 — Socle et données

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-SOC-01 | En tant que DEV, je veux un socle Symfony/API Platform + SQLite + React/Vite afin de lancer l'application localement. | Build backend et frontend, `/` sert le bundle, `/api` répond. | M |
| US-SOC-02 | En tant que DEV, je veux Docker Compose et un healthcheck afin de démarrer l'environnement en une commande. | Services `app` et `frontend`, migration automatique, `GET /api/health`. | M |
| US-SOC-03 | En tant que DEV, je veux des migrations et un seed complet afin de tester tous les parcours avec des données réalistes. | 4 campagnes, 2 comptes, données D&D, Cats, Cyberpunk. | M |

### E1 — Comptes et authentification

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-AUTH-01 | En tant que visiteur, je veux m'inscrire avec email et mot de passe afin de créer mon compte. | `201` sans session, email de vérification écrit, doublon `409/422`, mot de passe haché. | M |
| US-AUTH-02 | En tant que visiteur, je veux vérifier mon email afin d'activer mon compte et être connecté. | Jeton 24 h à usage unique, `400` si invalide, paire de jetons retournée. | M |
| US-AUTH-03 | En tant qu'utilisateur, je veux me connecter afin d'accéder à mes campagnes. | `401` générique si identifiants faux, `403 code=email_not_verified` si non vérifié. | M |
| US-AUTH-04 | En tant qu'utilisateur, je veux rester connecté sans ressaisir mon mot de passe afin de travailler longtemps. | Access token 15 min, refresh 30 j, rotation, rejeu transparent sur `401`. | M |
| US-AUTH-05 | En tant qu'utilisateur, je veux me déconnecter afin de révoquer ma session côté serveur. | `sid` et refresh token révoqués, autres sessions intactes. | M |
| US-AUTH-06 | En tant qu'utilisateur, je veux réinitialiser mon mot de passe afin de récupérer mon compte. | Jeton 1 h à usage unique, toutes les sessions révoquées, nouvelle paire. | S |
| US-AUTH-07 | En tant que visiteur, je veux demander un renvoi ou un reset sans révéler l'existence du compte. | `202` constant, aucun email si compte déjà vérifié. | S |
| US-AUTH-08 | En tant que système, je veux limiter les tentatives afin de freiner les abus. | `429` + `Retry-After`, compteurs remis à zéro après succès. | S |

### E2 — Autorisation et rôles par campagne

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-AUTHZ-01 | En tant qu'utilisateur, je veux ne voir que mes campagnes afin de ne pas accéder aux données des autres. | Filtrage serveur, `campaignId` combiné au périmètre utilisateur. | M |
| US-AUTHZ-02 | En tant que propriétaire, je veux gérer entièrement ma campagne afin de l'administrer. | CRUD, membres, invitations, suppression. | M |
| US-AUTHZ-03 | En tant que co-MJ, je veux co-animer la campagne afin de seconder le propriétaire. | Même contenu, sauf suppression et gestion des membres. | S |
| US-AUTHZ-04 | En tant que PJ, je veux accéder uniquement à mes fiches et propositions afin de préserver les secrets. | Aucune fuite via collection ou `campaignId` manipulé. | M |
| US-AUTHZ-05 | En tant que propriétaire, je veux protéger mon rôle et ma place afin de ne pas perdre la campagne. | Rôle immuable, retrait refusé (`422`). | S |
| US-AUTHZ-06 | En tant que système, je veux recalculer les droits à chaque requête afin qu'un changement de rôle soit immédiat. | Rôle non figé dans le JWT, résolution via membership. | M |

### E3 — Campagnes

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-CAMP-01 | En tant que MJ, je veux créer une campagne en deux étapes afin de choisir d'abord le système de jeu. | Choix système obligatoire puis détails ; créateur = propriétaire. | M |
| US-CAMP-02 | En tant qu'utilisateur, je veux voir mes campagnes MJ et PJ séparément afin de retrouver rapidement mon espace. | Deux sections, badges propriétaire/co-MJ, ouverture adaptée. | M |
| US-CAMP-03 | En tant que MJ, je veux modifier les détails de ma campagne afin de la tenir à jour. | Titre, description, cadre, niveau, statut. | M |
| US-CAMP-04 | En tant que propriétaire, je veux supprimer ma campagne afin de nettoyer mes données. | Confirmation, cascade enfants/adhésions/invitations, `/me` reste fonctionnel. | M |
| US-CAMP-05 | En tant que MJ, je veux verrouiller le système dès qu'un personnage existe afin de préserver la cohérence. | API `422`, UI désactivée. | S |
| US-CAMP-06 | En tant que MJ, je veux voir la date de dernière activité afin de suivre la campagne. | `updated_at` rafraîchi par tout enfant, isolation par campagne. | C |

### E4 — Systèmes de jeu (rulepacks)

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-SYS-01 | En tant que MJ, je veux choisir parmi trois systèmes afin d'adapter les fiches et les outils. | Catalogue `/api/game-systems`, D&D par défaut. | M |
| US-SYS-02 | En tant que DEV, je veux ajouter un système sans modifier le noyau afin d'étendre le produit. | Interface + registre + autoconfiguration. | S |
| US-SYS-03 | En tant que système, je veux valider les données de fiche afin d'éviter les incohérences. | Erreurs `422` sur `system_data`. | M |
| US-SYS-04 | En tant qu'utilisateur, je veux que l'interface s'adapte au système afin de retrouver le bon vocabulaire. | Navigation, titres, dashboard, outils, formulaires. | S |
| US-SYS-05 | En tant que DEV, je veux des formulaires pilotés par `character_schema` afin de limiter la duplication. | Types, bornes, `max_formula`, répéteurs. | S |

### E5 — Fiches D&D 5e

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-DND-01 | En tant que MJ, je veux créer, modifier et supprimer une fiche D&D afin de gérer mes joueurs. | CRUD complet, validation, suppression confirmée. | M |
| US-DND-02 | En tant que MJ, je veux consulter une fiche complète afin de tout avoir sous les yeux. | Identité, stats, combat, sauvegardes, compétences, attaques, capacités, sorts, équipement, personnalité. | M |
| US-DND-03 | En tant que MJ, je veux éditer une seule section à la volée afin d'éviter le formulaire complet. | Crayon par panneau, `PATCH` partiel, une section à la fois. | S |
| US-DND-04 | En tant que PJ, je veux utiliser un sort ou une capacité afin de suivre mes ressources ; le MJ doit pouvoir recharger. | `used=true` par le PJ, `used=false` réservé au MJ, `403` sinon. | S |
| US-DND-05 | En tant que MJ/PJ, je veux gérer mes notes afin de garder mes secrets ou mon journal. | Notes MJ invisibles au PJ ; notes joueur éditables par le PJ seul. | M |
| US-DND-06 | En tant que MJ, je veux imprimer une fiche afin de l'avoir à table. | Styles d'impression, contrôles masqués. | C |
### E6 — Fiches Donjons & Chatons

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-CATS-01 | En tant que MJ, je veux créer un chaton via un formulaire piloté par le schéma afin d'avoir toutes les bonnes sections. | Sections, bornes `min/max`, `max_formula` cœurs/amitié, collections. | S |
| US-CATS-02 | En tant que MJ, je veux gérer qualités, cœurs et amitié afin de suivre l'état du chaton. | Costaud/Malin/Mignon 1–5, cœurs max = Costaud+Malin, amitié max = Mignon. | S |
| US-CATS-03 | En tant que MJ, je veux gérer les talents et la miagie afin de préparer les scènes. | 24 talents, 6 voies, difficulté 1–4, état utilisé. | S |
| US-CATS-04 | En tant que MJ, je veux éditer les sections et les notes afin de corriger rapidement. | Crayons par section, notes MJ inline, notes joueur en lecture. | S |
| US-CATS-05 | En tant que PJ, je veux consulter mon chaton et utiliser mes sorts afin de jouer. | Lecture seule hors notes joueur et actions de jeu. | S |
| US-CATS-06 | En tant que système, je veux valider les `system_data` Cats afin d'éviter les valeurs hors bornes. | `422` sur qualité, cœur, amitié, sort, talent. | S |

### E7 — Fiches Cyberpunk RED

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-CP-01 | En tant que MJ, je veux créer et éditer une fiche Cyberpunk via une modale complète afin de gérer l'équipe. | Formulaire piloté par le schéma, au moins 20 champs. | S |
| US-CP-02 | En tant que MJ/PJ, je veux suivre PV, humanité et armure afin de gérer le combat. | PV max = `10 + 5 × ceil(BODY/2)`, humanité max = `EMP × 10`. | S |
| US-CP-03 | En tant que MJ, je veux gérer compétences, armes, cyberware et rôle afin de construire le personnage. | 23 compétences, 10 rôles, coût d'humanité du cyberware. | S |
| US-CP-04 | En tant que PJ, je veux consulter ma fiche et ajuster mes PV/humanité afin de jouer. | Notes MJ masquées, notes joueur éditables. | S |
| US-CP-05 | En tant que système, je veux valider les données Cyberpunk afin d'éviter les incohérences. | `422` sur caractéristique hors 1–10, PV/humanité/rôle/compétence. | S |

### E8 — Espace joueur et propositions

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-PJ-01 | En tant que PJ, je veux voir mes campagnes et mes fiches afin de rejoindre rapidement une partie. | Ouverture directe si une fiche, liste sinon. | M |
| US-PJ-02 | En tant que PJ, je veux créer plusieurs fiches dans une campagne afin de gérer principal, familier ou compagnon. | Plusieurs fiches par campagne. | S |
| US-PJ-03 | En tant que PJ, je veux consulter ma fiche en lecture seule et écrire mes notes afin de ne pas casser les données du MJ. | Aucun crayon, notes MJ invisibles, `player_notes` seul champ libre. | M |
| US-PJ-04 | En tant que PJ, je veux accepter ou refuser une fiche proposée afin de choisir mon personnage. | Acceptation = `player`, refus = `proposedTo=null`. | S |
| US-PJ-05 | En tant que PJ, je veux ne pas pouvoir réassigner ou supprimer une fiche afin de respecter les règles. | `403` côté API, contrôles absents côté UI. | M |
| US-PJ-06 | En tant que MJ, je veux proposer, assigner ou libérer une fiche afin de placer les joueurs. | Proposer, assigner immédiatement, libérer, cible membre. | S |

### E9 — Aventure

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-ADV-01 | En tant que MJ, je veux gérer la trame de scènes afin de préparer la session. | CRUD, statuts `planned/active/done`, contenu, lieu, ordre. | M |
| US-ADV-02 | En tant que MJ, je veux réordonner les scènes afin de suivre le déroulé. | `order_index` persisté, `/api/scenes/reorder`. | M |
| US-ADV-03 | En tant que MJ, je veux gérer les PNJ afin de préparer les rencontres. | Rôle, attitude, description, secrets MJ, lieu. | M |
| US-ADV-04 | En tant que MJ, je veux des attributs de combat optionnels afin de gérer les PNJ combattants ou non. | PV nullables, capacités, résistances, immunités, validation. | S |
| US-ADV-05 | En tant que MJ, je veux assigner des PNJ à plusieurs scènes afin de réutiliser mes personnages. | N:N, `npc_ids`/`scene_ids`, même campagne, purge à la suppression. | S |
| US-ADV-06 | En tant que MJ, je veux gérer les quêtes afin de suivre les objectifs. | Statuts `open/active/done/failed`, récompense, notes. | M |
| US-ADV-07 | En tant que MJ, je veux tenir un journal de session afin de conserver la mémoire de la campagne. | Notes datées, tri par date décroissante. | M |
| US-ADV-08 | En tant que MJ, je veux supprimer sans orphelins afin de garder une base saine. | Cascades ORM, `updated_at`, jointures purgées. | S |

### E10 — Tableau de bord et capacités

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-DASH-01 | En tant que MJ, je veux voir l'état de la campagne afin de reprendre la partie en un coup d'œil. | Compteurs, scène en cours, groupe, quêtes actives, dernière note. | M |
| US-DASH-02 | En tant que MJ, je veux voir les capacités du groupe afin de préparer les encounters. | Agrégation, filtre personnage/type/recherche. | S |
| US-DASH-03 | En tant que MJ, je veux exporter la campagne complète afin de sauvegarder ou réutiliser les données. | `GET /api/campaigns/{id}/full`. | C |
| US-DASH-04 | En tant que système, je veux adapter les indicateurs afin d'afficher PV, cœurs ou humanité. | Dashboard dépendant du rulepack. | S |

### E11 — Outils de table

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-TOOL-01 | En tant que MJ, je veux lancer des dés D&D afin de résoudre les actions. | d4 à d100, nombre, modificateur, historique. | M |
| US-TOOL-02 | En tant que MJ, je veux faire un jet 3D6 Cats afin de résoudre les qualités. | Avantage/désavantage, succès ≤ qualité, triples. | S |
| US-TOOL-03 | En tant que MJ, je veux faire un jet Cyberpunk afin de résoudre les compétences. | d10 + stat + compétence vs DV, critique explosif, fumble. | S |
| US-TOOL-04 | En tant que MJ, je veux suivre l'initiative afin de gérer les combats. | Groupe en un clic, PNJ, round/tour, PV. | S |
| US-TOOL-05 | En tant que MJ, je veux corriger les scores afin de saisir des jets faits hors application. | Édition inline, re-tri, `currentId` conservé. | S |
| US-TOOL-06 | En tant que MJ, je veux retrouver l'initiative par campagne afin de ne pas mélanger les combats. | `localStorage` par campagne, PNJ de la campagne uniquement. | C |

### E12 — Invitations et membres

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-INV-01 | En tant que MJ, je veux générer un QR/lien d'invitation afin de faire entrer des joueurs. | Usage unique ou réutilisable, 7 j par défaut, URL `#/invite/{token}`. | M |
| US-INV-02 | En tant que visiteur, je veux voir un aperçu public afin de savoir où j'arrive. | Titre, système, nom du MJ ; aucune donnée sensible. | M |
| US-INV-03 | En tant qu'utilisateur, je veux accepter une invitation afin de rejoindre la campagne. | Membership `player`, idempotent, invitations invalides `410`. | M |
| US-INV-04 | En tant que MJ, je veux lister et révoquer les invitations afin de garder le contrôle. | Liste active, révocation, expiration. | S |
| US-MEM-01 | En tant que MJ, je veux voir les membres et les fiches afin de gérer la table. | Modale « Membres & fiches », propriétaire en tête. | S |
| US-MEM-02 | En tant que propriétaire, je veux changer les rôles et retirer un membre afin d'administrer la table. | `PATCH/DELETE`, protections owner, libération des fiches. | S |
| US-MEM-03 | En tant que MJ, je veux assigner ou libérer une fiche afin de la confier à un joueur. | Sélecteur de membre, fiche libre supprimable. | S |
| US-MEM-04 | En tant que co-MJ, je veux consulter les membres sans les gérer afin de seconder sans dépasser mes droits. | Liste visible, `403` sur `PATCH/DELETE`. | S |

### E13 — Qualité, documentation, exploitation

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-QA-01 | En tant que DEV, je veux des suites e2e afin de vérifier les parcours critiques. | 9 suites V1 (420 contrôles), puis 2 suites en P7/P8 (74 contrôles : 22 + 52) ; serveur isolé, seeds par suite. | S |
| US-QA-02 | En tant que DEV, je veux un seed complet afin de démontrer et tester l'application. | 4 campagnes, 2 comptes, données cohérentes par système. | M |
| US-QA-03 | En tant que DEV, je veux une documentation à jour afin de reprendre le projet. | README, SPECIFICATIONS, Backlog, OpenAPI. | S |
| US-QA-04 | En tant qu'utilisateur, je veux une UI responsive et imprimable afin d'utiliser l'app en table. | Thème sombre, mobile, impression des fiches. | C |
| US-QA-05 | En tant qu'exploitant, je veux healthcheck, logs et commandes de diagnostic afin de dépanner. | `/api/health`, `var/log/`, `cache:clear`, vérifications curl. | S |

### E14 — Préparation du mode prod ready

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-PROD-01 | En tant qu'OPS, je veux un build frontend reproductible afin de servir le bundle depuis `public/build`. | `npm ci && npm run build` en Node 26.13.1, artefacts `app.js`/`app.css`, `/` sert le build (`200`). | M |
| US-PROD-02 | En tant qu'OPS, je veux une image Docker de production afin de déployer sans monter le code source. | Multi-stage (build Node 26.13.1 + Composer `--no-dev`, runtime PHP 8.5 FPM/Nginx), `APP_ENV=prod`, `APP_DEBUG=0`, `display_errors=Off`. | M |
| US-PROD-03 | En tant qu'OPS, je veux externaliser la configuration et les secrets afin de ne jamais en versionner. | `JWT_SECRET`, `APP_SECRET`, `APP_URL`, `MAIL_FROM`, `DATABASE_URL` par environnement ; `.env.local.php` ignoré ; secret par défaut refusé. | M |
| US-PROD-04 | En tant qu'OPS, je veux un reverse proxy et PHP-FPM avec `public/` pour document root afin de servir l'application en HTTPS. | Rewrite vers `index.php`, statiques `/build/*` servis directement, `/api/health` et `/api/docs` accessibles. | M |
| US-PROD-05 | En tant qu'OPS, je veux persister et sauvegarder la base SQLite afin de ne pas perdre les campagnes. | Volume `data/` durable, procédure de copie à froid et de restauration documentée et testée, une seule instance writer. | M |
| US-PROD-06 | En tant qu'OPS, je veux un seed de production sans comptes de démonstration afin d'éviter des accès connus. | `app:seed` prod ne crée pas `mj@exemple.test`/`pj@exemple.test`, aucune donnée de démo exposée, migrations seules au démarrage. | M |
| US-PROD-07 | En tant qu'utilisateur, je veux un envoi d'email SMTP réel afin de recevoir mes liens de vérification et de reset. | `MAILER_DSN`, templates texte, fallback local `var/mail/` conservé en dev uniquement. | S |
| US-PROD-08 | En tant qu'utilisateur, je veux des sessions et des en-têtes durcis afin de limiter le risque XSS. | Revue `localStorage` vs cookie `HttpOnly`/`Secure`/`SameSite` (CSRF si cookie), HSTS, CSP, `X-Content-Type-Options`. | S |
| US-PROD-09 | En tant qu'OPS, je veux logs, monitoring, runbook et rollback afin d'exploiter et dépanner l'instance. | Logs stderr niveau prod, rotation, alertes 5xx/429, smoke test post-déploiement, procédure de retour arrière. | S |
| US-PROD-10 | En tant qu'OPS, je veux valider les performances locales afin de dimensionner l'instance. | Index SQLite, `cache:warmup`, budget de réponse sur `/api/me` et `/api/campaigns/{id}/overview`. | C |

### E15 — Double authentification par OTP

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-2FA-01 | En tant qu'utilisateur, je veux activer la 2FA TOTP afin de protéger mon compte. | Secret base32 généré côté serveur et chiffré au repos, URI `otpauth://`, QR code local via `qrcode`. | M |
| US-2FA-02 | En tant qu'utilisateur, je veux confirmer l'activation par un code afin de ne pas me verrouiller. | Code 6 chiffres, fenêtre ±1 (30 s), anti-rejeu par compteur, activation effective seulement après confirmation. | M |
| US-2FA-03 | En tant qu'utilisateur, je veux saisir mon code OTP à la connexion afin de terminer ma session. | Challenge courte durée non-JWT après mot de passe valide, aucun access token émis avant vérification, `POST /api/auth/2fa/verify` échange la paire de jetons. | M |
| US-2FA-04 | En tant qu'utilisateur, je veux désactiver la 2FA avec mon mot de passe et un code afin d'éviter une prise de contrôle. | Mot de passe + code obligatoires, révocation des sessions, notification par email. | M |
| US-2FA-05 | En tant qu'utilisateur, je veux des codes de récupération afin de retrouver l'accès sans mon téléphone. | 10 codes à usage unique stockés en SHA-256, affichage unique à la génération, régénération possible. | S |
| US-2FA-06 | En tant que système, je veux limiter les tentatives de code afin de bloquer le brute-force. | 5 essais / 5 min par utilisateur + IP, `429` + `Retry-After`, compteur remis à zéro après succès. | M |
| US-2FA-07 | En tant qu'utilisateur, je veux voir l'état de ma 2FA dans mon profil afin de savoir si mon compte est protégé. | `/api/me` expose `two_factor_enabled` et `two_factor_configured_at`, jamais le secret ; vue profil dédiée. | S |
| US-2FA-08 | En tant qu'utilisateur, je veux être notifié des changements de 2FA afin de détecter une activité suspecte. | Emails activation/désactivation/régénération avec lien « ce n'est pas moi ». | S |
| US-2FA-09 | En tant qu'utilisateur, je veux réinitialiser ma 2FA via le mot de passe oublié afin de récupérer mon compte. | Reset révoque la 2FA, force la reconfiguration à la prochaine connexion, révoque toutes les sessions. | S |
| US-2FA-10 | En tant que DEV, je veux des tests dédiés afin de fiabiliser le parcours 2FA. | TU secret/chiffrement/fenêtre/anti-rejeu/codes de secours/rate limit, suite e2e `two-factor.mjs` verte. | M |

### E16 — Socle de données MySQL (évolution post-V1)

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-DB-01 | En tant que DEV, je veux un conteneur MySQL de développement afin de travailler sur un SGBD serveur. | Service `mysql` dans `compose.yaml`, image et credentials de dev non versionnés, volume nommé, healthcheck, démarrage `app` après healthy. | S |
| US-DB-02 | En tant que DEV, je veux une configuration Doctrine compatible MySQL afin de basculer sans réécrire le modèle. | `DATABASE_URL` par environnement, migrations exécutables sur MySQL et SQLite, types/JSON/index/cascades vérifiés. | M |
| US-DB-03 | En tant que DEV, je veux migrer les données SQLite existantes vers MySQL afin de conserver les campagnes. | Export/import reproductible, contrôle des comptages et des relations, rollback documenté, aucun seed automatique. | M |
| US-DB-04 | En tant que DEV, je veux des tests et une procédure de bascule afin de sécuriser le changement de SGBD. | TU configuration/migration, intégration sur les repositories critiques, README et runbook mis à jour. | S |

### E17 — Illustrations d'aventure (évolution post-V1)

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-ILL-01 | En tant que MJ, je veux joindre une image à une scène afin d'illustrer le déroulé de la session. | Upload, aperçu, remplacement, suppression, légende, rattaché à la campagne. | S |
| US-ILL-02 | En tant que MJ, je veux illustrer un lieu, un PNJ ou un objet afin de retrouver visuellement mes préparations. | Type d'illustration renseigné (`lieu`/`pnj`/`objet`/`autre`), liaison optionnelle au PNJ, multi-visuels par scène. | S |
| US-ILL-03 | En tant que système, je veux stocker les images en sécurité afin d'éviter les fichiers orphelins ou les accès croisés. | Validation MIME/taille/dimensions, stockage hors base, noms opaques, droits MJ/co-MJ à l'écriture, lecture PJ selon les règles de campagne, nettoyage à la suppression. | M |
| US-ILL-04 | En tant que DEV, je veux des tests sur l'illustration afin de fiabiliser le parcours. | TU validation et stockage, intégration isolation par campagne, e2e upload/aperçu/suppression. | S |

### E18 — PNJ alignés sur les fiches joueurs (évolution post-V1)

| ID | Story | Critères clés | Prio |
| --- | --- | --- | --- |
| US-NPC-01 | En tant que MJ, je veux savoir quelles propriétés d'une fiche joueur manquent aux PNJ afin de cadrer l'alignement. | Matrice par système D&D/Cats/Cyberpunk, propriétés existantes/manquantes/optionnelles, comportement des champs vides documenté. | M |
| US-NPC-02 | En tant que MJ, je veux renseigner ces propriétés sans être obligé de toutes les remplir afin de garder des PNJ légers. | Champs nullables/optionnels, aucun nouveau champ obligatoire, validation par rulepack, seeds existants compatibles. | S |
| US-NPC-03 | En tant que DEV, je veux des tests sur cet alignement afin d'éviter les régressions aventure/initiative. | TU modèle/validation, e2e édition partielle, affichage des valeurs absentes, droits et secrets MJ préservés. | S |

---

## 4. Rétro-planning observé (historique Git)

Le dépôt a été construit en **11 jours calendaires** (04/11 → 14/11/2026), avec 46 commits. Les tests e2e ont été versionnés tardivement, après l'auth et les premiers parcours.

| Date | Commit(s) marquants | Fonctionnalités livrées | Domaine |
| --- | --- | --- | --- |
| 04/11 | `55d65c1`, `cbcf0fa` | POC, migration Docker/PHP 8.5 | Socle |
| 06/11 | `a68fdc8`, `d87b9c0` | Pivot multi-systèmes, frontend React, specs | Architecture |
| 07/11 | `5b4c07c`, `208e67c` | Authentification, visibilité par utilisateur, invitations, notes MJ | Auth / AuthZ |
| 08/11 | `c6808d0`, `312007e` | Initiative, correctifs de rechargement | Outils |
| 09/11 | `f88d430`, `b49cd9c` | Boutons d'édition, notes MJ inline | Fiches |
| 10/11 | `82779cd` | Édition à la volée, notes joueur | Fiches |
| 12/11 | `de199c6` → `5333d04` | PNJ ↔ scènes, attributs PNJ, initiative PNJ/édition, schéma Cats, horodatage campagne, refresh tokens | Aventure / Sécurité |
| 13/11 | `f0cb770` → `40db811` | Vérification email, reset, rate limit, e2e, co-MJ/membres, Cyberpunk | Auth / Membres / Rulepacks |
| 14/11 | `a557ddb` → `43f7f2b` | Intégration Cyberpunk, tests, documentation | Rulepacks / Qualité |

**Lecture pour la reproduction :** l'ordre observé est globalement bon, mais les tests et la documentation sont arrivés en fin de cycle. Le plan cible ci-dessous les répartit à chaque phase et ajoute un buffer de recette.

---

## 5. Rétro-planning cible réorganisé (chaîne de dépendance)

Hypothèses : **27 jours ouvrés**, **~39 j-h**, binôme back/front recommandé sur les lots parallélisables. En solo, prévoir 40 à 48 jours ouvrés. Les phases P7/P8 s'ajoutent après la recette V1 : P7 durcit l'exposition réelle, P8 s'appuie sur la configuration SMTP et les secrets livrés en P7. La phase P10 recense les évolutions demandées après la clôture P9 : ses trois lots ont été livrés le 23/11/2026 sur leurs propres preuves.
**Règle qualité transverse :** chaque tâche de feature backend est accompagnée de ses **tests unitaires versionnés dans le même lot/commit logique** ; les tests e2e consolident les parcours au fil de l'eau et en P6.

| Phase | Fenêtre | Durée | Objectif | Stories | Livrables tests | Jalon de sortie |
| --- | --- | --- | --- | --- | --- | --- |
| P0 — Infrastructure dev & outillage (PHP 8.5) | J-21 → J-19 | 2 j | Environnement reproductible, socle Symfony/API Platform, React/Vite, Docker, qualité | E0 | PHPUnit configuré, premier smoke test unitaire, harnais e2e prêt | `php -v`=8.5, app démarre, `phpunit` et build front verts |
| P1 — Noyau métier & persistance | J-19 → J-17 | 2 j | Entités, relations, migrations, repositories, seed, services de base | E0, D11 | **Tests unitaires** entités/repositories/services/subscriber de base | `app:seed` OK, modèle et cascades couverts par tests |
| P2 — Authentification & sessions | J-17 → J-14 | 3 j | Inscription, vérification, login, refresh, logout, reset, rate limit, vues auth | E1 | **Tests unitaires** JWT/tokens/services/rate limit + e2e auth progressifs | Parcours visiteur → session vérifiée, tests domaine auth verts |
| P3 — Autorisation, campagnes & rulepacks | J-14 → J-10 | 4 j | Voters, filtrage, CRUD campagnes, contrat rulepack/registre/validation | E2, E3, E4 | **Tests unitaires** voters/filter/registry/systèmes/validation | Périmètres distincts, rulepack D&D validé par tests |
| P4 — Personnages D&D & aventure | J-10 → J-6 | 4 j | Fiches D&D, notes, PNJ/scènes/quêtes/journal, shell/navigation | E5, E9, D12 | **Tests unitaires** métier Character/aventure + e2e aventure/D&D ciblés | Campagne D&D jouable de bout en bout |
| P5 — Espace joueur, invitations, membres, dashboard & outils | J-6 → J-2 | 4 j | Parcours PJ, invitations/QR, membres, dashboard/capacités, outils & initiative | E8, E10, E11, E12 | **Tests unitaires** invitations/membres/agrégation/logique outils + e2e flux | PJ rejoint par QR, gestion membres et outils opérationnels |
| P6 — Multi-systèmes Cats/Cyberpunk, intégration e2e & recette | J-2 → J0 | 2 j | Cats, Cyberpunk, consolidation e2e, docs, durcissement, recette | E6, E7, E13 | **Tests unitaires** rulepacks Cats/Cyberpunk + 9 suites e2e complètes | V1 complète : 3 systèmes, tests verts, doc et recette OK |
| P7 — Préparation du mode prod ready | J0 → J+3 | 3 j | Image multi-stage, secrets, Nginx/PHP-FPM, HTTPS, sauvegardes, SMTP, monitoring, runbook | E14, D14 | **Tests unitaires** config/seed prod + suite `prod-smoke.mjs` | Prod ready : image déployable, smoke test vert, aucun secret ni compte démo |
| P8 — Double authentification par OTP | J+3 → J+6 | 3 j | TOTP, challenge à la connexion, codes de secours, rate limit, notifications, reset | E15, D15 | **Tests unitaires** `TwoFactorService`/rate limit + suite `two-factor.mjs` | V1.1 sécurisée : 2FA activable et récupérable, 11 suites e2e vertes |
| P9 — Consolidation immédiate (dette d'audit) | J+6 → J+8 | 2 j | Solder les TU manquants P0-P6, corriger les partiels frontend, compléter docs/recette et rejouer les validations d'exécution | E0, E13, E14, E15 | TU auth/domaine/rulepacks + rejeu des 11 suites e2e, `prod-smoke` et banc de charge | Definition of Done §7 entièrement cochée |
| P10 — Évolutions post-V1 (lots A/B/C livrés) | Livré | 23/11/2026 | Passer le dev à MySQL, illustrer les scènes, aligner les PNJ sur les propriétés de fiche joueur en optionnel | E16, E17, E18 | TU configuration/migration/validation + intégration MySQL et e2e illustrations/PNJ | Lots `T-DB-*`/`T-ILL-*`/`T-NPC-*` livrés et cochés sur preuves |

### 5.1 Chaîne de dépendance logique

```text
P0 Infra PHP 8.5 + outillage (PHPUnit, build, Docker, harnais)
  └── P1 Noyau métier & persistance (entités, migrations, seeds) + TU domaine
        └── P2 Auth & sessions (identité, tokens, reset, rate limit) + TU domaine
              └── P3 Autorisation, campagnes & rulepacks (droits, CRUD, contrat système) + TU domaine
                    ├── P4 D&D & aventure (contenu jouable, shell) + TU domaine
                    │     └── P5 PJ, invitations, membres, dashboard, outils + TU domaine
                    │           └── P6 Cats/Cyberpunk + intégration e2e complète + recette
                    │                 └── P7 Prod ready (image, secrets, SMTP, HTTPS, sauvegardes)
                    │                       └── P8 2FA TOTP (challenge, codes de secours, rate limit)
                    │                             └── P9 Consolidation immédiate (dette TU, validations, clôture DoD)
                    └───────────┘ (P5 dépend aussi des capacités/règles posées en P3/P4)
```

**Dépendances clés :**
- P0 est un prérequis bloquant : aucune feature sans runtime PHP 8.5 et suite de tests exécutable.
- P1 précède P2+ : pas d'auth ni de droits sans `User`, tokens persistés et repositories.
- P2 précède P3 : les voters/collections filtrées s'appuient sur l'utilisateur authentifié.
- P3 précède P4/P5 : campagnes, droits et contrat rulepack conditionnent tout contenu métier.
- P4 précède P5 : l'espace joueur, invitations et dashboard exploitent personnages/aventure.
- P6 étend le contrat validé en P3/P4/P5 aux systèmes Cats/Cyberpunk puis consolide l'intégration.
- P6 précède P7 : on durcit une version fonctionnelle et recettée, pas un chantier ouvert.
- P7 précède P8 : la 2FA a besoin des secrets externalisés, du transport SMTP et de la configuration prod validée (notamment le stockage chiffré du secret TOTP).
- P8 réutilise le `RateLimiter` (P2), `MailService` (P2/P7) et le client API avec refresh (P2) : aucune nouvelle couche d'infrastructure.
- P9 est **immédiat après P8** : il ne livre pas de feature, mais solde la dette d'audit (TU, partiels, docs) et les validations d'exécution avant toute évolution.

### 5.2 Parallélisation recommandée

| Lot | Backend | Frontend | Peut démarrer après | Tests versionnés avec le lot |
| --- | --- | --- | --- | --- |
| Infra/outillage | PHP 8.5, Composer, Symfony, Doctrine, PHPUnit | Vite/React, scripts npm | — | Smoke tests, bootstrap PHPUnit |
| Noyau/persistance | Entités, migrations, repos, seed | Modèles/clients de base | P0 | TU entités, règles métier, subscriber/cascades |
| Auth | JWT, refresh, reset, mail local, rate limit | Vues auth, client API/token refresh | P1 | TU services auth/sécurité |
| AuthZ/Campagnes | Voters, filtre, CRUD campagnes | Campagnes, assistant, badges | P2 | TU voters, filtre, règles campagne |
| Rulepacks | Interface, registre, D&D, validation | Catalogue, rendu schéma générique | P1 (contrat) / P3 (intégration) | TU registry, schémas, validation |
| D&D/Aventure | Character, PNJ, scènes, quêtes, notes | Fiches, aventure, shell | P3 | TU métier + e2e parcours ciblés |
| PJ/Invitations/Membres/Dashboard | Propositions, invitations, memberships, stats | Espace PJ, modales, dashboard, capacités | P4 (+P2) | TU services/agrégation + e2e flux |
| Outils | Logique jets/initiative (services/helpers) | UI outils, persistance locale | P3 | TU calculs/règles outils |
| Cats/Cyberpunk | Systèmes, validation, seed | Formulaires/fiches par système | P3, P4 | TU rulepacks + e2e systèmes |
| Recette | Sécurité, perfs locales, Docker final | Responsive/impression | P5, P6 partiel | 9 suites e2e, checklist manuelle |
| Prod ready | Image multi-stage, entrypoint prod, Nginx/PHP-FPM, SMTP, sauvegardes, monitoring | Écran de maintenance, assets de build, vérification du bundle servi | P6 | TU config/seed prod + `prod-smoke.mjs` |
| 2FA OTP | Migration, `TwoFactorService`, challenge, codes de secours, rate limit, emails | `TwoFactorView`, QR, saisie du code, état profil, gestion des codes | P7 (+ P2) | TU TOTP/rate limit + `two-factor.mjs` |

### 5.3 Règles de gestion du planning

- **PHP 8.5 d'abord** : version PHP figée et vérifiée dans Docker, CI locale et documentation avant P1.
- **Tests unitaires au fil de l'eau** : aucun domaine n'est « terminé » sans ses tests unitaires versionnés et exécutables (`vendor/bin/phpunit` ou script équivalent).
- **Un seul propriétaire du schéma** : le backend expose `character_schema`, le frontend le consomme ; toute nouvelle règle passe par le rulepack et ses tests.
- **Pas de fonctionnalité sans droit serveur** : toute vue MJ est doublée d'un voter/contrôle serveur et de tests associés.
- **Seed après chaque migration** : vérifier les campagnes/comptes impactés avant de clore une phase.
- **E2E incrémentales** : ajouter/adapter les suites e2e dès que le parcours est stable ; P6 consolide et fiabilise.
- **Buffer** : 10 à 15 % du temps pour régressions SQLite/cascades, compatibilité PHP 8.5 et stabilisation e2e.
- **Prod avant 2FA** : aucun secret de production ni compte de démonstration ne doit rester accessible avant d'ajouter un second facteur.
- **2FA sans verrouillage** : activation confirmée par code, codes de secours et interaction avec le reset de mot de passe sont livrés dans le même lot ; un utilisateur ne doit jamais être bloqué par une activation incomplète.

---
## 6. Backlog de reproduction détaillé (réorganisé)

> Chaque tâche est actionnable et rattachée à une ou plusieurs stories. Les identifiants `T-*` servent de référence pour un import Jira/Linear/GitHub Projects.
> **Règle :** pour chaque domaine backend, les tâches `T-*-UT-*` (tests unitaires) sont livrées et versionnées avec les tâches de feature du même domaine.
> **État audité le 22/11/2026, complété le 23/11/2026 :** `[x]` = livré (preuve statique dans le dépôt) ; `[ ]` = partiel, manquant ou non démarré (précision en fin de ligne). La dette de couverture `T-*-UT-*` des phases P0-P8 a été soldée en P9 (`T-FIX-03`/`04`) et les tâches P10 sont toutes cochées (lots A/B/C livrés) : aucune case ne reste ouverte.
> Les validations d'exécution (SQLite/`pdo_sqlite`, Node 26, Docker) ont été rejouées à la clôture P9 puis après chaque lot P10 — voir §6 et §7. Les mentions « daemon indisponible » des phases P7/P8 sont historiques : le socket est accessible via `sudo`.

### Phase 0 — Infrastructure dev & outillage qualité, PHP 8.5 (J-21 → J-19, 2 j)

**Objectif :** disposer d'un environnement de développement reproductible basé sur PHP 8.5, avec outillage de build, tests unitaires et harnais e2e prêts avant toute feature métier.

- [x] `T-INFRA-01` — Standardiser le runtime **PHP 8.5** : image Docker, `docker/php.ini`, version CLI/FPM, extensions requises (ctype, iconv, sqlite/pdo_sqlite, intl si besoin, dom, mbstring, xml). (`US-SOC-01`, `US-SOC-02`)
- [x] `T-INFRA-02` — Initialiser le projet Symfony 7.4 / API Platform 4.1 et déclarer les dépendances : Doctrine ORM/migrations, Security, Validator, Serializer, ExpressionLanguage. (`US-SOC-01`)
- [x] `T-INFRA-03` — Configurer `.env` / `.env.local` / `.env.test` : `APP_ENV`, `APP_URL`, `JWT_SECRET`, `DATABASE_URL=sqlite`, `MAIL_FROM`, quotas rate limit ; compléter `.gitignore`. (`US-SOC-01`)
- [x] `T-INFRA-04` — Configurer API Platform : JSON-LD, pagination désactivée, OpenAPI 3.1, Swagger UI, ReDoc, stateless, en-têtes `Vary`. (`US-SOC-01`)
- [x] `T-INFRA-05` — Configurer Doctrine SQLite, mapping, namespaces de tests, base de test dédiée et dossier `migrations/`. (`US-SOC-01`, `US-SOC-03`)
- [x] `T-INFRA-06` — Mettre en place **PHPUnit** (compatible PHP 8.5), `phpunit.xml(.dist)`, bootstrap de test, suites `unit`/`integration`, scripts Composer (`test`, `test:unit`). (`US-QA-01`) — Soldé par `T-FIX-05` : scripts `test`, `test:unit`, `test:smoke`, `test:integration`, `test:all` et trois suites PHPUnit (`defaultTestSuite="Unit"`, `failOnEmptyTestSuite="true"`).
- [x] `T-INFRA-07` — Créer les conventions et helpers de tests unitaires : factories/builders simples, doubles/mocks, assertions communes, isolation SQLite en mémoire/fichier de test. (`US-QA-01`) — Soldé par `T-FIX-05` : `tests/Support` (`EntityIdsTrait`, `ControllerTestTrait`, `DoctrineMockTrait`, `DoctrineEventArgsTrait`), migration des assertions PHPUnit 13 et base SQLite dédiée `data/gamemaster_test<TEST_TOKEN>.db` avec rollback par test.
- [x] `T-INFRA-08` — Créer `Dockerfile`, `compose.yaml` (`app`, `frontend`), `docker/entrypoint.sh`, wrapper `bin/php` et commandes de démarrage unifiées. (`US-SOC-02`)
- [x] `T-INFRA-09` — Initialiser React 19 / Vite 8, proxy `/api`, build `public/build/app.js|css`, `public/index.html`, styles de base et scripts npm. (`US-SOC-01`)
- [x] `T-INFRA-10` — Créer `HomeController` et `HealthController` (`GET /api/health`) ; vérifier le service du bundle frontend. (`US-SOC-02`, `US-QA-05`)
- [x] `T-INFRA-11` — Poser le harnais e2e : `tests/e2e/lib/env.mjs`, `run.mjs`, serveur PHP sur port libre, seeds par suite, timeout, logs. (`US-QA-01`)
- [x] `T-INFRA-UT-01` — Versionner les premiers **tests unitaires** de fumée (ex. health/config/service wiring minimal) et valider l'exécution en PHP 8.5 local + Docker. (`US-QA-01`) — Soldé par `T-FIX-05` : `HealthControllerTest` (route/JSON) et `HealthWiringTest` (kernel, route publique, registre câblé) verts en local et dans le conteneur PHP 8.5.

### Phase 1 — Noyau métier & persistance (J-19 → J-17, 2 j)

**Objectif :** établir le modèle de données, les migrations, les repositories et le seed, avec règles métier de base couvertes par tests unitaires.

- [x] `T-DATA-01` — Créer `BaseEntity` : `id`, `created_at`, `updated_at`, callbacks, groupes de sérialisation. (`US-SOC-01`)
- [x] `T-DATA-02` — Créer les entités cœur : `User`, `Campaign`, `Character`, `Npc`, `Scene`, `Quest`, `Note`, `CampaignMembership`, `CampaignInvitation`, `RefreshToken`, `PasswordResetToken`. (`US-SOC-01`, `US-AUTH-01`, `US-CAMP-01`)
- [x] `T-DATA-03` — Modéliser les relations et contraintes : N:N `scenes_npcs`, unicité membership, cascades/`orphanRemoval` pertinentes, champs JSON et nettoyages. (`US-ADV-05`, `US-AUTHZ-02`, `US-INV-01`)
- [x] `T-DATA-04` — Générer les migrations, index et backfills nécessaires (dont `email_verified_at` historiques si applicable). (`US-SOC-03`)
- [x] `T-DATA-05` — Implémenter les repositories : recherches par campagne/propriétaire, `roleFor`, `isGameMaster`, `hasMembership`. (`US-AUTHZ-01`)
- [x] `T-DATA-06` — Créer `CampaignScopedInterface` et `CampaignTouchSubscriber` (`onFlush`, recalcul `updated_at`). (`US-CAMP-06`)
- [x] `T-DATA-07` — Rédiger les seeds JSON (4 campagnes, 2 comptes) et la commande `app:seed` (`--dnd`, `--cats`, `--cats-box`, `--cyberpunk`, `--force`, `assigned_character`). (`US-SOC-03`, `US-QA-02`)
- [x] `T-DATA-UT-01` — **Tests unitaires** `BaseEntity`/entités : timestamps, valeurs par défaut, normalisation, invariants/setters métier (`Character`, `Npc`, statuts). (`US-SOC-01`, `US-DND-01`, `US-ADV-01`) — `EntitiesTest` (14 tests, 97 assertions) : horodatages, clamps PV/XP/niveau, synchronisation `currentHp`, réindexation des listes JSON, normalisations et callback de validation.
- [x] `T-DATA-UT-02` — **Tests unitaires** `CampaignTouchSubscriber` et règles de scope/horodatage (avec doubles Doctrine adaptés). (`US-CAMP-06`) — `CampaignTouchSubscriberTest` (6 tests) : déduplication par campagne, campagnes en insertion/suppression, campagne non managée, entités non scopées, recalcul du changeSet.
- [x] `T-DATA-UT-03` — **Tests unitaires/intégration légère** repositories critiques (rôle, membership, requêtes par campagne) sur base SQLite de test. (`US-AUTHZ-01`) — **TERMINÉ le 23/11/2026** (commit `f8da641`) : `CampaignMembershipRepositoryTest` (4 tests unitaires) couvre la logique de rôle sans base ; `CampaignMembershipRepositoryIntegrationTest` (4 tests sur SQLite dédié) valide les lignes réelles, l'adhésion GM créée automatiquement pour le propriétaire, l'isolement/ordre de `findByCampaign` et les requêtes de campagnes filtrées par propriétaire ou adhésion. Intégration portée à 7 tests / 59 assertions.
- [x] `T-DATA-UT-04` — **Tests unitaires** de la commande/logiciel de seed (parsing options, idempotence/`--force` sur périmètre testable). (`US-SOC-03`) — Soldé par `T-FIX-05` : `SeedCommandTest` passe à 13 tests (options incompatibles, second run sans création, purge SQLite et reset de `sqlite_sequence`) et `SeedCommandIdempotenceTest` valide le comportement réel sur base dédiée.

### Phase 2 — Authentification et sessions (J-17 → J-14, 3 j)

**Objectif :** un visiteur peut créer un compte vérifié, se connecter, rafraîchir sa session, se déconnecter et récupérer son mot de passe.

- [x] `T-AUTH-01` — Implémenter `JwtService` HS256 sans dépendance externe : base64url, signature, vérification, claims `sub`, `email`, `iat`, `exp`, `roles`, `sid`, TTL 900 s. (`US-AUTH-03`, `US-AUTH-04`)
- [x] `T-AUTH-02` — Implémenter `JwtAuthenticator` : extraction du Bearer, validation, chargement de l'utilisateur, refus si session `sid` révoquée ou expirée, entrée `401`. (`US-AUTH-04`, `US-AUTH-05`)
- [x] `T-AUTH-03` — Configurer le firewall `stateless`, le provider email et les routes publiques (`health`, `register`, `login`, `refresh`, `logout`, `verify`, `resend`, `forgot`, `reset`, aperçu invitation). (`US-AUTH-01`)
- [x] `T-AUTH-04` — Implémenter `MailService` : écriture RFC 822 dans `var/mail/`, expéditeur `MAIL_FROM`, liens `{APP_URL}/#/...`, jamais de jeton dans les logs. (`US-AUTH-01`, `US-AUTH-06`)
- [x] `T-AUTH-05` — Implémenter `EmailVerificationService` : jeton 32 octets, SHA-256 en base, 24 h, usage unique, renvoi. (`US-AUTH-02`, `US-AUTH-07`)
- [x] `T-AUTH-06` — Implémenter `POST /api/auth/register` : validation email/mot de passe, normalisation, hachage, `201` **sans session**, `409/422` doublon. (`US-AUTH-01`)
- [x] `T-AUTH-07` — Implémenter `POST /api/auth/verify-email` et `POST /api/auth/resend-verification` : vérification + auto-login, `202` constant au renvoi. (`US-AUTH-02`, `US-AUTH-07`)
- [x] `T-AUTH-08` — Implémenter `POST /api/auth/login` : compte vérifié obligatoire, `403 code=email_not_verified`, `401` générique, paire de jetons. (`US-AUTH-03`)
- [x] `T-AUTH-09` — Implémenter `RefreshTokenService` : jeton opaque 32 octets, empreinte SHA-256, 30 j, rotation, purge > 7 j, `revokeAllForUser`. (`US-AUTH-04`, `US-AUTH-06`)
- [x] `T-AUTH-10` — Implémenter `POST /api/auth/refresh` et `POST /api/auth/logout` : rotation, révocation `sid` + refresh, idempotence. (`US-AUTH-04`, `US-AUTH-05`)
- [x] `T-AUTH-11` — Implémenter `GET /api/me` : identité + campagnes avec `role` (`gm`/`player`) et `owner` booléen. (`US-AUTHZ-01`, `US-AUTH-03`)
- [x] `T-AUTH-12` — Implémenter `PasswordResetService` et `POST /api/auth/forgot-password|reset-password` : 1 h, usage unique, invalidation des anciens jetons, révocation de toutes les sessions, nouvelle paire. (`US-AUTH-06`, `US-AUTH-07`)
- [x] `T-AUTH-13` — Implémenter `RateLimiter` : fenêtre fixe sur `cache.app`, clés hachées, seuils login/register/recovery, `429` + `Retry-After`, remise à zéro après succès. (`US-AUTH-08`)
- [x] `T-AUTH-14` — Client API frontend : `Accept: application/ld+json`, Bearer issu d'un access token conservé en mémoire, refresh token exclusivement dans le cookie `gma_refresh` (`HttpOnly`, `Path=/api/auth`, `SameSite=Strict`, `Secure` si HTTPS, `credentials: 'same-origin'`), refresh single-flight sur `401`, rejeu de la requête initiale, `204`, normalisation des erreurs, aucun jeton dans `localStorage`. (`US-AUTH-04`) — TERMINÉ via `T-PROD-09` ; libellé aligné en `T-FIX-07`.
- [x] `T-AUTH-15` — `AuthView` : connexion, inscription, écran « Vérifiez votre boîte mail », renvoi après `403`, lien mot de passe oublié, identifiants de test. (`US-AUTH-01`, `US-AUTH-03`)
- [x] `T-AUTH-16` — `VerifyEmailView`, `ForgotPasswordView`, `ResetPasswordView` : lecture du jeton dans le fragment, garde `useRef` contre le double appel, auto-login, redirection. (`US-AUTH-02`, `US-AUTH-06`)
- [x] `T-AUTH-17` — Bootstrap d'authentification dans `App.jsx` : chargement de `/me`, garde des routes protégées, redirection `#/login`, déconnexion, gestion de l'invitation en attente. (`US-AUTH-05`, `US-AUTHZ-01`)
- [x] `T-AUTH-UT-01` — **Tests unitaires** `JwtService` : émission, expiration, signature invalide, claims requis. (`US-AUTH-03`, `US-AUTH-04`) — `JwtServiceTest` : 15 tests (claims, TTL configurable, base64url, secret vide, jetons malformés/expirés/sans `exp`, signature altérée ou d'un autre secret, algo `none`, encodage et charge utile invalides).
- [x] `T-AUTH-UT-02` — **Tests unitaires** `RefreshTokenService` / `EmailVerificationService` / `PasswordResetService` : génération, hash, expiration, usage unique, rotation/révocation. (`US-AUTH-02`, `US-AUTH-04`, `US-AUTH-06`) — 3 suites dédiées : empreintes SHA-256, TTL (30 j / 24 h / 1 h), rotation avec révocation, usage unique, comptes introuvables et messages génériques.
- [x] `T-AUTH-UT-03` — **Tests unitaires** `RateLimiter` et règles de non-divulgation/comportements attendus des services auth. (`US-AUTH-07`, `US-AUTH-08`) — `RateLimiterTest` (comptage, isolation des clés/fenêtres, reset, `Retry-After`, hachage des clés, TTL du cache) et `AuthNonDisclosureTest` (réponses identiques pour emails connus/inconnus et comptes vérifiés/non vérifiés sur `resend-verification`/`forgot-password`).
- [x] `T-AUTH-E2E-01` — Amorcer/adapter suites e2e auth (`auth-refresh`, `auth-account`) au fil de la stabilisation du domaine. (`US-AUTH-02` → `US-AUTH-08`)

### Phase 3 — Autorisation, campagnes & rulepacks (J-14 → J-10, 4 j)

**Objectif :** isoler les données par campagne/rôle, livrer le CRUD campagne et poser le contrat extensible des systèmes de jeu, chaque brique couverte par tests unitaires.

- [x] `T-AUTHZ-01` — Implémenter `CampaignVoter` (`VIEW`, `EDIT`, `DELETE`, `INVITE`, `MANAGE_MEMBERS`, `VIEW_MEMBERS`) et `CharacterVoter` (toutes actions PJ/MJ/notes). (`US-AUTHZ-02`, `US-AUTHZ-03`, `US-AUTHZ-04`, `US-PJ-03`)
- [x] `T-AUTHZ-02` — Implémenter `CampaignFilterExtension` : périmètre propriétaire/co-MJ/PJ, restriction `player`/`proposedTo` pour `Character`, réponses cohérentes. (`US-AUTHZ-01`, `US-AUTHZ-04`)
- [x] `T-AUTHZ-03` — Implémenter `SecurityEntitySubscriber` : rattachements automatiques, interdictions de réassignation/suppression PJ, protections notes/rechargement. (`US-AUTHZ-05`, `US-PJ-05`, `US-DND-04`)
- [x] `T-AUTHZ-04` — Vérifier la résolution des rôles à chaque requête (source membership/owner, pas JWT). (`US-AUTHZ-06`)
- [x] `T-CAMP-01` — Exposer `Campaign` (API Platform) : CRUD, groupes, tri, sécurité. (`US-CAMP-01`)
- [x] `T-CAMP-02` — Frontend campagnes : `CampaignForm` (assistant 2 étapes) et `CampaignsView` (sections MJ/PJ, badges, suppression confirmée). (`US-CAMP-01`, `US-CAMP-02`, `US-CAMP-03`, `US-CAMP-04`) — **TERMINÉ via `T-FIX-06`** : assistant de création en 2 étapes (`dnd5e` pré-sélectionné, retour sans perte, `system` transmis), édition mono-écran avec verrouillage du système, sections « Mes campagnes de MJ » / « Campagnes où je joue » avec cumul des rôles ; `flows-auth.mjs` 34/34 et `members.mjs` 58/58.
- [x] `T-CAMP-03` — Verrouillage du système si personnage existant (validation API + UI) et robustesse suppression/cascades. (`US-CAMP-04`, `US-CAMP-05`)
- [x] `T-SYS-01` — Définir `GameSystemInterface` / `AbstractGameSystem` : identité, capacités, défauts, schéma, validation, sérialisation. (`US-SYS-02`, `US-SYS-05`)
- [x] `T-SYS-02` — Implémenter `GameSystemRegistry` (défaut `dnd5e`, catalogue, lookup). (`US-SYS-01`, `US-SYS-02`)
- [x] `T-SYS-03` — Implémenter `Dnd5eSystem` (schéma, défauts, types de capacités, collecte). (`US-SYS-01`, `US-DASH-02`)
- [x] `T-SYS-04` — Implémenter `GameSystemValidationSubscriber` et `GameSystemController` (`/api/game-systems`). (`US-SYS-01`, `US-SYS-03`)
- [x] `T-SYS-05` — Frontend rulepacks : registre `systems/*`, résolution/fallback, `CharacterSchemaFields.jsx`, adaptation navigation/titres selon système. (`US-SYS-04`, `US-SYS-05`)
- [x] `T-AUTHZ-UT-01` — **Tests unitaires** `CampaignVoter` et `CharacterVoter` : matrice de droits propriétaire/co-MJ/PJ/non-membre, cas interdits. (`US-AUTHZ-01` → `US-AUTHZ-06`, `US-PJ-05`) — `VotersTest` (8 tests, 50 assertions) : propriétaire, co-MJ, PJ, candidat, non-membre, anonyme, vote sur campagne et fiche.
- [x] `T-AUTHZ-UT-02` — **Tests unitaires** `CampaignFilterExtension` et `SecurityEntitySubscriber` : filtrage, restrictions PJ, protections notes/réassignation. (`US-AUTHZ-01`, `US-AUTHZ-04`, `US-PJ-03`) — `CampaignFilterExtensionTest` (10 tests) et `SecurityEntitySubscriberTest` (19 tests) : `403`, paramètres DQL, restrictions PJ/proposés, filtres par campagne, création de fiche, notes MJ et recharge des capacités.
- [x] `T-CAMP-UT-01` — **Tests unitaires** règles campagne : verrouillage système, transitions/statuts simples, comportement attendu à la suppression (services/helpers). (`US-CAMP-04`, `US-CAMP-05`) — `GameSystemValidationSubscriberTest` (11 tests) verrouille le système et renvoie des erreurs `422` ; `EntitiesTest` couvre les statuts et normalisations.
- [x] `T-SYS-UT-01` — **Tests unitaires** `GameSystemRegistry`, `Dnd5eSystem`, `AbstractGameSystem` : défauts, schéma, collecte, erreurs système inconnu. (`US-SYS-01` → `US-SYS-03`) — `GameSystemRegistryTest` (6 tests) et `GameSystemsTest` (40 tests) couvrent le registre, les schémas/défauts, la collecte et les erreurs système inconnu.
- [x] `T-SYS-UT-02` — **Tests unitaires** `GameSystemValidationSubscriber` : validation `system_data`, verrouillage, messages/erreurs `422`. (`US-SYS-03`, `US-CAMP-05`) — `GameSystemValidationSubscriberTest` (11 tests) : schémas invalides, messages systèmes, verrouillage et `422`.

---
### Phase 4 — Personnages D&D & aventure (J-10 → J-6, 4 j)

**Objectif :** rendre une campagne D&D jouable de bout en bout (fiches, aventure, navigation), avec logique métier testée unitairement.

- [x] `T-DND-01` — Exposer `Character` (API Platform) : CRUD, tri, groupes, sécurité, règles de slots/rechargement. (`US-DND-01`, `US-DND-04`)
- [x] `T-DND-02` — Formulaire et fiche détaillée D&D (sections complètes, calculs dérivés, impression). (`US-DND-01`, `US-DND-02`, `US-DND-06`)
- [x] `T-DND-03` — Édition par section (`PATCH` partiel), interactions d'emplacements de sorts, notes MJ/PJ. (`US-DND-03`, `US-DND-04`, `US-DND-05`)
- [x] `T-ADV-01` — Ressources aventure : `Npc`, `Scene`, `Quest`, `Note` (CRUD, statuts, tri, attributs de combat PNJ). (`US-ADV-01`, `US-ADV-03`, `US-ADV-04`, `US-ADV-06`, `US-ADV-07`)
- [x] `T-ADV-02` — Réordonnancement des scènes (`/api/scenes/reorder`) et relation N:N scènes↔PNJ (validation même campagne, purge). (`US-ADV-02`, `US-ADV-05`)
- [x] `T-ADV-03` — Frontend aventure : `AdventureView` (Trame/PNJ/Quêtes/Journal), formulaires, états vides, suppressions/cascades visibles. (`US-ADV-01`, `US-ADV-03`, `US-ADV-06`, `US-ADV-07`)
- [x] `T-FE-01` — Shell applicatif : routeur hash, contexte React, navigation selon rôle/système, composants partagés, `labels/utils`. (`US-SOC-01`, `US-CAMP-02`, `US-SYS-04`)
- [x] `T-FE-02` — Styles et contrats UI testables (`id`, `data-act`, `data-*`), responsive et impression fiches. (`US-QA-01`, `US-QA-04`)
- [x] `T-SEED-01` — Vérifier/compléter seeds D&D et aventure (PNJ avec/sans PV, données cohérentes). (`US-SOC-03`, `US-ADV-04`)
- [x] `T-DND-UT-01` — **Tests unitaires** règles D&D/Character : valeurs par défaut, calculs/helpers, gestion des slots `used` et contraintes de rechargement. (`US-DND-02`, `US-DND-04`) — `CharacterAbilitiesTest` (3 tests) et `GameSystemsTest` couvrent defaults, slots stockés sans clamp backend et collecte des capacités ; les calculs de modificateurs restent frontend, désormais isolés dans `dice.js`/`initiative.js` et couverts par 23 tests JS (`T-FIX-06`).
- [x] `T-DND-UT-02` — **Tests unitaires** visibilité/édition des notes (règles métier/services) et cohérence `player_notes` vs notes MJ. (`US-DND-05`, `US-PJ-03`) — `VotersTest` et `SecurityEntitySubscriberTest` couvrent la matrice `GM_NOTES`/`PLAYER_NOTES`, l'effacement des notes MJ à la création PJ et le refus de modification par un joueur.
- [x] `T-ADV-UT-01` — **Tests unitaires** aventure : statuts/ordonnancement, validations PNJ (PV optionnels, listes), règles N:N scènes↔PNJ. (`US-ADV-01` → `US-ADV-05`) — `EntitiesTest` (PV optionnels, tags, callback campagne, N:N) et `SceneOrderControllerTest` (5 tests : réindexation, ids inconnus, scènes orphelines, campagnes touchées, refus d'accès).
- [x] `T-ADV-E2E-01` — Suites e2e ciblées aventure/D&D (`npc-stats`, `flows-auth` partiel) alignées sur les contrats UI. (`US-ADV-04`, `US-ADV-05`)

### Phase 5 — Espace joueur, invitations, membres, dashboard & outils (J-6 → J-2, 4 j)

**Objectif :** compléter les parcours collaboratifs (PJ, invitations, membres) et les vues de pilotage/outils, avec logique métier couverte par tests unitaires.

- [x] `T-PJ-01` — Espace joueur : campagnes rejointes, fiches, création multiple, ouverture directe, propositions accepter/refuser. (`US-PJ-01`, `US-PJ-02`, `US-PJ-04`)
- [x] `T-PJ-02` — Règles PJ : lecture seule fiche, `player_notes` autorisées, interdictions réassignation/suppression/changement campagne/notes MJ. (`US-PJ-03`, `US-PJ-05`)
- [x] `T-PJ-03` — Endpoints/flux propose|assign|accept|refuse et modales associées. (`US-PJ-04`, `US-PJ-06`)
- [x] `T-INV-01` — Invitations : création/liste/révocation, aperçu public, acceptation idempotente, gestion expiration/quota/révocation. (`US-INV-01` → `US-INV-04`)
- [x] `T-INV-02` — Frontend invitations : `InviteModal` (QR/lien/copie) et `InviteView` (aperçu + auth + redirection). (`US-INV-01` → `US-INV-03`)
- [x] `T-MEM-01` — Membres : liste, changement de rôle, retrait, protections propriétaire, libération fiches/propositions. (`US-MEM-01`, `US-MEM-02`, `US-MEM-04`)
- [x] `T-MEM-02` — `MembersModal` et actions assignation/libération/suppression fiche libre avec restrictions co-MJ. (`US-MEM-01` → `US-MEM-04`)
- [x] `T-DASH-01` — `overview`, `full`, `abilities` : agrégation par campagne et par rulepack. (`US-DASH-01` → `US-DASH-03`)
- [x] `T-DASH-02` — `DashboardView` et `AbilitiesView` : indicateurs, groupe, filtres, adaptation au système. (`US-DASH-01`, `US-DASH-02`, `US-DASH-04`)
- [x] `T-TOOL-01` — Outils de jets : D&D (dés/modificateur), Cats 3D6 (avantage/désavantage/difficulté), Cyberpunk d10 (DV, critique/fumble) via helpers/services testables. (`US-TOOL-01` → `US-TOOL-03`) — **TERMINÉ via `T-FIX-06`** : `frontend/src/lib/dice.js` expose des helpers purs (`rollDice`, `formatDiceRoll`, `rollCatsQuality`, `rollCyberpunkSkill`, …) avec `rng` injecté ; `ToolsView` ne garde que les refs DOM, l'État et `localStorage`.
- [x] `T-TOOL-02` — Initiative : ajout groupe/PNJ, édition scores, re-tri, rounds/tours, PV, persistance locale par campagne et isolation PNJ. (`US-TOOL-04` → `US-TOOL-06`)
- [x] `T-PJ-UT-01` — **Tests unitaires** règles d'assignation/proposition/acceptation/refus et droits PJ. (`US-PJ-02` → `US-PJ-06`) — `CharacterAssignmentControllerTest` (8 tests) et `CharacterProposalControllerTest` (9 tests) : messages d'erreur, IRI, libération, proposition, acceptation, refus, contrôle d'accès.
- [x] `T-INV-UT-01` — **Tests unitaires** invitations : génération/validation token, états valide/expiré/révoqué/épuisé, idempotence acceptation. (`US-INV-01` → `US-INV-04`) — `InvitationControllerTest` (16 tests) : token hexadécimal, limites, URL, show/revoke, `410` et messages, usage non consommé pour le propriétaire ou un membre déjà inscrit.
- [x] `T-MEM-UT-01` — **Tests unitaires** gestion membres : changement rôle, retrait, protections owner, effets de bord sur fiches/propositions. (`US-MEM-01` → `US-MEM-04`) — `CampaignMembersControllerTest` (9 tests) : liste avec propriétaire en premier et dédup, garde-fous owner, changement de rôle, libération des fiches et propositions au retrait.
- [x] `T-DASH-UT-01` — **Tests unitaires** agrégation dashboard/capacités (compteurs, sélection scène/note, mapping par rulepack). (`US-DASH-01`, `US-DASH-02`, `US-DASH-04`) — `CampaignStatsControllerTest` (6 tests) : scène active/planned, quêtes `active`/`open`, compteurs, dernière note, `full()` et capacités enrichies par rulepack.
- [x] `T-TOOL-UT-01` — **Tests unitaires** logique de jets et d'initiative (calculs, tris, règles critiques, cohérence du tour/round). (`US-TOOL-01` → `US-TOOL-05`) — **TERMINÉ via `T-FIX-06`** : 23 tests `node:test` (`dice.test.js`, `initiative.test.js`, `utils.test.js`, script `test:unit:frontend`), verts sans ajout de dépendance ni modification de lockfile.
- [x] `T-FLOW-E2E-01` — Suites e2e flux/membres/initiative/dashboard (`members`, `initiative`, compléments flows) au fil de la stabilisation. (`US-MEM-*`, `US-TOOL-*`, `US-PJ-*`)

---
### Phase 6 — Systèmes Cats & Cyberpunk, intégration e2e, documentation et recette (J-2 → J0, 2 j)

**Objectif :** étendre le produit aux deux systèmes restants sur la base du contrat validé, consolider l'intégration (unitaires + e2e) et livrer une V1 reproductible.

- [x] `T-CATS-01` — Implémenter `CatsSystem` (schéma, défauts, validation, collecte talents/sorts), helpers et seed campagnes Cats. (`US-CATS-01` → `US-CATS-06`)
- [x] `T-CATS-02` — Frontend Cats : formulaire piloté par schéma, fiches, édition sections, notes, usage/rechargement sorts de miagie. (`US-CATS-01` → `US-CATS-05`)
- [x] `T-CATS-UT-01` — **Tests unitaires** `CatsSystem` et règles métier (bornes qualités, cœurs/amitié max, validation sorts/talents, collecte capacités). (`US-CATS-02`, `US-CATS-03`, `US-CATS-06`) — `GameSystemsTest` (40 tests) couvre D&D 5e, Cats (bornes, cœurs/amitié, sorts/talents, collecte) et Cyberpunk.
- [x] `T-CP-01` — Implémenter `CyberpunkSystem` (schéma, défauts, validation, collecte), helpers et seed campagne Cyberpunk. (`US-CP-01` → `US-CP-05`)
- [x] `T-CP-02` — Frontend Cyberpunk : formulaire piloté par schéma, fiche, PJ/notes, agrégation capacités (rôle/cyberware). (`US-CP-01` → `US-CP-05`)
- [x] `T-CP-UT-01` — **Tests unitaires** `CyberpunkSystem` et règles métier (caractéristiques, PV/humanité max, validation rôle/compétences/cyberware, collecte). (`US-CP-02`, `US-CP-03`, `US-CP-05`) — `GameSystemsTest` (40 tests) couvre caractéristiques, PV/humanité, rôles, compétences, cyberware et collecte pour les trois systèmes.
- [x] `T-QA-01` — Consolider et compléter les 9 suites e2e (`npc-stats`, `initiative`, `cats-schema`, `cyberpunk`, `campaign-touch`, `auth-refresh`, `auth-account`, `flows-auth`, `members`) ; fiabiliser runner/seeds/logs. (`US-QA-01`, `US-ADV-*`, `US-AUTH-*`, `US-MEM-*`, `US-TOOL-*`)
- [x] `T-QA-02` — Exécuter la non-régression complète : **tests unitaires** tous domaines + e2e + build frontend, corrections de stabilisation. (`US-QA-01`) — Soldé par `T-FIX-01` → `T-FIX-06` et `T-DATA-UT-03` : 275 tests PHPUnit, 23 TU JS, 477 contrôles e2e locaux, build Node 26 et `prod-smoke` 22/22 rejoués.
- [x] `T-QA-03` — Finaliser documentation (README, SPECIFICATIONS, Backlog, OpenAPI), scripts/commandes (`app:seed`, tests) et références PHP 8.5. (`US-QA-03`) — Soldé par `T-FIX-05`/`T-FIX-07` : `Backlog.md` structuré, README/SPECIFICATIONS corrigés, commandes de test documentées, OpenAPI servi via `/api/docs`.
- [x] `T-QA-04` — Revue sécurité/exploitation : routes publiques, codes d'erreur, secrets/tokens, XSS/localStorage, Docker, healthcheck, logs, cache/seed. (`US-QA-05`, `US-SOC-02`) — Soldé par `T-FIX-07` : `docs/revue-securite.md` datée du 23/11/2026, matrice des 8 thèmes, 2 réserves non bloquantes consignées (`DEBT-03`, healthcheck sans test DB).
- [x] `T-QA-05` — Recette manuelle V1 : 4 campagnes, 2 comptes, D&D/Cats/Cyberpunk, QR, propositions, membres, dashboard, outils, impression. (`US-QA-02`, `US-QA-04`) — Soldé par `T-FIX-07` : `docs/recette-v1.md`, scénarios R0-R10 avec jeu de données de référence et statuts.
- [x] `T-QA-06` — Checklist de livraison : migrations à jour, seeds rejouables, `phpunit` vert, `npm test` vert, `.env` documenté, aucun artefact temporaire. (`US-QA-01`, `US-QA-03`) — Soldé par `T-FIX-07` : `docs/checklist-livraison.md`, 11 contrôles datés, une réserve ouverte (`DEBT-03`).

---
### Phase 7 — Préparation du mode prod ready (J0 → J+3, 3 j)

**Objectif :** rendre l'application déployable et exploitable en toute sécurité sur une instance unique, sans secret versionné ni compte de démonstration.

- [x] `T-PROD-01` — Build frontend reproductible : `npm ci && npm run build` en Node 26.13.1, artefacts `public/build/app.js|css`, contrôle que `HomeController` sert le bundle (`200`). (`US-PROD-01`) — Livré via `bin/build-frontend` (+ scripts Composer/npm et README). Build, artefacts et contrôle HTTP `--check` vérifiés avec Node 26.13.1 et PHP 8.5.13 via `bin/php` (HTTP 200, bundle référencé).
- [x] `T-PROD-02` — Créer `Dockerfile.prod` multi-stage : build Node 26.13.1 → `public/build`, `composer install --no-dev --optimize-autoloader`, runtime PHP 8.5 FPM + Nginx, `APP_ENV=prod`, `APP_DEBUG=0`, `display_errors=Off`, OPcache activé. (`US-PROD-01`, `US-PROD-02`) — Livré avec `Dockerfile.prod`, `docker/{php-prod.ini,fpm-pool.conf,nginx-prod.conf,supervisord.conf,entrypoint-prod.sh}` et documentation `README.md`. Le daemon Docker du poste étant inaccessible, le build de l'image n'a pas pu être exécuté localement ; la syntaxe des scripts a été validée.
- [x] `T-PROD-03` — Créer `compose.prod.yaml` : service applicatif + reverse proxy, volume `data/` persistant, `restart: unless-stopped`, healthcheck `/api/health`, aucun montage du code source hôte. (`US-PROD-02`, `US-PROD-04`) — Livré avec `compose.prod.yaml`, `docker/nginx-proxy.http.conf`, `docker/nginx-proxy.tls.conf` (profil `tls`) et documentation `README.md`. Volumes nommés `gma_data`, `gma_var`, `gma_nginx_cache`.
- [x] `T-PROD-04` — Configurer Nginx/PHP-FPM : document root `public/`, `try_files $uri /index.php$is_args$args`, statiques `/build/*` servis directement, `/api/docs` accessible, HSTS/CSP/`X-Content-Type-Options`. (`US-PROD-04`, `US-PROD-08`) — Livré via `docker/nginx-prod.conf` (CSP stricte + CSP dédiée `/api/docs`/GraphiQL, cache court sur `/build/`), `docker/nginx-proxy.tls.conf` (HSTS) et documentation `README.md`.
- [x] `T-PROD-05` — Entrypoint de production : migrations `--no-interaction` et `cache:warmup`, **aucun seed automatique** ; fournir une commande `app:seed --prod` sans comptes de démonstration. (`US-PROD-06`) — `docker/entrypoint-prod.sh` applique migrations/cache sans seed ; `SeedCommand` gagne `--prod` (propriétaire vérifié existant via `--owner` ou `SEED_OWNER_EMAIL`, refus de `--force`, aucun compte démo ni joueur assigné) et documentation `README.md`.
- [x] `T-PROD-06` — Externaliser la configuration : matrice des variables requises (`APP_ENV`, `APP_DEBUG`, `APP_SECRET`, `JWT_SECRET`, `APP_URL`, `DEFAULT_URI`, `MAIL_FROM`, `DATABASE_URL`), refus du secret de dev, `.env.local.php` ajouté au `.gitignore`. (`US-PROD-03`) — Livré avec `.env.prod.example`, `docker/check-prod-env.sh` (appelé par l'entrypoint, secrets >= 64 caractères distincts, refus des valeurs de dev même avec `ALLOW_INSECURE_SECRETS=1`), copie du script dans `Dockerfile.prod`, matrice dans `README.md` et `SPECIFICATIONS.md`.
- [x] `T-PROD-07` — Configurer le mailer SMTP (`MAILER_DSN`, `config/packages/mailer.yaml`, templates texte) tout en conservant le backend `var/mail/` en développement. (`US-PROD-07`) — `symfony/mailer` 7.4 ajouté ; `MailTransportInterface` avec `FileMailTransport` par défaut et `SmtpMailTransport` en prod ; templates `email/verification.txt.twig` / `email/reset-password.txt.twig` ; `MAILER_DSN` validé par `check-prod-env` et documenté.
- [x] `T-PROD-08` — Procédure de sauvegarde/restauration SQLite : script `bin/backup-db`, copie à froid, gestion WAL, test de restauration, volume `data/` hors document root. (`US-PROD-05`) — Livré avec `bin/backup-db` (instantané cohérent `VACUUM INTO` ou `--cold` avec checkpoint WAL, intégrité/schéma vérifiés, SHA-256, rétention), `bin/restore-db` (archivage de l'ancienne base, suppression `-wal`/`-shm`, rollback automatique), `tests/backup-db-test.php`, `docs/runbook-prod.md` et documentation README. Volume `gma_data` confirmé hors document root. Test fonctionnel non exécutable localement (absence de `ext-pdo_sqlite`) ; SQL validé via SQLite Python et scripts vérifiés en syntaxe.
- [x] `T-PROD-09` — Durcir le stockage des tokens : revue `localStorage` vs cookie `HttpOnly`/`Secure`/`SameSite`, protection CSRF si cookie, revue XSS et en-têtes de sécurité. (`US-PROD-08`) — Migration effectuée : refresh token exclusivement dans le cookie `gma_refresh` (`HttpOnly`, `Path=/api/auth`, `SameSite=Strict`, `Secure` dès que `APP_URL` est HTTPS ; `Cache-Control: no-store`), plus aucun token dans `localStorage`. L'access token JWT reste en mémoire côté navigateur (`frontend/src/lib/api.js`) et la session est restaurée au chargement via un refresh transparent. `Origin` hostile rejeté sur tous les endpoints d'authentification qui posent ou consomment le cookie (`login`, `verify-email`, `reset-password`, `refresh`, `logout`) ; le corps des réponses d'authentification ne contient plus `refresh_token` (compatibilité lecture conservée côté serveur pour les anciens clients). Documentation README/SPECIFICATIONS mise à jour et 8 suites e2e adaptées via `tests/e2e/lib/session.mjs` (jar à cookie + suivi du jeton courant). Validation : lint PHP/container/Twig, build frontend Node 26.13.1, syntaxe JS et `git diff --check` OK. E2E non rejouable localement (`ext-pdo_sqlite` absente).
- [x] `T-PROD-10` — Observabilité et exploitation : logs stderr niveau prod avec rotation, alertes 5xx/429, runbook déploiement/rollback, smoke test post-déploiement. (`US-PROD-09`) — `symfony/monolog-bundle` installé : logs JSON sur stderr en prod, canal `alert` court-circuitant `fingers_crossed` ; `ObservabilitySubscriber` émet une alerte `5xx`/`429` par signature toutes les 60 s sans données sensibles. Rotation Docker `json-file` (`10m` × `5`) sur les trois services de `compose.prod.yaml`. Nouveau `bin/smoke-prod` (proxy, health, bundle, routes protégées) validé localement contre le serveur PHP. `docs/runbook-prod.md` complété (déploiement, monitoring, alertes, rollback applicatif et DB) ; README/SPECIFICATIONS mis à jour.
- [x] `T-PROD-11` — Performance : indexes SQLite, `cache:warmup`, test de charge local sur `/api/me` et `/api/campaigns/{id}/overview`, budget de réponse documenté. (`US-PROD-10`) — Migration `Version20261122183000` ajoutant six indexes de lecture (alignés sur les attributs Doctrine des entités), entrypoint prod posant `PRAGMA journal_mode=WAL` (le README/runbook affirmaient WAL sans le configurer) et préchauffant le cache. Nouveau banc `tests/load/bench.mjs` (`npm run test:load`) : login via cookie HttpOnly, refresh automatique, concurrence configurable, p50/p95/p99, débit, taux d'erreur, budgets p95 150 ms (`/api/me`) et 300 ms (`overview`) et sortie JSON. Budgets et procédure documentés dans README/SPECIFICATIONS/runbook. Banc non exécutable localement (`ext-pdo_sqlite` absente) : à rejouer dans le conteneur prod.
- [x] `T-PROD-UT-01` — **Tests unitaires** configuration et seed prod : variables requises, refus des secrets par défaut, désactivation des comptes démo, chemins du bundle. (`US-PROD-01`, `US-PROD-03`, `US-PROD-06`) — PHPUnit 13 ajouté en `require-dev` (`composer test:unit`, `phpunit.dist.xml`, `tests/bootstrap.php`). Quatre suites dans `tests/Unit` : `ProdEnvCheckTest` (9 variables requises, refus des valeurs d'exemple/dev, `ALLOW_INSECURE_SECRETS=1` ne lève que la longueur), `SeedCommandTest` (refus `--prod --force`, propriétaire requis/vérifié, aucun compte démo ni joueur assigné), `ProdArtifactsTest` (bundle `app.js`/`app.css`, coquille, versions figées Dockerfile) et `ProdEntrypointTest` (exécution avec stubs : ordre des étapes, aucun `app:seed`, arrêt sur config invalide). 14 tests / 138 assertions, exécutés avec succès en PHP 8.5.13 sans Docker ni base.
- [x] `T-PROD-E2E-01` — Suite `prod-smoke.mjs` : image prod démarrée, `/api/health`, `/` sert le bundle, assets `/build/*`, `/api/docs`, login avec compte non-démo, absence de seed automatique. (`US-PROD-01` → `US-PROD-06`) — Nouvelle suite externe `tests/e2e/suites/prod-smoke.mjs` (22 contrôles : proxy, health, coquille, assets, routes protégées, cookie `gma_refresh`, connexion non-démo via `PROD_TEST_EMAIL`/`PROD_TEST_PASSWORD`, refus des comptes `mj@exemple.test`/`pj@exemple.test`). Runner `run.mjs` adapté : les suites `external` ne démarrent ni serveur PHP local ni seed ni purge `var/mail`, et ne sont sélectionnées que via `PROD_BASE_URL` ou `--only=prod-smoke`. Script npm `test:prod-smoke`. Suite validée de bout en bout contre un serveur HTTP factice (22/22) ; à rejouer contre l'image Docker réelle (daemon indisponible localement). README/SPECIFICATIONS/runbook mis à jour.

---
### Phase 8 — Double authentification par OTP (J+3 → J+6, 3 j)

**Objectif :** ajouter un second facteur TOTP sans verrouiller les utilisateurs, en réutilisant la configuration et le mail livrés en P7.

- [x] `T-2FA-01` — Migration : colonnes `users.two_factor_secret` (chiffré) et `two_factor_enabled_at`, table `two_factor_recovery_codes` (hash, `used_at`), index associés. (`US-2FA-01`, `US-2FA-05`) — Livré via `Version20261122193000` (up/down validés en SQLite Python) et l'entité `TwoFactorRecoveryCode`.
- [x] `T-2FA-02` — `TwoFactorService` : secret base32, URI `otpauth://`, chiffrement au repos via la clé applicative, vérification TOTP (SHA-1, 6 chiffres, 30 s, fenêtre ±1), anti-rejeu par dernier compteur utilisé. (`US-2FA-01`, `US-2FA-02`) — Clé AES-256-GCM dérivée d'`APP_SECRET` (aucune variable supplémentaire), vecteurs RFC 6238 et fenêtre ±30 s couverts en unitaire.
- [x] `T-2FA-03` — Endpoints `POST /api/auth/2fa/enable|confirm|disable` : secret temporaire stocké dans un challenge, activation seulement après code valide, désactivation protégée par mot de passe + code. (`US-2FA-01`, `US-2FA-02`, `US-2FA-04`) — Challenge opaque non-JWT en `cache.app`, activation/désactivation avec révocation des sessions et nouvelle paire émise.
- [x] `T-2FA-04` — Challenge de connexion : `/api/auth/login` renvoie un `challenge_token` à courte durée (non-JWT) si la 2FA est active ; `POST /api/auth/2fa/verify` échange challenge + code contre la paire access/refresh. (`US-2FA-03`) — `two_factor_required: true` sans token ni cookie ; aucun secret n'est exposé, le challenge est à usage unique.
- [x] `T-2FA-05` — Codes de récupération : génération de 10 codes, stockage SHA-256, affichage unique, consommation atomique, régénération. (`US-2FA-05`) — `TwoFactorRecoveryCodeService` + `TwoFactorRecoveryCodeRepository::consume()` conditionnel sur `used_at IS NULL`.
- [x] `T-2FA-06` — `TwoFactorRateLimiter` : 5 essais / 5 min par utilisateur + IP sur verify, `429` + `Retry-After`, remise à zéro après succès. (`US-2FA-06`) — Seau utilisateur 5 et seau IP global 20 (same pattern que le login), remis à zéro après succès ; `TWO_FACTOR_RATE_LIMIT`/`TWO_FACTOR_RATE_WINDOW` configurables.
- [x] `T-2FA-07` — Exposer l'état dans `/api/me` (`two_factor_enabled`, `two_factor_configured_at`, jamais le secret) et créer `TwoFactorView` (QR via `qrcode`, saisie du code, codes de secours, état du profil). (`US-2FA-01`, `US-2FA-07`) — Route `#/2fa` et icône 🔐 dans la barre de compte ; `AuthView` bascule sur le challenge TOTP à la connexion ; secret/challenge/codes uniquement en mémoire React.
- [x] `T-2FA-08` — Notifications de sécurité par email (activation, désactivation, régénération) avec lien « ce n'est pas moi ». (`US-2FA-08`) — 3 templates texte avec lien `reset-password` ; même transport `var/mail/` en dev et SMTP réel en prod.
- [x] `T-2FA-09` — Interaction avec le reset de mot de passe : révocation de la 2FA, obligation de la reconfigurer, révocation de toutes les sessions. (`US-2FA-09`) — Reset supprime secret, codes et historique anti-rejeux ; email de sécurité envoyé si la 2FA était active.
- [x] `T-2FA-UT-01` — **Tests unitaires** `TwoFactorService` et `TwoFactorRateLimiter` : génération/chiffrement, codes valides/invalides, fenêtre ±1, expiration, anti-rejeu, codes de secours usage unique, limitation. (`US-2FA-01` → `US-2FA-06`) — 4 suites 2FA (`TwoFactorServiceTest`, `TwoFactorChallengeTest`, `TwoFactorRecoveryCodeTest`, `TwoFactorRateLimiterTest`) : 14 tests 2FA verts ; PHPUnit complet : 28 tests / 250 assertions en PHP 8.5.13.
- [x] `T-2FA-E2E-01` — Suite `two-factor.mjs` : activation + QR, mauvais code, login avec challenge, code de secours, désactivation, rate limit, reset password. (`US-2FA-01` → `US-2FA-10`) — 52 contrôles enregistrés dans `run.mjs` avec purge `var/mail` ; non rejouable localement (`ext-pdo_sqlite` absente), à exécuter dans le conteneur de dev/prod.

---

### Phase 9 — Consolidation immédiate (dette d'audit du 22/11/2026, à traiter en priorité)

**Objectif :** résorber les points ouverts relevés par l'audit du planning : dette de tests unitaires P0-P6, partiels fonctionnels et validations d'exécution non rejouées. **Aucune nouvelle feature avant clôture de ce lot.**

- [x] `T-FIX-01` — **Rejouer les validations d'exécution** — **TERMINÉ le 22/11/2026**. Image prod reconstruite via `newgrp docker` + `docker-compose` (le daemon est accessible au groupe `docker`, `sudo -n` exige un mot de passe ; le plugin `docker compose` n'est pas installé). Stack prod healthy, `GET /health` et `GET /api/health` en 200. Résultats : PHPUnit **28 tests / 274 assertions** verts ; 10 suites e2e locales **470/470 contrôles** vertes (bugfix applicatifs et de suites inclus) ; `prod-smoke` **22/22** contre l'image réelle ; `bin/smoke-prod` vert ; banc de charge `/api/me` 403 req / 80,6 req/s / p95 148,6 ms et `/api/campaigns/1/overview` 278 req / 55,6 req/s / p95 207,4 ms, 0 % erreurs. Rejeu e2e/load sous wrapper PHP 8.2 + `pdo_sqlite` (le PHP 8.5 local n'a pas l'extension) ; PHP 8.5.13 + `pdo_sqlite` **vérifiés dans l'image prod**. Quatre correctifs engagés : `b0bcd33` (2FA `JsonResponse::getData()`), `d7b7dd6` (routes publiques), `c6bf384` (image Docker) et `f7aad06` (limites de débit), plus `7f373dd` (suites e2e) et `7dbed6b` (comptages SPECIFICATIONS). (`US-QA-01`, `US-QA-05`)
- [x] `T-FIX-02` — **TU auth manquants** — **TERMINÉ le 22/11/2026** (commit `8611f9d`). Six suites ajoutées : `JwtServiceTest` (15), `RefreshTokenServiceTest` (12), `EmailVerificationServiceTest` (7), `PasswordResetServiceTest` (8), `RateLimiterTest` (7) et `AuthNonDisclosureTest` (4). PHPUnit passe à **81 tests / 505 assertions** (+53 tests, +231 assertions), sans modification du code applicatif. Solde `T-AUTH-UT-01` → `T-AUTH-UT-03`.
- [x] `T-FIX-03` — **TU noyau, droits et rulepacks** — **TERMINÉ le 22/11/2026** (commits `9379f9f`, `37cef9e`, `485105b`). Neuf suites ajoutées : `GameSystemRegistryTest` (6), `GameSystemsTest` (40), `GameSystemValidationSubscriberTest` (11), `EntitiesTest` (14), `CampaignTouchSubscriberTest` (6), `SecurityEntitySubscriberTest` (19), `VotersTest` (8), `CampaignMembershipRepositoryTest` (4) et `CampaignFilterExtensionTest` (10). PHPUnit passe à **199 tests / 905 assertions** (+118 tests, +400 assertions), sans modification du code applicatif. Solde `T-DATA-UT-01` → `03`, `T-AUTHZ-UT-01`/`02`, `T-CAMP-UT-01`, `T-SYS-UT-01`/`02`, `T-CATS-UT-01`, `T-CP-UT-01` (le volet SQLite de `T-DATA-UT-03` reste au périmètre de `T-FIX-05`).
- [x] `T-FIX-04` — **TU métier jouable** — **TERMINÉ le 22/11/2026** (commits `bb9e763`, `3d357a9`, `7400b65`). Sept suites ajoutées : `CharacterAssignmentControllerTest` (8), `CharacterProposalControllerTest` (9), `CampaignMembersControllerTest` (9), `InvitationControllerTest` (16), `CampaignStatsControllerTest` (6), `SceneOrderControllerTest` (5) et `CharacterAbilitiesTest` (3), ainsi qu'un `ControllerTestTrait` pour tester les contrôleurs sans kernel. PHPUnit passe à **255 tests / 1111 assertions** (+56 tests, +206 assertions), sans modification du code applicatif. Solde `T-DND-UT-01`/`02`, `T-ADV-UT-01`, `T-PJ-UT-01`, `T-INV-UT-01`, `T-MEM-UT-01` et `T-DASH-UT-01`. La logique de jets/initiative reste frontend et est renvoyée à `T-FIX-06` (`T-TOOL-UT-01`).
- [x] `T-FIX-05` — **Socle de tests unitaires** — **TERMINÉ le 23/11/2026** (commits `8035ebb`, `b675ee9`, `dc6610e`, `7850976`, `152689a`). Scripts Composer `test`/`test:unit`/`test:smoke`/`test:integration`/`test:all`, trois suites PHPUnit, `tests/Support` avec traits partagés, isolation SQLite (`data/gamemaster_test<TEST_TOKEN>.db`, migrations + rollback), `HealthControllerTest`/`HealthWiringTest`, idempotence du seed en unitaire et en intégration. PHPUnit : **265 tests / 1159 assertions** en Unit, 3/13 en Smoke, 3/24 en Intégration (porté à 7/59 par `T-DATA-UT-03`). Solde `T-INFRA-06`, `T-INFRA-07`, `T-INFRA-UT-01`, `T-DATA-UT-04`.
- [x] `T-FIX-06` — **Partiels frontend** — **TERMINÉ le 23/11/2026** (commits `93c0955`, `c585d69`, `207fbc8`). Helpers purs `dice.js`/`initiative.js` avec `rng`/`idFactory` injectés, 23 tests `node:test` et script `test:unit:frontend` ; `ToolsView` branché sans changement de DOM ni de comportement. `CampaignForm` devenu assistant 2 étapes en création (édition mono-écran conservée), `CampaignsView` partitionnée en sections MJ/PJ avec carte locale réutilisable et cumul des rôles. E2E : `flows-auth` 34/34, `members` 58/58, 10 suites locales **477/477**. Solde `T-CAMP-02`, `T-TOOL-01`, `T-TOOL-UT-01`.
- [x] `T-FIX-07` — **Documentation et recette** — **TERMINÉ le 23/11/2026** (commits `b5d7aee`, `aaf95d1`, `ecc1a19`). `Backlog.md` structuré (évolutions, hors-périmètre, dette, règle de sortie), `docs/revue-securite.md` datée du 23/11/2026 (8 thèmes `T-QA-04`, 2 réserves non bloquantes), `docs/recette-v1.md` (scénarios R0-R10 couvrant 4 campagnes, 3 systèmes, QR, propositions, membres, dashboard, outils, impression) et `docs/checklist-livraison.md` (11 contrôles datés). `T-AUTH-14` aligné sur le cookie `gma_refresh`, `SPECIFICATIONS.md` (logout) et l’arborescence/README corrigés. Solde `T-QA-03` → `T-QA-06` et `T-AUTH-14`.
- [x] `T-FIX-08` — **Clôture de la DoD** — **TERMINÉ le 23/11/2026** (commits `ebe263f`, `f8da641`). Les 12 cases de la §7 sont cochées, sans mention `PARTIEL`/`MANQUANT` dans cette section. État final reporté dans `README.md`, `SPECIFICATIONS.md`, `docs/checklist-livraison.md` (12 contrôles, signature incluse), `docs/recette-v1.md`, `docs/revue-securite.md` et `docs/runbook-prod.md`. Dernier rejeu à la clôture : PHPUnit **285 tests / 1265 assertions** (Unit + Smoke + Intégration SQLite), JS **23/23**, e2e locales **477/477**, image prod reconstruite et `prod-smoke` **22/22**, `bin/smoke-prod` vert, `.env.prod` temporaire supprimé. 42 commits locaux à la clôture, 45 après le lot A de P10, 49 après le lot B, 53 après le lot C, aucun push.

### Phase 10 — Évolutions post-V1 (lots A/B/C livrés)

**Objectif :** préparer les trois évolutions demandées après la clôture P9 : conteneur MySQL de développement et migration de la base SQLite, illustration des scènes (lieu, PNJ, objet...), et vérification/alignement des propriétés de fiche joueur sur les PNJ en les gardant optionnelles. **Les lots A, B et C sont livrés et cochés sur preuve (303 tests PHP, 543 contrôles e2e locaux, 22 contrôles prod).**

**Lot A — Socle de données MySQL (`E16`)**

- [x] `T-DB-01` — **TERMINÉ le 23/11/2026** (commit `5ade9ee`). Service `mysql:8.4` dans `compose.yaml` avec volume `mysql_data`, healthcheck `mysqladmin ping`, port hôte configurable `MYSQL_HOST_PORT` et identifiants de dev externalisés (`MYSQL_*`). `app` démarre après healthy et embarque `pdo_mysql` ; sans surcharge de `DATABASE_URL`, SQLite reste la base par défaut et les suites de test n'ont pas changé. (`US-DB-01`)
- [x] `T-DB-02` — **TERMINÉ le 23/11/2026** (commit `5ade9ee`). Les dix migrations historiques SQLite sont neutralisées sur MySQL via `App\Migrations\SqliteOnlyMigration` ; la baseline `Version20261123110000` crée le schéma final depuis les métadonnées Doctrine (13 tables, JSON natifs, index de lecture, clés étrangères). Ajustement documenté : MySQL 8.4 interdit `DEFAULT` sur `JSON`, les `[]` sont fournis par les entités. (`US-DB-02`)
- [x] `T-DB-03` — **TERMINÉ le 23/11/2026** (commits `5ade9ee`, `8d821bf`, `ccab1cf`). `app:db:migrate-to-mysql` copie les 14 tables dans l'ordre des FK (13 à la livraison du lot A, plus `illustrations` au lot B), préserve les identifiants, vérifie les comptages et annule la transaction en cas d'erreur. Cible vide obligatoire, URL validée avant connexion, secret jamais journalisé. L'entrypoint rejoue un seed idempotent en MySQL (`GMA_SKIP_SEED=1` pour une base vide) ; procédure et rollback (`docker compose down -v`) documentés dans `README.md`. Validation réelle : 136 users, 1 campagne, 4 personnages, 5 PNJ, 6 scènes, 8 liaisons, 2 adhésions, 584 refresh tokens, 66 resets et 20 codes 2FA copiés ; `/api/health`, login, `/api/me` et `/api/campaigns` verts sur MySQL. (`US-DB-03`)
- [x] `T-DB-UT-01` — **TERMINÉ le 23/11/2026** (commit `8d821bf`). `MigrateToMysqlCommandTest` (10 tests) couvre l'ordre des tables, la validation SQLite → MySQL/MariaDB, les refus d'URL, l'absence de cible explicite et la présence de la baseline. Non-régression : PHPUnit **285 tests / 1265 assertions** verts (Unit + Smoke + Intégration SQLite), dont les repositories critiques sur SQLite réel. Vérification MySQL fonctionnelle jouée dans le conteneur (migrations, copie, seed idempotent, smoke HTTP). (`US-DB-04`)

**Lot B — Illustrations d'aventure (`E17`)**

- [x] `T-ILL-01` — **TERMINÉ le 23/11/2026** (commit `da8915b`). Entité `Illustration`, types `lieu`/`pnj`/`objet`/`autre`, campagne dupliquée, liaison PNJ optionnelle, relations inverses sur `Campaign`/`Scene`/`Npc` et migration cross-platform `Version20261123120000`. Le validateur interdit les références croisées ; les cascades campagne/scène purgent les lignes, la suppression de PNJ met `npc_id` à `null`. `doctrine:schema:validate` et `schema:update --dump-sql` verts sur SQLite. (`US-ILL-01`, `US-ILL-02`)
- [x] `T-ILL-02` — **TERMINÉ le 23/11/2026** (commit `da8915b`). `IllustrationStorage` valide MIME réel (`fileinfo` + `getimagesize`), formats JPEG/PNG/WebP/GIF, 5 Mo et 5000 px, refuse le SVG, génère un nom opaque et stocke sous `var/storage/illustrations`. API multipart upload/remplacement/métadonnées/suppression/fichier avec `CAMPAIGN_EDIT` à l'écriture et `CAMPAIGN_VIEW` à la lecture ; nettoyage disque en `postFlush` via `IllustrationFileSubscriber`. Smoke HTTP réel : upload, fichier inline 200 `image/png`, remplacement, PATCH, DELETE 204 et disque nettoyé. (`US-ILL-01`, `US-ILL-03`)
- [x] `T-ILL-03` — **TERMINÉ le 23/11/2026** (commits `9198c18`, `17117dd`). Galerie et lightbox dans `AdventureView.jsx`, formulaire `IllustrationForm`, types alignés, vignettes chargées avec `fetch` authentifié puis URL d'objet (une balise `<img>` directe recevrait un 401), suppression confirmée, état vide et boutons MJ/co-MJ. E2E : promotion d'un PJ en co-MJ → upload autorisé → nettoyage → retour au rôle joueur ; lecture PJ du listing et du fichier vérifiée. (`US-ILL-01`, `US-ILL-02`)
- [x] `T-ILL-UT-01` — **TERMINÉ le 23/11/2026** (commits `17117dd`, `9305d94`). `IllustrationStorageTest`, `IllustrationTest` et `IllustrationRepositoryIntegrationTest` couvrent validations, isolation et cascades ; `illustrations.mjs` **26/26**, suite locale complète **503/503**, PHPUnit **296 tests / 1325 assertions**, JS **23/23**, build Node 26 contrôlé, `prod-smoke` **22/22** après reconstruction de l'image. Aucune erreur JavaScript ni fichier orphelin constaté. (`US-ILL-03`, `US-ILL-04`)

**Lot C — PNJ alignés sur les fiches joueurs (`E18`)**

- [x] `T-NPC-01` — **TERMINÉ le 23/11/2026** (commit `7127465`). Matrice `Npc`/`Character` documentée dans README/SPECIFICATIONS/recette : `system_data` partiel, `armor_class` et `initiative_bonus` nullable, nom seul obligatoire, champs absents non affichés, secret MJ protégé et seeds historiques compatibles. (`US-NPC-01`)
- [x] `T-NPC-02` — **TERMINÉ le 23/11/2026** (commit `5fa6607`). Modèle/API enrichis, migration cross-platform `Version20261123130000` appliquée sur SQLite et MySQL, `validatePartialData()` par rulepack, validation PNJ et verrouillage du système conditionné aux fiches renseignées. (`US-NPC-02`)
- [x] `T-NPC-03` — **TERMINÉ le 23/11/2026** (commit `5bf6174`). Formulaire PNJ schema-driven optionnel, champs first-class CA/initiative, résumé conditionnel sur les cartes, bonus d'initiative issu de la fiche (d20 par défaut, d10 Cyberpunk) et aucun défaut PJ injecté. (`US-NPC-02`)
- [x] `T-NPC-UT-01` — **TERMINÉ le 23/11/2026** (commit `9b06c61`). 289 tests unitaires PHP, 24 tests JS et 12 suites e2e locales verts, dont `npc-stats.mjs` 52/52 et la nouvelle suite `npc-system-data.mjs` 26/26 ; image prod reconstruite et validée (8 + 22 contrôles). (`US-NPC-03`)

---

## 7. Definition of Done

Une phase est terminée lorsque :

> **État au 23/11/2026 :** `T-FIX-01` → `T-FIX-08` terminées, **DoD entièrement cochée**. Rejeu complet des validations (PHP 8.5.13 + `pdo_sqlite` dans l'image prod, Node 26.13.1, Docker via `newgrp docker`) : 53 tests d'authentification, 118 tests du noyau/des droits/des rulepacks, 56 tests du métier jouable, 16 tests de socle (health/wiring, seed idempotence, intégration SQLite), 24 tests unitaires JS (helpers de jets/initiative), puis backlog, revue datée, recette V1, checklist signée et smoke de production. PHPUnit : **285 tests / 1265 assertions** sur trois suites ; e2e : **477/477** locales + **22/22** prod. Aucune case §7 ne reste partielle. Les évolutions P10 sont postérieures à cette clôture : les lots A/B/C ont depuis été livrés et cochés en §6 sur leurs propres preuves (303 tests PHP, 543 contrôles e2e locaux, 22 contrôles prod).

- [x] L'environnement **PHP 8.5** est conforme (local/Docker) et le backend démarre (`GET /api/health` OK, migrations appliquées). — PHP 8.5.13 + `pdo_sqlite` vérifiés dans l'image prod ; 10 migrations appliquées et health 200 derrière le proxy.
- [x] Le frontend se construit (`npm run build`) et les parcours de la phase fonctionnent sans erreur JavaScript bloquante. — Rebuild Node 26.13.1 via `bin/build-frontend`, bundle servi en prod (200) et 12 suites e2e locales parcourues sans erreur bloquante.
- [x] Les règles d'accès sont appliquées **côté serveur** (voters/contrôles), pas seulement masquées dans l'UI. — Contrôles served-side validés par les suites e2e rejouées (477/477).
- [x] Les **tests unitaires du domaine livré sont écrits, versionnés et passants** dans la même phase que les features concernées. — 285 tests/1265 assertions PHPUnit verts sur trois suites (Unit, Smoke, Intégration) couvrant P0-P8, le socle QA et les repositories critiques sur SQLite (`T-DATA-UT-03`), auxquels s'ajoutent 24 tests JS `node:test` sur les helpers de jets/initiative ; avec P10, le total courant est de 303 tests/1370 assertions PHP et 24 tests JS.
- [x] Les tests e2e impactés sont ajoutés ou mis à jour lorsque le parcours est stabilisé ; aucune régression connue sur les suites existantes. — À la clôture P9 : 11 suites enregistrées ; 10 locales **477/477** (dont `flows-auth` 34/34 et `members` 58/58) + `prod-smoke` **22/22**, 0 échec. Après P10 : 13 suites, 12 locales **543/543** + `prod-smoke` **22/22**, 0 échec.
- [x] Les données de seed de la phase sont chargées et rejouables avec `app:seed`. — `app:seed` rejoué (4 campagnes) ; image prod sans seed automatique vérifié par `prod-smoke`.
- [x] La documentation impactée est mise à jour (README/SPECIFICATIONS/Backlog, commandes de test). — README/SPECIFICATIONS corrigés, `Backlog.md` structuré, revue sécurité datée, recette V1 et checklist de livraison versionnés (`T-FIX-07`).
- [x] Aucun secret, jeton ou mot de passe n'est commité ni journalisé. — `.env.prod` temporaire supprimé après validation et secrets aléatoires injectés par l'environnement ; `.env` de dev versionné ne contient que des valeurs de dev ; l'absence de scanner automatique est consignée comme réserve `DEBT-03` dans `docs/revue-securite.md` et `Backlog.md` (`T-FIX-07`).
- [x] Les cascades, jointures SQLite et `updated_at` sont vérifiés pour les entités touchées. — `campaign-touch.mjs` et suites associées rejouées avec succès.
- [x] Le build de production est reproductible (`npm ci && npm run build`, image multi-stage) et le smoke test `prod-smoke.mjs` est vert. — Image `game-master-assistant:prod` construite et démarrée via `newgrp docker` ; `prod-smoke` 22/22 et `bin/smoke-prod` OK.
- [x] Aucun secret par défaut ni compte de démonstration n'est présent en production ; la configuration est fournie par l'environnement. — `check-prod-env` exige désormais les limites de débit ; `prod-smoke` confirme l'absence des comptes démo et le login d'un compte non-démo.
- [x] Pour la 2FA : secret chiffré, codes de secours hashés, challenge avant émission du JWT, limitation des tentatives et suite `two-factor.mjs` verts. — Suite `two-factor.mjs` **55/55** après correction du test de régénération (code de secours intact).

---

## 8. Risques et points de vigilance

| Risque | Impact | Mitigation |
| --- | --- | --- |
| Compatibilité PHP 8.5 (dépendances, dépréciations, image Docker) | Blocage de l'environnement ou régressions runtime | Figer PHP 8.5 pour P7/P8, valider Composer/PHPUnit en local et Docker, isoler les adaptations de compatibilité |
| Dette de tests si les TU sont reportés | Régressions tardives, refactoring coûteux | **Règle stricte : tests unitaires versionnés avec chaque domaine/feature**, revus en DoD de phase |
| Modèle `Character` hybride (colonnes legacy + `system_data`) | Divergence de source de vérité entre systèmes | Documenter la règle par système ; valider via `GameSystemInterface` ; tests unitaires par rulepack |
| SQLite n'applique pas les clés étrangères | Orphelins, erreurs `/me`, incohérences | Cascades ORM `remove`/`orphanRemoval`, purge des jointures, tests unitaires/intégration sur suppressions |
| Rôles recalculés à chaque requête | Coût des requêtes de membership | Index unique `(campaign_id, user_id)`, repository dédié, pas de cache de rôle |
| Rotation des refresh tokens | Reconnexion rare en multi-onglets | Refresh single-flight côté client, tests unitaires/services et e2e dédiés |
| Tests e2e dépendants de la base locale | Suites fragiles ou non reproductibles | Runner avec port libre, seeds par suite, purge cache, base de test dédiée |
| Formulaires pilotés par schéma | Dérive entre validation front et back | Une seule source `character_schema` + validation serveur systématique + TU validation |
| Rate limiting sur cache local | Non adapté à une exposition publique | Documenter comme limite locale ; reverse proxy en production |
| Jetons d'authentification | Exposition en cas de XSS ou CSRF | Access token en mémoire, refresh en cookie `HttpOnly`/`SameSite=Strict` (P7) ; `Origin` hostile rejeté, jamais de HTML non échappé |
| Volume des seeds | Maintenance lourde | JSON par campagne, `--force`, `assigned_character`, tests de seed |
| Périmètre fonctionnel large | Dérive du planning | Chaîne de dépendance stricte, jalons MVP/V1, buffer de 10–15 % |
| Exposition d'une instance SQLite en production | Perte de données, fichier verrouillé, pas de montée en charge | Instance unique + volume persistant, sauvegardes à froid documentées et testées, migration SGBD serveur hors périmètre (E14/P7) |
| Comptes de démonstration ou secrets par défaut en prod | Accès non autorisé avec identifiants connus | Seed prod sans comptes démo, secrets générés et externes, checklist de livraison (`US-PROD-03`, `US-PROD-06`) |
| Perte du secret TOTP ou activation incomplète | Utilisateur définitivement verrouillé | Confirmation obligatoire par code, codes de secours à usage unique, reset qui révoque la 2FA, emails de sécurité (`US-2FA-02`, `05`, `08`, `09`) |
| Brute-force des codes OTP | Contournement du second facteur | Limitation par utilisateur + IP, anti-rejeu, `429` + `Retry-After`, alertes (`US-2FA-06`, `T-2FA-06`) |
| Secret TOTP lisible dans la base | Vol de secrets et usurpation | Chiffrement au repos avec la clé applicative, jamais exposé dans `/api/me` ni les logs (`US-2FA-01`, `US-2FA-07`) |
| Passage SQLite → MySQL | Divergence de schéma ou perte de données lors de la bascule | Conteneur de dev dédié, migrations testées des deux côtés, export/import vérifié et rollback documenté lors de l'adoption en dev (E16/P10) |
| Stockage d'images d'illustration | Fichiers orphelins, contenu non sûr, accès croisé entre campagnes | Validation MIME/taille, stockage hors base et hors document root, noms opaques, contrôle d'accès par campagne, suppression transactionnelle (E17/P10) |
| Alignement PNJ ↔ fiches joueur | Champs devenus obligatoires par erreur ou dérive entre systèmes | Matrice par rulepack, champs nullables, valeurs vides par défaut, tests de non-régression sur seeds, aventure et initiative (E18/P10) |

---

## 9. Hors périmètre / backlog

Fonctionnalités non présentes ou volontairement laissées pour plus tard :

- Export/import de campagne au format JSON **depuis l'interface** (l'API `/full` existe déjà).
- Pagination ou recherche serveur si le volume augmente.
- Application mobile ou client tiers s'appuyant sur l'API JWT.
- Rôle administrateur global (`ROLE_ADMIN`), modération, multi-tenant.
- Templates email HTML et file d'attente : le transport SMTP réel est livré en P7 via `MAILER_DSN`, ces deux points restent hors périmètre.
- Upload de fichiers génériques, portraits de compte et cartes interactifs : seules les illustrations d'aventure sont livrées en E17/P10, le reste reste hors périmètre.
- Collaboration temps réel (WebSocket), présence, journal partagé.
- Glisser-déposer pour le réordonnancement des scènes (l'UI actuelle utilise des boutons).
- Internationalisation, thème clair, audit d'accessibilité complet.
- Déploiement production (HTTPS, reverse proxy, sauvegardes, SMTP, monitoring) : **livré en E14/P7**. Reste hors périmètre : PostgreSQL, multi-instance et cluster ; le conteneur MySQL de dev et la migration SQLite → MySQL sont **livrés en E16/P10** (usage dev uniquement, la prod reste mono-instance SQLite).
- Authentification matérielle WebAuthn/FIDO2, validation par SMS, fédération OAuth/SAML et application d'authentification tierce : la 2FA livrée en E15/P8 est TOTP uniquement.

---

## 10. Annexes

### 10.1 Contrats API à reproduire

| Méthode | Route | Accès | Usage |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Inscription sans session |
| `POST` | `/api/auth/verify-email` | Public | Vérification + auto-login |
| `POST` | `/api/auth/resend-verification` | Public | Renvoi constant |
| `POST` | `/api/auth/login` | Public | Connexion |
| `POST` | `/api/auth/forgot-password` | Public | Demande de reset |
| `POST` | `/api/auth/reset-password` | Public | Reset + auto-login |
| `POST` | `/api/auth/refresh` | Public | Rotation |
| `POST` | `/api/auth/logout` | Public/idempotent | Révocation |
| `POST` | `/api/auth/2fa/enable` | Authentifié | Génération du secret + URI `otpauth://` |
| `POST` | `/api/auth/2fa/confirm` | Authentifié | Activation après code valide |
| `POST` | `/api/auth/2fa/disable` | Authentifié | Désactivation (mot de passe + code) |
| `POST` | `/api/auth/2fa/verify` | Challenge court | Échange challenge + code contre la paire de jetons |
| `GET` | `/api/auth/2fa/recovery-codes` | Authentifié | Affichage unique des codes de secours |
| `POST` | `/api/auth/2fa/recovery-codes/regenerate` | Authentifié | Régénération des codes de secours |
| `GET` | `/api/me` | Authentifié | Identité + campagnes + état 2FA (sans secret) |
| `GET` | `/api/game-systems` | Authentifié | Catalogue |
| `GET` | `/api/game-systems/{id}` | Authentifié | Détail / `404` |
| `GET` | `/api/health` | Public | Santé |
| `GET` | `/api/campaigns/{id}/overview` | MJ/co-MJ | Tableau de bord |
| `GET` | `/api/campaigns/{id}/full` | MJ/co-MJ | Export complet |
| `GET` | `/api/campaigns/{id}/abilities` | MJ/co-MJ | Capacités agrégées |
| `POST` | `/api/scenes/reorder` | MJ/co-MJ | Réordonnancement |
| `GET` | `/api/campaigns/{id}/members` | MJ/co-MJ | Membres |
| `PATCH` | `/api/campaigns/{id}/members/{userId}` | Propriétaire | Rôle |
| `DELETE` | `/api/campaigns/{id}/members/{userId}` | Propriétaire | Retrait |
| `POST` | `/api/campaigns/{id}/invitations` | MJ/co-MJ | Création |
| `GET` | `/api/campaigns/{id}/invitations` | MJ/co-MJ | Liste |
| `DELETE` | `/api/campaigns/{id}/invitations/{invitationId}` | MJ/co-MJ | Révocation |
| `GET` | `/api/invitations/{token}` | Public | Aperçu |
| `POST` | `/api/invitations/{token}/accept` | Authentifié | Acceptation |
| `POST` | `/api/characters/{id}/propose` | MJ/co-MJ | Proposition |
| `POST` | `/api/characters/{id}/assign` | MJ/co-MJ | Assignation |
| `POST` | `/api/characters/{id}/accept` | PJ destinataire | Acceptation |
| `POST` | `/api/characters/{id}/refuse` | PJ destinataire | Refus |
| CRUD | `/api/campaigns` | Selon rôle | Campagnes |
| CRUD | `/api/characters?campaignId=` | Selon rôle | Personnages |
| CRUD | `/api/npcs?campaignId=` | MJ/co-MJ | PNJ |
| CRUD | `/api/scenes?campaignId=` | MJ/co-MJ | Scènes |
| CRUD | `/api/quests?campaignId=` | MJ/co-MJ | Quêtes |
| CRUD | `/api/notes?campaignId=` | MJ/co-MJ | Notes |

### 10.2 Entités principales

| Entité | Table | Rôle |
| --- | --- | --- |
| `BaseEntity` | — | `id`, `created_at`, `updated_at` |
| `User` | `users` | Compte, email vérifié, rôles techniques, secret TOTP chiffré et date d'activation 2FA |
| `Campaign` | `campaigns` | Campagne, système, propriétaire |
| `Character` | `characters` | Fiche PJ, données système, notes |
| `Npc` | `npcs` | PNJ, secrets, attributs de combat |
| `Scene` | `scenes` | Trame, ordre, PNJ assignés |
| `Quest` | `quests` | Objectifs et statuts |
| `Note` | `session_notes` | Journal daté |
| `CampaignMembership` | `campaign_memberships` | Rôle `gm`/`player` par campagne |
| `CampaignInvitation` | `campaign_invitations` | Token, quota, expiration, révocation |
| `RefreshToken` | `refresh_tokens` | Session opaque, rotation |
| `PasswordResetToken` | `password_reset_tokens` | Reset 1 h, usage unique |
| `TwoFactorRecoveryCode` | `two_factor_recovery_codes` | Code de secours 2FA hashé (SHA-256), usage unique, date de consommation |

### 10.3 Stratégie de tests (unitaires + e2e)

| Niveau | Objectif | Quand | Exemples / périmètre |
| --- | --- | --- | --- |
| **Tests unitaires (PHPUnit, PHP 8.5)** | Valider la logique métier, services, voters, rulepacks, validations, helpers | **Versionnés avec chaque domaine/feature (P0→P6)** | `JwtService`, tokens/reset/rate limit, voters/filter, `GameSystemRegistry`/`Dnd5eSystem`/`CatsSystem`/`CyberpunkSystem`, validation `system_data`, règles Character/NPC/Scene/Invitation/Membership, agrégations dashboard/capacités |
| **Tests unitaires frontend (`node:test`)** | Valider les helpers purs extraits des vues | Livrés en P9 (`T-FIX-06`) | `frontend/src/lib/dice.js`, `initiative.js` et utilitaires : 23 tests, script `npm run test:unit:frontend` |
| **Suites e2e** | Valider les parcours utilisateurs et contrats UI/API bout en bout | Progressivement dès qu'un parcours est stable, consolidation en P6, puis P7/P8/P9/P10 | 13 suites ci-dessous (**543** contrôles locaux + 22 prod) |

**Suites e2e et seeds associés :**

| Suite | Assertions | Seed du runner | Phase d'introduction cible |
| --- | --- | --- | --- |
| `npc-stats.mjs` | 38 | `app:seed --dnd --force` | P4 |
| `initiative.mjs` | 41 | `app:seed --force` | P5 |
| `cats-schema.mjs` | 46 | `app:seed --force` | P6 |
| `cyberpunk.mjs` | 82 | `app:seed --cyberpunk --force` | P6 |
| `campaign-touch.mjs` | 28 | `app:seed --force` | P1/P4 |
| `auth-refresh.mjs` | 30 | `app:seed --dnd --force` | P2 |
| `auth-account.mjs` | 57 | Aucun seed, purge cache + `var/mail` | P2 |
| `flows-auth.mjs` | 34 | `app:seed --dnd --force` | P4/P9 |
| `members.mjs` | 58 | `app:seed --force` | P5/P9 |
| `prod-smoke.mjs` | 22 | Image `game-master-assistant:prod`, aucun seed automatique | P7/P9 |
| `two-factor.mjs` | 55 | `app:seed --dnd --force` + compte 2FA dédié | P8 |

### 10.4 Données de démonstration

| Campagne | Système | Contenu | Compte PJ |
| --- | --- | --- | --- |
| Les Ombres de Valmore | D&D 5e | 4 PJ, 5 PNJ, 6 scènes, 4 quêtes, 2 notes | Elara |
| Sur les toits de Ronceval | Cats | 3 chatons, 3 PNJ, 4 scènes, 3 quêtes, 2 notes | Moustache de Ronceval |
| La Boîte de découverte | Cats | 5 prétirés, 8 PNJ, 11 scènes, 7 quêtes, 2 notes | Étincelle |
| Nuit rouge à Night City | Cyberpunk RED | 3 PJ, 3 PNJ, 3 scènes, 2 quêtes, 1 note | Vex « V » Nakamura |

Comptes : `mj@exemple.test` / `motdepasse` (propriétaire des 4 campagnes) et `pj@exemple.test` / `motdepasse` (PJ dans les 4 campagnes).

### 10.5 Fichiers de référence pour la reproduction

| Besoin | Fichiers |
| --- | --- |
| Infrastructure & runtime | `Dockerfile`, `compose.yaml`, `docker/`, `.env*`, `composer.json`, `phpunit.xml*` |
| Contrat de système | `src/GameSystem/GameSystemInterface.php`, `AbstractGameSystem.php`, `GameSystemRegistry.php` |
| Règles et schémas | `src/GameSystem/Dnd5eSystem.php`, `CatsSystem.php`, `CyberpunkSystem.php` |
| Sécurité | `src/Security/`, `src/Security/Voter/`, `config/packages/security.yaml` |
| Filtrage et validation | `src/Doctrine/CampaignFilterExtension.php`, `src/EventSubscriber/` |
| API personnalisée | `src/Controller/` |
| Modèle | `src/Entity/`, `migrations/` |
| Seed | `src/Command/SeedCommand.php`, `data/seed*.json` |
| Frontend | `frontend/src/App.jsx`, `frontend/src/lib/`, `frontend/src/views/`, `frontend/src/components/`, `frontend/src/systems/` |
| Tests unitaires (à versionner par domaine) | `tests/` (ex. `tests/Unit/`, `tests/Integration/`), bootstrap PHPUnit |
| Tests e2e | `tests/e2e/run.mjs`, `tests/e2e/lib/env.mjs`, `tests/e2e/suites/` |
| Documentation | `README.md`, `SPECIFICATIONS.md`, `Backlog.md` |
| Production (livrée en P7) | `Dockerfile.prod`, `compose.prod.yaml`, `docker/nginx-proxy.http.conf`, `docker/entrypoint-prod.sh`, `docs/runbook-prod.md` |
| 2FA (livrée en P8) | `src/Service/TwoFactorService.php`, `src/Controller/TwoFactorController.php`, `src/Entity/TwoFactorRecoveryCode.php`, `frontend/src/views/TwoFactorView.jsx`, migration dédiée |

### 10.6 Notes d'inspection et conventions de planification

- **Runtime** : le plan cible **PHP 8.5** pour l'environnement de développement (et CI locale) ; toute dépendance doit être validée sur cette version dès P0.
- **Tests unitaires** : les tests unitaires de chaque domaine sont versionnés au moment du développement des features de ce domaine (P0→P6), pas regroupés en fin de projet.
- **Ordonnancement** : les phases suivent une chaîne de dépendance logique (infra → persistance → auth → authz/rulepacks → contenu → parcours collaboratifs/outils → multi-systèmes & recette).
- La spécification mentionne un `CampaignResourceVoter` ; le code réel applique `CAMPAIGN_EDIT` de `CampaignVoter` aux ressources PNJ/scènes/quêtes/notes. Le plan retient l'implémentation réelle.
- La spécification mentionne `frontend/src/views/player/` ; le code réel regroupe l'espace joueur dans `frontend/src/views/PlayerSpace.jsx` et les vues système. Le plan suit l'arborescence réelle.
- `Backlog.md` contient trois évolutions : export/import JSON depuis l'interface, pagination/recherche serveur, application mobile/client tiers. Elles sont classées hors périmètre V1.
- Les anciennes suites historiques (`test.mjs`, `flows.mjs`, `detail.mjs`, `cats.mjs`) ne sont pas versionnées dans le dépôt ; seules les 13 suites versionnées font foi pour la reproduction (12 locales + `prod-smoke.mjs` externe).
- L'application est prévue pour un usage local ou un réseau de confiance ; le serveur PHP intégré et SQLite ne sont pas des choix de production à grande échelle. L'epic E14/P7 remplace cette hypothèse par une image dédiée, Nginx/PHP-FPM et une instance SQLite unique sauvegardée.
- Le plan retient désormais 15 domaines, 2 personas techniques (DEV, OPS) et 113 stories, dont les stories E14/E15 de prod ready et 2FA puis E16/E17/E18 en P10.
- La 2FA suit TOTP (RFC 6238 : SHA-1, 6 chiffres, période 30 s, fenêtre ±1), avec secret chiffré au repos et codes de secours hashés ; aucun secret n'expose via `/api/me` ni les logs.
- Les suites `prod-smoke.mjs`, `two-factor.mjs` et `npc-system-data.mjs` portent à 13 le nombre de suites e2e versionnées (12 locales + `prod-smoke`) ; leurs assertions sont mesurées (22, 55 et 26).
