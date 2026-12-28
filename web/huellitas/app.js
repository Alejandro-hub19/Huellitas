// =====================================================================
// Huellitas al Día: pantallas. Las reglas están en dominio.js.
// Los datos viven en este navegador (localStorage), en la sala de
// web/servidor.js cuando se conectan varios teléfonos, o en los servicios
// reales (docker-compose.huellitas.yml).
// =====================================================================
const D = Dominio;
const CLAVE = "huellitas-demo-v1";
const $ = (x) => document.getElementById(x);
const dinero = (c) => (c / 100).toLocaleString("es-EC", { style: "currency", currency: "USD" });
const ZONA = { timeZone: "America/Guayaquil" };
const hora = (ms) => new Date(ms).toLocaleTimeString("es-EC", { ...ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fecha = (f) => new Date(`${f}T12:00:00-05:00`).toLocaleDateString("es-EC", { ...ZONA, weekday: "short", day: "numeric", month: "short" });
const cuando = (ms) => `${fecha(D.fechaLocal(ms))}, ${hora(ms)}`;
const porc = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : "Sin datos");

// ---------------- Estado ----------------
let s; let leido; // `leido` es el texto del que salió `s`: si no cambió, no se vuelve a leer
const sala = document.documentElement.hasAttribute("data-vivo") ? conectarSala({ alCambiar: () => refrescar(), alFallar: (m) => avisar(m, true) }) : null;
const servicios = document.documentElement.hasAttribute("data-servicios") ? Servicios.conectar({ alCambiar: () => refrescar() }) : null;
if (servicios) Object.assign(D, servicios.reglas);
function cargar() {
  if (servicios) { s = servicios.estado(); return; }
  const t = sala ? sala.texto() : localStorage.getItem(CLAVE);
  if (s && t === leido) return;
  try { s = JSON.parse(t) || datosEjemplo(); } catch { s = datosEjemplo(); }
  leido = t;
}
function guardar(fn) {
  const t = JSON.stringify(s);
  if (sala) sala.guardar(t, (previo) => { s = JSON.parse(previo); leido = undefined; fn(s); return JSON.stringify(s); });
  else try { localStorage.setItem(CLAVE, t); } catch { throw new Error("No queda espacio en este navegador. Quita alguna foto o reinicia los datos de ejemplo."); }
  leido = t;
}
// Todo cambio parte de lo último guardado y se aplica completo o no se aplica.
function hacer(fn) {
  if (servicios) return servicios.hacer(fn);
  cargar();
  try { const x = fn(s); guardar(fn); return x; } catch (e) { leido = undefined; cargar(); throw e; }
}
// En pantallas.html hay dos perfiles en la misma pestaña: cada marco guarda el suyo.
const PANTALLA = new URLSearchParams(location.search).get("pantalla") || "";
const SOY = `huellitas-yo${PANTALLA}`;
const yo = () => s.cuentas.find((c) => c.id === (servicios ? servicios.cuenta : sessionStorage.getItem(SOY) ?? PANTALLA));
const uno = (lista, id) => s[lista].find((x) => x.id === id);
const mascota = (r) => uno("mascotas", r.mascotaId);
const sede = (r) => uno("sedes", r.sedeId);
const franja = (r) => uno("franjas", r.franjaId);
const misSedes = () => s.personal.filter((p) => p.cuentaId === yo().id && p.activo).map((p) => p.sedeId);

// ---------------- Dibujos ----------------
const ICO = {
  plato: '<path d="M3 11h18l-2 8H5zM7 11c0-5 10-5 10 0"/>', pelota: '<circle cx="12" cy="12" r="9"/><path d="M4 8c6 5 10 5 16 0M4 16c6-5 10-5 16 0"/>', luna: '<path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z"/>', gota: '<path d="M12 3c5 6 7 9 7 12a7 7 0 0 1-14 0c0-3 2-6 7-12z"/>', ojo: '<path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0z"/><circle cx="12" cy="12" r="3"/>',
  casa: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>', buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  huella: '<ellipse cx="12" cy="16" rx="5" ry="4"/><circle cx="5" cy="11" r="1.800"/><circle cx="9" cy="6.500" r="1.800"/><circle cx="15" cy="6.500" r="1.800"/><circle cx="19" cy="11" r="1.800"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>', dinero: '<rect x="2" y="6" width="20" height="13" rx="3"/><circle cx="12" cy="12.500" r="2.500"/>',
  gente: '<circle cx="9" cy="8" r="4"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M22 20c0-3-1-5-4-6"/>',
  lista: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>', grafico: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  codigo: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>', alerta: '<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>',
};
const ico = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]}</svg>`;
const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><g fill="#ffb45c"><ellipse cx="16" cy="21" rx="7" ry="5.500"/><circle cx="7" cy="14" r="3"/><circle cx="12.500" cy="8.500" r="3"/><circle cx="19.500" cy="8.500" r="3"/><circle cx="25" cy="14" r="3"/></g></svg>';

function escena(pares, viva = false, extra = "") {
  const n = pares.length;
  return `<div class="escena ${viva ? "viva" : ""}"><svg viewBox="0 0 480 300" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Ilustración de ${n > 1 ? "mascotas" : "una mascota"} en el patio">
    <g class="fondo"><rect width="480" height="300" fill="#ffd9ab"/><circle cx="395" cy="68" r="34" fill="#fff3df"/></g><path d="M0 190Q120 120 250 175T480 150V300H0z" fill="#8cc0a7"/>
    <g fill="#fff8ee"><path d="M0 178h480v9H0zM0 208h480v9H0z"/>${Array.from({ length: 13 }, (_, i) => `<path d="M${i * 40 + 2} 235v-66l9-10 9 10v66z"/>`).join("")}</g>
    <path d="M0 232Q240 212 480 232V300H0z" fill="#4c9477"/>
    ${pares.map(([e, c], i) => { const x = 480 * (i + 1) / (n + 1); return `<g transform="translate(${x} 178) scale(1.300)"><g class="mascota"><ellipse cy="87" rx="50" ry="6" fill="#2f6b54"/><path d="M-32 88Q-38 28 0 26 38 28 32 88z" fill="${color(c)}"/><ellipse cy="66" rx="16" ry="21" fill="#fff" opacity=".8"/><path d="M-24 34q24 14 48 0v8q-24 14-48 0z" fill="#d7542b"/><circle cy="47" r="5" fill="#ffd36b"/><g class="testa">${cabeza(e, c)}</g><path class="amor" d="M0-62c-14-14-24 4 0 18 24-14 14-32 0-18z" fill="#d7542b"/></g></g>`; }).join("")}
    <g class="pelota"><circle cx="62" cy="268" r="15" fill="#d7542b"/><path d="M48 264q14 9 28 0" stroke="#ffd9ab" stroke-width="3" fill="none"/></g>${extra}</svg></div>`;
}
function foto(f) {
  if (f.src.startsWith("escena:")) { const [, e, c] = f.src.split(":"); return escena([[e, c]]); }
  return /^(data:image\/jpeg;base64,|api\/cuidado\/fotos\/)/.test(f.src) ? `<div class="escena"><img src="${esc(f.src)}" alt="Foto de la jornada"></div>` : "";
}

// ---------------- Piezas ----------------
const chip = (t, c = "") => `<span class="chip ${c}">${esc(t)}</span>`;
// Lo que todavía no tiene un servicio detrás no se ofrece, para no mostrar botones que no guardan.
const SIN_SERVICIO = ["caso", "valorar", "vencidas", "adelantar", "reiniciar", "conectar"];
const btn = (accion, t, { id = "", cls = "", x = "" } = {}) => (servicios && SIN_SERVICIO.includes(accion) ? "" : `<button type="button" class="btn ${cls}" data-a="${accion}" data-id="${esc(id)}" data-x="${esc(x)}">${esc(t)}</button>`);
const cab = (t, sub = "", acc = "") => `<header class="cab"><div><h1>${esc(t)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</div>${acc ? `<div class="acciones">${acc}</div>` : ""}</header>`;
const panel = (t, cuerpo, acc = "") => `<section class="panel"><div class="cab"><h2>${esc(t)}</h2>${acc}</div>${cuerpo}</section>`;
const vacio = (t) => `<p class="vacio">${esc(t)}</p>`;
const datos = (pares) => `<dl>${pares.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
// Las celdas llegan como HTML ya escapado.
const tabla = (cols, filas, nada = "Todavía no hay registros.") => (filas.length
  ? `<div class="tabla"><table><thead><tr>${cols.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((v, i) => `<td data-l="${cols[i]}">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : vacio(nada));
const barra = (t, a, b) => `<div class="barra"><span>${esc(t)}</span><i style="--p:${b ? Math.min(100, (a / b) * 100) : 0}%"></i><span>${b ? `${a} de ${b}` : "Sin oferta"}</span></div>`;
const cifras = (xs) => `<section class="cifras">${xs.map(([v, t]) => `<div><b>${esc(v)}</b><small>${esc(t)}</small></div>`).join("")}</section>`;

const ESTADO = { retenida: ["Por pagar", "esp"], confirmada: ["Confirmada", "ok"], en_curso: ["En la guardería", "ok"], completada: ["Completada", ""], vencida: ["Venció sin pago", "mal"], cancelada: ["Cancelada", "mal"] };
const estado = (r) => (r.estado === "retenida" && !D.retencionViva(s, r) ? "vencida" : r.estado);
const chipR = (r) => (r.cancelacion?.estado === "pendiente" ? chip("Cancelación en revisión", "esp") : chip(...ESTADO[estado(r)]));
const REP = { publicado: ["Reporte publicado", "ok"], en_plazo: ["Reporte pendiente", "esp"], vencido: ["Reporte vencido", "mal"] };
const chipRep = (r) => { const e = D.estadoReporte(s, r); return e ? chip(...REP[e]) : ""; };
const chipCaso = (c) => (c.estado === "resuelto" ? chip("Resuelto", "ok") : c.prioridad === "urgente" ? chip("Urgente", "mal") : chip("Abierto", "esp"));
const filaR = (r, href) => `<a class="fila" href="${href}">${cara(mascota(r))}<span><b>${esc(mascota(r).nombre)} en ${esc(sede(r).nombre)}</b><br><span class="suave chico">${fecha(franja(r).fecha)} · ${esc(r.servicio)} · ${esc(r.codigo)}</span></span><span>${chipR(r)}</span></a>`;
const porFecha = (a, b) => franja(b).fecha.localeCompare(franja(a).fecha);
const pasos = (r) => {
  const n = { retenida: 1, confirmada: 2, en_curso: 3, completada: 4 }[r.estado] || 0;
  return `<ol class="pasos">${["Cupo", "Pago", "Cuidado", "En casa"].map((t, i) => `<li class="${i < n ? "hecho" : ""}">${t}</li>`).join("")}</ol>`;
};
const momentos = (rep) => [{ en: rep.recibidaEn, tipo: "Llegada", detalle: `Recibió ${rep.recibidaPor}.` }, ...rep.actividades,
  ...(rep.entregadaEn ? [{ en: rep.entregadaEn, tipo: "Salida", detalle: `Entregó ${rep.entregadaPor} a ${rep.entregadaA}.` }] : [])].sort((a, b) => a.en - b.en);
const lineaActividades = (rep) => `<ol class="linea">${momentos(rep).map((x) => `<li><b>${hora(x.en)} · ${esc(x.tipo)}</b><br><span class="suave">${esc(x.detalle)}${x.autor ? `${x.detalle ? " " : ""}(${esc(x.autor)})` : ""}</span></li>`).join("")}</ol>`;
const titular = (m, c) => `<div class="titular">${cara(m, "grande foco")}${c}</div>`;
const versiones = (rep) => (rep.versiones.length ? `<details><summary>Ver correcciones (${rep.versiones.length})</summary>${rep.versiones.map((v) => `<p class="chico"><b>Versión ${v.numero}</b>: ${esc(v.resumen)}<br><span class="suave">Cambió ${esc(v.autor)}, ${cuando(v.en)}. Motivo: ${esc(v.motivo)}</span></p>`).join("")}</details>` : "");

// ---------------- Pantallas por perfil ----------------
const V = {};
V.dueno = {
  inicio: ["Inicio", "casa", () => {
    const rs = s.reservas.filter((r) => r.duenoId === yo().id);
    const activa = rs.find((r) => r.estado === "en_curso") || rs.filter((r) => ["retenida", "confirmada"].includes(estado(r))).sort((a, b) => porFecha(b, a))[0];
    const ultimos = rs.filter((r) => D.estadoReporte(s, r) === "publicado").sort(porFecha);
    const m = activa && mascota(activa);
    const va = activa ? D.enVivo(s, yo(), activa.id) : [];
    const T = { confirmada: ["tiene su cupo listo", "La reserva está confirmada."], retenida: ["tiene un cupo apartado", "Completa el pago para confirmarlo."] };
    const mis = s.mascotas.filter((x) => x.duenoId === yo().id);
    const listo = activa && D.estadoReporte(s, activa) === "publicado";
    const ver = `${listo ? "" : `<p class="suave chico">Las notas y las fotos llegan con el reporte.</p>`}<div class="acciones">${listo ? btn("historia", `Ver la historia de ${m.nombre}`, { id: activa.id, cls: "acento" }) : ""}<a class="btn ${listo ? "" : "acento"}" href="#/reservas/${activa?.id}">Ver la jornada</a></div>`;
    return `${va.length ? enDirecto(m, va, D.ahora(s), sede(activa).nombre, ver) : `<section class="hoy"><div>${activa
      ? `<h1>${esc(m.nombre)} ${T[activa.estado][0]}</h1><p>${T[activa.estado][1]} ${esc(sede(activa).nombre)}, ${fecha(franja(activa).fecha)}.</p>${pasos(activa)}<div class="acciones"><a class="btn acento" href="#/reservas/${activa.id}">${activa.estado === "retenida" ? "Pagar y confirmar" : "Ver la jornada"}</a></div>`
      : `<h1>Hola, ${esc(yo().nombre.split(" ")[0])}</h1><p>Encuentra guardería en Quevedo, aparta el cupo y recibe el reporte del día con fotos.</p><div class="acciones"><a class="btn acento" href="#/reservar">Buscar guardería</a></div>`}</div>
      ${escena(activa ? [[m.especie, m.color]] : (mis.length ? mis : [{ especie: "perro", color: "#c98a4b" }, { especie: "gato", color: "#7d8794" }]).slice(0, 2).map((x) => [x.especie, x.color]), true)}</section>`}
      <div class="dos">${panel("Últimos reportes", ultimos.length ? `<div class="lista">${ultimos.slice(0, 4).map((r) => { const rep = s.reportes.find((x) => x.reservaId === r.id); return `<a class="fila" href="#/reservas/${r.id}">${cara(mascota(r))}<span><b>${esc(mascota(r).nombre)}, ${fecha(rep.fecha)}</b><br><span class="suave">${esc(rep.resumen)}</span></span>${rep.consultadoEn ? "<span></span>" : chip("Nuevo", "esp")}</a>`; }).join("")}</div>` : vacio("Aquí verás el reporte de cada jornada."))}
      ${panel("Mis mascotas", mis.map((x) => `<div class="fila">${cara(x)}<b>${esc(x.nombre)}</b></div>`).join("") || vacio("Registra a tu mascota para poder reservar."), '<a class="btn mini" href="#/mascotas">Administrar</a>')}</div>`;
  }],
  reservar: ["Reservar", "buscar", () => {
    const mis = s.mascotas.filter((x) => x.duenoId === yo().id);
    if (!mis.length) return cab("Reservar guardería", "Primero registra a tu mascota.", btn("mascota", "Registrar mascota", { cls: "pri" }));
    const f = filtro.fecha || D.hoy(s);
    const m = mis.find((x) => x.id === filtro.mascota) || mis[0];
    const os = D.ofertas(s, f, m.especie);
    return `${cab("Reservar guardería", `Lleva a ${m.nombre} hasta una casa. Cada ventana encendida es un cupo libre.`)}
      <section class="panel"><div class="calc"><label>Mascota<select id="f-mascota" data-filtro="mascota">${mis.map((x) => `<option value="${x.id}" ${x === m ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></label>
      <label>Fecha<input id="f-fecha" type="date" data-filtro="fecha" min="${D.hoy(s)}" value="${f}"></label><label>Ciudad<select id="f-ciudad"><option>Quevedo</option></select></label></div></section>
      ${os.length ? `<div class="rejilla">${os.map((o, i) => `<article class="panel oferta" data-casa>${casa(o.franja.capacidad, o.libres, i)}<div><h2>${esc(o.sede.nombre)}</h2><p class="suave">${esc(o.sede.direccion)}, ${esc(o.sede.ciudad)}<br>${esc(o.servicio.nombre)} · ${o.franja.inicio} a ${o.franja.fin}</p>
        <div class="cab"><span class="precio">${dinero(o.servicio.precio)}</span>${o.libres ? chip(o.libres === 1 ? "Último cupo" : `${o.libres} cupos`, o.libres === 1 ? "esp" : "ok") : chip("Sin cupos", "mal")}</div>${btn("reservar", o.libres ? `Reservar para ${m.nombre}` : "Pedir cupo", { id: o.franja.id, x: `${o.servicio.id}|${m.id}`, cls: "pri" })}</div></article>`).join("")}</div><div class="muelle"><div class="ficha" data-llevar>${cara(m, "grande")}</div><p><b>Arrastra a ${esc(m.nombre)}</b><br><span class="suave chico">El cupo se aparta 15 minutos mientras pagas.</span></p></div>` : panel("Sin guarderías para ese día", vacio("Prueba con otra fecha. Mostramos solo sedes habilitadas que reciben a tu mascota."))}`;
  }],
  reservas: ["Mis reservas", "agenda", (id) => {
    if (!id) {
      const rs = s.reservas.filter((r) => r.duenoId === yo().id).sort(porFecha);
      return cab("Mis reservas", "", '<a class="btn pri" href="#/reservar">Nueva reserva</a>') + `<section class="panel"><div class="lista">${rs.map((r) => filaR(r, `#/reservas/${r.id}`)).join("") || vacio("Todavía no tienes reservas.")}</div></section>`;
    }
    const r = D.verReserva(s, yo(), id); const p = D.pagoDe(s, id); const e = estado(r); const f = franja(r);
    let rep; try { rep = D.verReporte(s, yo(), id); } catch { /* aún sin publicar */ }
    const devs = p ? s.reembolsos.filter((x) => x.pagoId === p.id) : [];
    const acc = [e === "retenida" && btn("pagar", `Pagar ${dinero(r.precio)}`, { id, cls: "pri" }), ["retenida", "confirmada"].includes(e) && r.cancelacion?.estado !== "pendiente" && btn("cancelar", "Cancelar reserva", { id, cls: "peligro" }),
      e === "completada" && !r.valoracion && btn("valorar", "Calificar jornada", { id, cls: "pri" }), btn("caso", "Pedir ayuda", { id })].filter(Boolean).join("");
    return `${titular(mascota(r), cab(`${mascota(r).nombre} en ${sede(r).nombre}`, `${fecha(f.fecha)}, ${f.inicio} a ${f.fin} · ${r.codigo}`, acc))}
      ${rep ? `${dia(rep, mascota(r), momentos(rep))}<div class="acciones">${btn("historia", `Ver la historia de ${mascota(r).nombre}`, { id, cls: "acento" })}</div>` : e === "en_curso" ? enDirecto(mascota(r), D.enVivo(s, yo(), id), D.ahora(s), sede(r).nombre) : ""}
      ${e === "retenida" ? `<p class="nota esp">Cupo apartado. Te quedan <b data-vence="${r.venceEn}"></b> para pagar.</p>` : ""}
      ${e === "vencida" ? `<p class="nota mal">El tiempo para pagar terminó y el cupo se liberó.${p?.estado === "capturado" ? " Tu pago llegó tarde: Finanzas lo está revisando." : ""}</p>` : ""}
      ${r.cancelacion ? `<p class="nota ${r.cancelacion.estado === "rechazada" ? "mal" : "esp"}"><b>Cancelación ${esc(r.cancelacion.estado)}.</b> ${esc(r.cancelacion.respuesta || "Atención la está revisando. Tu cupo se mantiene mientras tanto.")}</p>` : ""}
      <div class="dos"><div class="columna">${rep ? panel("Reporte del día", `<p>${esc(rep.resumen)}</p><div class="fotos">${rep.fotos.filter((x) => x.verificadaEn).map((x) => `<figure>${foto(x)}</figure>`).join("")}</div>${versiones(rep)}`) + panel("Cómo fue la jornada", lineaActividades(rep))
      : panel("Reporte del día", `${pasos(r)}${vacio(e === "en_curso" ? "El reporte con fotos aparecerá aquí al publicarse." : e === "completada" ? "La guardería todavía no publica el reporte." : "El reporte se prepara durante la jornada.")}`)}</div>
      <div class="columna">${panel("Reserva", datos([["Estado", ESTADO[e][0]], ["Servicio", r.servicio], ["Precio", dinero(r.precio)], ...(p ? [["Pago", { pendiente: "En proceso", capturado: "Cobrado" }[p.estado]], ["Referencia", p.referencia]] : []), ...devs.map((x) => [`Devolución ${x.estado}`, dinero(x.importe)])]) + `<p class="chico suave">${esc(r.condiciones)}</p>`)}
      ${panel("Indicaciones enviadas", `<p>${esc(r.indicaciones || "Sin indicaciones especiales.")}</p>`)}${r.valoracion ? panel("Tu calificación", `<p><b>${r.valoracion.nota} de 5</b> ${esc(r.valoracion.comentario)}</p>`) : ""}
      ${panel("Historial", tabla(["Cambio", "Cuándo"], s.eventos.filter((x) => x.entidad === id && EVENTO[x.tipo]).map((x) => [esc(EVENTO[x.tipo]), cuando(x.en)])))}</div></div>`;
  }],
  mascotas: ["Mascotas", "huella", () => cab("Mis mascotas", "La guardería ve estas indicaciones solo cuando tiene una reserva tuya.", btn("mascota", "Agregar mascota", { cls: "pri" }))
    + `<div class="rejilla">${s.mascotas.filter((m) => m.duenoId === yo().id).map((m) => `<section class="panel">${cara(m, "grande")}<h2>${esc(m.nombre)}</h2><p>${esc(m.indicaciones || "Sin indicaciones especiales.")}</p>${btn("mascota", "Editar ficha", { id: m.id })}</section>`).join("")}</div>`],
  ayuda: ["Ayuda", "chat", (id) => (id ? caso(id) : cab("Ayuda", "Escríbenos sobre una reserva, un pago, un reporte o tus datos personales.", btn("caso", "Abrir un caso", { cls: "pri" })) + listaCasos(s.casos.filter((c) => c.solicitanteId === yo().id), "ayuda"))],
};
const EVENTO = { CupoRetenido: "Cupo apartado", PagoIniciado: "Pago iniciado", ReservaConfirmada: "Reserva confirmada", RetencionVencida: "Tiempo de pago vencido", CancelacionSolicitada: "Cancelación solicitada", CancelacionRechazada: "Cancelación rechazada", ReservaCancelada: "Reserva cancelada", JornadaIniciada: "Llegó a la guardería", ReportePublicado: "Reporte publicado", ReporteRectificado: "Reporte corregido", ReservaCompletada: "Entregada a su familia", ReembolsoSolicitado: "Devolución solicitada", ReembolsoConfirmado: "Devolución confirmada", ReembolsoRechazado: "Devolución rechazada" };
const listaCasos = (cs, ruta) => `<section class="panel"><div class="lista">${[...cs].reverse().map((c) => `<a class="fila" href="#/${ruta}/${c.id}"><span class="inicial">${esc(c.tipo[0])}</span><span><b>${esc(c.asunto)}</b><br><span class="suave chico">${esc(c.codigo)} · ${esc(c.tipo)} · ${cuando(c.abiertoEn)}</span></span>${chipCaso(c)}</a>`).join("") || vacio("No hay casos.")}</div></section>`;
function caso(id) {
  const c = D.verCaso(s, yo(), id); const at = yo().rol === "atencion"; const r = c.reservaId && uno("reservas", c.reservaId); const abierto = c.estado !== "resuelto";
  return `${cab(c.asunto, `${c.codigo} · ${c.tipo}`, [at && abierto && btn("escalar", "Escalar a la guardería", { id, cls: "peligro" }), at && abierto && btn("resolver", "Resolver", { id, cls: "pri" }), !abierto && btn("reabrir", "Reabrir", { id })].filter(Boolean).join(""))}
    <div class="dos">${panel("Conversación", D.mensajesVisibles(yo(), c).map((m) => `<div class="msj ${m.visible ? (m.autor === yo().nombre ? "mio" : "") : "interna"}"><small>${esc(m.autor)} · ${cuando(m.en)}${m.visible ? "" : " · Nota interna"}</small>${esc(m.texto)}</div>`).join("") + (abierto ? `<div>${btn("responder", "Escribir mensaje", { id, cls: "pri" })}</div>` : ""))}
    <div class="columna">${panel("Caso", datos([["Estado", c.estado], ["Responsable", c.responsable], ...(at ? [["Dueño", uno("cuentas", c.solicitanteId).nombre], ["Prioridad", c.prioridad]] : []), ...(r ? [["Reserva", r.codigo], ["Mascota", mascota(r).nombre], ["Guardería", sede(r).nombre]] : [])]) + (at && r ? `<a class="btn" href="#/reservas/${r.id}">Ver reserva</a>` : ""))}
    ${at && c.escalado ? panel("Escalamiento", datos([["Hora", cuando(c.escalado.en)], ["Se avisó a", c.escalado.receptor], ["Contacto", c.escalado.contacto], ["Próxima acción", c.escalado.accion]]) + `<p>${esc(c.escalado.hechos)}</p>`) : ""}</div></div>`;
}

const jornadas = () => s.reservas.filter((r) => misSedes().includes(r.sedeId));
V.cuidador = {
  jornada: ["Hoy", "huella", (id) => {
    if (id) return detalleJornada(id);
    const hoy = jornadas().filter((r) => franja(r).fecha === D.hoy(s));
    const g = (t, xs, n) => panel(`${t} (${xs.length})`, `<div class="lista">${xs.map((r) => filaR(r, `#/jornada/${r.id}`)).join("") || vacio(n)}</div>`);
    const pend = jornadas().filter((r) => ["en_plazo", "vencido"].includes(D.estadoReporte(s, r)));
    return `${cab("Jornada de hoy", `${fecha(D.hoy(s))} · ${misSedes().map((x) => uno("sedes", x).nombre).join(", ") || "Sin sede asignada"}`)}
      ${pend.length ? panel("Reportes por publicar", `<div class="lista">${pend.map((r) => `<a class="fila" href="#/jornada/${r.id}">${cara(mascota(r))}<span><b>${esc(mascota(r).nombre)}</b><br><span class="suave chico">${fecha(franja(r).fecha)}</span></span>${chipRep(r)}</a>`).join("")}</div>`) : ""}
      <div class="rejilla">${g("Por llegar", hoy.filter((r) => r.estado === "confirmada"), "No hay llegadas pendientes.")}${g("En la guardería", hoy.filter((r) => r.estado === "en_curso"), "Nadie por ahora.")}${g("Ya en casa", hoy.filter((r) => r.estado === "completada"), "Todavía nadie.")}</div>`;
  }],
  reportes: ["Reportes", "lista", () => cab("Reportes de la sede") + panel("Jornadas atendidas", tabla(["Mascota", "Fecha", "Reporte", ""], jornadas().filter((r) => ["en_curso", "completada"].includes(r.estado)).sort(porFecha)
    .map((r) => [esc(mascota(r).nombre), fecha(franja(r).fecha), chipRep(r) || chip("En curso", "ok"), `<a class="btn mini" href="#/jornada/${r.id}">Abrir</a>`])))],
};
function detalleJornada(id) {
  const r = D.verReserva(s, yo(), id); const m = mascota(r); const rep = s.reportes.find((x) => x.reservaId === id);
  const borrador = rep && !rep.publicadoEn; const falta = rep ? D.faltantes(rep) : [];
  const acc = [r.estado === "confirmada" && btn("recibir", "Registrar llegada", { id, cls: "pri" }), r.estado === "en_curso" && btn("entregar", "Registrar salida", { id, cls: "pri" })].filter(Boolean).join("");
  return `${titular(m, cab(m.nombre, `${r.servicio} · ${fecha(franja(r).fecha)} · ${r.codigo}`, acc))}
    ${r.estado === "en_curso" ? panel("¿Qué hace ahora?", `<div class="toques">${D.ACTIVIDADES.map((x, i) => `<button type="button" data-a="actividad" data-id="${id}" data-x="${x}">${ico(["plato", "huella", "luna", "pelota", "gota", "ojo"][i])}${x}</button>`).join("")}</div>`) : ""}
    <div class="dos"><div class="columna">${!rep ? panel("Antes de recibir", "<p>Confirma que es la mascota de la reserva y lee sus indicaciones. Al registrar la llegada empieza la jornada.</p>") : ""}
    ${rep ? panel("Reporte para el dueño", `${rep.publicadoEn ? `<p>${esc(rep.resumen)}</p>${versiones(rep)}` : `<label for="resumen">Resumen del día<textarea id="resumen" placeholder="Cómo comió, descansó y se sintió">${esc(rep.resumen)}</textarea></label>`}
      <div class="fotos">${rep.fotos.map((f) => `<figure>${foto(f)}<figcaption>${f.verificadaEn ? "Foto verificada" : "Sin verificar"}${borrador ? btn("quitarFoto", "Quitar", { id, x: f.id, cls: "mini" }) : ""}</figcaption></figure>`).join("")}</div>
      ${borrador ? `<label for="foto">Agregar foto<input id="foto" type="file" accept="image/jpeg,image/png,image/webp" data-foto="${id}"><span class="ayuda">JPG, PNG o WebP de hasta 10 MB. Muestra a la mascota y evita rostros de personas.</span></label>
      <p class="nota ${falta.length ? "esp" : ""}">${falta.length ? `Para publicar falta ${falta.join(" y ")}.` : "Listo para publicar."}</p><div class="acciones">${btn("resumen", "Guardar borrador", { id })}${btn("publicar", "Publicar reporte", { id, cls: "pri" })}</div>` : `<div>${btn("corregir", "Corregir reporte", { id })}</div>`}`) : ""}</div>
    <div class="columna">${panel("Indicaciones del dueño", `<div class="fila">${cara(m)}<b>${esc(m.nombre)}</b></div><p class="nota esp">${esc(r.indicaciones || "Sin indicaciones especiales.")}</p>`)}
    ${rep ? panel("Actividad", lineaActividades(rep)) + panel("Seguimiento", datos([["Publicado", rep.publicadoEn ? cuando(rep.publicadoEn) : "Borrador"], ["Aviso al dueño", rep.avisadoEn ? cuando(rep.avisadoEn) : "Pendiente"], ["Lo abrió", rep.consultadoEn ? cuando(rep.consultadoEn) : "Todavía no"]])) : ""}</div></div>`;
}

V.sede = {
  cupos: ["Cupos", "agenda", () => {
    const fs = s.franjas.filter((f) => misSedes().includes(f.sedeId) && f.fecha >= D.hoy(s)).sort((a, b) => (a.fecha + a.recurso).localeCompare(b.fecha + b.recurso));
    return cab("Cupos y horarios", "Publica solo la capacidad que puedes atender.", btn("franja", "Publicar franja", { cls: "pri" }))
      + [...new Set(fs.map((f) => f.recurso))].map((x, i) => panel(x, `<div class="hilera" tabindex="0" role="group" aria-label="Próximos días en ${esc(x)}">${fs.filter((f) => f.recurso === x).slice(0, 7).map((f) => { const l = D.libres(s, f); return `<div><b>${fecha(f.fecha)}</b>${casa(f.capacidad, l, i)}<span class="chico suave">${l} de ${f.capacidad} libres</span><div class="acciones"><button type="button" class="btn mini" data-a="cupo" data-id="${f.id}" data-x="-1" aria-label="Quitar un cupo, ${fecha(f.fecha)}">−</button><button type="button" class="btn mini" data-a="cupo" data-id="${f.id}" data-x="1" aria-label="Agregar un cupo, ${fecha(f.fecha)}">+</button></div></div>`; }).join("")}</div>`)).join("")
      + panel("Próximas franjas", tabla(["Fecha", "Espacio", "Horario", "Ocupación", ""], fs.map((f) => [fecha(f.fecha), esc(f.recurso), `${f.inicio} a ${f.fin}`, barra("", D.ocupadas(s, f.id), f.capacidad), btn("capacidad", "Cambiar cupos", { id: f.id, cls: "mini" })])));
  }],
  servicios: ["Precios", "dinero", () => cab("Servicios y precios", "Un precio nuevo vale para las próximas reservas. Las ya tomadas conservan el suyo.", btn("servicio", "Agregar servicio", { cls: "pri" }))
    + `<div class="rejilla">${s.servicios.filter((v) => misSedes().includes(v.sedeId)).map((v) => `<section class="panel"><h2>${esc(v.nombre)}</h2><span class="precio">${dinero(v.precio)}</span><p class="suave">${v.especies.length > 1 ? "Perros y gatos" : v.especies[0] === "perro" ? "Perros" : "Gatos"} · ${esc(v.recurso)}</p><p>${esc(v.condiciones)}</p>${btn("servicio", "Editar", { id: v.id })}</section>`).join("")}</div>`],
  reservas: ["Reservas", "lista", () => cab("Reservas de la sede") + `<section class="panel"><div class="lista">${jornadas().sort(porFecha).map((r) => filaR(r, `#/jornada/${r.id}`)).join("") || vacio("Todavía no hay reservas.")}</div></section>`],
  personal: ["Personal", "gente", () => cab("Personal de la sede", "Cada cuidador ve solo las sedes donde está asignado.", btn("personal", "Asignar cuidador", { cls: "pri" }))
    + panel("Equipo", tabla(["Nombre", "Rol", "Estado", ""], s.personal.filter((p) => misSedes().includes(p.sedeId)).map((p) => [esc(uno("cuentas", p.cuentaId).nombre), p.rol === "sede" ? "Administración" : "Cuidador", p.activo ? chip("Activo", "ok") : chip("Retirado"), p.activo && p.rol === "cuidador" ? btn("retirar", "Retirar acceso", { id: p.id, cls: "mini peligro" }) : ""])))],
  jornada: [null, null, (id) => detalleJornada(id)],
};
V.operaciones = {
  aliados: ["Aliados", "casa", () => cab("Red de aliados", "Una sede nueva queda en revisión y no se ofrece hasta habilitarla.", btn("aliado", "Registrar aliado", { cls: "pri" }))
    + panel("Sedes", tabla(["Sede", "Sector", "Contacto", "Estado", ""], s.sedes.map((x) => [`<b>${esc(x.nombre)}</b>`, esc(x.direccion), esc(x.contacto), { activa: chip("Activa", "ok"), pausada: chip("Pausada", "mal"), en_revision: chip("En revisión", "esp") }[x.estado], x.estado === "activa" ? btn("sede", "Pausar", { id: x.id, x: "pausada", cls: "mini peligro" }) : btn("sede", "Habilitar", { id: x.id, x: "activa", cls: "mini" })])))
    + panel("Historial de cambios", tabla(["Sede", "Cambio", "Motivo o evidencia", "Responsable", "Cuándo"], s.eventos.filter((e) => ["AliadoRegistrado", "SedeHabilitada", "SedePausada"].includes(e.tipo)).reverse().map((e) => [esc(uno("sedes", e.entidad)?.nombre), { AliadoRegistrado: "Registrada", SedeHabilitada: "Habilitada", SedePausada: "Pausada" }[e.tipo], esc(e.detalle), esc(e.actor), cuando(e.en)])))],
  reservas: ["Reservas", "agenda", () => cab("Reservas", "Las retenciones vencidas ya no ocupan cupo; aquí se cierran.", btn("vencidas", "Cerrar retenciones vencidas", { cls: "pri" }) + btn("adelantar", "Demo: adelantar 15 min"))
    + panel("Todas las reservas", tabla(["Código", "Mascota", "Sede", "Fecha", "Estado"], [...s.reservas].sort(porFecha).map((r) => [esc(r.codigo), esc(mascota(r).nombre), esc(sede(r).nombre), fecha(franja(r).fecha), chipR(r)])))],
  seguimiento: ["Seguimiento", "alerta", () => {
    const pend = s.reservas.filter((r) => ["en_plazo", "vencido"].includes(D.estadoReporte(s, r)));
    const hoy = s.franjas.filter((f) => f.fecha === D.hoy(s));
    return cab("Seguimiento del día") + `<div class="dos">${panel("Reportes sin publicar", tabla(["Mascota", "Sede", "Salida", "Estado"], pend.map((r) => [esc(mascota(r).nombre), esc(sede(r).nombre), cuando(r.completadaEn), chipRep(r)]), "Todos los reportes están publicados."))}
      ${panel("Ocupación de hoy", `<div class="hilera" tabindex="0" role="group" aria-label="Sedes">${hoy.map((f, i) => `<div><b>${esc(sede(f).nombre)}</b>${casa(f.capacidad, D.libres(s, f), i)}<span class="chico suave">${esc(f.recurso)}: ${D.ocupadas(s, f.id)} de ${f.capacidad} en uso</span></div>`).join("")}</div>`)}</div>
      <div class="dos">${panel("Solicitudes sin cupo", tabla(["Sede", "Fecha pedida", "Cuándo"], s.sinCupo.map((x) => [esc(sede(x).nombre), fecha(franja(x).fecha), cuando(x.en)]), "Nadie se ha quedado sin cupo."))}
      ${servicios ? "" : panel("Origen de clientes", tabla(["Canal", "Clientes con primera jornada"], Object.entries(Object.groupBy(s.origenes, (o) => o.canal)).map(([k, v]) => [esc(k), String(v.length)])))}</div>`;
  }],
};
V.atencion = {
  casos: ["Casos", "chat", (id) => (id ? caso(id) : cab("Casos de atención", "Los urgentes aparecen primero.") + listaCasos([...s.casos].sort((a, b) => (a.prioridad === "urgente" && a.estado !== "resuelto") - (b.prioridad === "urgente" && b.estado !== "resuelto") || a.abiertoEn - b.abiertoEn), "casos"))],
  cancelaciones: ["Cancelaciones", "agenda", () => {
    const xs = s.reservas.filter((r) => r.cancelacion);
    return cab("Cancelaciones", "Aprobar libera el cupo. La devolución la tramita Finanzas.") + panel("Solicitudes", tabla(["Reserva", "Fecha", "Motivo", "Estado", ""], xs.map((r) => [`<a href="#/reservas/${r.id}">${esc(r.codigo)}</a>`, fecha(franja(r).fecha), esc(r.cancelacion.motivo), chip(r.cancelacion.estado, { pendiente: "esp", aprobada: "ok", rechazada: "mal" }[r.cancelacion.estado]), r.cancelacion.estado === "pendiente" ? btn("resolverCancelacion", "Resolver", { id: r.id, cls: "mini" }) : esc(r.cancelacion.respuesta)])));
  }],
  reservas: ["Reservas", "lista", (id) => {
    if (!id) return cab("Reservas") + `<section class="panel"><div class="lista">${[...s.reservas].sort(porFecha).map((r) => filaR(r, `#/reservas/${r.id}`)).join("")}</div></section>`;
    const r = D.verReserva(s, yo(), id); const p = D.pagoDe(s, id); let rep; try { rep = D.verReporte(s, yo(), id); } catch { /* sin publicar */ }
    return cab(`${mascota(r).nombre} en ${sede(r).nombre}`, `${r.codigo} · ${fecha(franja(r).fecha)}`, ["retenida", "confirmada"].includes(estado(r)) && r.cancelacion?.estado !== "pendiente" ? btn("cancelar", "Registrar cancelación", { id }) : "")
      + `<div class="dos">${panel("Reporte", rep ? `<p>${esc(rep.resumen)}</p>${lineaActividades(rep)}` : vacio("Sin reporte publicado."))}${panel("Datos", datos([["Estado", ESTADO[estado(r)][0]], ["Dueño", uno("cuentas", r.duenoId).nombre], ["Precio", dinero(r.precio)], ["Pago", p?.estado === "capturado" ? "Cobrado" : "Sin cobrar"], ["Devuelto o en trámite", dinero(p ? D.devuelto(s, p.id) : 0)]]))}</div>`;
  }],
};
V.finanzas = {
  cobros: ["Cobros", "dinero", () => cab("Cobros", "Los avisos repetidos, sin firma válida o con otro importe no confirman reservas.", btn("simular", "Demo: simular aviso"))
    + panel("Pagos", tabla(["Reserva", "Importe", "Comisión", "Pasarela", "Estado", ""], [...s.pagos].reverse().map((p) => { const r = uno("reservas", p.reservaId); return [esc(r.codigo), dinero(p.importe), dinero(Math.round(p.importe * r.comisionPb / 10000)), p.tarifa == null ? "Pendiente" : dinero(p.tarifa), chip(p.estado === "capturado" ? "Cobrado" : "Pendiente", p.estado === "capturado" ? "ok" : "esp"),
      p.estado === "capturado" ? `<div class="acciones">${btn("devolver", "Devolver", { id: p.id, cls: "mini" })}${r.estado === "completada" ? btn("costo", r.costoAtencion == null ? "Falta costo" : "Costo", { id: r.id, cls: "mini" }) : ""}</div>` : ""]; })))
    + panel("Avisos recibidos", tabla(["Evento", "Resultado", "Cuándo"], [...s.avisos].reverse().map((a) => [esc(a.eventoId.slice(0, 13)), esc(AVISO[a.resultado]), cuando(a.en)])))],
  devoluciones: ["Devoluciones", "lista", () => cab("Devoluciones", "La suma devuelta nunca supera lo cobrado.") + panel("Solicitudes a la pasarela", tabla(["Reserva", "Importe", "Motivo", "Estado", ""], [...s.reembolsos].reverse().map((x) => [esc(uno("reservas", uno("pagos", x.pagoId).reservaId).codigo), dinero(x.importe), esc(x.motivo), chip(x.estado, { pendiente: "esp", confirmado: "ok", rechazado: "mal" }[x.estado]), x.estado === "pendiente" ? `<div class="acciones">${btn("cerrarDev", "Confirmada", { id: x.id, x: "1", cls: "mini" })}${btn("cerrarDev", "Rechazada", { id: x.id, cls: "mini peligro" })}</div>` : ""])))
    + panel("Canceladas con pago sin devolver", tabla(["Reserva", "Cobrado", "Devuelto o en trámite", ""], s.reservas.filter((r) => ["cancelada", "vencida"].includes(estado(r))).map((r) => [r, D.pagoDe(s, r.id)]).filter(([, p]) => p?.estado === "capturado" && D.devuelto(s, p.id) < p.importe).map(([r, p]) => [esc(r.codigo), dinero(p.importe), dinero(D.devuelto(s, p.id)), btn("devolver", "Devolver", { id: p.id, cls: "mini" })]), "No hay casos pendientes."))],
  conciliacion: ["Conciliación", "grafico", () => cab("Conciliación", "Compara cada cobro con el extracto de la pasarela.", btn("conciliar", "Registrar diferencias", { cls: "pri" }))
    + panel("Diferencias", tabla(["Reserva", "Tipo", "Detalle", "Estado", ""], [...s.diferencias].reverse().map((d) => [esc(uno("reservas", uno("pagos", d.pagoId).reservaId).codigo), esc(d.tipo), esc(d.resolucion || d.detalle), d.resueltaEn ? chip("Resuelta", "ok") : chip("Abierta", "mal"), d.resueltaEn ? "" : btn("resolverDif", "Resolver", { id: d.id, cls: "mini" })]), "No hay diferencias registradas."))
    + panel("Extracto", tabla(["Referencia", "Extracto", "Registro interno", "Resultado"], D.conciliar(s).map((f) => [esc(f.referencia), f.importe == null ? "No aparece" : dinero(f.importe), f.pago ? dinero(f.pago.importe) : "No existe", chip(f.resultado, f.resultado === "Cuadrado" ? "ok" : f.resultado === "Fila repetida" ? "esp" : "mal")])))],
  liquidaciones: ["Liquidaciones", "casa", () => cab("Liquidaciones", "Entran solo jornadas completadas con cobro revisado.")
    + `<div class="rejilla">${s.sedes.filter((x) => x.estado !== "en_revision").map((x) => { const ps = D.partidasPendientes(s, x.id); return `<section class="panel"><h2>${esc(x.nombre)}</h2><span class="precio">${dinero(ps.reduce((t, y) => t + y.neto, 0))}</span><p class="suave">${ps.length} partidas por liquidar</p>${ps.length ? btn("liquidar", "Preparar liquidación", { id: x.id, cls: "pri" }) : ""}</section>`; }).join("")}</div>`
    + [...s.liquidaciones].reverse().map((l) => panel(`${l.codigo} · ${sede(l).nombre}`, tabla(["Reserva", "Tipo", "Importe", "Para el aliado"], l.partidas.map((p) => [esc(p.reserva), p.tipo, dinero(p.bruto), dinero(p.neto)])) + `<div class="cab"><span class="precio">${dinero(l.neto)}</span><div class="acciones">${l.estado === "borrador" ? btn("aprobarLiq", "Aprobar", { id: l.id, cls: "pri" }) : l.estado === "aprobada" && l.neto > 0 ? btn("transferir", "Registrar transferencia", { id: l.id, cls: "pri" }) : ""}</div></div>${l.referencia ? `<p class="suave">Referencia ${esc(l.referencia)}, ${cuando(l.pagadaEn)}</p>` : ""}`, chip(l.estado, l.estado === "pagada" ? "ok" : "esp"))).join("")],
};
const AVISO = { confirmada: "Reserva confirmada", repetido: "Repetido: sin efecto", firma_invalida: "Firma no válida: sin cambios", importe_distinto: "Importe distinto: en revisión", pago_tardio: "Pago tardío: en revisión", ya_aplicado: "El pago ya estaba aplicado" };
V.datos = {
  calidad: ["Calidad", "alerta", () => cab("Calidad de datos", "Una incidencia se cierra cuando la fuente se corrige y la regla vuelve a medir.", btn("reglas", "Ejecutar reglas", { cls: "pri" }))
    + panel("Reglas", tabla(["Regla", "Evaluados", "Fallos", "Última medición"], D.REGLAS.map((g) => { const e = s.ejecuciones.findLast((x) => x.regla === g.codigo); return [`<b>${g.codigo}</b> ${esc(g.nombre)}`, e ? String(e.evaluados) : "Sin medir", e ? String(e.fallos) : "Sin medir", e ? cuando(e.en) : "Nunca"]; })))
    + panel("Incidencias", tabla(["Regla", "Reserva", "Corrige", "Estado"], [...s.incidencias].reverse().map((i) => [esc(i.regla), esc(uno("reservas", i.reservaId).codigo), esc(i.duenoDato), chip(i.estado, i.estado === "abierta" ? "mal" : "ok")]), "Ejecuta las reglas para buscar fallos."))],
  eventos: ["Eventos", "lista", () => cab("Eventos", "Procesar dos veces el mismo evento no cambia los indicadores.") + panel("Bandeja", tabla(["Evento", "Origen", "Cuándo", "Estado", ""], [...s.eventos].reverse().slice(0, 40).map((e) => { const p = uno("procesados", e.id); return [esc(e.tipo), esc(e.entidad.slice(0, 8)), cuando(e.en), p ? chip(p.resultado === "aplicado" ? "Aplicado" : "En revisión", p.resultado === "aplicado" ? "ok" : "esp") : chip("Sin procesar"), btn("evento", p ? "Reenviar" : "Procesar", { id: e.id, cls: "mini" })]; })))],
  indicadores: ["Indicadores", "grafico", () => tablero(false)],
};
V.tecnologia = {
  cambios: ["Versiones", "codigo", () => cab("Cambios y versiones", "Una prueba obligatoria fallida bloquea la promoción.", '<a class="btn" href="laboratorio.html">Laboratorio de fallos</a>' + btn("cambio", "Registrar cambio", { cls: "pri" }))
    + `<div class="rejilla">${[...s.cambios].reverse().map((c) => `<section class="panel"><div class="cab"><h2>${esc(c.titulo)}</h2>${chip(c.ambiente, c.ambiente === "Producción" ? "ok" : "esp")}</div><p class="suave">${esc(c.referencia)} · versión ${esc(c.version)}</p><dl>${Object.entries(D.PRUEBAS).map(([k, t]) => `<div><dt>${t}</dt><dd>${c.pruebas[k] ? chip("Pasa", "ok") : chip("Falla", "mal")}</dd></div>`).join("")}</dl>
      <div class="acciones">${c.ambiente !== "Producción" ? btn("promover", "Promover", { id: c.id, cls: "pri" }) : ""}${c.ambiente !== "Integración" ? btn("revertir", "Revertir", { id: c.id, cls: "peligro" }) : ""}</div>${c.historial.map((h) => `<p class="chico"><b>${esc(h.ambiente)}</b>, ${cuando(h.en)}<br>${esc(h.evidencia)}</p>`).join("")}</section>`).join("")}</div>`],
  accesos: ["Accesos", "gente", () => cab("Accesos del equipo", "Cada acceso tiene rol, alcance y, si aplica, vencimiento.", btn("acceso", "Dar acceso", { cls: "pri" })) + panel("Cuentas internas", tabla(["Nombre", "Rol", "Alcance", "Vence"], s.cuentas.filter((c) => c.rol !== "dueno").map((c) => [esc(c.nombre), esc(ROL[c.rol]), esc(c.alcance || "Datos de ejemplo"), c.venceEl ? fecha(c.venceEl) : "Sin fecha"])))],
  respaldos: ["Respaldos", "lista", () => cab("Pruebas de restauración", "Objetivos iniciales: recuperar en 4 horas y perder como máximo 24.", btn("restaurar", "Registrar prueba", { cls: "pri" })) + panel("Pruebas", tabla(["Copia", "Recuperación", "Datos perdidos", "Resultado", "Cuándo"], [...s.restauraciones].reverse().map((x) => [esc(x.copia), `${x.rto} h`, `${x.rpo} h`, chip(x.resultado, x.resultado === "correcta" ? "ok" : "mal"), cuando(x.en)]), "Sin pruebas. Se necesita una correcta para llegar a producción."))],
};
function tablero(conCalculadora) {
  const i = D.indicadores(s);
  return cab(conCalculadora ? "Resultados del piloto" : "Indicadores", "Calculado con los datos de este navegador, que son de ejemplo.")
    + cifras([[porc(i.usados, i.ofrecidos), `Ocupación: ${i.usados} de ${i.ofrecidos} cupos`], [porc(i.reportesATiempo, i.reportesMedidos), `Reportes a tiempo: ${i.reportesATiempo} de ${i.reportesMedidos}`], [i.medibles ? dinero(i.margen / i.medibles) : "Sin datos", `Margen medio, en ${i.medibles} de ${i.completas} jornadas con costo`], [porc(i.repiten, i.cohorte), `Repiten en 30 días: ${i.repiten} de ${i.cohorte} clientes medibles`]])
    + (conCalculadora ? panel("¿Cuántas reservas hacen falta?", `<div class="calc" id="calc">${[["precio", "Precio (USD)", 12], ["comision", "Comisión (%)", 15], ["pasarela", "Pasarela (%)", 5.75], ["variable", "Atención y ajustes (USD)", 0.38], ["fijo", "Costo fijo al mes (USD)", 185.18], ["cupos", "Cupos al mes", 264]].map(([n, t, v]) => `<label>${t}<input id="c-${n}" type="number" step="any" min="0" value="${v}"></label>`).join("")}</div><div id="calc-res" class="nota" aria-live="polite"></div><label for="c-esperadas">Mueve el punto: reservas que esperas al mes<input id="c-esperadas" type="range" min="0" max="600" value="180"></label><p><b id="recta-res"></b></p><div id="recta"></div>`) : "")
    + panel("Ocupación por sede, hasta hoy", s.sedes.filter((x) => x.estado !== "en_revision").map((x) => { const fs = s.franjas.filter((f) => f.sedeId === x.id && f.fecha <= D.hoy(s)); return barra(x.nombre, fs.reduce((t, f) => t + D.ocupadas(s, f.id), 0), fs.reduce((t, f) => t + f.capacidad, 0)); }).join(""));
}
function calcular() {
  if (!$("calc")) return;
  const v = Object.fromEntries(["precio", "comision", "pasarela", "variable", "fijo", "cupos"].map((n) => [n, Number($(`c-${n}`).value)]));
  const { aporte, reservas } = D.equilibrio(v);
  $("calc-res").innerHTML = reservas == null ? "<b>No hay punto de equilibrio</b> con estos valores: cada reserva deja pérdida o cero."
    : `<b class="precio">${reservas} reservas al mes</b><br>Cada una aporta ${aporte.toLocaleString("es-EC", { style: "currency", currency: "USD" })}. ${v.cupos >= reservas ? `Equivale al ${(reservas / v.cupos * 100).toLocaleString("es-EC", { maximumFractionDigits: 1 })} % de los cupos.` : "Los cupos no alcanzan para llegar a ese número."}`;
  rectaEquilibrio(v, aporte, reservas);
}
V.direccion = {
  resultados: ["Resultados", "grafico", () => tablero(true)],
  decisiones: ["Decisiones", "lista", () => cab("Decisiones", "Sin responsable, una decisión queda como borrador.", btn("decision", "Registrar decisión", { cls: "pri" })) + `<div class="rejilla">${[...s.decisiones].reverse().map((d) => `<section class="panel"><div class="cab"><h2>${esc(d.tema)}</h2>${chip(d.estado, d.estado === "borrador" ? "esp" : "ok")}</div><p>${esc(d.acuerdo)}</p><p class="suave chico">${esc(d.contexto)}</p>${datos([["Responsable", d.responsable || "Falta"], ["Se revisa", d.revisar ? fecha(d.revisar) : "Sin fecha"]])}</section>`).join("")}</div>`],
  riesgos: ["Riesgos", "alerta", () => cab("Riesgos del piloto", "Ordenados por probabilidad e impacto.", btn("riesgo", "Agregar riesgo", { cls: "pri" })) + panel("Registro", tabla(["Riesgo", "Nivel", "Señal para actuar", "Respuesta", "Revisión", ""], [...s.riesgos].sort((a, b) => b.probabilidad * b.impacto - a.probabilidad * a.impacto).map((r) => [`<b>${esc(r.nombre)}</b><br>${chip(r.estado, { disparado: "mal", cerrado: "ok" }[r.estado] || "esp")}`, `${r.probabilidad * r.impacto} de 25`, esc(r.disparador), `${esc(r.mitigacion)} (${esc(r.responsable)})`, r.revisar < D.hoy(s) && r.estado !== "cerrado" ? chip(`Vencida: ${fecha(r.revisar)}`, "mal") : fecha(r.revisar), btn("riesgo", "Actualizar", { id: r.id, cls: "mini" })])))],
  acuerdos: ["Acuerdos", "agenda", () => cab("Acuerdos de reunión", "Se cierran solo con comprobante.", btn("acuerdo", "Agregar acuerdo", { cls: "pri" })) + panel("Pendientes y cumplidos", tabla(["Acción", "Responsable", "Plazo", "Estado", ""], [...s.acuerdos].sort((a, b) => a.plazo.localeCompare(b.plazo)).map((x) => [esc(x.accion), esc(x.responsable), fecha(x.plazo), x.estado === "cumplido" ? chip("Cumplido", "ok") : x.plazo < D.hoy(s) ? chip("Vencido", "mal") : chip("Pendiente", "esp"), x.estado === "cumplido" ? esc(x.evidencia) : btn("cerrarAcuerdo", "Cerrar", { id: x.id, cls: "mini" })])))],
};
const ROL = { dueno: "Dueño de mascota", cuidador: "Cuidador", sede: "Administración de guardería", operaciones: "Operaciones y aliados", atencion: "Atención al cliente", finanzas: "Finanzas", datos: "Datos y calidad", tecnologia: "Tecnología", direccion: "Dirección" };

if (servicios) { delete V.dueno.ayuda; delete V.atencion.casos; }

// ---------------- Formularios ----------------
function campo(c) {
  const at = `id="d-${c.n}" name="${c.n}" ${c.req === false ? "" : "required"} ${c.x || ""}`;
  const ay = c.ayuda ? `<span class="ayuda">${esc(c.ayuda)}</span>` : "";
  if (c.t === "check") return `<label class="marca-campo"><input type="checkbox" ${at}><span>${esc(c.l)}</span></label>`;
  const cont = c.t === "area" ? `<textarea ${at}>${esc(c.v)}</textarea>` : c.t === "sel" ? `<select ${at}>${c.o.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${v === c.v ? "selected" : ""}>${esc(t)}</option>`; }).join("")}</select>` : `<input type="${c.t || "text"}" ${at} value="${esc(c.v)}">`;
  return `<label>${esc(c.l)}${c.req === false ? " (opcional)" : ""}${cont}${ay}</label>`;
}
function pedir(titulo, campos, boton, fn, { intro = "", listo = "Guardado." } = {}) {
  const d = $("dialogo");
  d.innerHTML = `<form><h2 id="dialogo-titulo">${esc(titulo)}</h2>${intro}${campos.map(campo).join("")}<p class="falla" role="alert"></p><div class="acciones"><button class="btn pri">${esc(boton)}</button><button type="button" class="btn" data-cerrar>Volver</button></div></form>`;
  d.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const enviar = d.querySelector(".btn.pri"); const f = e.target;
    enviar.disabled = true;
    try {
      const v = Object.fromEntries(new FormData(f));
      const res = await hacer((st) => fn(st, v));
      if (f.isConnected) d.close();
      pintar();
      avisar(typeof listo === "function" ? listo(res) : listo);
    } catch (x) { if (f.isConnected && d.open) f.querySelector(".falla").textContent = x.message; else avisar(x.message, true); }
    enviar.disabled = false;
  };
  d.showModal();
}
let relojAviso;
function avisar(t, mal) {
  if (!t) return;
  $("aviso").className = mal ? "mal" : ""; $("aviso").textContent = t;
  clearTimeout(relojAviso); relojAviso = setTimeout(() => { $("aviso").textContent = ""; }, 4500);
}
const directo = async (fn, listo) => { const x = await hacer(fn); pintar(); avisar(typeof listo === "function" ? listo(x) : listo); };
const enviarAviso = (st, p, extra = {}) => D.procesarAviso(st, { eventoId: D.id(), pagoId: p.id, importe: p.importe, firmaValida: true, ...extra });

const A = {
  entrar: async (id) => { $("aviso").textContent = ""; if (servicios) await servicios.ejemplo(id); else sessionStorage.setItem(SOY, id); location.hash = "#/"; pintar(); },
  ingresar: () => pedir("Entrar con mi correo", [{ n: "correo", l: "Correo", t: "email", x: 'autocomplete="username"' }, { n: "clave", l: "Contraseña", t: "password", x: 'autocomplete="current-password"' }], "Entrar", (st, v) => servicios.entrar(v), { listo: "" }),
  salir: async () => { if (servicios) await servicios.salir(); else sessionStorage.setItem(SOY, ""); location.hash = "#/"; pintar(); },
  animar: () => { localStorage.setItem("huellitas-animar", quieto() ? "si" : "no"); marcarQuieto(); pintar(); },
  historia: (id) => { const r = uno("reservas", id); verHistoria(D.verReporte(s, yo(), id), mascota(r), sede(r).nombre); },
  conectar: () => {
    const d = $("dialogo");
    d.innerHTML = `<form method="dialog"><h2 id="dialogo-titulo">Conectar un teléfono</h2>${sala
      ? `${QR.svg(sala.enlace)}<p>Conéctalo al mismo wifi y escanea el código. Todos verán los mismos datos al momento.</p>`
      : "<p>Abre el archivo <b>Iniciar Huellitas.cmd</b>, dentro de la carpeta <b>web</b>. Desde ahí, este botón muestra un código QR para entrar.</p>"}<div class="acciones"><button class="btn pri">Listo</button></div></form>`;
    d.showModal();
  },
  reiniciar: () => pedir("Reiniciar los datos de ejemplo", [], "Borrar y reiniciar", () => { s = datosEjemplo(); }, { intro: `<p>Se borra todo lo registrado en ${sala ? "todas las pantallas" : "este navegador"}, incluidas las fotos.</p>`, listo: "Datos de ejemplo restaurados." }),
  registro: () => pedir("Crear cuenta de dueño", [{ n: "nombre", l: "Nombre y apellido" }, { n: "correo", l: "Correo", t: "email", ayuda: `Usa un nombre y un correo inventados: ${servicios ? "es una demostración" : sala ? "los verán los demás teléfonos conectados" : "esta versión guarda los datos solo en tu navegador"}.` }, ...(servicios ? [{ n: "clave", l: "Contraseña", t: "password", x: 'minlength="8" autocomplete="new-password"', ayuda: "Al menos 8 caracteres. No repitas una que ya uses." }] : []), { n: "canal", l: "¿Cómo nos conociste?", t: "sel", req: false, o: [["", "Prefiero no decir"], "Recomendación", "Instagram", "Facebook", "Guardería", "Otro"] }, { n: "consentimiento", l: "Acepto que mis datos y los de mi mascota se usen para reservar, cuidar y cobrar el servicio.", t: "check" }], "Crear cuenta",
    (st, v) => { const c = D.registrarCuenta(st, { ...v, consentimiento: !!v.consentimiento }); if (!servicios) sessionStorage.setItem(SOY, c.id); }, { listo: "Cuenta creada. Registra a tu mascota para reservar." }),
  mascota: (id) => { const m = id ? uno("mascotas", id) : {}; pedir(id ? `Editar a ${m.nombre}` : "Registrar mascota", [{ n: "nombre", l: "Nombre", v: m.nombre }, { n: "especie", l: "Es", t: "sel", v: m.especie, o: [["perro", "Perro"], ["gato", "Gato"]] }, { n: "color", l: "Color para su dibujo", t: "color", v: m.color || "#c98a4b" }, { n: "indicaciones", l: "Indicaciones de cuidado", t: "area", v: m.indicaciones, req: false, ayuda: "Comida, medicación, miedos o alergias. No cambia las reservas ya hechas." }], "Guardar", (st, v) => { D.guardarMascota(st, yo(), { ...v, id }); }); },
  reservar: (fid, x) => {
    const [vid, mid] = x.split("|"); const v = uno("servicios", vid); const f = uno("franjas", fid); const clave = D.id(); const precioVisto = v.precio;
    pedir("Confirma tu reserva", [], "Apartar cupo", (st) => D.solicitarReserva(st, yo(), { mascotaId: mid, franjaId: fid, servicioId: vid, clave, precioVisto }), {
      intro: datos([["Mascota", uno("mascotas", mid).nombre], ["Guardería", sede(f).nombre], ["Fecha", fecha(f.fecha)], ["Horario", `${f.inicio} a ${f.fin}`], ["Precio final", dinero(v.precio)]]) + `<p class="nota">${esc(v.condiciones)}</p>`,
      listo: (r) => { if (!r) return "Ya no hay cupos para ese día. Registramos tu interés."; location.hash = `#/reservas/${r.id}`; return "Cupo apartado por 15 minutos."; } });
  },
  pagar: (id) => { const r = uno("reservas", id); pedir("Pagar reserva", [], `Simular pago de ${dinero(r.precio)}`, (st) => enviarAviso(st, D.iniciarPago(st, yo(), id)), { intro: `${datos([["Reserva", r.codigo], ["Importe", dinero(r.precio)]])}<p class="nota esp">Pago simulado: no se cobra nada ni se piden datos de tarjeta. En la versión real se abrirá la pasarela.</p>`, listo: (x) => AVISO[x] }); },
  cancelar: (id) => pedir("Cancelar reserva", [{ n: "motivo", l: "Motivo", t: "area" }], "Enviar solicitud", (st, v) => D.pedirCancelacion(st, yo(), id, v.motivo), { intro: "<p>Si ya está pagada, Atención revisa la solicitud. El cupo se mantiene hasta la respuesta.</p>", listo: "Solicitud registrada." }),
  valorar: (id) => pedir("Calificar jornada", [{ n: "nota", l: "Calificación", t: "sel", v: "5", o: [["5", "5, excelente"], ["4", "4, buena"], ["3", "3, regular"], ["2", "2, mala"], ["1", "1, muy mala"]] }, { n: "comentario", l: "Comentario", t: "area", req: false }], "Enviar", (st, v) => D.valorar(st, yo(), id, v.nota, v.comentario), { listo: "Gracias por calificar." }),
  caso: (id) => pedir("Abrir un caso", [{ n: "tipo", l: "Motivo", t: "sel", o: ["Reporte", "Pago", "Cancelación", "Cuidado de mi mascota", "Mis datos personales", "Consulta"] }, { n: "reservaId", l: "Reserva", t: "sel", req: false, v: id, o: [["", "Ninguna"], ...s.reservas.filter((r) => r.duenoId === yo().id).sort(porFecha).map((r) => [r.id, `${r.codigo}, ${mascota(r).nombre}, ${fecha(franja(r).fecha)}`])] }, { n: "asunto", l: "Asunto" }, { n: "detalle", l: "Cuéntanos qué pasó", t: "area" }], "Enviar", (st, v) => D.abrirCaso(st, yo(), v), { listo: (c) => { location.hash = `#/ayuda/${c.id}`; return `Caso ${c.codigo} abierto.`; } }),
  responder: (id) => pedir("Escribir mensaje", [{ n: "m", l: "Mensaje", t: "area" }, ...(yo().rol === "atencion" ? [{ n: "tipo", l: "Quién lo ve", t: "sel", o: [["1", "El dueño y el equipo"], ["", "Solo el equipo (nota interna)"]] }] : [])], "Enviar", (st, v) => D.responderCaso(st, yo(), id, v.m, v.tipo), { listo: "Mensaje enviado." }),
  escalar: (id) => pedir("Escalar a la guardería", [{ n: "hechos", l: "Qué ocurrió", t: "area" }, { n: "receptor", l: "A quién se avisó" }, { n: "contacto", l: "Resultado del contacto", t: "sel", o: ["Contestó", "No contestó, se usó un canal alterno"] }, { n: "accion", l: "Próxima acción y hora" }], "Escalar", (st, v) => D.escalarCaso(st, yo(), id, v), { listo: "Caso marcado como urgente." }),
  resolver: (id) => pedir("Resolver caso", [{ n: "r", l: "Qué se hizo", t: "area", ayuda: "El dueño verá este texto. Si hay una devolución pendiente, dilo aquí." }], "Cerrar caso", (st, v) => D.resolverCaso(st, yo(), id, v.r), { listo: "Caso resuelto." }),
  reabrir: (id) => pedir("Reabrir caso", [{ n: "m", l: "Motivo", t: "area" }], "Reabrir", (st, v) => D.reabrirCaso(st, yo(), id, v.m), { listo: "Caso reabierto." }),
  resolverCancelacion: (id) => pedir("Resolver cancelación", [{ n: "d", l: "Decisión", t: "sel", o: [["1", "Aprobar y liberar el cupo"], ["", "Rechazar y mantener la reserva"]] }, { n: "r", l: "Respuesta para el dueño", t: "area" }], "Guardar decisión", (st, v) => D.resolverCancelacion(st, yo(), id, !!v.d, v.r), { listo: "Cancelación resuelta." }),
  // Cuidado
  recibir: (id) => directo((st) => { D.recibir(st, yo(), id); }, "Llegada registrada."),
  actividad: (id, x) => pedir("Registrar actividad", [{ n: "tipo", l: "Actividad", t: "sel", v: x, o: D.ACTIVIDADES }, { n: "hora", l: "Hora", t: "time", v: hora(D.ahora(s)) }, { n: "detalle", l: "Observación", t: "area", req: false }], "Registrar", (st, v) => { conResumen(st, id); D.registrarActividad(st, yo(), id, v); }, { listo: "Actividad registrada." }),
  resumen: (id) => directo((st) => conResumen(st, id), "Borrador guardado."),
  quitarFoto: (id, x) => directo((st) => { conResumen(st, id); D.quitarFoto(st, yo(), id, x); }, "Foto quitada."),
  publicar: async (id) => { await hacer((st) => conResumen(st, id)); await directo((st) => { D.publicarReporte(st, yo(), id); }, "Reporte publicado. El dueño ya puede verlo."); },
  entregar: (id) => pedir("Registrar salida", [{ n: "a", l: "Quién retira a la mascota" }], "Confirmar entrega", (st, v) => { conResumen(st, id); D.entregar(st, yo(), id, v.a); }, { listo: "Salida registrada." }),
  corregir: (id) => pedir("Corregir reporte", [{ n: "r", l: "Resumen", t: "area", v: s.reportes.find((x) => x.reservaId === id).resumen }, { n: "m", l: "Motivo de la corrección" }], "Publicar corrección", (st, v) => D.corregirReporte(st, yo(), id, v.r, v.m), { intro: "<p>La versión anterior se conserva y el dueño puede verla.</p>", listo: "Corrección publicada." }),
  // Sede y red
  franja: () => pedir("Publicar franja", [selSede(), { n: "recurso", l: "Espacio", t: "sel", o: [...new Set(s.servicios.filter((v) => misSedes().includes(v.sedeId)).map((v) => v.recurso))] }, { n: "fecha", l: "Fecha", t: "date", v: D.hoy(s), x: `min="${D.hoy(s)}"` }, { n: "inicio", l: "Entrada desde", t: "time", v: "08:00" }, { n: "fin", l: "Salida hasta", t: "time", v: "18:00" }, { n: "capacidad", l: "Cupos", t: "number", v: "6" }], "Publicar", (st, v) => { D.publicarFranja(st, yo(), v); }, { listo: "Franja publicada." }),
  cupo: (id, x) => directo((st) => { const f = st.franjas.find((y) => y.id === id); D.publicarFranja(st, yo(), { id, sedeId: f.sedeId, capacidad: f.capacidad + Number(x) }); }),
  capacidad: (id) => { const f = uno("franjas", id); pedir(`Cupos del ${fecha(f.fecha)}`, [{ n: "capacidad", l: "Cupos", t: "number", v: f.capacidad }], "Guardar", (st, v) => { D.publicarFranja(st, yo(), { id, sedeId: f.sedeId, ...v }); }, { listo: "Cupos actualizados." }); },
  servicio: (id) => { const v = id ? uno("servicios", id) : { especies: ["perro"] }; pedir(id ? "Editar servicio" : "Agregar servicio", [selSede(v.sedeId), { n: "nombre", l: "Nombre", v: v.nombre }, { n: "recurso", l: "Espacio que usa", v: v.recurso, ayuda: "Los servicios con el mismo espacio comparten cupos." }, { n: "especie", l: "Recibe", t: "sel", v: v.especies.length > 1 ? "ambas" : v.especies[0], o: [["perro", "Perros"], ["gato", "Gatos"], ["ambas", "Perros y gatos"]] }, { n: "precio", l: "Precio por jornada (USD)", t: "number", v: v.precio ? v.precio / 100 : "", x: 'step="0.01"' }, { n: "condiciones", l: "Condiciones", t: "area", v: v.condiciones }], "Guardar", (st, x) => D.guardarServicio(st, yo(), { ...x, id })); },
  personal: () => pedir("Asignar cuidador", [selSede(), { n: "correo", l: "Correo del cuidador", t: "email", ayuda: "En el ejemplo puedes usar lucia@ejemplo.test." }], "Asignar", (st, v) => D.asignarPersonal(st, yo(), v), { listo: "Cuidador asignado." }),
  retirar: (id) => pedir("Retirar acceso", [], "Retirar", (st) => D.retirarPersonal(st, yo(), id), { intro: "<p>Dejará de ver las jornadas y los reportes de esta sede de inmediato.</p>", listo: "Acceso retirado." }),
  aliado: () => pedir("Registrar aliado", [{ n: "aliado", l: "Negocio" }, { n: "nombre", l: "Nombre de la sede" }, { n: "direccion", l: "Sector en Quevedo" }, { n: "contacto", l: "Contacto responsable" }, { n: "revisor", l: "Quién revisa", v: yo().nombre }], "Registrar", (st, v) => D.altaAliado(st, yo(), v), { listo: "Sede registrada, en revisión." }),
  sede: (id, x) => pedir(x === "activa" ? "Habilitar sede" : "Pausar sede", [{ n: "m", l: x === "activa" ? "Evidencia de verificación" : "Motivo de la pausa", t: "area" }], x === "activa" ? "Habilitar" : "Pausar", (st, v) => D.cambiarSede(st, yo(), id, x, v.m), { intro: x === "activa" ? "" : "<p>No recibirá reservas nuevas. Las vigentes se mantienen.</p>", listo: "Estado actualizado." }),
  vencidas: () => directo((st) => D.liberarVencidas(st), (n) => (n ? `Retenciones cerradas: ${n}.` : "No hay retenciones vencidas.")),
  adelantar: () => directo((st) => { st.desfase += 15 * D.MIN; }, "El reloj de la demo avanzó 15 minutos."),
  // Finanzas
  simular: () => pedir("Simular aviso de la pasarela", [{ n: "pagoId", l: "Pago", t: "sel", o: [...s.pagos].reverse().map((p) => [p.id, `${uno("reservas", p.reservaId).codigo}, ${dinero(p.importe)}`]) }, { n: "caso", l: "Qué llega", t: "sel", o: [["ok", "Aviso válido"], ["dos", "El mismo aviso dos veces"], ["firma", "Firma no válida"], ["importe", "Importe distinto"]] }], "Enviar aviso",
    (st, v) => { const p = st.pagos.find((x) => x.id === v.pagoId); const e = { eventoId: D.id(), ...(v.caso === "firma" ? { firmaValida: false } : v.caso === "importe" ? { importe: p.importe - 100 } : {}) }; const x = enviarAviso(st, p, e); return v.caso === "dos" ? enviarAviso(st, p, e) : x; }, { listo: (x) => AVISO[x] }),
  devolver: (id) => { const p = uno("pagos", id); const clave = D.id(); pedir("Solicitar devolución", [{ n: "importe", l: "Monto (USD)", t: "number", v: (p.importe - D.devuelto(s, id)) / 100, x: 'step="0.01"' }, { n: "motivo", l: "Motivo", t: "area" }], "Solicitar", (st, v) => D.pedirReembolso(st, yo(), { ...v, pagoId: id, clave }), { intro: `<p>Disponible para devolver: <b>${dinero(p.importe - D.devuelto(s, id))}</b>. Queda pendiente hasta la respuesta de la pasarela.</p>`, listo: "Devolución solicitada." }); },
  cerrarDev: (id, x) => directo((st) => D.cerrarReembolso(st, yo(), id, !!x), "Respuesta registrada."),
  costo: (id) => pedir("Costo de atención", [{ n: "m", l: "Minutos dedicados a esta reserva", t: "number", v: "6", x: 'min="0" step="any"' }], "Guardar", (st, v) => D.registrarCosto(st, yo(), id, v.m)),
  conciliar: () => directo((st) => { D.registrarDiferencias(st, yo()); return st.diferencias.filter((d) => !d.resueltaEn).length; }, (n) => `Diferencias abiertas: ${n}.`),
  resolverDif: (id) => pedir("Resolver diferencia", [{ n: "r", l: "Cómo se resolvió y con qué respaldo", t: "area" }], "Resolver", (st, v) => D.resolverDiferencia(st, yo(), id, v.r), { listo: "Diferencia resuelta." }),
  liquidar: (id) => directo((st) => { D.prepararLiquidacion(st, yo(), id); }, "Liquidación en borrador."),
  aprobarLiq: (id) => directo((st) => D.aprobarLiquidacion(st, yo(), id), "Liquidación aprobada."),
  transferir: (id) => pedir("Registrar transferencia", [{ n: "r", l: "Referencia del banco", ayuda: "Solo registra una transferencia ya hecha. Esta pantalla no mueve dinero." }], "Registrar", (st, v) => D.transferirLiquidacion(st, yo(), id, v.r), { listo: "Liquidación pagada." }),
  // Datos y tecnología
  reglas: () => directo((st) => D.ejecutarReglas(st, yo()), "Reglas ejecutadas."),
  evento: (id) => directo((st) => D.procesarEvento(st, st.eventos.find((e) => e.id === id)), (x) => ({ aplicado: "Evento aplicado.", repetido: "Evento repetido: sin efecto.", en_revision: "Versión desconocida: en revisión." }[x])),
  acceso: () => pedir("Dar acceso", [{ n: "nombre", l: "Nombre" }, { n: "correo", l: "Correo", t: "email" }, { n: "rol", l: "Rol", t: "sel", o: ["cuidador", "atencion", "finanzas", "datos", "operaciones"].map((r) => [r, ROL[r]]) }, { n: "alcance", l: "Alcance", ayuda: "Área y sede. Un cuidador necesita además que la sede lo asigne." }, { n: "vence", l: "Vence", t: "date", req: false }], "Dar acceso", (st, v) => D.darAcceso(st, yo(), v), { listo: "Acceso creado." }),
  cambio: () => pedir("Registrar cambio", [{ n: "titulo", l: "Qué cambia" }, { n: "referencia", l: "Referencia de Git", ayuda: "Por ejemplo, PR-16." }, { n: "version", l: "Versión" }, ...Object.entries(D.PRUEBAS).map(([n, l]) => ({ n, l: `Pasa: ${l}`, t: "check", req: false }))], "Registrar", (st, v) => D.registrarCambio(st, yo(), v)),
  promover: (id) => pedir("Promover versión", [{ n: "e", l: "Evidencia de la comprobación", t: "area" }], "Promover", (st, v) => D.promover(st, yo(), id, v.e), { listo: "Versión promovida." }),
  revertir: (id) => pedir("Revertir versión", [{ n: "m", l: "Motivo", t: "area" }], "Revertir", (st, v) => D.revertir(st, yo(), id, v.m), { listo: "Versión revertida." }),
  restaurar: () => pedir("Registrar prueba de restauración", [{ n: "copia", l: "Copia usada" }, { n: "rto", l: "Horas hasta recuperar", t: "number", x: 'min="0" step="any"' }, { n: "rpo", l: "Horas de datos perdidos", t: "number", x: 'min="0" step="any"' }, { n: "completa", l: "Los datos restaurados se comprobaron", t: "check", req: false }], "Registrar", (st, v) => D.registrarRestauracion(st, yo(), v)),
  // Dirección
  decision: () => pedir("Registrar decisión", [{ n: "tema", l: "Tema" }, { n: "contexto", l: "Contexto", t: "area" }, { n: "acuerdo", l: "Acuerdo", t: "area" }, { n: "responsable", l: "Responsable", req: false }, { n: "revisar", l: "Fecha de revisión", t: "date", req: false }], "Registrar", (st, v) => D.registrarDecision(st, yo(), v)),
  riesgo: (id) => { const r = id ? uno("riesgos", id) : { probabilidad: 3, impacto: 3 }; const n5 = 'min="1" max="5"'; pedir(id ? "Actualizar riesgo" : "Agregar riesgo", [{ n: "nombre", l: "Riesgo", v: r.nombre }, { n: "probabilidad", l: "Probabilidad (1 a 5)", t: "number", v: r.probabilidad, x: n5 }, { n: "impacto", l: "Impacto (1 a 5)", t: "number", v: r.impacto, x: n5 }, { n: "disparador", l: "Señal para actuar", v: r.disparador }, { n: "mitigacion", l: "Respuesta", t: "area", v: r.mitigacion }, { n: "responsable", l: "Responsable", v: r.responsable }, { n: "revisar", l: "Próxima revisión", t: "date", v: r.revisar }, { n: "estado", l: "Estado", t: "sel", v: r.estado, o: [["vigilado", "Vigilado"], ["disparado", "Disparado"], ["cerrado", "Cerrado"]] }], "Guardar", (st, v) => D.guardarRiesgo(st, yo(), { ...v, id })); },
  acuerdo: () => pedir("Agregar acuerdo", [{ n: "accion", l: "Acción" }, { n: "responsable", l: "Responsable" }, { n: "plazo", l: "Plazo", t: "date" }], "Agregar", (st, v) => D.guardarAcuerdo(st, yo(), v)),
  cerrarAcuerdo: (id) => pedir("Cerrar acuerdo", [{ n: "e", l: "Comprobante", ayuda: "Enlace, acta o documento que lo demuestra." }], "Cerrar", (st, v) => D.cerrarAcuerdo(st, yo(), id, v.e), { listo: "Acuerdo cumplido." }),
};
const selSede = (v) => ({ n: "sedeId", l: "Sede", t: "sel", v, o: misSedes().map((x) => [x, uno("sedes", x).nombre]) });
// Conserva lo escrito en el resumen aunque se pulse otro botón de la jornada.
const conResumen = (st, id) => { const t = $("resumen"); if (t) D.guardarResumen(st, yo(), id, t.value); };

async function subirFoto(el) {
  const id = el.dataset.foto; const f = el.files[0];
  if (!f) return;
  try {
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 10_485_760) throw new Error("Usa una foto JPG, PNG o WebP de hasta 10 MB.");
    const img = await createImageBitmap(f).catch(() => { throw new Error("No se pudo abrir la foto. El archivo puede estar dañado."); });
    const k = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); // redibujar también quita la ubicación del archivo
    await directo((st) => { conResumen(st, id); D.agregarFoto(st, yo(), id, c.toDataURL("image/jpeg", 0.8), true); }, "Foto verificada y agregada.");
  } catch (e) { avisar(e.message, true); el.value = ""; }
}

// ---------------- Navegación ----------------
const filtro = {};
// En la sala solo reinicia quien está en la computadora, para que nadie borre por accidente.
const REINICIA = !servicios && (!sala || location.hostname === "localhost");
function entrada() {
  const vigentes = servicios ? servicios.ejemplos.map((c) => ({ id: c.cuenta, nombre: c.nombre, rol: c.rol })) : s.cuentas.filter((c) => !c.venceEl || c.venceEl >= D.hoy(s));
  return `<div class="entrada"><section class="portada"><div><p class="logo">${LOGO} Huellitas al Día</p></div><div><h1>Tu mascota, bien cuidada. Tú, al tanto.</h1><p>Reserva guardería en Quevedo y recibe el reporte del día con fotos.</p></div>${escena([["gato", "#7d8794"], ["perro", "#c98a4b"]], true)}</section>
    <main id="principal" class="perfiles" tabindex="-1">${vigentes.length ? `<div><h2>Entra con un perfil de ejemplo</h2><p class="suave">Demostración con personas y guarderías ficticias. Por eso no pide contraseña.</p></div>` : "<div><h2>Entra a tu cuenta</h2></div>"}
    <div>${vigentes.map((c) => `<button type="button" class="perfil" data-a="entrar" data-id="${esc(c.id)}"><span class="inicial" aria-hidden="true">${esc(c.nombre[0])}</span><span><b>${esc(c.nombre)}</b><span class="suave">${esc(ROL[c.rol])}</span></span><span aria-hidden="true">›</span></button>`).join("")}</div>
    <div class="acciones">${btn("registro", "Crear cuenta de dueño", { cls: "pri" })}${servicios ? btn("ingresar", "Entrar con mi correo") : ""}<a class="btn" href="pantallas.html">Dos pantallas en vivo</a><a class="btn" href="laboratorio.html">Laboratorio de fallos</a>${btn("conectar", "Conectar un teléfono")}${REINICIA ? btn("reiniciar", "Reiniciar datos") : ""}${btn("animar", quieto() ? "Activar animaciones" : "Quitar animaciones")}</div></main></div>`;
}
// Solo toca la página si algo cambió: así no se cortan las animaciones ni se pierde lo escrito.
const PARTE = { red: "cuentas y sedes", agenda: "reservas y cupos", cuidado: "jornadas y reportes" };
let puesto; let porPintar = false;
const poner = (html) => { if (html !== puesto) { $("app").innerHTML = html; puesto = html; } };
let rutaPrevia;
function pintar() {
  cargar();
  porPintar = false;
  const u = yo();
  if (u && vistoDe !== u.id) { vistoDe = u.id; visto = novedad(u)?.id; }
  if (!u) { poner(entrada()); document.title = "Huellitas al Día"; rutaPrevia = null; return; }
  const vistas = V[u.rol];
  const [, v, id] = location.hash.split("/");
  const ruta = vistas[v] ? v : Object.keys(vistas)[0];
  let cuerpo;
  try {
    if (u.rol === "dueno" && ruta === "reservas" && id && s.reportes.some((r) => r.reservaId === id && r.publicadoEn && !r.consultadoEn)) Promise.resolve(hacer((st) => D.marcarConsulta(st, u, id))).catch(() => { /* se reintenta al volver a abrir */ });
    cuerpo = vistas[ruta][2](vistas[v] ? id : undefined);
  } catch (e) { cuerpo = cab("No se puede mostrar") + `<p class="nota mal">${esc(e.message)}</p><div><a class="btn" href="#/">Volver al inicio</a></div>`; }
  const foco = document.activeElement?.closest?.("[data-a]")?.dataset;
  const corridas = [...document.querySelectorAll(".hilera")].map((x) => x.scrollLeft);
  const actual = ruta === "jornada" && u.rol === "sede" ? "reservas" : ruta;
  poner(`<div class="app"><aside class="lado"><a class="logo" href="#/">${LOGO}<span>Huellitas al Día</span></a><nav class="menu" aria-label="Principal">${Object.entries(vistas).filter(([, x]) => x[0]).map(([k, x]) => `<a href="#/${k}" ${k === actual ? 'aria-current="page"' : ""}>${ico(x[1])}${x[0]}</a>`).join("")}</nav>
    <div class="cuenta"><span><b>${esc(u.nombre)}</b><br>${esc(ROL[u.rol])}</span><button type="button" data-a="salir">Cambiar perfil</button></div></aside>
    <div><div class="demo ${servicios?.caidos.length ? "caida" : ""}"><span>${servicios ? (servicios.caidos.length ? `Sin respuesta de: ${servicios.caidos.map((x) => PARTE[x]).join(", ")}. Lo demás sigue funcionando.` : "Servicios en marcha, con datos ficticios y pago simulado.") : sala ? (sala.pantallas ? `En vivo: ${sala.pantallas} ${sala.pantallas === 1 ? "pantalla conectada" : "pantallas conectadas"}, con datos ficticios.` : "Sin conexión con la sala. Volviendo a intentar.") : "Demostración: datos ficticios guardados solo en este navegador."}</span><span class="acciones"><button type="button" data-a="animar">${quieto() ? "Activar" : "Quitar"} animaciones</button>${PANTALLA || servicios ? "" : '<button type="button" data-a="conectar">Conectar un teléfono</button>'}${REINICIA ? '<button type="button" data-a="reiniciar">Reiniciar datos</button>' : ""}</span></div><main id="principal" tabindex="-1">${cuerpo}</main></div></div>`);
  document.title = `${vistas[ruta][0] || "Jornada"} · Huellitas al Día`;
  const clave = `${u.id}${location.hash}`;
  if (rutaPrevia && rutaPrevia !== clave) { scrollTo(0, 0); $("principal").focus({ preventScroll: true }); }
  else if (rutaPrevia) {
    document.querySelectorAll(".hilera").forEach((x, i) => { x.scrollLeft = corridas[i] || 0; });
    if (foco) [...document.querySelectorAll("[data-a]")].find((b) => b.dataset.a === foco.a && b.dataset.id === foco.id && b.dataset.x === foco.x)?.focus({ preventScroll: true });
  }
  rutaPrevia = clave;
  reloj(); calcular();
  if ($("dia-rango")) { pararDia(); ponerDia(Number($("dia-rango").value)); }
}
// ---------------- Cambios hechos en otra pantalla ----------------
let visto; let vistoDe;
const NOVEDAD = {
  dueno: { JornadaIniciada: () => "llegó a la guardería", ActividadRegistrada: (e) => Vivo.HACE[e.detalle], ReportePublicado: () => "ya tiene su historia del día", ReservaCompletada: () => "va de vuelta a casa" },
  cuidador: { ReservaConfirmada: () => "tiene una reserva nueva" },
};
NOVEDAD.sede = NOVEDAD.cuidador;
const novedad = (u) => s.eventos.findLast((e) => {
  const r = NOVEDAD[u.rol]?.[e.tipo] && uno("reservas", e.entidad);
  return r && (u.rol === "dueno" ? r.duenoId === u.id : misSedes().includes(r.sedeId));
});
function refrescar() {
  cargar();
  const u = yo(); const e = u && vistoDe === u.id && novedad(u);
  const t = $("resumen");
  // Si hay algo a medio escribir se espera a que termine.
  if ($("dialogo").open || (t && t.value !== t.defaultValue)) porPintar = true; else pintar();
  if (e && e.id !== visto) {
    visto = e.id;
    avisar(`${mascota(uno("reservas", e.entidad)).nombre} ${NOVEDAD[u.rol][e.tipo](e)}.`);
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(80); // antes del primer toque el navegador lo bloquea
  }
}
$("dialogo").addEventListener("close", () => { if (porPintar) pintar(); });
function reloj() {
  const el = document.querySelector("[data-vence]");
  if (!el) return;
  const q = Math.ceil((el.dataset.vence - D.ahora(s)) / 1000);
  if (q <= 0) return pintar();
  el.textContent = `${Math.floor(q / 60)}:${String(q % 60).padStart(2, "0")}`;
}

let ocupado = false;
document.addEventListener("click", async (e) => {
  // La cara de la fila pulsada viaja hasta la pantalla siguiente.
  const cr = e.target.closest("a.fila")?.querySelector(".cara");
  if (cr) { document.querySelectorAll(".foco").forEach((x) => x.classList.remove("foco")); cr.classList.add("foco"); }
  if (e.target.closest("[data-cerrar]")) return $("dialogo").close();
  if (e.target.closest(".salto")) { e.preventDefault(); return $("principal").focus(); }
  const b = e.target.closest("[data-a]");
  if (!b) return;
  if (ocupado) return; // un segundo toque no repite la acción
  ocupado = true;
  try { await A[b.dataset.a](b.dataset.id, b.dataset.x); } catch (x) { pintar(); avisar(x.message, true); } finally { ocupado = false; }
});
document.addEventListener("change", (e) => {
  const { filtro: f, foto: x } = e.target.dataset;
  if (f) { filtro[f] = e.target.value; const id = e.target.id; pintar(); $(id)?.focus(); }
  if (x) subirFoto(e.target);
});
document.addEventListener("input", (e) => { if (e.target.closest("#calc, #c-esperadas")) calcular(); });
addEventListener("hashchange", () => (document.startViewTransition && !quieto() ? document.startViewTransition(pintar) : pintar()));
addEventListener("storage", (e) => { if (e.key === CLAVE) refrescar(); });
setInterval(reloj, 1000);
setInterval(refrescar, 60_000); // lo que «está» haciendo la mascota caduca

(async () => {
  if (servicios) {
    try { await servicios.iniciar(PANTALLA); } catch (e) { $("app").innerHTML = `<main class="entrada"><p class="nota mal">${esc(e.message)}</p></main>`; setTimeout(() => location.reload(), 5000); return; }
    cargar(); pintar(); servicios.escuchar();
    return;
  }
  if (sala) {
    try { await sala.traer(); } catch (e) { $("app").innerHTML = `<main class="entrada"><p class="nota mal">${esc(e.message)}</p></main>`; return; }
    cargar(); pintar(); sala.escuchar();
    return;
  }
  cargar();
  try { guardar(); } catch { /* sin almacenamiento: se avisa al primer cambio */ }
  pintar();
})();
