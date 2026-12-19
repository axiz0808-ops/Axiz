import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG } from './config.js';

export { CONFIG };
export const db = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const money = n => '$' + Number(n).toFixed(2);

export const enOferta = p => p.precio_oferta != null && Number(p.precio_oferta) < Number(p.precio);
export const precioFinal = p => enOferta(p) ? Number(p.precio_oferta) : Number(p.precio);
export const stockTotal = p => Object.values(p.tallas || {}).reduce((a, b) => a + Number(b || 0), 0);

export function estadoStock(p) {
  if (p.proximamente) return { clave: 'proximo', texto: 'Próximamente' };
  const t = stockTotal(p);
  if (t <= 0) return { clave: 'agotado', texto: 'Agotado' };
  if (t <= 5) return { clave: 'ultimas', texto: 'Últimas unidades' };
  return { clave: 'disponible', texto: 'Disponible' };
}

const svg = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" ${extra}>${d}</svg>`;

export const icons = {
  bolsa:    svg('<path d="M4.5 8h15l-1 12.5h-13z"/><path d="M8.5 8V6.2a3.5 3.5 0 0 1 7 0V8"/>'),
  izq:      svg('<path d="M15 4.5 7.5 12 15 19.5"/>'),
  der:      svg('<path d="M9 4.5 16.5 12 9 19.5"/>'),
  cerrar:   svg('<path d="M5 5l14 14M19 5 5 19"/>'),
  copiar:   svg('<rect x="8.5" y="8.5" width="11" height="11"/><path d="M15.5 8.5v-4h-11v11h4"/>'),
  enlace:   svg('<path d="M9 5.5H5.5v13h13V15"/><path d="M13 5.5h5.5V11M18.5 5.5 11 13"/>'),
  check:    svg('<path d="M5 12.5 10 17.5 19 7"/>'),
  sonido:   svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
  silencio: svg('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  abajo:    svg('<path d="M4.5 9 12 16.5 19.5 9"/>')
};

export function pintarIconos(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icons[el.dataset.icon] || ''; });
}

export async function copiarTexto(texto) {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch {
    const ta = document.createElement('textarea');
    ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove(); return ok;
  }
}

let toastTimer;
export function aviso(msg, ms = 2600) {
  let t = document.getElementById('aviso');
  if (!t) { t = document.createElement('div'); t.id = 'aviso'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

export function enlaceWhatsApp(numero, texto) {
  const n = String(numero || CONFIG.WHATSAPP).replace(/\D/g, '');
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

let _ac;
export function tono(tipo = 'pip') {
  try {
    _ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (_ac.state === 'suspended') _ac.resume();
    const t = _ac.currentTime;
    const notas = { pip: [[1046, 0, .1]], ok: [[784, 0, .09], [1175, .1, .16]], recordatorio: [[880, 0, .14], [1318, .18, .14], [1760, .36, .26]] }[tipo] || [];
    for (const [f, d, l] of notas) {
      const o = _ac.createOscillator(), g = _ac.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.16, t + d + .015); g.gain.exponentialRampToValueAtTime(.001, t + d + l + .15);
      o.connect(g).connect(_ac.destination); o.start(t + d); o.stop(t + d + l + .2);
    }
  } catch {}
}
