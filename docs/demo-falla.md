# Guion de la demo: detener el servicio y explicar la falla

Duración aproximada: 5 minutos. Ten abiertas dos ventanas: la web (http://localhost:8080) y una terminal en la carpeta del proyecto.

---

## Paso 0. Antes de presentar

```powershell
docker compose up -d --build
docker compose ps
```

Los tres contenedores (`db`, `clientes-api` y `web`) deben salir en estado **running** (y `clientes-api` y `db` en **healthy**). En la web, el indicador de arriba a la derecha debe estar en **verde: "Todos los servicios activos"**, y en el menú de la izquierda, el diagrama de arquitectura con las tres piezas en verde.

> Si quieres comprobar todo el guion de forma automática antes de presentar: `bash scripts/smoke-test.sh` (en Git Bash). Repite los pasos 2 a 5 sobre los contenedores reales.

---

## Paso 1. Mostrar que todo funciona

Haz clic en los 5 botones, en este orden. Los datos de ejemplo están pensados para que se vea bien:

| Botón | Qué escribir | Qué señalar |
|---|---|---|
| 1. Clientes | (nada) | 12 clientes con ciudad y país. Clic en uno te lleva a sus facturas. |
| 2. Facturas de un cliente | `ALFKI` | 3 facturas con su total. |
| 3. Detalle de factura | `10249` | Productos, cantidades, precios y subtotal. |
| 4. Pagos y saldo | `10249` | 2 abonos (100 + 54) sobre un total de 254: **saldo 100**. |
| 5. Créditos pendientes | (nada) | Ernst Handel es el mayor deudor (1 360). Ordenado de mayor a menor. |

> Frase sugerida: "Cada botón llama a un endpoint del microservicio, y cada endpoint ejecuta un SELECT sobre Northwind. Los pagos salen de una tabla que creamos nosotros, porque Northwind no la trae."

---

## Paso 2. Provocar la falla

En la terminal:

```powershell
docker stop clientes-api
```

En la web:

1. En unos 3 segundos el indicador cambia a **rojo: "Microservicio caído"**, y en el diagrama del menú el nodo `clientes-api` se pone rojo y parpadea, con la línea cortada.
2. Haz clic en cualquier botón (o en **Consultar**). Tras unos 3 segundos de animación de carga aparece el recuadro rojo **"El microservicio de clientes no está disponible"**, con el recorrido de la petición (Navegador → Web + Gateway ✕ clientes-api) y la respuesta **502**. Esa pausa de ~3 segundos es normal: Docker demora ese tiempo en avisar que el servicio ya no existe. Aprovéchala para explicar lo que está pasando; no es un fallo de la web.
3. Muestra que los otros contenedores siguen vivos:

```powershell
docker compose ps
```

`web` y `db` siguen en **running**; solo `clientes-api` está detenido (**exited**).

---

## Paso 3. Explicar el porqué

Puntos a decir:

1. **Qué falló:** la web no guarda datos. Para cada consulta le pide la información al microservicio `clientes-api`. Ese contenedor está detenido, así que nadie atiende las peticiones.
2. **Quién avisa del error:** la petición pasa por el API Gateway (nginx, dentro del contenedor `web`). El gateway intenta reenviarla a `clientes-api`, no lo encuentra y responde **502 Bad Gateway**. La web lee ese código y muestra el mensaje.
3. **Lo que NO se cayó:** la web sigue cargando y la base de datos sigue con todos sus datos. Cada pieza corre aislada en su propio contenedor, así que la falla de una no tumba a las demás. Eso es lo que hace que sea una arquitectura de **microservicios**.
4. **El costo:** como este servicio es el único que atiende clientes y créditos, esa funcionalidad entera queda sin servicio. En un sistema real se ponen varias copias del servicio (réplicas) detrás del gateway, para que si una cae, otra responda.

```
Navegador ──► web / API Gateway (nginx) ──✕──► clientes-api (DETENIDO)      db (sigue vivo)
                      │
                      └── responde 502: "microservicio no disponible"
```

---

## Paso 4. Recuperar el servicio

```powershell
docker start clientes-api
```

En unos segundos el indicador vuelve a **verde** y los 5 botones funcionan otra vez. No se perdió ningún dato y no hubo que reiniciar ni la web ni la base.

> Frase sugerida: "El servicio se recupera solo con levantar su contenedor. Las otras piezas nunca se enteraron."

---

## Paso extra (opcional). Falla de la base de datos

Sirve para mostrar un error distinto:

```powershell
docker stop db
```

- Indicador **naranja: "Base de datos caída"**; en el diagrama, el nodo `clientes-api` sigue verde y `PostgreSQL` aparece en rojo.
- Activa **Consultar sin caché** para ver el **503** (recuadro naranja "El microservicio no puede llegar a la base de datos"). La casilla fuerza una consulta a PostgreSQL aunque hubiera un resultado vigente en Redis.

La diferencia con la falla anterior: aquí el microservicio sí responde y avisa que su dependencia falló. Antes, el microservicio ni siquiera contestaba.

Para recuperar:

```powershell
docker start db
```

---

## Si algo sale mal en vivo

| Problema | Solución |
|---|---|
| `port is already allocated` | Otro programa usa el 8080, 8000 o 5433. Cambia el puerto de la izquierda en `docker-compose.yml`. |
| La web no carga datos al inicio | Espera unos 10 segundos: la base está cargando los datos la primera vez. |
| Docker Desktop dice "unable to start" | Falta el kernel de WSL 2. En una terminal de administrador: `wsl --update`, luego reinicia Docker Desktop. |
| Docker Desktop no arranca por virtualización | Activa la virtualización (SVM o VT-x) en la BIOS y la función "Plataforma de máquina virtual" de Windows. |
| Cambié un archivo y no se ve | `docker compose up -d --build` y refresca el navegador con Ctrl+F5. |
| Quiero empezar con la base limpia | `docker compose down -v` y luego `docker compose up -d --build`. |
