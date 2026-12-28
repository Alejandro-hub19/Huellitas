// =====================================================================
// Huellitas al Día: reglas del piloto, sin nada de pantalla.
// Cada función recibe el estado `s`, lo modifica y lanza Error si la regla
// no se cumple. Los importes van en centavos (RNF-05).
// shortcut: las reglas corren en el navegador con datos de ejemplo; pasan a los
// servicios y a PostgreSQL antes de usar datos reales (permisos y último cupo).
// =====================================================================
const Dominio = (() => {
  const MIN = 60_000;
  const RETENCION_MIN = 15;
  const PLAZO_REPORTE_MIN = 120;
  const COMISION_PB = 1500; // 15 % en puntos base
  const CUIDADO = ["cuidador", "sede"];
  const ACTIVIDADES = ["Alimentación", "Paseo", "Descanso", "Juego", "Aseo", "Observación"];

  // randomUUID no existe si la página se abre por http con una dirección de red.
  const id = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const ahora = (s) => Date.now() + (s.desfase || 0);
  const fechaLocal = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" });
  const hoy = (s) => fechaLocal(ahora(s));
  const instante = (fecha, hora) => Date.parse(`${fecha}T${hora}:00-05:00`);
  const error = (m) => { throw new Error(m); };
  const texto = (v, campo) => String(v ?? "").trim() || error(`Falta ${campo}.`);
  const busca = (lista, valor, que) => lista.find((x) => x.id === valor) || error(`No se encontró ${que}.`);
  const exige = (a, ...roles) => roles.includes(a?.rol) || error("Tu perfil no tiene permiso para esta acción.");
  const centavos = (v, campo) => {
    const n = Math.round(Number(v) * 100);
    return Number.isFinite(n) && n > 0 ? n : error(`${campo} debe ser mayor que cero.`);
  };

  function evento(s, a, tipo, entidad, detalle = "") {
    s.eventos.push({ id: id(), tipo, entidad, actor: a?.nombre || "Sistema", detalle, en: ahora(s), version: 1 });
  }

  // ---------------- Permisos ----------------
  const asignado = (s, a, sedeId) =>
    s.personal.some((p) => p.cuentaId === a.id && p.sedeId === sedeId && p.rol === a.rol && p.activo);
  const exigeSede = (s, a, sedeId) => {
    exige(a, ...CUIDADO);
    asignado(s, a, sedeId) || error("No tienes una asignación activa en esta sede.");
  };
  function veReserva(s, a, r) {
    if (a.rol === "dueno") return r.duenoId === a.id;
    if (CUIDADO.includes(a.rol)) return asignado(s, a, r.sedeId);
    return ["operaciones", "atencion", "finanzas"].includes(a.rol);
  }
  function verReserva(s, a, rid) {
    const r = s.reservas.find((x) => x.id === rid);
    // Misma respuesta si no existe o es ajena: no revela datos.
    return r && veReserva(s, a, r) ? r : error("No encontramos esa reserva en tu cuenta.");
  }
  function verReporte(s, a, rid) {
    const r = s.reservas.find((x) => x.id === rid);
    const rep = s.reportes.find((x) => x.reservaId === rid);
    const permitido = r && rep && a.rol !== "finanzas" && veReserva(s, a, r)
      && (rep.publicadoEn || CUIDADO.includes(a.rol));
    return permitido ? rep : error("El reporte no está disponible para tu cuenta.");
  }

  // Durante la jornada el dueño ve qué hace su mascota y desde cuándo.
  // Las notas y las fotos esperan al reporte (RF-20).
  function enVivo(s, a, rid) {
    exige(a, "dueno");
    const r = verReserva(s, a, rid);
    const rep = s.reportes.find((x) => x.reservaId === rid);
    if (r.estado !== "en_curso" || !rep) return [];
    return [{ en: rep.recibidaEn, tipo: "Llegada" }, ...rep.actividades.map(({ en, tipo }) => ({ en, tipo }))].sort((x, y) => x.en - y.en);
  }

  // ---------------- Clientes y mascotas (CLI) ----------------
  function registrarCuenta(s, d) {
    const correo = texto(d.correo, "el correo").toLowerCase();
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || error("Escribe un correo válido, por ejemplo nombre@correo.com.");
    s.cuentas.some((c) => c.correo === correo) && error("Ya existe una cuenta con ese correo.");
    d.consentimiento || error("Para continuar debes aceptar el aviso de privacidad.");
    const c = { id: id(), nombre: texto(d.nombre, "tu nombre"), correo, rol: "dueno", canal: d.canal || "", consentidoEn: ahora(s) };
    s.cuentas.push(c);
    evento(s, c, "CuentaRegistrada", c.id);
    return c;
  }
  function guardarMascota(s, a, d) {
    exige(a, "dueno");
    const m = d.id ? busca(s.mascotas, d.id, "la mascota") : { id: id(), duenoId: a.id, color: d.color || "#c98a4b" };
    m.duenoId === a.id || error("No se encontró la mascota.");
    ["perro", "gato"].includes(d.especie) || error("Elige si es perro o gato.");
    Object.assign(m, { nombre: texto(d.nombre, "el nombre"), especie: d.especie, indicaciones: String(d.indicaciones || "").trim() });
    if (/^#[0-9a-f]{6}$/i.test(d.color || "")) m.color = d.color;
    if (!d.id) s.mascotas.push(m);
    evento(s, a, "MascotaGuardada", m.id);
    return m;
  }

  // ---------------- Red de aliados (RED) ----------------
  function altaAliado(s, a, d) {
    exige(a, "operaciones");
    const nombre = texto(d.nombre, "el nombre de la sede");
    s.sedes.some((x) => x.nombre.toLowerCase() === nombre.toLowerCase()) && error("Ya hay una sede con ese nombre.");
    const x = {
      id: id(), nombre, aliado: texto(d.aliado, "el nombre del aliado"), ciudad: "Quevedo",
      direccion: texto(d.direccion, "el sector"), contacto: texto(d.contacto, "el contacto"),
      revisor: texto(d.revisor, "quién revisa"), estado: "en_revision", evidencia: "",
    };
    s.sedes.push(x);
    evento(s, a, "AliadoRegistrado", x.id);
    return x;
  }
  function cambiarSede(s, a, sedeId, estado, motivo) {
    exige(a, "operaciones");
    const x = busca(s.sedes, sedeId, "la sede");
    ["activa", "pausada"].includes(estado) || error("Estado no válido.");
    x.estado === "en_revision" && estado === "pausada" && error("La sede sigue en revisión y todavía no se ofrece.");
    motivo = texto(motivo, estado === "activa" ? "la evidencia de verificación" : "el motivo de la pausa");
    if (estado === "activa") x.evidencia = motivo;
    x.estado = estado;
    evento(s, a, estado === "activa" ? "SedeHabilitada" : "SedePausada", x.id, motivo);
  }
  function asignarPersonal(s, a, d) {
    exigeSede(s, a, d.sedeId);
    a.rol === "sede" || error("Solo la administración de la sede asigna personal.");
    const correo = texto(d.correo, "el correo").toLowerCase();
    const c = s.cuentas.find((x) => x.correo === correo && x.rol === "cuidador")
      || error("Ese correo no tiene cuenta de cuidador. Primero debe crearse el acceso.");
    const previa = s.personal.find((p) => p.cuentaId === c.id && p.sedeId === d.sedeId && p.rol === "cuidador");
    previa?.activo && error("Esa persona ya está asignada a la sede.");
    if (previa) previa.activo = true;
    else s.personal.push({ id: id(), cuentaId: c.id, sedeId: d.sedeId, rol: "cuidador", activo: true });
    evento(s, a, "PersonalAsignado", d.sedeId, c.nombre);
  }
  function retirarPersonal(s, a, pid) {
    const p = busca(s.personal, pid, "la asignación");
    exigeSede(s, a, p.sedeId);
    a.rol === "sede" && p.rol === "cuidador" || error("Solo puedes retirar cuidadores de tu sede.");
    p.activo = false;
    evento(s, a, "PersonalRetirado", p.sedeId, s.cuentas.find((c) => c.id === p.cuentaId)?.nombre);
  }

  // ---------------- Reservas y cupos (RES) ----------------
  const retencionViva = (s, r) => r.estado === "retenida" && r.venceEn > ahora(s);
  // Con los servicios, `agenda` ya trae la cuenta: el dueño no ve las reservas de los demás.
  const ocupadas = (s, franjaId) => s.franjas.find((f) => f.id === franjaId)?.ocupados ?? s.reservas.filter((r) => r.franjaId === franjaId
    && (retencionViva(s, r) || ["confirmada", "en_curso", "completada"].includes(r.estado))).length;
  const libres = (s, f) => Math.max(0, f.capacidad - ocupadas(s, f.id));

  function publicarFranja(s, a, d) {
    exigeSede(s, a, d.sedeId);
    a.rol === "sede" || error("Solo la administración de la sede publica cupos.");
    const capacidad = Number(d.capacidad);
    Number.isInteger(capacidad) && capacidad >= 0 && d.capacidad !== "" || error("Los cupos deben ser un número entero, cero o más.");
    if (d.id) {
      const f = busca(s.franjas, d.id, "la franja");
      f.sedeId === d.sedeId || error("No se encontró la franja.");
      const uso = ocupadas(s, f.id);
      capacidad >= uso || error(`Ya hay ${uso} cupos comprometidos. No puedes bajar de ese número.`);
      f.capacidad = capacidad;
      evento(s, a, "CapacidadCambiada", f.id, `${capacidad} cupos`);
      return f;
    }
    const recurso = texto(d.recurso, "el espacio");
    const [ini, fin] = [instante(d.fecha, d.inicio), instante(d.fecha, d.fin)];
    fin > ini || error("La hora de salida debe ser posterior a la de entrada.");
    fin > ahora(s) || error("Esa franja ya pasó.");
    s.franjas.some((f) => f.sedeId === d.sedeId && f.recurso === recurso
      && instante(f.fecha, f.inicio) < fin && instante(f.fecha, f.fin) > ini)
      && error("Se cruza con otra franja publicada para el mismo espacio.");
    const f = { id: id(), sedeId: d.sedeId, recurso, fecha: d.fecha, inicio: d.inicio, fin: d.fin, capacidad };
    s.franjas.push(f);
    evento(s, a, "FranjaPublicada", f.id, `${capacidad} cupos`);
    return f;
  }
  function guardarServicio(s, a, d) {
    exigeSede(s, a, d.sedeId);
    a.rol === "sede" || error("Solo la administración de la sede cambia precios.");
    const precio = centavos(d.precio, "El precio");
    const especies = d.especie === "ambas" ? ["perro", "gato"] : [d.especie];
    const v = d.id ? busca(s.servicios, d.id, "el servicio") : { id: id(), sedeId: d.sedeId };
    v.sedeId === d.sedeId || error("No se encontró el servicio.");
    Object.assign(v, { nombre: texto(d.nombre, "el nombre"), recurso: texto(d.recurso, "el espacio"), especies, precio, condiciones: texto(d.condiciones, "las condiciones") });
    if (!d.id) s.servicios.push(v);
    evento(s, a, "PrecioPublicado", v.id, `${precio} centavos`);
  }
  const ofertas = (s, fecha, especie) => s.franjas
    .filter((f) => f.fecha === fecha && instante(f.fecha, f.fin) > ahora(s))
    .flatMap((franja) => s.servicios
      .filter((v) => v.sedeId === franja.sedeId && v.recurso === franja.recurso && v.especies.includes(especie))
      .map((servicio) => ({ franja, servicio, sede: s.sedes.find((x) => x.id === franja.sedeId), libres: libres(s, franja) })))
    .filter((o) => o.sede?.estado === "activa"); // una sede en pausa puede no venir en la lista

  function solicitarReserva(s, a, d) {
    exige(a, "dueno");
    const previa = s.reservas.find((r) => r.duenoId === a.id && r.clave === d.clave);
    if (previa) return previa; // repetir la solicitud no descuenta otro cupo
    const m = busca(s.mascotas, d.mascotaId, "la mascota");
    m.duenoId === a.id || error("No se encontró la mascota.");
    const f = busca(s.franjas, d.franjaId, "la franja");
    const o = ofertas(s, f.fecha, m.especie).find((x) => x.franja.id === f.id && x.servicio.id === d.servicioId)
      || error("Esta opción ya no está disponible para tu mascota.");
    o.servicio.precio === d.precioVisto || error("El precio cambió. Revisa la cotización nueva antes de continuar.");
    s.reservas.some((r) => r.mascotaId === m.id && s.franjas.find((x) => x.id === r.franjaId).fecha === f.fecha
      && (retencionViva(s, r) || ["confirmada", "en_curso"].includes(r.estado)))
      && error(`${m.nombre} ya tiene una reserva para ese día.`);
    if (o.libres < 1) {
      s.sinCupo.push({ franjaId: f.id, sedeId: f.sedeId, en: ahora(s) });
      return null; // se registra la demanda sin cupo (CU-RES-T2)
    }
    const r = {
      id: id(), codigo: `HD-${1000 + s.reservas.length + 1}`, duenoId: a.id, mascotaId: m.id, sedeId: f.sedeId, franjaId: f.id,
      servicioId: o.servicio.id, servicio: o.servicio.nombre, precio: o.servicio.precio, comisionPb: COMISION_PB,
      condiciones: o.servicio.condiciones, indicaciones: m.indicaciones, clave: d.clave,
      estado: "retenida", creadaEn: ahora(s), venceEn: ahora(s) + RETENCION_MIN * MIN,
    };
    s.reservas.push(r);
    evento(s, a, "CupoRetenido", r.id);
    return r;
  }
  function liberarVencidas(s) {
    const v = s.reservas.filter((r) => r.estado === "retenida" && r.venceEn <= ahora(s));
    v.forEach((r) => { r.estado = "vencida"; evento(s, null, "RetencionVencida", r.id); });
    return v.length;
  }
  function pedirCancelacion(s, a, rid, motivo) {
    const r = verReserva(s, a, rid);
    exige(a, "dueno", "atencion");
    ["retenida", "confirmada"].includes(r.estado) || error("Esta reserva ya no se puede cancelar.");
    r.cancelacion?.estado === "pendiente" && error("Ya hay una solicitud de cancelación en revisión.");
    motivo = texto(motivo, "el motivo");
    if (r.estado === "retenida") { // sin pago no hay nada que revisar
      r.estado = "cancelada";
      r.cancelacion = { motivo, en: ahora(s), estado: "aprobada", respuesta: "Cancelada antes del pago." };
      return evento(s, a, "ReservaCancelada", r.id, motivo);
    }
    r.cancelacion = { motivo, en: ahora(s), estado: "pendiente", respuesta: "" };
    evento(s, a, "CancelacionSolicitada", r.id, motivo);
  }
  function resolverCancelacion(s, a, rid, aprobar, respuesta) {
    exige(a, "atencion");
    const r = verReserva(s, a, rid);
    r.cancelacion?.estado === "pendiente" || error("Esta cancelación ya fue resuelta.");
    respuesta = texto(respuesta, "la respuesta para el dueño");
    aprobar && r.estado !== "confirmada" && error("La jornada ya empezó, así que no se puede aprobar.");
    Object.assign(r.cancelacion, { estado: aprobar ? "aprobada" : "rechazada", respuesta, resueltaEn: ahora(s) });
    if (aprobar) r.estado = "cancelada";
    evento(s, a, aprobar ? "ReservaCancelada" : "CancelacionRechazada", r.id, respuesta);
  }

  // ---------------- Cobros (PAG) ----------------
  const pagoDe = (s, rid) => s.pagos.find((p) => p.reservaId === rid);
  function iniciarPago(s, a, rid) {
    exige(a, "dueno");
    const r = verReserva(s, a, rid);
    const previo = pagoDe(s, rid);
    if (previo) return previo; // pulsar dos veces reutiliza el intento
    retencionViva(s, r) || error("El tiempo para pagar terminó. Vuelve a buscar cupo.");
    const p = { id: id(), reservaId: rid, importe: r.precio, estado: "pendiente", creadoEn: ahora(s), referencia: `PSP-${id().slice(0, 8)}`, tarifa: null };
    s.pagos.push(p);
    evento(s, a, "PagoIniciado", r.id);
    return p;
  }
  function diferencia(s, pagoId, tipo, detalle) {
    if (!s.diferencias.some((d) => d.pagoId === pagoId && d.tipo === tipo && !d.resueltaEn))
      s.diferencias.push({ id: id(), pagoId, tipo, detalle, en: ahora(s), resueltaEn: null, resolucion: "" });
  }
  function procesarAviso(s, v) {
    if (s.avisos.some((x) => x.eventoId === v.eventoId && x.resultado !== "firma_invalida")) return "repetido";
    const p = s.pagos.find((x) => x.id === v.pagoId);
    let resultado;
    if (!v.firmaValida || !p) resultado = "firma_invalida";
    else if (v.importe !== p.importe) {
      resultado = "importe_distinto";
      diferencia(s, p.id, "Importe distinto", `Se esperaban ${p.importe} centavos y el aviso trae ${v.importe}.`);
    } else if (p.estado !== "pendiente") resultado = "ya_aplicado";
    else {
      const r = busca(s.reservas, p.reservaId, "la reserva");
      Object.assign(p, { estado: "capturado", capturadoEn: ahora(s), tarifa: Math.round(p.importe * 0.0575) });
      s.extracto.push({ id: id(), referencia: p.referencia, importe: p.importe, fecha: hoy(s) });
      if (retencionViva(s, r)) {
        r.estado = "confirmada";
        evento(s, null, "ReservaConfirmada", r.id);
        resultado = "confirmada";
      } else {
        if (r.estado === "retenida") { r.estado = "vencida"; evento(s, null, "RetencionVencida", r.id); }
        diferencia(s, p.id, "Pago tardío", "El pago llegó cuando la reserva ya no estaba retenida. No se reasigna el cupo.");
        resultado = "pago_tardio";
      }
    }
    s.avisos.push({ id: id(), eventoId: v.eventoId, pagoId: v.pagoId, resultado, en: ahora(s) });
    return resultado;
  }
  const devuelto = (s, pagoId) => s.reembolsos.filter((x) => x.pagoId === pagoId && x.estado !== "rechazado")
    .reduce((t, x) => t + x.importe, 0);
  function pedirReembolso(s, a, d) {
    exige(a, "finanzas");
    const previo = s.reembolsos.find((x) => x.clave === d.clave);
    if (previo) return previo;
    const p = busca(s.pagos, d.pagoId, "el pago");
    p.estado === "capturado" || error("Solo se devuelve un pago cobrado.");
    const importe = centavos(d.importe, "El monto");
    importe + devuelto(s, p.id) <= p.importe || error("La suma devuelta no puede superar lo cobrado.");
    const x = { id: id(), pagoId: p.id, importe, motivo: texto(d.motivo, "el motivo"), clave: d.clave, estado: "pendiente", en: ahora(s) };
    s.reembolsos.push(x);
    evento(s, a, "ReembolsoSolicitado", p.reservaId, x.motivo);
    return x;
  }
  function cerrarReembolso(s, a, xid, confirmado) {
    exige(a, "finanzas");
    const x = busca(s.reembolsos, xid, "la devolución");
    x.estado === "pendiente" || error("Esta devolución ya tiene respuesta.");
    x.estado = confirmado ? "confirmado" : "rechazado";
    evento(s, a, confirmado ? "ReembolsoConfirmado" : "ReembolsoRechazado", busca(s.pagos, x.pagoId, "el pago").reservaId);
  }

  // ---------------- Cuidado y reporte (CUI) ----------------
  const jornada = (s, a, rid) => {
    const r = s.reservas.find((x) => x.id === rid) || error("No se encontró la reserva.");
    exigeSede(s, a, r.sedeId);
    return { r, rep: s.reportes.find((x) => x.reservaId === rid) };
  };
  function recibir(s, a, rid) {
    const { r, rep } = jornada(s, a, rid);
    if (rep) return rep; // una sola recepción por reserva
    r.estado === "confirmada" || error("Solo se recibe una mascota con reserva confirmada.");
    r.cancelacion?.estado === "pendiente" && error("Hay una cancelación en revisión. Consulta con atención antes de recibirla.");
    s.franjas.find((f) => f.id === r.franjaId).fecha === hoy(s) || error("Esta reserva no es para hoy.");
    const n = {
      id: id(), reservaId: rid, cuidadorId: a.id, fecha: hoy(s), recibidaEn: ahora(s), recibidaPor: a.nombre, entregadaEn: null, entregadaPor: "", entregadaA: "",
      actividades: [], fotos: [], resumen: "", publicadoEn: null, avisadoEn: null, consultadoEn: null, versiones: [],
    };
    s.reportes.push(n);
    r.estado = "en_curso";
    evento(s, a, "JornadaIniciada", rid);
    return n;
  }
  function registrarActividad(s, a, rid, d) {
    const { r, rep } = jornada(s, a, rid);
    rep && r.estado === "en_curso" || error("La jornada no está en curso.");
    ACTIVIDADES.includes(d.tipo) || error("Elige el tipo de actividad.");
    const en = d.hora ? instante(rep.fecha, d.hora) : ahora(s);
    // El campo de hora no trae segundos: se compara por minuto.
    Math.floor(en / MIN) >= Math.floor(rep.recibidaEn / MIN) && en <= ahora(s) || error("La hora debe estar entre la llegada y este momento.");
    rep.actividades.push({ id: id(), tipo: d.tipo, detalle: String(d.detalle || "").trim(), en, autor: a.nombre });
    evento(s, a, "ActividadRegistrada", rid, d.tipo);
  }
  const editable = (s, a, rid) => {
    const { rep } = jornada(s, a, rid);
    rep || error("Primero registra la llegada de la mascota.");
    rep.publicadoEn && error("El reporte ya está publicado. Usa la opción de corregir.");
    return rep;
  };
  const agregarFoto = (s, a, rid, src, verificada) =>
    editable(s, a, rid).fotos.push({ id: id(), src, verificadaEn: verificada ? ahora(s) : null });
  const quitarFoto = (s, a, rid, fid) => {
    const rep = editable(s, a, rid);
    rep.fotos = rep.fotos.filter((f) => f.id !== fid);
  };
  const guardarResumen = (s, a, rid, resumen) => { editable(s, a, rid).resumen = String(resumen).trim(); };
  const faltantes = (rep) => [
    !rep.resumen && "el resumen", !rep.fotos.some((f) => f.verificadaEn) && "una foto verificada",
  ].filter(Boolean);
  function publicarReporte(s, a, rid) {
    const { rep } = jornada(s, a, rid);
    rep || error("Primero registra la llegada de la mascota.");
    if (rep.publicadoEn) return rep; // repetir no crea otro reporte
    const falta = faltantes(rep);
    falta.length && error(`El reporte sigue en borrador. Falta ${falta.join(" y ")}.`);
    rep.publicadoEn = rep.avisadoEn = ahora(s);
    evento(s, a, "ReportePublicado", rid);
    return rep;
  }
  function entregar(s, a, rid, entregadaA) {
    const { r, rep } = jornada(s, a, rid);
    if (rep?.entregadaEn) return;
    rep && r.estado === "en_curso" || error("La jornada no está en curso.");
    Object.assign(rep, { entregadaA: texto(entregadaA, "quién retira a la mascota"), entregadaPor: a.nombre, entregadaEn: ahora(s) });
    Object.assign(r, { estado: "completada", completadaEn: ahora(s) });
    if (!s.origenes.some((o) => o.duenoId === r.duenoId))
      s.origenes.push({ duenoId: r.duenoId, reservaId: rid, canal: s.cuentas.find((c) => c.id === r.duenoId).canal || "Sin atribución", en: ahora(s) });
    evento(s, a, "ReservaCompletada", rid);
  }
  function corregirReporte(s, a, rid, resumen, motivo) {
    const { rep } = jornada(s, a, rid);
    rep?.publicadoEn || error("Solo se corrige un reporte publicado.");
    resumen = texto(resumen, "el resumen corregido");
    motivo = texto(motivo, "el motivo de la corrección");
    resumen !== rep.resumen || error("El resumen no tiene cambios.");
    rep.versiones.push({ numero: rep.versiones.length + 1, resumen: rep.resumen, motivo, autor: a.nombre, en: ahora(s) });
    rep.resumen = resumen;
    evento(s, a, "ReporteRectificado", rid, motivo);
  }
  function marcarConsulta(s, a, rid) {
    const rep = verReporte(s, a, rid);
    if (a.rol === "dueno" && !rep.consultadoEn) rep.consultadoEn = ahora(s);
  }
  // en_plazo | vencido | publicado | null (aún no aplica)
  function estadoReporte(s, r) {
    const rep = s.reportes.find((x) => x.reservaId === r.id);
    if (rep?.publicadoEn) return "publicado";
    if (r.estado !== "completada") return null;
    return ahora(s) > r.completadaEn + PLAZO_REPORTE_MIN * MIN ? "vencido" : "en_plazo";
  }
  function valorar(s, a, rid, nota, comentario) {
    exige(a, "dueno");
    const r = verReserva(s, a, rid);
    r.estado === "completada" || error("Solo se valora una jornada completada.");
    nota = Number(nota);
    nota >= 1 && nota <= 5 || error("Elige una calificación del 1 al 5.");
    r.valoracion = { nota, comentario: String(comentario || "").trim(), en: ahora(s) };
  }

  // ---------------- Atención (ATN) ----------------
  function verCaso(s, a, cid) {
    const c = s.casos.find((x) => x.id === cid);
    return c && (a.rol === "atencion" || c.solicitanteId === a.id) ? c : error("No encontramos ese caso en tu cuenta.");
  }
  const mensajesVisibles = (a, c) => c.mensajes.filter((m) => m.visible || a.rol === "atencion");
  function abrirCaso(s, a, d) {
    exige(a, "dueno");
    if (d.reservaId) verReserva(s, a, d.reservaId);
    const c = {
      id: id(), codigo: `CASO-${100 + s.casos.length + 1}`, solicitanteId: a.id, reservaId: d.reservaId || "", tipo: texto(d.tipo, "el motivo"),
      asunto: texto(d.asunto, "el asunto"), estado: "abierto", prioridad: "normal", responsable: "Equipo de atención", abiertoEn: ahora(s), escalado: null, resolucion: "",
      mensajes: [{ autor: a.nombre, texto: texto(d.detalle, "la descripción"), visible: true, en: ahora(s) }],
    };
    s.casos.push(c);
    evento(s, a, "CasoAbierto", c.id);
    return c;
  }
  function responderCaso(s, a, cid, mensaje, visible) {
    const c = verCaso(s, a, cid);
    c.estado === "resuelto" && error("El caso está cerrado. Reábrelo para escribir.");
    c.mensajes.push({ autor: a.nombre, texto: texto(mensaje, "el mensaje"), visible: a.rol === "dueno" || !!visible, en: ahora(s) });
  }
  function escalarCaso(s, a, cid, d) {
    exige(a, "atencion");
    const c = verCaso(s, a, cid);
    c.estado === "resuelto" && error("El caso ya está cerrado.");
    c.escalado = { hechos: texto(d.hechos, "los hechos"), receptor: texto(d.receptor, "a quién se avisó"), accion: texto(d.accion, "la próxima acción"), contacto: d.contacto || "", en: ahora(s) };
    c.prioridad = "urgente";
    evento(s, a, "CasoEscalado", c.id, c.escalado.receptor);
  }
  function resolverCaso(s, a, cid, resolucion) {
    exige(a, "atencion");
    const c = verCaso(s, a, cid);
    c.estado === "resuelto" && error("El caso ya está cerrado.");
    c.resolucion = texto(resolucion, "cómo se resolvió");
    c.estado = "resuelto";
    c.resueltoEn = ahora(s);
    c.mensajes.push({ autor: a.nombre, texto: c.resolucion, visible: true, en: ahora(s) });
    evento(s, a, "CasoResuelto", c.id);
  }
  function reabrirCaso(s, a, cid, motivo) {
    const c = verCaso(s, a, cid);
    c.estado === "resuelto" || error("El caso ya está abierto.");
    motivo = texto(motivo, "el motivo");
    c.estado = "abierto";
    c.mensajes.push({ autor: a.nombre, texto: motivo, visible: true, en: ahora(s) });
    evento(s, a, "CasoReabierto", c.id);
  }

  // ---------------- Conciliación y liquidación (LIQ) ----------------
  function conciliar(s) {
    const vistas = new Set();
    const filas = s.extracto.map((e) => {
      const p = s.pagos.find((x) => x.referencia === e.referencia && x.estado === "capturado");
      const repetida = vistas.has(e.referencia);
      vistas.add(e.referencia);
      const resultado = repetida ? "Fila repetida" : !p ? "Sin registro interno" : p.importe !== e.importe ? "Importe distinto" : "Cuadrado";
      return { ...e, pago: p, resultado };
    });
    s.pagos.filter((p) => p.estado === "capturado" && !vistas.has(p.referencia))
      .forEach((p) => filas.push({ id: p.id, referencia: p.referencia, importe: null, pago: p, resultado: "Falta en el extracto" }));
    return filas;
  }
  function registrarDiferencias(s, a) {
    exige(a, "finanzas");
    conciliar(s).filter((f) => f.pago && ["Importe distinto", "Falta en el extracto"].includes(f.resultado)
      && !s.diferencias.some((d) => d.pagoId === f.pago.id && d.tipo === f.resultado))
      .forEach((f) => diferencia(s, f.pago.id, f.resultado, `Referencia ${f.referencia}.`));
  }
  function resolverDiferencia(s, a, did, resolucion) {
    exige(a, "finanzas");
    const d = busca(s.diferencias, did, "la diferencia");
    d.resueltaEn && error("La diferencia ya está resuelta.");
    d.resolucion = texto(resolucion, "cómo se resolvió");
    d.resueltaEn = ahora(s);
    evento(s, a, "DiferenciaResuelta", s.pagos.find((p) => p.id === d.pagoId).reservaId, d.resolucion);
  }
  const parteAliado = (importe, r) => importe - Math.round((importe * r.comisionPb) / 10_000);
  function partidasPendientes(s, sedeId) {
    const usadas = new Set(s.liquidaciones.flatMap((l) => l.partidas.map((x) => x.origenId)));
    const cuadrados = new Set(conciliar(s).filter((f) => f.resultado === "Cuadrado").map((f) => f.pago.id));
    const partidas = [];
    for (const p of s.pagos.filter((x) => x.estado === "capturado")) {
      const r = s.reservas.find((x) => x.id === p.reservaId);
      const difs = s.diferencias.filter((d) => d.pagoId === p.id);
      const revisado = difs.every((d) => d.resueltaEn) && (cuadrados.has(p.id) || difs.length > 0);
      if (r.sedeId !== sedeId || r.estado !== "completada" || !revisado) continue;
      if (!usadas.has(p.id)) partidas.push({ origenId: p.id, reserva: r.codigo, tipo: "Cobro", bruto: p.importe, neto: parteAliado(p.importe, r) });
      s.reembolsos.filter((x) => x.pagoId === p.id && x.estado === "confirmado" && !usadas.has(x.id))
        .forEach((x) => partidas.push({ origenId: x.id, reserva: r.codigo, tipo: "Devolución", bruto: -x.importe, neto: -parteAliado(x.importe, r) }));
    }
    return partidas;
  }
  function prepararLiquidacion(s, a, sedeId) {
    exige(a, "finanzas");
    const partidas = partidasPendientes(s, sedeId);
    partidas.length || error("No hay partidas revisadas y pendientes para esta sede.");
    const l = { id: id(), codigo: `LIQ-${String(s.liquidaciones.length + 1).padStart(3, "0")}`, sedeId, partidas, neto: partidas.reduce((t, x) => t + x.neto, 0), estado: "borrador", creadaEn: ahora(s), referencia: "" };
    s.liquidaciones.push(l);
    evento(s, a, "LiquidacionPreparada", l.id);
    return l;
  }
  function aprobarLiquidacion(s, a, lid) {
    exige(a, "finanzas");
    const l = busca(s.liquidaciones, lid, "la liquidación");
    l.estado === "borrador" || error("La liquidación ya fue aprobada.");
    l.estado = "aprobada";
    evento(s, a, "LiquidacionAprobada", l.id);
  }
  function transferirLiquidacion(s, a, lid, referencia) {
    exige(a, "finanzas");
    const l = busca(s.liquidaciones, lid, "la liquidación");
    l.estado === "aprobada" || error("Primero hay que aprobar la liquidación.");
    l.neto > 0 || error("El neto no es positivo: no corresponde transferir.");
    referencia = texto(referencia, "la referencia de la transferencia");
    s.liquidaciones.some((x) => x.referencia === referencia) && error("Esa referencia ya se usó en otra liquidación.");
    Object.assign(l, { estado: "pagada", referencia, pagadaEn: ahora(s) });
    evento(s, a, "LiquidacionPagada", l.id, referencia);
  }
  function registrarCosto(s, a, rid, minutos) {
    exige(a, "finanzas");
    minutos = Number(minutos);
    minutos >= 0 && Number.isFinite(minutos) || error("Escribe los minutos de atención.");
    // 6 minutos cuestan USD 0,28 en el presupuesto (sección 13).
    busca(s.reservas, rid, "la reserva").costoAtencion = Math.round((minutos * 28) / 6);
  }

  // ---------------- Datos y calidad (DAT) ----------------
  function procesarEvento(s, e) {
    if (s.procesados.some((x) => x.id === e.id)) return "repetido";
    const resultado = e.version === 1 ? "aplicado" : "en_revision";
    s.procesados.push({ id: e.id, resultado, en: ahora(s) });
    return resultado;
  }
  const REGLAS = [
    { codigo: "REP-01", nombre: "Toda jornada completada tiene reporte al vencer el plazo", duenoDato: "Cuidado",
      universo: (s) => s.reservas.filter((r) => ["publicado", "vencido"].includes(estadoReporte(s, r))),
      falla: (s, r) => estadoReporte(s, r) === "vencido" },
    { codigo: "PAG-01", nombre: "Toda reserva confirmada o atendida tiene un pago cobrado", duenoDato: "Cobros",
      universo: (s) => s.reservas.filter((r) => ["confirmada", "en_curso", "completada"].includes(r.estado)),
      falla: (s, r) => pagoDe(s, r.id)?.estado !== "capturado" },
    { codigo: "COS-01", nombre: "Toda reserva completada tiene costo de atención", duenoDato: "Finanzas",
      universo: (s) => s.reservas.filter((r) => r.estado === "completada"),
      falla: (s, r) => r.costoAtencion == null },
  ];
  function ejecutarReglas(s, a) {
    exige(a, "datos");
    for (const g of REGLAS) {
      const u = g.universo(s);
      const malas = u.filter((r) => g.falla(s, r));
      s.ejecuciones.push({ id: id(), regla: g.codigo, evaluados: u.length, fallos: malas.length, en: ahora(s) });
      malas.forEach((r) => {
        const abierta = s.incidencias.find((i) => i.regla === g.codigo && i.reservaId === r.id && i.estado === "abierta");
        if (!abierta) s.incidencias.push({ id: id(), regla: g.codigo, reservaId: r.id, duenoDato: g.duenoDato, estado: "abierta", en: ahora(s) });
      });
      // Se cierra solo cuando la nueva medición demuestra la corrección en la fuente.
      s.incidencias.filter((i) => i.regla === g.codigo && i.estado === "abierta" && !malas.some((r) => r.id === i.reservaId))
        .forEach((i) => Object.assign(i, { estado: "corregida", cerradaEn: ahora(s) }));
    }
  }

  // ---------------- Tecnología (TEC) ----------------
  function darAcceso(s, a, d) {
    exige(a, "tecnologia");
    const correo = texto(d.correo, "el correo").toLowerCase();
    s.cuentas.some((c) => c.correo === correo) && error("Ese correo ya tiene acceso.");
    ["cuidador", "atencion", "finanzas", "datos", "operaciones"].includes(d.rol) || error("Elige un rol.");
    const c = { id: id(), nombre: texto(d.nombre, "el nombre"), correo, rol: d.rol, alcance: texto(d.alcance, "el alcance"), venceEl: d.vence || "" };
    s.cuentas.push(c);
    evento(s, a, "AccesoOtorgado", c.id, c.alcance);
  }
  const PRUEBAS = { unitarias: "Unitarias", integracion: "Integración", contratos: "Contratos", ultimoCupo: "Último cupo con dos solicitudes", privacidad: "Privacidad del reporte" };
  const pruebasOk = (c) => Object.keys(PRUEBAS).every((k) => c.pruebas[k]);
  function registrarCambio(s, a, d) {
    exige(a, "tecnologia");
    const ref = texto(d.referencia, "la referencia de Git");
    s.cambios.some((c) => c.referencia === ref) && error("Ese cambio ya está registrado.");
    s.cambios.push({ id: id(), referencia: ref, titulo: texto(d.titulo, "el título"), version: texto(d.version, "la versión"),
      pruebas: Object.fromEntries(Object.keys(PRUEBAS).map((k) => [k, !!d[k]])), ambiente: "Integración", historial: [] });
  }
  function promover(s, a, cid, evidencia) {
    exige(a, "tecnologia");
    const c = busca(s.cambios, cid, "el cambio");
    pruebasOk(c) || error("Hay pruebas obligatorias sin pasar. La versión no se promueve.");
    const sig = { "Integración": "Preproducción", "Preproducción": "Producción" }[c.ambiente] || error("La versión ya está en producción.");
    sig === "Producción" && s.restauraciones.at(-1)?.resultado !== "correcta" && error("Falta una prueba de restauración correcta antes de producción.");
    c.ambiente = sig;
    c.historial.push({ ambiente: sig, evidencia: texto(evidencia, "la evidencia de la comprobación"), en: ahora(s) });
    evento(s, a, "VersionDesplegada", c.id, sig);
  }
  function revertir(s, a, cid, motivo) {
    exige(a, "tecnologia");
    const c = busca(s.cambios, cid, "el cambio");
    c.ambiente !== "Integración" || error("La versión no está desplegada.");
    c.historial.push({ ambiente: `Retirada de ${c.ambiente}`, evidencia: texto(motivo, "el motivo"), en: ahora(s) });
    c.ambiente = "Integración";
    evento(s, a, "VersionRevertida", c.id, motivo);
  }
  function registrarRestauracion(s, a, d) {
    exige(a, "tecnologia");
    const [rto, rpo] = [Number(d.rto), Number(d.rpo)];
    rto >= 0 && rpo >= 0 && d.rto !== "" && d.rpo !== "" || error("Escribe las horas medidas.");
    // Objetivos iniciales de RNF-07: RPO 24 h y RTO 4 h.
    s.restauraciones.push({ id: id(), copia: texto(d.copia, "la copia usada"), rto, rpo, resultado: d.completa && rto <= 4 && rpo <= 24 ? "correcta" : "fallida", en: ahora(s) });
  }

  // ---------------- Dirección (DIR) ----------------
  function registrarDecision(s, a, d) {
    exige(a, "direccion");
    s.decisiones.push({ id: id(), tema: texto(d.tema, "el tema"), contexto: texto(d.contexto, "el contexto"), acuerdo: texto(d.acuerdo, "el acuerdo"),
      responsable: String(d.responsable || "").trim(), revisar: d.revisar || "", estado: String(d.responsable || "").trim() ? "registrada" : "borrador", en: ahora(s) });
  }
  function guardarRiesgo(s, a, d) {
    exige(a, "direccion");
    const [p, i] = [Number(d.probabilidad), Number(d.impacto)];
    [p, i].every((n) => n >= 1 && n <= 5) || error("Probabilidad e impacto van del 1 al 5.");
    const x = d.id ? busca(s.riesgos, d.id, "el riesgo") : { id: id() };
    Object.assign(x, { nombre: texto(d.nombre, "el riesgo"), probabilidad: p, impacto: i, mitigacion: texto(d.mitigacion, "la mitigación"),
      disparador: texto(d.disparador, "la señal para actuar"), responsable: texto(d.responsable, "el responsable"), revisar: texto(d.revisar, "la fecha de revisión"), estado: d.estado || "vigilado" });
    if (!d.id) s.riesgos.push(x);
  }
  function guardarAcuerdo(s, a, d) {
    exige(a, "direccion");
    s.acuerdos.push({ id: id(), accion: texto(d.accion, "la acción"), responsable: texto(d.responsable, "el responsable"), plazo: texto(d.plazo, "el plazo"), estado: "pendiente", evidencia: "" });
  }
  function cerrarAcuerdo(s, a, xid, evidencia) {
    exige(a, "direccion");
    const x = busca(s.acuerdos, xid, "el acuerdo");
    x.evidencia = texto(evidencia, "el comprobante");
    x.estado = "cumplido";
  }
  // Cálculo de la sección 13: precio en USD y porcentajes como 15 o 5,75.
  function equilibrio({ precio, comision, pasarela, variable, fijo }) {
    const aporte = precio * (comision / 100) - precio * (pasarela / 100) - variable;
    // El informe redondea el aporte del caso base; los volúmenes coinciden.
    return { aporte, reservas: aporte > 0.000001 ? Math.ceil(fijo / aporte - 1e-9) : null };
  }
  function indicadores(s) {
    const f = hoy(s);
    const franjas = s.franjas.filter((x) => x.fecha <= f);
    const ofrecidos = franjas.reduce((t, x) => t + x.capacidad, 0);
    const usados = franjas.reduce((t, x) => t + ocupadas(s, x.id), 0);
    const completas = s.reservas.filter((r) => r.estado === "completada");
    const reportes = completas.filter((r) => estadoReporte(s, r) !== "en_plazo").map((r) => {
      const rep = s.reportes.find((x) => x.reservaId === r.id);
      return !!rep?.publicadoEn && rep.publicadoEn <= r.completadaEn + PLAZO_REPORTE_MIN * MIN;
    });
    const medibles = completas.filter((r) => r.costoAtencion != null && pagoDe(s, r.id)?.tarifa != null);
    const margen = medibles.reduce((t, r) => t + r.precio - parteAliado(r.precio, r) - pagoDe(s, r.id).tarifa - r.costoAtencion, 0);
    // Cohorte cerrada: primera jornada hace 30 días o más (RF-52).
    const porDueno = Object.groupBy(completas, (r) => r.duenoId);
    const cohorte = Object.values(porDueno).map((x) => x.map((r) => r.completadaEn).sort((p, q) => p - q))
      .filter(([primera]) => ahora(s) - primera >= 30 * 1440 * MIN);
    const repiten = cohorte.filter((x) => x[1] && x[1] - x[0] <= 30 * 1440 * MIN).length;
    return { ofrecidos, usados, completas: completas.length, reportesMedidos: reportes.length, reportesATiempo: reportes.filter(Boolean).length, medibles: medibles.length, margen, cohorte: cohorte.length, repiten, clientes: Object.keys(porDueno).length };
  }

  return {
    MIN, ACTIVIDADES, PRUEBAS, REGLAS, PLAZO_REPORTE_MIN, id, ahora, hoy, fechaLocal, instante, asignado, verReserva, verReporte, enVivo,
    registrarCuenta, guardarMascota, altaAliado, cambiarSede, asignarPersonal, retirarPersonal,
    ocupadas, libres, retencionViva, publicarFranja, guardarServicio, ofertas, solicitarReserva, liberarVencidas, pedirCancelacion, resolverCancelacion,
    pagoDe, iniciarPago, procesarAviso, devuelto, pedirReembolso, cerrarReembolso,
    recibir, registrarActividad, agregarFoto, quitarFoto, guardarResumen, faltantes, publicarReporte, entregar, corregirReporte, marcarConsulta, estadoReporte, valorar,
    verCaso, mensajesVisibles, abrirCaso, responderCaso, escalarCaso, resolverCaso, reabrirCaso,
    conciliar, registrarDiferencias, resolverDiferencia, partidasPendientes, prepararLiquidacion, aprobarLiquidacion, transferirLiquidacion, registrarCosto,
    procesarEvento, ejecutarReglas, darAcceso, pruebasOk, registrarCambio, promover, revertir, registrarRestauracion,
    registrarDecision, guardarRiesgo, guardarAcuerdo, cerrarAcuerdo, equilibrio, indicadores,
  };
})();
if (typeof module !== "undefined") module.exports = Dominio;
