// La historia del día: el reporte publicado, contado en unos 20 segundos.
const HIZO = { Alimentación: "comió", Paseo: "salió a pasear", Descanso: "descansó", Juego: "jugó", Aseo: "tuvo su aseo", Observación: "tuvo una novedad" };
function laminas(rep, m, sede) {
  const acts = [...rep.actividades].sort((a, b) => a.en - b.en);
  // Máximo cinco momentos, repartidos entre la mañana y la tarde.
  const elegidas = acts.length <= 5 ? acts : Array.from({ length: 5 }, (_, i) => acts[Math.round((i * (acts.length - 1)) / 4)]);
  return [
    { tipo: "Llegada", en: rep.recibidaEn, titulo: `El día de ${m.nombre}`, texto: `Llegó a ${sede} y la jornada empezó.` },
    ...elegidas.map((a) => ({ tipo: a.tipo, en: a.en, titulo: `${m.nombre} ${HIZO[a.tipo]}`, texto: a.detalle })),
    ...rep.fotos.filter((f) => f.verificadaEn && !f.src.startsWith("escena:")).slice(0, 3).map((f) => ({ foto: f, titulo: `${m.nombre} hoy` })),
    { tipo: "Salida", en: rep.entregadaEn || rep.publicadoEn, titulo: "Así estuvo su día", texto: rep.resumen },
  ];
}
if (typeof module !== "undefined") module.exports = laminas;

function verHistoria(rep, m, sede) {
  const xs = laminas(rep, m, sede);
  const dura = limita(20_000 / xs.length, 2800, 4500);
  const d = $("historia");
  let i = 0; let paso = 0; let antes; let pausa = quieto(); let toco = 0; let viva = true;
  const cerrar = () => { viva = false; d.close(); };
  d.innerHTML = `<div class="h-barras" aria-hidden="true">${xs.map(() => "<i><b></b></i>").join("")}</div>
    <header>${cara(m)}<b>${esc(m.nombre)}</b><button type="button" data-h="pausa"></button><button type="button" data-h="cerrar">Cerrar</button></header>
    <div class="h-lamina"></div><button type="button" class="h-atras" data-h="atras" aria-label="Anterior"></button><button type="button" class="h-sigue" data-h="sigue" aria-label="Siguiente"></button>`;
  const barras = [...d.querySelectorAll(".h-barras b")];
  const poner = (n) => {
    if (n >= xs.length) return cerrar();
    i = Math.max(0, n); paso = 0;
    const x = xs[i]; const h = x.en ? (x.en / 3_600_000 + 19) % 24 : 12;
    barras.forEach((b, k) => { b.style.width = k < i || (k === i && pausa) ? "100%" : "0"; });
    d.querySelector(".h-lamina").innerHTML = `<div class="h-escena" data-pose="${x.tipo ? pose(x.tipo) : ""}" style="--cielo:${Vivo.cielo(h)}">${x.foto ? foto(x.foto) : escena([[m.especie, m.color]], true, COSAS)}</div>
      <div class="h-texto" aria-live="polite">${x.en ? `<span>${hora(x.en)}</span>` : ""}<h2>${esc(x.titulo)}</h2>${x.texto ? `<p>${esc(x.texto)}</p>` : ""}</div>`;
  };
  const pausar = (v) => { pausa = v; d.querySelector("[data-h=pausa]").textContent = v ? "Reproducir" : "Pausar"; };
  const mover = (n) => { antes = undefined; poner(n); };
  d.onclick = (e) => {
    const h = e.target.closest("[data-h]")?.dataset.h;
    if (h === "cerrar") return cerrar();
    if (h === "pausa") pausar(!pausa);
    if (Date.now() - toco > 350 && toco) return; // fue mantener pulsado, no un toque
    if (h === "atras") mover(i - 1);
    if (h === "sigue") mover(i + 1);
  };
  d.onpointerdown = (e) => { toco = e.target.closest(".h-atras, .h-sigue") ? Date.now() : 0; d.classList.toggle("quieta", !!toco); };
  d.onpointerup = d.onpointercancel = () => d.classList.remove("quieta");
  d.onkeydown = (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); mover(i + k); } };
  // El aviso de cierre puede llegar tarde, con otra historia ya abierta.
  d.onclose = () => { if (!d.open) { viva = false; d.innerHTML = ""; } };
  pausar(pausa);
  poner(0);
  d.showModal();
  requestAnimationFrame(function cuadro(t) {
    if (!viva) return;
    if (!pausa && !d.classList.contains("quieta")) paso += Math.min(1000, t - (antes ?? t));
    antes = t;
    if (!pausa) barras[i].style.width = `${Math.min(100, (paso / dura) * 100)}%`;
    if (paso >= dura) poner(i + 1);
    if (viva) requestAnimationFrame(cuadro);
  });
}
