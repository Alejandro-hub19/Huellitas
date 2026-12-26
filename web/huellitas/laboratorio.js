// Pantalla del laboratorio de fallos: una historia guiada y un modo libre.
// El motor, sus reglas y los pasos de la historia están en caos.js.
const $ = (id) => document.getElementById(id);
const limita = (v, a, b) => Math.min(b, Math.max(a, v));
const hora = (t) => new Date((8 * 3600 + t) * 1000).toISOString().slice(11, 16);
const CAMPOS = { // campo: [clave en el enlace, etiqueta, mínimo, máximo]
  semilla: ["s", "Número del experimento", 1, 999999], maquinas: ["m", "Máquinas", 4, 100], duenos: ["d", "Mascotas que piden lugar", 1, 60], cupos: ["l", "Lugares", 1, 20],
  caidas: ["c", "Apagones al azar", 0, 60], perdidos: ["p", "Mensajes perdidos (%)", 0, 60], repetidos: ["r", "Mensajes repetidos (%)", 0, 60],
};
const ETIQUETA = { agenda: "reservas", cobros: "cobros", cuidado: "guardería" };
const COLORES = ["#c98a4b", "#e0c097", "#7d8794", "#8a6a4e", "#6d5443", "#d8a35d", "#b9a48f"];
const { PASOS } = Caos;
let paso = 0; // null en el modo libre
let cfg; let mundo; let total; let suave = 0; let andando = 0; let corriendo = false;
let busqueda = 0; let buscando = false;
let vistos = 0;

// Mismo ajuste que el resto de Huellitas (ver vivo.js).
const quieto = () => (localStorage.getItem("huellitas-animar") ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? "no" : "si")) === "no";
function marcarQuieto() {
  document.documentElement.classList.toggle("quieto", quieto());
  $("animar").textContent = `${quieto() ? "Activar" : "Quitar"} animaciones`;
}

// ---------------- Enlace: todo el experimento cabe en la dirección ----------------
function leerEnlace() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!q.has("s")) return irPaso(limita(Number.parseInt(q.get("paso"), 10) || 1, 1, PASOS.length) - 1);
  const c = { ...Caos.BASE, reglas: { ...Caos.BASE.reglas }, cortes: [] };
  for (const [campo, [clave, , min, max]] of Object.entries(CAMPOS)) {
    const v = Number.parseInt(q.get(clave), 10);
    if (Number.isFinite(v)) c[campo] = limita(v, min, max);
  }
  for (const r of (q.get("sin") || "").split(",")) if (Object.hasOwn(c.reglas, r)) c.reglas[r] = false;
  c.cortes = (q.get("x") || "").split(",").map((x) => x.split("-").map(Number)).filter(([t, m]) => t >= 0 && t < 9000 && Number.isInteger(m) && m > 0 && m < c.maquinas).slice(0, 200).map(([t, maquina]) => ({ t, maquina }));
  paso = null;
  armar(c);
}
function escribirEnlace() {
  if (paso !== null) return history.replaceState(null, "", `#paso=${paso + 1}`);
  const q = new URLSearchParams(Object.entries(CAMPOS).map(([campo, [clave]]) => [clave, cfg[campo]]));
  const sin = Object.keys(cfg.reglas).filter((r) => !cfg.reglas[r]);
  if (sin.length) q.set("sin", sin);
  if (cfg.cortes.length) q.set("x", cfg.cortes.map((c) => `${c.t}-${c.maquina}`));
  history.replaceState(null, "", `#${q}`);
}

// ---------------- Armar un experimento y moverse en el tiempo ----------------
function irPaso(n) {
  cancelar(); parar();
  paso = n;
  vistos = Math.max(vistos, n);
  const p = PASOS[n];
  armar({ ...Caos.BASE, ...p.cfg, reglas: { ...Caos.BASE.reglas, ...(p.regla && { [p.regla]: false }) }, cortes: [] });
}
function armar(nueva, t = 0) {
  cfg = nueva;
  total = Caos.simular(cfg);
  escribirEnlace();
  const guiado = paso !== null;
  $("libre").hidden = guiado;
  $("pasos").innerHTML = PASOS.map((p, i) => `<button type="button" data-paso="${i}" class="${i < vistos ? "visto" : ""}" ${i === paso ? 'aria-current="step"' : ""}><i>${i + 1}</i>${p.corto}</button>`).join("")
    + `<button type="button" class="suelto" data-libre ${guiado ? "" : 'aria-current="step"'}>Experimentar</button>`;
  const aqui = $("pasos").querySelector("[aria-current]");
  $("pasos").scrollLeft = aqui.offsetLeft - $("pasos").offsetLeft - 40;
  if (!guiado) {
    $("reglas").innerHTML = Object.entries(Caos.REGLAS).map(([id, r]) => `<button type="button" class="regla" role="switch" aria-checked="${cfg.reglas[id]}" data-regla="${id}"><b>${r.nombre}</b><i aria-hidden="true"></i><small>${cfg.reglas[id] ? "Si la quitas: " : "Quitada. "}${r.quita}</small></button>`).join("");
    // Los campos se crean una vez: rehacerlos haría perder el lugar a quien usa el teclado.
    if (!$("mundo").children.length) $("mundo").innerHTML = Object.entries(CAMPOS).map(([c, [, etiqueta, min, max]]) => `<label>${etiqueta}<input type="number" name="${c}" min="${min}" max="${max}" required></label>`).join("");
    for (const c of Object.keys(CAMPOS)) $("mundo").elements[c].value = cfg[c];
    $("buscar").textContent = `Buscar un fallo en ${cuantos(cfg)} experimentos`;
  }
  const n = cfg.maquinas;
  $("casas").style.cssText = `--cols:${n <= 4 ? n : Math.ceil(Math.sqrt(n * 2))};--cols-m:${n <= 4 ? 2 : Math.ceil(Math.sqrt(n * 0.7))};--hueco:${n > 30 ? 6 : 18}px;--techo:${n <= 4 ? 62 : n > 30 ? 15 : 34}px;--muro:${n <= 4 ? 132 : n > 30 ? 32 : 60}px`;
  $("casas").className = `casas ${n > 12 ? "chicas" : ""} ${guiado ? "guiado" : ""}`;
  $("casas").innerHTML = total.maquinas.map((m) => `<button type="button" class="vm ${m.id ? "" : "base"}" data-m="${m.id}"><span class="techo"></span><span class="muro"><b></b><span class="cuartos"></span></span></button>`).join("");
  $("tiempo").max = final();
  $("marcas").innerHTML = total.diario.filter((d) => d.tipo === "caida" || d.tipo === "fallo").map((d) => `<i class="${d.tipo}" style="left:${(d.t / final()) * 100}%"></i>`).join("");
  mundo = Caos.crear(cfg);
  ir(t);
}
// La historia termina con el último hecho; el modo libre, cuando no queda nada por ocurrir.
const final = () => Math.ceil(paso === null || total.fallos.length ? total.t : Math.min(total.t, (total.diario.at(-1)?.t ?? 0) + 4));
function ir(t) {
  t = limita(t, 0, final());
  if (t < mundo.S.t || mundo.S.terminado) mundo = Caos.crear(cfg); // hacia atrás: se vuelve a vivir desde el inicio
  mundo.avanzar(t);
  suave = t;
  pintar();
}

// ---------------- Dibujo ----------------
function pintar() {
  const { S } = mundo;
  const trabajando = new Set(S.cola.filter((e) => e.tipo === "termina").map((e) => e.copia));
  for (const el of $("casas").children) {
    const m = S.maquinas[el.dataset.m];
    const suyas = S.copias.filter((c) => c.viva && c.maquina === m.id);
    const clave = `${m.viva}|${suyas.map((c) => c.id + (trabajando.has(c.id) ? "!" : ""))}`;
    if (el.dataset.clave === clave) continue; // solo cambia la casa que cambió
    el.dataset.clave = clave;
    el.classList.toggle("caida", !m.viva);
    const muchas = cfg.maquinas > 12;
    el.querySelector("b").textContent = m.id ? `${muchas ? "" : "Máquina "}${m.id}` : muchas ? "Datos" : "Datos guardados";
    el.querySelector(".cuartos").innerHTML = suyas.map((c) => `<i class="${ETIQUETA[c.servicio] ? c.servicio : "otro"} ${trabajando.has(c.id) ? "trabaja" : ""}">${ETIQUETA[c.servicio] || c.servicio}</i>`).join("");
    el.setAttribute("aria-label", m.id ? `Máquina ${m.id}, ${m.viva ? `encendida con ${suyas.length} contenedores. Apagar` : "apagada"}` : "Datos guardados. Esta casa no se apaga");
  }
  const dentro = S.reservas.filter((r) => r.estado === "retenida" || r.estado === "confirmada");
  $("cupos").className = cfg.cupos > 6 ? "muchos" : "";
  const lugares = Array.from({ length: Math.max(cfg.cupos, dentro.length) }, (_, i) => {
    const r = dentro[i];
    if (!r) return '<div class="lugar"><span>Libre</span></div>';
    const demas = i >= cfg.cupos;
    return `<div class="lugar ${demas ? "demas" : r.estado}"><svg viewBox="-56 -54 112 104">${cabeza(r.dueno % 3 ? "perro" : "gato", COLORES[r.dueno % COLORES.length])}</svg><span><b>${Caos.nombre(r.dueno)}</b>${demas ? "Sin lugar" : r.estado === "confirmada" ? "Confirmado" : "Apartado"}</span></div>`;
  }).join("");
  if ($("cupos").dataset.html !== lugares) { $("cupos").dataset.html = lugares; $("cupos").innerHTML = lugares; }
  const confirmadas = S.reservas.filter((r) => r.estado === "confirmada").length;
  $("cupos").setAttribute("aria-label", `${dentro.length} mascotas para ${cfg.cupos} lugares. ${dentro.map((r) => `${Caos.nombre(r.dueno)}, ${r.estado === "confirmada" ? "confirmado" : "apartado"}`).join("; ")}`);
  if (paso === null) {
    $("cuentas").textContent = `${confirmadas} confirmadas, ${S.capturas.length} pagos, ${S.diferencias.length} en revisión, ${S.rechazos} sin lugar`;
    $("diario").innerHTML = S.diario.slice(-60).reverse().map((d) => `<li class="${d.tipo}"><time>${hora(d.t)}</time><span>${d.texto}</span></li>`).join("");
  }
  pintarTiempo(suave);
  if (!buscando) narrar(confirmadas);
}
function pintarTiempo(t) {
  $("reloj").value = hora(t);
  $("tiempo").value = t;
  $("tiempo").style.setProperty("--p", `${(t / final()) * 100}%`);
  $("tiempo").setAttribute("aria-valuetext", hora(t));
  pintarVuelos(t);
}
function pintarVuelos(t) {
  const base = $("ciudad").getBoundingClientRect();
  const lugar = (x) => {
    const r = (typeof x === "string" ? $(`o-${x}`) : $("casas").children[x]).getBoundingClientRect();
    return [r.left - base.left + r.width / 2, r.top - base.top + r.height / 2];
  };
  const puntos = cfg.maquinas > 12;
  $("vuelos").innerHTML = mundo.S.cola.filter((e) => (e.tipo === "llega" || e.tipo === "pierde") && e.sale <= t).map((e) => {
    const [x0, y0] = lugar(e.msg.de); const [x1, y1] = lugar(mundo.S.copias[e.copia].maquina);
    const p = limita((t - e.sale) / (e.t - e.sale), 0, 1);
    const cae = e.tipo === "pierde" ? Math.max(0, p - 0.45) / 0.55 : 0; // el que se pierde se detiene y cae
    const q = Math.min(p, cae ? 0.45 : 1);
    const x = x0 + (x1 - x0) * q; const y = y0 + (y1 - y0) * q - Math.sin(Math.PI * q) * 60 + cae * 130;
    return `<span class="${e.msg.servicio} ${puntos ? "punto" : ""} ${cae ? "perdiendo" : ""}" style="transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) rotate(${(cae * 25).toFixed(0)}deg);opacity:${(1 - cae * cae).toFixed(2)}">${puntos ? "" : Caos.DICE[e.msg.tipo]}</span>`;
  }).join("");
}

// ---------------- Narrador: una idea y un botón a la vez ----------------
function decir(titulo, texto, clase = "", acciones = "") {
  if ($("titulo").textContent !== titulo) $("titulo").textContent = titulo;
  if ($("texto").textContent !== texto) $("texto").textContent = texto;
  $("narrador").className = `narrador ${clase}`;
  if ($("acciones").dataset.html !== acciones) { $("acciones").dataset.html = acciones; $("acciones").innerHTML = acciones; }
}
const accion = (id, texto, cls = "pri") => `<button type="button" class="btn ${cls}" data-hacer="${id}">${texto}</button>`;
function narrar(confirmadas) {
  const { S } = mundo;
  const p = PASOS[paso];
  const f = S.fallos[0];
  const ultimo = S.diario.at(-1)?.texto || "";
  const apagadas = S.maquinas.some((m) => !m.viva);
  const servicioCaido = Object.keys(Caos.COPIAS).find((x) => !S.copias.some((c) => c.viva && c.servicio === x));
  $("casas").classList.toggle("toca", Boolean(p?.apagar && !cfg.cortes.length && suave > 0));
  if (f) {
    const quitada = Object.keys(cfg.reglas).find((r) => !cfg.reglas[r]);
    decir(f.texto, quitada ? Caos.REGLAS[quitada].quita : "Este fallo no se esperaba.", "mal", quitada ? accion("reponer", "Activar la protección y repetir", "") : "");
    return;
  }
  const fin = suave >= final();
  if (p) {
    if (fin && p.apagar && !cfg.cortes.length) return decir("Nadie apagó nada", "Empieza otra vez y toca una casa de techo naranja.", "", accion("empezar", "Empezar otra vez"));
    if (fin) return decir(p.tormenta ? `${confirmadas} mascotas tienen su lugar` : "Todo salió bien", p.apagar && confirmadas < cfg.duenos ? "Con el apagón, alguien no alcanzó a confirmar a tiempo. Su caso quedó resuelto y ningún pago se perdió." : p.bien, "bien", accion("siguiente", paso + 1 < PASOS.length ? "Siguiente" : "Experimentar por tu cuenta"));
    if (suave === 0) return decir(p.titulo, p.texto, "", accion("empezar", "Empezar"));
    const tormenta = p.tormenta ? accion("tormenta", "Apagar 10 casas de golpe", "acento") : "";
    return decir(p.tormenta ? `${S.maquinas.filter((m) => !m.viva).length} casas apagadas, ${confirmadas} mascotas confirmadas` : ultimo || p.titulo, p.apagar && !cfg.cortes.length ? "Toca una casa de techo naranja para apagarla." : p.tormenta ? "Los contenedores se mudan solos a las casas encendidas." : "", "", tormenta);
  }
  if (S.terminado) return decir("Todo salió bien", `${confirmadas} reservas confirmadas y ningún pago perdido.`, "bien");
  if (suave === 0) return decir("Haz tu propio experimento", "Quita una protección, apaga casas o cambia los números.", "", accion("empezar", "Empezar"));
  const detalle = !mundo.hayMayoria() ? "Se apagaron demasiadas máquinas coordinadoras. Nadie puede mudar contenedores hasta que vuelva una."
    : servicioCaido ? `Por un momento nadie atiende ${ETIQUETA[servicioCaido] || servicioCaido}. Los mensajes esperan.`
      : apagadas ? "Hay casas apagadas y el sistema sigue atendiendo." : "";
  decir(ultimo || "Todavía no llega nadie", detalle);
}

// ---------------- Reproducir ----------------
function parar() { andando++; corriendo = false; $("play").textContent = "Reproducir"; }
function reproducir() {
  const turno = ++andando;
  corriendo = true;
  $("play").textContent = "Pausar";
  if (suave >= final()) ir(0);
  const yaFallaba = mundo.S.fallos.length > 0;
  const acabo = () => suave >= final() || (!yaFallaba && mundo.S.fallos.length > 0);
  const calma = paso !== null && cfg.maquinas <= 12; // en la historia hay tiempo para leer
  if (quieto()) { // sin movimiento: de un hecho al siguiente
    (function salto() {
      if (turno !== andando) return;
      const d = total.diario.find((x) => x.t > mundo.S.t);
      ir(d ? d.t : final());
      acabo() ? parar() : setTimeout(salto, calma ? 1900 : 700);
    })();
    return;
  }
  let antes; let espera = 0;
  requestAnimationFrame(function cuadro(ms) {
    if (turno !== andando) return;
    const pasaron = Math.min(200, ms - (antes ?? ms));
    antes = ms;
    if (espera > 0) { espera -= pasaron; return requestAnimationFrame(cuadro); }
    const { cola, diario } = mundo.S;
    let t = suave + pasaron * (calma ? 0.015 : 0.03);
    // Sin nada en camino, salta hasta poco antes de lo siguiente.
    const sigue = cola.find((e) => !(e.tipo === "insistir" && e.msg.recibido));
    if (!cola.some((e) => ["llega", "pierde", "termina"].includes(e.tipo)) && (sigue?.t ?? final()) - t > 4) t = Math.min(final(), (sigue?.t ?? final()) - 3);
    const hechos = diario.length;
    if (!cola.length || cola[0].t <= t || suave === 0 || t >= final()) ir(t);
    else { suave = t; pintarTiempo(t); }
    if (calma && mundo.S.diario.length > hechos) espera = 900;
    acabo() ? parar() : requestAnimationFrame(cuadro);
  });
}

// ---------------- Buscar fallos (modo libre) ----------------
const cuantos = (c) => (c.maquinas > 30 ? 100 : 1000);
const cancelar = () => { busqueda++; buscando = false; };
async function buscar(c) {
  parar(); cancelar();
  const mia = busqueda;
  buscando = true;
  const n = cuantos(c);
  let hechos = 0; let e;
  while (hechos < n) {
    decir("Buscando un fallo", `Experimento ${hechos} de ${n}.`);
    await new Promise((r) => setTimeout(r));
    if (mia !== busqueda) return; // la persona hizo otra cosa
    e = Caos.explorar({ ...c, cortes: [] }, Math.min(n - hechos, c.maquinas > 30 ? 2 : 50), 1 + hechos);
    hechos += e.probados;
    if (e.fallo) break;
  }
  buscando = false;
  if (!e.fallo) return decir("No encontré ningún fallo", `Probé ${n} experimentos con estos números.`, "bien");
  const simple = Caos.reducir({ ...c, semilla: e.semilla }, e.fallo.regla);
  const S = Caos.simular(simple);
  armar(simple, Math.max(1, Caos.origen(S, S.fallos.find((x) => x.regla === e.fallo.regla)) - 45));
  reproducir();
}

// ---------------- Eventos ----------------
function apagar(maquinas) {
  const t = Math.floor(suave) + 1;
  const seguia = corriendo;
  armar({ ...cfg, cortes: [...cfg.cortes, ...maquinas.map((maquina) => ({ t, maquina }))] }, t);
  if (seguia || paso !== null) reproducir();
}
const HACER = {
  empezar: () => { if (suave >= final()) ir(0); reproducir(); },
  siguiente: () => (paso + 1 < PASOS.length ? irPaso(paso + 1) : experimentar()),
  reponer() {
    const t = paso === null ? Math.max(1, Caos.origen(mundo.S, mundo.S.fallos[0]) - 60) : 0;
    armar({ ...cfg, reglas: { ...Caos.BASE.reglas } }, t);
    reproducir();
  },
  tormenta() {
    const vivas = mundo.S.maquinas.filter((m) => m.id && m.viva).map((m) => m.id);
    apagar(Array.from({ length: Math.min(10, vivas.length) }, () => vivas.splice(Math.floor(Math.random() * vivas.length), 1)[0]));
  },
};
function experimentar() { cancelar(); parar(); paso = null; armar({ ...Caos.BASE, cortes: [] }); }
document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-m], [data-paso], [data-libre], [data-hacer], [data-regla]");
  if (!el) return;
  const { m, paso: n, hacer, regla } = el.dataset;
  if (n) return irPaso(Number(n));
  if (hacer) return HACER[hacer]();
  if ("libre" in el.dataset) return experimentar();
  cancelar();
  if (regla) {
    parar();
    const c = { ...cfg, cortes: [], reglas: { ...cfg.reglas, [regla]: !cfg.reglas[regla] } };
    armar(c);
    document.querySelector(`[data-regla=${regla}]`).focus({ preventScroll: true });
    if (!c.reglas[regla]) { $("narrador").scrollIntoView({ block: "center", behavior: quieto() ? "auto" : "smooth" }); buscar(c); }
    return;
  }
  const maquina = Number(m);
  if (!maquina) { parar(); return decir("Esta casa no se apaga", "Aquí están guardadas las reservas y los pagos. Si cayera, todo se detendría: es el punto débil del plan."); }
  if (!mundo.S.maquinas[maquina].viva) return;
  apagar([maquina]);
  $("casas").children[maquina].focus({ preventScroll: true });
});
$("play").addEventListener("click", () => { cancelar(); corriendo ? parar() : reproducir(); });
$("tiempo").addEventListener("input", (ev) => { cancelar(); parar(); ir(Number(ev.target.value)); });
$("mundo").addEventListener("change", (ev) => {
  const { name, value } = ev.target;
  const [, , min, max] = CAMPOS[name];
  cancelar(); parar();
  armar({ ...cfg, cortes: [], [name]: limita(Number.parseInt(value, 10) || min, min, max) });
});
$("mundo").addEventListener("submit", (ev) => ev.preventDefault());
$("buscar").addEventListener("click", () => { $("narrador").scrollIntoView({ block: "center" }); buscar(cfg); });
$("otro").addEventListener("click", () => { cancelar(); parar(); armar({ ...cfg, cortes: [], semilla: (cfg.semilla % 999999) + 1 }); });
$("copiar").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(location.href); $("copiar").textContent = "Enlace copiado"; } catch { $("copiar").textContent = "Copia la dirección de la barra"; }
  setTimeout(() => { $("copiar").textContent = "Copiar enlace"; }, 2500);
});
$("animar").addEventListener("click", () => { localStorage.setItem("huellitas-animar", quieto() ? "si" : "no"); marcarQuieto(); if (corriendo) reproducir(); });
addEventListener("hashchange", () => { cancelar(); parar(); leerEnlace(); });
addEventListener("resize", () => pintarVuelos(suave));

marcarQuieto();
leerEnlace();
