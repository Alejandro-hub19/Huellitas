// Ejecutar desde la raíz: node --test web/pruebas/conexion.test.js
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crearServidor = require("../servidor.js");
const conectarSala = require("../huellitas/conexion.js");
const D = require("../huellitas/dominio.js");
const QR = require("../huellitas/qr.js");
const laminas = require("../huellitas/historia.js");
const ejemplo = require("../huellitas/ejemplo.js");

let servidor; let url; const SALA = "abc123";
before(async () => {
  ({ servidor } = crearServidor({ sala: SALA }));
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${servidor.address().port}/`;
});
after(() => { servidor.closeAllConnections(); servidor.close(); });

const conCodigo = (ruta, o = {}) => fetch(url + ruta, { ...o, headers: { ...o.headers, cookie: `sala=${SALA}` } });
async function telefono(ir = conCodigo) {
  const fallas = [];
  const sala = conectarSala({ ir, alCambiar() {}, alFallar: (m) => fallas.push(m), espera: 5 });
  await sala.traer();
  const aplicar = (fn) => (t) => { const s = JSON.parse(t); fn(s); return JSON.stringify(s); };
  return { sala, fallas, hacer: (fn) => sala.guardar(aplicar(fn)(sala.texto()), aplicar(fn)), ver: () => JSON.parse(sala.texto()) };
}
const quien = (s, x) => s.cuentas.find((c) => c.id === x);

test("sin el código de la sala no se ve ni se cambia nada", async () => {
  for (const ruta of ["", "app.js", "vivo/estado", "vivo/avisos", "?sala=otro"]) assert.equal((await fetch(url + ruta)).status, 403, ruta);
  assert.equal((await fetch(`${url}vivo/estado`, { method: "POST", body: "{}" })).status, 403);
  const r = await fetch(`${url}?sala=${SALA}`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("set-cookie"), /HttpOnly/);
  assert.match(await r.text(), /<html lang="es" data-vivo>/);
});

test("solo se entregan los archivos de la página", async () => {
  for (const ruta of ["../servidor.js", "..%2fservidor.js", "%2e%2e/servidor.js", "servidor.js", "no-existe.js"]) assert.equal((await conCodigo(ruta)).status, 404, ruta);
  const r = await conCodigo("app.js");
  assert.equal((await conCodigo("app.js", { headers: { "if-none-match": r.headers.get("etag") } })).status, 304);
});

test("una dirección mal formada no apaga el servidor", async () => {
  const codigo = await new Promise((listo, mal) => require("node:http").get({ port: servidor.address().port, path: "//" }, (r) => { r.resume(); listo(r.statusCode); }).on("error", mal));
  assert.equal(codigo, 400);
  assert.equal((await conCodigo("")).status, 200);
});

test("rechaza cambios incompletos sin tocar lo guardado", async () => {
  const antes = await (await conCodigo("vivo/estado")).json();
  for (const body of ["", "no es json", "null", '{"v":1}', JSON.stringify({ v: antes.v, cambio: "x", s: { cuentas: [] } })])
    assert.equal((await conCodigo("vivo/estado", { method: "POST", body })).status, 400, body);
  assert.deepEqual(await (await conCodigo("vivo/estado")).json(), antes);
});

test("dos teléfonos piden el último cupo a la vez: solo uno lo consigue", async () => {
  const [a, b] = [await telefono(), await telefono()];
  const pide = (duenoId, mascotaId) => (s) => D.solicitarReserva(s, quien(s, duenoId), { mascotaId, franjaId: "f-rio1", servicioId: "v1", clave: duenoId, precioVisto: 1200 });
  await Promise.all([a.hacer(pide("u-valeria", "m-canela")), b.hacer(pide("u-marco", "m-toby"))]);
  await a.sala.traer();
  assert.equal(D.ocupadas(a.ver(), "f-rio1"), 1);
  assert.equal(a.ver().sinCupo.length, 1);
  assert.deepEqual(a.ver(), b.ver());
});

test("si la respuesta se pierde, el cambio no se aplica dos veces", async () => {
  let falla = true;
  const t = await telefono(async (ruta, o) => {
    const r = await conCodigo(ruta, o);
    if (o?.method === "POST" && falla) { falla = false; throw new Error("se cortó el wifi"); }
    return r;
  });
  const antes = t.ver().reportes.find((x) => x.reservaId === "r5").actividades.length;
  await t.hacer((s) => D.registrarActividad(s, quien(s, "u-diego"), "r5", { tipo: "Juego" }));
  assert.equal(t.fallas.length, 1);
  const otro = await telefono();
  assert.equal(otro.ver().reportes.find((x) => x.reservaId === "r5").actividades.length, antes + 1);
});

test("un cambio que ya no cumple las reglas se descarta y se avisa", async () => {
  const [a, b] = [await telefono(), await telefono()];
  await a.hacer((s) => D.entregar(s, quien(s, "u-diego"), "r5", "Valeria"));
  await b.hacer((s) => D.registrarActividad(s, quien(s, "u-diego"), "r5", { tipo: "Paseo" }));
  assert.deepEqual(b.fallas, ["La jornada no está en curso."]);
  assert.deepEqual(a.ver(), b.ver());
});

test("avisa a las pantallas conectadas cuando algo cambia", async () => {
  const r = await conCodigo("vivo/avisos"); const lector = r.body.getReader();
  const leer = async () => JSON.parse(new TextDecoder().decode((await lector.read()).value).slice(6));
  const primero = await leer();
  assert.equal(primero.pantallas, 1);
  await (await telefono()).hacer((s) => { s.desfase += 1; });
  assert.equal((await leer()).v, primero.v + 1);
  await lector.cancel();
});

test("en vivo el dueño ve la actividad, pero no las notas; y nadie más la ve", () => {
  const s = ejemplo(D);
  const va = D.enVivo(s, quien(s, "u-valeria"), "r5");
  assert.equal(va.length, 4);
  for (const x of va) assert.deepEqual(Object.keys(x), ["en", "tipo"]);
  assert.throws(() => D.enVivo(s, quien(s, "u-marco"), "r5"));
  assert.throws(() => D.enVivo(s, quien(s, "u-fin"), "r5"));
  assert.throws(() => D.verReporte(s, quien(s, "u-valeria"), "r5"));
});

test("la historia resume una jornada larga y omite fotos sin verificar", () => {
  const act = (n) => Array.from({ length: n }, (_, i) => ({ tipo: "Juego", detalle: `n${i}`, en: i }));
  const rep = { recibidaEn: 1, publicadoEn: 99, resumen: "Bien.", actividades: act(20), fotos: [{ src: "data:image/jpeg;base64,x", verificadaEn: null }] };
  const xs = laminas(rep, { nombre: "Canela" }, "Patitas del Río");
  assert.equal(xs.length, 7);
  assert.deepEqual([xs[1].texto, xs[5].texto, xs[6].texto], ["n0", "n19", "Bien."]);
  assert.equal(laminas({ ...rep, actividades: [] }, { nombre: "Canela" }, "x").length, 2);
});

test("los identificadores funcionan sin conexión segura", () => {
  const real = crypto.randomUUID;
  crypto.randomUUID = undefined;
  try { assert.match(D.id(), /^[0-9a-f]{32}$/); assert.notEqual(D.id(), D.id()); } finally { crypto.randomUUID = real; }
});

test("el QR no cambia: esta matriz se comprobó con un lector independiente", () => {
  const { createHash } = require("node:crypto");
  const m = QR.matriz("http://192.168.0.10:8090/?sala=0123456789ab");
  assert.equal(m.length, 33);
  assert.equal(createHash("sha1").update(m.map((f) => f.map(Number).join("")).join("\n")).digest("hex"), "fc021c0bd22b0c7a4b5bdbda21270fd84556e516");
  assert.throws(() => QR.matriz("x".repeat(79)));
});
