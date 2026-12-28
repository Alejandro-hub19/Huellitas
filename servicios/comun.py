"""Lo que comparten los servicios: base de datos, sesión firmada, consultas entre servicios y eventos.

Eventos: el cambio y su aviso se guardan en la misma transacción (tabla evento_salida). Un hilo
los publica en Redis Streams y quien recibe anota el identificador, así que repetirlo no hace nada.
"""
import base64
import hashlib
import hmac
import json
import logging
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import httpx
import psycopg
import redis
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool, PoolTimeout
from pydantic import StringConstraints

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("huellitas")

DEMO = os.getenv("DEMO") == "1"
ZONA = "America/Guayaquil"
CLAVES = Path(os.getenv("CLAVES", "/claves"))
SESION_S = 8 * 3600
CORRIENTE = "eventos"

Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Opcional = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


class Regla(Exception):
    """Una regla del negocio que no se cumple. El texto lo lee la persona."""

    def __init__(self, mensaje: str, codigo: int = 409):
        super().__init__(mensaje)
        self.codigo = codigo


# ---------------- Sesión firmada ----------------
# shortcut: los servicios comparten la clave que firma, así que cualquiera podría crear una sesión;
# pasar a firma asimétrica (solo `red` firma) antes de usar datos reales.
def _sello(cuerpo: str) -> str:
    firma = hmac.new((CLAVES / "firma").read_bytes(), cuerpo.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(firma).decode().rstrip("=")


def firmar(tipo: str, dura: int, **datos) -> str:
    texto = json.dumps({"tipo": tipo, "vence": time.time() + dura, **datos})
    cuerpo = base64.urlsafe_b64encode(texto.encode()).decode().rstrip("=")
    return f"{cuerpo}.{_sello(cuerpo)}"


def comprobar(tipo: str, ficha: str | None) -> dict | None:
    cuerpo, _, sello = (ficha or "").partition(".")
    if not cuerpo.isascii() or not hmac.compare_digest(_sello(cuerpo).encode(), sello.encode()):
        return None
    d = json.loads(base64.urlsafe_b64decode(cuerpo + "=" * (-len(cuerpo) % 4)))
    return d if d["tipo"] == tipo and d["vence"] > time.time() else None


def sesion(request: Request) -> dict:
    d = comprobar("sesion", request.cookies.get("huellitas"))
    if not d:
        raise Regla("Tu sesión terminó. Vuelve a entrar.", 401)
    return d


def solo_servicios(request: Request) -> None:
    if not comprobar("servicio", request.headers.get("x-servicio")):
        raise Regla("No existe.", 404)


# ---------------- Consultas entre servicios ----------------
_http = httpx.Client(timeout=httpx.Timeout(3, connect=1))


def preguntar(servicio: str, ruta: str, metodo: str = "GET", **cuerpo) -> dict:
    url = os.getenv(f"{servicio.upper()}_URL", f"http://{servicio}:8000") + ruta
    try:
        r = _http.request(metodo, url, headers={"x-servicio": firmar("servicio", 30)}, json=cuerpo or None)
        if r.status_code < 500:
            d = r.json()
            if r.is_success:
                return d
            raise Regla(d["error"], r.status_code)
    except (httpx.HTTPError, ValueError) as e:
        log.warning("%s no responde: %s", servicio, e)
    raise Regla(f"El servicio «{servicio}» no responde. Intenta de nuevo en un momento.", 503)


def perfil(s: Annotated[dict, Depends(sesion)]) -> dict:
    """Quién pide, con sus sedes al día: retirar a un cuidador surte efecto en su siguiente petición."""
    if s["rol"] == "dueno":
        return {**s, "sedes": []}
    return {**s, **preguntar("red", f"/interno/cuentas/{s['cuenta']}")}


def exige(p: dict, *roles: str) -> None:
    if p["rol"] not in roles:
        raise Regla("Tu perfil no tiene permiso para esta acción.", 403)


def exige_sede(p: dict, sede_id, *roles: str) -> None:
    exige(p, *(roles or ("cuidador", "sede")))
    if str(sede_id) not in p["sedes"]:
        raise Regla("No tienes una asignación activa en esta sede.", 403)


Sesion = Annotated[dict, Depends(sesion)]
Perfil = Annotated[dict, Depends(perfil)]


# ---------------- Base de datos ----------------
class Base:
    def __init__(self, servicio: str):
        self.servicio = servicio
        self.pool: ConnectionPool | None = None

    def abrir(self) -> None:
        self.pool = ConnectionPool(
            kwargs={"host": os.getenv("BASE_HOST", "base"), "dbname": "huellitas", "user": self.servicio,
                    "password": (CLAVES / "base").read_text(), "connect_timeout": 3, "row_factory": dict_row,
                    "options": f"-c search_path={self.servicio},public -c timezone=UTC -c lock_timeout=5s -c statement_timeout=15s"},
            min_size=1, max_size=10, timeout=4, check=ConnectionPool.check_connection)

    def tx(self):
        """Una transacción: se guarda completa o no se guarda."""
        return self.pool.connection()

    def migrar(self, carpeta: Path) -> None:
        with self.tx() as c:
            c.execute("SELECT pg_advisory_xact_lock(1)")  # dos copias arrancando a la vez
            c.execute("CREATE TABLE IF NOT EXISTS migracion (nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())")
            hechas = {f["nombre"] for f in c.execute("SELECT nombre FROM migracion")}
            for f in sorted((carpeta / "migraciones").glob("*.sql")):
                if f.name not in hechas:
                    c.execute(f.read_text(encoding="utf-8"))
                    c.execute("INSERT INTO migracion (nombre) VALUES (%s)", (f.name,))
            if DEMO and (carpeta / "demo.sql").exists():
                c.execute((carpeta / "demo.sql").read_text(encoding="utf-8"))


def emitir(c, tipo: str, entidad_id, datos: dict) -> None:
    c.execute("INSERT INTO evento_salida (entidad_id, tipo, datos) VALUES (%s, %s, %s)",
              (entidad_id, tipo, Jsonb(datos, dumps=lambda x: json.dumps(x, default=str))))


# ---------------- Eventos ----------------
def _publicar(base: Base, cola: redis.Redis) -> int:
    with base.tx() as c:
        # Una sola copia publica a la vez, para conservar el orden.
        if not c.execute("SELECT pg_try_advisory_xact_lock(2) AS mio").fetchone()["mio"]:
            return 0
        filas = c.execute("SELECT id, entidad_id, tipo, datos, ocurrido_en FROM evento_salida "
                          "WHERE publicado_en IS NULL ORDER BY ocurrido_en LIMIT 100").fetchall()
        for f in filas:
            cola.xadd(CORRIENTE, {"evento": json.dumps(f, default=str)})
        if filas:  # si se corta aquí se publica otra vez, y quien recibe lo reconoce
            c.execute("UPDATE evento_salida SET publicado_en = now() WHERE id = ANY(%s)", ([f["id"] for f in filas],))
        return len(filas)


def aplicar(base: Base, evento: dict, manejar) -> None:
    with base.tx() as c:
        nuevo = c.execute("INSERT INTO evento_procesado (id) VALUES (%s) ON CONFLICT DO NOTHING RETURNING id", (evento["id"],)).fetchone()
        if nuevo:
            manejar(c, evento)


def _recibir(base: Base, cola: redis.Redis, maneja: dict, yo: str) -> None:
    grupo = base.servicio
    try:
        cola.xgroup_create(CORRIENTE, grupo, id="0", mkstream=True)
    except redis.ResponseError as e:
        if "BUSYGROUP" not in str(e):
            raise
    # Primero lo que otra copia tomó y no terminó hace más de 15 s.
    pendientes = cola.xautoclaim(CORRIENTE, grupo, yo, min_idle_time=15_000, count=50)[1]
    nuevos = cola.xreadgroup(grupo, yo, {CORRIENTE: ">"}, count=50, block=1000)
    for mid, campos in [*pendientes, *(nuevos[0][1] if nuevos else [])]:
        try:
            evento = json.loads(campos["evento"])
            if evento["tipo"] in maneja:
                aplicar(base, evento, maneja[evento["tipo"]])
        except Exception:  # noqa: BLE001 - queda sin confirmar y se reintenta
            log.exception("No se pudo aplicar el evento %s", mid)
            continue
        cola.xack(CORRIENTE, grupo, mid)


def _siempre(nombre: str, parar: threading.Event, pausa: float, tarea) -> threading.Thread:
    def ciclo():
        while not parar.is_set():
            try:
                tarea()
                espera = pausa
            except Exception as e:  # noqa: BLE001 - base o cola caídas: se sigue intentando
                log.warning("%s: %s", nombre, e)
                espera = 2
            parar.wait(espera)
    h = threading.Thread(target=ciclo, name=nombre, daemon=True)
    h.start()
    return h


# ---------------- Aplicación ----------------
def crear_app(servicio: str, archivo: str, maneja: dict | None = None, tareas: dict | None = None) -> tuple[FastAPI, Base]:
    base = Base(servicio)
    parar = threading.Event()

    @asynccontextmanager
    async def vida(_app):
        base.abrir()
        base.migrar(Path(archivo).parent)
        cola = redis.Redis(host=os.getenv("COLA_HOST", "cola"), decode_responses=True, socket_connect_timeout=2, socket_timeout=5)
        hilos = [_siempre("publicar", parar, 0.2, lambda: _publicar(base, cola))]
        if maneja:
            yo = f"{servicio}-{os.uname().nodename}"
            hilos.append(_siempre("recibir", parar, 0, lambda: _recibir(base, cola, maneja, yo)))
        for nombre, (pausa, tarea) in (tareas or {}).items():
            hilos.append(_siempre(nombre, parar, pausa, tarea))
        yield
        parar.set()
        for h in hilos:
            h.join(3)
        base.pool.close()

    app = FastAPI(title=f"Huellitas: {servicio}", lifespan=vida)

    @app.exception_handler(Regla)
    def _regla(_r, e: Regla):
        return JSONResponse({"error": str(e)}, e.codigo)

    @app.exception_handler(RequestValidationError)
    def _datos(_r, e: RequestValidationError):
        campos = ", ".join(sorted({str(x["loc"][-1]) for x in e.errors()}))
        return JSONResponse({"error": f"Revisa estos datos: {campos}."}, 422)

    @app.exception_handler(psycopg.OperationalError)
    @app.exception_handler(PoolTimeout)
    def _sin_base(_r, e):
        log.warning("Base de datos: %s", e)
        return JSONResponse({"error": "La base de datos no responde. Intenta de nuevo en un momento."}, 503)

    @app.get("/salud")
    def salud():
        with base.tx() as c:
            atraso = c.execute("SELECT count(*) AS n FROM evento_salida WHERE publicado_en IS NULL").fetchone()["n"]
        return {"servicio": servicio, "estado": "bien", "eventos_por_publicar": atraso}

    return app, base
