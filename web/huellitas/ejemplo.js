// Datos ficticios para probar la interfaz. Ninguna persona ni guardería es real.
const datosEjemplo = (D = Dominio) => {
  const t = Date.now();
  const dia = (n) => D.fechaLocal(t + n * 1440 * D.MIN);
  const s = {
    desfase: 0,
    cuentas: [
      { id: "u-valeria", nombre: "Valeria Cedeño", correo: "valeria@ejemplo.test", rol: "dueno", canal: "Recomendación", consentidoEn: t },
      { id: "u-marco", nombre: "Marco Intriago", correo: "marco@ejemplo.test", rol: "dueno", canal: "Instagram", consentidoEn: t },
      { id: "u-diego", nombre: "Diego Loor", correo: "diego@ejemplo.test", rol: "cuidador" },
      { id: "u-lucia", nombre: "Lucía Vera", correo: "lucia@ejemplo.test", rol: "cuidador" },
      { id: "u-carmen", nombre: "Carmen Zambrano", correo: "carmen@ejemplo.test", rol: "sede" },
      { id: "u-ope", nombre: "Andrés Mora", correo: "operaciones@ejemplo.test", rol: "operaciones" },
      { id: "u-ate", nombre: "Paola Ruiz", correo: "atencion@ejemplo.test", rol: "atencion" },
      { id: "u-fin", nombre: "Tomás Vélez", correo: "finanzas@ejemplo.test", rol: "finanzas" },
      { id: "u-dat", nombre: "Sara Molina", correo: "datos@ejemplo.test", rol: "datos" },
      { id: "u-tec", nombre: "Iván Castro", correo: "tecnologia@ejemplo.test", rol: "tecnologia" },
      { id: "u-dir", nombre: "Elena Bravo", correo: "direccion@ejemplo.test", rol: "direccion" },
    ],
    mascotas: [
      { id: "m-canela", duenoId: "u-valeria", nombre: "Canela", especie: "perro", color: "#c98a4b", indicaciones: "Come a las 12:30, media taza. Le asustan los truenos." },
      { id: "m-michi", duenoId: "u-valeria", nombre: "Michi", especie: "gato", color: "#7d8794", indicaciones: "Prefiere un lugar tranquilo, lejos de los perros." },
      { id: "m-toby", duenoId: "u-marco", nombre: "Toby", especie: "perro", color: "#5b4636", indicaciones: "Toma su pastilla a las 10:00 con comida." },
    ],
    sedes: [
      { id: "s-rio", nombre: "Patitas del Río", aliado: "Patitas del Río", ciudad: "Quevedo", direccion: "Sector San Camilo", contacto: "Carmen Zambrano", revisor: "Andrés Mora", estado: "activa", evidencia: "Visita y ficha revisadas" },
      { id: "s-canela", nombre: "Casa Jardín", aliado: "Casa Jardín", ciudad: "Quevedo", direccion: "Sector El Guayacán", contacto: "Rosa Peña", revisor: "Andrés Mora", estado: "activa", evidencia: "Visita y ficha revisadas" },
      { id: "s-patio", nombre: "El Patio de Toto", aliado: "El Patio de Toto", ciudad: "Quevedo", direccion: "Sector Venus del Río", contacto: "Luis Arce", revisor: "Andrés Mora", estado: "en_revision", evidencia: "" },
    ],
    personal: [
      { id: "p1", cuentaId: "u-carmen", sedeId: "s-rio", rol: "sede", activo: true },
      { id: "p2", cuentaId: "u-diego", sedeId: "s-rio", rol: "cuidador", activo: true },
    ],
    servicios: [
      { id: "v1", sedeId: "s-rio", recurso: "Patio", nombre: "Guardería de día", especies: ["perro"], precio: 1200, condiciones: "Trae carné de vacunas. Cancela antes de la llegada y revisamos tu devolución." },
      { id: "v2", sedeId: "s-rio", recurso: "Sala tranquila", nombre: "Día para gatos", especies: ["gato"], precio: 1200, condiciones: "Trae su transportadora. Cancela antes de la llegada y revisamos tu devolución." },
      { id: "v3", sedeId: "s-canela", recurso: "Jardín", nombre: "Guardería de día", especies: ["perro", "gato"], precio: 1500, condiciones: "Trae su comida en porciones. Cancela antes de la llegada y revisamos tu devolución." },
    ],
    franjas: [], reservas: [], pagos: [], avisos: [], extracto: [], reembolsos: [], diferencias: [], liquidaciones: [], reportes: [], casos: [], eventos: [], procesados: [],
    ejecuciones: [], incidencias: [], origenes: [], sinCupo: [], cambios: [], restauraciones: [], decisiones: [], riesgos: [], acuerdos: [],
  };
  for (let n = -35; n <= 14; n++) {
    s.franjas.push({ id: `f-rio${n}`, sedeId: "s-rio", recurso: "Patio", fecha: dia(n), inicio: "07:00", fin: "23:30", capacidad: n === 1 ? 1 : 6 });
    if (n >= -5) s.franjas.push({ id: `f-sala${n}`, sedeId: "s-rio", recurso: "Sala tranquila", fecha: dia(n), inicio: "07:00", fin: "23:30", capacidad: 2 });
    if (n >= -5) s.franjas.push({ id: `f-jar${n}`, sedeId: "s-canela", recurso: "Jardín", fecha: dia(n), inicio: "08:00", fin: "23:30", capacidad: 4 });
  }

  const reserva = (n, mascotaId, franjaId, estado, extra = {}) => {
    const m = s.mascotas.find((x) => x.id === mascotaId);
    const f = s.franjas.find((x) => x.id === franjaId);
    const v = s.servicios.find((x) => x.sedeId === f.sedeId && x.recurso === f.recurso);
    const inicio = D.instante(f.fecha, f.inicio);
    const r = { id: `r${n}`, codigo: `HD-${1000 + n}`, duenoId: m.duenoId, mascotaId, sedeId: f.sedeId, franjaId, servicioId: v.id, servicio: v.nombre, precio: v.precio, comisionPb: 1500,
      condiciones: v.condiciones, indicaciones: m.indicaciones, clave: `semilla-${n}`, estado, creadaEn: Math.min(t, inicio) - 1440 * D.MIN, venceEn: Math.min(t, inicio) - 1425 * D.MIN,
      ...(estado === "completada" ? { completadaEn: inicio + 600 * D.MIN } : {}), ...extra };
    s.reservas.push(r);
    s.pagos.push({ id: `pg${n}`, reservaId: r.id, importe: r.precio, estado: "capturado", creadoEn: r.creadaEn, capturadoEn: r.creadaEn, referencia: `PSP-EJ${n}`, tarifa: Math.round(r.precio * 0.0575) });
    s.extracto.push({ id: `ex${n}`, referencia: `PSP-EJ${n}`, importe: r.precio, fecha: D.fechaLocal(r.creadaEn) });
    if (estado === "completada" && !s.origenes.some((o) => o.duenoId === r.duenoId))
      s.origenes.push({ duenoId: r.duenoId, reservaId: r.id, canal: s.cuentas.find((c) => c.id === r.duenoId).canal, en: r.completadaEn });
    s.eventos.push({ id: `ev${n}`, tipo: estado === "completada" ? "ReservaCompletada" : "ReservaConfirmada", entidad: r.id, actor: "Sistema", detalle: "", en: r.completadaEn || r.creadaEn, version: 1 });
    return r;
  };
  const reporte = (r, { resumen = "", actividades = [], publicado = false }) => {
    const m = s.mascotas.find((x) => x.id === r.mascotaId);
    const f = s.franjas.find((x) => x.id === r.franjaId);
    const llegada = r.estado === "en_curso" ? t - 200 * D.MIN : D.instante(f.fecha, "08:05");
    const pub = publicado ? r.completadaEn - 20 * D.MIN : null;
    s.reportes.push({ id: `rep-${r.id}`, reservaId: r.id, cuidadorId: "u-diego", fecha: f.fecha, recibidaEn: llegada, recibidaPor: "Diego Loor",
      entregadaEn: r.completadaEn || null, entregadaPor: r.completadaEn ? "Diego Loor" : "", entregadaA: r.completadaEn ? s.cuentas.find((c) => c.id === r.duenoId).nombre : "",
      actividades: actividades.map(([tipo, detalle], i) => ({ id: `${r.id}-a${i}`, tipo, detalle, en: llegada + (publicado ? 60 + i * 110 : 35 + i * 50) * D.MIN, autor: "Diego Loor" })),
      fotos: resumen || r.estado === "en_curso" ? [{ id: `${r.id}-f`, src: `escena:${m.especie}:${m.color}`, verificadaEn: llegada + 60 * D.MIN }] : [],
      resumen, publicadoEn: pub, avisadoEn: pub, consultadoEn: publicado && r.id !== "r3" ? pub : null, versiones: [] });
  };

  reporte(reserva(1, "m-canela", "f-rio-34", "completada", { costoAtencion: 28 }), { resumen: "Primer día. Entró con calma y jugó con dos perros de su tamaño.", publicado: true });
  reporte(reserva(2, "m-canela", "f-rio-20", "completada", { costoAtencion: 19 }), { resumen: "Comió completo y durmió una siesta larga.", publicado: true });
  reporte(reserva(3, "m-michi", "f-sala-2", "completada", { costoAtencion: 28 }), {
    resumen: "Michi estuvo tranquilo todo el día. Comió bien y pasó la tarde en la repisa junto a la ventana.", publicado: true,
    actividades: [["Alimentación", "Terminó su porción."], ["Juego", "Diez minutos con la pluma."], ["Aseo", "Cepillado corto."], ["Descanso", "Durmió junto a la ventana."], ["Alimentación", "Media porción de la tarde."]] });
  reporte(reserva(4, "m-toby", "f-rio-1", "completada"), { actividades: [["Paseo", "Vuelta corta por el patio."]] });
  s.extracto.find((e) => e.id === "ex4").importe = 1100; // diferencia del ejemplo de RF-31
  s.extracto.push({ ...s.extracto.find((e) => e.id === "ex3"), id: "ex3b" });
  reporte(reserva(5, "m-canela", "f-rio0", "en_curso"), {
    actividades: [["Alimentación", "Comió toda su porción."], ["Juego", "Corrió con la pelota en el patio."], ["Descanso", "Siesta a la sombra."]] });
  reserva(6, "m-toby", "f-rio0", "confirmada");
  reserva(7, "m-michi", "f-sala3", "confirmada");
  s.reservas.at(-1).cancelacion = { motivo: "Michi tiene cita con la veterinaria ese día.", en: t - 90 * D.MIN, estado: "pendiente", respuesta: "" };

  s.casos.push({ id: "c1", codigo: "CASO-101", solicitanteId: "u-marco", reservaId: "r4", tipo: "Reporte", asunto: "No me llegó el reporte de Toby", estado: "abierto", prioridad: "normal", responsable: "Equipo de atención", abiertoEn: t - 300 * D.MIN, escalado: null, resolucion: "",
    mensajes: [{ autor: "Marco Intriago", texto: "Ayer recogí a Toby y todavía no veo el reporte ni las fotos.", visible: true, en: t - 300 * D.MIN }, { autor: "Paola Ruiz", texto: "Confirmar con la sede si la jornada tiene fotos.", visible: false, en: t - 240 * D.MIN }] });
  s.cambios.push(
    { id: "cb1", referencia: "PR-14", titulo: "Retención del último cupo", version: "0.4.0", ambiente: "Preproducción", historial: [], pruebas: { unitarias: true, integracion: true, contratos: true, ultimoCupo: true, privacidad: true } },
    { id: "cb2", referencia: "PR-15", titulo: "Acceso temporal a las fotos", version: "0.5.0", ambiente: "Integración", historial: [], pruebas: { unitarias: true, integracion: true, contratos: true, ultimoCupo: true, privacidad: false } });
  s.decisiones.push({ id: "d1", tema: "Oferta inicial", contexto: "Tres integrantes y dos sedes para el piloto.", acuerdo: "Empezar solo con guardería de día.", responsable: "Elena Bravo", revisar: dia(20), estado: "registrada", en: t - 4000 * D.MIN });
  s.riesgos.push(
    { id: "ri1", nombre: "Oferta insuficiente", probabilidad: 4, impacto: 4, mitigacion: "Sumar una sede antes de invertir en anuncios.", disparador: "Consultas por fecha sin guardería disponible.", responsable: "Operaciones", revisar: dia(5), estado: "vigilado" },
    { id: "ri2", nombre: "Reportes faltantes", probabilidad: 3, impacto: 5, mitigacion: "Revisar el caso con la sede y pausar si se repite.", disparador: "Un reporte vencido.", responsable: "Operaciones", revisar: dia(-1), estado: "disparado" });
  s.acuerdos.push({ id: "ac1", accion: "Pedir a las sedes el precio por jornada", responsable: "Andrés Mora", plazo: dia(-2), estado: "pendiente", evidencia: "" },
    { id: "ac2", accion: "Definir el plazo del reporte con cada sede", responsable: "Elena Bravo", plazo: dia(6), estado: "pendiente", evidencia: "" });
  return s;
};
if (typeof module !== "undefined") module.exports = datosEjemplo;
