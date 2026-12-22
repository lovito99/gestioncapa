#!/bin/bash
# Prueba las dos imágenes ya construidas. Solo se crean volúmenes temporales.
set -euo pipefail
carpeta=$(mktemp -d)
proyecto="prueba-gestioncapa-$(openssl rand -hex 6)"
tar -xzf "${1:?Indica el paquete de producción}" -C "$carpeta"
cd "$carpeta"
componer() {
    sh infraestructura/produccion/compose.sh -p "$proyecto" -f prueba.yml "$@"
}
limpiar() {
    componer down -v || true
    rm -rf "$carpeta"
}
cat > .env.production <<CONFIG
dominioPortal=app.example.org
dominioApi=api.example.org
dominioSala=meet.example.org
ipVideo=192.0.2.10
ADMIN_EMAIL=admin@example.org
registroImagenes=${2:?Indica el registro}
revision=${3:?Indica la revisión}
redPortal=172.29.234
CONFIG
cat > prueba.yml <<'YAML'
services:
  nginx:
    ports: !override ["127.0.0.1::443", "127.0.0.1::80"]
  jvb:
    ports: !reset []
  backend:
    pull_policy: never
    environment:
      NODE_EXTRA_CA_CERTS: /tmp/ca.pem
    volumes:
      - ./infraestructura/produccion/privado/tls/fullchain.pem:/tmp/ca.pem:ro
  migrar:
    pull_policy: never
  frontend:
    pull_policy: never
YAML
trap limpiar EXIT
node infraestructura/produccion/preparar.mjs
privado=infraestructura/produccion/privado
cp "$privado/.env" copia
node infraestructura/produccion/preparar.mjs
cmp copia "$privado/.env"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=app.example.org \
    -addext 'subjectAltName=DNS:app.example.org,DNS:api.example.org,DNS:meet.example.org' \
    -keyout "$privado/tls/privkey.pem" -out "$privado/tls/fullchain.pem" 2>/dev/null
chmod 644 "$privado/tls/fullchain.pem"
componer config --quiet
componer up -d --no-build --wait --wait-timeout 180
componer exec -T nginx nginx -t
puertoHttp=$(componer port nginx 80 | cut -d: -f2)
reto=.well-known/acme-challenge
mkdir -p "$privado/acme/$reto"
echo prueba > "$privado/acme/$reto/control"
for dominio in app api meet; do
    origen="http://$dominio.example.org:$puertoHttp"
    destino="$dominio.example.org:$puertoHttp:127.0.0.1"
    curl -fsS --resolve "$destino" "$origen/$reto/control" | grep -qx prueba
    test "$(curl -sS --resolve "$destino" -o /dev/null -w '%{http_code}' "$origen/")" = 308
done
puerto=$(componer port nginx 443 | cut -d: -f2)
consultar() {
    curl --fail --silent --show-error --cacert "$privado/tls/fullchain.pem" \
        --resolve "$1.example.org:$puerto:127.0.0.1" "https://$1.example.org:$puerto$2"
}
consultar app / > pagina
script=$(grep -oE '/assets/[^"]+\.js"' pagina | head -1 | tr -d '"')
consultar app "$script" > aplicacion.js
test -s aplicacion.js
consultar app /api/health > /dev/null
estado=$(curl -sS -o /dev/null -w '%{http_code}' --cacert "$privado/tls/fullchain.pem" \
    --resolve "api.example.org:$puerto:127.0.0.1" "https://api.example.org:$puerto/")
test "$estado" = 404
consultar api '/api/health?control=pruebaPrivada' | grep '"database":"ready","redis":"ready"'
componer logs nginx > acceso
if grep -q pruebaPrivada acceso; then
    echo "El proxy registró la consulta de la URL." >&2
    exit 1
fi
consultar meet /config.js > /dev/null
consultar meet /libs/lib-jitsi-meet.min.js > /dev/null
consultar meet /http-bind > /dev/null
componer exec -T backend node -e "fetch('http://127.0.0.1:8080/api/health').then(r => { if (r.status !== 403) process.exit(1) })"
estado=$(componer exec -T prosody curl -sS -o /dev/null -w '%{http_code}' --cacert /dev/stdin \
    -X POST https://api.example.org/api/jitsi/events/acceso < "$privado/tls/fullchain.pem")
test "$estado" = 401
for dominio in meet.example.org conference.meet.example.org; do
    componer exec -T prosody prosodyctl --config /run/prosody/config/prosody.cfg.lua shell module list "$dominio" > "$dominio"
done
grep -w filter_direct_messages meet.example.org
grep -w gestioncapa conference.meet.example.org
