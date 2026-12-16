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
const fecha = (f) =>
  new Date(f + "T00:00:00").toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" });

// ---------------------------------------------------------------------
// Íconos (SVG en línea, sin dependencias externas)
// ---------------------------------------------------------------------
const TRAZOS = {
  clientes: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  facturas: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  detalle: '<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 3 2V2l-3 2-3-2-3 2-3-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  pagos: '<rect x="2" y="5" width="20" height="15" rx="2"/><path d="M2 10h20"/><path d="M16 15h2"/>',
  pendientes: '<path d="M22 17 13.5 8.5 8.5 13.5 2 7"/><path d="M16 17h6v-6"/>',
  globo: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20z"/>',
  servidor: '<rect x="2" y="3" width="20" height="8" rx="2"/><rect x="2" y="13" width="20" height="8" rx="2"/><path d="M6 7h.01M6 17h.01"/>',
  base: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  alerta: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  recargar: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
};
const icono = (n) =>
  `<span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TRAZOS[n] || ""}</svg></span>`;

// ---------------------------------------------------------------------
// Las 5 consultas
// ---------------------------------------------------------------------
const CONSULTAS = {
  clientes: {
    num: 1, icono: "clientes", menu: "Clientes",
    titulo: "Lista de clientes",
    desc: "Todos los clientes registrados con su ciudad y país.",
    params: [],
    ruta: () => "/clientes",
    mostrar: (datos) => {
      const paises = new Set(datos.map((c) => c.pais)).size;
      kpis([
        { etq: "Clientes", val: datos.length, cls: "acento" },
        { etq: "Países", val: paises },
        { etq: "Ciudades", val: new Set(datos.map((c) => c.ciudad)).size },
      ]);
      tablaCard({
        titulo: "Clientes",
        buscar: true,
        columnas: ["ID", "Empresa", "Contacto", "Ciudad", "País"],
        filas: datos.map((c) => [
          { h: `<span class="chip id">${esc(c.id)}</span>` },
          { t: c.empresa, cls: "fuerte" }, c.contacto, c.ciudad, c.pais,
        ]),
        clic: (i) => irA("facturas", { cliente: datos[i].id }),
        pie: "Haz clic en un cliente para ver sus facturas.",
      });
    },
  },

  facturas: {
    num: 2, icono: "facturas", menu: "Facturas de un cliente",
    titulo: "Facturas de un cliente",
    desc: "Las facturas emitidas a un cliente con el total de cada una.",
    params: ["cliente"],
    ruta: (p) => `/clientes/${encodeURIComponent(p.cliente)}/facturas`,
    mostrar: (d) => {
      const total = d.facturas.reduce((s, f) => s + Number(f.total), 0);
      kpis([
        { etq: "Cliente", val: d.empresa, sub: d.cliente, cls: "acento", chico: true },
        { etq: "Facturas", val: d.facturas.length },
        { etq: "Total facturado", val: dinero(total) },
      ]);
      tablaCard({
        titulo: `Facturas de ${d.empresa}`,
        columnas: ["Factura", "Fecha", { t: "Total", num: true }],
        filas: d.facturas.map((f) => [
          { h: `<span class="chip id">#${esc(f.factura)}</span>` },
          fecha(f.fecha),
          { t: dinero(f.total), num: true, cls: "fuerte" },
        ]),
        clic: (i) => irA("detalle", { factura: d.facturas[i].factura }),
        pie: "Haz clic en una factura para ver su detalle.",
      });
    },
  },

  detalle: {
    num: 3, icono: "detalle", menu: "Detalle de factura",
    titulo: "Detalle de factura",
    desc: "Productos, cantidades y precios de una factura.",
    params: ["factura"],
    ruta: (p) => `/facturas/${encodeURIComponent(p.factura)}`,
    mostrar: (d) => {
      const unidades = d.lineas.reduce((s, l) => s + Number(l.cantidad), 0);
      kpis([
        { etq: "Factura", val: `#${d.factura}`, sub: fecha(d.fecha), cls: "acento" },
        { etq: "Cliente", val: d.empresa, sub: d.cliente, chico: true },
        { etq: "Unidades", val: unidades, sub: `${d.lineas.length} productos` },
        { etq: "Total", val: dinero(d.total) },
      ]);
      tablaCard({
        titulo: "Productos",
        columnas: ["Producto", { t: "Cantidad", num: true }, { t: "Precio unit.", num: true },
                   { t: "Descuento", num: true }, { t: "Subtotal", num: true }],
        filas: d.lineas.map((l) => [
          { t: l.producto, cls: "fuerte" },
          { t: l.cantidad, num: true },
          { t: dinero(l.precio_unitario), num: true },
          { t: `${Math.round(Number(l.descuento) * 100)} %`, num: true },
          { t: dinero(l.subtotal), num: true, cls: "fuerte" },
        ]),
        pie: `<span>Total de la factura: <b>${esc(dinero(d.total))}</b></span>
              <a href="#" data-ir-pagos="${esc(d.factura)}">Ver pagos y saldo →</a>`,
        pieHtml: true,
      });
    },
  },

  pagos: {
    num: 4, icono: "pagos", menu: "Pagos y saldo",
    titulo: "Pagos y saldo de una factura",
    desc: "Los abonos registrados en la tabla Pagos y lo que falta por cobrar.",
    params: ["factura"],
    ruta: (p) => `/facturas/${encodeURIComponent(p.factura)}/pagos`,
    mostrar: (d) => {
      const total = Number(d.total), pagado = Number(d.pagado), saldo = Number(d.saldo);
      const porc = total > 0 ? Math.round((pagado / total) * 100) : 0;
      kpis([
        { etq: "Total de la factura", val: dinero(total), sub: `Factura #${d.factura}`, cls: "acento" },
        { etq: "Pagado", val: dinero(pagado), cls: "exito", extra: barra(porc) },
        { etq: "Saldo pendiente", val: dinero(saldo), cls: saldo > 0 ? "peligro" : "exito",
          extra: `<span class="chip ${saldo > 0 ? "pendiente" : "ok"}">${saldo > 0 ? "Pendiente" : "Pagada"}</span>` },
      ]);
      tablaCard({
        titulo: "Abonos registrados",
        columnas: ["Pago", "Fecha", "Método", { t: "Monto", num: true }],
        filas: d.pagos.map((p) => [
          { h: `<span class="chip">#${esc(p.pago)}</span>` },
          fecha(p.fecha), p.metodo,
          { t: dinero(p.monto), num: true, cls: "pagado" },
        ]),
        vacio: "Esta factura todavía no tiene pagos registrados.",
      });
    },
  },

  pendientes: {
    num: 5, icono: "pendientes", menu: "Créditos pendientes",
    titulo: "Créditos pendientes",
    desc: "Clientes que aún deben dinero, ordenados de mayor a menor deuda.",
    params: [],
    ruta: () => "/creditos/pendientes",
    mostrar: (datos) => {
      const deuda = datos.reduce((s, c) => s + Number(c.saldo), 0);
      const facturas = datos.reduce((s, c) => s + Number(c.facturas_pendientes), 0);
      kpis([
        { etq: "Por cobrar", val: dinero(deuda), cls: "kpi-cobro" },
        { etq: "Clientes con deuda", val: datos.length },
        { etq: "Facturas pendientes", val: facturas },
      ]);
      tablaCard({
        titulo: "Clientes con saldo pendiente",
        clase: "tabla-creditos",
        buscar: true,
        vacio: "No hay clientes con saldo pendiente.",
        columnas: ["Cliente", { t: "Saldo pendiente", num: true }, { t: "Facturas", cls: "credito-acciones" }],
        filas: datos.map((c) => {
          const porc = Math.round((Number(c.total_pagado) / Number(c.total_facturado)) * 100);
          return [
            { h: `
              <span class="credito-cliente">${esc(c.empresa)}</span>
              <span class="credito-identidad">${esc(c.id)} · ${esc(c.pais)}</span>
              <details class="credito-detalle">
                <summary aria-label="Ver desglose de ${esc(c.empresa)}">Ver desglose</summary>
                <dl>
                  <div><dt>Facturado</dt><dd>${esc(dinero(c.total_facturado))}</dd></div>
                  <div><dt>Pagado</dt><dd>${esc(dinero(c.total_pagado))}</dd></div>
                  <div><dt>Avance de pago</dt><dd>${esc(porc)} %</dd></div>
                  <div><dt>Facturas pendientes</dt><dd>${esc(c.facturas_pendientes)}</dd></div>
                </dl>
              </details>` },
            { t: dinero(c.saldo), num: true, cls: "credito-saldo" },
            { cls: "credito-acciones", h: `
              <button class="btn-secundario credito-facturas" type="button"
                      aria-label="Ver facturas de ${esc(c.empresa)}" data-ir-facturas="${esc(c.id)}">
                Ver facturas
              </button>` },
          ];
        }),
      });
      $("resultado").querySelectorAll("[data-ir-facturas]").forEach((boton) => {
        boton.addEventListener("click", () => irA("facturas", { cliente: boton.dataset.irFacturas }));
      });
    },
  },
};

// ---------------------------------------------------------------------
// Componentes
// ---------------------------------------------------------------------
function barra(porc) {
  return `<div class="barra-progreso"><div class="pista-barra"><div class="relleno" style="width:${porc}%"></div></div><span class="porc">${porc}%</span></div>`;
}

function kpis(items) {
  $("resumen").innerHTML = items.map((k) => `
    <div class="tarjeta kpi ${k.cls || ""}">
      <div class="etiqueta">${esc(k.etq)}</div>
      <div class="valor" ${k.chico ? 'style="font-size:1.15rem"' : ""}>${esc(k.val)}</div>
      ${k.sub ? `<div class="etiqueta" style="font-weight:500;margin-top:.2rem">${esc(k.sub)}</div>` : ""}
      ${k.extra ? `<div class="extra">${k.extra}</div>` : ""}
    </div>`).join("");
  $("resumen").hidden = false;
}

function tablaCard({ titulo, columnas, filas, clic, buscar, pie, pieHtml, vacio, clase = "" }) {
  const celda = (c, tag) => {
    const o = typeof c === "object" && c !== null ? c : { t: c };
    const clases = [o.num ? "num" : "", o.cls || ""].join(" ").trim();
    const contenido = o.h !== undefined ? o.h : esc(o.t);
    return `<${tag}${clases ? ` class="${clases}"` : ""}>${contenido}</${tag}>`;
  };
  const cuerpo = filas.length
    ? `<div class="tabla-scroll"><table>
         <thead><tr>${columnas.map((c) => celda(c, "th")).join("")}</tr></thead>
         <tbody>${filas.map((f, i) =>
           `<tr data-i="${i}"${clic ? ' class="clic"' : ""}>${f.map((c) => celda(c, "td")).join("")}</tr>`).join("")}</tbody>
       </table></div>`
    : `<div class="vacio">${esc(vacio || "Sin resultados.")}</div>`;

  $("resultado").innerHTML = `
    <section class="tarjeta tabla-card ${clase}">
      <div class="tabla-cab">
        <h3>${esc(titulo)}<span class="contador" id="contador">${filas.length} registros</span></h3>
        ${buscar && filas.length ? `<div class="buscar">${icono("buscar")}<input id="filtro" aria-label="Buscar en la tabla" placeholder="Buscar en la tabla…"></div>` : ""}
      </div>
      ${cuerpo}
      ${pie ? `<div class="pie-tabla">${pieHtml ? pie : `<span>${esc(pie)}</span>`}</div>` : ""}
    </section>`;

  if (clic) {
    $("resultado").querySelectorAll("tr.clic").forEach((tr) =>
      tr.addEventListener("click", () => clic(Number(tr.dataset.i))));
  }
  if ($("filtro")) {
    $("filtro").addEventListener("input", (e) => {
      const q = e.target.value.toLowerCase();
      let visibles = 0;
      $("resultado").querySelectorAll("tbody tr").forEach((tr) => {
        const ok = tr.textContent.toLowerCase().includes(q);
        tr.hidden = !ok;
        if (ok) visibles++;
      });
      $("contador").textContent = `${visibles} de ${filas.length} registros`;
    });
  }
  const linkPagos = $("resultado").querySelector("[data-ir-pagos]");
  if (linkPagos) {
    linkPagos.addEventListener("click", (e) => {
      e.preventDefault();
      irA("pagos", { factura: linkPagos.dataset.irPagos });
    });
  }
}

// ---------------------------------------------------------------------
// Muestra el SQL que usa la API cuando consulta PostgreSQL.
// ---------------------------------------------------------------------
let sqlCache = null;
let consultaSql = null;
let sqlAbierto = false; // si se abre una vez, queda abierto en las demás consultas

async function obtenerSql() {
  if (sqlCache) return sqlCache;
  try {
    const r = await fetch(API + "/sql", { cache: "no-store" });
    if (r.ok) sqlCache = await r.json();
  } catch { /* sin servicio no hay SQL que mostrar */ }
  return sqlCache;
}

// Pinta palabras clave, funciones y textos del SQL
function resaltarSql(sql) {
  const re = /('(?:[^']|'')*')|\b(SELECT|FROM|JOIN|LEFT|ON|WHERE|GROUP BY|ORDER BY|HAVING|WITH|AS|DESC|AND|FILTER)\b|\b(SUM|ROUND|COUNT|COALESCE)\b/g;
  let salida = "", ultimo = 0, m;
  while ((m = re.exec(sql))) {
    salida += esc(sql.slice(ultimo, m.index));
    const cls = m[1] ? "s-cad" : m[2] ? "s-kw" : "s-fn";
    salida += `<span class="${cls}">${esc(m[0])}</span>`;
    ultimo = re.lastIndex;
  }
  return salida + esc(sql.slice(ultimo));
}

// Cambia cada %s por el valor que se escribió, para ver el SELECT tal como se ejecutó
function conValores(sql, valor) {
  return sql.replace(/%s/g, valor);
}

function reiniciarSql() {
  consultaSql = null;
  const panel = $("panel-sql");
  panel.hidden = true;
  panel.replaceChildren();
}

async function mostrarSql({ clave, p, numero, cache }) {
  const panel = $("panel-sql");
  if (panel.firstElementChild) return;
  const datos = await obtenerSql();
  if (!datos?.[clave] || numero !== numeroConsulta || panel.firstElementChild ||
      !document.body.classList.contains("vista-tecnica")) return;

  const param = clave === "facturas" ? `'${p.cliente.replace(/'/g, "''")}'`
              : ["detalle", "pagos"].includes(clave) ? (/^\d+$/.test(p.factura) ? p.factura : `'${p.factura.replace(/'/g, "''")}'`)
              : null;

  const pasos = datos[clave].map((paso, i) => {
    const texto = param === null ? paso.sql : conValores(paso.sql, param);
    return `
      <div class="sql-paso">
        <div class="sql-cab">
          <b>${esc(paso.titulo)}</b>
          <button class="btn-copiar" data-i="${i}">Copiar</button>
        </div>
        <pre><code>${resaltarSql(texto)}</code></pre>
      </div>`;
  });

  panel.innerHTML = `
    <details class="tarjeta sql-card" ${sqlAbierto ? "open" : ""}>
      <summary>${icono("base")} ${cache === "HIT" ? "Ver el SELECT de esta consulta" : "Ver el SELECT que se ejecutó"}</summary>
      <p class="sql-nota">${cache === "HIT" ? "Esta respuesta vino de Redis. La API usa este SQL al consultar PostgreSQL." : "La API consultó PostgreSQL con este SQL."}${param ? ` Valor de la consulta: <code>${esc(param)}</code>.` : ""}</p>
      ${pasos.join("")}
    </details>`;

  panel.hidden = false;
  const det = panel.firstElementChild;
  det.addEventListener("toggle", () => (sqlAbierto = det.open));
  det.querySelectorAll(".btn-copiar").forEach((b) =>
    b.addEventListener("click", async () => {
      const texto = det.querySelectorAll("pre code")[Number(b.dataset.i)].textContent;
      try { await navigator.clipboard.writeText(texto); b.textContent = "¡Copiado!"; }
      catch { b.textContent = "No se pudo copiar"; }
      setTimeout(() => (b.textContent = "Copiar"), 1500);
    }));
}

function cargando() {
  $("resultado").innerHTML = `
    <section class="tarjeta tabla-card"><div class="esqueleto">
      ${"<span></span>".repeat(6)}
    </div></section>`;
}

function mostrarError(status, cuerpo, ruta) {
  const paso = (txt, ico, cls = "") => `<span class="paso ${cls}">${icono(ico)}${txt}</span>`;
  const flecha = (rota) => `<span class="flecha ${rota ? "rota" : ""}">${rota ? "✕" : "→"}</span>`;
  let titulo, explicacion, flujo, tipo = "";
  let tituloUsuario = "No pudimos completar la consulta";
  let explicacionUsuario = "Intenta de nuevo en unos instantes.";

  if (status === 502 || status === 504) {
    titulo = "El microservicio de clientes no está disponible";
    explicacion =
      "La web y el API Gateway siguen funcionando, pero el contenedor <code>clientes-api</code> no responde " +
      "(está detenido o caído). Por eso ninguna de las 5 consultas puede obtener datos. " +
      "La base de datos sigue intacta: al levantar el servicio otra vez, todo vuelve a funcionar.";
    flujo = paso("Navegador", "globo") + flecha() + paso("Web + Gateway", "globo") + flecha(true) +
            paso("clientes-api", "servidor", "mal") + flecha() + paso("PostgreSQL", "base", "gris");
  } else if (status === 503) {
    tipo = "bd";
    titulo = "El microservicio no puede llegar a la base de datos";
    explicacion =
      "El contenedor <code>clientes-api</code> está vivo y respondió, pero no logra conectarse a PostgreSQL " +
      "(contenedor <code>db</code> detenido). El servicio avisa que su dependencia falló.";
    flujo = paso("Navegador", "globo") + flecha() + paso("Web + Gateway", "globo") + flecha() +
            paso("clientes-api", "servidor") + flecha(true) + paso("PostgreSQL", "base", "mal");
  } else if (status === 0) {
    titulo = "No hay conexión con el servidor web";
    explicacion = "El navegador no pudo comunicarse con el contenedor <code>web</code>.";
    flujo = paso("Navegador", "globo") + flecha(true) + paso("Web + Gateway", "globo", "mal");
  } else if (status === 404) {
    tipo = "bd";
    titulo = "No encontrado";
    explicacion = esc(cuerpo?.detail || "El registro no existe.") + ". Revisa el valor e intenta de nuevo.";
    tituloUsuario = titulo;
    explicacionUsuario = explicacion;
    flujo = "";
  } else if (status === 422) {
    titulo = "Error 422";
    explicacion = "Revisa los datos ingresados para esta consulta.";
    tituloUsuario = "Revisa los datos de la consulta";
    explicacionUsuario = "Comprueba el número o código que ingresaste.";
    flujo = "";
  } else {
    titulo = `Error ${status}`;
    explicacion = esc(cuerpo?.detail || "Ocurrió un error inesperado.");
    flujo = "";
  }

  $("error").innerHTML = `
    <section class="tarjeta error-card ${tipo}">
      <div class="error-icono">${icono("alerta")}</div>
      <div>
        <div data-vista-normal>
          <h3>${tituloUsuario}</h3>
          <p>${explicacionUsuario}</p>
        </div>
        <div data-tecnico>
          <h3>${titulo}</h3>
          <p>${explicacion}</p>
          ${flujo ? `<div class="flujo">${flujo}</div>` : ""}
          <div class="tecnico">
            <span>Petición: <code>GET ${esc(API + ruta)}</code></span>
            <span>Respuesta: <code>${status || "sin respuesta"}</code></span>
          </div>
        </div>
        <button class="btn-secundario" id="reintentar">${icono("recargar")} Reintentar</button>
      </div>
    </section>`;
  $("error").hidden = false;
  $("reintentar").addEventListener("click", consultar);
}

// ---------------------------------------------------------------------
// Navegación
// ---------------------------------------------------------------------
let actual = null;

function pintarMenu() {
  $("menu").innerHTML = Object.entries(CONSULTAS).map(([clave, c]) => `
    <button data-consulta="${clave}">
      <span class="num">${icono(c.icono)}</span>
      <span class="txt"><b>${c.num}. ${esc(c.menu)}</b><small data-tecnico>GET ${esc(decodeURIComponent(c.ruta({ cliente: "{id}", factura: "{id}" })))}</small></span>
    </button>`).join("");
  $("menu").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => seleccionar(b.dataset.consulta)));
}

function inicio() {
  actual = null;
  numeroConsulta++; // descarta cualquier respuesta que estuviera pendiente
  document.querySelectorAll("#menu button").forEach((b) => b.classList.remove("activo"));
  $("miga").textContent = "Panel principal";
  $("titulo").textContent = "Clientes y Créditos";
  $("descripcion").textContent = "Consulta clientes, facturas, pagos y saldos.";
  reiniciarSql();
  ["parametros", "meta", "error", "resumen"].forEach((id) => ($(id).hidden = true));
  $("resultado").innerHTML = `<div class="inicio-grid">${Object.entries(CONSULTAS).map(([clave, c]) => `
    <button class="tarjeta acceso" data-ir="${clave}">
      <span class="ico-grande">${icono(c.icono)}</span>
      <b>${c.num}. ${esc(c.titulo)}</b>
      <p>${esc(c.desc)}</p>
      <code data-tecnico>GET ${esc(decodeURIComponent(c.ruta({ cliente: "{id}", factura: "{id}" })))}</code>
    </button>`).join("")}</div>`;
  $("resultado").querySelectorAll("[data-ir]").forEach((b) =>
    b.addEventListener("click", () => seleccionar(b.dataset.ir)));
}

function seleccionar(clave) {
  actual = clave;
  const c = CONSULTAS[clave];
  document.querySelectorAll("#menu button").forEach((b) =>
    b.classList.toggle("activo", b.dataset.consulta === clave));
  $("miga").textContent = `Consulta ${c.num} de 5`;
  $("titulo").textContent = c.titulo;
  $("descripcion").textContent = c.desc;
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

// Cada consulta lleva un número: si el usuario cambia de consulta mientras otra
// responde, la respuesta vieja se descarta para no pisar la pantalla nueva.
let numeroConsulta = 0;

function alternarVistaTecnica() {
  const activa = document.body.classList.toggle("vista-tecnica");
  const boton = $("vista-tecnica");
  boton.setAttribute("aria-expanded", String(activa));
  boton.textContent = activa ? "Ocultar detalles técnicos" : "Ver detalles técnicos";
  if (activa && consultaSql) mostrarSql(consultaSql);
  if (!activa && $("sin-cache").checked) {
    $("sin-cache").checked = false;
    consultar();
  }
}

async function consultar() {
  if (!actual) return;
  const c = CONSULTAS[actual];
  const clave = actual;
  const mia = ++numeroConsulta;
  const p = { cliente: $("cliente").value.trim().toUpperCase(), factura: $("factura").value.trim() };
  const ruta = c.ruta(p);

  $("meta").hidden = false;
  $("endpoint").textContent = `GET ${ruta}`;
  $("tiempo").textContent = "consultando…";
  const origen = $("origen-datos");
  origen.textContent = "";
  delete origen.dataset.cache;
  $("repetir-consulta").disabled = true;
  $("error").hidden = true;
  $("resumen").hidden = true;
  reiniciarSql();
  cargando();

  const t0 = performance.now();
  const sinCache = document.body.classList.contains("vista-tecnica") && $("sin-cache").checked;
  const headers = sinCache ? { "X-Sin-Cache": "true" } : {};
  let status = 0, cuerpo = null, cache = null;
  try {
    const r = await fetch(API + ruta, { cache: "no-store", headers });
    status = r.status;
    cache = r.headers.get("X-Cache");
    cuerpo = await r.json().catch(() => null);
  } catch {
    status = 0;
  }
  if (mia !== numeroConsulta) return; // el usuario ya pidió otra consulta
  $("repetir-consulta").disabled = false;
  $("tiempo").textContent = `respondió en ${Math.round(performance.now() - t0)} ms`;

  if (status === 200) {
    origen.dataset.cache = cache ?? "";
    origen.textContent = {
      HIT: "Origen: Redis",
      MISS: "Origen: PostgreSQL (guardado en Redis)",
      BYPASS: "Origen: PostgreSQL (sin caché)",
    }[cache] ?? "";
    c.mostrar(cuerpo);
    consultaSql = { clave, p, numero: mia, cache };
    if (document.body.classList.contains("vista-tecnica")) mostrarSql(consultaSql);
  } else {
    $("resultado").innerHTML = "";
    mostrarError(status, cuerpo, ruta);
  }
  revisarEstado();
}

// ---------------------------------------------------------------------
// Estado del servicio + diagrama de arquitectura en vivo
// ---------------------------------------------------------------------
function pintarDiagrama(web, api, db, redis) {
  const nodo = (id, st) => ($(id).className = `nodo ${st}`);
  const enlace = (id, st) => ($(id).className = `enlace ${st}`);
  nodo("nodo-web", web);
  nodo("nodo-api", api);
  nodo("nodo-db", db);
  nodo("nodo-redis", redis);
  enlace("enlace-api", web === "ok" && api === "ok" ? "ok" : api === "caido" ? "roto" : "");
  enlace("enlace-db", api === "ok" && db === "ok" ? "ok" : db === "caido" ? "roto" : "");
  enlace("enlace-redis", api === "ok" && redis === "ok" ? "ok" : redis === "caido" ? "roto" : "");
  $("redis-texto").textContent = {
    ok: "Disponible",
    caido: "Desconectado",
    desactivado: "Desactivado",
    desconocido: "Sin confirmar",
  }[redis];
}

async function leerEstadoRedis() {
  try {
    const r = await fetch(API + "/health/redis", { cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (r.ok) {
      const { redis } = await r.json();
      if (["ok", "caido", "desactivado"].includes(redis)) return redis;
    }
  } catch { /* Si no podemos comprobar Redis, el estado queda sin confirmar. */ }
  return "desconocido";
}

// Cada revisión lleva un número. Si una revisión lenta termina después de otra
// más nueva (por ejemplo, la que empezó con el servicio caído), se descarta
// para que no pise el estado actual.
let secuenciaEstado = 0;

async function revisarEstado() {
  const mia = ++secuenciaEstado;
  const estadoRedis = leerEstadoRedis();
  let clase, msg, web = "ok", api, db;
  try {
    const r = await fetch(API + "/health", { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.base_datos === "ok") {
      clase = "estado-ok"; msg = "Todos los servicios activos"; api = "ok"; db = "ok";
    } else if (r.ok) {
      clase = "estado-bd"; msg = "Base de datos caída"; api = "ok"; db = "caido";
    } else {
      clase = "estado-caido"; msg = "Microservicio caído"; api = "caido"; db = "desconocido";
    }
  } catch {
    clase = "estado-caido"; msg = "Sin conexión"; web = "caido"; api = "desconocido"; db = "desconocido";
  }
  const redis = api === "ok" ? await estadoRedis : "desconocido";
  if (mia !== secuenciaEstado) return; // ya hay una revisión más nueva
  if (api === "ok" && db === "ok" && redis !== "ok") {
    clase = "estado-redis";
    msg = {
      caido: "Redis desconectado · Consultas disponibles",
      desactivado: "Redis desactivado · Consultas disponibles",
      desconocido: "API y base de datos activas",
    }[redis];
  }
  $("estado").className = `estado ${clase}`;
  $("estado-general").textContent = api === "ok" && db === "ok"
    ? "Consultas disponibles"
    : "Servicio temporalmente limitado";
  $("estado-texto").textContent = msg;
  pintarDiagrama(web, api, db, redis);
}

// Revisa el estado una vez terminada la anterior (sin acumular peticiones)
async function vigilar() {
  await revisarEstado();
  setTimeout(vigilar, 1500);
}

async function cargarListaClientes() {
  try {
    const r = await fetch(API + "/clientes");
    if (!r.ok) return;
    const datos = await r.json();
    $("lista-clientes").innerHTML = datos
      .map((c) => `<option value="${esc(c.id)}">${esc(c.empresa)}</option>`).join("");
  } catch { /* si el servicio está caído, el campo sigue funcionando a mano */ }
}

// ---------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------
document.querySelectorAll("[data-icono]").forEach((el) => (el.outerHTML = icono(el.dataset.icono)));
pintarMenu();
inicio();
$("ir-inicio").addEventListener("click", (e) => { e.preventDefault(); inicio(); });
$("vista-tecnica").addEventListener("click", alternarVistaTecnica);
$("consultar").addEventListener("click", consultar);
$("repetir-consulta").addEventListener("click", consultar);
$("sin-cache").addEventListener("change", consultar);
["cliente", "factura"].forEach((id) =>
  $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") consultar(); }));

vigilar();
cargarListaClientes();
