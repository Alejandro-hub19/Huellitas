"""
Microservicio de Clientes y Créditos (Grupo 5)

Expone 5 endpoints, uno por cada SELECT sobre la base Northwind
más la tabla extra `pagos`.
"""

import json
import os
import textwrap
from collections.abc import Callable
from contextlib import contextmanager
from typing import Annotated

import psycopg
import redis
from psycopg.rows import dict_row
from fastapi import FastAPI, Header, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from redis.backoff import NoBackoff
from redis.retry import Retry

DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/northwind"
)
REDIS_URL = os.getenv("REDIS_URL")
CACHE_TTL_SECONDS = int(os.getenv("CACHE_TTL_SECONDS", "30"))
cache = (
    redis.Redis.from_url(
        REDIS_URL,
        socket_connect_timeout=0.25,
        socket_timeout=0.25,
        retry=Retry(NoBackoff(), 0),
    )
    if REDIS_URL and CACHE_TTL_SECONDS > 0
    else None
)
SinCache = Annotated[bool, Header(alias="X-Sin-Cache")]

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
    expose_headers=["X-Cache"],
)


def consultar_con_cache(
    response: Response, sin_cache: bool, consulta: str, cargar: Callable[[], object]
) -> object:
    """Usa Redis cuando está disponible y conserva PostgreSQL como fuente de datos."""
    response.headers["X-Cache"] = "BYPASS"
    if cache is None or sin_cache:
        return cargar()

    clave = f"huellitas:v1:{consulta}"
    try:
        guardado = cache.get(clave)
        if guardado is not None:
            resultado = json.loads(guardado)
            response.headers["X-Cache"] = "HIT"
            return resultado
    except (redis.RedisError, ValueError):
        return cargar()

    resultado = cargar()
    try:
        cache.set(clave, json.dumps(jsonable_encoder(resultado)), ex=CACHE_TTL_SECONDS)
    except redis.RedisError:
        return resultado
    response.headers["X-Cache"] = "MISS"
    return resultado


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
# Los SELECT de cada consulta.
# Se guardan aquí para que la API ejecute exactamente el mismo SQL que la web
# muestra en "Ver el SELECT" (endpoint /sql) y que está en sql/consultas.sql.
# ---------------------------------------------------------------------
def _sql(texto: str) -> str:
    """Quita la sangría para que el SELECT se vea ordenado en la web."""
    return textwrap.dedent(texto).strip()


SQL_CLIENTES = _sql(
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

SQL_EXISTE_CLIENTE = _sql(
    """
    SELECT company_name
    FROM customers
    WHERE customer_id = %s
    """
)

SQL_FACTURAS_CLIENTE = _sql(
    """
    SELECT o.order_id   AS factura,
           o.order_date AS fecha,
           ROUND(SUM(d.unit_price * d.quantity * (1 - d.discount)), 2) AS total
    FROM orders o
    JOIN order_details d ON d.order_id = o.order_id
    WHERE o.customer_id = %s
    GROUP BY o.order_id, o.order_date
    ORDER BY o.order_date
    """
)

SQL_CABECERA_FACTURA = _sql(
    """
    SELECT o.order_id, o.order_date, c.customer_id, c.company_name
    FROM orders o
    JOIN customers c ON c.customer_id = o.customer_id
    WHERE o.order_id = %s
    """
)

SQL_DETALLE_FACTURA = _sql(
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
    """
)

SQL_TOTAL_FACTURA = _sql(
    """
    SELECT ROUND(SUM(unit_price * quantity * (1 - discount)), 2) AS total
    FROM order_details
    WHERE order_id = %s
    """
)

SQL_PAGOS_FACTURA = _sql(
    """
    SELECT pago_id    AS pago,
           fecha_pago AS fecha,
           monto,
           metodo
    FROM pagos
    WHERE order_id = %s
    ORDER BY fecha_pago
    """
)

SQL_CREDITOS = _sql(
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

# Qué SELECT usa cada consulta, en el orden en que se ejecutan
CONSULTAS_SQL = {
    "clientes": [("Lista de clientes", SQL_CLIENTES)],
    "facturas": [
        ("1. Comprobar que el cliente existe", SQL_EXISTE_CLIENTE),
        ("2. Facturas del cliente con su total", SQL_FACTURAS_CLIENTE),
    ],
    "detalle": [
        ("1. Datos de la factura y su cliente", SQL_CABECERA_FACTURA),
        ("2. Productos de la factura", SQL_DETALLE_FACTURA),
    ],
    "pagos": [
        ("1. Total de la factura", SQL_TOTAL_FACTURA),
        ("2. Pagos de la factura (saldo = total − suma de pagos)", SQL_PAGOS_FACTURA),
    ],
    "pendientes": [("Clientes con deuda, de mayor a menor", SQL_CREDITOS)],
}


@app.get("/sql", tags=["Estado"])
def ver_sql():
    """Los SELECT que ejecuta cada consulta. La web los muestra en 'Ver el SELECT'."""
    return {
        consulta: [{"titulo": titulo, "sql": sql} for titulo, sql in pasos]
        for consulta, pasos in CONSULTAS_SQL.items()
    }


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


@app.get("/health/redis", tags=["Estado"])
def salud_redis():
    """Comprueba la caché sin consultar PostgreSQL."""
    if cache is None:
        return {"redis": "desactivado"}
    try:
        disponible = cache.ping()
    except redis.RedisError:
        disponible = False
    return {"redis": "ok" if disponible else "caido"}


# ---------------------------------------------------------------------
# 1) Lista de clientes con país y ciudad
# ---------------------------------------------------------------------
@app.get("/clientes", tags=["Consultas"])
def listar_clientes(response: Response, sin_cache: SinCache = False):
    return consultar_con_cache(response, sin_cache, "clientes", cargar_clientes)


def cargar_clientes():
    with get_cursor() as cur:
        cur.execute(SQL_CLIENTES)
        return cur.fetchall()


# ---------------------------------------------------------------------
# 2) Facturas de un cliente con su total
# ---------------------------------------------------------------------
@app.get("/clientes/{cliente_id}/facturas", tags=["Consultas"])
def facturas_de_cliente(cliente_id: str, response: Response, sin_cache: SinCache = False):
    cliente_id = cliente_id.upper()
    return consultar_con_cache(
        response, sin_cache, f"facturas:{cliente_id}", lambda: cargar_facturas(cliente_id)
    )


def cargar_facturas(cliente_id: str):
    with get_cursor() as cur:
        cur.execute(SQL_EXISTE_CLIENTE, (cliente_id,))
        cliente = cur.fetchone()
        if not cliente:
            raise HTTPException(404, f"No existe el cliente {cliente_id}")

        cur.execute(SQL_FACTURAS_CLIENTE, (cliente_id,))
        return {
            "cliente": cliente_id,
            "empresa": cliente["company_name"],
            "facturas": cur.fetchall(),
        }


# ---------------------------------------------------------------------
# 3) Detalle de una factura: productos, cantidades y precios
# ---------------------------------------------------------------------
@app.get("/facturas/{factura_id}", tags=["Consultas"])
def detalle_factura(factura_id: int, response: Response, sin_cache: SinCache = False):
    return consultar_con_cache(
        response, sin_cache, f"detalle:{factura_id}", lambda: cargar_detalle(factura_id)
    )


def cargar_detalle(factura_id: int):
    with get_cursor() as cur:
        cur.execute(SQL_CABECERA_FACTURA, (factura_id,))
        cabecera = cur.fetchone()
        if not cabecera:
            raise HTTPException(404, f"No existe la factura {factura_id}")

        cur.execute(SQL_DETALLE_FACTURA, (factura_id,))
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
def pagos_de_factura(factura_id: int, response: Response, sin_cache: SinCache = False):
    return consultar_con_cache(
        response, sin_cache, f"pagos:{factura_id}", lambda: cargar_pagos(factura_id)
    )


def cargar_pagos(factura_id: int):
    with get_cursor() as cur:
        cur.execute(SQL_TOTAL_FACTURA, (factura_id,))
        total = cur.fetchone()["total"]
        if total is None:
            raise HTTPException(404, f"No existe la factura {factura_id}")

        cur.execute(SQL_PAGOS_FACTURA, (factura_id,))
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
def creditos_pendientes(response: Response, sin_cache: SinCache = False):
    return consultar_con_cache(response, sin_cache, "pendientes", cargar_creditos)


def cargar_creditos():
    with get_cursor() as cur:
        cur.execute(SQL_CREDITOS)
        return cur.fetchall()
