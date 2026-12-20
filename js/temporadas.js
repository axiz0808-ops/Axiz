// Temporadas de AXIZ: efecto de particulas sobrio + banda con emblema propio.
// Calendario de Venezuela: Dia de la Madre, del Padre y del Nino = 3.er domingo de mayo, junio y julio.

const svgT = (d) => `<svg viewBox="0 0 48 48" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const giros = (n, fn) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i} 24 24)">${fn(i)}</g>`).join('');

export const TEMPORADAS = {
  navidad:   { nombre: 'Navidad', mensaje: 'Feliz Navidad', efecto: 'nieve',
    emblema: svgT(giros(6, () => '<path d="M24 24V5M24 11l-4.5-3.5M24 11l4.5-3.5M24 17l-3-2.5M24 17l3-2.5"/>') + '<circle cx="24" cy="24" r="1.6"/>') },
  ano_nuevo: { nombre: 'Año Nuevo', mensaje: 'Feliz Año Nuevo', efecto: 'confeti',
    emblema: svgT(giros(8, i => i % 2 ? '<path d="M24 12V6"/>' : '<path d="M24 14V3"/>') + '<circle cx="24" cy="24" r="3"/>') },
  reyes:     { nombre: 'Reyes Magos', mensaje: 'Feliz Día de Reyes', efecto: 'estrellas',
    emblema: svgT('<path d="M24 3 27.2 20.8 45 24 27.2 27.2 24 45 20.8 27.2 3 24 20.8 20.8Z"/><circle cx="24" cy="24" r="6"/>') },
  madre:     { nombre: 'Día de la Madre', mensaje: 'Feliz Día de la Madre', efecto: 'petalos',
    emblema: svgT(giros(5, () => '<ellipse cx="24" cy="12.5" rx="5" ry="8.5"/>') + '<circle cx="24" cy="24" r="2.6"/>') },
  padre:     { nombre: 'Día del Padre', mensaje: 'Feliz Día del Padre', efecto: 'destellos',
    emblema: svgT('<path d="M19 5h10l-2.4 7h-5.2z"/><path d="M21.4 12 17 37l7 7 7-7-4.4-25"/><path d="M24 14v26"/>') },
  nino:      { nombre: 'Día del Niño', mensaje: 'Feliz Día del Niño', efecto: 'burbujas',
    emblema: svgT('<ellipse cx="24" cy="18" rx="11" ry="13"/><path d="M24 31l-2.6 4.2h5.2z"/><path d="M24 35.2c-3.2 3.6 3.2 5.6 0 10.8"/>') },
  confeti:   { nombre: 'Celebración', mensaje: 'Celebramos contigo', efecto: 'confeti',
    emblema: svgT(giros(8, () => '<path d="M24 9V4"/>') + '<circle cx="24" cy="24" r="4"/><circle cx="24" cy="24" r="10" stroke-dasharray="2 4"/>') }
};

function domingo(y, m, n) { const d = new Date(y, m, 1); return new Date(y, m, 1 + (7 - d.getDay()) % 7 + 7 * (n - 1)); }

export function temporadaAuto(now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const t = new Date(y, m, d).getTime(), D = 864e5;
  const antes = (f, dias) => t <= f.getTime() && t >= f.getTime() - dias * D;
  if ((m === 11 && d === 31) || (m === 0 && d <= 3)) return 'ano_nuevo';
  if (m === 0 && d >= 4 && d <= 7) return 'reyes';
  if (m === 11) return 'navidad';
  if (antes(domingo(y, 4, 3), 7)) return 'madre';
  if (antes(domingo(y, 5, 3), 7)) return 'padre';
  if (antes(domingo(y, 6, 3), 7)) return 'nino';
  return 'ninguna';
}

/* ---------------- particulas ---------------- */
const ORO = ['#d4af37', '#f1d98a', '#ffffff', '#b8942a', '#e8c766'];
const PAL = {
  nieve:     { n: 70, colores: ['#ffffff', '#c9ced6', '#9aa3b0'] },
  confeti:   { n: 80, colores: ORO },
  estrellas: { n: 34, colores: ['#f1d98a', '#d4af37', '#ffffff'] },
  petalos:   { n: 38, colores: ['#f6dde1', '#eab9c3', '#ffffff'] },
  destellos: { n: 40, colores: ['#cfd8e3', '#aeb9c7', '#8fa3b8'] },
  burbujas:  { n: 30, colores: ['#bfe3ff', '#ffd6e8', '#fff3b0', '#ffffff'] }
};

let canvas, ctx, raf, parts = [], efecto = '', w = 0, h = 0, dpr = 1;
const r = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];

function nueva(inicio) {
  const c = pick(PAL[efecto].colores), x = r(0, w);
  const base = { x, y: inicio ? r(0, h) : (efecto === 'burbujas' ? h + 20 : -20), c, fase: r(0, 6.28), rot: r(0, 6.28), vr: r(-.03, .03) };
  switch (efecto) {
    case 'nieve':     return { ...base, r: r(.8, 3.2), vy: r(.35, 1.1), vx: r(-.2, .2), a: r(.35, .9), s: 'o' };
    case 'confeti':   return { ...base, r: r(3, 7), vy: r(.7, 1.8), vx: r(-.4, .4), a: r(.7, 1), s: Math.random() < .6 ? 'r' : 'o', vr: r(-.08, .08) };
    case 'estrellas': return { ...base, r: r(3, 9), vy: r(.12, .4), vx: r(-.1, .1), a: 1, s: '*' };
    case 'petalos':   return { ...base, r: r(4, 8), vy: r(.4, .9), vx: r(-.3, .3), a: r(.55, .9), s: 'p' };
    case 'destellos': return { ...base, r: r(2, 6), vy: r(.15, .5), vx: r(-.1, .1), a: 1, s: '*' };
    default:          return { ...base, y: inicio ? r(0, h) : h + 30, r: r(6, 18), vy: -r(.25, .8), vx: r(-.15, .15), a: r(.5, .9), s: 'b' };
  }
}

function dibujar(p, t) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.globalAlpha = p.a; ctx.fillStyle = p.c; ctx.strokeStyle = p.c;
  if (p.s === 'o') { ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.283); ctx.fill(); }
  else if (p.s === 'r') { ctx.rotate(p.rot); ctx.scale(1, Math.cos(t * 2 + p.fase)); ctx.fillRect(-p.r, -p.r / 2.6, p.r * 2, p.r / 1.3); }
  else if (p.s === 'p') { ctx.rotate(p.rot); ctx.scale(1, .55 + .45 * Math.cos(t + p.fase)); ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * .55, 0, 0, 6.283); ctx.fill(); }
  else if (p.s === '*') {
    ctx.globalAlpha = p.a * (.35 + .65 * Math.abs(Math.sin(t * 1.4 + p.fase))); ctx.rotate(p.rot * .2);
    const R = p.r; ctx.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * 1.5708; ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.lineTo(Math.cos(a + .7854) * R * .22, Math.sin(a + .7854) * R * .22); }
    ctx.closePath(); ctx.fill();
  } else { ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.283); ctx.stroke(); ctx.globalAlpha = p.a * .5;
    ctx.beginPath(); ctx.arc(-p.r * .35, -p.r * .35, p.r * .18, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill(); }
  ctx.restore();
}

function ciclo(ms) {
  const t = ms / 1000; ctx.clearRect(0, 0, w, h);
  for (const p of parts) {
    p.x += p.vx + Math.sin(t + p.fase) * (efecto === 'nieve' || efecto === 'petalos' ? .4 : .15); p.y += p.vy; p.rot += p.vr; dibujar(p, t);
    const fuera = p.vy > 0 ? p.y > h + 30 : p.y < -40;
    if (fuera || p.x < -40 || p.x > w + 40) Object.assign(p, nueva(false));
  }
  raf = requestAnimationFrame(ciclo);
}

function medir() { dpr = Math.min(2, devicePixelRatio || 1); w = innerWidth; h = innerHeight; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }

function detener() { cancelAnimationFrame(raf); raf = 0; parts = []; efecto = ''; if (ctx) ctx.clearRect(0, 0, w, h); canvas?.remove(); canvas = ctx = null; }

function arrancar(ef) {
  if (efecto === ef && raf) return;
  detener(); efecto = ef;
  canvas = document.createElement('canvas'); canvas.id = 'temporada-fx'; canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:45';
  document.body.appendChild(canvas); ctx = canvas.getContext('2d'); medir();
  const n = Math.round(PAL[ef].n * (innerWidth < 700 ? .5 : 1));
  parts = Array.from({ length: n }, () => nueva(true));
  raf = requestAnimationFrame(ciclo);
}
addEventListener('resize', () => { if (canvas) medir(); });
document.addEventListener('visibilitychange', () => { if (!canvas) return; if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) raf = requestAnimationFrame(ciclo); });

/* ---------------- punto de entrada ---------------- */
export function iniciarTemporada(cfg) {
  const modo = cfg.temporada || 'auto';
  const clave = modo === 'auto' ? temporadaAuto() : modo;
  const T = TEMPORADAS[clave];
  const banda = document.getElementById('temporada');
  if (banda) {
    banda.hidden = !T;
    if (T) {
      banda.dataset.t = clave;
      document.getElementById('t-msg').textContent = (cfg.temporada_mensaje || '').trim() || T.mensaje;
      banda.querySelectorAll('.t-emb').forEach(e => { e.innerHTML = T.emblema; });
    }
  }
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (T && !quieto) arrancar(T.efecto); else detener();
}
