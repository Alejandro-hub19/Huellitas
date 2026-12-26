// Dibujos de mascotas que comparten la aplicación y el laboratorio.
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const color = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#c98a4b");

// Cabeza centrada en 0,0; ocupa cerca de 100 x 100.
function cabeza(especie, c) {
  c = color(c);
  const ojos = '<g class="mira"><g class="ojos"><g fill="#1d2523"><circle cx="-15" cy="-3" r="5"/><circle cx="15" cy="-3" r="5"/></g><g fill="#fff"><circle cx="-13" cy="-5" r="1.600"/><circle cx="17" cy="-5" r="1.600"/></g></g></g><path class="cerrados" d="M-21-2q6 6 12 0M9-2q6 6 12 0" fill="none" stroke="#1d2523" stroke-width="3" stroke-linecap="round"/>';
  return especie === "gato"
    ? `<path d="M-38-8-36-48-12-32h24l24-16 2 40z" fill="${c}"/><path d="M-31-22-31-38-19-30zM31-22 31-38 19-30z" fill="#f0b6a6"/><ellipse cy="4" rx="40" ry="35" fill="${c}"/><ellipse cy="18" rx="17" ry="12" fill="#fff" opacity=".85"/>${ojos}<path d="M-5 11h10l-5 6z" fill="#c4675a"/><path d="M0 17v4m0 0q-5 5-9 1m9-1q5 5 9 1M-22 16l-20-3M-22 21l-19 4M22 16l20-3M22 21l19 4" fill="none" stroke="#1d2523" stroke-width="1.800" stroke-linecap="round"/>`
    : `<ellipse cy="0" rx="36" ry="37" fill="${c}"/><path d="M-27-30Q-55-30-50 12-44 28-32 10zM27-30Q55-30 50 12 44 28 32 10z" fill="${c}"/><path d="M-27-30Q-55-30-50 12-44 28-32 10zM27-30Q55-30 50 12 44 28 32 10z" fill="#000" opacity=".24"/><ellipse cy="17" rx="21" ry="17" fill="#fff" opacity=".85"/>${ojos}<ellipse cy="9" rx="8" ry="5.500" fill="#1d2523"/><path d="M0 14v7m0 0q-6 6-11 1m11-1q6 6 11 1" fill="none" stroke="#1d2523" stroke-width="2.200" stroke-linecap="round"/><path d="M-5 25q5 13 10 0z" fill="#e57f77"/>`;
}
const cara = (m, cls = "") => `<div class="cara ${cls}"><svg viewBox="-62 -62 124 124" role="img" aria-label="${esc(m.nombre)}"><rect x="-62" y="-62" width="124" height="124" fill="#ffe3c2"/>${cabeza(m.especie, m.color)}</svg></div>`;
