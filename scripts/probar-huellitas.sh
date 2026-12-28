#!/bin/sh
# Prueba los servicios en un entorno aparte, con sus propios datos, y lo borra al terminar.
# La demostración de http://localhost:8081 no se toca.
set -u
cd "$(dirname "$0")/.."
export PUERTO="${PUERTO_PRUEBAS:-8091}"
dc() { docker compose -p huellitas-pruebas -f docker-compose.huellitas.yml "$@"; }
trap 'dc --profile pruebas down -v --remove-orphans >/dev/null 2>&1' EXIT
dc --profile pruebas build -q && dc up -d --wait web || { dc logs --tail 40; exit 1; }
dc run --rm pruebas pytest -q -p no:cacheprovider --tb=short "$@"
