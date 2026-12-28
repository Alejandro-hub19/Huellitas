// =====================================================================
// Conecta varios teléfonos a la misma demostración por el wifi, sin instalar
// nada más que Node:  node web/servidor.js
//  - Entrega la página de web/huellitas.
//  - Guarda un solo estado en memoria y avisa a todas las pantallas al cambiar.
//  - Solo entra quien tiene el código de la sala, que va en el QR.
// shortcut: los permisos se revisan en cada navegador y el estado viaja entero;
// sirve para datos ficticios, los servicios reales deben validar cada acción.
// =====================================================================
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { randomBytes, createHash } = require("node:crypto");
const { networkInterfaces } = require("node:os");
const Dominio = require("./huellitas/dominio.js");
const datosEjemplo = require("./huellitas/ejemplo.js");

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const MAXIMO = 12 * 1024 * 1024;
const SEGURIDAD = {
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-cache",
};

function crearServidor({ sala = randomBytes(6).toString("hex"), direccion = "localhost" } = {}) {
  const carpeta = path.join(__dirname, "huellitas");
  // Solo se entregan estos archivos, ya comprimidos. Cualquier otra ruta no existe.
  const archivos = new Map(fs.readdirSync(carpeta).filter((f) => TIPOS[path.extname(f)]).map((f) => {
    // La marca le dice a la página que hay un servidor en vivo.
    const cuerpo = fs.readFileSync(path.join(carpeta, f), "utf8").replace('<html lang="es">', '<html lang="es" data-vivo>');
    return [`/${f}`, { tipo: TIPOS[path.extname(f)], gz: zlib.gzipSync(cuerpo), etag: `"${createHash("sha1").update(cuerpo).digest("hex")}"` }];
  }));
  archivos.set("/", archivos.get("/index.html"));

  let s = datosEjemplo(Dominio);
  const listas = Object.keys(s).filter((k) => Array.isArray(s[k]));
  let v = Date.now(); // crece también si el servidor se reinicia
  const recientes = []; // cambios ya aplicados, por si la respuesta se perdió y llegan otra vez
  const pantallas = new Set();
  const avisar = () => pantallas.forEach((p) => p.write(`data: ${JSON.stringify({ v, pantallas: pantallas.size })}\n\n`));

  const servidor = http.createServer((pet, res) => {
    let url;
    try { url = new URL(pet.url, "http://sala"); } catch { res.writeHead(400); return res.end(); }
    const responder = (codigo, cuerpo, extra = {}) => {
      const json = typeof cuerpo !== "string";
      res.writeHead(codigo, { ...SEGURIDAD, "Content-Type": json ? "application/json" : TIPOS[".html"], "Content-Encoding": "gzip", ...extra });
      res.end(zlib.gzipSync(json ? JSON.stringify(cuerpo) : cuerpo));
    };
    const conCodigo = url.searchParams.get("sala") === sala;
    if (!conCodigo && !(pet.headers.cookie || "").split("; ").includes(`sala=${sala}`))
      return responder(403, '<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Huellitas al Día</title><body style="font:20px system-ui;padding:32px"><h1>Escanea el código</h1><p>Entra con el código QR que se ve en la computadora de la demostración.</p>');
    if (conCodigo) res.setHeader("Set-Cookie", `sala=${sala}; Path=/; HttpOnly; SameSite=Lax`);

    const ruta = `${pet.method} ${url.pathname}`;
    if (ruta === "GET /vivo/estado") return responder(200, { v, s, enlace: `http://${direccion}:${servidor.address().port}/?sala=${sala}` });
    if (ruta === "GET /vivo/avisos") {
      res.writeHead(200, { ...SEGURIDAD, "Content-Type": "text/event-stream" });
      pantallas.add(res);
      avisar();
      res.on("close", () => { pantallas.delete(res); avisar(); });
      return;
    }
    if (ruta === "POST /vivo/estado") {
      const partes = []; let largo = 0;
      pet.on("data", (p) => { largo += p.length; if (largo <= MAXIMO) partes.push(p); });
      pet.on("end", () => {
        if (largo > MAXIMO) return responder(413, { error: "Hay demasiadas fotos en la demostración. Quita alguna." });
        let d;
        try { d = JSON.parse(Buffer.concat(partes)); } catch { /* se rechaza abajo */ }
        if (typeof d?.cambio !== "string" || !listas.every((k) => Array.isArray(d.s?.[k]))) return responder(400, { error: "El cambio llegó incompleto." });
        // Gana quien partió del último estado. El otro recibe lo nuevo y vuelve a aplicar su cambio.
        if (d.v !== v) return responder(409, { v, s, aplicado: recientes.includes(d.cambio) });
        s = d.s; v++;
        recientes.push(d.cambio); recientes.splice(0, recientes.length - 500);
        responder(200, { v });
        avisar();
      });
      return;
    }
    const a = pet.method === "GET" && archivos.get(url.pathname);
    if (!a) return responder(404, "No existe.");
    if (pet.headers["if-none-match"] === a.etag) { res.writeHead(304, { ...SEGURIDAD, ETag: a.etag }); return res.end(); }
    res.writeHead(200, { ...SEGURIDAD, "Content-Type": a.tipo, "Content-Encoding": "gzip", ETag: a.etag });
    res.end(a.gz);
  });
  // Mantiene viva la conexión de los teléfonos aunque nadie toque nada.
  const latido = setInterval(() => pantallas.forEach((p) => p.write(":\n\n")), 20_000);
  servidor.on("close", () => clearInterval(latido));
  return { servidor, sala };
}
module.exports = crearServidor;

// La dirección por la que esta computadora sale a la red. Conectar un socket UDP no envía nada:
// solo hace que el sistema elija la tarjeta, y así no se confunde con las de VirtualBox o Docker.
function direccionLocal() {
  const otras = () => Object.values(networkInterfaces()).flat().find((x) => x.family === "IPv4" && !x.internal)?.address || "localhost";
  return new Promise((listo) => {
    const u = require("node:dgram").createSocket("udp4");
    u.on("error", () => { u.close(); listo(otras()); });
    u.connect(53, "192.0.2.1", () => { const { address } = u.address(); u.close(); listo(address); });
  });
}

if (require.main === module) {
  (async () => {
    const direccion = process.env.DIRECCION || await direccionLocal();
    const puerto = Number(process.env.PUERTO) || 8090;
    const { servidor, sala } = crearServidor({ direccion, sala: process.env.SALA });
    servidor.on("error", (e) => { console.error(e.code === "EADDRINUSE" ? `El puerto ${puerto} está ocupado. ¿Huellitas ya está abierta en otra ventana?` : e.message); process.exit(1); });
    servidor.listen(puerto, () => {
      const aqui = `http://localhost:${puerto}/pantallas.html?sala=${sala}`;
      console.log(`\n  Huellitas al Día, en vivo\n\n  En esta computadora:  ${aqui}\n  En los teléfonos:     http://${direccion}:${puerto}/?sala=${sala}\n\n  Los teléfonos deben usar el mismo wifi. Cierra esta ventana para terminar.\n`);
      if (process.argv.includes("--abrir")) require("node:child_process").exec(`start "" "${aqui}"`);
    });
  })();
}
