// Ejecutar desde la raíz: node --test web/pruebas/huellitas.test.js
const { test } = require("node:test");
const assert = require("node:assert/strict");
const D = require("../huellitas/dominio.js");
const Vivo = require("../huellitas/vivo.js");
const ejemplo = require("../huellitas/ejemplo.js");

const nuevo = () => {
  const s = ejemplo(D);
  return { s, u: (x) => s.cuentas.find((c) => c.id === `u-${x}`) };
};
const pedir = (s, a, mascotaId, clave, franjaId = "f-rio1") =>
  D.solicitarReserva(s, a, { mascotaId, franjaId, servicioId: "v1", clave, precioVisto: 1200 });
const aviso = (p, extra) => ({ eventoId: "e1", pagoId: p.id, importe: p.importe, firmaValida: true, ...extra });

test("último cupo: una sola retención, y repetir la clave no descuenta otro", () => {
  const { s, u } = nuevo();
  const r = pedir(s, u("valeria"), "m-canela", "k1");
  assert.equal(pedir(s, u("marco"), "m-toby", "k2"), null);
  assert.equal(pedir(s, u("valeria"), "m-canela", "k1"), r);
  assert.equal(D.ocupadas(s, "f-rio1"), 1);
  assert.equal(s.sinCupo.length, 1);
});

test("una retención vencida libera el cupo una vez y el pago tardío no lo reasigna", () => {
  const { s, u } = nuevo();
  const r = pedir(s, u("valeria"), "m-canela", "k1");
  const p = D.iniciarPago(s, u("valeria"), r.id);
  s.desfase = 16 * D.MIN;
  assert.equal(D.liberarVencidas(s), 1);
  assert.equal(D.liberarVencidas(s), 0);
  const otra = pedir(s, u("marco"), "m-toby", "k2");
  assert.equal(D.procesarAviso(s, aviso(p)), "pago_tardio");
  assert.equal(r.estado, "vencida");
  assert.equal(otra.estado, "retenida");
  assert.equal(s.diferencias.at(-1).tipo, "Pago tardío");
});

test("avisos de pago: firma, importe y repetición", () => {
  const { s, u } = nuevo();
  const r = pedir(s, u("valeria"), "m-canela", "k1");
  const p = D.iniciarPago(s, u("valeria"), r.id);
  assert.equal(D.iniciarPago(s, u("valeria"), r.id), p);
  assert.equal(D.procesarAviso(s, aviso(p, { firmaValida: false })), "firma_invalida");
  assert.equal(D.procesarAviso(s, aviso(p, { eventoId: "e0", importe: 1 })), "importe_distinto");
  assert.equal(r.estado, "retenida");
  assert.equal(D.procesarAviso(s, aviso(p)), "confirmada");
  const filas = s.extracto.length;
  assert.equal(D.procesarAviso(s, aviso(p)), "repetido");
  assert.equal(s.extracto.length, filas);
});

test("devoluciones: nunca superan lo cobrado y la clave no duplica", () => {
  const { s, u } = nuevo();
  const f = u("fin");
  const x = D.pedirReembolso(s, f, { pagoId: "pg3", importe: "8", motivo: "m", clave: "a" });
  assert.equal(D.pedirReembolso(s, f, { pagoId: "pg3", importe: "8", motivo: "m", clave: "a" }), x);
  assert.throws(() => D.pedirReembolso(s, f, { pagoId: "pg3", importe: "4.01", motivo: "m", clave: "b" }), /superar/);
});

test("jornada completa: recepción única, reporte, salida y corrección", () => {
  const { s, u } = nuevo();
  const d = u("diego");
  const rep = D.recibir(s, d, "r6");
  assert.equal(D.recibir(s, d, "r6"), rep);
  D.registrarActividad(s, d, "r6", { tipo: "Paseo" });
  assert.equal(rep.actividades[0].autor, "Diego Loor");
  assert.throws(() => D.publicarReporte(s, d, "r6"), /resumen y una foto/);
  D.guardarResumen(s, d, "r6", "Buen día");
  D.agregarFoto(s, d, "r6", "x", false);
  assert.throws(() => D.publicarReporte(s, d, "r6"), /foto verificada/);
  D.agregarFoto(s, d, "r6", "y", true);
  D.publicarReporte(s, d, "r6");
  const publicado = rep.publicadoEn;
  D.publicarReporte(s, d, "r6");
  assert.equal(rep.publicadoEn, publicado);
  D.entregar(s, d, "r6", "Marco");
  assert.equal(s.reservas.find((r) => r.id === "r6").estado, "completada");
  D.corregirReporte(s, d, "r6", "Muy buen día", "Faltaba un dato");
  assert.equal(rep.versiones[0].resumen, "Buen día");
});

test("privacidad: otra cuenta, otra sede, borrador y Finanzas no ven el reporte", () => {
  const { s, u } = nuevo();
  assert.ok(D.verReporte(s, u("valeria"), "r3"));
  for (const x of ["marco", "lucia", "fin", "dat", "dir"]) assert.throws(() => D.verReporte(s, u(x), "r3"), /no está disponible/);
  assert.throws(() => D.verReporte(s, u("valeria"), "r5"), /no está disponible/);
  D.retirarPersonal(s, u("carmen"), "p2");
  assert.throws(() => D.verReporte(s, u("diego"), "r3"));
  assert.throws(() => D.recibir(s, u("diego"), "r6"), /asignación/);
});

test("cupos: cruces, negativos y reducción por debajo de lo comprometido", () => {
  const { s, u } = nuevo();
  const base = { sedeId: "s-rio", recurso: "Patio", fecha: s.franjas.find((f) => f.id === "f-rio2").fecha, inicio: "10:00", fin: "12:00" };
  assert.throws(() => D.publicarFranja(s, u("carmen"), { ...base, capacidad: "2" }), /cruza/);
  assert.throws(() => D.publicarFranja(s, u("carmen"), { ...base, capacidad: "-1" }), /entero/);
  assert.throws(() => D.publicarFranja(s, u("carmen"), { id: "f-rio0", sedeId: "s-rio", capacidad: "1" }), /comprometidos/);
});

test("sede en revisión o pausada no se ofrece, y se conservan sus reservas", () => {
  const { s, u } = nuevo();
  D.cambiarSede(s, u("ope"), "s-rio", "pausada", "Revisión");
  assert.ok(D.ofertas(s, D.hoy(s), "perro").every((o) => o.sede.id !== "s-rio"));
  assert.throws(() => pedir(s, u("valeria"), "m-canela", "k1"), /disponible/);
  assert.ok(D.recibir(s, u("diego"), "r6"));
});

test("cancelación aprobada libera el cupo una vez", () => {
  const { s, u } = nuevo();
  const antes = D.ocupadas(s, "f-sala3");
  D.resolverCancelacion(s, u("ate"), "r7", true, "Aprobada");
  assert.equal(D.ocupadas(s, "f-sala3"), antes - 1);
  assert.throws(() => D.resolverCancelacion(s, u("ate"), "r7", true, "Otra vez"), /resuelta/);
});

test("liquidación: excluye diferencias abiertas, no repite partidas y ajusta devoluciones", () => {
  const { s, u } = nuevo();
  const f = u("fin");
  D.registrarDiferencias(s, f);
  D.registrarDiferencias(s, f);
  assert.equal(s.diferencias.length, 1);
  const l = D.prepararLiquidacion(s, f, "s-rio");
  assert.deepEqual([l.partidas.length, l.neto], [3, 3060]);
  assert.throws(() => D.prepararLiquidacion(s, f, "s-rio"), /No hay partidas/);
  const x = D.pedirReembolso(s, f, { pagoId: "pg3", importe: "2", motivo: "m", clave: "a" });
  D.cerrarReembolso(s, f, x.id, true);
  assert.equal(D.prepararLiquidacion(s, f, "s-rio").neto, -170);
});

test("equilibrio: coincide con las tablas del informe", () => {
  const c = (precio, comision = 15) => D.equilibrio({ precio, comision, pasarela: 5.75, variable: 0.38, fijo: 185.18 }).reservas;
  assert.deepEqual([c(10), c(12), c(15), c(20), c(12, 12), c(12, 18)], [340, 254, 184, 126, 501, 170]);
  assert.equal(c(3), null);
});

test("casos: reserva ajena sin datos y nota interna oculta al dueño", () => {
  const { s, u } = nuevo();
  assert.throws(() => D.abrirCaso(s, u("valeria"), { reservaId: "r4", tipo: "Pago", asunto: "x", detalle: "y" }), /No encontramos/);
  assert.equal(D.mensajesVisibles(u("marco"), s.casos[0]).length, 1);
  assert.equal(D.mensajesVisibles(u("ate"), s.casos[0]).length, 2);
});

test("datos: la incidencia se cierra solo al corregir la fuente", () => {
  const { s, u } = nuevo();
  D.ejecutarReglas(s, u("dat"));
  D.ejecutarReglas(s, u("dat"));
  assert.equal(s.incidencias.filter((i) => i.regla === "COS-01").length, 1);
  D.registrarCosto(s, u("fin"), "r4", 6);
  D.ejecutarReglas(s, u("dat"));
  assert.equal(s.incidencias.find((i) => i.regla === "COS-01").estado, "corregida");
  assert.equal(D.procesarEvento(s, s.eventos[0]), "aplicado");
  assert.equal(D.procesarEvento(s, s.eventos[0]), "repetido");
});

test("despliegue: bloquea pruebas fallidas y producción sin restauración", () => {
  const { s, u } = nuevo();
  assert.throws(() => D.promover(s, u("tec"), "cb2", "ok"), /obligatorias/);
  assert.throws(() => D.promover(s, u("tec"), "cb1", "ok"), /restauración/);
  D.registrarRestauracion(s, u("tec"), { copia: "c", rto: "2", rpo: "12", completa: true });
  D.promover(s, u("tec"), "cb1", "ok");
  assert.equal(s.cambios[0].ambiente, "Producción");
});

test("vivo: ventanas, cielo y último momento registrado", () => {
  assert.deepEqual(Vivo.ventanas(3, 1), ["ocupada", "ocupada", "libre"]);
  assert.deepEqual(Vivo.ventanas(0, 0), []);
  assert.equal(Vivo.ventanas(30, 1).filter((x) => x === "libre").length, 1);
  assert.deepEqual([Vivo.cielo(3), Vivo.cielo(10), Vivo.cielo(23)], ["#33406e", "#c9e9ee", "#2b3560"]);
  const ms = [{ en: 0 }, { en: 60 * D.MIN }];
  assert.equal(Vivo.momentoEn(ms, 59 * D.MIN).m, ms[0]);
  assert.deepEqual(Vivo.momentoEn(ms, 60 * D.MIN), { m: ms[1], reciente: true });
});
