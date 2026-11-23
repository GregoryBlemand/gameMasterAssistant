# Runbook de production — Table du Maître

Ce document couvre l'exploitation courante de l'instance SQLite unique : déploiement, supervision, sauvegarde, restauration et retour arrière.

## Principes

- **Une seule instance writer.** Le volume `gma_data` est monté sur `/app/data` dans le conteneur `app`, hors du document root Nginx (`/app/public`). Ne montez jamais ce volume dans un second conteneur applicatif.
- **Aucune sauvegarde versionnée.** `.env.prod`, `data/*.db*` et `data/backups/` sont ignorés par Git.
- **WAL.** La base utilise le journal `write-ahead logging`. Une copie brute de `gamemaster.db` pendant le service est incohérente : utilisez les scripts ci-dessous.

Toutes les commandes sont à lancer depuis la racine du dépôt sur l'hôte. Le fichier `.env.prod` n'est jamais commité.

## Déploiement

1. Vérifier que `.env.prod` est présent et contient les secrets de production (le script `docker/check-prod-env.sh` est appelé automatiquement par l'entrypoint et refuse les valeurs d'exemple).
2. Construire et démarrer l'image :

   ```bash
   docker compose --env-file .env.prod -f compose.prod.yaml up -d --build
   ```

   Pour le profil TLS, ajoutez `--profile tls`. Le proxy démarre seulement quand `/api/health` répond.

3. Avant de remplacer une version en service, taguer l'image en cours pour pouvoir revenir en arrière :

   ```bash
   docker tag game-master-assistant:prod game-master-assistant:pre-$(date +%Y%m%d-%H%M)
   ```

4. Jouer le smoke test post-déploiement :

   ```bash
   bin/smoke-prod
   # avec le profil TLS et un certificat auto-signé :
   bin/smoke-prod --base-url=https://127.0.0.1 --insecure
   ```

   Le script contrôle le proxy (`/health`), l'application (`/api/health`), la coquille et les assets frontend, `/api/docs` et `/api/me` (qui doivent refuser un appel anonyme avec `401`). Toute anomalie fait échouer la commande avec un code non nul.

L'entrypoint applique les migrations, régénère le cache et le préchauffe (`opcache.validate_timestamps=0` impose de **recréer le conteneur**, pas seulement de recharger FPM). Aucun seed n'est lancé automatiquement.

## Supervision et alertes

### Flux de logs

Aucun fichier de log applicatif n'est écrit dans `var/log` en production. Tous les flux convergent vers stdout/stderr puis vers le driver Docker `json-file`, configuré dans `compose.prod.yaml` avec une rotation bornée (`max-size: 10m`, `max-file: 5`) pour `app`, `proxy` et `proxy-tls`.

| Source | Destination | Format |
| --- | --- | --- |
| Symfony / Monolog (`app`, `request`, `doctrine`, …) | stderr du conteneur `app` | JSON (`monolog.formatter.json`) |
| Alertes 5xx / 429 (canal `alert`) | stderr du conteneur `app` | JSON, avec `channel: "alert"` |
| PHP et PHP-FPM (`display_errors=Off`) | stderr du conteneur `app` | texte |
| Nginx accès / erreurs | stdout / stderr de `proxy` | format accès par défaut |
| Supervisor | stdout / stderr de `app` | texte |

Commandes utiles :

```bash
docker compose --env-file .env.prod -f compose.prod.yaml logs --tail=200 app
docker compose --env-file .env.prod -f compose.prod.yaml logs -f app proxy
# alertes uniquement (les logs applicatifs sont en JSON sur une ligne)
docker compose --env-file .env.prod -f compose.prod.yaml logs app | grep '"channel":"alert"'
```

### Alertes 5xx / 429

`App\EventSubscriber\ObservabilitySubscriber` émet une alerte immédiate sur le canal `alert` pour toute réponse `5xx` ou `429`. Le message est `HTTP {status} sur {method} {path}` avec les champs `status`, `signature`, `ip`, `user_agent` et `window_seconds`. Une seule alerte par signature (statut + méthode + chemin) est émise par fenêtre de 60 secondes, afin qu'un brute-force ne noie pas les logs. Aucun corps de requête, jeton ou en-tête `Authorization` n'est journalisé.

Le collecteur de logs doit déclencher une alerte sur :

- tout événement `channel: "alert"` et `status >= 500` (action immédiate) ;
- un pic d'événements `channel: "alert"` et `status == 429` (abus ou erreur de configuration des limites) ;
- l'absence de réponse de `/health` pendant plus de deux minutes (proxy ou healthcheck Docker).

Le healthcheck Docker interroge `/api/health` toutes les 30 secondes ; il indique que PHP répond, **pas** que la base est saine. Complétez-le par un contrôle périodique de `bin/backup-db --json` (qui échoue si `integrity_check` échoue).

### Contrôle post-déploiement

Après chaque mise en production ou rollback, relancez `bin/smoke-prod` puis vérifiez qu'aucune nouvelle alerte `5xx` n'apparaît dans les cinq minutes suivant le démarrage.

Pour un contrôle plus complet (bundle servi, routes protégées, connexion réelle, absence de comptes démo), lancez la suite E2E externe depuis le poste d'exploitation :

```bash
PROD_BASE_URL=https://gma.votre-domaine.example \
  PROD_TEST_EMAIL=ops@votre-domaine.example PROD_TEST_PASSWORD='…' \
  npm run test:prod-smoke
```

`PROD_TEST_EMAIL` doit désigner un compte vérifié non-démo existant : la suite ne crée ni compte ni donnée et n'utilise pas `var/mail` (le SMTP est réel en production). Elle échoue si `mj@exemple.test` ou `pj@exemple.test` parvient à se connecter, ce qui signalerait un seed de démonstration chargé par erreur. `E2E_HTTP_TIMEOUT` (10 000 ms par défaut) borne chaque requête.

Côté dépôt, les contrôles unitaires de configuration, de seed prod, d'artefacts et d'entrypoint se lancent avec `bin/php vendor/bin/phpunit` (ou `composer test:unit`) ; ils ne nécessitent ni Docker ni base de données.

## Performance et budget de réponse

L'entrypoint active `PRAGMA journal_mode=WAL` sur le volume `gma_data` avant de démarrer PHP-FPM : les lectures ne bloquent pas l'unique writer. Il exécute aussi `cache:warmup` ; l'OPcache est configuré avec `validate_timestamps=0`, donc toute mise à jour de code passe par la recréation du conteneur. Les index de lecture ajoutés par `Version20261122183000` couvrent les tris de `/api/campaigns/{id}/overview` et la recherche par jeton de vérification d'email.

Budget cible sur une instance prod-like (10 requêtes concurrentes, 30 secondes) :

| Endpoint | p95 | Taux d'erreur |
| --- | --- | --- |
| `GET /api/me` | ≤ 150 ms | ≤ 1 % |
| `GET /api/campaigns/{id}/overview` | ≤ 300 ms | ≤ 1 % |

Mesure (compte vérifié existant, aucune donnée créée) :

```bash
BENCH_EMAIL=mj@votre-domaine.example BENCH_PASSWORD='…' \
  npm run test:load -- --base-url=http://127.0.0.1:8080 --endpoint=me
npm run test:load -- --endpoint=overview --campaign-id=1 --duration=30 --concurrency=10
npm run test:load -- --endpoint=me --json
```

Le script conserve le refresh token dans le cookie HttpOnly et renouvelle l'access token si nécessaire. `--max-p95` et `--max-error-rate` surchargent les seuils ; un dépassement renvoie un code non nul. Relancez la mesure après chaque changement de schéma, de requête ou de taille de jeu de données, et archivez le résumé JSON avec le compte rendu de déploiement. Le serveur `php -S` local est mono-processus et donne des latences non représentatives.

## Sauvegarde

### À chaud (procédure normale)

Aucune interruption de service. `VACUUM INTO` capture un instantané transactionnellement cohérent, WAL inclus.

```bash
docker compose --env-file .env.prod -f compose.prod.yaml exec app \
  php bin/backup-db --keep=7 --json
```

Sortie JSON : chemin de la sauvegarde, taille, `sha256`, résultat de `integrity_check`, fichiers supprimés par la rotation. `--keep=0` conserve toutes les sauvegardes ; le défaut est 7.

### À froid (fenêtre de maintenance)

```bash
docker compose --env-file .env.prod -f compose.prod.yaml stop app
docker compose --env-file .env.prod -f compose.prod.yaml run --rm --entrypoint php app \
  bin/backup-db --cold --keep=7
docker compose --env-file .env.prod -f compose.prod.yaml start app
curl -fsS http://127.0.0.1:8080/api/health
```

`--cold` exécute `PRAGMA wal_checkpoint(TRUNCATE)`, refuse de continuer si une écriture est active ou si le WAL reste non vide, puis copie le fichier principal.

### Vérification d'une sauvegarde

Chaque sauvegarde est déjà vérifiée à la création. Pour un contrôle indépendant :

```bash
docker compose --env-file .env.prod -f compose.prod.yaml run --rm --entrypoint php app \
  -r '$p = new PDO("sqlite:/app/data/backups/<sauvegarde>.db"); echo $p->query("PRAGMA integrity_check")->fetchColumn(), PHP_EOL;'
```

## Restauration

1. **Arrêter l'application** (instance writer unique) :

   ```bash
   docker compose --env-file .env.prod -f compose.prod.yaml stop app
   ```

2. **Restaurer** en contournant l'entrypoint (`--entrypoint php`) pour éviter que les migrations ne s'appliquent avant la copie :

   ```bash
   docker compose --env-file .env.prod -f compose.prod.yaml run --rm --entrypoint php app \
     bin/restore-db /app/data/backups/<sauvegarde>.db --force
   ```

   `--force` est obligatoire si la base cible existe. La base remplacée est archivée sous `data/backups/gamemaster.pre-restore-<horodatage>.db` et les fichiers `-wal` / `-shm` périmés sont supprimés. Sans `--force`, la commande s'arrête sans rien modifier.

3. **Redémarrer** puis contrôler la santé et une page applicative :

   ```bash
   docker compose --env-file .env.prod -f compose.prod.yaml start app
   curl -fsS http://127.0.0.1:8080/api/health
   curl -fsS http://127.0.0.1:8080/ | grep -o 'app\.[a-z]*\.js' | head -1
   ```

4. **Rollback** : si la restauration est mauvaise, arrêtez à nouveau `app`, restaurez l'archive `gamemaster.pre-restore-*.db` avec la même commande, puis redémarrez.

En cas d'échec pendant la copie, le script remet automatiquement la base précédente en place et conserve l'archive.

## Retour arrière applicatif

Le tag `game-master-assistant:prod` est la version déployée. Si une release est fautive et qu'un tag `pre-*` a été créé avant le déploiement :

```bash
docker tag game-master-assistant:pre-<horodatage> game-master-assistant:prod
docker compose --env-file .env.prod -f compose.prod.yaml up -d --force-recreate app
bin/smoke-prod
```

Recréez le conteneur (et non pas seulement `php-fpm`) : l'OPcache est configuré avec `validate_timestamps=0`. Les volumes `gma_data` et `gma_var` restent en place, donc les données ne sont pas affectées par le retour à l'image précédente.

Si la release fautive a aussi modifié le schéma, appliquez **en plus** la procédure de restauration ci-dessus : arrêtez `app`, restaurez la base d'avant déploiement, puis redémarrez. Les migrations ne sont pas annulées automatiquement.

## Test automatisé

Sur un poste disposant de PHP et de `ext-pdo_sqlite` :

```bash
php tests/backup-db-test.php
```

Le test crée une base temporaire en mode WAL, vérifie l'instantané à chaud, la restauration (comparaison du nombre d'utilisateurs et de l'intégrité), le refus sans `--force`, l'archivage, la rétention et la copie à froid. Il sort avec le code `77` si `ext-pdo_sqlite` est absent (environnement de développement sans pilote).

## Stockage et rétention

| Élément | Emplacement | Persistance |
| --- | --- | --- |
| Base active | volume `gma_data` → `/app/data/gamemaster.db` | Volume nommé Docker |
| WAL / SHM | `/app/data/gamemaster.db-wal`, `-shm` | Même volume, gérés par SQLite |
| Sauvegardes | `/app/data/backups/gamemaster-*.db` | Même volume, rotation `--keep` |
| Archives pré-restauration | `/app/data/backups/gamemaster.pre-restore-*.db` | Même volume, à purger manuellement |
| Logs conteneurs | driver Docker `json-file` | Rotation automatique : 10 Mo × 5 fichiers par service |

Copiez régulièrement le volume `gma_data` sur un stockage externe : une rotation locale ne protège pas contre la perte du volume Docker.

## État de livraison (clôture P9, 23/11/2026)

Image `game-master-assistant:prod` reconstruite depuis le multi-stage Node 26.13.1 / Composer 2.11.2 / PHP 8.5.13, puis démarrée avec un `.env.prod` temporaire (secrets aléatoires, SMTP réel, aucun seed automatique) : `/health` et `/api/health` en 200, `bin/smoke-prod` vert, `prod-smoke.mjs` **22/22** avec un compte vérifié non-démo et absence confirmée des comptes `mj@exemple.test` / `pj@exemple.test`. Le fichier `.env.prod` a été supprimé après validation ; la configuration de production est fournie par l'environnement d'hébergement.

Validations de la release : PHPUnit **285 tests / 1265 assertions** (Unit + Smoke + Intégration SQLite), tests unitaires frontend **23/23** (`node:test`), e2e locales **477/477** sur 10 suites, build Vite contrôlé via `bin/build-frontend --check`. La DoD §7 est entièrement cochée ; le détail des preuves figure dans `docs/checklist-livraison.md`. La stack de production de test a été arrêtée et ses volumes supprimés après le smoke.
