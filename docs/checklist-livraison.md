# Checklist de livraison — Table du Maître

> Date de référence : **23/11/2026**. Toutes les cases sont datées et appuyées sur une commande ou un document versionné. Le relecteur est l’équipe de consolidation P9.

| ID | Contrôle | Commande / preuve | Attendu | Résultat | Relecteur |
| --- | --- | --- | --- | --- | --- |
| `LIV-01` | Migrations à jour | `bin/php bin/console doctrine:migrations:status` ; `ls migrations/` | 10 migrations appliquées, `GET /api/health` en 200 | `OK` — 22/11/2026, rejeu T-FIX-01 | P9 |
| `LIV-02` | Seeds rejouables | `composer setup` ; `app:seed --force` sur base de recette ; `SeedCommandTest` + `SeedCommandIdempotenceTest` | 4 campagnes, 2 comptes, idempotence et `--force` conformes | `OK` — 23/11/2026, 13 + 3 tests verts | P9 |
| `LIV-03` | PHPUnit vert | `composer test`, `composer test:unit`, `composer test:smoke`, `composer test:integration`, `composer test:all` | 275/1193 Unit + 3/13 Smoke + 7/59 Intégration = **285 tests / 1265 assertions** | `OK` — 23/11/2026 (Intégration exécutée dans le conteneur PHP 8.5 + `pdo_sqlite`) | P9 |
| `LIV-04` | `npm test` vert | `npm install`, `npm run test:e2e:build`, `npm test`, `npm run test:prod-smoke`, `npm run test:load` | 10 suites locales **477/477**, `prod-smoke` **22/22**, 11 suites au total | `OK` — 23/11/2026, rejeu T-FIX-06 (assistant campagne, sections MJ/PJ) | P9 |
| `LIV-05` | Build frontend | `composer build:frontend:check` ; artefacts `public/build/app.js`, `app.css` | Bundle présent, servi en 200 | `OK` — 22/11/2026, Node 26.13.1 | P9 |
| `LIV-06` | Variables d’environnement documentées | Matrice dans `README.md`, `.env.prod.example`, `.env.test`, `docker/check-prod-env.sh` | Variables requises contrôlées ; valeurs de dev refusées en prod | `OK` — 23/11/2026, `ProdEnvCheckTest` (4 tests) | P9 |
| `LIV-07` | Aucun secret commité/journalisé | `git ls-files`, recherche de jetons dans `var/log/` et les logs Docker, `docs/revue-securite.md` §3 | Aucun secret de production ; `.env.prod` supprimé après validation | `RÉSERVE` — `.env` de dev versionné (valeurs non sensibles) et aucun scanner automatique ; décision `DEBT-03` | P9 |
| `LIV-08` | Aucun artefact temporaire | `git status --short`, `.gitignore` | Arbre propre ; base de test supprimée ; pas de `.env.prod` ni de backup suivi | `OK` — 23/11/2026 | P9 |
| `LIV-09` | Documentation cohérente | `README.md`, `SPECIFICATIONS.md`, `Backlog.md`, `docs/runbook-prod.md`, `docs/*.md`, `/api/docs` | Backlog structuré, revue datée, recette et checklist présentes, liens valides | `OK` — 23/11/2026 | P9 |
| `LIV-10` | Prod smoke / runbook | `bin/smoke-prod`, `bin/backup-db --json`, `docs/runbook-prod.md` | Smoke vert ; alertes 5xx/429 et sauvegarde documentées | `OK` — 22/11/2026, rejeu T-FIX-01 | P9 |
| `LIV-11` | Tests unitaires frontend | `npm run test:unit:frontend` (Node 26, `node:test`) | 23/23 sur `dice.js`, `initiative.js` et les utilitaires ; aucun lockfile modifié | `OK` — 23/11/2026, helpers extraits de `ToolsView` | P9 |
| `LIV-12` | Signature finale | Date, auteur, commit, environnement, verdict | DoD §7 entièrement cochée en `T-FIX-08` | `OK` — 23/11/2026, G. B., Linux / PHP 8.5.13 / Node 26.13.1 / Docker 5.3.1, verdict vert : PHP 285/1265, JS 23/23, e2e 477/477, prod 22/22, build Node 26 | P9 |

## Consignes d’exécution

1. Pour la suite d’intégration, utiliser `newgrp docker` puis `docker-compose exec -T -e APP_ENV=test app composer test:integration` : le PHP 8.5 local n’a pas `pdo_sqlite`.
2. Les suites e2e locales supposent le bundle frontend construit et une base de test seedée ; `npm run test:e2e:build` reconstruit le bundle puis lance les suites.
3. Toute `RÉSERVE` doit être soit résolue, soit explicitement acceptée dans `docs/revue-securite.md` et `Backlog.md` avant la signature finale.
4. Le verdict final est consigné dans `RETRO-PLANNING.md` (hors dépôt) au moment de `T-FIX-08`.

## Lot C P10 — PNJ alignés sur les fiches joueur (23/11/2026)

| Contrôle | Preuve | Attendu | Résultat |
| --- | --- | --- | --- |
| Migration | `Version20261123130000.php`, `doctrine:migrations:migrate`, `doctrine:schema:validate` | 13 migrations ; SQLite synchronisé ; MySQL à jour | `OK` — colonnes `system_data`, `armor_class`, `initiative_bonus` présentes sur SQLite et MySQL ; seuls les 5 écarts `JSON DEFAULT '[]'` attendus subsistent sur MySQL 8.4 |
| PHPUnit | `composer test:all` | 303 tests / 1370 assertions | `OK` — 289/1273 unitaires, 3/13 smoke, 11/84 intégration |
| Frontend | `npm run build:frontend`, `npm run test:unit:frontend` | bundle construit ; 24 tests JS verts | `OK` — Node 26.13.1 |
| E2E locales | `node tests/e2e/run.mjs` | 12 suites / 543 contrôles | `OK` — dont `npc-stats.mjs` 52/52 et `npc-system-data.mjs` 26/26 |
| Production | image `game-master-assistant:prod` reconstruite, `bin/smoke-prod`, `prod-smoke.mjs` | 8 contrôles smoke + 22 contrôles prod | `OK` — proxy `127.0.0.1:8080` ; `.env.prod` temporaire supprimé après validation |
| Secrets | `git status --short`, `git check-ignore -v .env.prod` | aucun secret de production suivi | `OK` — `.env.prod` ignoré et absent |

Verdict Lot C : vert. Commits thématiques `5fa6607` (backend), `5bf6174` (frontend), `9b06c61` (tests) ; aucun push.
