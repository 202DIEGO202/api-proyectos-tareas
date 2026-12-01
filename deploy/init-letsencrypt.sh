#!/usr/bin/env bash
# Obtiene el primer certificado de Let's Encrypt y levanta el stack.
# Requisitos: .env con DOMAIN y LETSENCRYPT_EMAIL, y el DNS del dominio apuntando a esta VPS.
# Uso: ./deploy/init-letsencrypt.sh            (producción)
#      STAGING=1 ./deploy/init-letsencrypt.sh  (certificado de prueba, sin límites de Let's Encrypt)
set -euo pipefail
cd "$(dirname "$0")/.."

set -a; source .env; set +a
: "${DOMAIN:?Falta DOMAIN en .env}"
# Sin correo, Let's Encrypt no envía avisos de expiración (la renovación sigue siendo automática).
if [ -n "${LETSENCRYPT_EMAIL:-}" ]; then EMAIL_ARG="--email $LETSENCRYPT_EMAIL"; else EMAIL_ARG="--register-unsafely-without-email"; fi

CONF=deploy/certbot/conf
mkdir -p "$CONF/live/$DOMAIN" deploy/certbot/www

# 1) Certificado temporal autofirmado para que Nginx pueda arrancar con HTTPS.
if [ ! -f "$CONF/live/$DOMAIN/fullchain.pem" ]; then
  echo "Creando certificado temporal..."
  docker compose run --rm --entrypoint "openssl req -x509 -nodes -newkey rsa:2048 -days 1 \
    -keyout /etc/letsencrypt/live/$DOMAIN/privkey.pem \
    -out /etc/letsencrypt/live/$DOMAIN/fullchain.pem -subj /CN=localhost" certbot
fi

docker compose up -d --build api nginx

# 2) Borra el temporal y pide el certificado real por desafío HTTP-01.
docker compose run --rm --entrypoint "rm -rf /etc/letsencrypt/live/$DOMAIN /etc/letsencrypt/archive/$DOMAIN /etc/letsencrypt/renewal/$DOMAIN.conf" certbot
STAGING_ARG=""; [ "${STAGING:-0}" = "1" ] && STAGING_ARG="--staging"
docker compose run --rm --entrypoint "certbot certonly --webroot -w /var/www/certbot \
  $STAGING_ARG $EMAIL_ARG --agree-tos --no-eff-email -d $DOMAIN" certbot

# 3) Recarga Nginx con el certificado real y arranca la renovación automática.
docker compose exec nginx nginx -s reload
docker compose up -d certbot
echo "Listo. Verifica: curl https://$DOMAIN/api/v1/health"
