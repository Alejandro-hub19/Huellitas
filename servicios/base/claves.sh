#!/bin/sh
# Crea las claves la primera vez, dentro de un volumen de Docker. Ninguna se guarda en el repositorio.
# Cada servicio recibe solo su carpeta: su clave de base de datos y la que firma las sesiones.
set -eu
nueva() { [ -s "$1" ] || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$1"; chmod 444 "$1"; }
mkdir -p /claves/base /claves/red /claves/agenda /claves/cuidado
nueva /claves/base/postgres
nueva /claves/base/firma
for s in red agenda cuidado; do
  nueva "/claves/base/$s"
  cp -f "/claves/base/$s" "/claves/$s/base"
  cp -f /claves/base/firma "/claves/$s/firma"
done
