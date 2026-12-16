#!/usr/bin/env bash
# Prueba de humo del sistema completo sobre Docker.
# Repite exactamente la demo de la exposición:
#   1) todo funciona  2) se detiene el microservicio (502)  3) se recupera
#   4) se detiene la base de datos (503)  5) se recupera
#
# Uso:  bash scripts/smoke-test.sh      (con los contenedores ya levantados)

set -u
WEB="${WEB:-http://localhost:8080}"
fallos=0
sin_cache=false

ok()   { echo "  OK    $1"; }
mal()  { echo "  FALLA $1"; fallos=$((fallos + 1)); }

# Código HTTP de una URL
http() { curl -s --max-time 8 -H "X-Sin-Cache: $sin_cache" "$@"; }
codigo() { http -o /dev/null -w '%{http_code}' "$1"; }

# Espera hasta que una URL devuelva el código esperado
esperar() {
  local url="$1" esperado="$2" intentos="${3:-30}" c
  for _ in $(seq 1 "$intentos"); do
    c=$(codigo "$url")
    [ "$c" = "$esperado" ] && return 0
    sleep 2
  done
  return 1
}

# Comprueba que una URL devuelve el código esperado y, opcionalmente, un texto
verificar() {
  local nombre="$1" url="$2" esperado="$3" texto="${4:-}" c cuerpo
  c=$(codigo "$url")
  if [ "$c" != "$esperado" ]; then mal "$nombre (esperaba $esperado, devolvió $c)"; return; fi
  if [ -n "$texto" ]; then
    cuerpo=$(http "$url")
    case "$cuerpo" in *"$texto"*) ;; *) mal "$nombre (no contiene \"$texto\")"; return ;; esac
  fi
  ok "$nombre"
}

verificar_cache() {
  local nombre="$1" esperado="$2" headers
  headers=$(http -f -D - -o /dev/null "$WEB/api/creditos/pendientes") || {
    mal "$nombre (la consulta falló)"
    return
  }
  if printf '%s\n' "$headers" | tr -d '\r' | grep -qi "^x-cache: $esperado$"; then
    ok "$nombre"
  else
    mal "$nombre (esperaba X-Cache: $esperado)"
  fi
}

echo "== 0. Esperando a que el sistema arranque"
if esperar "$WEB/api/health" 200 45; then ok "web + microservicio respondiendo"; else mal "el sistema no arrancó"; docker compose ps; exit 1; fi

echo "== 1. Las 5 consultas funcionan"
verificar "página principal"                "$WEB/"                              200 "Clientes y Créditos"
verificar "1. /clientes"                    "$WEB/api/clientes"                  200 "Alfreds Futterkiste"
verificar "2. /clientes/ALFKI/facturas"     "$WEB/api/clientes/ALFKI/facturas"   200 "10249"
verificar "3. /facturas/10249"              "$WEB/api/facturas/10249"            200 "Konbu"
verificar "4. /facturas/10249/pagos"        "$WEB/api/facturas/10249/pagos"      200 '"saldo":100.0'
verificar "5. /creditos/pendientes"         "$WEB/api/creditos/pendientes"       200 "Ernst Handel"
verificar "cliente inexistente -> 404"      "$WEB/api/clientes/XXXXX/facturas"   404
verificar "salud: base de datos ok"         "$WEB/api/health"                    200 '"base_datos":"ok"'

echo "== Redis: origen de los datos y respaldo en PostgreSQL"
if docker compose exec -T redis redis-cli DEL huellitas:v1:pendientes >/dev/null; then
  verificar "Redis disponible" "$WEB/api/health/redis" 200 '"redis":"ok"'
  verificar_cache "primera consulta desde PostgreSQL" MISS
  verificar_cache "segunda consulta desde Redis" HIT
  sin_cache=true
  verificar_cache "consulta forzada a PostgreSQL" BYPASS
  sin_cache=false
  if docker compose stop redis >/dev/null; then
    verificar "Redis desconectado" "$WEB/api/health/redis" 200 '"redis":"caido"'
    verificar_cache "con Redis detenido, responde PostgreSQL" BYPASS
    docker compose start redis >/dev/null || mal "no se pudo reiniciar Redis"
  else
    mal "no se pudo detener Redis"
  fi
else
  mal "no se pudo preparar la consulta de Redis"
fi

echo "== 2. Se detiene el microservicio (clientes-api)"
docker stop clientes-api > /dev/null
if esperar "$WEB/api/clientes" 502 10; then ok "el gateway responde 502"; else mal "el gateway no respondió 502"; fi
verificar "mensaje del gateway"             "$WEB/api/clientes"                  502 "microservicio_no_disponible"
verificar "la web sigue sirviendo la página" "$WEB/"                             200 "Clientes y Créditos"
if [ "$(docker inspect -f '{{.State.Running}}' db)" = "true" ]; then ok "la base de datos sigue viva"; else mal "la base de datos se cayó"; fi

echo "== 3. Se recupera el microservicio"
docker start clientes-api > /dev/null
if esperar "$WEB/api/clientes" 200 30; then ok "las consultas vuelven a funcionar"; else mal "no se recuperó"; fi

echo "== 4. Se detiene la base de datos"
docker stop db > /dev/null
sin_cache=true
if esperar "$WEB/api/clientes" 503 15; then ok "el microservicio responde 503"; else mal "no respondió 503"; fi
verificar "mensaje del microservicio"       "$WEB/api/clientes"                  503 "base_datos_no_disponible"
verificar "salud: base de datos caída"      "$WEB/api/health"                    200 '"base_datos":"caida"'

echo "== 5. Se recupera la base de datos"
docker start db > /dev/null
if esperar "$WEB/api/clientes" 200 30; then ok "todo vuelve a funcionar"; else mal "no se recuperó"; fi
sin_cache=false
verificar "los datos siguen intactos"       "$WEB/api/creditos/pendientes"       200 "Ernst Handel"

echo
if [ "$fallos" -eq 0 ]; then echo "TODO BIEN: la demo completa funciona."; else echo "HAY $fallos FALLO(S)."; fi
exit "$fallos"
