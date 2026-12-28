"""agenda: oferta, cupos y reservas (módulo RES). Tiene la última palabra sobre cada cupo."""
from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

import psycopg
from fastapi import Depends
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from comun import DEMO, ZONA, Perfil, Regla, Texto, crear_app, emitir, exige, exige_sede, preguntar, solo_servicios

RETENCION_MIN = 15
COMISION_PB = 1500  # 15 % en puntos base

# Ocupa cupo lo pagado y lo retenido que no ha vencido, aunque nadie lo haya cerrado todavía.
# clock_timestamp y no now(): quien esperó un bloqueo debe mirar la hora actual, no la de cuando empezó.
OCUPA = "(r.estado IN ('confirmada', 'en_curso', 'completada') OR (r.estado = 'retenida' AND r.retencion_vence_en > clock_timestamp()))"
USADOS = f"(SELECT coalesce(sum(x.unidades), 0)::int FROM reserva_franja x JOIN reserva r ON r.id = x.reserva_id WHERE x.franja_id = f.id AND {OCUPA})"


# ---------------- Cambios de estado ----------------
def anotar(c, rid, estado: str, evento: str | None, actor=None, motivo: str | None = None, **datos) -> None:
    c.execute("INSERT INTO historial_reserva (reserva_id, actor_id, estado, motivo) VALUES (%s, %s, %s, %s)", (rid, actor, estado, motivo))
    if evento:
        f = c.execute("SELECT q.sede_id, r.dueno_id, k.cotizacion_snapshot->'mascota' AS mascota FROM reserva r JOIN recurso q ON q.id = r.recurso_id "
                      "JOIN condiciones_reserva k ON k.reserva_id = r.id WHERE r.id = %s", (rid,)).fetchone()
        emitir(c, evento, rid, {**f, **datos})


def bloquear(c, rid) -> dict:
    """La fila de la reserva es el punto de encuentro entre pagar, vencer, cancelar y llegar."""
    r = c.execute("SELECT r.*, r.retencion_vence_en > clock_timestamp() AS vigente, q.sede_id FROM reserva r JOIN recurso q ON q.id = r.recurso_id "
                  "WHERE r.id = %s FOR UPDATE OF r", (rid,)).fetchone()
    if not r:
        raise Regla("No encontramos esa reserva en tu cuenta.", 404)
    return r


def vencer() -> int:
    with base.tx() as c:
        filas = c.execute("SELECT id FROM reserva WHERE estado = 'retenida' AND retencion_vence_en <= now() ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED").fetchall()
        for f in filas:
            c.execute("UPDATE reserva SET estado = 'vencida' WHERE id = %s", (f["id"],))
            anotar(c, f["id"], "vencida", "RetencionVencida")
        return len(filas)


def jornada_cerrada(c, e: dict) -> None:
    r = bloquear(c, e["entidad_id"])
    if r["estado"] == "en_curso":
        c.execute("UPDATE reserva SET estado = 'completada', completada_en = %s WHERE id = %s", (e["datos"]["entregada_en"], r["id"]))
        anotar(c, r["id"], "completada", "ReservaCompletada")


app, base = crear_app("agenda", __file__, maneja={"JornadaCerrada": jornada_cerrada}, tareas={"vencer": (5, vencer)})


# ---------------- Oferta ----------------
VER_FRANJA = f"""SELECT f.id, q.sede_id, q.nombre AS recurso, to_char(lower(f.periodo) AT TIME ZONE '{ZONA}', 'YYYY-MM-DD') AS fecha,
  to_char(lower(f.periodo) AT TIME ZONE '{ZONA}', 'HH24:MI') AS inicio, to_char(upper(f.periodo) AT TIME ZONE '{ZONA}', 'HH24:MI') AS fin,
  f.capacidad, {USADOS} AS ocupados FROM franja f JOIN recurso q ON q.id = f.recurso_id"""
VER_SERVICIO = """SELECT v.id, q.sede_id, q.nombre AS recurso, v.nombre, v.especies, v.precio_menor AS precio, p.condiciones->>'texto' AS condiciones
  FROM servicio v JOIN recurso q ON q.id = v.recurso_id
  JOIN LATERAL (SELECT condiciones FROM politica_version WHERE servicio_id = v.id ORDER BY version DESC LIMIT 1) p ON true WHERE v.activo"""


@app.get("/oferta")
def oferta(_p: Perfil):
    """Franjas desde hoy con sus cupos usados. No dice quién los usa."""
    with base.tx() as c:
        return {"franjas": c.execute(f"{VER_FRANJA} WHERE upper(f.periodo) > now() - interval '7 days' ORDER BY lower(f.periodo) LIMIT 500").fetchall(),
                "servicios": c.execute(f"{VER_SERVICIO} ORDER BY v.nombre").fetchall()}


@app.get("/sin-cupo")
def sin_cupo(p: Perfil):
    exige(p, "operaciones")
    with base.tx() as c:
        return c.execute("SELECT entidad_id AS franja_id, datos->>'sede_id' AS sede_id, ocurrido_en AS en FROM evento_salida WHERE tipo = 'SolicitudSinCupo' ORDER BY ocurrido_en DESC LIMIT 100").fetchall()


def recurso(c, sede_id, nombre: str):
    return c.execute("INSERT INTO recurso (sede_id, nombre) VALUES (%s, %s) ON CONFLICT (sede_id, nombre) DO UPDATE SET nombre = excluded.nombre RETURNING id", (sede_id, nombre)).fetchone()["id"]


class Franja(BaseModel):
    sede_id: UUID
    recurso: Texto
    fecha: date
    inicio: time
    fin: time
    capacidad: Annotated[int, Field(ge=0, le=500)]


@app.post("/franjas", status_code=201)
def publicar_franja(d: Franja, p: Perfil):
    exige_sede(p, d.sede_id, "sede")
    ini, fin = (datetime.combine(d.fecha, h.replace(tzinfo=None), ZoneInfo(ZONA)) for h in (d.inicio, d.fin))
    if fin <= ini:
        raise Regla("La hora de salida debe ser posterior a la de entrada.", 422)
    if fin <= datetime.now(ini.tzinfo):
        raise Regla("Esa franja ya pasó.", 422)
    try:
        with base.tx() as c:
            f = c.execute("INSERT INTO franja (recurso_id, periodo, capacidad) VALUES (%s, tstzrange(%s, %s), %s) RETURNING id",
                          (recurso(c, d.sede_id, d.recurso), ini, fin, d.capacidad)).fetchone()
            emitir(c, "FranjaPublicada", f["id"], {"capacidad": d.capacidad})
    except psycopg.errors.ExclusionViolation:
        raise Regla("Se cruza con otra franja publicada para el mismo espacio.") from None
    return f


class Capacidad(BaseModel):
    capacidad: Annotated[int, Field(ge=0, le=500)]


@app.put("/franjas/{fid}")
def cambiar_cupos(fid: UUID, d: Capacidad, p: Perfil):
    with base.tx() as c:
        c.execute("SELECT 1 FROM franja WHERE id = %s FOR UPDATE", (fid,))  # nadie reserva mientras se cuenta
        f = c.execute(f"{VER_FRANJA} WHERE f.id = %s", (fid,)).fetchone()
        if not f:
            raise Regla("No se encontró la franja.", 404)
        exige_sede(p, f["sede_id"], "sede")
        if d.capacidad < f["ocupados"]:
            raise Regla(f"Ya hay {f['ocupados']} cupos comprometidos. No puedes bajar de ese número.")
        c.execute("UPDATE franja SET capacidad = %s WHERE id = %s", (d.capacidad, fid))
        emitir(c, "CapacidadCambiada", fid, {"capacidad": d.capacidad})
    return {"capacidad": d.capacidad}


class Servicio(BaseModel):
    sede_id: UUID
    recurso: Texto
    nombre: Texto
    especies: Annotated[list[Literal["perro", "gato"]], Field(min_length=1, max_length=2)]
    precio: Annotated[int, Field(gt=0, le=100_000_00)]
    condiciones: Texto


def _servicio(d: Servicio, p: dict, vid: UUID | None) -> dict:
    exige_sede(p, d.sede_id, "sede")
    with base.tx() as c:
        q = recurso(c, d.sede_id, d.recurso)
        if vid:
            v = c.execute("SELECT v.recurso_id, q.sede_id FROM servicio v JOIN recurso q ON q.id = v.recurso_id WHERE v.id = %s FOR UPDATE OF v", (vid,)).fetchone()
            if not v or v["sede_id"] != d.sede_id:
                raise Regla("No se encontró el servicio.", 404)
            if v["recurso_id"] != q:  # las reservas ya hechas apuntan al espacio original
                raise Regla("El espacio de un servicio no se cambia. Agrega un servicio nuevo para ese espacio.")
            c.execute("UPDATE servicio SET nombre = %s, especies = %s, precio_menor = %s WHERE id = %s", (d.nombre, d.especies, d.precio, vid))
        else:
            vid = c.execute("INSERT INTO servicio (recurso_id, nombre, especies, precio_menor) VALUES (%s, %s, %s, %s) RETURNING id", (q, d.nombre, d.especies, d.precio)).fetchone()["id"]
        # Solo un texto distinto crea una versión nueva; las reservas hechas conservan la suya.
        c.execute("""INSERT INTO politica_version (servicio_id, version, condiciones)
          SELECT %(v)s, coalesce(max(version), 0) + 1, %(t)s FROM politica_version WHERE servicio_id = %(v)s
          HAVING (array_agg(condiciones ORDER BY version DESC))[1] IS DISTINCT FROM %(t)s""", {"v": vid, "t": Jsonb({"texto": d.condiciones})})
        emitir(c, "PrecioPublicado", vid, {"precio": d.precio})
    return {"id": vid}


@app.post("/servicios", status_code=201)
def crear_servicio(d: Servicio, p: Perfil):
    return _servicio(d, p, None)


@app.put("/servicios/{vid}")
def cambiar_servicio(vid: UUID, d: Servicio, p: Perfil):
    return _servicio(d, p, vid)


# ---------------- Reservas ----------------
VER_RESERVA = f"""SELECT r.id, 'HD-' || upper(left(r.id::text, 6)) AS codigo, r.dueno_id, r.mascota_id, q.sede_id, x.franja_id, r.servicio_id, r.importe_menor AS precio,
  r.comision_puntos_base, r.creada_en, r.retencion_vence_en AS vence_en, r.completada_en,
  CASE WHEN r.estado = 'retenida' AND r.retencion_vence_en <= now() THEN 'vencida' ELSE r.estado END AS estado, k.cotizacion_snapshot AS cotizacion,
  to_char(lower(f.periodo) AT TIME ZONE '{ZONA}', 'YYYY-MM-DD') AS fecha, to_char(lower(f.periodo) AT TIME ZONE '{ZONA}', 'HH24:MI') AS inicio,
  to_char(upper(f.periodo) AT TIME ZONE '{ZONA}', 'HH24:MI') AS fin, q.nombre AS recurso, f.capacidad,
  CASE WHEN n.reserva_id IS NOT NULL THEN json_build_object('motivo', n.motivo, 'en', n.recibida_en, 'estado', coalesce(n.resultado, 'pendiente'), 'respuesta', n.respuesta) END AS cancelacion,
  (SELECT json_agg(json_build_object('id', h.id, 'estado', h.estado, 'en', h.ocurrido_en) ORDER BY h.id) FROM historial_reserva h WHERE h.reserva_id = r.id) AS historial
  FROM reserva r JOIN recurso q ON q.id = r.recurso_id JOIN reserva_franja x ON x.reserva_id = r.id JOIN franja f ON f.id = x.franja_id
  JOIN condiciones_reserva k ON k.reserva_id = r.id LEFT JOIN cancelacion n ON n.reserva_id = r.id"""


def visibles(p: dict) -> tuple[str, tuple]:
    if p["rol"] == "dueno":
        return "r.dueno_id = %s", (p["cuenta"],)
    if p["rol"] in ("cuidador", "sede"):
        return "q.sede_id = ANY(%s::uuid[])", (p["sedes"],)
    exige(p, "operaciones", "atencion")
    return "true", ()


@app.get("/reservas")
def reservas(p: Perfil):
    donde, x = visibles(p)
    with base.tx() as c:
        return c.execute(f"{VER_RESERVA} WHERE {donde} ORDER BY r.creada_en DESC LIMIT 200", x).fetchall()


def una(c, p: dict, rid) -> dict:
    donde, x = visibles(p)
    # Misma respuesta si no existe o es ajena: no revela datos.
    r = c.execute(f"{VER_RESERVA} WHERE r.id = %s AND {donde}", (rid, *x)).fetchone()
    if not r:
        raise Regla("No encontramos esa reserva en tu cuenta.", 404)
    return r


class Solicitud(BaseModel):
    clave: UUID
    mascota_id: UUID
    franja_id: UUID
    servicio_id: UUID
    precio_visto: int


@app.post("/reservas", status_code=201)
def reservar(d: Solicitud, p: Perfil):
    exige(p, "dueno")
    with base.tx() as c:
        previa = c.execute("SELECT id FROM reserva WHERE dueno_id = %s AND clave_solicitud = %s", (p["cuenta"], d.clave)).fetchone()
        if previa:
            return una(c, p, previa["id"])  # repetir la solicitud no descuenta otro cupo
    # Lo que se pregunta a otro servicio va antes de bloquear nada.
    m = preguntar("red", f"/interno/mascotas/{d.mascota_id}")
    if m["dueno_id"] != p["cuenta"]:
        raise Regla("No se encontró la mascota.", 404)
    sedes = preguntar("red", "/interno/sedes")
    try:
        with base.tx() as c:
            # Dos solicitudes para la misma mascota se atienden una tras otra.
            c.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (str(d.mascota_id),))
            c.execute("SELECT 1 FROM franja WHERE id = %s FOR UPDATE", (d.franja_id,))
            f = c.execute(f"{VER_FRANJA} WHERE f.id = %s AND upper(f.periodo) > now()", (d.franja_id,)).fetchone()
            v = c.execute(f"{VER_SERVICIO} AND v.id = %s FOR SHARE OF v", (d.servicio_id,)).fetchone()
            if not f or not v or (v["sede_id"], v["recurso"]) != (f["sede_id"], f["recurso"]) or m["especie"] not in v["especies"] or not sedes.get(str(f["sede_id"]), {}).get("activa"):
                raise Regla("Esta opción ya no está disponible para tu mascota.")
            if v["precio"] != d.precio_visto:
                raise Regla("El precio cambió. Revisa la cotización nueva antes de continuar.")
            previa = c.execute("SELECT id FROM reserva WHERE dueno_id = %s AND clave_solicitud = %s", (p["cuenta"], d.clave)).fetchone()
            if previa:
                return una(c, p, previa["id"])
            if c.execute(f"""SELECT 1 FROM reserva r JOIN reserva_franja x ON x.reserva_id = r.id JOIN franja f ON f.id = x.franja_id WHERE r.mascota_id = %s AND r.estado <> 'completada' AND {OCUPA}
                  AND (lower(f.periodo) AT TIME ZONE '{ZONA}')::date = %s""", (d.mascota_id, f["fecha"])).fetchone():
                raise Regla(f"{m['nombre']} ya tiene una reserva para ese día.")
            if f["ocupados"] >= f["capacidad"]:
                emitir(c, "SolicitudSinCupo", d.franja_id, {"sede_id": f["sede_id"]})  # se registra la demanda (CU-RES-T2)
                return {"sin_cupo": True}
            politica = c.execute("SELECT id FROM politica_version WHERE servicio_id = %s ORDER BY version DESC LIMIT 1", (d.servicio_id,)).fetchone()
            r = c.execute("INSERT INTO reserva (recurso_id, servicio_id, dueno_id, mascota_id, clave_solicitud, estado, importe_menor, moneda, comision_puntos_base, retencion_vence_en) "
                          "SELECT recurso_id, id, %s, %s, %s, 'retenida', precio_menor, moneda, %s, clock_timestamp() + make_interval(mins => %s) FROM servicio WHERE id = %s RETURNING id, recurso_id",
                          (p["cuenta"], d.mascota_id, d.clave, COMISION_PB, RETENCION_MIN, d.servicio_id)).fetchone()
            c.execute("INSERT INTO reserva_franja (recurso_id, reserva_id, franja_id) VALUES (%s, %s, %s)", (r["recurso_id"], r["id"], d.franja_id))
            c.execute("INSERT INTO condiciones_reserva (reserva_id, servicio_id, politica_id, cotizacion_snapshot) VALUES (%s, %s, %s, %s)",
                      (r["id"], d.servicio_id, politica["id"], Jsonb({"mascota": {k: m[k] for k in ("id", "nombre", "especie", "color")}, "dueno_nombre": p["nombre"], "indicaciones": m["indicaciones"],
                                                                     "sede_nombre": sedes[str(f["sede_id"])]["nombre"], "servicio": v["nombre"], "condiciones": v["condiciones"]})))
            anotar(c, r["id"], "retenida", "CupoRetenido", p["cuenta"])
            return una(c, p, r["id"])
    except psycopg.errors.UniqueViolation:
        raise Regla("Esa solicitud ya se usó para otra reserva. Vuelve a intentarlo.") from None


def aplicar_pago(rid) -> str:
    """Decide qué hace un pago con la reserva. Lo usará `cobros` cuando exista."""
    with base.tx() as c:
        r = bloquear(c, rid)
        if r["estado"] in ("confirmada", "en_curso", "completada"):
            return "confirmada"  # el mismo pago otra vez no cambia nada
        if r["estado"] != "retenida" or not r["vigente"]:
            return "pago_tardio"
        c.execute("UPDATE reserva SET estado = 'confirmada' WHERE id = %s", (rid,))
        anotar(c, rid, "confirmada", "ReservaConfirmada")
        return "confirmada"


if DEMO:
    @app.post("/demo/reservas/{rid}/pago")
    def pago_simulado(rid: UUID, p: Perfil):
        """No cobra nada: ocupa el lugar de `cobros` hasta la siguiente fase."""
        exige(p, "dueno")
        with base.tx() as c:
            r = una(c, p, rid)
        if not preguntar("red", "/interno/sedes").get(str(r["sede_id"]), {}).get("activa"):
            raise Regla("La guardería está en pausa. No se simuló el pago.")
        resultado = aplicar_pago(rid)
        if resultado != "confirmada":
            raise Regla("El tiempo para pagar terminó y el cupo se liberó. No se simuló el pago.")
        return {"resultado": resultado}


class Motivo(BaseModel):
    motivo: Texto


@app.post("/reservas/{rid}/cancelacion", status_code=201)
def pedir_cancelacion(rid: UUID, d: Motivo, p: Perfil):
    exige(p, "dueno", "atencion")
    with base.tx() as c:
        una(c, p, rid)
        r = bloquear(c, rid)
        if r["estado"] not in ("retenida", "confirmada"):
            raise Regla("Esta reserva ya no se puede cancelar.")
        if c.execute("SELECT 1 FROM cancelacion WHERE reserva_id = %s AND resuelta_en IS NULL", (rid,)).fetchone():
            raise Regla("Ya hay una solicitud de cancelación en revisión.")
        sin_pago = r["estado"] == "retenida"  # sin pago no hay nada que revisar
        c.execute("INSERT INTO cancelacion (reserva_id, solicitante_id, motivo, resuelta_en, resultado, respuesta) VALUES (%s, %s, %s, CASE WHEN %s THEN now() END, %s, %s) "
                  "ON CONFLICT (reserva_id) DO UPDATE SET solicitante_id = excluded.solicitante_id, motivo = excluded.motivo, recibida_en = now(), resuelta_en = excluded.resuelta_en, resultado = excluded.resultado, respuesta = excluded.respuesta",
                  (rid, p["cuenta"], d.motivo, sin_pago, "aprobada" if sin_pago else None, "Cancelada antes del pago." if sin_pago else ""))
        if sin_pago:
            c.execute("UPDATE reserva SET estado = 'cancelada' WHERE id = %s", (rid,))
        anotar(c, rid, "cancelada" if sin_pago else "cancelacion_pedida", "ReservaCancelada" if sin_pago else None, p["cuenta"], d.motivo)
        return una(c, p, rid)


class Respuesta(BaseModel):
    aprobar: bool
    respuesta: Texto


@app.put("/reservas/{rid}/cancelacion")
def resolver_cancelacion(rid: UUID, d: Respuesta, p: Perfil):
    exige(p, "atencion")
    with base.tx() as c:
        r = bloquear(c, rid)
        n = c.execute("SELECT resuelta_en FROM cancelacion WHERE reserva_id = %s", (rid,)).fetchone()
        if not n or n["resuelta_en"]:
            raise Regla("Esta cancelación ya fue resuelta.")
        if d.aprobar and r["estado"] != "confirmada":
            raise Regla("La jornada ya empezó, así que no se puede aprobar.")
        c.execute("UPDATE cancelacion SET resuelta_en = now(), resultado = %s, respuesta = %s WHERE reserva_id = %s", ("aprobada" if d.aprobar else "rechazada", d.respuesta, rid))
        if d.aprobar:
            c.execute("UPDATE reserva SET estado = 'cancelada' WHERE id = %s", (rid,))
        anotar(c, rid, "cancelada" if d.aprobar else "cancelacion_rechazada", "ReservaCancelada" if d.aprobar else None, p["cuenta"], d.respuesta)
        return una(c, p, rid)


# ---------------- Solo para otros servicios ----------------
@app.post("/interno/reservas/{rid}/llegada", dependencies=[Depends(solo_servicios)])
def llegada(rid: UUID):
    """La mascota llegó. Se decide aquí, con la fila bloqueada, para que no se cancele al mismo tiempo."""
    with base.tx() as c:
        r = bloquear(c, rid)
        if r["estado"] != "en_curso":  # repetir la llegada no falla
            if r["estado"] != "confirmada":
                raise Regla("Solo se recibe una mascota con reserva confirmada.")
            if c.execute("SELECT 1 FROM cancelacion WHERE reserva_id = %s AND resuelta_en IS NULL", (rid,)).fetchone():
                raise Regla("Hay una cancelación en revisión. Consulta con atención antes de recibirla.")
            f = c.execute(f"SELECT (lower(f.periodo) AT TIME ZONE '{ZONA}')::date = (now() AT TIME ZONE '{ZONA}')::date AS hoy FROM franja f JOIN reserva_franja x ON x.franja_id = f.id WHERE x.reserva_id = %s", (rid,)).fetchone()
            if not f["hoy"]:
                raise Regla("Esta reserva no es para hoy.")
            c.execute("UPDATE reserva SET estado = 'en_curso' WHERE id = %s", (rid,))
            anotar(c, rid, "en_curso", None)
        return {"estado": "en_curso"}
