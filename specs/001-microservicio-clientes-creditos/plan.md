# Plan de implementación: Consulta de clientes, facturas y créditos

**Rama**: `001-microservicio-clientes-creditos` | **Fecha**: 2026-12-14 | **Especificación**: [spec.md](./spec.md)

## Resumen

Un microservicio de solo lectura (`clientes-api`) expone 5 consultas sobre clientes, facturas y pagos. Una web en HTML y JavaScript las llama a través de un API Gateway (nginx) y las muestra en tablas. La base es PostgreSQL con Northwind reducida y una tabla extra `pagos`. Las tres piezas corren en contenedores Docker separados para poder detener una sola y mostrar la falla aislada.

```mermaid
flowchart LR
    U[Navegador] -->|:8080| W[web<br/>nginx: página + gateway]
    W -->|/api/*| A[clientes-api<br/>FastAPI]
    A -->|SQL| D[(db<br/>PostgreSQL)]
```

## Contexto técnico

**Lenguaje/Versión**: Python 3.12 (API); JavaScript sin compilación (web)

**Dependencias principales**: FastAPI 0.115, Uvicorn 0.34, psycopg 3.2 (con binarios); nginx 1.27

**Almacenamiento**: PostgreSQL 16 (Northwind reducida + tabla `pagos`)

**Pruebas**: 19 pruebas de la API con `pytest` (`api/tests/`), los 5 SELECT de `sql/consultas.sql` y `scripts/smoke-test.sh`, que repite la demo de la falla sobre Docker. Todo corre automáticamente en GitHub Actions (`.github/workflows/verificacion.yml`).

**Plataforma de destino**: contenedores Linux con Docker Compose, ejecutados en Windows con Docker Desktop

**Tipo de proyecto**: aplicación web con un microservicio, un gateway y una base de datos

**Metas de rendimiento**: cada consulta responde en menos de 1 segundo con los datos de prueba

**Restricciones**: el servicio debe detenerse y arrancarse sin afectar a las demás piezas; la web no accede a la base de datos

**Escala/Alcance**: 12 clientes, 12 productos, 24 facturas, 5 consultas, 1 pantalla

## Revisión de la constitución

*Debe cumplirse antes de la investigación inicial y revisarse tras el diseño.*

| Principio | ¿Cumple? | Cómo |
|---|---|---|
| I. Un servicio, una responsabilidad | Sí | `clientes-api` solo trata clientes, facturas y pagos |
| II. Aislamiento por contenedor | Sí | 3 contenedores en `docker-compose.yml`; nginx resuelve el servicio en cada petición para no caerse si `clientes-api` está detenido |
| III. Contrato por API | Sí | La web solo llama a `/api/*`; ver [contracts/api.md](./contracts/api.md) |
| IV. Una consulta, un endpoint | Sí | 5 endpoints, SQL espejo en `sql/consultas.sql` |
| V. Fallas visibles y explicables | Sí | `/health`, códigos 502 y 503, indicador y diagrama en la web |
| VI. Simplicidad | Sí | Sin autenticación, sin escritura, un solo servicio |

Sin violaciones; no se requiere justificación de complejidad.

## Estructura del proyecto

### Documentación (esta funcionalidad)

```text
specs/001-microservicio-clientes-creditos/
├── plan.md              # Este archivo
├── research.md          # Decisiones técnicas y alternativas
├── data-model.md        # Tablas, relaciones y fórmula del saldo
├── quickstart.md        # Cómo levantar y probar
├── contracts/
│   └── api.md           # Contrato de los endpoints
└── tasks.md             # Lista de tareas (/speckit-tasks)
```

### Código fuente (raíz del repositorio)

```text
docker-compose.yml        # 3 contenedores: db, clientes-api, web
db/
├── 01_northwind.sql      # Northwind reducida (se carga al crear la base)
└── 02_pagos.sql          # Tabla pagos + datos de prueba
sql/
├── consultas.sql         # Los 5 SELECT para probar a mano
└── demo-tablas.sql       # Un SELECT por tabla para mostrar en la exposición
api/
├── main.py               # Microservicio FastAPI
├── requirements.txt
└── Dockerfile
web/
├── index.html            # Estructura de la página
├── app.js                # Llamadas a la API, tablas, estado y errores
├── styles.css
├── nginx.conf.template   # Servidor web + API Gateway (la IP del microservicio sale de CLIENTES_API_URL)
└── Dockerfile
scripts/
└── smoke-test.sh         # Repite la demo de la falla sobre Docker
docs/
├── demo-falla.md         # Guion paso a paso de la falla
├── exposicion.md         # Guía para explicar el proyecto
└── img/                  # Capturas de pantalla
.github/workflows/
└── verificacion.yml      # Pruebas y demo automática en cada cambio
```

**Decisión de estructura**: aplicación web con una carpeta por pieza desplegable (`db`, `api`, `web`), cada una con su propio contenedor. Así cada integrante trabaja en su carpeta y cada pieza se detiene por separado.

## Seguimiento de complejidad

Sin violaciones a la constitución. Nada que justificar.
