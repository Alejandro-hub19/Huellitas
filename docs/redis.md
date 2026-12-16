# Redis en Huellitas

Redis guarda temporalmente las respuestas de las cinco consultas del panel: clientes, facturas de un cliente, detalle de factura, pagos y saldo, y créditos pendientes. PostgreSQL sigue siendo la fuente de los clientes, las facturas y los pagos. Redis es un servicio de infraestructura que usa el microservicio `clientes-api`.

## Cómo se implementó

- **Primera petición.** FastAPI busca en Redis una clave por consulta y por identificador cuando corresponde. Si no encuentra un resultado, ejecuta el SQL en PostgreSQL y guarda la respuesta en Redis durante **30 segundos** por defecto.
- **Peticiones repetidas.** Mientras la clave está vigente, FastAPI devuelve la respuesta guardada. El panel muestra **Origen: Redis** y permite ver el SQL que generó los datos originalmente.
- **Consulta directa.** Si se activa **Consultar sin caché**, Redis no está disponible o no se configuró, FastAPI consulta PostgreSQL. El panel consulta el estado de Redis por separado en `/health/redis`.
- **Despliegue.** Redis corre en la misma red interna de Docker que la API y sin un puerto publicado. En las variantes con máquinas virtuales, Redis corre junto a la API. La variable `CACHE_TTL_SECONDS` configura la caducidad. La API admite `REDIS_URL` y funciona sin ella.

La cabecera de las respuestas exitosas indica el origen.

| Cabecera | Qué ocurrió |
|---|---|
| `X-Cache: MISS` | PostgreSQL respondió y se guardó el resultado en Redis. |
| `X-Cache: HIT` | Redis devolvió un resultado guardado. |
| `X-Cache: BYPASS` | PostgreSQL respondió y la respuesta no se guardó en Redis. |

## Demostración desde el panel

1. Desde la raíz del proyecto, ejecuta `docker compose up -d --build` y abre [el panel de Huellitas](http://localhost:8080). Pulsa **Ver detalles técnicos** para ver la arquitectura, el origen y el SQL.
2. Selecciona **Créditos pendientes**. Con la casilla **Consultar sin caché** desmarcada y la caché vacía, el origen será **PostgreSQL (guardado en Redis)**. Si ya ves **Redis**, espera 30 segundos antes de repetir.
3. Pulsa **Repetir consulta** dentro de los 30 segundos. Verás **Origen: Redis** y los mismos saldos. Abre **Ver el SELECT de esta consulta** para ver el SQL que produjo el resultado.
4. Ejecuta `docker compose stop redis` y espera el aviso **Redis desconectado · Consultas disponibles**. Pulsa **Repetir consulta** para comprobar que el panel devuelve los saldos desde **PostgreSQL (sin caché)**. Ejecuta `docker compose start redis` para reactivarlo.
5. Para demostrar una falla de PostgreSQL, activa **Consultar sin caché** y sigue la [demo de fallas](demo-falla.md). Una respuesta que ya está en Redis puede servirse hasta que caduque. Al terminar, desmarca la casilla.

Con los datos de ejemplo, la latencia puede variar poco. La etiqueta de origen muestra si FastAPI evitó repetir la consulta en PostgreSQL. Si en el futuro se registran pagos desde la API, se deben invalidar las entradas de pagos y créditos pendientes cuando un pago se confirme.
