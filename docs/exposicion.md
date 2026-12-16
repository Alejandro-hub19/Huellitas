# Guía para la exposición (≈ 10 minutos)

Este documento es un apoyo para explicar el proyecto con tus propias palabras. No hay que memorizarlo: sirve para tener claro **qué decir y en qué orden**.

Antes de empezar, ten listo:

- Docker Desktop abierto y el sistema levantado (`docker compose up -d --build`).
- El navegador en http://localhost:8080 y una terminal en la carpeta del proyecto.
- El guion de la falla a mano: [`demo-falla.md`](demo-falla.md).

En el panel, activa **Ver detalles técnicos** para mostrar el diagrama, el origen de los datos y el SQL durante la exposición.

---

## 1. Qué es (30 segundos)

> "Hicimos un microservicio de **clientes y créditos**. Consulta la base de datos Northwind y responde 5 preguntas: qué clientes hay, qué facturas tiene cada uno, qué contiene una factura, cuánto se ha pagado y cuánto se debe. Una página web muestra los resultados."

## 2. Arquitectura (1 minuto)

```
Navegador ──► web + API Gateway (nginx) ──► clientes-api (FastAPI) ──► PostgreSQL
              contenedor 1                  contenedor 2              contenedor 3
```

Puntos a decir:

- Cuatro contenedores alojan la web, la API, PostgreSQL y Redis. La [guía de Redis](redis.md) explica cómo mostrar el origen de una respuesta en el panel.
- La web **nunca toca la base de datos**; solo habla con la API.
- El **API Gateway** (nginx) es la única puerta de entrada: la página pide `/api/...` y el gateway lo reenvía al microservicio.
- Si una pieza se cae, las otras siguen vivas. Eso lo vamos a demostrar.

Se puede mostrar el diagrama que aparece abajo a la izquierda en la web: se actualiza en vivo.

## 3. Tecnologías y por qué (1 minuto)

| Pieza | Tecnología | Por qué |
|---|---|---|
| Microservicio | Python + FastAPI | Rápido de escribir y genera la documentación de la API sola (`/docs`) |
| Base de datos | PostgreSQL | Gratis, ligera en Docker, y permite consultas con `WITH` y `FILTER` |
| Web | HTML + JavaScript | Sin librerías externas: funciona sin internet |
| Gateway | nginx | Sirve la página y reenvía las peticiones a la API |
| Despliegue | Docker Compose | Todo se levanta con un solo comando |

## 4. Las 5 consultas en vivo (3 minutos)

Recorre los botones del menú de arriba abajo. En cada uno señala el endpoint que aparece debajo del título.

| # | Qué hacer | Qué decir | Idea del SQL |
|---|---|---|---|
| 1 | Clic en **Clientes**. Escribe algo en el buscador. | "12 clientes con su ciudad y país." | `SELECT` simple sobre `customers`. |
| 2 | Clic en un cliente (por ejemplo ALFKI). | "Sus 3 facturas con el total de cada una." | `JOIN` de `orders` con `order_details` y `SUM(precio × cantidad × (1 − descuento))` agrupado por factura. |
| 3 | Clic en la factura 10249. | "Dos productos; los subtotales suman 254." | `JOIN` con `products`. |
| 4 | Clic en **Ver pagos y saldo**. | "Pagó 100 y 54: **154**. Falta **100**. El saldo es total menos pagos." | Suma de `pagos` por factura; el saldo se **calcula**, no se guarda. |
| 5 | Clic en **Créditos pendientes**. | "9 clientes deben dinero; el que más debe es Ernst Handel con 1 360. Total por cobrar: 3 852." | `WITH` que calcula total y pagado por factura, `GROUP BY` cliente, `HAVING saldo > 0` y `ORDER BY saldo DESC`. |

### Mostrar el SELECT de cada consulta

Debajo de cada resultado hay un panel **"Ver el SELECT que se ejecutó"**. Al abrirlo se ve el SQL exacto, con el valor que escribiste (por ejemplo `WHERE order_id = 10249`), y queda abierto en las demás consultas. Tiene botón **Copiar**.

Para mostrar las **tablas** directamente en la base (clientes, facturas, pagos y créditos), una sola orden:

```powershell
docker exec db psql -U postgres -d northwind -f /sql/demo-tablas.sql
```

Imprime, en este orden: la tabla de clientes, la de facturas con su total, la de pagos, el saldo de cada factura (total − pagos) y los créditos pendientes. Si prefieres una herramienta gráfica (DBeaver o pgAdmin), conéctate a `localhost`, puerto `5433`, usuario `postgres`, clave `postgres`, base `northwind` y pega los SELECT de [`sql/demo-tablas.sql`](../sql/demo-tablas.sql).

Dos datos para recordar:

- **Northwind no trae pagos**, así que creamos la tabla `pagos` (id, factura, fecha, monto, método) con datos de prueba.
- Los 5 SELECT están en `sql/consultas.sql`; la API ejecuta exactamente los mismos.

## 5. La falla (3 minutos): la parte más importante

Sigue [`demo-falla.md`](demo-falla.md). Resumen:

1. En la terminal: `docker stop clientes-api`.
2. Espera unos 3 a 4 segundos: el indicador pasa a **rojo** y en el diagrama `clientes-api` se corta.
3. Haz clic en cualquier consulta: tras unos 3 segundos de carga aparece el error **502** con el recorrido de la petición. Esa pausa es normal (Docker demora ese tiempo en avisar que el servicio ya no existe); úsala para explicar qué está pasando.
4. `docker compose ps`: `web` y `db` siguen *running*; solo `clientes-api` está detenido.
5. Explica el porqué (ver abajo).
6. `docker start clientes-api`: todo vuelve sin reiniciar nada más.

**Qué explicar:**

> "La web no guarda datos; le pide todo al microservicio. Al detenerlo, el gateway intenta reenviar la petición, no encuentra a nadie y responde **502 Bad Gateway**. La web lee ese código y avisa. Lo importante: la base de datos y la web **no se cayeron**. Como cada pieza está en su contenedor, la falla queda aislada. Y para recuperar basta levantar ese contenedor."

Si el profesor pide otra falla, ejecuta `docker stop db` y activa **Consultar sin caché**. El microservicio sigue activo y responde **503** porque no puede llegar a PostgreSQL.

| Código | Quién lo da | Significa |
|---|---|---|
| 502 | El gateway (nginx) | "Intenté hablar con el microservicio y no respondió" |
| 503 | El microservicio | "Estoy vivo, pero mi base de datos no está disponible" |

## 6. Cómo trabajamos (1 minuto, opcional)

- Usamos **Spec Kit** (desarrollo guiado por especificaciones): primero escribimos la constitución, la especificación (qué y por qué), el plan (cómo) y las tareas. Todo está en `specs/`.
- Cada integrante tuvo su parte: base de datos, API, y web con documentación.
- El código está en GitHub y una verificación automática prueba la API y repite la demo de la falla en cada cambio.

---

## Preguntas que pueden hacer

**¿Por qué esto es un microservicio?**
Porque es un servicio independiente: corre solo en su contenedor, tiene una responsabilidad concreta (clientes y créditos), se comunica por HTTP/API y su falla no tumba al resto. Se puede detener, actualizar o escalar sin tocar la web ni la base.

**¿Solo hay un microservicio?**
Sí, para este prototipo. El patrón (servicio aislado, gateway y base propia) está completo. Si se quisiera ampliar, se agregaría otro servicio, por ejemplo de productos o de inventario, detrás del mismo gateway.

**¿Qué pasa si se cae la base de datos?**
El microservicio sigue vivo. Puede servir resultados vigentes de Redis. Si necesita leer PostgreSQL, responde 503 con un mensaje claro. Al volver la base, puede abrir una nueva conexión al recibir otra consulta.

**¿Cómo se podría evitar que una caída deje sin servicio?**
Con varias copias (réplicas) del microservicio detrás del gateway: si una cae, las otras atienden. Con Docker Compose se haría con `--scale clientes-api=2`, quitando antes el nombre y el puerto fijos de ese servicio (no está implementado en el prototipo; es una mejora futura).

**¿Cómo se calcula el saldo?**
Total de la factura menos la suma de sus pagos. No se guarda en una columna para que nunca quede desactualizado.

**¿Por qué una tabla `pagos` nueva?**
Northwind solo registra ventas. Sin pagos no hay forma de saber cuánto se debe.

**¿Por qué Docker?**
Para que cada pieza corra aislada y todo se levante igual en cualquier computador con un solo comando.

**¿Y la seguridad?**
Es un prototipo de solo lectura, sin autenticación. En producción se agregarían inicio de sesión, HTTPS, contraseñas fuera del código y límites de peticiones.

**¿Por qué FastAPI y PostgreSQL?**
FastAPI genera la documentación de la API y valida los datos; PostgreSQL es gratuita y liviana en Docker. SQL Server o Node/Express también habrían servido.

**¿Los datos son reales?**
Es una versión reducida de Northwind (12 clientes, 24 facturas) y los pagos son inventados para la prueba.
