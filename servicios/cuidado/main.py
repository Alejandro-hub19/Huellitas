"""cuidado: llegada, actividades, fotos, reporte privado y salida (módulo CUI, especificación 006)."""
import io
import logging
from datetime import datetime, time, timedelta
from pathlib import Path
from typing import Literal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from comun import ZONA, Opcional, Perfil, Regla, Texto, crear_app, emitir, exige, exige_sede, preguntar

# shortcut: las fotos viven en un volumen, así que solo puede haber una copia de `cuidado`;
# pasar a almacenamiento de objetos cuando corra en varias máquinas.
FOTOS = Path("/fotos")
FOTO_MAX = 10 * 1024 * 1024
FOTOS_POR_REPORTE = 20
Image.MAX_IMAGE_PIXELS = 50_000_000
AJENO = "El reporte no está disponible para tu cuenta."


def reserva_cambio(c, e: dict) -> None:
    d = e["datos"]
    c.execute("INSERT INTO reserva_ref (reserva_id, sede_id, dueno_id, mascota, cancelada, visto_en) VALUES (%s, %s, %s, %s, %s, %s) "
              "ON CONFLICT (reserva_id) DO UPDATE SET cancelada = excluded.cancelada, visto_en = excluded.visto_en WHERE reserva_ref.visto_en < excluded.visto_en",
              (e["entidad_id"], d["sede_id"], d["dueno_id"], Jsonb(d["mascota"]), e["tipo"] == "ReservaCancelada", e["ocurrido_en"]))


app, base = crear_app("cuidado", __file__, maneja={"ReservaConfirmada": reserva_cambio, "ReservaCancelada": reserva_cambio})


# ---------------- Lectura ----------------
VER = """SELECT r.id, j.reserva_id, r.fecha_local AS fecha, j.recibida_en, j.recibida_por, j.entregada_en, j.entregada_por, j.entregada_a, r.resumen, r.publicado_en, r.avisado_en, r.consultado_en,
  coalesce((SELECT json_agg(json_build_object('id', a.id, 'tipo', a.tipo, 'detalle', a.detalle, 'en', a.ocurrida_en, 'autor', a.autor) ORDER BY a.ocurrida_en, a.id) FROM actividad a WHERE a.reporte_id = r.id), '[]') AS actividades,
  coalesce((SELECT json_agg(json_build_object('id', f.id, 'verificada_en', f.verificada_en) ORDER BY f.creada_en, f.id) FROM foto f WHERE f.reporte_id = r.id), '[]') AS fotos,
  coalesce((SELECT json_agg(json_build_object('numero', v.numero_version, 'resumen', v.resumen, 'motivo', v.motivo, 'autor', v.actor, 'en', v.registrada_en) ORDER BY v.numero_version) FROM reporte_version v WHERE v.reporte_id = r.id), '[]') AS versiones
  FROM jornada j JOIN reporte r ON r.reserva_id = j.reserva_id JOIN reserva_ref q ON q.reserva_id = j.reserva_id"""


def mostrar(p: dict, f: dict) -> dict:
    """Antes de publicar, el dueño sabe qué hace su mascota y desde cuándo. Las notas y las fotos esperan al reporte."""
    if f["publicado_en"] or p["rol"] in ("cuidador", "sede"):
        return f
    return {**f, "resumen": "", "fotos": [], "versiones": [], "actividades": [{k: a[k] for k in ("id", "tipo", "en")} for a in f["actividades"]]}


def visibles(p: dict) -> tuple[str, tuple]:
    if p["rol"] == "dueno":
        return "q.dueno_id = %s", (p["cuenta"],)
    if p["rol"] in ("cuidador", "sede"):
        return "q.sede_id = ANY(%s::uuid[])", (p["sedes"],)
    exige(p, "operaciones", "atencion")
    return "true", ()


@app.get("/jornadas")
def jornadas(p: Perfil):
    donde, x = visibles(p)
    with base.tx() as c:
        return [mostrar(p, f) for f in c.execute(f"{VER} WHERE {donde} ORDER BY j.recibida_en DESC LIMIT 200", x)]


@app.get("/fotos/{fid}")
def ver_foto(fid: UUID, p: Perfil):
    donde, x = visibles(p)
    with base.tx() as c:
        f = c.execute(f"SELECT f.clave_objeto, r.publicado_en FROM foto f JOIN reporte r ON r.id = f.reporte_id JOIN reserva_ref q ON q.reserva_id = r.reserva_id "
                      f"WHERE f.id = %s AND f.verificada_en IS NOT NULL AND {donde}", (fid, *x)).fetchone()
    if not f or not (f["publicado_en"] or p["rol"] in ("cuidador", "sede")):
        raise Regla(AJENO, 404)
    return FileResponse(FOTOS / f["clave_objeto"], media_type="image/jpeg", headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


# ---------------- Jornada ----------------
def referencia(c, p: dict, rid) -> dict:
    exige(p, "cuidador", "sede")
    q = c.execute("SELECT * FROM reserva_ref WHERE reserva_id = %s", (rid,)).fetchone()
    if not q:
        raise Regla("No encontramos esa reserva. Si se acaba de confirmar, espera unos segundos.", 404)
    exige_sede(p, q["sede_id"])
    return q


def abierta(c, p: dict, rid) -> dict:
    """Bloquea la jornada: dos cuidadores que guardan a la vez van uno tras otro."""
    referencia(c, p, rid)
    j = c.execute("SELECT j.*, r.id AS reporte_id, r.fecha_local, r.resumen, r.publicado_en FROM jornada j JOIN reporte r ON r.reserva_id = j.reserva_id WHERE j.reserva_id = %s FOR UPDATE", (rid,)).fetchone()
    if not j:
        raise Regla("Primero registra la llegada de la mascota.")
    return j


def borrador(c, p: dict, rid) -> dict:
    j = abierta(c, p, rid)
    if j["publicado_en"]:
        raise Regla("El reporte ya está publicado. Usa la opción de corregir.")
    return j


@app.post("/jornadas/{rid}/llegada", status_code=201)
def recibir(rid: UUID, p: Perfil):
    with base.tx() as c:
        q = referencia(c, p, rid)
        if c.execute("SELECT 1 FROM jornada WHERE reserva_id = %s", (rid,)).fetchone():
            return {"estado": "en_curso"}  # una sola recepción por reserva
    if q["cancelada"]:
        raise Regla("Solo se recibe una mascota con reserva confirmada.")
    preguntar("agenda", f"/interno/reservas/{rid}/llegada", "POST")  # `agenda` decide; repetirlo no hace daño
    with base.tx() as c:
        if c.execute("INSERT INTO jornada (reserva_id, recibida_por_ref, recibida_por) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING RETURNING 1", (rid, p["cuenta"], p["nombre"])).fetchone():
            c.execute(f"INSERT INTO reporte (reserva_id, cuidador_id, fecha_local) VALUES (%s, %s, (now() AT TIME ZONE '{ZONA}')::date)", (rid, p["cuenta"]))
            emitir(c, "JornadaIniciada", rid, {"sede_id": q["sede_id"]})
    return {"estado": "en_curso"}


class Actividad(BaseModel):
    tipo: Literal["Alimentación", "Paseo", "Descanso", "Juego", "Aseo", "Observación"]
    hora: time | None = None
    detalle: Opcional = ""


@app.post("/jornadas/{rid}/actividades", status_code=201)
def registrar(rid: UUID, d: Actividad, p: Perfil):
    with base.tx() as c:
        j = abierta(c, p, rid)
        if j["entregada_en"]:
            raise Regla("La jornada no está en curso.")
        ahora = datetime.now(ZoneInfo(ZONA))
        en = datetime.combine(j["fecha_local"], d.hora.replace(tzinfo=None), ahora.tzinfo) if d.hora else ahora
        # El campo de hora no trae segundos: se compara por minuto.
        if en + timedelta(minutes=1) <= j["recibida_en"] or en > ahora:
            raise Regla("La hora debe estar entre la llegada y este momento.", 422)
        f = c.execute("INSERT INTO actividad (reporte_id, tipo, detalle, ocurrida_en, autor_ref, autor) VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
                      (j["reporte_id"], d.tipo, d.detalle, en, p["cuenta"], p["nombre"])).fetchone()
        emitir(c, "ActividadRegistrada", rid, {"tipo": d.tipo})
    return f


class Resumen(BaseModel):
    resumen: Opcional


@app.put("/jornadas/{rid}/resumen")
def guardar_resumen(rid: UUID, d: Resumen, p: Perfil):
    with base.tx() as c:
        j = borrador(c, p, rid)
        c.execute("UPDATE reporte SET resumen = %s WHERE id = %s", (d.resumen, j["reporte_id"]))
    return {"resumen": d.resumen}


# ---------------- Fotos ----------------
def limpiar(cuerpo: bytes) -> bytes:
    """Abre la foto de verdad y la vuelve a escribir: comprueba que es una imagen y quita la ubicación."""
    try:
        with Image.open(io.BytesIO(cuerpo), formats=("JPEG", "PNG", "WEBP")) as img:
            img = ImageOps.exif_transpose(img).convert("RGB")
            img.thumbnail((1600, 1600))
            salida = io.BytesIO()
            img.save(salida, "JPEG", quality=85)
            return salida.getvalue()
    except Exception:  # noqa: BLE001 - Pillow lanza errores distintos según el daño
        raise Regla("No se pudo abrir la foto. Usa JPG, PNG o WebP.", 422) from None


def guardar_foto(rid: UUID, p: dict, cuerpo: bytes) -> dict:
    with base.tx() as c:
        borrador(c, p, rid)  # se revisa el permiso antes de gastar tiempo en la imagen
    foto = limpiar(cuerpo)
    nombre = f"{uuid4()}.jpg"
    (FOTOS / nombre).write_bytes(foto)
    try:
        with base.tx() as c:
            j = borrador(c, p, rid)
            if c.execute("SELECT count(*) AS n FROM foto WHERE reporte_id = %s", (j["reporte_id"],)).fetchone()["n"] >= FOTOS_POR_REPORTE:
                raise Regla(f"Cada reporte admite {FOTOS_POR_REPORTE} fotos.")
            return c.execute("INSERT INTO foto (reporte_id, clave_objeto, tipo_mime, bytes, verificada_en) VALUES (%s, %s, 'image/jpeg', %s, now()) RETURNING id",
                             (j["reporte_id"], nombre, len(foto))).fetchone()
    except Exception:
        (FOTOS / nombre).unlink(missing_ok=True)
        raise


@app.post("/jornadas/{rid}/fotos", status_code=201)
async def agregar_foto(rid: UUID, request: Request, p: Perfil):
    if request.headers.get("content-type") not in ("image/jpeg", "image/png", "image/webp"):
        raise Regla("Usa una foto JPG, PNG o WebP.", 415)
    cuerpo = bytearray()
    async for parte in request.stream():
        cuerpo += parte
        if len(cuerpo) > FOTO_MAX:
            raise Regla("La foto pesa más de 10 MB.", 413)
    return await run_in_threadpool(guardar_foto, rid, p, bytes(cuerpo))


@app.delete("/jornadas/{rid}/fotos/{fid}", status_code=204)
def quitar_foto(rid: UUID, fid: UUID, p: Perfil):
    with base.tx() as c:
        j = borrador(c, p, rid)
        f = c.execute("DELETE FROM foto WHERE id = %s AND reporte_id = %s RETURNING clave_objeto", (fid, j["reporte_id"])).fetchone()
    if f:
        (FOTOS / f["clave_objeto"]).unlink(missing_ok=True)


# ---------------- Reporte y salida ----------------
@app.post("/jornadas/{rid}/publicacion", status_code=201)
def publicar(rid: UUID, p: Perfil):
    with base.tx() as c:
        j = abierta(c, p, rid)
        if not j["publicado_en"]:  # repetir no crea otro reporte
            fotos = c.execute("SELECT count(*) AS n FROM foto WHERE reporte_id = %s AND verificada_en IS NOT NULL", (j["reporte_id"],)).fetchone()["n"]
            falta = [x for x in (not j["resumen"] and "el resumen", not fotos and "una foto verificada") if x]
            if falta:
                raise Regla(f"El reporte sigue en borrador. Falta {' y '.join(falta)}.")
            c.execute("UPDATE reporte SET publicado_en = now(), avisado_en = now() WHERE id = %s", (j["reporte_id"],))
            emitir(c, "ReportePublicado", rid, {"reporte_id": j["reporte_id"]})
    return {"estado": "publicado"}


class Correccion(BaseModel):
    resumen: Texto
    motivo: Texto


@app.post("/jornadas/{rid}/correcciones", status_code=201)
def corregir(rid: UUID, d: Correccion, p: Perfil):
    with base.tx() as c:
        j = abierta(c, p, rid)
        if not j["publicado_en"]:
            raise Regla("Solo se corrige un reporte publicado.")
        if d.resumen == j["resumen"]:
            raise Regla("El resumen no tiene cambios.")
        c.execute("INSERT INTO reporte_version (reporte_id, numero_version, actor_ref, actor, motivo, resumen) "
                  "SELECT %(r)s, coalesce(max(numero_version), 0) + 1, %(a)s, %(n)s, %(m)s, %(v)s FROM reporte_version WHERE reporte_id = %(r)s",
                  {"r": j["reporte_id"], "a": p["cuenta"], "n": p["nombre"], "m": d.motivo, "v": j["resumen"]})
        c.execute("UPDATE reporte SET resumen = %s WHERE id = %s", (d.resumen, j["reporte_id"]))
        emitir(c, "ReporteRectificado", rid, {"motivo": d.motivo})
    return {"estado": "corregido"}


@app.post("/jornadas/{rid}/consulta", status_code=204)
def consultar(rid: UUID, p: Perfil):
    exige(p, "dueno")
    with base.tx() as c:
        if not c.execute("UPDATE reporte r SET consultado_en = coalesce(consultado_en, now()) FROM reserva_ref q WHERE q.reserva_id = r.reserva_id AND r.reserva_id = %s AND q.dueno_id = %s "
                         "AND r.publicado_en IS NOT NULL RETURNING 1", (rid, p["cuenta"])).fetchone():
            raise Regla(AJENO, 404)


class Salida(BaseModel):
    entregada_a: Texto


@app.post("/jornadas/{rid}/salida", status_code=201)
def entregar(rid: UUID, d: Salida, p: Perfil):
    with base.tx() as c:
        j = abierta(c, p, rid)
        if not j["entregada_en"]:
            f = c.execute("UPDATE jornada SET entregada_en = now(), entregada_por_ref = %s, entregada_por = %s, entregada_a = %s WHERE reserva_id = %s RETURNING entregada_en",
                          (p["cuenta"], p["nombre"], d.entregada_a, rid)).fetchone()
            emitir(c, "JornadaCerrada", rid, {"entregada_en": f["entregada_en"], "sin_reporte": not j["publicado_en"]})
    return {"estado": "completada"}


logging.getLogger("PIL").setLevel(logging.WARNING)
