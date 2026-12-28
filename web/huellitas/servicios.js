// Conecta las pantallas con los servicios red, agenda y cuidado.
// Lee de los tres, arma el mismo estado que usan las pantallas y cambia las reglas
// que escriben por peticiones: la decisión final la toma el servicio, no el navegador.
const Servicios = (() => {
  const ms = (x) => (x ? Date.parse(x) : null);
  const CAMBIO = { retenida: "CupoRetenido", confirmada: "ReservaConfirmada", vencida: "RetencionVencida", cancelacion_pedida: "CancelacionSolicitada", cancelacion_rechazada: "CancelacionRechazada", cancelada: "ReservaCancelada", en_curso: "JornadaIniciada", completada: "ReservaCompletada" };

  // Respuestas de los servicios → estado de las pantallas. Una parte que no respondió queda vacía.
  function armar(p, { sedes = [], mascotas = [], personal = [], historial = [], sinCupo = [], oferta = { franjas: [], servicios: [] }, reservas = [], jornadas = [] }) {
    const s = { desfase: 0, cuentas: [], pagos: [], avisos: [], extracto: [], reembolsos: [], diferencias: [], liquidaciones: [], origenes: [], casos: [], eventos: [], procesados: [] };
    const junta = (lista, x) => { if (!lista.some((y) => y.id === x.id)) lista.push(x); };
    if (p) junta(s.cuentas, { id: p.cuenta, nombre: p.nombre, rol: p.rol });
    s.sedes = [...sedes];
    s.mascotas = mascotas.map((m) => ({ ...m, duenoId: m.dueno_id }));
    s.personal = personal.map((x) => ({ id: `${x.sede_id}/personal/${x.cuenta_id}`, cuentaId: x.cuenta_id, sedeId: x.sede_id, rol: x.rol, activo: x.activo }));
    personal.forEach((x) => junta(s.cuentas, { id: x.cuenta_id, nombre: x.nombre, rol: x.rol }));
    s.franjas = oferta.franjas.map((f) => ({ ...f, sedeId: f.sede_id }));
    s.servicios = oferta.servicios.map((v) => ({ ...v, sedeId: v.sede_id }));
    const evento = (id, tipo, entidad, en, detalle = "", actor = "") => s.eventos.push({ id, tipo, entidad, en: ms(en), detalle, actor });

    s.reportes = jornadas.map((j) => {
      j.actividades.forEach((a) => evento(a.id, "ActividadRegistrada", j.reserva_id, a.en, a.tipo));
      if (j.publicado_en) evento(`${j.id}-p`, "ReportePublicado", j.reserva_id, j.publicado_en);
      j.versiones.forEach((v) => evento(`${j.id}-${v.numero}`, "ReporteRectificado", j.reserva_id, v.en));
      return {
        id: j.id, reservaId: j.reserva_id, fecha: j.fecha, recibidaEn: ms(j.recibida_en), recibidaPor: j.recibida_por, entregadaEn: ms(j.entregada_en), entregadaPor: j.entregada_por || "", entregadaA: j.entregada_a || "",
        resumen: j.resumen, publicadoEn: ms(j.publicado_en), avisadoEn: ms(j.avisado_en), consultadoEn: ms(j.consultado_en),
        actividades: j.actividades.map((a) => ({ detalle: "", ...a, en: ms(a.en) })),
        fotos: j.fotos.map((f) => ({ id: f.id, src: `api/cuidado/fotos/${f.id}`, verificadaEn: ms(f.verificada_en) })),
        versiones: j.versiones.map((v) => ({ ...v, en: ms(v.en) })),
      };
    });

    s.reservas = reservas.map((r) => {
      const { mascota: m, ...c } = r.cotizacion;
      // Lo que ya no está en la oferta o no es mío se completa con lo acordado al reservar.
      junta(s.mascotas, { ...m, duenoId: r.dueno_id, indicaciones: c.indicaciones });
      junta(s.cuentas, { id: r.dueno_id, nombre: c.dueno_nombre, rol: "dueno" });
      junta(s.sedes, { id: r.sede_id, nombre: c.sede_nombre, estado: "pausada", direccion: "", ciudad: "Quevedo", contacto: "" });
      junta(s.franjas, { id: r.franja_id, sedeId: r.sede_id, recurso: r.recurso, fecha: r.fecha, inicio: r.inicio, fin: r.fin, capacidad: r.capacidad, ocupados: 0 });
      r.historial.forEach((h) => evento(`r${h.id}`, CAMBIO[h.estado], r.id, h.en));
      const rep = s.reportes.find((x) => x.reservaId === r.id);
      // El aviso de `cuidado` a `agenda` tarda un instante: la jornada ya sabe si empezó o terminó.
      const estado = rep?.entregadaEn ? "completada" : rep && r.estado === "confirmada" ? "en_curso" : r.estado;
      return {
        id: r.id, codigo: r.codigo, duenoId: r.dueno_id, mascotaId: r.mascota_id, sedeId: r.sede_id, franjaId: r.franja_id, servicioId: r.servicio_id, servicio: c.servicio, precio: r.precio, comisionPb: r.comision_puntos_base,
        condiciones: c.condiciones, indicaciones: c.indicaciones, estado, creadaEn: ms(r.creada_en), venceEn: ms(r.vence_en), completadaEn: ms(r.completada_en) ?? rep?.entregadaEn ?? null,
        cancelacion: r.cancelacion && { ...r.cancelacion, en: ms(r.cancelacion.en) },
      };
    });
    s.sinCupo = sinCupo.filter((x) => s.franjas.some((f) => f.id === x.franja_id)).map((x) => ({ franjaId: x.franja_id, sedeId: x.sede_id, en: ms(x.en) }));
    historial.forEach((h) => evento(h.id, h.resultado === "habilitada" ? "SedeHabilitada" : "SedePausada", h.sede_id, h.en, h.detalle, h.actor));
    s.eventos.sort((a, b) => a.en - b.en);
    return s;
  }

  function conectar({ ir = (...x) => fetch(...x), alCambiar = () => {}, espera = 3000 } = {}) {
    let s = armar(null, {}); let perfil = null; let texto = ""; let turno = 0; let partes = {}; let desfase = 0; let pasos = []; let guardando = 0; let leyendo = false;
    const yo = { ejemplos: [], caidos: [], get cuenta() { return perfil?.cuenta; }, estado: () => s };

    async function api(ruta, metodo = "GET", cuerpo) {
      const foto = cuerpo instanceof Blob;
      let r; let d;
      try {
        r = await ir(`api/${ruta}`, { method: metodo, ...(cuerpo && { headers: { "Content-Type": foto ? cuerpo.type : "application/json" }, body: foto ? cuerpo : JSON.stringify(cuerpo) }) });
        d = r.status === 204 ? null : await r.json();
      } catch { throw Object.assign(new Error("No hay conexión con Huellitas. Revisa tu internet e intenta de nuevo."), { codigo: 0 }); }
      const reloj = Date.parse(r.headers.get("date")) - Date.now();
      if (reloj) desfase = Math.abs(reloj) > 5000 ? Math.round(reloj / 1000) * 1000 : 0; // el teléfono puede tener mal la hora
      if (!r.ok) throw Object.assign(new Error(d?.error || "No se pudo completar. Intenta de nuevo."), { codigo: r.status });
      return d;
    }

    const RUTAS = () => ({
      sedes: "red/sedes", oferta: "agenda/oferta", reservas: "agenda/reservas", jornadas: "cuidado/jornadas",
      ...{ dueno: { mascotas: "red/mascotas" }, cuidador: { personal: "red/personal" }, sede: { personal: "red/personal" }, operaciones: { historial: "red/sedes/historial", sinCupo: "agenda/sin-cupo" } }[perfil.rol],
    });
    function poner(p, nuevas, caidos) {
      perfil = p; partes = nuevas;
      const t = JSON.stringify([p, nuevas, caidos, desfase]);
      if (t === texto) return;
      texto = t; yo.caidos = caidos; s = armar(p, nuevas); s.desfase = desfase;
      alCambiar();
    }
    const fuera = () => { turno += 1; poner(null, {}, []); };
    yo.traer = async () => {
      if (!perfil) return;
      const mio = ++turno; const p = perfil; const rutas = Object.entries(RUTAS());
      const rs = await Promise.allSettled(rutas.map(([, ruta]) => api(ruta)));
      if (mio !== turno) return; // ya se pidió algo más nuevo
      if (rs.some((r) => r.reason?.codigo === 401)) return fuera();
      const nuevas = {}; const caidos = new Set();
      rs.forEach((r, i) => {
        const [k, ruta] = rutas[i];
        if (r.status === "fulfilled") nuevas[k] = r.value;
        else { if (partes[k]) nuevas[k] = partes[k]; caidos.add(ruta.split("/")[0]); } // se conserva lo último que se supo
      });
      poner(p, nuevas, [...caidos]);
    };
    const entra = async (p) => { fuera(); perfil = p; await yo.traer(); };
    // Lo que se pide en `fn` se envía en orden y después se lee otra vez. Devuelve la última respuesta.
    yo.hacer = async (fn) => {
      pasos = [];
      fn(s);
      const cola = pasos; let x;
      guardando += 1;
      try { try { for (const paso of cola) x = await paso(); } finally { await yo.traer(); } } finally { guardando -= 1; }
      return x;
    };
    yo.entrar = (d) => { pasos.push(async () => entra(await api("red/sesion", "POST", d))); };
    yo.ejemplo = async (cuenta) => entra(await api("red/demo/sesion", "POST", { cuenta }));
    yo.salir = async () => { await api("red/sesion", "DELETE"); fuera(); };
    yo.iniciar = async (cuenta) => {
      yo.ejemplos = await api("red/demo/cuentas").catch((e) => { if (e.codigo === 404) return []; throw e; });
      try { perfil = await api("red/sesion"); } catch (e) { if (e.codigo !== 401 && e.codigo !== 403) throw e; }
      if (cuenta && perfil?.cuenta !== cuenta) await yo.ejemplo(cuenta); else await yo.traer();
    };
    // shortcut: pregunta cada 3 s; pasar a avisos del servidor cuando haya muchas pantallas abiertas.
    yo.escuchar = () => setInterval(yo.repasar, espera);
    // La lectura automática cede el paso: si se cruzara con un guardado, la pantalla mostraría lo anterior.
    yo.repasar = async () => {
      if (guardando || leyendo || globalThis.document?.hidden) return;
      leyendo = true;
      try { await yo.traer(); } finally { leyendo = false; }
    };

    // Mismos nombres que en dominio.js: las pantallas no notan la diferencia.
    const j = (rid) => `cuidado/jornadas/${rid}`;
    const pide = (fn) => (st, a, ...x) => { pasos.push(() => fn(...x)); };
    yo.reglas = {
      registrarCuenta: (st, d) => { pasos.push(async () => entra(await api("red/cuentas", "POST", d))); },
      guardarMascota: pide((d) => api(d.id ? `red/mascotas/${d.id}` : "red/mascotas", d.id ? "PUT" : "POST", d)),
      altaAliado: pide((d) => api("red/sedes", "POST", d)),
      cambiarSede: pide((id, estado, motivo) => api(`red/sedes/${id}/estado`, "PUT", { estado, motivo })),
      asignarPersonal: pide((d) => api(`red/sedes/${d.sedeId}/personal`, "POST", { correo: d.correo })),
      retirarPersonal: pide((id) => api(`red/sedes/${id}`, "DELETE")),
      publicarFranja: pide((d) => (d.id ? api(`agenda/franjas/${d.id}`, "PUT", { capacidad: d.capacidad }) : api("agenda/franjas", "POST", { ...d, sede_id: d.sedeId }))),
      guardarServicio: pide((d) => api(d.id ? `agenda/servicios/${d.id}` : "agenda/servicios", d.id ? "PUT" : "POST", { ...d, sede_id: d.sedeId, precio: Math.round(Number(d.precio) * 100), especies: d.especie === "ambas" ? ["perro", "gato"] : [d.especie] })),
      solicitarReserva: pide(async (d) => { const r = await api("agenda/reservas", "POST", { clave: d.clave, mascota_id: d.mascotaId, franja_id: d.franjaId, servicio_id: d.servicioId, precio_visto: d.precioVisto }); return r.sin_cupo ? null : r; }),
      iniciarPago: (st, a, rid) => ({ id: rid, importe: 0 }),
      procesarAviso: (st, v) => { pasos.push(async () => (await api(`agenda/demo/reservas/${v.pagoId}/pago`, "POST")).resultado); },
      pedirCancelacion: pide((rid, motivo) => api(`agenda/reservas/${rid}/cancelacion`, "POST", { motivo })),
      resolverCancelacion: pide((rid, aprobar, respuesta) => api(`agenda/reservas/${rid}/cancelacion`, "PUT", { aprobar, respuesta })),
      recibir: pide((rid) => api(`${j(rid)}/llegada`, "POST")),
      registrarActividad: pide((rid, d) => api(`${j(rid)}/actividades`, "POST", { tipo: d.tipo, hora: d.hora || null, detalle: d.detalle })),
      guardarResumen: (st, a, rid, resumen) => { if (st.reportes.find((x) => x.reservaId === rid)?.resumen !== resumen.trim()) pasos.push(() => api(`${j(rid)}/resumen`, "PUT", { resumen })); },
      agregarFoto: pide((rid, src) => api(`${j(rid)}/fotos`, "POST", new Blob([Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0))], { type: "image/jpeg" }))),
      quitarFoto: pide((rid, fid) => api(`${j(rid)}/fotos/${fid}`, "DELETE")),
      publicarReporte: pide((rid) => api(`${j(rid)}/publicacion`, "POST")),
      corregirReporte: pide((rid, resumen, motivo) => api(`${j(rid)}/correcciones`, "POST", { resumen, motivo })),
      marcarConsulta: pide((rid) => api(`${j(rid)}/consulta`, "POST")),
      entregar: pide((rid, entregadaA) => api(`${j(rid)}/salida`, "POST", { entregada_a: entregadaA })),
    };
    return yo;
  }
  return { armar, conectar };
})();
if (typeof module !== "undefined") module.exports = Servicios;
