#!/bin/sh
# Valide la configuration minimale d'une instance de production.
# Utilisé par l'entrypoint de l'image prod et appelable localement avant un déploiement.
set -eu

die() {
    echo "Erreur : $*" >&2
    exit 1
}

require_env() {
    name=$1
    eval "value=\${$name:-}"
    [ -n "$value" ] || die "La variable $name doit etre definie."
}

for name in APP_ENV APP_DEBUG APP_SECRET JWT_SECRET APP_URL DEFAULT_URI MAIL_FROM MAILER_DSN DATABASE_URL \
    LOGIN_RATE_LIMIT LOGIN_RATE_WINDOW REGISTER_RATE_LIMIT REGISTER_RATE_WINDOW \
    RECOVERY_RATE_LIMIT RECOVERY_RATE_WINDOW TWO_FACTOR_RATE_LIMIT TWO_FACTOR_RATE_WINDOW; do
    require_env "$name"
done

[ "$APP_ENV" = "prod" ] || die "APP_ENV doit valoir prod."
[ "$APP_DEBUG" = "0" ] || die "APP_DEBUG doit valoir 0."

case "$APP_URL" in
    http://*|https://*) ;;
    *) die "APP_URL doit etre une URL http:// ou https://." ;;
esac

case "$DEFAULT_URI" in
    http://*|https://*) ;;
    *) die "DEFAULT_URI doit etre une URL http:// ou https://." ;;
esac

case "$MAIL_FROM" in
    *@*) ;;
    *) die "MAIL_FROM doit contenir une adresse email." ;;
esac

case "$MAILER_DSN" in
    smtp://*|smtps://*) ;;
    *) die "MAILER_DSN doit etre une URL SMTP (smtp:// ou smtps://)." ;;
esac

mailer_lower=$(printf '%s' "$MAILER_DSN" | tr '[:upper:]' '[:lower:]')
case "$mailer_lower" in
    *votre-domaine.example*|*exemple.test*|*:motdepasse@*|*utilisateur:*|*remplace*|*a-remplacer*|*placeholder*)
        die "MAILER_DSN utilise une valeur d'exemple : remplacez-la par votre serveur SMTP."
        ;;
esac

case "$DATABASE_URL" in
    sqlite:////*) ;;
    *) die "DATABASE_URL doit etre une URL SQLite absolue (sqlite:////app/data/gamemaster.db)." ;;
esac

check_known_bad_secret() {
    name=$1
    value=$2
    lower=$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')

    case "$lower" in
        *build-placeholder*|*remplace*|*a-remplacer*|*placeholder*|*change*|*dev*|*exemple*|*example*|*test*|*motdepasse*|*password*|*secret-qui-veut-dire-secret*)
            die "$name utilise une valeur de developpement ou un exemple."
            ;;
    esac
}

check_secret() {
    name=$1
    value=$2

    check_known_bad_secret "$name" "$value"

    if [ "${ALLOW_INSECURE_SECRETS:-0}" != "1" ]; then
        [ "${#value}" -ge 64 ] || die "$name doit contenir au moins 64 caracteres (openssl rand -hex 32)."
    fi
}

check_secret APP_SECRET "$APP_SECRET"
check_secret JWT_SECRET "$JWT_SECRET"

[ "$APP_SECRET" != "$JWT_SECRET" ] || die "APP_SECRET et JWT_SECRET doivent etre distincts."

if [ "${ALLOW_INSECURE_SECRETS:-0}" = "1" ]; then
    echo "Attention : controle de longueur des secrets assoupli (ALLOW_INSECURE_SECRETS=1)." >&2
fi
