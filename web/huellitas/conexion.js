// Comparte el estado con las demás pantallas a través de web/servidor.js.
// Cada cambio se ve al instante aquí y se envía en orden. Si otra pantalla se
// adelantó, se parte de lo nuevo y el cambio se vuelve a aplicar con sus reglas:
// así el último cupo solo lo consigue uno.
function conectarSala({ ir = (...x) => fetch(...x), alCambiar, alFallar, espera = 1500 }) {
  let base; let cola = []; let enviando = false; let avisada = 0;
  const sala = { enlace: "", pantallas: 1, texto: () => cola.at(-1)?.texto ?? base.texto };
  const nuevaBase = (d) => {
    base = { v: d.v, texto: JSON.stringify(d.s) };
    let previo = base.texto;
    cola = cola.filter((c) => {
      try { c.texto = previo = c.aplicar(previo); return true; } catch (e) { alFallar(e.message); return false; }
    });
  };
  sala.traer = async () => {
    const r = await ir("vivo/estado");
    if (!r.ok) throw new Error("Esta sala ya no existe. Escanea el código otra vez.");
    const d = await r.json();
    sala.enlace = d.enlace;
    if (!base || d.v > base.v) nuevaBase(d);
  };
  sala.guardar = (texto, aplicar) => { cola.push({ id: `${Date.now()}-${Math.random()}`, texto, aplicar }); return enviar(); };
  async function enviar() {
    if (enviando) return;
    enviando = true;
    while (cola.length) {
      const c = cola[0];
      try {
        const r = await ir("vivo/estado", { method: "POST", headers: { "Content-Type": "application/json" }, body: `{"v":${base.v},"cambio":"${c.id}","s":${c.texto}}` });
        const d = r.status === 403 ? { error: "Esta sala ya no existe. Escanea el código otra vez." } : await r.json();
        if (r.ok) { base = { v: d.v, texto: c.texto }; cola.shift(); continue; }
        if (r.status !== 409 || d.aplicado) cola.shift();
        if (r.status === 409) nuevaBase(d); else { nuevaBase({ v: base.v, s: JSON.parse(base.texto) }); alFallar(d.error); }
        alCambiar();
      } catch {
        alFallar("Sin conexión con la sala. Tu cambio se enviará al volver.");
        await new Promise((listo) => setTimeout(listo, espera));
      }
    }
    enviando = false;
    return ponerse();
  }
  async function ponerse() {
    if (enviando || avisada <= base.v) return;
    try { await sala.traer(); alCambiar(); } catch { /* el próximo aviso lo intenta de nuevo */ }
  }
  sala.avisar = (d) => { avisada = d.v; sala.pantallas = d.pantallas; return ponerse(); };
  sala.escuchar = () => {
    const e = new EventSource("vivo/avisos");
    e.onmessage = (m) => { sala.avisar(JSON.parse(m.data)); alCambiar(); };
    e.onerror = () => { sala.pantallas = 0; alCambiar(); }; // el navegador vuelve a conectarse solo
  };
  return sala;
}
if (typeof module !== "undefined") module.exports = conectarSala;
