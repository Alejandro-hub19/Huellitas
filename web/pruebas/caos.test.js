const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../huellitas/caos.js");

const sin = (regla) => ({ reglas: { [regla]: false } });
const foto = (S) => JSON.stringify([S.diario, S.reservas, S.pagos, S.jornadas]);

test("la misma semilla repite el mismo mundo", () => {
  assert.equal(foto(C.simular({ semilla: 7 })), foto(C.simular({ semilla: 7 })));
  assert.notEqual(foto(C.simular({ semilla: 7 })), foto(C.simular({ semilla: 8 })));
});

test("con todas las protecciones, ningún mundo falla", () => {
  for (const cfg of [{}, { caidas: 12, perdidos: 45, repetidos: 60 }, { duenos: 40, cupos: 1 }]) {
    const e = C.explorar(cfg, 700);
    assert.equal(e.fallo, undefined, `semilla ${e.semilla}: ${e.fallo?.texto}`);
  }
  assert.equal(C.explorar({ maquinas: 100, caidas: 40 }, 15).fallo, undefined);
});

test("los mundos sí ejercitan pagos, revisiones, caídas y repetidos", () => {
  const tipos = new Set();
  for (let semilla = 1; semilla <= 60; semilla++) C.simular({ semilla }).diario.forEach((d) => tipos.add(d.tipo));
  for (const t of ["confirmada", "revision", "caida", "reubica", "ignorado", "perdido", "vencida", "rechazo", "jornada"]) assert.ok(tipos.has(t), t);
});

// Si quitar una protección no rompiera nada, la prueba anterior no serviría.
for (const [regla, esperado] of [["bloqueo", "cupo"], ["unico", "doble"], ["salida", "perdido"], ["plazo", "plazo"]]) {
  test(`sin "${regla}" aparece el fallo "${esperado}" y se reduce`, () => {
    const e = C.explorar(sin(regla), 300, 1, esperado);
    assert.ok(e.fallo, "no se encontró el fallo");
    const m = C.reducir({ ...C.BASE, ...sin(regla), semilla: e.semilla }, esperado);
    assert.ok(C.simular(m).fallos.some((f) => f.regla === esperado));
    assert.ok(m.duenos < C.BASE.duenos && m.caidas <= C.BASE.caidas);
  });
}

test("un pago aplicado no puede quedar además en revisión", () => {
  for (let semilla = 1; semilla <= 300; semilla++) {
    const S = C.simular({ semilla, ...sin("unico") });
    const doble = S.diferencias.some((d, i) => S.reservas.some((r) => r.captura === d.captura) || S.diferencias.findIndex((x) => x.captura === d.captura) !== i);
    if (doble) assert.ok(S.fallos.some((f) => f.regla === "doble"), `semilla ${semilla}`);
  }
});

test("cada paso de la historia muestra lo que promete", () => {
  for (const p of C.PASOS) {
    const bien = C.simular(p.cfg);
    assert.deepEqual(bien.fallos, [], p.corto);
    assert.ok(bien.reservas.some((r) => r.estado === "confirmada"), p.corto);
    if (p.regla) assert.ok(C.simular({ ...p.cfg, ...sin(p.regla) }).fallos.length, p.corto);
  }
  const [, apagar, , repetido, perdido] = C.PASOS;
  assert.ok(C.simular(repetido.cfg).diario.some((d) => d.tipo === "ignorado"));
  assert.ok(["perdido", "insiste"].every((x) => C.simular(perdido.cfg).diario.some((d) => d.tipo === x)));
  // Apagar cualquier casa en cualquier momento no deja a nadie sin resolver.
  for (let t = 5; t < 500; t += 15) for (const maquina of [1, 2, 3]) assert.deepEqual(C.simular({ ...apagar.cfg, cortes: [{ t, maquina }] }).fallos, []);
});

test("un corte manual cambia el futuro, no el pasado", () => {
  const antes = C.simular({ semilla: 3 }).diario.filter((d) => d.t < 400);
  const S = C.simular({ semilla: 3, cortes: [{ t: 400, maquina: 2 }] });
  assert.deepEqual(S.diario.filter((d) => d.t < 400), antes);
  assert.ok(S.diario.some((d) => d.texto.startsWith("Apagaste la máquina 2")));
});

test("avanzar por partes da lo mismo que avanzar de una vez", () => {
  const p = C.crear({ semilla: 5 });
  for (let t = 0; t < 4000; t += 37) p.avanzar(t);
  assert.equal(foto(p.avanzar()), foto(C.simular({ semilla: 5 })));
});

test("sin mayoría de administradoras no se reubica nada", () => {
  const p = C.crear({ semilla: 1, caidas: 0, cortes: [{ t: 100, maquina: 1 }, { t: 101, maquina: 2 }] });
  p.avanzar(200);
  assert.equal(p.hayMayoria(), false);
  assert.ok(p.S.copias.some((c) => !c.viva));
  p.avanzar(400);
  assert.ok(p.S.copias.every((c) => c.viva));
});
