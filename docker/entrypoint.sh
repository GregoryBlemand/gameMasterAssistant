#!/bin/sh
set -eu

mkdir -p data var

if [ ! -f vendor/autoload.php ]; then
    composer install --no-interaction --prefer-dist --no-progress
fi

fresh_database=0
if [ ! -f data/gamemaster.db ]; then
    fresh_database=1
fi

php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration

if [ "$fresh_database" = "1" ]; then
    php bin/console app:seed
fi

exec "$@"
