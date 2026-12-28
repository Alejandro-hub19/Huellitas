// Código QR sin librerías. Siempre versión 4 con corrección L y máscara 0:
// 33 x 33 cuadros, hasta 78 letras, de sobra para la dirección de la sala.
const QR = (() => {
  const N = 33; const DATOS = 80; const CORRECCION = 20;
  const por = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z; };
  // Reed-Solomon: el resto de dividir los datos por el polinomio generador.
  function corregir(datos) {
    const g = Array(CORRECCION).fill(0); g[CORRECCION - 1] = 1;
    let raiz = 1;
    for (let i = 0; i < CORRECCION; i++) {
      for (let j = 0; j < CORRECCION; j++) g[j] = por(g[j], raiz) ^ (g[j + 1] || 0);
      raiz = por(raiz, 2);
    }
    const resto = Array(CORRECCION).fill(0);
    for (const b of datos) { const f = b ^ resto.shift(); resto.push(0); g.forEach((c, i) => { resto[i] ^= por(c, f); }); }
    return resto;
  }
  function matriz(texto) {
    const letras = [...new TextEncoder().encode(texto)];
    if (letras.length > 78) throw new Error("La dirección es muy larga para el código QR.");
    const bits = [0b0100, letras.length, ...letras].map((x, i) => x.toString(2).padStart(i ? 8 : 4, "0")).join("") + "0000";
    const datos = bits.match(/.{8}/g).map((x) => parseInt(x, 2));
    for (let i = 0; datos.length < DATOS; i++) datos.push(i % 2 ? 0x11 : 0xec);
    const flujo = [...datos, ...corregir(datos)];

    const m = Array.from({ length: N }, () => Array(N).fill(null)); // null: libre para datos
    const pon = (f, c, v) => { if (f >= 0 && c >= 0 && f < N && c < N) m[f][c] = v; };
    for (let i = 0; i < N; i++) { pon(6, i, i % 2 === 0); pon(i, 6, i % 2 === 0); }
    for (const [f0, c0] of [[3, 3], [3, N - 4], [N - 4, 3]])
      for (let f = -4; f <= 4; f++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(f), Math.abs(c)); pon(f0 + f, c0 + c, d !== 2 && d !== 4); }
    for (let f = -2; f <= 2; f++) for (let c = -2; c <= 2; c++) pon(26 + f, 26 + c, Math.max(Math.abs(f), Math.abs(c)) !== 1);
    // Formato: corrección L (01), máscara 0, con su propia corrección.
    let r = 0b01000; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const formato = ((0b01000 << 10) | r) ^ 0x5412; const bit = (i) => ((formato >>> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      i < 8 ? pon(8, N - 1 - i, bit(i)) : pon(N - 15 + i, 8, bit(i));
      if (i < 8) pon(i < 6 ? i : i + 1, 8, bit(i)); else pon(8, i === 8 ? 7 : 14 - i, bit(i));
    }
    pon(N - 8, 8, true);
    let k = 0; // los datos suben y bajan en zigzag, de derecha a izquierda
    for (let c = N - 1; c > 0; c -= 2) {
      if (c === 6) c = 5;
      const sube = ((c + 1) & 2) === 0;
      for (let i = 0; i < N; i++) for (const x of [c, c - 1]) {
        const f = sube ? N - 1 - i : i;
        if (m[f][x] === null) { m[f][x] = (((flujo[k >>> 3] || 0) >>> (7 - (k & 7))) & 1) === 1; if ((f + x) % 2 === 0) m[f][x] = !m[f][x]; k++; }
      }
    }
    return m;
  }
  const svg = (texto) => `<svg class="qr" viewBox="-4 -4 ${N + 8} ${N + 8}" role="img" aria-label="Código QR para entrar" shape-rendering="crispEdges"><path d="M-4-4h${N + 8}v${N + 8}h-${N + 8}z" fill="#fff"/><path fill="#000" d="${matriz(texto).flatMap((f, y) => f.map((v, x) => (v ? `M${x} ${y}h1v1h-1z` : ""))).join("")}"/></svg>`;
  return { matriz, svg };
})();
if (typeof module !== "undefined") module.exports = QR;
