# Contrato de la API: `clientes-api`

- **Base interna**: `http://clientes-api:8000` (entre contenedores) y `http://localhost:8000` (documentación en `/docs`).
- **Base pública**: `http://localhost:8080/api` (a través del API Gateway; el gateway quita el prefijo `/api`).
- **Formato**: JSON. Solo método `GET`.
- **Fechas**: `AAAA-MM-DD`. **Montos**: números con 2 decimales.

## Resumen

| # | Endpoint | Historia | Descripción |
|---|---|---|---|
| 1 | `GET /clientes` | US1 | Lista de clientes |
| 2 | `GET /clientes/{id}/facturas` | US1 | Facturas de un cliente con su total |
| 3 | `GET /facturas/{id}` | US2 | Detalle de una factura |
| 4 | `GET /facturas/{id}/pagos` | US3 | Pagos y saldo de una factura |
| 5 | `GET /creditos/pendientes` | US4 | Clientes con deuda, de mayor a menor |
| – | `GET /health` | US5 | Estado del servicio y de la base de datos |

## 1. `GET /clientes`

**200**
```json
[
  { "id": "ALFKI", "empresa": "Alfreds Futterkiste", "contacto": "Maria Anders", "ciudad": "Berlin", "pais": "Germany" }
]
```
Ordenado por nombre de empresa.

## 2. `GET /clientes/{id}/facturas`

- `id`: identificador del cliente (5 letras). Se acepta en minúsculas.

**200**
```json
{
  "cliente": "ALFKI",
  "empresa": "Alfreds Futterkiste",
  "facturas": [ { "factura": 10248, "fecha": "2026-07-04", "total": 230.0 } ]
}
```
**404** `{ "detail": "No existe el cliente XXXXX" }`

## 3. `GET /facturas/{id}`

- `id`: número de factura (entero).

**200**
```json
{
  "factura": 10249, "fecha": "2026-07-15", "cliente": "ALFKI", "empresa": "Alfreds Futterkiste",
  "lineas": [
    { "producto": "Konbu", "cantidad": 10, "precio_unitario": 6.0, "descuento": 0.0, "subtotal": 60.0 }
  ],
  "total": 254.0
}
```
**404** `{ "detail": "No existe la factura 99999" }`
**422** si `id` no es un número entero.

## 4. `GET /facturas/{id}/pagos`

**200**
```json
{
  "factura": 10249, "total": 254.0, "pagado": 154.0, "saldo": 100.0,
  "pagos": [ { "pago": 2, "fecha": "2026-07-30", "monto": 100.0, "metodo": "Efectivo" } ]
}
```
Si no hay pagos: `"pagado": 0`, `"saldo"` igual al total y `"pagos": []`.
**404** `{ "detail": "No existe la factura 99999" }`

## 5. `GET /creditos/pendientes`

**200** (ordenado por `saldo` descendente; solo clientes con saldo mayor que 0)
```json
[
  { "id": "ERNSH", "empresa": "Ernst Handel", "pais": "Austria",
    "total_facturado": 2760.0, "total_pagado": 1400.0, "saldo": 1360.0, "facturas_pendientes": 3 }
]
```

## `GET /health`

**200** (el servicio responde siempre que esté vivo)
```json
{ "servicio": "clientes-api", "estado": "ok", "base_datos": "ok" }
```
`base_datos` vale `"caida"` si el servicio no logra conectarse a PostgreSQL.

## `GET /sql`

Devuelve los SELECT que ejecuta cada consulta, en el orden en que se ejecutan. La web los muestra en **"Ver el SELECT que se ejecutó"**, cambiando cada `%s` por el valor escrito. Es el mismo SQL que usa la API; no necesita la base de datos.

**200**
```json
{
  "clientes": [ { "titulo": "Lista de clientes", "sql": "SELECT customer_id  AS id, ..." } ],
  "facturas": [ { "titulo": "1. Comprobar que el cliente existe", "sql": "..." }, { "titulo": "2. Facturas del cliente con su total", "sql": "... WHERE o.customer_id = %s ..." } ],
  "detalle": [ ... ], "pagos": [ ... ], "pendientes": [ ... ]
}
```

## Errores de infraestructura

| Código | Quién lo devuelve | Cuándo | Cuerpo |
|---|---|---|---|
| **502** | API Gateway (nginx) | `clientes-api` detenido o sin respuesta | `{"error":"microservicio_no_disponible","detail":"..."}` |
| **503** | `clientes-api` | El servicio vive pero no llega a la base de datos (espera máxima de 3 s) | `{"error":"base_datos_no_disponible","detail":"..."}` |

Estos dos códigos son la base de la demostración de la falla.
