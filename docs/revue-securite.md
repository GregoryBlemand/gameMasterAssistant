# Revue sécurité / exploitation — Table du Maître

- **Date de la revue :** 23/11/2026
- **Version :** commit `152689a` (V1 + V1.1 + durcissement production)
- **Réviseur :** équipe de consolidation P9
- **Périmètre :** routes publiques, erreurs, secrets/tokens, XSS/localStorage, Docker, healthcheck, logs, cache/seed
- **Méthode :** relecture du code et des documents, rejeu des suites unitaires/e2e/prod, contrôles Docker et git
- **Références :** `SPECIFICATIONS.md` §Sécurité, `README.md` §Production et §Authentification, `docs/runbook-prod.md`

## Matrice de contrôle

| # | Thème | Preuve | Contrôle exécuté | Résultat | Risque résiduel / action |
| --- | --- | --- | --- | --- | --- |
| 1 | Routes publiques | `config/packages/security.yaml` : `^/api/health$` en `PUBLIC_ACCESS`, authentification JWT sinon ; `HealthWiringTest` | `GET /api/health` anonyme en 200 ; `/api/me` anonyme en 401 ; image prod saine | Conforme | Aucun |
| 2 | Codes d’erreur | `AuthController`, `InvitationController` (410), validateurs (422), limiteurs (429 + `Retry-After`) | Suites `auth-account.mjs`, `auth-refresh.mjs`, `two-factor.mjs` rejouées (477/477 contrôles locaux) | Conforme | Aucun |
| 3 | Secrets et jetons | Cookie `gma_refresh` `HttpOnly`, `Path=/api/auth`, `SameSite=Strict`, `Secure` si HTTPS ; JWT en mémoire ; origin hostile rejeté ; `ALLOW_INSECURE_SECRETS=1` ne assouplit que la longueur | `git ls-files`, `ProdEnvCheckTest`, contrôle du rejet des valeurs de dev, recherche de jetons dans les logs | Conforme avec réserve | `.env` de dev versionné (valeurs non sensibles) et aucun scanner de secrets automatique : décision à arbitrer (`DEBT-03`). Aucun secret de production commité ; `.env.prod` supprimé après validation. |
| 4 | XSS / localStorage | `frontend/src/lib/api.js` : token en mémoire uniquement ; `credentials: 'same-origin'` ; pas de `gamemaster.token` / `gamemaster.refresh_token` | Recherche des anciennes clés, inspection du client API, e2e auth | Conforme | Les clés `gamemaster.campaignId` et `gamemaster.initiative.*` restent des préférences UI non sensibles. |
| 5 | Docker | `Dockerfile.prod`, `compose.prod.yaml`, `docker/check-prod-env.sh`, entrypoint sans `app:seed` | Image reconstruite en `T-FIX-01`, `prod-smoke` 22/22 contre l’image réelle, `bin/smoke-prod` vert | Conforme | Aucun |
| 6 | Healthcheck | `/health` et `/api/health`, `docs/runbook-prod.md` | 200 dans la stack prod et dans le smoke ; supervision documentée | Conforme avec réserve | Le health applicatif ne teste pas la base : la supervision DB repose sur les alertes du runbook. |
| 7 | Logs | Monolog JSON sur stderr, canal `alert`, déduplication 60 s, rotation Docker `json-file` | Recherche `"channel":"alert"`, absence de jetons dans `var/log/` et les logs Docker | Conforme | Aucun |
| 8 | Cache et seed | `cache.app` purgé par le runner e2e ; `app:seed --prod` exige un compte vérifié ; `app:seed --force` sur base dédiée | `SeedCommandTest` (13 tests), `SeedCommandIdempotenceTest` (3 tests sur SQLite isolée), rejeu complet du seed | Conforme | `--force` détruit et recrée les campagnes : réservé aux bases de recette/dev, jamais à la prod. |

## Synthèse

- **Findings ouverts :** 2 réserves non bloquantes (`DEBT-03` secrets, healthcheck sans test DB).
- **Aucun secret ni jeton de production commité ou journalisé.**
- **Verdict global :** conforme au périmètre V1/V1.1, sous réserve des deux points ci-dessus consignés dans `Backlog.md` et de la checklist de livraison.
- **Preuves d’exécution :** `docs/checklist-livraison.md`, `docs/recette-v1.md`, suites `composer test` et `npm test`.
