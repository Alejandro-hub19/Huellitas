"""red: cuentas e inicio de sesión, mascotas, aliados, sedes y personal (módulos RED y CLI)."""
import hashlib
import hmac
import os
import re
from typing import Annotated, Literal
from uuid import UUID

import psycopg
from fastapi import Depends, Response
from pydantic import BaseModel, StringConstraints

from comun import DEMO, SESION_S, Opcional, Regla, Sesion, Texto, crear_app, emitir, exige, exige_sede, firmar, solo_servicios

app, base = crear_app("red", __file__)
Clave = Annotated[str, StringConstraints(min_length=8, max_length=200)]


def _resumen(clave: str, sal: bytes) -> bytes:
    return hashlib.scrypt(clave.encode(), salt=sal, n=2**14, r=8, p=1)


def _perfil(c, cuenta_id) -> dict:
    """Rol y sedes vigentes de una cuenta. Sin asignación ni rol propio, es dueño."""
    cta = c.execute("SELECT id, nombre_visible FROM cuenta WHERE id = %s AND estado = 'activa'", (cuenta_id,)).fetchone()
    if not cta:
        raise Regla("Esta cuenta no está disponible.", 403)
    roles = {f["rol"] for f in c.execute("SELECT rol FROM rol_plataforma WHERE cuenta_id = %s", (cuenta_id,))}
    asignadas = c.execute("SELECT sede_id, rol FROM personal_sede WHERE cuenta_id = %s AND activo", (cuenta_id,)).fetchall()
    roles |= {f["rol"] for f in asignadas}
    rol = next((r for r in ("operaciones", "atencion", "sede", "cuidador") if r in roles), "dueno")
    return {"cuenta": str(cta["id"]), "nombre": cta["nombre_visible"], "rol": rol, "sedes": [str(f["sede_id"]) for f in asignadas if f["rol"] == rol]}


RUTA = "/api/"  # la entrada web la cambia en /p/…/ para tener dos perfiles a la vez


def _entrar(res: Response, p: dict) -> dict:
    ficha = firmar("sesion", SESION_S, cuenta=p["cuenta"], nombre=p["nombre"], rol=p["rol"])
    # HTTPS=1 cuando la entrada web tenga certificado: así la sesión no viaja sin cifrar.
    res.set_cookie("huellitas", ficha, max_age=SESION_S, httponly=True, samesite="strict", path=RUTA, secure=os.getenv("HTTPS") == "1")
    return p


def actual(s: Sesion) -> dict:
    with base.tx() as c:
        return _perfil(c, s["cuenta"])


Actual = Annotated[dict, Depends(actual)]


# ---------------- Cuentas y sesión ----------------
class Registro(BaseModel):
    nombre: Texto
    correo: Texto
    clave: Clave
    consentimiento: bool = False
    canal: Opcional = ""


@app.post("/cuentas", status_code=201)
def registrar(d: Registro, res: Response):
    correo = d.correo.lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", correo):
        raise Regla("Escribe un correo válido, por ejemplo nombre@correo.com.", 422)
    if not d.consentimiento:
        raise Regla("Para continuar debes aceptar el aviso de privacidad.", 422)
    sal = os.urandom(16)
    resumen = _resumen(d.clave, sal)
    with base.tx() as c:
        f = c.execute("INSERT INTO cuenta (correo, nombre_visible, canal, consentida_en) VALUES (%s, %s, %s, now()) "
                      "ON CONFLICT DO NOTHING RETURNING id", (correo, d.nombre, d.canal)).fetchone()
        if not f:
            raise Regla("Ya existe una cuenta con ese correo.")
        c.execute("INSERT INTO credencial (cuenta_id, sal, resumen) VALUES (%s, %s, %s)", (f["id"], sal, resumen))
        p = _perfil(c, f["id"])
    return _entrar(res, p)


class Entrada(BaseModel):
    correo: Texto
    clave: Annotated[str, StringConstraints(max_length=200)]


@app.post("/sesion")
def entrar(d: Entrada, res: Response):
    with base.tx() as c:
        # La fila se bloquea: probar claves en paralelo no salta el límite de intentos.
        f = c.execute("SELECT r.*, r.bloqueada_hasta > now() AS bloqueada FROM credencial r JOIN cuenta a ON a.id = r.cuenta_id "
                      "WHERE lower(a.correo) = lower(%s) FOR UPDATE OF r", (d.correo,)).fetchone()
        if f and f["bloqueada"]:
            raise Regla("Demasiados intentos. Espera 15 minutos.", 429)
        # Sin cuenta se calcula igual, para que la demora no revele qué correos existen.
        coincide = hmac.compare_digest(_resumen(d.clave, f["sal"] if f else b"0" * 16), f["resumen"] if f else b"")
        if coincide:
            c.execute("UPDATE credencial SET fallos = 0, bloqueada_hasta = NULL WHERE cuenta_id = %s", (f["cuenta_id"],))
            p = _perfil(c, f["cuenta_id"])
        elif f:
            c.execute("UPDATE credencial SET fallos = CASE WHEN fallos >= 4 THEN 0 ELSE fallos + 1 END, "
                      "bloqueada_hasta = CASE WHEN fallos >= 4 THEN now() + interval '15 minutes' END WHERE cuenta_id = %s", (f["cuenta_id"],))
    if not coincide:
        raise Regla("El correo o la clave no coinciden.", 401)
    return _entrar(res, p)


@app.get("/sesion")
def quien_soy(p: Actual):
    return p


@app.delete("/sesion", status_code=204)
def salir(res: Response):
    res.delete_cookie("huellitas", path=RUTA)


if DEMO:
    class Ejemplo(BaseModel):
        cuenta: UUID

    @app.get("/demo/cuentas")
    def ejemplos():
        with base.tx() as c:
            ids = c.execute("SELECT id FROM cuenta WHERE correo LIKE '%@ejemplo.test' ORDER BY id").fetchall()
            return [_perfil(c, f["id"]) for f in ids]

    @app.post("/demo/sesion")
    def entrar_ejemplo(d: Ejemplo, res: Response):
        with base.tx() as c:
            if not c.execute("SELECT 1 FROM cuenta WHERE id = %s AND correo LIKE '%%@ejemplo.test'", (d.cuenta,)).fetchone():
                raise Regla("Ese perfil no es de ejemplo.", 403)
            p = _perfil(c, d.cuenta)
        return _entrar(res, p)


# ---------------- Mascotas ----------------
class Mascota(BaseModel):
    nombre: Texto
    especie: Literal["perro", "gato"]
    indicaciones: Opcional = ""
    color: Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")] = "#c98a4b"


VER_MASCOTA = "id, dueno_id, nombre, especie, indicaciones_cuidado AS indicaciones, color"


@app.get("/mascotas")
def mascotas(p: Actual):
    with base.tx() as c:
        return c.execute(f"SELECT {VER_MASCOTA} FROM mascota WHERE dueno_id = %s AND activa ORDER BY nombre", (p["cuenta"],)).fetchall()


@app.post("/mascotas", status_code=201)
def crear_mascota(d: Mascota, p: Actual):
    exige(p, "dueno")
    with base.tx() as c:
        return c.execute(f"INSERT INTO mascota (dueno_id, nombre, especie, indicaciones_cuidado, color) VALUES (%s, %s, %s, %s, %s) RETURNING {VER_MASCOTA}",
                         (p["cuenta"], d.nombre, d.especie, d.indicaciones, d.color)).fetchone()


@app.put("/mascotas/{mid}")
def cambiar_mascota(mid: UUID, d: Mascota, p: Actual):
    exige(p, "dueno")
    with base.tx() as c:
        f = c.execute(f"UPDATE mascota SET nombre = %s, especie = %s, indicaciones_cuidado = %s, color = %s WHERE id = %s AND dueno_id = %s RETURNING {VER_MASCOTA}",
                      (d.nombre, d.especie, d.indicaciones, d.color, mid, p["cuenta"])).fetchone()
    if not f:
        raise Regla("No se encontró la mascota.", 404)
    return f


# ---------------- Aliados, sedes y personal ----------------
VER_SEDE = """SELECT s.id, s.nombre, a.nombre_publico AS aliado, s.ciudad, s.direccion, s.contacto, s.revisor,
  CASE WHEN s.activa THEN 'activa' WHEN EXISTS (SELECT 1 FROM aliado_verificacion v WHERE v.sede_id = s.id) THEN 'pausada' ELSE 'en_revision' END AS estado
  FROM sede s JOIN aliado a ON a.id = s.aliado_id"""


@app.get("/sedes")
def sedes(p: Actual):
    """Operaciones ve todas; su personal, además, la suya aunque esté pausada."""
    with base.tx() as c:
        return c.execute(f"{VER_SEDE} WHERE s.activa OR %s OR s.id = ANY(%s::uuid[]) ORDER BY s.nombre", (p["rol"] == "operaciones", p["sedes"])).fetchall()


class Alta(BaseModel):
    aliado: Texto
    nombre: Texto
    direccion: Texto
    contacto: Texto
    revisor: Texto


@app.post("/sedes", status_code=201)
def alta(d: Alta, p: Actual):
    exige(p, "operaciones")
    try:
        with base.tx() as c:
            a = c.execute("INSERT INTO aliado (nombre_publico) VALUES (%s) RETURNING id", (d.aliado,)).fetchone()
            f = c.execute("INSERT INTO sede (aliado_id, nombre, direccion, contacto, revisor) VALUES (%s, %s, %s, %s, %s) RETURNING id",
                          (a["id"], d.nombre, d.direccion, d.contacto, d.revisor)).fetchone()
            emitir(c, "AliadoRegistrado", f["id"], {"actor": p["cuenta"]})
    except psycopg.errors.UniqueViolation:
        raise Regla("Ya hay una sede con ese nombre.") from None
    return f


class EstadoSede(BaseModel):
    estado: Literal["activa", "pausada"]
    motivo: Texto


@app.put("/sedes/{sid}/estado")
def cambiar_sede(sid: UUID, d: EstadoSede, p: Actual):
    exige(p, "operaciones")
    with base.tx() as c:
        s = c.execute("SELECT aliado_id, activa, EXISTS (SELECT 1 FROM aliado_verificacion v WHERE v.sede_id = sede.id) AS verificada FROM sede WHERE id = %s FOR UPDATE", (sid,)).fetchone()
        if not s:
            raise Regla("No se encontró la sede.", 404)
        if d.estado == "pausada" and not s["verificada"]:
            raise Regla("La sede sigue en revisión y todavía no se ofrece.")
        c.execute("UPDATE sede SET activa = %s WHERE id = %s", (d.estado == "activa", sid))
        c.execute("INSERT INTO aliado_verificacion (aliado_id, sede_id, responsable_id, resultado, evidencia_ref) VALUES (%s, %s, %s, %s, %s)",
                  (s["aliado_id"], sid, p["cuenta"], "habilitada" if d.estado == "activa" else "pausada", d.motivo))
        emitir(c, "SedeHabilitada" if d.estado == "activa" else "SedeSuspendida", sid, {"motivo": d.motivo})
    return {"estado": d.estado}


@app.get("/sedes/historial")
def historial(p: Actual):
    exige(p, "operaciones")
    with base.tx() as c:
        return c.execute("SELECT v.id, v.sede_id, v.resultado, v.evidencia_ref AS detalle, a.nombre_visible AS actor, v.verificada_en AS en "
                         "FROM aliado_verificacion v JOIN cuenta a ON a.id = v.responsable_id ORDER BY v.verificada_en").fetchall()


@app.get("/personal")
def personal(p: Actual):
    """El equipo de mis sedes. Solo lo ve quien trabaja en ellas."""
    with base.tx() as c:
        return c.execute("SELECT x.cuenta_id, x.sede_id, x.rol, x.activo, a.nombre_visible AS nombre FROM personal_sede x JOIN cuenta a ON a.id = x.cuenta_id "
                         "WHERE x.sede_id = ANY(%s::uuid[]) AND (%s = 'sede' OR x.cuenta_id = %s) ORDER BY a.nombre_visible", (p["sedes"], p["rol"], p["cuenta"])).fetchall()


class Asignacion(BaseModel):
    correo: Texto


@app.post("/sedes/{sid}/personal", status_code=201)
def asignar(sid: UUID, d: Asignacion, p: Actual):
    exige_sede(p, sid, "sede")
    with base.tx() as c:
        a = c.execute("SELECT a.id FROM cuenta a JOIN rol_plataforma r ON r.cuenta_id = a.id AND r.rol = 'cuidador' "
                      "WHERE lower(a.correo) = lower(%s) AND a.estado = 'activa'", (d.correo,)).fetchone()
        if not a:
            raise Regla("Ese correo no tiene cuenta de cuidador. Primero debe crearse el acceso.", 404)
        f = c.execute("INSERT INTO personal_sede (cuenta_id, sede_id, rol) VALUES (%s, %s, 'cuidador') ON CONFLICT (cuenta_id, sede_id, rol) "
                      "DO UPDATE SET activo = true WHERE NOT personal_sede.activo RETURNING cuenta_id", (a["id"], sid)).fetchone()
        if not f:
            raise Regla("Esa persona ya está asignada a la sede.")
        emitir(c, "PersonalAsignado", sid, {"cuenta": a["id"]})
    return f


@app.delete("/sedes/{sid}/personal/{cid}", status_code=204)
def retirar(sid: UUID, cid: UUID, p: Actual):
    exige_sede(p, sid, "sede")
    with base.tx() as c:
        if not c.execute("UPDATE personal_sede SET activo = false WHERE sede_id = %s AND cuenta_id = %s AND rol = 'cuidador' RETURNING 1", (sid, cid)).fetchone():
            raise Regla("Solo puedes retirar cuidadores de tu sede.", 404)
        emitir(c, "PersonalRetirado", sid, {"cuenta": cid})


# ---------------- Solo para otros servicios ----------------
@app.get("/interno/cuentas/{cid}", dependencies=[Depends(solo_servicios)])
def ver_perfil(cid: UUID):
    with base.tx() as c:
        return _perfil(c, cid)


@app.get("/interno/mascotas/{mid}", dependencies=[Depends(solo_servicios)])
def ver_mascota(mid: UUID):
    with base.tx() as c:
        f = c.execute(f"SELECT {VER_MASCOTA} FROM mascota WHERE id = %s AND activa", (mid,)).fetchone()
    if not f:
        raise Regla("No se encontró la mascota.", 404)
    return f


@app.get("/interno/sedes", dependencies=[Depends(solo_servicios)])
def ver_sedes():
    with base.tx() as c:
        return {str(f["id"]): {"nombre": f["nombre"], "activa": f["estado"] == "activa"} for f in c.execute(VER_SEDE)}
