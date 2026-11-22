# Runbook de production — Table du Maître

Ce document couvre l'exploitation courante de l'instance SQLite unique. Les sections monitoring/alertes seront complétées avec `T-PROD-10`.

## Principes

- **Une seule instance writer.** Le volume `gma_data` est monté sur `/app/data` dans le conteneur `app`, hors du document root Nginx (`/app/public`). Ne montez jamais ce volume dans un second conteneur applicatif.
- **Aucune sauvegarde versionnée.** `.env.prod`, `data/*.db*` et `data/backups/` sont ignorés par Git.
- **WAL.** La base utilise le journal `write-ahead logging`. Une copie brute de `gamemaster.db` pendant le service est incohérente : utilisez les scripts ci-dessous.

Toutes les commandes sont à lancer depuis la racine du dépôt sur l'hôte. Le fichier `.env.prod` n'est jamais commité.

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

Copiez régulièrement le volume `gma_data` sur un stockage externe : une rotation locale ne protège pas contre la perte du volume Docker.
