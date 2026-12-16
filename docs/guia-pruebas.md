# Guía de pruebas para el equipo

Esta guía sirve para comprobar que el sistema funciona antes de la exposición. Cada prueba dice **qué hacer** y **qué debe pasar**. Si algo no coincide, anótalo en la tabla del final y avisa al grupo.

**Tiempo estimado:** 20 a 25 minutos para todo. Cada integrante puede probar su parte (ver el último apartado).

---

## 0. Preparación

**Necesitas:** Git y Docker Desktop instalado y **abierto** (espera a que diga que está corriendo).

```powershell
git clone https://github.com/Alejandro-hub19/Huellitas.git
```

```powershell
cd Huellitas
```

```powershell
docker compose up -d --build
```

La primera vez tarda unos minutos porque descarga las imágenes.

```powershell
docker compose ps
```

| # | Qué comprobar | Debe pasar |
|---|---|---|
| P0.1 | Los 4 contenedores | `db`, `clientes-api`, `web` y `redis` aparecen *Up*. Pasados unos segundos, `db`, `clientes-api` y `redis` dicen *healthy*. |
| P0.2 | Abrir http://localhost:8080 | Se ve el panel principal con 5 tarjetas. |
| P0.3 | Pulsa **Ver detalles técnicos** | El indicador aparece en verde con **Todos los servicios activos** y se muestra el diagrama. |
| P0.4 | Diagrama abajo a la izquierda | Los 3 nodos (Web + Gateway, clientes-api, PostgreSQL) con luz verde. |

---

## 1. Las 5 consultas

Usa el menú de la izquierda. Debajo de cada título se ve el endpoint que se está llamando.

### Consulta 1: Clientes

| # | Qué hacer | Debe pasar |
|---|---|---|
| P1.1 | Clic en **1. Clientes** | Tabla de **12 clientes** con ID, empresa, contacto, ciudad y país. |
| P1.2 | Escribir `ernst` en el buscador | Queda **1 fila**: Ernst Handel (Graz, Austria). El contador cambia a "1 de 12 registros". |
| P1.3 | Borrar el buscador y hacer clic en cualquier cliente | Pasa a **Facturas de un cliente** con ese cliente ya cargado. |

### Consulta 2: Facturas de un cliente

| # | Qué hacer | Debe pasar |
|---|---|---|
| P2.1 | Cliente `ALFKI` → Consultar | 3 facturas: **#10248 = 230,00**, **#10249 = 254,00**, **#10250 = 100,00**. Total facturado **584,00**. |
| P2.2 | Escribir `alfki` en minúsculas | Funciona igual. |
| P2.3 | Escribir `ZZZZZ` | Mensaje "No encontrado" que dice que el cliente no existe. Sin pantalla rota. |
| P2.4 | Clic en una factura | Pasa al **detalle** de esa factura. |

### Consulta 3: Detalle de factura

| # | Qué hacer | Debe pasar |
|---|---|---|
| P3.1 | Factura `10249` → Consultar | 2 productos: **Konbu** (10 × 6,00 = 60,00) y **Mishi Kobe Niku** (2 × 97,00 = 194,00). Total **254,00**. |
| P3.2 | Factura `99999` | Mensaje "No encontrado" (la factura no existe). |
| P3.3 | Clic en "Ver pagos y saldo →" | Pasa a la consulta 4 con la misma factura. |

### Consulta 4: Pagos y saldo

| # | Qué hacer | Debe pasar |
|---|---|---|
| P4.1 | Factura `10249` | Total 254,00 · Pagado **154,00** · Saldo **100,00** (etiqueta "Pendiente"). Dos abonos: 100,00 y 54,00. |
| P4.2 | Factura `10250` | **Sin pagos**: pagado 0, saldo **100,00**. Mensaje "todavía no tiene pagos registrados". |
| P4.3 | Factura `10248` | Saldo **0,00** y etiqueta "Pagada". |
| P4.4 | Factura `99999` | Mensaje "No encontrado". |

### Consulta 5: Créditos pendientes

| # | Qué hacer | Debe pasar |
|---|---|---|
| P5.1 | Clic en **5. Créditos pendientes** | **9 clientes** con deuda. Deuda total **3.852,00**. **15** facturas pendientes. |
| P5.2 | Mirar el orden | De mayor a menor: 1.º **Ernst Handel 1.360,00**, 2.º **QUICK-Stop 944,00**, y así hacia abajo. |
| P5.3 | Buscar los clientes sin deuda | **No aparecen** ANATR, BERGS ni FOLKO. |
| P5.4 | Clic en un cliente | Pasa a sus facturas. |

---

## 2. Las fallas (lo más importante de la exposición)

Necesitas la web abierta y una terminal al lado.

### Falla del microservicio (error 502)

```powershell
docker stop clientes-api
```

| # | Qué comprobar | Debe pasar |
|---|---|---|
| P6.1 | A los 3 a 5 segundos | Indicador **rojo**: "Microservicio caído". |
| P6.2 | Diagrama del menú | `clientes-api` en rojo y parpadeando; la línea se corta; PostgreSQL en gris. |
| P6.3 | Clic en cualquier consulta (tarda ~3 s en responder; es normal) | Recuadro rojo **"El microservicio de clientes no está disponible"**, con el recorrido de la petición y la respuesta **502**. |
| P6.4 | `docker compose ps` | `web` y `db` siguen *Up*; solo `clientes-api` está detenido. |
| P6.5 | La página sigue cargando | Se puede navegar por el menú sin que la web se caiga. |

```powershell
docker start clientes-api
```

| # | Qué comprobar | Debe pasar |
|---|---|---|
| P6.6 | Clic en **Reintentar** (tras unos segundos) | Los datos vuelven a aparecer y el indicador vuelve a verde. No hizo falta reiniciar nada más. |

### Falla de la base de datos (error 503)

```powershell
docker stop db
```

| # | Qué comprobar | Debe pasar |
|---|---|---|
| P7.1 | A los 3 a 5 segundos | Indicador **naranja**: "Base de datos caída". |
| P7.2 | Diagrama | `clientes-api` sigue **verde**; PostgreSQL en **rojo**. |
| P7.3 | Activa **Consultar sin caché** en cualquier consulta | Recuadro **naranja** "El microservicio no puede llegar a la base de datos", respuesta **503**. |

```powershell
docker start db
```

| # | Qué comprobar | Debe pasar |
|---|---|---|
| P7.4 | Tras ~10 segundos, **Reintentar** | Todo vuelve y los datos siguen iguales (créditos pendientes: 9 clientes, 3.852,00). |

---

## 3. Pruebas automáticas

**Demo completa sobre Docker** (con todo levantado, en Git Bash):

```bash
bash scripts/smoke-test.sh
```

| # | Debe pasar |
|---|---|
| P8.1 | Termina con **"TODO BIEN: la demo completa funciona."** y todas las líneas en `OK`. Deja los contenedores como estaban. |

**Pruebas de la API** (necesita Python 3.12 y la base levantada):

```powershell
cd api
pip install -r requirements-dev.txt
pytest
```

| # | Debe pasar |
|---|---|
| P8.2 | **19 passed**. |

---

## 4. Pruebas extra (opcionales)

| # | Qué hacer | Debe pasar |
|---|---|---|
| P9.1 | Abrir http://localhost:8000/docs | Documentación interactiva de la API; se pueden probar los endpoints desde ahí. |
| P9.2 | `curl.exe http://localhost:8080/api/health` | `{"servicio":"clientes-api","estado":"ok","base_datos":"ok"}` |
| P9.3 | `curl.exe http://localhost:8080/api/facturas/abc` | Error **422** (el número de factura debe ser entero). |
| P9.4 | Reducir la ventana del navegador a un ancho de celular | El menú pasa arriba y el contenido sigue legible. |
| P9.5 | Ver el log del servicio: `docker compose logs -f clientes-api` | Se ve una línea por cada consulta que haces en la web. |
| P9.6 | Entrar a la base: `docker exec -it db psql -U postgres -d northwind` y ejecutar `SELECT COUNT(*) FROM pagos;` | Devuelve **21**. Salir con `\q`. |
| P9.7 | En cualquier consulta, abrir **"Ver el SELECT que se ejecutó"** | Se ve el SQL con colores y el valor escrito (por ejemplo `WHERE order_id = 10249`). En facturas, detalle y pagos hay 2 SELECT. Al pasar a otra consulta el panel sigue abierto. El botón **Copiar** copia el SQL. |
| P9.8 | `docker exec db psql -U postgres -d northwind -f /sql/demo-tablas.sql` | Imprime 5 resultados: clientes (12 filas), facturas (24), pagos (21), saldo por factura (24) y créditos pendientes (9 clientes, Ernst Handel primero con 1360.00). |
| P9.9 | Apagar y volver a empezar: `docker compose down -v` y luego `docker compose up -d --build` | Todo vuelve a levantarse y los datos de prueba se cargan solos. |

---

## 5. Cómo reportar un problema

Escribe al grupo (o abre un *Issue* en GitHub) con:

1. **Número de la prueba** (por ejemplo, P4.2).
2. **Qué esperabas** y **qué pasó** (si puedes, una captura de pantalla).
3. Tu sistema (Windows, Mac) y la versión de Docker Desktop.
4. Si es un error de contenedores, el resultado de:

```powershell
docker compose ps -a
docker compose logs --tail 50
```

### Si algo no arranca

| Síntoma | Qué hacer |
|---|---|
| Docker Desktop dice `unable to start` | En una terminal de administrador: `wsl --update` y reiniciar Docker Desktop. |
| `port is already allocated` | Otro programa usa el 8080, 8000 o 5433. Cierra ese programa o cambia el puerto de la izquierda en `docker-compose.yml`. |
| La web no muestra datos al inicio | Espera unos 10 segundos: la base está cargando los datos. |
| Cambié un archivo y no se ve | `docker compose up -d --build` y Ctrl+F5 en el navegador. |

---

## 6. Resultados

Cada integrante copia esta tabla y anota **OK** o **FALLA** (con una nota).

| Prueba | Resultado | Nota |
|---|---|---|
| P0.1 a P0.4 Arranque | | |
| P1.1 a P1.3 Clientes | | |
| P2.1 a P2.4 Facturas de un cliente | | |
| P3.1 a P3.3 Detalle de factura | | |
| P4.1 a P4.4 Pagos y saldo | | |
| P5.1 a P5.4 Créditos pendientes | | |
| P6.1 a P6.6 Falla del microservicio (502) | | |
| P7.1 a P7.4 Falla de la base (503) | | |
| P8.1 Demo automática | | |
| P8.2 Pruebas de la API | | |

### Sugerencia de reparto

| Integrante | Prueba | Revisa además |
|---|---|---|
| 1 (base de datos) | Preparación, P4 y P5, P9.6 | `sql/consultas.sql` y `db/` |
| 2 (API) | P2, P3, P8.2 y P9.1 a P9.3 | `api/main.py` y el contrato en `specs/.../contracts/api.md` |
| 3 (web y presentación) | P1, P6, P7 y P9.4 | `web/` y `docs/exposicion.md` |

Todos deberían hacer la preparación (P0) y leer `docs/exposicion.md` antes de la clase.
