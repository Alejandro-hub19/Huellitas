"""Prueban los servicios encendidos, entrando por la web como lo haría la página.

Cada prueba crea su propia sede o franja, así que se pueden repetir sin limpiar nada.
"""
import io
import json
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import psycopg
import pytest
import redis
from PIL import Image

WEB = "http://web/api"
ID = "00000000-0000-4000-8000-0000000000{}"
VALERIA, MARCO, DIEGO, LUCIA, CARMEN, OPERACIONES, ATENCION = (ID.format(f"0{n}") for n in range(1, 8))
RIO, JARDIN = ID.format("21"), ID.format("22")
HOY = (datetime.now(timezone.utc) - timedelta(hours=5)).date()


def entra(cuenta):
    c = httpx.Client(base_url=WEB, timeout=20)
    assert c.post("/red/demo/sesion", json={"cuenta": cuenta}).status_code == 200
    return c


def nuevo_dueno():
    c = httpx.Client(base_url=WEB, timeout=20)
    r = c.post("/red/cuentas", json={"nombre": "Prueba", "correo": f"{uuid.uuid4().hex}@prueba.test", "clave": uuid.uuid4().hex, "consentimiento": True})
    assert r.status_code == 201, r.text
    return c


def bien(r, codigo=None):
    assert r.is_success and (codigo is None or r.status_code == codigo), f"{r.status_code} {r.text}"
    return r.json() if r.content else None


def falla(r, codigo, texto=""):
    assert r.status_code == codigo and texto in r.json()["error"], f"{r.status_code} {r.text}"


def mascota(c, especie="perro"):
    return bien(c.post("/red/mascotas", json={"nombre": "Prueba", "especie": especie, "indicaciones": "Ninguna"}))["id"]


def oferta_nueva(cupos, dias=0, precio=1000):
    """Un espacio propio en Patitas del Río con su franja y su servicio."""
    carmen, esp, fecha = entra(CARMEN), f"Prueba {uuid.uuid4().hex[:8]}", str(HOY + timedelta(days=dias))
    f = bien(carmen.post("/agenda/franjas", json={"sede_id": RIO, "recurso": esp, "fecha": fecha, "inicio": "00:00", "fin": "23:59", "capacidad": cupos}), 201)
    v = bien(carmen.post("/agenda/servicios", json={"sede_id": RIO, "recurso": esp, "nombre": "Día", "especies": ["perro"], "precio": precio, "condiciones": "Ninguna"}), 201)
    return {"franja_id": f["id"], "servicio_id": v["id"], "precio_visto": precio, "recurso": esp, "fecha": fecha}


def pide(c, o, m, clave=None):
    return c.post("/agenda/reservas", json={**{k: o[k] for k in ("franja_id", "servicio_id", "precio_visto")}, "mascota_id": m, "clave": clave or str(uuid.uuid4())})


def espera(pregunta, segundos=15):
    fin = time.time() + segundos
    while time.time() < fin:
        r = pregunta()
        if r:
            return r
        time.sleep(0.1)
    pytest.fail("No llegó a tiempo")


def sql(servicio, consulta, *x):
    clave = Path(f"/claves/{servicio}").read_text()
    with psycopg.connect(host="base", dbname="huellitas", user=servicio, password=clave, options=f"-c search_path={servicio}") as c:
        r = c.execute(consulta, x)
        return r.fetchall() if r.description else r.rowcount


def pagada(o, dueno=None):
    c = dueno or nuevo_dueno()
    r = bien(pide(c, o, mascota(c)), 201)
    bien(c.post(f"/agenda/demo/reservas/{r['id']}/pago"))
    return c, r["id"]


def llega(cuidador, rid):
    return bien(espera(lambda: (r := cuidador.post(f"/cuidado/jornadas/{rid}/llegada")).status_code != 404 and r), 201)


def foto(**x):
    b = io.BytesIO()
    Image.new("RGB", (80, 60), "orange").save(b, "JPEG", **x)
    return b.getvalue()


def sube(c, rid, cuerpo=None, tipo="image/jpeg"):
    return c.post(f"/cuidado/jornadas/{rid}/fotos", content=foto() if cuerpo is None else cuerpo, headers={"content-type": tipo})


# ---------------- Último cupo ----------------
def test_ultimo_cupo_con_solicitudes_simultaneas():
    o = oferta_nueva(1)
    duenos = [nuevo_dueno() for _ in range(12)]
    ms = [mascota(c) for c in duenos]
    with ThreadPoolExecutor(12) as h:
        rs = [bien(r) for r in h.map(lambda x: pide(x[0], o, x[1]), zip(duenos, ms))]
    assert sum("id" in r for r in rs) == 1
    assert sum(r.get("sin_cupo", False) for r in rs) == 11
    assert sql("agenda", "SELECT count(*) FROM reserva_franja WHERE franja_id = %s", o["franja_id"]) == [(1,)]


def test_repetir_la_solicitud_no_gasta_otro_cupo():
    o, c, clave = oferta_nueva(5), nuevo_dueno(), str(uuid.uuid4())
    m = mascota(c)
    with ThreadPoolExecutor(6) as h:
        ids = {bien(r)["id"] for r in h.map(lambda _: pide(c, o, m, clave), range(6))}
    assert len(ids) == 1
    falla(pide(c, o, m), 409, "ya tiene una reserva")


def test_misma_mascota_en_dos_guarderias_a_la_vez():
    a, b, c = oferta_nueva(3), oferta_nueva(3), nuevo_dueno()
    m = mascota(c)
    with ThreadPoolExecutor(2) as h:
        rs = list(h.map(lambda o: pide(c, o, m).status_code, (a, b)))
    assert sorted(rs) == [201, 409]


def test_retencion_vencida_libera_y_el_pago_tardio_no_confirma():
    o, a, b = oferta_nueva(1), nuevo_dueno(), nuevo_dueno()
    r = bien(pide(a, o, mascota(a)))
    assert bien(pide(b, o, mascota(b))) == {"sin_cupo": True}
    sql("agenda", "UPDATE reserva SET retencion_vence_en = now() - interval '1 second' WHERE id = %s", r["id"])
    assert "id" in bien(pide(b, o, mascota(b)))
    falla(a.post(f"/agenda/demo/reservas/{r['id']}/pago"), 409, "terminó")
    espera(lambda: sql("agenda", "SELECT 1 FROM reserva WHERE id = %s AND estado = 'vencida'", r["id"]))


def test_pagar_dos_veces_confirma_una():
    c, rid = pagada(oferta_nueva(2))
    bien(c.post(f"/agenda/demo/reservas/{rid}/pago"))
    assert sql("agenda", "SELECT count(*) FROM evento_salida WHERE entidad_id = %s AND tipo = 'ReservaConfirmada'", rid) == [(1,)]


def test_precio_especie_y_mascota_ajena():
    o, c = oferta_nueva(2), nuevo_dueno()
    m = mascota(c)
    falla(pide(c, {**o, "precio_visto": 1}, m), 409, "precio cambió")
    falla(pide(c, o, mascota(c, "gato")), 409, "disponible")
    falla(pide(nuevo_dueno(), o, m), 404)


def test_cupos_cruces_y_limites():
    o, carmen = oferta_nueva(2), entra(CARMEN)
    pagada(o), pagada(o)
    falla(carmen.put(f"/agenda/franjas/{o['franja_id']}", json={"capacidad": 1}), 409, "comprometidos")
    base = {"sede_id": RIO, "recurso": o["recurso"], "fecha": o["fecha"], "inicio": "10:00", "fin": "23:50", "capacidad": 1}
    falla(carmen.post("/agenda/franjas", json=base), 409, "cruza")
    falla(carmen.post("/agenda/franjas", json={**base, "capacidad": -1}), 422)
    falla(carmen.post("/agenda/franjas", json={**base, "sede_id": JARDIN}), 403)


def test_la_reserva_conserva_lo_aceptado():
    o, carmen = oferta_nueva(2), entra(CARMEN)
    c, rid = pagada(o)
    bien(carmen.put(f"/agenda/servicios/{o['servicio_id']}", json={"sede_id": RIO, "recurso": o["recurso"], "nombre": "Día", "especies": ["perro"], "precio": 9900, "condiciones": "Otras"}))
    r = next(x for x in bien(c.get("/agenda/reservas")) if x["id"] == rid)
    assert (r["precio"], r["cotizacion"]["condiciones"]) == (1000, "Ninguna")


# ---------------- Cancelaciones y sedes ----------------
def test_cancelar_libera_una_vez():
    o, atencion = oferta_nueva(1), entra(ATENCION)
    c, rid = pagada(o)
    bien(c.post(f"/agenda/reservas/{rid}/cancelacion", json={"motivo": "Viaje"}), 201)
    falla(c.post(f"/agenda/reservas/{rid}/cancelacion", json={"motivo": "Viaje"}), 409, "en revisión")
    falla(c.put(f"/agenda/reservas/{rid}/cancelacion", json={"aprobar": True, "respuesta": "Sí"}), 403)
    bien(atencion.put(f"/agenda/reservas/{rid}/cancelacion", json={"aprobar": True, "respuesta": "Aprobada"}))
    falla(atencion.put(f"/agenda/reservas/{rid}/cancelacion", json={"aprobar": True, "respuesta": "Otra vez"}), 409, "resuelta")
    b = nuevo_dueno()
    assert "id" in bien(pide(b, o, mascota(b)))


def test_llegada_y_cancelacion_a_la_vez_nunca_ganan_las_dos():
    diego, atencion = entra(DIEGO), entra(ATENCION)
    for _ in range(4):
        c, rid = pagada(oferta_nueva(1))
        espera(lambda: sql("cuidado", "SELECT 1 FROM reserva_ref WHERE reserva_id = %s", rid))

        def cancela():
            r = c.post(f"/agenda/reservas/{rid}/cancelacion", json={"motivo": "Viaje"})
            return r.is_success and atencion.put(f"/agenda/reservas/{rid}/cancelacion", json={"aprobar": True, "respuesta": "Sí"}).is_success
        with ThreadPoolExecutor(2) as h:
            llegada, cancelada = h.submit(diego.post, f"/cuidado/jornadas/{rid}/llegada"), h.submit(cancela)
        assert llegada.result().is_success != cancelada.result()


def test_sede_nueva_y_pausada_no_reciben_reservas():
    ope, c = entra(OPERACIONES), nuevo_dueno()
    nombre = f"Prueba {uuid.uuid4().hex[:8]}"
    s = bien(ope.post("/red/sedes", json={"aliado": nombre, "nombre": nombre, "direccion": "x", "contacto": "x", "revisor": "x"}), 201)["id"]
    falla(ope.put(f"/red/sedes/{s}/estado", json={"estado": "pausada", "motivo": "x"}), 409, "en revisión")
    assert s not in [x["id"] for x in bien(c.get("/red/sedes"))]
    falla(c.put(f"/red/sedes/{s}/estado", json={"estado": "activa", "motivo": "x"}), 403)
    o = oferta_nueva(2)
    # Se pasa el espacio a la sede de prueba para no pausar la que usan las demás pruebas.
    sql("agenda", "UPDATE recurso SET sede_id = %s WHERE nombre = %s", s, o["recurso"])
    m = mascota(c)
    falla(pide(c, o, m), 409, "disponible")
    bien(ope.put(f"/red/sedes/{s}/estado", json={"estado": "activa", "motivo": "Visita"}))
    assert "id" in bien(pide(c, o, m))
    bien(ope.put(f"/red/sedes/{s}/estado", json={"estado": "pausada", "motivo": "Revisión"}))
    b = nuevo_dueno()
    falla(pide(b, o, mascota(b)), 409, "disponible")


# ---------------- Cuidado ----------------
def test_jornada_completa_y_reporte_privado():
    diego, lucia, marco = entra(DIEGO), entra(LUCIA), entra(MARCO)
    c, rid = pagada(oferta_nueva(1))
    j = f"/cuidado/jornadas/{rid}"
    ve = lambda quien: next((x for x in bien(quien.get("/cuidado/jornadas")) if x["reserva_id"] == rid), None)
    llega(diego, rid)
    bien(diego.post(f"{j}/llegada"), 201)  # repetir no crea otra jornada
    falla(c.post(f"/agenda/reservas/{rid}/cancelacion", json={"motivo": "Tarde"}), 409)
    falla(lucia.post(f"{j}/actividades", json={"tipo": "Paseo"}), 403)
    bien(diego.post(f"{j}/actividades", json={"tipo": "Paseo", "detalle": "Nota interna"}), 201)
    falla(diego.post(f"{j}/actividades", json={"tipo": "Paseo", "hora": "00:00"}), 422) if datetime.now(timezone.utc).hour != 5 else None
    falla(diego.post(f"{j}/publicacion"), 409, "resumen y una foto")
    bien(diego.put(f"{j}/resumen", json={"resumen": "Buen día"}))
    falla(sube(diego, rid, b"<html>no soy una foto</html>"), 422)
    falla(sube(diego, rid, b"x", "text/html"), 415)
    fid = bien(sube(diego, rid), 201)["id"]

    borrador = ve(c)  # antes de publicar: tipo y hora, sin notas ni fotos
    assert set(borrador["actividades"][0]) == {"id", "tipo", "en"} and not borrador["fotos"] and not borrador["resumen"]
    falla(c.get(f"/cuidado/fotos/{fid}"), 404)

    bien(diego.post(f"{j}/publicacion"), 201)
    publicado = ve(c)["publicado_en"]
    bien(diego.post(f"{j}/publicacion"), 201)
    assert ve(c)["publicado_en"] == publicado and ve(c)["resumen"] == "Buen día"
    assert c.get(f"/cuidado/fotos/{fid}").headers["content-type"] == "image/jpeg"
    for ajeno in (marco, lucia):
        assert ve(ajeno) is None
        falla(ajeno.get(f"/cuidado/fotos/{fid}"), 404)
    falla(marco.post(f"{j}/consulta"), 404)
    bien(c.post(f"{j}/consulta"), 204)
    assert ve(c)["consultado_en"]

    bien(diego.post(f"{j}/correcciones", json={"resumen": "Muy buen día", "motivo": "Faltaba un dato"}), 201)
    assert ve(c)["versiones"][0]["resumen"] == "Buen día"
    bien(diego.post(f"{j}/salida", json={"entregada_a": "Prueba"}), 201)
    falla(diego.post(f"{j}/actividades", json={"tipo": "Juego"}), 409, "no está en curso")
    espera(lambda: next(x for x in bien(c.get("/agenda/reservas")) if x["id"] == rid)["estado"] == "completada")


def test_la_foto_pierde_la_ubicacion():
    diego = entra(DIEGO)
    _, rid = pagada(oferta_nueva(1))
    llega(diego, rid)
    exif = Image.Exif()
    exif[0x8825] = {1: "S", 2: (1.0, 1.0, 1.0)}
    original = foto(exif=exif)
    assert Image.open(io.BytesIO(original)).getexif().get_ifd(0x8825)
    fid = bien(sube(diego, rid, original), 201)["id"]
    guardada = Image.open(io.BytesIO(diego.get(f"/cuidado/fotos/{fid}").content))
    assert not dict(guardada.getexif())


def test_no_se_recibe_antes_del_dia():
    diego = entra(DIEGO)
    _, rid = pagada(oferta_nueva(1, dias=3))
    falla(espera(lambda: (r := diego.post(f"/cuidado/jornadas/{rid}/llegada")).status_code != 404 and r), 409, "no es para hoy")


def test_retirar_a_un_cuidador_le_quita_el_acceso_enseguida():
    carmen, lucia = entra(CARMEN), entra(LUCIA)
    bien(carmen.post(f"/red/sedes/{RIO}/personal", json={"correo": "lucia@ejemplo.test"}), 201)
    try:
        _, rid = pagada(oferta_nueva(1))
        llega(lucia, rid)
    finally:
        bien(carmen.delete(f"/red/sedes/{RIO}/personal/{LUCIA}"), 204)
    falla(lucia.post(f"/cuidado/jornadas/{rid}/actividades", json={"tipo": "Paseo"}), 403, "asignación")


# ---------------- Eventos ----------------
def test_evento_repetido_y_atrasado_no_cambian_nada():
    cola = redis.Redis(host="cola", decode_responses=True)
    rid, sede, dueno = (str(uuid.uuid4()) for _ in range(3))
    def evento(tipo, hora):
        return {"id": str(uuid.uuid4()), "entidad_id": rid, "tipo": tipo, "ocurrido_en": f"2026-01-01T{hora}:00:00+00:00", "datos": {"sede_id": sede, "dueno_id": dueno, "mascota": {}}}
    cancela, confirma, marca = evento("ReservaCancelada", "12"), evento("ReservaConfirmada", "10"), evento("ReservaConfirmada", "09")
    marca["entidad_id"] = str(uuid.uuid4())
    for e in (cancela, cancela, confirma, marca):
        cola.xadd("eventos", {"evento": json.dumps(e)})
    espera(lambda: sql("cuidado", "SELECT 1 FROM reserva_ref WHERE reserva_id = %s", marca["entidad_id"]))
    assert sql("cuidado", "SELECT cancelada FROM reserva_ref WHERE reserva_id = %s", rid) == [(True,)]
    assert sql("cuidado", "SELECT count(*) FROM evento_procesado WHERE id = %s", cancela["id"]) == [(1,)]


# ---------------- Seguridad ----------------
def test_cada_servicio_solo_entra_a_su_esquema():
    for yo in ("red", "agenda", "cuidado"):
        for otro, tabla in (("red", "cuenta"), ("agenda", "reserva"), ("cuidado", "reporte")):
            if yo != otro:
                with pytest.raises(psycopg.errors.InsufficientPrivilege):
                    sql(yo, f"SELECT * FROM {otro}.{tabla}")


def test_sesion_falsa_y_rutas_internas():
    falla(httpx.get(f"{WEB}/agenda/reservas"), 401)
    buena = entra(VALERIA).cookies["huellitas"]
    cuerpo, sello = buena.split(".")
    for mala in (f"{cuerpo}x.{sello}", f"{cuerpo}.", "a.b", ".", sello):
        falla(httpx.get(f"{WEB}/agenda/reservas", headers={"cookie": f"huellitas={mala}"}), 401)
    assert httpx.get(f"{WEB}/red/interno/sedes").status_code == 404
    assert httpx.get(f"{WEB}/red/%69nterno/sedes").status_code == 404
    assert httpx.get(f"{WEB}/red//interno/sedes").status_code == 404
    assert httpx.get("http://red:8000/interno/sedes").status_code == 404
    falla(httpx.get("http://red:8000/interno/sedes", headers={"x-servicio": buena}), 404)  # una sesión no sirve como servicio


def test_clave_y_bloqueo_por_intentos():
    correo, clave = f"{uuid.uuid4().hex}@prueba.test", uuid.uuid4().hex
    datos = {"nombre": "P", "correo": correo, "clave": clave, "consentimiento": True}
    with httpx.Client(base_url=WEB, timeout=20) as c:
        falla(c.post("/red/cuentas", json={**datos, "consentimiento": False}), 422, "privacidad")
        assert "HttpOnly" in c.post("/red/cuentas", json=datos).headers["set-cookie"]
        falla(c.post("/red/cuentas", json={**datos, "correo": correo.upper()}), 409)
        bien(c.post("/red/sesion", json={"correo": correo, "clave": clave}))
        for _ in range(5):
            falla(c.post("/red/sesion", json={"correo": correo, "clave": "equivocada"}), 401, "no coinciden")
        falla(c.post("/red/sesion", json={"correo": correo, "clave": clave}), 429)
        falla(c.post("/red/sesion", json={"correo": "nadie@prueba.test", "clave": "equivocada"}), 401, "no coinciden")
        falla(c.post("/red/demo/sesion", json={"cuenta": bien(c.get("/red/sesion"))["cuenta"]}), 403)


def test_mascota_y_reserva_ajenas():
    o = oferta_nueva(1)
    c, rid = pagada(o)
    m, otro = mascota(c), nuevo_dueno()
    falla(otro.put(f"/red/mascotas/{m}", json={"nombre": "x", "especie": "gato"}), 404)
    falla(otro.post(f"/agenda/demo/reservas/{rid}/pago"), 404)
    falla(otro.post(f"/agenda/reservas/{rid}/cancelacion", json={"motivo": "x"}), 404)
    assert bien(otro.get("/agenda/reservas")) == []
