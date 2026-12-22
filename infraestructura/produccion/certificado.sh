#!/bin/sh
# El primer uso copia el certificado antes de arrancar Nginx. Certbot indica
# la carpeta renovada en RENEWED_LINEAGE cuando invoca este script.
set -eu
cd "$(dirname "$0")"
origen=${RENEWED_LINEAGE:-/etc/letsencrypt/live/gestioncapa}
destino=privado/tls
umask 077
temporal=$(mktemp -d "$destino/.nuevo.XXXXXXXX")
trap 'rm -r -- "$temporal"' EXIT
install -m 600 "$origen/privkey.pem" "$temporal/privkey.pem"
install -m 644 "$origen/fullchain.pem" "$temporal/fullchain.pem"
openssl x509 -in "$temporal/fullchain.pem" -checkend 0 -noout
openssl x509 -in "$temporal/fullchain.pem" -pubkey -noout > "$temporal/publica"
openssl pkey -in "$temporal/privkey.pem" -pubout > "$temporal/derivada"
cmp "$temporal/publica" "$temporal/derivada"
mv "$temporal/privkey.pem" "$temporal/fullchain.pem" "$destino/"
if [ -n "${RENEWED_LINEAGE:-}" ]; then
    sh compose.sh exec -T nginx nginx -t
    sh compose.sh exec -T nginx nginx -s reload
fi
