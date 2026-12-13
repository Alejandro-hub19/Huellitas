"""
Microservicio de Clientes y Créditos (Grupo 5)

Expone 5 endpoints, uno por cada SELECT sobre la base Northwind
más la tabla extra `pagos`.
"""

import os
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/northwind"
)

app = FastAPI(
    title="Microservicio de Clientes y Créditos",
    description="Grupo 5: clientes, facturas y pagos sobre Northwind",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------
# Conexión a la base de datos
# ---------------------------------------------------------------------
@contextmanager
def get_cursor():
    """Abre una conexión por petición. Si la base no responde en 3 s,
    psycopg lanza OperationalError y el manejador de abajo devuelve 503."""
    with psycopg.connect(DATABASE_URL, connect_timeout=3, row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            yield cur


@app.exception_handler(psycopg.OperationalError)
async def db_unavailable(request: Request, exc: psycopg.OperationalError):
    return JSONResponse(
        status_code=503,
        content={
            "error": "base_datos_no_disponible",
            "detail": "El microservicio está activo, pero no puede conectarse a la base de datos.",
        },
    )


# ---------------------------------------------------------------------
# Salud del servicio (la usa la web para el indicador verde/rojo)
# ---------------------------------------------------------------------
@app.get("/health", tags=["Estado"])
def health():
    try:
        with get_cursor() as cur:
            cur.execute("SELECT 1")
        db = "ok"
    except psycopg.OperationalError:
        db = "caida"
    return {"servicio": "clientes-api", "estado": "ok", "base_datos": db}


# ---------------------------------------------------------------------
# 1) Lista de clientes con país y ciudad
# ---------------------------------------------------------------------
@app.get("/clientes", tags=["Consultas"])
def listar_clientes():
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT customer_id  AS id,
                   company_name AS empresa,
                   contact_name AS contacto,
                   city         AS ciudad,
                   country      AS pais
            FROM customers
            ORDER BY company_name
            """
        )
        return cur.fetchall()


# ---------------------------------------------------------------------
# 2) Facturas de un cliente con su total
# ---------------------------------------------------------------------
@app.get("/clientes/{cliente_id}/facturas", tags=["Consultas"])
def facturas_de_cliente(cliente_id: str):
    cliente_id = cliente_id.upper()
    with get_cursor() as cur:
        cur.execute(
            "SELECT company_name FROM customers WHERE customer_id = %s", (cliente_id,)
        )
        cliente = cur.fetchone()
        if not cliente:
            raise HTTPException(404, f"No existe el cliente {cliente_id}")

        cur.execute(
            """
            SELECT o.order_id   AS factura,
                   o.order_date AS fecha,
                   ROUND(SUM(d.unit_price * d.quantity * (1 - d.discount)), 2) AS total
            FROM orders o
            JOIN order_details d ON d.order_id = o.order_id
            WHERE o.customer_id = %s
            GROUP BY o.order_id, o.order_date
            ORDER BY o.order_date
            """,
            (cliente_id,),
        )
        return {
            "cliente": cliente_id,
            "empresa": cliente["company_name"],
            "facturas": cur.fetchall(),
        }


# ---------------------------------------------------------------------
# 3) Detalle de una factura: productos, cantidades y precios
# ---------------------------------------------------------------------
@app.get("/facturas/{factura_id}", tags=["Consultas"])
def detalle_factura(factura_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT o.order_id, o.order_date, c.customer_id, c.company_name
            FROM orders o
            JOIN customers c ON c.customer_id = o.customer_id
            WHERE o.order_id = %s
            """,
            (factura_id,),
        )
        cabecera = cur.fetchone()
        if not cabecera:
            raise HTTPException(404, f"No existe la factura {factura_id}")

        cur.execute(
            """
            SELECT p.product_name AS producto,
                   d.quantity     AS cantidad,
                   d.unit_price   AS precio_unitario,
                   d.discount     AS descuento,
                   ROUND(d.unit_price * d.quantity * (1 - d.discount), 2) AS subtotal
            FROM order_details d
            JOIN products p ON p.product_id = d.product_id
            WHERE d.order_id = %s
            ORDER BY p.product_name
            """,
            (factura_id,),
        )
        lineas = cur.fetchall()
        return {
            "factura": cabecera["order_id"],
            "fecha": cabecera["order_date"],
            "cliente": cabecera["customer_id"],
            "empresa": cabecera["company_name"],
            "lineas": lineas,
            "total": sum(l["subtotal"] for l in lineas),
        }


# ---------------------------------------------------------------------
# 4) Pagos o abonos de una factura y su saldo
# ---------------------------------------------------------------------
@app.get("/facturas/{factura_id}/pagos", tags=["Consultas"])
def pagos_de_factura(factura_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT ROUND(SUM(unit_price * quantity * (1 - discount)), 2) AS total
            FROM order_details
            WHERE order_id = %s
            """,
            (factura_id,),
        )
        total = cur.fetchone()["total"]
        if total is None:
            raise HTTPException(404, f"No existe la factura {factura_id}")

        cur.execute(
            """
            SELECT pago_id    AS pago,
                   fecha_pago AS fecha,
                   monto,
                   metodo
            FROM pagos
            WHERE order_id = %s
            ORDER BY fecha_pago
            """,
            (factura_id,),
        )
        pagos = cur.fetchall()
        pagado = sum(p["monto"] for p in pagos)
        return {
            "factura": factura_id,
            "total": total,
            "pagado": pagado,
            "saldo": total - pagado,
            "pagos": pagos,
        }


# ---------------------------------------------------------------------
# 5) Clientes con deuda, ordenados de mayor a menor
# ---------------------------------------------------------------------
@app.get("/creditos/pendientes", tags=["Consultas"])
def creditos_pendientes():
    with get_cursor() as cur:
        cur.execute(
            """
            WITH totales AS (
                SELECT o.order_id, o.customer_id,
                       SUM(d.unit_price * d.quantity * (1 - d.discount)) AS total
                FROM orders o
                JOIN order_details d ON d.order_id = o.order_id
                GROUP BY o.order_id, o.customer_id
            ),
            pagado AS (
                SELECT order_id, SUM(monto) AS pagado
                FROM pagos
                GROUP BY order_id
            )
            SELECT c.customer_id  AS id,
                   c.company_name AS empresa,
                   c.country      AS pais,
                   ROUND(SUM(t.total), 2)                          AS total_facturado,
                   ROUND(SUM(COALESCE(p.pagado, 0)), 2)            AS total_pagado,
                   ROUND(SUM(t.total - COALESCE(p.pagado, 0)), 2)  AS saldo,
                   COUNT(*) FILTER (WHERE t.total - COALESCE(p.pagado, 0) > 0)
                                                                   AS facturas_pendientes
            FROM totales t
            JOIN customers c ON c.customer_id = t.customer_id
            LEFT JOIN pagado p ON p.order_id = t.order_id
            GROUP BY c.customer_id, c.company_name, c.country
            HAVING SUM(t.total - COALESCE(p.pagado, 0)) > 0
            ORDER BY saldo DESC
            """
        )
        return cur.fetchall()
