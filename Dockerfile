FROM php:8.5.13-cli-bookworm

ENV COMPOSER_ALLOW_SUPERUSER=1 \
    COMPOSER_HOME=/app/var/composer

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        curl \
        git \
        unzip \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

RUN docker-php-ext-install pdo_mysql

COPY --from=composer:2.11.2 /usr/bin/composer /usr/bin/composer
COPY docker/php.ini /usr/local/etc/php/conf.d/zz-app.ini
COPY docker/entrypoint.sh /usr/local/bin/app-entrypoint

# Les fichiers sources peuvent etre en 770 sur l'hote (core.fileMode=false) :
# le COPY preserve ces droits, donc forcer 755/644 pour que l'utilisateur
# non-root du conteneur (UID 1000) puisse lire le script et la configuration.
RUN chmod 755 /usr/local/bin/app-entrypoint \
    && chmod 644 /usr/local/etc/php/conf.d/zz-app.ini

WORKDIR /app

EXPOSE 8000

ENTRYPOINT ["/usr/local/bin/app-entrypoint"]
CMD ["php", "-S", "0.0.0.0:8000", "-t", "public"]
