"""
Pruebas de los endpoints del microservicio.

Necesitan la base de datos con los datos de prueba (db/01_northwind.sql y
db/02_pagos.sql). Con Docker:

    docker compose up -d db
    cd api
    pip install -r requirements-dev.txt
    pytest

Por defecto se conectan a localhost:5433 (el puerto que publica el contenedor
`db`). Se puede cambiar con la variable DATABASE_URL.
"""

import os
import sys

import psycopg
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5433/northwind")
os.environ["DATABASE_URL"] = URL

import main  # noqa: E402


def _base_disponible() -> bool:
    try:
        psycopg.connect(URL, connect_timeout=3).close()
        return True
    except psycopg.OperationalError:
        return False


pytestmark = pytest.mark.skipif(
    not _base_disponible(),
    reason="No hay base de datos disponible (levanta el contenedor db o define DATABASE_URL)",
)


@pytest.fixture()
def cliente():
    return TestClient(main.app)


# ---------------------------------------------------------------------
# Salud
# ---------------------------------------------------------------------
def test_health(cliente):
    r = cliente.get("/health")
    assert r.status_code == 200
    assert r.json() == {"servicio": "clientes-api", "estado": "ok", "base_datos": "ok"}


# ---------------------------------------------------------------------
# /sql  (lo que muestra "Ver el SELECT" en la web)
# ---------------------------------------------------------------------
def test_sql_muestra_los_select_de_las_5_consultas(cliente):
    r = cliente.get("/sql")
    assert r.status_code == 200
    d = r.json()
    assert set(d) == {"clientes", "facturas", "detalle", "pagos", "pendientes"}
    assert all(paso["sql"].lstrip().startswith(("SELECT", "WITH")) for pasos in d.values() for paso in pasos)
    # Los SELECT con parámetro llevan %s para que la web ponga el valor
    assert "%s" in d["facturas"][1]["sql"]
    assert "%s" not in d["clientes"][0]["sql"]


def test_sql_no_necesita_la_base_de_datos(cliente, monkeypatch):
    monkeypatch.setattr(main, "DATABASE_URL", "postgresql://postgres:x@127.0.0.1:1/northwind")
    assert cliente.get("/sql").status_code == 200


# ---------------------------------------------------------------------
# 1) /clientes
# ---------------------------------------------------------------------
def test_listar_clientes(cliente):
    r = cliente.get("/clientes")
    assert r.status_code == 200
    datos = r.json()
    assert len(datos) == 12
    assert set(datos[0]) == {"id", "empresa", "contacto", "ciudad", "pais"}
    assert [c["empresa"] for c in datos] == sorted(c["empresa"] for c in datos)


# ---------------------------------------------------------------------
# 2) /clientes/{id}/facturas
# ---------------------------------------------------------------------
def test_facturas_de_cliente(cliente):
    r = cliente.get("/clientes/ALFKI/facturas")
    assert r.status_code == 200
    d = r.json()
    assert d["cliente"] == "ALFKI"
    assert [f["factura"] for f in d["facturas"]] == [10248, 10249, 10250]
    assert [f["total"] for f in d["facturas"]] == [230.0, 254.0, 100.0]


def test_facturas_acepta_minusculas(cliente):
    assert cliente.get("/clientes/alfki/facturas").status_code == 200


def test_facturas_cliente_inexistente(cliente):
    r = cliente.get("/clientes/XXXXX/facturas")
    assert r.status_code == 404
    assert "XXXXX" in r.json()["detail"]


# ---------------------------------------------------------------------
# 3) /facturas/{id}
# ---------------------------------------------------------------------
def test_detalle_factura(cliente):
    r = cliente.get("/facturas/10249")
    assert r.status_code == 200
    d = r.json()
    assert d["cliente"] == "ALFKI"
    assert d["total"] == 254.0
    assert {l["producto"] for l in d["lineas"]} == {"Konbu", "Mishi Kobe Niku"}
    assert sum(l["subtotal"] for l in d["lineas"]) == d["total"]


def test_detalle_factura_inexistente(cliente):
    assert cliente.get("/facturas/99999").status_code == 404


def test_detalle_factura_id_no_numerico(cliente):
    assert cliente.get("/facturas/abc").status_code == 422


# ---------------------------------------------------------------------
# 4) /facturas/{id}/pagos
# ---------------------------------------------------------------------
def test_pagos_con_abonos(cliente):
    d = cliente.get("/facturas/10249/pagos").json()
    assert d["total"] == 254.0
    assert d["pagado"] == 154.0
    assert d["saldo"] == 100.0
    assert [p["monto"] for p in d["pagos"]] == [100.0, 54.0]


def test_pagos_factura_sin_pagos(cliente):
    d = cliente.get("/facturas/10250/pagos").json()
    assert d["pagos"] == []
    assert d["pagado"] == 0
    assert d["saldo"] == d["total"] == 100.0


def test_pagos_factura_pagada(cliente):
    d = cliente.get("/facturas/10248/pagos").json()
    assert d["saldo"] == 0


def test_pagos_factura_inexistente(cliente):
    assert cliente.get("/facturas/99999/pagos").status_code == 404


# ---------------------------------------------------------------------
# 5) /creditos/pendientes
# ---------------------------------------------------------------------
def test_creditos_pendientes(cliente):
    datos = cliente.get("/creditos/pendientes").json()
    assert len(datos) == 9
    assert datos[0]["id"] == "ERNSH"
    assert datos[0]["saldo"] == 1360.0
    saldos = [c["saldo"] for c in datos]
    assert saldos == sorted(saldos, reverse=True)
    assert all(s > 0 for s in saldos)
    assert round(sum(saldos), 2) == 3852.0


def test_creditos_excluye_clientes_sin_deuda(cliente):
    ids = {c["id"] for c in cliente.get("/creditos/pendientes").json()}
    assert not ids & {"ANATR", "BERGS", "FOLKO"}


def test_saldo_del_cliente_coincide_con_sus_facturas(cliente):
    """El saldo de créditos pendientes debe ser la suma de los saldos de cada factura."""
    ernsh = next(c for c in cliente.get("/creditos/pendientes").json() if c["id"] == "ERNSH")
    facturas = cliente.get("/clientes/ERNSH/facturas").json()["facturas"]
    saldos = [cliente.get(f"/facturas/{f['factura']}/pagos").json()["saldo"] for f in facturas]
    assert round(sum(saldos), 2) == ernsh["saldo"]


# ---------------------------------------------------------------------
# Falla de la base de datos (el 503 que se muestra en la demo)
# ---------------------------------------------------------------------
def test_base_caida_devuelve_503(cliente, monkeypatch):
    monkeypatch.setattr(main, "DATABASE_URL", "postgresql://postgres:x@127.0.0.1:1/northwind")
    r = cliente.get("/clientes")
    assert r.status_code == 503
    assert r.json()["error"] == "base_datos_no_disponible"


def test_health_informa_base_caida(cliente, monkeypatch):
    monkeypatch.setattr(main, "DATABASE_URL", "postgresql://postgres:x@127.0.0.1:1/northwind")
    r = cliente.get("/health")
    assert r.status_code == 200
    assert r.json()["base_datos"] == "caida"
