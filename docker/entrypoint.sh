#!/bin/sh
set -eu

mkdir -p data var

if [ ! -f vendor/autoload.php ]; then
    composer install --no-interaction --prefer-dist --no-progress
fi

fresh_sqlite=0
case "${DATABASE_URL:-}" in
    sqlite:*) [ ! -f data/gamemaster.db ] && fresh_sqlite=1 ;;
esac

php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration

case "${DATABASE_URL:-}" in
    mysql:*|mariadb:*)
        # La base MySQL est fournie par le service `mysql` : migrations puis
        # seed idempotent (sans --force). GMA_SKIP_SEED=1 permet de démarrer
        # avec une base volontairement vide.
        if [ "${GMA_SKIP_SEED:-0}" != "1" ]; then
            php bin/console app:seed --no-interaction
        fi
        ;;
    *)
        if [ "$fresh_sqlite" = "1" ]; then
            php bin/console app:seed --no-interaction
        fi
        ;;
esac

exec "$@"
