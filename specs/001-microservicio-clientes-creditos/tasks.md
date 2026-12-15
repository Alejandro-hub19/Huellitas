---

description: "Lista de tareas: consulta de clientes, facturas y créditos"
---

# Tareas: Consulta de clientes, facturas y créditos

**Entrada**: documentos de `specs/001-microservicio-clientes-creditos/`

**Requisitos previos**: plan.md, spec.md, research.md, data-model.md, contracts/api.md

**Pruebas**: no se pidieron pruebas automatizadas en la especificación; la verificación es manual (ver `quickstart.md`).

**Organización**: las tareas se agrupan por historia de usuario. Las marcadas `[X]` ya están hechas en el prototipo; las `[ ]` están pendientes.

## Formato: `[ID] [P?] [Historia] Descripción`

- **[P]**: se puede hacer en paralelo (archivos distintos, sin dependencias)
- **[US#]**: historia de usuario a la que pertenece
- **Responsable sugerido**: 1 = base de datos, 2 = API, 3 = web y documentación

---

## Fase 1: Preparación

**Propósito**: estructura del proyecto y contenedores

- [X] T001 Crear la estructura de carpetas `db/`, `sql/`, `api/`, `web/`, `docs/`
- [X] T002 [P] Crear `api/requirements.txt` y `api/Dockerfile` (Python 3.12, FastAPI, psycopg)
- [X] T003 [P] Crear `web/Dockerfile` (nginx) y `web/nginx.conf.template` con el reenvío de `/api/*`
- [X] T004 Crear `docker-compose.yml` con los contenedores `db`, `clientes-api` y `web`
- [X] T005 [P] Crear `.gitignore` y `.gitattributes` (saltos de línea LF)

---

## Fase 2: Fundamentos (bloquea todas las historias)

**Propósito**: base de datos y esqueleto del servicio

**⚠️ CRÍTICO**: ninguna historia puede empezar hasta terminar esta fase

- [X] T006 [P] Crear las tablas de Northwind reducida y sus datos en `db/01_northwind.sql` (responsable 1)
- [X] T007 [P] Crear la tabla `pagos` y sus datos de prueba en `db/02_pagos.sql` (responsable 1)
- [X] T008 Crear `api/main.py` con la conexión a PostgreSQL y espera máxima de 3 s (responsable 2)
- [X] T009 Agregar en `api/main.py` el manejo de errores que devuelve 503 si no hay base de datos (responsable 2)
- [X] T010 Agregar el endpoint `GET /health` en `api/main.py` (responsable 2)
- [X] T011 Configurar en `web/nginx.conf.template` la resolución de DNS en cada petición y la respuesta 502 con JSON (responsable 3)
- [X] T012 Configurar el healthcheck de `db` y `depends_on` en `docker-compose.yml`
- [X] T013 Crear el esqueleto de la web: `web/index.html`, `web/styles.css` y `web/app.js` con el menú y la función de consulta (responsable 3)

**Punto de control**: base cargada, servicio arrancando y web sirviendo la página

---

## Fase 3: Historia 1 - Clientes y sus facturas (P1) 🎯 MVP

**Objetivo**: ver los clientes y las facturas de cada uno

**Prueba independiente**: elegir ALFKI y ver 3 facturas con sus totales

- [X] T014 [US1] Escribir el SELECT 1 (clientes) en `sql/consultas.sql` (responsable 1)
- [X] T015 [US1] Escribir el SELECT 2 (facturas de un cliente) en `sql/consultas.sql` (responsable 1)
- [X] T016 [US1] Implementar `GET /clientes` en `api/main.py` (responsable 2)
- [X] T017 [US1] Implementar `GET /clientes/{id}/facturas` con 404 si no existe y aceptando minúsculas en `api/main.py` (responsable 2)
- [X] T018 [US1] Mostrar la tabla de clientes con buscador y la lista de facturas en `web/app.js` (responsable 3)
- [X] T019 [US1] Permitir ir de un cliente a sus facturas con un clic en `web/app.js` (responsable 3)

**Punto de control**: la historia 1 funciona sola

---

## Fase 4: Historia 2 - Detalle de factura (P1)

**Objetivo**: ver productos, cantidades y precios de una factura

**Prueba independiente**: la factura 10249 muestra 2 productos y total 254,00

- [X] T020 [US2] Escribir el SELECT 3 (detalle de factura) en `sql/consultas.sql` (responsable 1)
- [X] T021 [US2] Implementar `GET /facturas/{id}` con 404 si no existe en `api/main.py` (responsable 2)
- [X] T022 [US2] Mostrar el detalle con resumen y subtotales en `web/app.js` (responsable 3)
- [X] T023 [US2] Permitir ir de una factura a su detalle con un clic en `web/app.js` (responsable 3)

**Punto de control**: las historias 1 y 2 funcionan

---

## Fase 5: Historia 3 - Pagos y saldo (P1)

**Objetivo**: ver los abonos de una factura y su saldo

**Prueba independiente**: la factura 10249 muestra pagado 154,00 y saldo 100,00

- [X] T024 [US3] Escribir el SELECT 4 (pagos y saldo) en `sql/consultas.sql` (responsable 1)
- [X] T025 [US3] Implementar `GET /facturas/{id}/pagos` con total, pagado y saldo en `api/main.py` (responsable 2)
- [X] T026 [US3] Mostrar el resumen, la barra de avance de pago y la etiqueta "Pendiente" o "Pagada" en `web/app.js` (responsable 3)
- [X] T027 [US3] Manejar el caso sin pagos con un mensaje claro en `web/app.js` (responsable 3)

**Punto de control**: las historias 1 a 3 funcionan

---

## Fase 6: Historia 4 - Créditos pendientes (P2)

**Objetivo**: ver los clientes con deuda de mayor a menor

**Prueba independiente**: el primero es Ernst Handel con 1 360,00 y el orden es descendente

- [X] T028 [US4] Escribir el SELECT 5 (créditos pendientes) en `sql/consultas.sql` (responsable 1)
- [X] T029 [US4] Implementar `GET /creditos/pendientes` en `api/main.py` (responsable 2)
- [X] T030 [US4] Mostrar la tabla con barra de avance y las tarjetas de resumen en `web/app.js` (responsable 3)

**Punto de control**: las 5 consultas funcionan

---

## Fase 7: Historia 5 - Detectar y entender la falla (P1)

**Objetivo**: mostrar la falla al detener un contenedor, explicarla y recuperarse

**Prueba independiente**: detener `clientes-api`, ver el error 502 y la web caída; volver a iniciarlo y ver todo normal

- [X] T031 [US5] Mostrar el indicador de estado y consultarlo cada 3 segundos en `web/app.js` (responsable 3)
- [X] T032 [US5] Mostrar en el menú lateral el diagrama de las 3 piezas con su estado en vivo (`web/index.html`, `web/app.js`, `web/styles.css`) (responsable 3)
- [X] T033 [US5] Mostrar la pantalla de error con el flujo roto y la explicación para los casos 502 y 503 en `web/app.js` (responsable 3)
- [X] T034 [US5] Agregar el botón "Reintentar" en `web/app.js` (responsable 3)
- [X] T035 [US5] Escribir el guion de la exposición en `docs/demo-falla.md` (responsable 3)

**Punto de control**: la demostración de la falla está completa

---

## Fase 8: Pulido y verificación

**Propósito**: cerrar pendientes antes de la exposición

- [X] T036 [P] Escribir `README.md` con la arquitectura, los endpoints, el reparto y cómo correr
- [X] T037 [P] Rediseñar la web: menú lateral, tarjetas de resumen, pantalla de inicio (`web/`)
- [X] T038 Verificar las consultas y los endpoints contra PostgreSQL de prueba, incluyendo el 503
- [X] T039 Verificar en el navegador las 5 consultas, la falla simulada y la recuperación
- [X] T040 Verificar la demo completa sobre Docker real: se comprobó en GitHub Actions (Docker en Linux) con `scripts/smoke-test.sh`: consultas, falla 502, falla 503 y recuperación
- [X] T040b Ensayar la demo con Docker Desktop en el equipo de desarrollo: se reparó WSL 2 (`wsl --update`), los 3 contenedores levantaron y `scripts/smoke-test.sh` pasó completo, igual que las pruebas de la API
- [X] T041 Confirmar que los puertos 8080, 8000 y 5433 están libres en el equipo de desarrollo (los contenedores arrancaron sin conflicto). Repetir la comprobación si se expone en otro equipo
- [X] T042 [P] Agregar pruebas automatizadas de los endpoints con `pytest` en `api/tests/` (ahora 19 pruebas)
- [X] T043 [P] Agregar capturas de pantalla de la web al `README.md` (`docs/img/`)
- [ ] T044 Revisar y ajustar entre los 3 integrantes `spec.md`, `plan.md` y esta lista antes de entregar
- [X] T045 Agregar `scripts/smoke-test.sh`, que repite la demo de la falla sobre los contenedores
- [X] T046 Agregar el flujo de GitHub Actions `.github/workflows/verificacion.yml` (pruebas de la API, SELECT y demo en Docker)
- [X] T047 Agregar healthcheck a `clientes-api` y cabecera `no-cache` en nginx
- [X] T048 Escribir `docs/exposicion.md` con la guía para explicar el proyecto y las preguntas probables
- [X] T049 Guardar cada SELECT como constante en `api/main.py` y exponerlos en `GET /sql`, de modo que la API ejecuta exactamente el SQL que se muestra
- [X] T050 Agregar a la web el panel "Ver el SELECT que se ejecutó" con valores sustituidos, colores y botón Copiar (`web/app.js`, `web/styles.css`)
- [X] T051 Agregar `sql/demo-tablas.sql` (un SELECT por tabla: clientes, facturas, pagos y créditos) y montarlo en el contenedor `db` en `/sql`
- [X] T052 Corregir el indicador de estado que quedaba pegado tras recuperar el servicio (respuestas viejas pisaban las nuevas) y descartar respuestas de consultas ya reemplazadas
- [X] T053 Pruebas de `/sql` (19 pruebas en total)

---

## Dependencias y orden de ejecución

### Dependencias entre fases

- **Preparación (Fase 1)**: sin dependencias
- **Fundamentos (Fase 2)**: depende de la Fase 1 y bloquea las historias
- **Historias (Fases 3 a 7)**: dependen de la Fase 2
  - La historia 4 usa los totales de la historia 3
  - La historia 5 depende del servicio y la web ya funcionando
- **Pulido (Fase 8)**: depende de las historias terminadas

### Oportunidades de paralelismo

- Los 3 responsables pueden trabajar a la vez dentro de cada historia: SQL, API y web tocan carpetas distintas
- T002, T003 y T005 pueden hacerse juntos
- T006 y T007 pueden hacerse juntos
- T042 y T043 pueden hacerse juntos

## Estrategia de implementación

1. Fases 1 y 2 completas (infraestructura)
2. Historia 1 como MVP y comprobarla
3. Agregar las historias 2, 3 y 4 en orden
4. Historia 5 (la falla), clave para la exposición
5. Pulido y ensayo con Docker

## Notas

- La demo está comprobada sobre Docker en GitHub Actions y en el equipo de desarrollo. Lo único pendiente es **T044**: que los 3 integrantes revisen y ajusten los documentos antes de entregar. Si se expone en otro equipo, repetir `docker compose up -d --build` y `bash scripts/smoke-test.sh` antes de la clase.
- Hacer commit después de cada tarea o grupo de tareas.
- [X] T054 Hacer configurable la dirección del microservicio en el gateway (variable `CLIENTES_API_URL` en una plantilla de nginx)
- [X] T055 Agregar `vm/compose.base-datos.yml`, `vm/compose.api.yml` y `vm/compose.web.yml` para correr cada pieza en una máquina distinta
- [X] T056 Escribir `docs/maquinas-virtuales.md` y probar la separación en 3 piezas con Docker (502 al detener la API, 503 al detener la base)
- [ ] T057 Ensayar la guía con 2 máquinas virtuales reales (VirtualBox + Ubuntu Server)
