// =====================================================================
// Interacciones propias de Huellitas. Cada una tiene además un control
// normal (botón o deslizador) para teclado y lector de pantalla.
//  - El día se revive moviendo el sol.
//  - Se reserva llevando a la mascota hasta una casa; cada ventana es un cupo.
//  - Las mascotas siguen el puntero y responden a las caricias.
//  - El equilibrio se explora arrastrando un punto sobre la recta.
// =====================================================================
const Vivo = (() => {
  // Color del cielo según la hora de Quevedo.
  const CIELO = [[5, "#33406e"], [6.5, "#ffc896"], [10, "#c9e9ee"], [15, "#bfe3ee"], [17.5, "#ffb87f"], [19, "#6b5f96"], [20.5, "#2b3560"]];
  const partes = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  function cielo(h) {
    const i = CIELO.findIndex(([x]) => x >= h);
    if (i < 1) return CIELO.at(i).at(1); // antes del primer tramo (0) o después del último (-1)
    const [[h0, a], [h1, b]] = [CIELO[i - 1], CIELO[i]];
    const [p, q] = [partes(a), partes(b)];
    return `#${p.map((v, k) => Math.round(v + (q[k] - v) * ((h - h0) / (h1 - h0))).toString(16).padStart(2, "0")).join("")}`;
  }
  // Lo último registrado. Solo se anima un rato: no sabemos cuánto duró.
  function momentoEn(momentos, t) {
    const m = momentos.findLast((x) => x.en <= t) || momentos[0];
    return { m, reciente: t - m.en < 40 * 60_000 };
  }
  // Qué se ve en cada ventana: ocupadas primero, luego libres.
  function ventanas(capacidad, libres) {
    const n = Math.min(12, capacidad);
    const l = capacidad > 12 ? Math.ceil((libres / capacidad) * 12) : libres;
    return Array.from({ length: n }, (_, i) => (i < n - l ? "ocupada" : "libre"));
  }
  const HACE = { Llegada: "acaba de llegar", Alimentación: "está comiendo", Paseo: "salió a pasear", Descanso: "está descansando", Juego: "está jugando", Aseo: "está en su aseo", Observación: "tiene una nota nueva" };
  return { cielo, momentoEn, ventanas, HACE };
})();
if (typeof module !== "undefined") module.exports = Vivo;

// Se respeta el ajuste del sistema hasta que la persona elija otra cosa aquí.
const quieto = () => (localStorage.getItem("huellitas-animar") ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? "no" : "si")) === "no";
const marcarQuieto = () => document.documentElement.classList.toggle("quieto", quieto());
const limita = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------------- Casa: cada ventana es un cupo ----------------
function casa(capacidad, libres, i = 0) {
  const vs = Vivo.ventanas(capacidad, libres);
  const cols = vs.length > 6 ? 6 : Math.max(1, Math.min(3, vs.length));
  const paso = cols > 3 ? 27 : 44;
  const [muro, techo] = [["#fff6e9", "#d7542b"], ["#e4f1ee", "#0b5d52"], ["#ffe3c2", "#9a4a0c"]][i % 3];
  return `<svg class="casa" viewBox="0 0 240 200" role="img" aria-label="${libres} de ${capacidad} cupos libres">
    <path d="M-300 184h840v16h-840z" fill="#4c9477"/><path d="M34 74h172v112H34z" fill="${muro}"/><path d="M20 78 120 14l100 64z" fill="${techo}"/><path d="M168 24h17v34h-17z" fill="${techo}"/>
    ${vs.map((v, k) => { const x = 120 + ((k % cols) - (Math.min(cols, vs.length) - 1) / 2) * paso; const y = 88 + Math.floor(k / cols) * 28; const w = cols > 3 ? 20 : 26;
      return `<g transform="translate(${x} ${y})"><rect class="ventana ${v}" x="${-w / 2}" width="${w}" height="22" rx="4"/>${v === "ocupada" ? '<path d="M-7 22v-7l-2-6 5 3h8l5-3-2 6v7z" fill="#ffd9ab"/>' : ""}</g>`; }).join("")}
    <path d="M102 146h36v40h-36z" fill="#17302c"/><g class="puerta"><path d="M102 146h36v40h-36z" fill="${techo}"/><circle cx="131" cy="167" r="2.500" fill="#ffd36b"/></g>
    ${libres ? "" : '<g transform="rotate(-5 120 64)"><rect x="76" y="50" width="88" height="25" rx="5" fill="#17302c"/><text x="120" y="68" text-anchor="middle" fill="#fff" font-size="15" font-weight="700">Completo</text></g>'}</svg>`;
}

// ---------------- El día, moviendo el sol ----------------
let diaActual;
// Objetos que aparecen según lo que hace la mascota.
const COSAS = `
      <g class="cosa plato"><path d="M196 268h52l-7 19h-38z" fill="#d7542b"/><ellipse cx="222" cy="268" rx="26" ry="6" fill="#7a4a22"/></g>
      <g class="cosa zzz" fill="#17302c" font-weight="700"><text x="296" y="128" font-size="19">z</text><text x="311" y="108" font-size="26">z</text><text x="331" y="82" font-size="34">z</text></g>
      <g class="cosa burbujas" fill="#fff" stroke="#8fc7d6" stroke-width="2"><circle cx="186" cy="204" r="12"/><circle cx="296" cy="188" r="16"/><circle cx="284" cy="238" r="10"/><circle cx="196" cy="156" r="8"/></g>
      <g class="cosa nota-obs"><path d="M290 112h62v40h-34l-14 13v-13h-14z" fill="#fff"/><path d="M301 126h40M301 138h26" stroke="#0b5d52" stroke-width="4"/></g>`;
const pose = (tipo) => tipo.normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
function dia(rep, m, momentos) {
  const ini = rep.recibidaEn;
  const fin = Math.max(ini + 60_000, rep.entregadaEn || rep.publicadoEn, momentos.at(-1).en);
  diaActual = { ini, fin, momentos, nombre: m.nombre };
  const x = (t) => ((t - ini) / (fin - ini)) * 100;
  return `<section class="dia" id="dia" aria-label="El día de ${esc(m.nombre)}">
    <div class="dia-escena"><i class="sol" aria-hidden="true"></i>${escena([[m.especie, m.color]], true, COSAS)}<i class="noche" aria-hidden="true"></i>
      <div class="dia-globo"><b id="dia-hora"></b><strong id="dia-que"></strong><span id="dia-detalle"></span></div></div>
    <div class="dia-mando"><button type="button" class="btn acento" id="dia-play">Revivir el día</button>
      <div class="dia-riel">${momentos.map((a) => `<button type="button" class="marca-dia" style="left:${x(a.en)}%" data-min="${a.en}" title="${hora(a.en)} ${esc(a.tipo)}" aria-label="Ir a las ${hora(a.en)}, ${esc(a.tipo)}">${ico("huella")}</button>`).join("")}
      <input type="range" id="dia-rango" aria-label="Hora del día" min="${ini}" max="${fin}" step="60000" value="${momentos[1]?.en ?? ini}"></div></div></section>`;
}
function ponerDia(t) {
  const el = $("dia");
  if (!el) return;
  const { ini, fin, momentos } = diaActual;
  t = limita(t, ini, fin);
  const p = (t - ini) / (fin - ini);
  const { m, reciente } = Vivo.momentoEn(momentos, t);
  const h = (t / 3_600_000 - 5 + 24) % 24; // Quevedo es UTC-5 todo el año
  const st = el.style;
  st.setProperty("--cielo", Vivo.cielo(h));
  st.setProperty("--noche", limita((h - 18) / 3, 0, 0.5));
  st.setProperty("--sx", `${8 + p * 84}%`);
  st.setProperty("--sy", `${66 - Math.sin(Math.PI * p) * 52}%`);
  const como = reciente ? pose(m.tipo) : "";
  if (el.dataset.pose !== como) el.dataset.pose = como; // no reinicia la animación en cada paso
  $("dia-hora").textContent = hora(t);
  $("dia-que").textContent = m.tipo;
  $("dia-detalle").textContent = `${m.detalle || ""}${reciente ? "" : ` Registrado a las ${hora(m.en)}.`}`.trim();
  const r = $("dia-rango");
  r.value = t;
  r.style.setProperty("--p", `${p * 100}%`);
  r.setAttribute("aria-valuetext", `${hora(t)}, ${m.tipo}. ${m.detalle || ""}`);
  el.querySelectorAll(".marca-dia").forEach((b) => b.classList.toggle("pasada", Number(b.dataset.min) <= t));
}
let andando = 0;
function pararDia() {
  andando++; // invalida cualquier recorrido en curso
  if ($("dia-play")) $("dia-play").textContent = "Revivir el día";
}
function andarDia() {
  const el = $("dia"); const turno = ++andando;
  const { ini, fin, momentos } = diaActual;
  const sigue = () => el.isConnected && turno === andando;
  $("dia-play").textContent = "Pausar";
  if (quieto()) { // sin movimiento: avanza de un momento al siguiente
    let i = 0;
    const paso = () => { if (!sigue()) return; if (i === momentos.length) return pararDia(); ponerDia(momentos[i++].en); setTimeout(paso, 1800); };
    return paso();
  }
  const v = Number($("dia-rango").value); const desde = v >= fin - 60_000 ? ini : v;
  let t0;
  requestAnimationFrame(function paso(t) {
    if (!sigue()) return;
    t0 ??= t;
    const ahora = desde + ((t - t0) / 14_000) * (fin - ini);
    ponerDia(ahora);
    ahora >= fin ? pararDia() : requestAnimationFrame(paso);
  });
}
function moverSol(e) {
  const r = document.querySelector(".dia-escena").getBoundingClientRect();
  const { ini, fin } = diaActual;
  ponerDia(ini + (((e.clientX - r.left) / r.width - 0.08) / 0.84) * (fin - ini));
}

// ---------------- Ahora mismo: lo que el cuidador acaba de registrar ----------------
function enDirecto(m, momentos, t, lugar, extra = "") {
  const { m: u, reciente } = Vivo.momentoEn(momentos, t);
  const h = (Math.floor(t / 600_000) / 6 + 19) % 24; // cada diez minutos, para no redibujar de más
  return `<section class="dia" data-pose="${reciente ? pose(u.tipo) : ""}" style="--cielo:${Vivo.cielo(h)};--noche:${limita((h - 18) / 3, 0, 0.22)};--astro:${h > 6 && h < 18.5 ? "#ffd36b" : "#f4f1e4"};--sx:${limita(((h - 6) / 13) * 100, 8, 92)}%;--sy:26%" aria-label="${esc(m.nombre)}, en vivo">
    <div class="dia-escena"><i class="astro" aria-hidden="true"></i>${escena([[m.especie, m.color]], true, COSAS)}<i class="noche" aria-hidden="true"></i>
      <div class="dia-globo"><b>${esc(m.nombre)}</b><strong>${reciente ? Vivo.HACE[u.tipo] : "está en la guardería"}</strong><span>${reciente ? `Desde las ${hora(u.en)}` : `Último aviso: ${esc(u.tipo)}, ${hora(u.en)}`}</span></div></div>
    <div class="va"><ol>${momentos.map((x) => `<li><b>${hora(x.en)}</b> ${esc(x.tipo)}</li>`).join("")}</ol><p class="suave chico">En ${esc(lugar)}.</p>${extra}</div></section>`;
}

// ---------------- Recta de equilibrio ----------------
const TOPE = 600;
function rectaEquilibrio(v, aporte, reservas) {
  const el = $("recta"); const W = el.clientWidth; const H = 270; const [L, R, T, B] = [58, 14, 22, 34];
  const n = Number($("c-esperadas").value);
  const y0 = -v.fijo; const y1 = aporte * TOPE - v.fijo;
  const [min, max] = [Math.min(y0, y1, 0), Math.max(y0, y1, 0)];
  const X = (q) => L + (q / TOPE) * (W - L - R); const Y = (d) => T + ((max - d) / (max - min || 1)) * (H - T - B);
  const res = aporte * n - v.fijo;
  const usd = (d) => (d < 0 ? "−" : "") + Math.abs(d).toLocaleString("es-EC", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const zona = (de, a, c) => `<path d="M${X(de)} ${Y(0)}L${X(de)} ${Y(aporte * de - v.fijo)}L${X(a)} ${Y(aporte * a - v.fijo)}L${X(a)} ${Y(0)}z" fill="${c}"/>`;
  const corte = reservas == null ? TOPE : Math.min(TOPE, v.fijo / aporte);
  el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">
    ${zona(0, corte, "#fdeceb")}${corte < TOPE ? zona(corte, TOPE, "#e4f1ee") : ""}
    <path d="M${L} ${Y(0)}H${W - R}" stroke="#52665f"/>${[0, 200, 400, 600].map((q) => `<text x="${X(q)}" y="${H - 10}" text-anchor="${q ? (q === TOPE ? "end" : "middle") : "start"}">${q}</text>`).join("")}
    ${[...new Set([min, 0, max])].map((d) => `<text x="${L - 8}" y="${Y(d) + 4}" text-anchor="end">${usd(d)}</text>`).join("")}
    <path d="M${X(0)} ${Y(y0)}L${X(TOPE)} ${Y(y1)}" stroke="#0b5d52" stroke-width="2.500"/>
    ${reservas != null && reservas <= TOPE ? `<path d="M${X(corte)} ${T}V${H - B}" stroke="#52665f" stroke-dasharray="4 4"/><text x="${X(corte) + (corte > 400 ? -7 : 7)}" y="${T + 6}" text-anchor="${corte > 400 ? "end" : "start"}">Equilibrio: ${reservas}</text>` : ""}
    ${min < 0 ? `<text x="${L + 8}" y="${Y(0) + 18}">Pérdida</text>` : ""}${max > 0 ? `<text x="${W - R - 8}" y="${Y(0) - 8}" text-anchor="end">Ganancia</text>` : ""}
    <path d="M${X(n)} ${Y(0)}V${Y(res)}" stroke="#17302c" stroke-width="2"/><circle cx="${X(n)}" cy="${Y(res)}" r="11" fill="#f2994a" stroke="#fff" stroke-width="3"/></svg>`;
  const frase = `Con ${n} reservas, el mes cierra con ${res < 0 ? "pérdida" : "ganancia"} de ${Math.abs(res).toLocaleString("es-EC", { style: "currency", currency: "USD" })}.`;
  $("recta-res").textContent = frase;
  $("c-esperadas").style.setProperty("--p", `${(n / TOPE) * 100}%`);
  $("c-esperadas").setAttribute("aria-valuetext", frase);
  el.dataset.l = L; el.dataset.r = R;
}
function moverPunto(e) {
  const el = $("recta"); const c = el.getBoundingClientRect(); const L = Number(el.dataset.l);
  $("c-esperadas").value = Math.round(limita((e.clientX - c.left - L) / (c.width - L - Number(el.dataset.r)), 0, 1) * TOPE);
  calcular();
}

// ---------------- Puntero: arrastres, miradas y caricias ----------------
if (typeof document !== "undefined") {
  marcarQuieto();
  let arrastre = null; // { tipo, el, x, y, casa }
  let caricia = 0;
  const alegrar = (g) => {
    if (g.classList.contains("feliz")) return;
    g.classList.add("feliz");
    setTimeout(() => g.classList.remove("feliz"), 1800);
  };
  const soltar = () => {
    if (arrastre?.tipo === "mascota") { arrastre.el.classList.remove("llevada"); arrastre.el.style.transform = ""; arrastre.casa?.classList.remove("abierta"); }
    arrastre = null;
  };

  document.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    const el = e.target.closest("[data-llevar], .sol, #recta");
    if (!el) return;
    e.preventDefault();
    const tipo = el.matches(".sol") ? "sol" : el.id === "recta" ? "punto" : "mascota";
    arrastre = { tipo, el, x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
    if (tipo === "sol") pararDia();
    if (tipo === "punto") moverPunto(e);
    if (tipo === "mascota") el.classList.add("llevada");
  });
  document.addEventListener("pointermove", (e) => {
    if (arrastre?.tipo === "sol") return moverSol(e);
    if (arrastre?.tipo === "punto") return moverPunto(e);
    if (arrastre) {
      arrastre.el.style.transform = `translate(${e.clientX - arrastre.x}px, ${e.clientY - arrastre.y}px) scale(1.12)`;
      const casaBajo = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest("[data-casa]")).find(Boolean);
      if (casaBajo !== arrastre.casa) { arrastre.casa?.classList.remove("abierta"); casaBajo?.classList.add("abierta"); arrastre.casa = casaBajo; }
      return;
    }
    if (quieto()) return;
    document.querySelectorAll(".viva .mascota").forEach((g) => {
      const r = g.getBoundingClientRect();
      g.style.setProperty("--mx", limita((e.clientX - r.left - r.width / 2) / 260, -1, 1));
      g.style.setProperty("--my", limita((e.clientY - r.top - r.height / 3) / 260, -1, 1));
    });
    const g = e.target.closest?.(".viva .mascota");
    caricia = g ? caricia + Math.abs(e.movementX) + Math.abs(e.movementY) : 0;
    if (caricia > 260) { caricia = 0; alegrar(g); }
  });
  document.addEventListener("pointerup", (e) => {
    if (arrastre?.tipo !== "mascota") return soltar();
    const { casa: c, x, y } = arrastre;
    soltar();
    if (c) c.querySelector("[data-a=reservar]").click();
    else if (Math.hypot(e.clientX - x, e.clientY - y) < 8) avisar("Arrastra a tu mascota hasta una casa, o usa el botón Reservar.");
  });
  document.addEventListener("pointercancel", soltar);
  document.addEventListener("click", (e) => {
    const g = e.target.closest(".viva .mascota");
    if (g) alegrar(g);
    if (e.target.closest("#dia-play")) $("dia-play").textContent === "Pausar" ? pararDia() : andarDia();
    const b = e.target.closest("[data-min]");
    if (b) { pararDia(); ponerDia(Number(b.dataset.min)); }
  });
  document.addEventListener("input", (e) => { if (e.target.id === "dia-rango") { pararDia(); ponerDia(Number(e.target.value)); } });
  addEventListener("resize", () => calcular());
}
