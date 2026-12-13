// =====================================================================
// Web del Grupo 5: llama al microservicio a través del API Gateway
// (nginx reenvía /api/* al contenedor clientes-api).
// =====================================================================

const API = "/api";

const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
const dinero = (n) =>
  Number(n).toLocaleString("es-EC", { style: "currency", currency: "USD" });

// ---------------------------------------------------------------------
// Las 5 consultas
// ---------------------------------------------------------------------
const CONSULTAS = {
  clientes: {
    titulo: "1. Lista de clientes",
    params: [],
    ruta: () => "/clientes",
    mostrar: (datos) => {
      tabla(
        ["ID", "Empresa", "Contacto", "Ciudad", "País"],
        datos.map((c) => [c.id, c.empresa, c.contacto, c.ciudad, c.pais]),
        { clic: (i) => irA("facturas", { cliente: datos[i].id }) }
      );
      pista("Haz clic en un cliente para ver sus facturas.");
    },
  },

  facturas: {
    titulo: "2. Facturas de un cliente",
    params: ["cliente"],
    ruta: (p) => `/clientes/${encodeURIComponent(p.cliente)}/facturas`,
    mostrar: (datos) => {
      const total = datos.facturas.reduce((s, f) => s + Number(f.total), 0);
      resumen([
        ["Cliente", `${datos.cliente} · ${datos.empresa}`],
        ["Facturas", datos.facturas.length],
        ["Total facturado", dinero(total)],
      ]);
      tabla(
        ["Factura", "Fecha", { t: "Total", num: true }],
        datos.facturas.map((f) => [f.factura, f.fecha, { t: dinero(f.total), num: true }]),
        { clic: (i) => irA("detalle", { factura: datos.facturas[i].factura }) }
      );
      pista("Haz clic en una factura para ver su detalle.");
    },
  },

  detalle: {
    titulo: "3. Detalle de factura",
    params: ["factura"],
    ruta: (p) => `/facturas/${encodeURIComponent(p.factura)}`,
    mostrar: (d) => {
      resumen([
        ["Factura", d.factura],
        ["Cliente", `${d.cliente} · ${d.empresa}`],
        ["Fecha", d.fecha],
        ["Total", dinero(d.total)],
      ]);
      tabla(
        ["Producto", { t: "Cantidad", num: true }, { t: "Precio unit.", num: true },
         { t: "Descuento", num: true }, { t: "Subtotal", num: true }],
        d.lineas.map((l) => [
          l.producto,
          { t: l.cantidad, num: true },
          { t: dinero(l.precio_unitario), num: true },
          { t: `${Math.round(Number(l.descuento) * 100)} %`, num: true },
          { t: dinero(l.subtotal), num: true },
        ])
      );
      pista(`<a href="#" id="ver-pagos">Ver pagos y saldo de esta factura →</a>`);
      $("ver-pagos").onclick = (e) => { e.preventDefault(); irA("pagos", { factura: d.factura }); };
    },
  },

  pagos: {
    titulo: "4. Pagos y saldo de una factura",
    params: ["factura"],
    ruta: (p) => `/facturas/${encodeURIComponent(p.factura)}/pagos`,
    mostrar: (d) => {
      const saldo = Number(d.saldo);
      resumen([
        ["Factura", d.factura],
        ["Total", dinero(d.total)],
        ["Pagado", dinero(d.pagado), "pagado"],
        ["Saldo", dinero(saldo), saldo > 0 ? "deuda" : "pagado"],
      ]);
      if (d.pagos.length === 0) {
        $("resultado").innerHTML = `<p class="ayuda">Esta factura no tiene pagos registrados.</p>`;
        return;
      }
      tabla(
        ["Pago", "Fecha", "Método", { t: "Monto", num: true }],
        d.pagos.map((p) => [p.pago, p.fecha, p.metodo, { t: dinero(p.monto), num: true }])
      );
    },
  },

  pendientes: {
    titulo: "5. Créditos pendientes (mayor a menor)",
    params: [],
    ruta: () => "/creditos/pendientes",
    mostrar: (datos) => {
      const deuda = datos.reduce((s, c) => s + Number(c.saldo), 0);
      resumen([
        ["Clientes con deuda", datos.length],
        ["Deuda total", dinero(deuda), "deuda"],
      ]);
      tabla(
        ["ID", "Empresa", "País", { t: "Facturado", num: true }, { t: "Pagado", num: true },
         { t: "Saldo", num: true }, { t: "Fact. pendientes", num: true }],
        datos.map((c) => [
          c.id, c.empresa, c.pais,
          { t: dinero(c.total_facturado), num: true },
          { t: dinero(c.total_pagado), num: true },
          { t: dinero(c.saldo), num: true, cls: "deuda" },
          { t: c.facturas_pendientes, num: true },
        ]),
        { clic: (i) => irA("facturas", { cliente: datos[i].id }) }
      );
    },
  },
};

// ---------------------------------------------------------------------
// Pintar resultados
// ---------------------------------------------------------------------
function tabla(columnas, filas, opciones = {}) {
  const celda = (c, tag) => {
    const o = typeof c === "object" && c !== null ? c : { t: c };
    const clases = [o.num ? "num" : "", o.cls || ""].join(" ").trim();
    return `<${tag}${clases ? ` class="${clases}"` : ""}>${esc(o.t)}</${tag}>`;
  };
  const html = `
    <table>
      <thead><tr>${columnas.map((c) => celda(c, "th")).join("")}</tr></thead>
      <tbody>${filas
        .map((f, i) => `<tr data-i="${i}"${opciones.clic ? ' class="clic"' : ""}>${f.map((c) => celda(c, "td")).join("")}</tr>`)
        .join("")}</tbody>
    </table>`;
  $("resultado").innerHTML = filas.length ? html : `<p class="ayuda">Sin resultados.</p>`;
  if (opciones.clic) {
    $("resultado").querySelectorAll("tr.clic").forEach((tr) => {
      tr.onclick = () => opciones.clic(Number(tr.dataset.i));
    });
  }
}

function resumen(items) {
  $("resumen").innerHTML = items
    .map(([etq, val, cls]) =>
      `<div class="tarjeta"><div class="etiqueta">${esc(etq)}</div><div class="valor ${cls || ""}">${esc(val)}</div></div>`)
    .join("");
  $("resumen").hidden = false;
}

function pista(html) {
  $("resultado").insertAdjacentHTML("beforeend", `<p class="pista">${html}</p>`);
}

function mostrarError(status, cuerpo, ruta) {
  let titulo, explicacion;
  if (status === 0) {
    titulo = "No hay conexión con el servidor web";
    explicacion = "El navegador no pudo comunicarse con el contenedor <code>web</code>.";
  } else if (status === 502 || status === 504) {
    titulo = "El microservicio de clientes no está disponible";
    explicacion =
      "La web y el API Gateway siguen funcionando, pero el contenedor <code>clientes-api</code> " +
      "no responde (está detenido o caído). Por eso ninguna de las 5 consultas puede obtener datos. " +
      "La base de datos sigue intacta: al levantar el servicio otra vez, todo vuelve a funcionar.";
  } else if (status === 503) {
    titulo = "El microservicio no puede llegar a la base de datos";
    explicacion =
      "El contenedor <code>clientes-api</code> está vivo y respondió, pero no logra conectarse " +
      "a PostgreSQL (contenedor <code>db</code> detenido).";
  } else if (status === 404) {
    titulo = "No encontrado";
    explicacion = esc(cuerpo?.detail || "El registro no existe.");
  } else {
    titulo = `Error ${status}`;
    explicacion = esc(cuerpo?.detail || "Ocurrió un error inesperado.");
  }
  $("error").innerHTML = `
    <h3>${titulo}</h3>
    <p>${explicacion}</p>
    <p><small>Petición: <code>GET ${esc(API + ruta)}</code> · Respuesta: <code>${status || "sin respuesta"}</code>
    ${cuerpo?.detail && status !== 404 ? ` · ${esc(cuerpo.detail)}` : ""}</small></p>`;
  $("error").hidden = false;
}

// ---------------------------------------------------------------------
// Navegación entre consultas
// ---------------------------------------------------------------------
let actual = null;

function seleccionar(clave) {
  actual = clave;
  const c = CONSULTAS[clave];
  document.querySelectorAll("#menu button").forEach((b) =>
    b.classList.toggle("activo", b.dataset.consulta === clave));
  $("parametros").hidden = c.params.length === 0;
  $("campo-cliente").hidden = !c.params.includes("cliente");
  $("campo-factura").hidden = !c.params.includes("factura");
  consultar();
}

function irA(clave, valores) {
  if (valores.cliente) $("cliente").value = valores.cliente;
  if (valores.factura) $("factura").value = valores.factura;
  seleccionar(clave);
}

async function consultar() {
  const c = CONSULTAS[actual];
  const p = { cliente: $("cliente").value.trim().toUpperCase(), factura: $("factura").value.trim() };
  const ruta = c.ruta(p);

  $("cabecera").hidden = false;
  $("titulo").textContent = c.titulo;
  $("endpoint").textContent = `GET ${ruta}`;
  $("tiempo").textContent = "consultando…";
  $("error").hidden = true;
  $("resumen").hidden = true;
  $("resultado").innerHTML = "";

  const t0 = performance.now();
  let status = 0, cuerpo = null;
  try {
    const r = await fetch(API + ruta);
    status = r.status;
    cuerpo = await r.json().catch(() => null);
  } catch {
    status = 0;
  }
  $("tiempo").textContent = `${Math.round(performance.now() - t0)} ms`;

  if (status === 200) {
    c.mostrar(cuerpo);
  } else {
    mostrarError(status, cuerpo, ruta);
  }
  revisarEstado();
}

// ---------------------------------------------------------------------
// Indicador de estado (consulta /health cada 3 segundos)
// ---------------------------------------------------------------------
async function revisarEstado() {
  const caja = $("estado"), texto = $("estado-texto");
  let clase, msg;
  try {
    const r = await fetch(API + "/health", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.base_datos === "ok") {
      clase = "estado-ok"; msg = "Microservicio activo";
    } else if (r.ok) {
      clase = "estado-bd"; msg = "Servicio activo · BD caída";
    } else {
      clase = "estado-caido"; msg = "Microservicio caído";
    }
  } catch {
    clase = "estado-caido"; msg = "Sin conexión";
  }
  caja.className = `estado ${clase}`;
  texto.textContent = msg;
}

// Llenar la lista de clientes del campo de búsqueda
async function cargarListaClientes() {
  try {
    const r = await fetch(API + "/clientes");
    if (!r.ok) return;
    const datos = await r.json();
    $("lista-clientes").innerHTML = datos
      .map((c) => `<option value="${esc(c.id)}">${esc(c.empresa)}</option>`)
      .join("");
  } catch { /* si el servicio está caído, el campo sigue funcionando a mano */ }
}

// ---------------------------------------------------------------------
document.querySelectorAll("#menu button").forEach((b) =>
  b.addEventListener("click", () => seleccionar(b.dataset.consulta)));
$("consultar").addEventListener("click", consultar);
["cliente", "factura"].forEach((id) =>
  $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") consultar(); }));

revisarEstado();
setInterval(revisarEstado, 3000);
cargarListaClientes();
