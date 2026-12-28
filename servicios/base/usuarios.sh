#!/bin/sh
# Un esquema y un usuario por servicio: el de cuidado no puede leer ni escribir en agenda.
set -eu
for s in red agenda cuidado; do
  psql -v ON_ERROR_STOP=1 -U postgres -d huellitas -v u="$s" -v c="$(cat /claves/$s)" <<'SQL'
CREATE ROLE :"u" LOGIN PASSWORD :'c';
CREATE SCHEMA :"u" AUTHORIZATION :"u";
SQL
done
psql -v ON_ERROR_STOP=1 -U postgres -d huellitas <<'SQL'
CREATE EXTENSION btree_gist;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO agenda;
SQL
