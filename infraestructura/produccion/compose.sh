#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
exec docker compose --env-file .env.production \
    --env-file infraestructura/produccion/privado/.env \
    -f compose.production.yml "$@"
