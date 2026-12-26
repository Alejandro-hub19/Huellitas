// =====================================================================
// Laboratorio de fallos: simulación determinista del plan de microservicios.
// La misma semilla produce siempre el mismo mundo, fallo por fallo.
// Simula el diseño (reservar, pagar, confirmar y preparar la jornada), no
// los servicios reales. El tiempo es virtual y está en segundos.
// shortcut: la base y la cola viven en la máquina 0 y no caen; ampliar
// cuando el plan tenga réplica de PostgreSQL.
// =====================================================================
const Caos = (() => {
  const RETENCION = 900; // 15 minutos
  const FIN_CAOS = 2700; // después no hay fallos nuevos: todo debe terminar de resolverse
  // Quien reserva se nombra por su mascota: se entiende mejor que un número.
  const NOMBRES = ["Toby", "Luna", "Michi", "Canela", "Rocky", "Nala", "Simba", "Kira", "Max", "Lola", "Bruno", "Mía", "Thor", "Nina", "Coco", "Pelusa", "Zeus", "Frida", "Oso", "Lía"];
  const nombre = (d) => NOMBRES[(d - 1) % NOMBRES.length] + (d > NOMBRES.length ? ` ${Math.ceil(d / NOMBRES.length)}` : "");
  // Lo que dice cada mensaje, en palabras.
  const DICE = { Reservar: "¿Hay lugar?", Cobrar: "Quiero pagar", Aviso: "Pago recibido", PagoConfirmado: "Ya pagó", ReservaConfirmada: "Va a venir", PagoNoAplicado: "Revisen este pago" };
  const REGLAS = {
    bloqueo: { nombre: "Atender un lugar a la vez", quita: "Dos máquinas miran los lugares a la vez y las dos creen que queda uno." },
    unico: { nombre: "Reconocer mensajes repetidos", quita: "Un mensaje que llega dos veces se cobra dos veces." },
    salida: { nombre: "Insistir hasta que respondan", quita: "El mensaje se envía una sola vez. Si se pierde, nadie se entera." },
    plazo: { nombre: "Revisar la hora del pago", quita: "Se acepta un pago aunque los 15 minutos ya pasaron." },
  };
  const COPIAS = { agenda: 2, cobros: 2, cuidado: 1, red: 1, soporte: 1, datos: 1, gobierno: 1, direccion: 1 };
  const BASE = { semilla: 1, maquinas: 4, duenos: 12, cupos: 4, caidas: 3, repetidos: 20, perdidos: 15, reglas: { bloqueo: true, unico: true, salida: true, plazo: true }, cortes: [] };

  function azar(semilla) { // mulberry32
    let a = semilla >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function crear(opciones = {}) {
    const cfg = { ...BASE, ...opciones, reglas: { ...BASE.reglas, ...opciones.reglas } };
    const { reglas } = cfg;
    const r = azar(cfg.semilla);
    const entre = (a, b) => a + r() * (b - a);
    const cola = [];
    let orden = 0;
    const S = { cfg, t: 0, maquinas: [], copias: [], reservas: [], capturas: [], pagos: [], diferencias: [], jornadas: [], rechazos: 0, fallos: [], diario: [], cola, terminado: false };
    const vistos = new Set();

    const nota = (tipo, texto, extra) => S.diario.push({ t: S.t, tipo, texto, ...extra });
    const fallo = (regla, texto, extra) => {
      if (S.fallos.some((f) => f.regla === regla)) return;
      S.fallos.push({ t: S.t, regla, texto, ...extra });
      nota("fallo", texto);
    };
    // Cola ordenada por tiempo y, en empate, por orden de llegada.
    function programar(t, tipo, datos) {
      const e = { t, orden: orden++, tipo, ...datos };
      let a = 0; let b = cola.length;
      while (a < b) { const m = (a + b) >> 1; cola[m].t <= t ? (a = m + 1) : (b = m); }
      cola.splice(a, 0, e);
    }

    // ---------------- Máquinas y copias ----------------
    const n = cfg.maquinas;
    const administradoras = n > 9 ? 7 : 3;
    for (let i = 0; i < n; i++) S.maquinas.push({ id: i, viva: true, admin: i > 0 && i <= administradoras });
    const hayMayoria = () => S.maquinas.filter((m) => m.admin && m.viva).length > administradoras / 2;
    const carga = (m) => S.copias.filter((c) => c.viva && c.maquina === m.id).length;
    const masLibre = () => S.maquinas.filter((m) => m.id && m.viva).map((m) => [carga(m), m.id]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]?.[1];
    for (const [servicio, base] of Object.entries(COPIAS)) {
      const cuantas = Math.max(base, Math.round((base * (n - 1)) / 3));
      for (let k = 0; k < cuantas; k++) S.copias.push({ id: S.copias.length, servicio, maquina: masLibre(), viva: true });
    }
    function caer(id, manual) {
      const m = S.maquinas[id];
      if (!id || !m?.viva) return;
      m.viva = false;
      const suyas = S.copias.filter((c) => c.viva && c.maquina === id);
      suyas.forEach((c) => { c.viva = false; });
      nota("caida", `${manual ? "Apagaste" : "Se cayó"} la máquina ${id} con ${suyas.length} ${suyas.length === 1 ? "contenedor" : "contenedores"}.`, { maquina: id });
      programar(S.t + 15, "reubicar", { copias: suyas.map((c) => c.id) });
      programar(S.t + 240, "volver", { maquina: id });
    }

    // ---------------- Mensajes ----------------
    const caos = () => S.t < FIN_CAOS;
    const seRompe = (porcentaje) => r() * 100 < porcentaje && caos();
    function enviar(msg) {
      const vivas = S.copias.filter((c) => c.viva && c.servicio === msg.servicio);
      if (vivas.length) {
        const veces = seRompe(cfg.repetidos) ? 2 : 1;
        if (veces === 2) nota("repetido", `El mensaje «${DICE[msg.tipo]}» salió dos veces.`);
        for (let k = 0; k < veces; k++) {
          const copia = vivas[Math.floor(r() * vivas.length)];
          const llega = S.t + entre(5, 25);
          programar(llega, seRompe(cfg.perdidos) ? "pierde" : "llega", { msg, copia: copia.id, sale: S.t });
        }
      }
      if (msg.insiste) programar(S.t + 40, "insistir", { msg });
      else if (!vivas.length) nota("perdido", `El mensaje «${DICE[msg.tipo]}» se perdió: no había quien lo recibiera.`, { msg });
    }
    // Con la regla, el evento queda guardado con el cambio y se insiste hasta
    // que lo confirmen. Sin ella, lo envía la copia después, una sola vez.
    function emitir(copia, tipo, servicio, datos) {
      const msg = { id: `e${orden++}`, tipo, servicio, datos, insiste: reglas.salida, de: reglas.salida ? 0 : copia.maquina };
      if (reglas.salida) enviar(msg);
      else programar(S.t + entre(0.5, 3), "publicar", { msg, copia: copia.id });
    }

    // ---------------- Reglas del negocio ----------------
    const ocupados = () => S.reservas.filter((x) => x.estado === "retenida" || x.estado === "confirmada").length;
    const revisarCupo = () => { if (ocupados() > cfg.cupos) fallo("cupo", `Hay ${ocupados()} mascotas para ${cfg.cupos} ${cfg.cupos === 1 ? "lugar" : "lugares"}.`); };
    const hacer = {
      Reservar({ dueno }, _copia, contados) {
        if ((reglas.bloqueo ? ocupados() : contados) >= cfg.cupos) { S.rechazos++; nota("rechazo", `${nombre(dueno)}: ya no hay lugar.`); return; }
        const x = { id: S.reservas.length, dueno, estado: "retenida", vence: S.t + RETENCION };
        if (S.reservas.some((y) => y.dueno === dueno)) fallo("doble", `${nombre(dueno)} pidió un lugar y ocupa dos.`);
        S.reservas.push(x);
        nota("reserva", `${nombre(dueno)}: lugar apartado 15 minutos.`);
        revisarCupo();
        programar(x.vence, "vencer", { reserva: x.id });
        if (r() < 0.85) programar(S.t + entre(20, 1000), "pedir", { msg: { id: `c${x.id}`, tipo: "Cobrar", servicio: "cobros", datos: { reserva: x.id }, insiste: true, de: "duenos" } });
      },
      Cobrar({ reserva }) {
        const x = S.reservas[reserva];
        if (reglas.plazo && x.estado !== "retenida") { nota("rechazo", `${nombre(x.dueno)}: pasaron los 15 minutos y no pagó a tiempo.`); return; }
        programar(S.t + entre(5, 200), "capturar", { reserva });
      },
      Aviso({ captura }, copia) {
        const quien = nombre(S.reservas[S.capturas[captura].reserva].dueno);
        if (S.pagos.some((p) => p.captura === captura)) fallo("doble", `El pago de ${quien} se anotó dos veces.`);
        S.pagos.push({ captura });
        nota("pago", `${quien}: pago recibido.`);
        emitir(copia, "PagoConfirmado", "agenda", { captura });
      },
      PagoConfirmado({ captura }, copia) {
        const c = S.capturas[captura];
        const x = S.reservas[c.reserva];
        const aTiempo = c.t <= x.vence;
        const cabe = x.estado === "retenida" || (x.estado === "vencida" && ocupados() < cfg.cupos);
        if (reglas.plazo ? !(aTiempo && cabe) : x.estado === "confirmada") {
          nota("revision", `${nombre(x.dueno)}: el pago pasa a revisión porque ${aTiempo ? "ya no hay lugar" : "llegó tarde"}.`);
          emitir(copia, "PagoNoAplicado", "cobros", { captura });
          return;
        }
        x.estado = "confirmada";
        x.captura = captura;
        nota("confirmada", `${nombre(x.dueno)}: reserva confirmada.`);
        if (!aTiempo) fallo("plazo", `Se aceptó un pago de ${nombre(x.dueno)} que llegó tarde.`);
        revisarCupo();
        emitir(copia, "ReservaConfirmada", "cuidado", { reserva: x.id });
      },
      PagoNoAplicado({ captura }) {
        const x = S.reservas[S.capturas[captura].reserva];
        if (x.captura === captura || S.diferencias.some((d) => d.captura === captura)) fallo("doble", `El pago de ${nombre(x.dueno)} se resolvió dos veces.`);
        S.diferencias.push({ captura }); nota("revision", "Finanzas tiene un pago por revisar.");
      },
      ReservaConfirmada({ reserva }) {
        if (S.jornadas.some((j) => j.reserva === reserva)) fallo("doble", `La guardería espera dos veces a ${nombre(S.reservas[reserva].dueno)}.`);
        S.jornadas.push({ reserva });
        nota("jornada", `La guardería ya espera a ${nombre(S.reservas[reserva].dueno)}.`);
      },
    };

    // ---------------- Sucesos ----------------
    const suceso = {
      pedir: ({ msg }) => enviar(msg),
      insistir({ msg }) {
        if (msg.recibido) return;
        nota("insiste", `Nadie respondió. Se envía otra vez «${DICE[msg.tipo]}».`);
        enviar(msg);
      },
      llega({ msg, copia }) {
        const c = S.copias[copia];
        if (!c.viva) { nota("perdido", `El mensaje «${DICE[msg.tipo]}» llegó a una máquina apagada.`, { msg }); return; }
        programar(S.t + entre(1, 6), "termina", { msg, copia, contados: ocupados() });
      },
      pierde({ msg }) { nota("perdido", `El mensaje «${DICE[msg.tipo]}» se perdió en el camino.`, { msg }); },
      termina({ msg, copia, contados }) {
        const c = S.copias[copia];
        if (!c.viva) { nota("perdido", `El mensaje «${DICE[msg.tipo]}» quedó a medias: se apagó su máquina.`, { msg }); return; }
        if (reglas.unico && vistos.has(msg.id)) nota("ignorado", `El mensaje «${DICE[msg.tipo]}» llegó repetido y se ignoró.`);
        else { vistos.add(msg.id); hacer[msg.tipo](msg.datos, c, contados); }
        if (!seRompe(cfg.perdidos)) msg.recibido = true; // la confirmación también puede perderse
      },
      publicar({ msg, copia }) { S.copias[copia].viva ? enviar(msg) : nota("perdido", `El mensaje «${DICE[msg.tipo]}» nunca salió: se apagó su máquina.`, { msg }); },
      capturar({ reserva }) {
        if (S.capturas.some((c) => c.reserva === reserva)) fallo("doble", `Se cobró dos veces por ${nombre(S.reservas[reserva].dueno)}.`);
        S.capturas.push({ id: S.capturas.length, reserva, t: S.t });
        const captura = S.capturas.length - 1;
        enviar({ id: `a${captura}`, tipo: "Aviso", servicio: "cobros", datos: { captura }, insiste: true, de: "pasarela" });
      },
      vencer({ reserva }) {
        const x = S.reservas[reserva];
        if (x.estado !== "retenida") return;
        x.estado = "vencida";
        nota("vencida", `${nombre(x.dueno)}: pasaron los 15 minutos y el lugar quedó libre.`);
      },
      caer: ({ maquina, manual }) => caer(maquina, manual),
      volver({ maquina }) { S.maquinas[maquina].viva = true; nota("vuelve", `Volvió la máquina ${maquina}.`, { maquina }); },
      reubicar({ copias }) {
        if (!hayMayoria() || masLibre() === undefined) { programar(S.t + 15, "reubicar", { copias }); return; }
        copias.forEach((id) => { const c = S.copias[id]; c.maquina = masLibre(); c.viva = true; });
        if (copias.length) nota("reubica", `${copias.length === 1 ? "Su contenedor se encendió" : `Sus ${copias.length} contenedores se encendieron`} en otra máquina.`);
      },
    };

    // Al terminar, nada puede quedar a medias.
    function cerrar() {
      S.terminado = true;
      for (const c of S.capturas) {
        if (S.reservas[c.reserva].captura !== c.id && !S.diferencias.some((d) => d.captura === c.id)) fallo("perdido", `Pagaron por ${nombre(S.reservas[c.reserva].dueno)} y nadie se enteró.`, { captura: c.id, reserva: c.reserva });
      }
      for (const x of S.reservas) {
        if (x.estado === "confirmada" && !S.jornadas.some((j) => j.reserva === x.id)) fallo("perdido", `La guardería no sabe que viene ${nombre(x.dueno)}.`, { reserva: x.id });
      }
    }

    for (let i = 1; i <= cfg.duenos; i++) programar(entre(5, 600), "pedir", { msg: { id: `r${i}`, tipo: "Reservar", servicio: "agenda", datos: { dueno: i }, insiste: true, de: "duenos" } });
    for (let i = 0; i < cfg.caidas; i++) programar(entre(60, FIN_CAOS - 300), "caer", { maquina: 1 + Math.floor(r() * (n - 1)) });
    // Al final, para que un corte nuevo no altere nada de lo ocurrido antes.
    for (const c of cfg.cortes) programar(c.t, "caer", { maquina: c.maquina, manual: true });

    return {
      S,
      avanzar(hasta = Infinity) {
        while (cola.length && cola[0].t <= hasta) {
          const e = cola.shift();
          S.t = e.t;
          suceso[e.tipo](e);
        }
        if (!cola.length && !S.terminado) cerrar();
        if (hasta !== Infinity) S.t = Math.max(S.t, hasta);
        return S;
      },
      hayMayoria,
    };
  }

  const simular = (cfg) => crear(cfg).avanzar();

  // Prueba mundos seguidos hasta que uno falle.
  function explorar(cfg, cuantos, desde = 1, regla) {
    for (let i = 0; i < cuantos; i++) {
      const S = simular({ ...cfg, semilla: desde + i });
      const f = regla ? S.fallos.find((x) => x.regla === regla) : S.fallos[0];
      if (f) return { probados: i + 1, semilla: desde + i, fallo: f };
    }
    return { probados: cuantos };
  }

  // Quita todo lo que no haga falta para provocar el mismo fallo.
  function reducir(cfg, regla) {
    let mejor = { ...cfg, cortes: [] };
    for (const [campo, valores] of [["maquinas", [4]], ["caidas", [0, 1]], ["perdidos", [0]], ["repetidos", [0]], ["cupos", [1, 2]], ["duenos", [1, 2, 3, 5, 8]]]) {
      for (const v of valores.filter((x) => x < mejor[campo])) {
        const e = explorar({ ...mejor, [campo]: v }, 150, 1, regla);
        if (e.fallo) { mejor = { ...mejor, [campo]: v, semilla: e.semilla }; break; }
      }
    }
    return mejor;
  }

  // Cuándo empezó un fallo: si se perdió un mensaje, el instante en que se perdió.
  function origen(S, f) {
    if (f.regla !== "perdido") return f.t;
    return S.diario.findLast((d) => d.msg && (d.msg.datos.captura === f.captura || d.msg.datos.reserva === f.reserva) && /^(Pago|ReservaC)/.test(d.msg.tipo))?.t ?? f.t;
  }

  // La historia guiada. Cada semilla se eligió porque muestra su idea con claridad.
  const calma = { caidas: 0, perdidos: 0, repetidos: 0 };
  const PASOS = [
    { corto: "Una reserva", titulo: "Toby necesita un lugar", texto: "Su dueño pide un lugar y paga. Mira cómo se avisan las máquinas entre sí.", bien: "Listo: Toby tiene su lugar, el pago quedó anotado y la guardería lo espera.",
      cfg: { ...calma, semilla: 46, duenos: 1, cupos: 3 } },
    { corto: "Se apaga una máquina", titulo: "Ahora apaga una casa", texto: "Cada casa es una máquina. Empieza y toca una casa de techo naranja mientras llegan las reservas.", bien: "Todos tienen su lugar. Lo que hacía la casa apagada pasó a otra.", apagar: true,
      cfg: { ...calma, semilla: 1905, duenos: 3, cupos: 3 } },
    { corto: "El último lugar", titulo: "Dos quieren el último lugar", texto: "Queda un solo lugar. Toby y Luna lo piden casi a la vez, y quitamos una protección.", bien: "Solo una mascota entró. A la otra se le avisó que ya no había lugar.", regla: "bloqueo",
      cfg: { ...calma, semilla: 846, duenos: 2, cupos: 1 } },
    { corto: "El mensaje repetido", titulo: "Un mensaje llega dos veces", texto: "A veces la red repite un mensaje. ¿Qué pasa si ese mensaje es un pago?", bien: "El mensaje repetido se reconoció y se ignoró. Toby pagó una sola vez.", regla: "unico",
      cfg: { ...calma, semilla: 191, duenos: 1, cupos: 3, repetidos: 60 } },
    { corto: "El mensaje perdido", titulo: "Un mensaje se pierde", texto: "El dueño de Toby ya pagó, pero el aviso se pierde en el camino.", bien: "El aviso se perdió, el sistema insistió y la reserva quedó confirmada.", regla: "salida",
      cfg: { ...calma, semilla: 2980, duenos: 1, cupos: 3, perdidos: 30 } },
    { corto: "Cien máquinas", titulo: "¿Y si fueran cien máquinas?", texto: "Cien máquinas, treinta apagones y mensajes que se pierden. Nadie las acomoda a mano.", bien: "Nadie perdió su pago ni se vendió un lugar de más.", tormenta: true,
      cfg: { semilla: 1, maquinas: 100, duenos: 40, cupos: 20, caidas: 30, perdidos: 15, repetidos: 20 } },
  ];

  return { PASOS, origen, BASE, REGLAS, COPIAS, DICE, nombre, crear, simular, explorar, reducir };
})();
if (typeof module !== "undefined") module.exports = Caos;
