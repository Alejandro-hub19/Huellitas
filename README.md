# Grupo 5: Microservicio de Clientes y Créditos

Prototipo funcional de un microservicio que hace 5 consultas (SELECT) sobre la base de datos **Northwind**, más una tabla extra de **Pagos**, y las muestra en una página web.

## Arquitectura

```mermaid
flowchart LR
    U[Navegador] -->|http://localhost:8080| W[web<br/>HTML + JS<br/>API Gateway nginx]
    W -->|/api/*| A[clientes-api<br/>FastAPI · Python]
    A -->|SQL| D[(db<br/>PostgreSQL<br/>Northwind + Pagos)]
```

Cada pieza corre en su **propio contenedor Docker**:

| Contenedor | Qué hace | Dirección |
|---|---|---|
| `web` | Sirve la página y hace de API Gateway: reenvía `/api/*` al microservicio. | http://localhost:8080 |
| `clientes-api` | El microservicio. Expone los 5 endpoints. | http://localhost:8000/docs |
| `db` | PostgreSQL con Northwind (versión reducida) y la tabla `pagos`. | `localhost:5433` (usuario y clave: `postgres`) |

## Los 5 endpoints

| # | Endpoint | Qué muestra |
|---|---|---|
| 1 | `GET /clientes` | Lista de clientes con país y ciudad |
| 2 | `GET /clientes/{id}/facturas` | Facturas de un cliente con su total |
| 3 | `GET /facturas/{id}` | Detalle de una factura: productos, cantidades y precios |
| 4 | `GET /facturas/{id}/pagos` | Pagos o abonos de una factura y su saldo |
| 5 | `GET /creditos/pendientes` | Clientes con deuda, ordenados de mayor a menor |
| – | `GET /health` | Estado del servicio y de la base (lo usa el indicador de la web) |

El SQL de cada consulta está en [`sql/consultas.sql`](sql/consultas.sql) para probarlo directo en la base.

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
docker compose ps                 # ver el estado de los 3 contenedores
docker compose logs -f clientes-api   # ver el log del microservicio
docker compose down               # apagar todo
docker compose down -v            # apagar todo y borrar la base (se recrea al subir)
```

## Demo de la falla

Ver el guion completo en [`docs/demo-falla.md`](docs/demo-falla.md). En resumen:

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
├── docker-compose.yml     # levanta los 3 contenedores
├── db/                    # se ejecuta al crear la base
│   ├── 01_northwind.sql   # tablas y datos de Northwind (reducido)
│   └── 02_pagos.sql       # tabla Pagos + datos de prueba
├── sql/
│   └── consultas.sql      # los 5 SELECT, para probarlos a mano
├── api/                   # microservicio (FastAPI)
│   ├── main.py
│   ├── requirements.txt
│   └── Dockerfile
├── web/                   # página + API Gateway (nginx)
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   ├── nginx.conf
│   └── Dockerfile
└── docs/
    └── demo-falla.md      # guion de la exposición
```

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
