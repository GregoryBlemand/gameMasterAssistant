#!/bin/sh
# Entrypoint de l'image de production : aucune donnee de demonstration n'est chargee.
set -eu

die() {
    echo "Erreur : $*" >&2
    exit 1
}

command -v check-prod-env >/dev/null 2>&1 || die "Le script check-prod-env est absent de l'image."
check-prod-env

mkdir -p data var/cache var/log var/mail

php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration --env=prod --no-debug
# Le mode WAL est une propriété persistante du fichier SQLite : le poser ici,
# avant l'ouverture des connexions FPM, permet les lectures concurrentes.
php bin/console dbal:run-sql 'PRAGMA journal_mode=WAL' --env=prod --no-debug >/dev/null
php bin/console cache:clear --no-warmup --env=prod --no-debug
php bin/console cache:warmup --env=prod --no-debug

if [ "$(id -u)" = "0" ]; then
    chown -R www-data:www-data data var public
fi

exec "$@"
