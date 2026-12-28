// Ejecutar desde la raíz: node --test web/pruebas/servicios.test.js
// La página frente a servicios simulados: qué muestra y qué pide.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Servicios = require("../huellitas/servicios.js");
const D = { ...require("../huellitas/dominio.js") };

const P = { cuenta: "ana", nombre: "Ana", rol: "dueno", sedes: [] };
const franja = (id, sede_id) => ({ id, sede_id, recurso: "Patio", fecha: D.hoy({}), inicio: "00:00", fin: "23:59", capacidad: 3, ocupados: 2 });
const servicio = (id, sede_id) => ({ id, sede_id, recurso: "Patio", nombre: "Día", especies: ["perro"], precio: 1000, condiciones: "x" });
const reserva = {
  id: "r1", codigo: "HD-1", dueno_id: "ana", mascota_id: "m1", sede_id: "vieja", franja_id: "f0", servicio_id: "v0", precio: 900, estado: "en_curso", creada_en: "2026-12-01T10:00:00Z", vence_en: null, completada_en: null, cancelacion: null,
  cotizacion: { mascota: { id: "m1", nombre: "Canela", especie: "perro", color: "#c98a4b" }, dueno_nombre: "Ana", sede_nombre: "Casa Vieja", servicio: "Día", condiciones: "x", indicaciones: "y" }, fecha: "2026-12-01", inicio: "08:00", fin: "18:00", recurso: "Patio", capacidad: 3, historial: [{ id: 1, estado: "retenida", en: "2026-12-01T10:00:00Z" }],
};

function falsa(respuestas) {
  const pedidos = [];
  const ir = async (ruta, { method, body }) => {
    pedidos.push(`${method} ${ruta}`);
    const x = respuestas[`${method} ${ruta}`] ?? [];
    const [estado, d] = typeof x === "number" ? [x, { error: `falla ${x}` }] : [200, x];
    if (estado === 0) throw new TypeError("sin red");
    return { ok: estado < 400, status: estado, json: async () => d, headers: new Headers({ date: new Date().toUTCString() }), body };
  };
  return { ir, pedidos };
}
const base = { "GET api/red/sesion": P, "GET api/red/sedes": [{ id: "s1", nombre: "Uno", estado: "activa" }], "GET api/agenda/oferta": { franjas: [franja("f1", "s1"), franja("f2", "pausada")], servicios: [servicio("v1", "s1"), servicio("v2", "pausada")] }, "GET api/agenda/reservas": [reserva] };

test("una sede en pausa no rompe la búsqueda y los cupos vienen contados", async () => {
  const x = Servicios.conectar(falsa(base)); await x.iniciar();
  const os = D.ofertas(x.estado(), D.hoy({}), "perro");
  assert.deepEqual(os.map((o) => [o.franja.id, o.libres]), [["f1", 1]]);
});

test("una reserva antigua se muestra aunque su sede y su franja ya no estén en la oferta", async () => {
  const x = Servicios.conectar(falsa(base)); await x.iniciar();
  const s = x.estado(); const r = s.reservas[0];
  assert.equal(s.sedes.find((y) => y.id === r.sedeId).nombre, "Casa Vieja");
  assert.equal(s.franjas.find((y) => y.id === r.franjaId).fecha, "2026-12-01");
  assert.equal(s.mascotas.find((y) => y.id === r.mascotaId).nombre, "Canela");
});

test("si cae un servicio se conserva lo último que se supo y se avisa cuál", async () => {
  const datos = { ...base }; const x = Servicios.conectar(falsa(datos)); await x.iniciar();
  datos["GET api/agenda/reservas"] = 503; datos["GET api/agenda/oferta"] = 0;
  await x.traer();
  assert.deepEqual(x.caidos, ["agenda"]);
  assert.equal(x.estado().reservas.length, 1);
});

test("los pasos van en orden, se detienen en el primer error y vuelve a leer", async () => {
  const f = falsa({ ...base, "PUT api/red/mascotas/a": 409 }); const x = Servicios.conectar(f); await x.iniciar(); f.pedidos.length = 0;
  await assert.rejects(x.hacer((s) => { x.reglas.guardarMascota(s, null, { id: "a" }); x.reglas.guardarMascota(s, null, { id: "b" }); }), /falla 409/);
  assert.equal(f.pedidos[0], "PUT api/red/mascotas/a");
  assert.ok(!f.pedidos.includes("PUT api/red/mascotas/b") && f.pedidos.includes("GET api/red/mascotas"));
});

test("una sesión vencida regresa a la entrada", async () => {
  const datos = { ...base }; const x = Servicios.conectar(falsa(datos)); await x.iniciar();
  datos["GET api/red/sedes"] = 401; await x.traer();
  assert.equal(x.cuenta, undefined);
  assert.equal(x.estado().reservas.length, 0);
});

test("la lectura automática no tapa lo que se acaba de guardar", async () => {
  const datos = { ...base, "GET api/red/mascotas": [], "PUT api/red/mascotas/a": {} }; const f = falsa(datos);
  const x = Servicios.conectar({ ir: async (...p) => { const r = await f.ir(...p); await new Promise((ok) => setTimeout(ok, 20)); return r; } }); await x.iniciar();
  const guardado = x.hacer((s) => { x.reglas.guardarMascota(s, null, { id: "a" }); datos["GET api/red/mascotas"] = [{ id: "a", nombre: "Nueva", dueno_id: "ana" }]; });
  const repaso = setInterval(x.repasar, 5);
  await guardado; clearInterval(repaso);
  assert.ok(x.estado().mascotas.some((m) => m.nombre === "Nueva"));
});
