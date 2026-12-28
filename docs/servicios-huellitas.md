# Huellitas al Día con servicios reales

La página deja de guardar en el navegador y usa tres microservicios con PostgreSQL.

| Servicio | Qué hace |
|---|---|
| `red` | Cuentas, inicio de sesión, mascotas, guarderías y personal |
| `agenda` | Cupos, precios, reservas y cancelaciones. Corren 2 copias |
| `cuidado` | Llegada, actividades, fotos, reporte y salida |

Además hay una base PostgreSQL, una cola de eventos en Redis y la entrada web.

## Encender

Con Docker Desktop abierto, desde la raíz del proyecto:

```
docker compose -f docker-compose.huellitas.yml up -d --build
```

Abre http://localhost:8081. Para ver dos perfiles a la vez: http://localhost:8081/pantallas.html

Apagar, conservando los datos: `docker compose -f docker-compose.huellitas.yml down`. Con `-v` al final también borra los datos.

## Qué mostrar en clase

1. **Último cupo.** Mañana hay un solo cupo en Patitas del Río. Reserva con Valeria y Marco: solo uno lo consigue.
2. **Dos pantallas.** Diego registra un paseo y Valeria lo ve en unos 3 segundos.
3. **Un servicio caído.** Ejecuta `docker compose -f docker-compose.huellitas.yml stop cuidado`. La página avisa cuál falta y se puede seguir reservando. Vuelve con `start cuidado`.
4. **Cada servicio con sus datos.** El usuario de `cuidado` no puede leer las tablas de `agenda`:

```
docker compose -f docker-compose.huellitas.yml exec base psql -U postgres -d huellitas -c "SET ROLE cuidado; SELECT * FROM agenda.reserva;"
```

## Probar

```
sh scripts/probar-huellitas.sh
```

Enciende un entorno aparte, corre 20 pruebas y lo borra. Tarda cerca de un minuto y no toca la demostración. En Windows se ejecuta desde Git Bash.

## Límites

- **El pago es simulado.** El servicio `cobros` es la siguiente fase. Tampoco tienen servicio todavía: ayuda, calificaciones, finanzas, indicadores, tecnología y dirección. La página no muestra esos botones.
- **Los perfiles de ejemplo entran sin contraseña** porque `DEMO` vale 1. Con `DEMO` en 0 solo se entra con cuenta propia.
- **Sin HTTPS.** Antes de usar datos reales hay que poner un certificado y `HTTPS=1`.
- **La clave que firma las sesiones la comparten los tres servicios.** Antes de usar datos reales, solo `red` debe poder firmar.
- **Las fotos están en un volumen**, así que `cuidado` corre en una sola copia.
- **No hay copias de respaldo ni limpieza de eventos antiguos.**
- No se ha probado en las 4 máquinas virtuales.
- La constitución actual del proyecto no permite más servicios, escritura ni inicio de sesión. Unir esta rama necesita el acuerdo del equipo.
