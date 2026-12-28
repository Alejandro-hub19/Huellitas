# Grupo 5: Microservicio de Clientes y Créditos

Prototipo funcional de un microservicio que hace 5 consultas (SELECT) sobre la base de datos **Northwind**, más una tabla extra de **Pagos**, y las muestra en una página web.

[![Verificación](https://github.com/Alejandro-hub19/Huellitas/actions/workflows/verificacion.yml/badge.svg)](https://github.com/Alejandro-hub19/Huellitas/actions/workflows/verificacion.yml)

| Panel principal | Créditos pendientes |
|---|---|
| ![Panel principal](docs/img/01-inicio.jpg) | ![Créditos pendientes](docs/img/02-creditos-pendientes.jpg) |

| Pagos y saldo de una factura | Con el microservicio detenido |
|---|---|
| ![Pagos y saldo](docs/img/03-pagos-y-saldo.jpg) | ![Servicio caído](docs/img/04-servicio-caido.jpg) |

## Arquitectura

```mermaid
flowchart LR
    U[Navegador] -->|http://localhost:8080| W[web<br/>HTML + JS<br/>API Gateway nginx]
    W -->|/api/*| A[clientes-api<br/>FastAPI · Python]
    A -->|SQL| D[(db<br/>PostgreSQL<br/>Northwind + Pagos)]
    A -->|Caché| R[(redis<br/>Redis)]
```

Cada pieza corre en su **propio contenedor Docker**:

| Contenedor | Qué hace | Dirección |
|---|---|---|
| `web` | Sirve la página y hace de API Gateway: reenvía `/api/*` al microservicio. | http://localhost:8080 |
| `clientes-api` | El microservicio. Expone los 5 endpoints. | http://localhost:8000/docs |
| `db` | PostgreSQL con Northwind (versión reducida) y la tabla `pagos`. | `localhost:5433` (usuario y clave: `postgres`) |
| `redis` | Guarda temporalmente los resultados de las cinco consultas. | Red interna de Docker |

## Interfaz de Huellitas al Día (demostración)

Las pantallas del piloto están en `web/huellitas/` y se abren en http://localhost:8080/huellitas/, o abriendo `web/huellitas/index.html` directamente. Todavía no se conectan a ningún servicio: usan datos ficticios guardados en el navegador, y el inicio de sesión y los pagos son simulados.

- `dominio.js`: reglas del negocio. `app.js`: pantallas. `vivo.js`: interacciones. `ejemplo.js`: datos ficticios.
- [En vivo](docs/en-vivo.md): `web/Iniciar Huellitas.cmd` conecta varios teléfonos por wifi con un código QR. `pantallas.html` muestra al cuidador y al dueño lado a lado.
- [Laboratorio de fallos](docs/laboratorio-fallos.md): `laboratorio.html` pone a prueba el plan de microservicios con caídas, mensajes perdidos y repetidos.
- Pruebas de las reglas, del laboratorio y de la conexión: `node --test web/pruebas/*.test.js`
- Cómo pasará a microservicios: [plan](specs/plan-microservicios.md)

### Con servicios reales

Tres microservicios (`red`, `agenda` y `cuidado`) con PostgreSQL y eventos. Es una propuesta: falta el acuerdo del equipo. Cómo encenderlos, qué mostrar y sus límites: [docs/servicios-huellitas.md](docs/servicios-huellitas.md).

## Los 5 endpoints

| # | Endpoint | Qué muestra |
|---|---|---|
| 1 | `GET /clientes` | Lista de clientes con país y ciudad |
| 2 | `GET /clientes/{id}/facturas` | Facturas de un cliente con su total |
| 3 | `GET /facturas/{id}` | Detalle de una factura: productos, cantidades y precios |
| 4 | `GET /facturas/{id}/pagos` | Pagos o abonos de una factura y su saldo |
| 5 | `GET /creditos/pendientes` | Clientes con deuda, ordenados de mayor a menor |
| – | `GET /health` | Estado del servicio y de la base (lo usa el indicador de la web) |
| – | `GET /sql` | Los SELECT que ejecuta cada consulta (la web los muestra en **"Ver el SELECT"**) |

En el panel, **Ver detalles técnicos** muestra la arquitectura, el origen de las respuestas y el SQL de las cinco consultas. La [guía de Redis](docs/redis.md) explica la implementación y cómo demostrarla en el panel.

El SQL de cada consulta está en [`sql/consultas.sql`](sql/consultas.sql) para probarlo directo en la base. Para **mostrar las tablas** (clientes, facturas, pagos y créditos) en una exposición:

```powershell
docker exec db psql -U postgres -d northwind -f /sql/demo-tablas.sql
```

![Ver el SELECT](docs/img/05-ver-el-select.jpg)

## Cómo correrlo

**Requisito:** tener [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado y abierto.

```powershell
git clone <URL-del-repositorio>
cd grupo5-microservicio-creditos
docker compose up -d --build
```

Abre http://localhost:8080. El indicador de arriba a la derecha debe estar en verde.

Comandos útiles:

```powershell
docker compose ps                 # ver el estado de los 4 contenedores
docker compose logs -f clientes-api   # ver el log del microservicio
docker compose down               # apagar todo
docker compose down -v            # apagar todo y borrar la base (se recrea al subir)
```

## Con máquinas virtuales

También se puede correr cada pieza en un computador distinto: tu PC con la web y el gateway, una **máquina virtual con el microservicio** y otra **con la base de datos**. Así la falla es más real, porque al microservicio le puedes apagar la máquina entera. Paso a paso en [`docs/maquinas-virtuales.md`](docs/maquinas-virtuales.md).

## Pruebas

> **¿Eres del equipo y vas a probar el sistema?** Sigue la [guía de pruebas](docs/guia-pruebas.md): cada prueba dice qué hacer y qué resultado debe dar, y al final hay una tabla para anotar lo que encuentres.

**Pruebas de la API** (19 pruebas con `pytest`; necesitan la base levantada):

```powershell
docker compose up -d db
cd api
pip install -r requirements-dev.txt
pytest
```

**Prueba de la demo completa sobre Docker** (consultas, Redis, fallas y recuperación). Con todo levantado, en Git Bash:

```bash
bash scripts/smoke-test.sh
```

Estas dos verificaciones también corren solas en GitHub (pestaña **Actions**) cada vez que se sube un cambio.

## Si Docker Desktop no arranca

| Síntoma | Solución |
|---|---|
| `Docker Desktop is unable to start` | Falta el kernel de WSL 2. En una terminal **de administrador**: `wsl --update` y reiniciar Docker Desktop. |
| Pide virtualización | Activarla en la BIOS (SVM o VT-x) y activar "Plataforma de máquina virtual" en Windows. |
| `port is already allocated` | Otro programa usa el 8080, 8000 o 5433. Cambiar el puerto de la izquierda en `docker-compose.yml`. |

## Demo de la falla

Ver el guion completo en [`docs/demo-falla.md`](docs/demo-falla.md) y la guía para explicarlo en [`docs/exposicion.md`](docs/exposicion.md). En resumen:

```powershell
docker stop clientes-api    # la web muestra "Microservicio caído" y las consultas dan 502
docker start clientes-api   # todo vuelve a funcionar
```

La web y la base siguen vivas mientras el microservicio está detenido: la falla queda aislada en su contenedor.

## La tabla Pagos

Northwind no trae pagos ni créditos, así que se creó esta tabla ([`db/02_pagos.sql`](db/02_pagos.sql)):

| Columna | Tipo | Descripción |
|---|---|---|
| `pago_id` | SERIAL | Identificador del pago |
| `order_id` | INT | Factura a la que se abona (FK a `orders`) |
| `fecha_pago` | DATE | Fecha del abono |
| `monto` | NUMERIC(10,2) | Valor abonado |
| `metodo` | VARCHAR(20) | Efectivo, Tarjeta, Transferencia o Cheque |

**Saldo de una factura** = total de la factura − suma de sus pagos.

Los datos de prueba incluyen facturas pagadas completas, con abonos parciales y sin pagos.

## Estructura del proyecto

```
grupo5-microservicio-creditos/
├── docker-compose.yml     # levanta la web, la API, PostgreSQL y Redis
├── db/                    # se ejecuta al crear la base
│   ├── 01_northwind.sql   # tablas y datos de Northwind (reducido)
│   └── 02_pagos.sql       # tabla Pagos + datos de prueba
├── sql/
│   ├── consultas.sql      # los 5 SELECT, para probarlos a mano
│   └── demo-tablas.sql    # un SELECT por tabla para mostrar en la exposición
├── api/                   # microservicio (FastAPI)
│   ├── main.py
│   ├── tests/test_api.py  # 19 pruebas
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   └── Dockerfile
├── web/                   # página + API Gateway (nginx)
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   ├── nginx.conf.template  # la dirección del microservicio sale de CLIENTES_API_URL
│   └── Dockerfile
├── vm/                    # para correr cada pieza en una máquina virtual distinta
│   ├── compose.base-datos.yml   # VM 2: PostgreSQL
│   ├── compose.api.yml          # VM 1: microservicio
│   └── compose.web.yml          # tu PC: web + gateway
├── scripts/
│   └── smoke-test.sh      # repite la demo de la falla sobre Docker
├── docs/
│   ├── demo-falla.md      # guion paso a paso de la falla
│   ├── exposicion.md      # guía para explicar el proyecto y preguntas probables
│   ├── guia-pruebas.md    # pruebas para el equipo, con resultados esperados
│   ├── maquinas-virtuales.md  # correr el proyecto en 2 máquinas virtuales
│   └── img/               # capturas de pantalla
├── specs/                 # Spec Kit: especificación, plan y tareas
├── .specify/              # constitución y plantillas de Spec Kit
├── .claude/skills/        # comandos /speckit-* para Claude Code
└── .github/workflows/     # verificación automática (pruebas + Docker)
```

## Documentación del proyecto (Spec Kit)

El proyecto se documentó con [Spec Kit](https://github.com/github/spec-kit) (desarrollo guiado por especificaciones):

| Documento | Contenido |
|---|---|
| [Constitución](.specify/memory/constitution.md) | Principios y reglas del proyecto |
| [Especificación](specs/001-microservicio-clientes-creditos/spec.md) | Qué hace el sistema y por qué (historias de usuario) |
| [Plan](specs/001-microservicio-clientes-creditos/plan.md) | Arquitectura y decisiones técnicas |
| [Modelo de datos](specs/001-microservicio-clientes-creditos/data-model.md) | Tablas y fórmula del saldo |
| [Contrato de la API](specs/001-microservicio-clientes-creditos/contracts/api.md) | Los endpoints con ejemplos |
| [Tareas](specs/001-microservicio-clientes-creditos/tasks.md) | Lista de tareas y su estado |

## Reparto del trabajo

| Integrante | Parte | Archivos |
|---|---|---|
| 1 | Base de datos, tabla Pagos y los 5 SELECT | `db/`, `sql/` |
| 2 | API del microservicio | `api/` |
| 3 | Web y presentación | `web/`, `docs/` |

### Cómo trabajar en equipo

```powershell
git pull                          # traer lo último antes de empezar
git checkout -b mi-parte          # trabajar en una rama propia
# ... hacer cambios ...
git add .
git commit -m "Describe tu cambio"
git push -u origin mi-parte       # luego abrir un Pull Request en GitHub
```

## Usar la Northwind completa (opcional)

La base incluida es una versión reducida de Northwind (12 clientes, 12 productos, 24 facturas) para que la demo sea clara. Las tablas y columnas tienen los mismos nombres que la versión de PostgreSQL de Northwind, así que se puede reemplazar `db/01_northwind.sql` por el script completo. En ese caso hay que ajustar los datos de `db/02_pagos.sql` a facturas que existan.
