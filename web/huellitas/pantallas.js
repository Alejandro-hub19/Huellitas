// Invitación para entrar con el teléfono. Sin servidor, explica cómo encenderlo.
(async () => {
  if (document.documentElement.hasAttribute("data-servicios")) {
    // Cada marco entra por su propia dirección: así cada perfil tiene su sesión.
    document.getElementById("unirse").remove();
    [["cuidador", 3], ["dueno", 1]].forEach(([p, n], i) => { document.querySelectorAll("iframe")[i].src = `p/${p}/?pantalla=00000000-0000-4000-8000-00000000000${n}`; });
    return;
  }
  const caja = document.getElementById("unirse");
  const enlace = document.documentElement.hasAttribute("data-vivo") && await fetch("vivo/estado").then((r) => r.json()).then((d) => d.enlace).catch(() => "");
  caja.innerHTML = enlace
    ? `<h2>Entra con tu teléfono</h2>${QR.svg(enlace)}<p>Conéctate al mismo wifi y escanea el código. Tu teléfono se suma a esta demostración.</p>`
    : "<h2>Conecta teléfonos</h2><p>Abre el archivo <b>Iniciar Huellitas.cmd</b>, dentro de la carpeta <b>web</b>. Aparecerá aquí un código QR para entrar.</p>";
})();
