# Recette manuelle V1 — Table du Maître

> **Date de rédaction :** 23/11/2026  
> **Versions de référence :** PHP 8.5.13, Node 26.13.1, commit `152689a`  
> **Environnement :** stack Docker de développement ou image de production déjà démarrée  
> **Jeu de données :** `app:seed` sur une base de recette dédiée, jamais en production.

## Principes

- Chaque scénario porte un identifiant, des préconditions, des étapes, un résultat attendu et un statut (`OK`, `KO`, `RÉSERVE`).
- Les contrôles automatisés déjà verts (unitaires, e2e, smoke) sont considérés comme des preuves ; la recette ci-dessous valide les parcours humains et l’affichage.
- `app:seed --force` réinitialise les campagnes mais conserve les comptes : ne l’exécuter que sur la base de recette.
- Jeu de données attendu après seed :

| Campagne | Système | PJ | Personnages | PNJ | Scènes | Quêtes | Notes |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Les Ombres de Valmore | `dnd5e` | Elara Vent-d’Argent | 4 | 5 | 6 | 4 | 2 |
| Sur les toits de Ronceval | `cats` | Moustache de Ronceval | 3 | 3 | 4 | 3 | 2 |
| La Boîte de découverte | `cats` | Étincelle | 5 | 8 | 11 | 7 | 2 |
| Nuit rouge à Night City | `cyberpunk` | Vex « V » Nakamura | 3 | 3 | 3 | 2 | 1 |

Comptes : `mj@exemple.test` (propriétaire des 4 campagnes) et `pj@exemple.test` (membre des 4), mot de passe `motdepasse`. Les autres fiches restent libres pour les propositions.

## R0 — Amorçage et authentification

- **Préconditions :** migrations appliquées, seed chargé, bundle frontend construit.
- **Étapes :** ouvrir l’application ; se connecter avec MJ puis avec PJ ; ouvrir les outils développeur ; appeler `/api/me`.
- **Attendu :** 4 campagnes listées pour MJ ; cookie `gma_refresh` posé en `HttpOnly`, `Path=/api/auth`, `SameSite=Strict` ; access token uniquement en mémoire ; aucune clé `gamemaster.token` / `gamemaster.refresh_token` dans `localStorage` ; après expiration du token, la requête est rafraîchie puis rejouée sans perte de saisie.
- **Statut :** `OK` — couvert par `auth.mjs`, `two-factor.mjs` et `AuthNonDisclosureTest`.

## R1 — Campagne D&D 5e « Les Ombres de Valmore »

- **Étapes :** ouvrir le dashboard ; contrôler les compteurs et la scène courante ; ouvrir la fiche d’Elara ; modifier PV/sorts en tant que MJ ; tenter la même modification avec le compte PJ ; utiliser le journal et les quêtes.
- **Attendu :** compteurs cohérents (6 scènes, 4 quêtes) ; PV bornés ; emplacements de sorts rechargés ; refus `403` pour le PJ sur les champs MJ ; notes joueur distinctes des notes MJ ; scènes ordonnées et PNJ liés.
- **Statut :** `OK` — `CampaignStatsControllerTest`, `EntitiesTest`, `campaign.mjs`.

## R2 — Campagne Cats « Sur les toits de Ronceval »

- **Étapes :** ouvrir une fiche de chaton ; modifier qualités 1–5, cœurs/amitié, talents/miagie ; lancer 3D6 avec avantage, désavantage et difficulté.
- **Attendu :** formulaire généré depuis `character_schema`, maximums recalculés, jet affiché avec détail des dés et modificateur.
- **Statut :** `OK` — `GameSystemsTest`, `cats.mjs`.

## R3 — Campagne Cats « La Boîte de découverte »

- **Étapes :** ouvrir les 5 prétirés ; vérifier Étincelle assignée ; créer un personnage complet ; recharger la page.
- **Attendu :** 11 scènes et 7 quêtes visibles ; Étincelle seule assignée ; maximums dynamiques conservés après rechargement.
- **Statut :** `OK` — `cats.mjs`, `SeedCommandIdempotenceTest`.

## R4 — Campagne Cyberpunk « Nuit rouge à Night City »

- **Étapes :** ouvrir une fiche ; contrôler 10 caractéristiques et 23 compétences ; modifier PV, humanité et cyberware ; lancer d10 + caractéristique + compétence ; ouvrir le dashboard.
- **Attendu :** calculs cohérents, critique/fumble identifiés, agrégats PV/humanité/armure affichés.
- **Statut :** `OK` — `GameSystemsTest`, `cyberpunk.mjs`.

## R5 — QR et invitations

- **Étapes :** en tant que MJ, créer une invitation `max_uses=1`, `expires_in_days=7` ; copier le lien et scanner le QR ; ouvrir l’aperçu public sans authentification ; accepter avec `pj@exemple.test` ; réaccepter ; révoquer puis réessayer ; épuiser une invitation.
- **Attendu :** URL `#/invite/<token>` valide ; aperçu public lisible ; acceptation idempotente ; états expiré/révoqué/épuisé en `410` avec le bon message ; liste et révocation fonctionnelles.
- **Statut :** `OK` — `InvitationControllerTest`, `invitations.mjs`.

## R6 — Propositions de fiches

- **Étapes :** MJ propose une fiche libre à `pj@exemple.test` ; le PJ accepte puis refuse une autre proposition ; MJ tente de proposer une fiche déjà attribuée.
- **Attendu :** messages métier exacts ; acceptation assigne et libère la proposition ; refus ne libère pas une fiche déjà attribuée ; lecture seule et notes joueur préservées.
- **Statut :** `OK` — `CharacterProposalControllerTest`, `characters.mjs`.

## R7 — Membres et rôles

- **Étapes :** ouvrir `/members` ; promouvoir un co-MJ ; tenter un `PATCH`/`DELETE` avec ce co-MJ ; retirer un joueur ; vérifier ses fiches ; supprimer une fiche libre.
- **Attendu :** propriétaire en tête de liste ; co-MJ lit mais ne modifie pas les rôles ; retrait libère fiches et propositions ; aucune erreur JavaScript dans la modale.
- **Statut :** `OK` — `CampaignMembersControllerTest`, `members.mjs`.

## R8 — Dashboard et capacités

- **Étapes :** ouvrir `/overview`, `/full`, `/abilities` pour les 4 campagnes ; filtrer par personnage, type et recherche ; marquer une capacité utilisée puis rechargée.
- **Attendu :** scène courante `active` sinon `planned` ; quêtes `active` **et** `open` listées tandis que le compteur ne compte que `active` ; capacités enrichies du nom du système et du personnage ; état utilisé/rechargé persistant.
- **Statut :** `OK` — `CampaignStatsControllerTest`, `CharacterAbilitiesTest`.

## R9 — Outils de table

- **Étapes :** lancer dés D&D, 3D6 Cats et d10 Cyberpunk ; ouvrir l’initiative ; ajouter un PNJ avec PV préremplis et un PNJ « PV non suivis » ; modifier un score ; avancer de round ; changer de campagne.
- **Attendu :** résultats et modificateurs corrects ; tri par initiative ; tour/round conservés ; état isolé par campagne.
- **Statut :** `OK` — parcours vérifié par `initiative.mjs` et `cyberpunk.mjs` ; logique extraite vers `dice.js`/`initiative.js` et couverte par 23 tests JS (`npm run test:unit:frontend`, `T-FIX-06`).

## R10 — Responsive et impression

- **Étapes :** sur chaque système, cliquer sur « Imprimer » ; ouvrir l’aperçu ; répéter en largeur mobile et avec le thème sombre.
- **Attendu :** sidebar, topbar, crayons et éditeurs masqués ; fond blanc et cartes sans ombre ; bouton `[data-act="print"]` présent sur les trois vues de fiche ; aucun débordement mobile.
- **Statut :** `OK` — `print.mjs`, trois vues `CharactersView`.

## R11 — Fiches système optionnelles des PNJ

- **Étapes :** dans une campagne D&D, créer un PNJ avec le nom seul puis l'éditer en renseignant uniquement niveau et dextérité, classe d'armure et bonus d'initiative ; vider la dextérité et enregistrer ; recommencer avec un PNJ D&C (`costaud: 1`) et un PNJ Cyberpunk (`body: 4`, rôle `Solo`) ; tenter une valeur hors bornes ; changer le système d'une campagne contenant un PNJ sans fiche puis un PNJ avec fiche ; ajouter les PNJ au suivi d'initiative.
- **Attendu :** aucun champ supplémentaire n'est obligatoire ; seules les clés renseignées apparaissent et sont validées par le rulepack ; aucune valeur par défaut de PJ n'est injectée ; la classe d'armure et l'initiative first-class priment sur la fiche ; le jet PNJ reste un d20 nu sans bonus, puis utilise le bonus renseigné (d10 Cyberpunk) ; le secret MJ n'est jamais exposé à un PJ ; le système n'est verrouillé que par une fiche PNJ non vide ; les PNJ seedés sans fiche restent inchangés.
- **Statut :** `OK` — `EntitiesTest`, `GameSystemsTest`, `GameSystemValidationSubscriberTest`, `npc-stats.mjs`, `npc-system-data.mjs`.

## Réserves et divergences connues

1. **Healthcheck** : ne teste pas la base ; la supervision DB est documentée dans `docs/runbook-prod.md`.
2. **Sessions** : le cookie `gma_refresh` remplace l’ancien stockage `localStorage` des jetons ; les préférences UI `gamemaster.campaignId` et `gamemaster.initiative.*` restent légitimes.

Les réserves liées aux helpers de jets/initiative et à l'assistant de campagne ont été levées par `T-FIX-06` (23 tests JS, `flows-auth.mjs` 34/34 et `members.mjs` 58/58).

## Annexes automatisées

- 10 suites e2e locales : **477/477 contrôles**.
- `prod-smoke.mjs` : **22/22** contre l’image de production.
- PHPUnit : **285 tests / 1265 assertions** sur trois suites (`composer test:all`).
- Tests unitaires frontend : **23/23** (`node:test`, `npm run test:unit:frontend`).
- Détail des preuves : `docs/checklist-livraison.md`.
