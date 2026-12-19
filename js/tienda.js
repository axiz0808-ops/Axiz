import { db, CONFIG, esc, money, enOferta, precioFinal, stockTotal, estadoStock,
         pintarIconos, icons, copiarTexto, aviso, enlaceWhatsApp } from './nucleo.js';

const $ = (s, r = document) => r.querySelector(s);
const CLAVE_CARRITO = 'axiz_carrito_v1';

const S = {
  cfg: { vista: 'cuadricula', tarjeta_tamano: 'mediana', tarjeta_formato: 'vertical',
         producto_estrella_id: null, whatsapp: CONFIG.WHATSAPP, datos_pago: [], tema: {},
         bienvenida_titulo: 'Bienvenido, querido cliente.', bienvenida_subtitulo: '', bienvenida_boton: 'Ver colección', bienvenida_fondo_url: '', fondo_tienda_url: '' },
  prods: [],
  cart: leerCarrito(),
  sel: {},          // talla elegida por producto
  gi: {},           // indice de galeria por "ambito:id"
  fichaId: null,
  metodo: 0,
  form: { nombre: '', tel: '', ref: '', banco: '', monto: '', entrega: '' }
};
const venta = () => S.prods.filter(p => !p.proximamente)
  .sort((a, b) => (b.id === S.cfg.producto_estrella_id) - (a.id === S.cfg.producto_estrella_id));
const proximos = () => S.prods.filter(p => p.proximamente);

function leerCarrito() { try { return JSON.parse(localStorage.getItem(CLAVE_CARRITO)) || []; } catch { return []; } }
function guardarCarrito() { try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(S.cart)); } catch {} }
const prod = id => S.prods.find(p => p.id === id);

/* ------------------------------------------------------------------ */
/* Carga de datos                                                      */
/* ------------------------------------------------------------------ */
async function cargar() {
  const [c, p] = await Promise.all([
    db.from('configuracion_tienda').select('*').eq('id', 1).maybeSingle(),
    db.from('productos').select('*, producto_imagenes(*)').eq('activo', true)
      .order('orden', { ascending: true }).order('creado_en', { ascending: false })
  ]);
  if (c.data) S.cfg = { ...S.cfg, ...c.data };
  aplicarTema();
  if (p.error) {
    $('#catalogo').innerHTML = '<p class="vacio">No pudimos cargar la colección. Intenta de nuevo en un momento.</p>';
    console.error(p.error); return;
  }
  S.prods = (p.data || []).map(x => ({
    ...x, imgs: (x.producto_imagenes || []).sort((a, b) => a.orden - b.orden)
  }));
  limpiarCarrito();
  aplicarTema();
  pintarTodo();
}

function aplicarTema() {
  const t = S.cfg.tema || {}, st = document.documentElement.style;
  const mapa = { fondo: ['--negro'], bfondo: ['--b-fondo'], fondo2: ['--carbon'], productos: ['--tierra'],
                 texto: ['--hueso'], titulos: ['--titulo'], acento: ['--metal', '--metal-claro'] };
  for (const [k, vars] of Object.entries(mapa))
    for (const v of vars) /^#[0-9a-f]{6}$/i.test(t[k] || '') ? st.setProperty(v, t[k]) : st.removeProperty(v);
  const ff = S.cfg.fondo_tienda_url;
  if (ff) st.setProperty('--fondo-img', `url("${ff.replace(/"/g, '%22')}")`); else st.removeProperty('--fondo-img');
  document.body.classList.toggle('con-fondo', !!ff);
  const b = $('#bienvenida'); if (!b) return;
  $('#b-titulo').textContent = S.cfg.bienvenida_titulo;
  const sub = $('#b-sub'); sub.textContent = S.cfg.bienvenida_subtitulo; sub.hidden = !S.cfg.bienvenida_subtitulo;
  $('#b-boton').textContent = S.cfg.bienvenida_boton;
  const f = S.cfg.bienvenida_fondo_url;
  b.style.backgroundImage = f ? `url("${f.replace(/"/g, '%22')}")` : '';
  b.classList.toggle('con-foto', !!f);
}

function limpiarCarrito() {
  S.cart = S.cart.filter(it => {
    const p = prod(it.id); if (!p || p.proximamente) return false;
    const disp = Number(p.tallas?.[it.talla] || 0);
    if (disp <= 0) return false;
    it.qty = Math.min(it.qty, disp); return it.qty > 0;
  });
  guardarCarrito();
}

function pintarTodo() {
  pintarEstrella(); pintarCatalogo(); pintarProximamente(); pintarCarrito();
  if (S.fichaId) pintarFicha();
  revelar();
}

let io;
function revelar() {
  document.querySelectorAll('.sec-head,.ticker,.pasos li,#estrella,footer').forEach(e => e.setAttribute('data-rev', ''));
  const els = document.querySelectorAll('[data-rev]:not(.vis)');
  if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('vis')); return; }
  io ||= new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target); } }), { threshold: .1 });
  els.forEach(e => io.observe(e));
}

/* ------------------------------------------------------------------ */
/* Componentes: galeria y panel de compra                              */
/* ------------------------------------------------------------------ */
function galeria(p, ambito) {
  const k = `${ambito}:${p.id}`, imgs = p.imgs;
  if (!imgs.length) return `<div class="gal-main"><div class="gal-vacia">Sin fotografía</div></div>`;
  const i = ((S.gi[k] || 0) % imgs.length + imgs.length) % imgs.length;
  const nav = imgs.length > 1 ? `
    <button class="gal-nav izq" type="button" data-action="gal" data-k="${k}" data-d="-1" aria-label="Foto anterior">${icons.izq}</button>
    <button class="gal-nav der" type="button" data-action="gal" data-k="${k}" data-d="1" aria-label="Foto siguiente">${icons.der}</button>` : '';
  const thumbs = imgs.length > 1 ? `<div class="gal-thumbs">${imgs.map((m, j) =>
    `<button type="button" class="${j === i ? 'on' : ''}" data-action="gal-ir" data-k="${k}" data-i="${j}" aria-label="Foto ${j + 1}"><img src="${esc(m.url)}" alt="" loading="lazy"></button>`).join('')}</div>` : '';
  return `<div class="gal-main"><img src="${esc(imgs[i].url)}" alt="${esc(p.nombre)}, ${esc(imgs[i].etiqueta)}">${nav}
    <span class="gal-etq">${esc(imgs[i].etiqueta)}</span></div>${thumbs}`;
}

function bloquePrecio(p) {
  const e = estadoStock(p);
  if (p.proximamente) return `<span class="estado proximo" style="margin-top:1.2rem">Próximamente</span>`;
  return `<div class="precio"><span class="actual">${money(precioFinal(p))}</span>
    ${enOferta(p) ? `<span class="antes">${money(p.precio)}</span><span class="etq">${esc(p.etiqueta_oferta || 'Oferta')}</span>` : ''}</div>
    <span class="estado ${e.clave}">${e.texto}</span>`;
}

function panelCompra(p, conComprar) {
  if (p.proximamente) return `<p class="soon-nota">Esta pieza aún no está a la venta. Muy pronto.</p>`;
  const t = Object.entries(p.tallas || {});
  const sel = S.sel[p.id];
  const agot = stockTotal(p) <= 0;
  const q = sel ? Number(p.tallas[sel] || 0) : 0;
  const nota = sel && q > 0 && q <= 3 ? `Quedan ${q} en talla ${esc(sel)}.` : '';
  return `<div class="tallas-t">Talla</div>
    <div class="tallas" role="group" aria-label="Talla">${t.map(([n, c]) =>
      `<button type="button" class="${sel === n ? 'on' : ''}" data-action="talla" data-id="${p.id}" data-t="${esc(n)}" ${Number(c) <= 0 ? 'disabled' : ''}>${esc(n)}</button>`).join('') || '<span class="estado agotado">Sin tallas</span>'}</div>
    <div class="stock-nota">${nota}</div>
    <div class="acciones">
      <button class="btn ${conComprar ? 'borde' : 'solido'}" type="button" data-action="agregar" data-id="${p.id}" ${agot ? 'disabled' : ''}>${agot ? 'Agotado' : 'Agregar al carrito'}</button>
      ${conComprar ? `<button class="btn solido" type="button" data-action="comprar" data-id="${p.id}" ${agot ? 'disabled' : ''}>Comprar ahora</button>` : ''}
    </div>`;
}

function detalleTecnico(p) {
  return p.detalle_tecnico ? `<div class="detalle"><h4>Especificaciones</h4>${esc(p.detalle_tecnico)}</div>` : '';
}

/* ------------------------------------------------------------------ */
/* Estrella, catalogo, ficha                                           */
/* ------------------------------------------------------------------ */
function pintarEstrella() {
  const p = prod(S.cfg.producto_estrella_id);
  $('#estrella-sec').hidden = !p; $('#nav-estrella').hidden = !p;
  if (!p) { $('#estrella').innerHTML = ''; return; }
  $('#estrella').innerHTML = `<div class="est-grid">
    <div class="est-media">${galeria(p, 'est')}</div>
    <div class="est-info">
      <p class="est-etq">Producto estrella · Lo más vendido</p>
      <h2>${esc(p.nombre)}</h2>
      <p class="historia">${esc(p.descripcion)}</p>
      ${bloquePrecio(p)}
      ${panelCompra(p, true)}
      ${detalleTecnico(p)}
    </div></div>`;
}

function tarjeta(p, i) {
  const e = estadoStock(p), a = p.imgs[0], b = p.imgs[1];
  const est = p.id === S.cfg.producto_estrella_id;
  const insignia = est ? '<span class="badge">Más vendido</span>'
    : p.proximamente ? '<span class="badge soon">Próximamente</span>'
    : enOferta(p) ? `<span class="badge">${esc(p.etiqueta_oferta || 'Oferta')}</span>` : '';
  return `<button type="button" class="card${est ? ' es-estrella' : ''}" data-rev style="--i:${i % 6}" data-action="abrir" data-id="${p.id}">
    <div class="foto">
      ${a ? `<img src="${esc(a.url)}" alt="${esc(p.nombre)}" loading="lazy">` : ''}
      ${b ? `<img class="seg" src="${esc(b.url)}" alt="" loading="lazy">` : ''}
      <span class="num">N.º ${String(i + 1).padStart(2, '0')}</span>${insignia}
      ${e.clave === 'agotado' ? '<span class="agot">Agotado</span>' : ''}
    </div>
    <h3>${esc(p.nombre)}</h3>
    ${p.proximamente ? '' : `<div class="p"><span>${money(precioFinal(p))}</span>${enOferta(p) ? `<s>${money(p.precio)}</s>` : ''}</div>`}
    <div class="e">${e.texto}</div></button>`;
}

function pintarCatalogo() {
  const { vista, tarjeta_tamano: tam, tarjeta_formato: fmt } = S.cfg;
  const cont = $('#catalogo'), lista = venta();
  $('#carr-nav').hidden = vista !== 'carrusel' || !lista.length;
  $('#sub-cat').textContent = lista.length ? `${lista.length} ${lista.length === 1 ? 'pieza' : 'piezas'}` : '';
  if (!lista.length) { cont.className = ''; cont.innerHTML = '<p class="vacio">Pronto, nuevas piezas.</p>'; return; }
  cont.className = `vista-${vista} t-${tam} f-${fmt}`;
  cont.innerHTML = lista.map(tarjeta).join('');
}

function pintarProximamente() {
  const lista = proximos(), { tarjeta_tamano: tam, tarjeta_formato: fmt } = S.cfg;
  $('#proximamente-sec').hidden = !lista.length; $('#nav-prox').hidden = !lista.length;
  $('#sub-prox').textContent = lista.length ? `${lista.length} ${lista.length === 1 ? 'pieza' : 'piezas'}` : '';
  const c = $('#proximamente'); c.className = `vista-cuadricula t-${tam} f-${fmt}`;
  c.innerHTML = lista.map(tarjeta).join('');
}

function pintarFicha() {
  const p = prod(S.fichaId);
  if (!p) { cerrar(); return; }
  $('#ficha-cuerpo').innerHTML = `<div class="ficha-grid"><div>${galeria(p, 'fic')}</div>
    <div class="ficha-info"><h3 class="serif">${esc(p.nombre)}</h3>
      ${bloquePrecio(p)}
      <p class="historia" style="margin-top:1.2rem">${esc(p.descripcion)}</p>
      ${panelCompra(p, false)}${detalleTecnico(p)}</div></div>`;
}

/* ------------------------------------------------------------------ */
/* Carrito, pago y WhatsApp                                            */
/* ------------------------------------------------------------------ */
const totalCarrito = () => S.cart.reduce((s, it) => s + precioFinal(prod(it.id)) * it.qty, 0);
const cuentaCarrito = () => S.cart.reduce((s, it) => s + it.qty, 0);

function textoMetodo(m) {
  return [m.metodo, ...(m.lineas || []).map(l => l.label ? `${l.label}: ${l.valor}` : l.valor)].join('\n');
}

function pintarCarrito() {
  const n = cuentaCarrito(), c = $('#cuenta'), antes = c.textContent;
  c.textContent = n ? n : '';
  if (n && String(n) !== antes) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  const el = $('#carrito-cuerpo');
  if (!S.cart.length) { el.innerHTML = '<p class="vacio">Tu carrito está vacío.</p>'; return; }
  const metodos = S.cfg.datos_pago || [], f = S.form;
  if (S.metodo >= metodos.length) S.metodo = 0;
  const campo = (k, t, attrs = '') => `<label class="fp">${t}<input data-campo="${k}" value="${esc(f[k])}" ${attrs}></label>`;
  el.innerHTML = S.cart.map(it => {
    const p = prod(it.id), k = it.id + '|' + it.talla;
    return `<div class="linea">
      ${p.imgs[0] ? `<img src="${esc(p.imgs[0].url)}" alt="">` : '<div></div>'}
      <div><div class="n">${esc(p.nombre)}</div><div class="m">Talla ${esc(it.talla)}</div>
        <div class="cant"><button type="button" data-action="menos" data-k="${esc(k)}" aria-label="Quitar una unidad">−</button>
        <span>${it.qty}</span><button type="button" data-action="mas" data-k="${esc(k)}" aria-label="Agregar una unidad">+</button></div></div>
      <div class="pr">${money(precioFinal(p) * it.qty)}<button type="button" class="q" data-action="quitar" data-k="${esc(k)}">Quitar</button></div></div>`;
  }).join('') + `
    <div class="total"><span>Total a pagar</span><strong>${money(totalCarrito())}</strong></div>
    ${metodos.length ? `<div class="pago-t">1. Realiza el pago</div>` + metodos.map((m, i) => `
      <label class="metodo ${i === S.metodo ? 'on' : ''}">
        <input type="radio" name="metodo" value="${i}" ${i === S.metodo ? 'checked' : ''} data-action="metodo">
        <header><h4>${esc(m.metodo)}</h4>
          <button type="button" class="copiar" data-action="copiar" data-i="${i}"><span class="ico">${icons.copiar}</span>Copiar datos</button></header>
        <dl>${(m.lineas || []).map(l => `<dt>${esc(l.label)}</dt><dd>${esc(l.valor)}</dd>`).join('')}</dl>
      </label>`).join('') : ''}
    <div class="pago-t">2. Registra tu pago</div>
    <div class="form-pago">
      ${campo('ref', 'Número de referencia *', 'inputmode="numeric" autocomplete="off" maxlength="40"')}
      ${campo('monto', 'Monto pagado', `placeholder="${money(totalCarrito())}" maxlength="30"`)}
      ${campo('banco', 'Banco desde el que pagaste', 'maxlength="40"')}
      ${campo('nombre', 'Tu nombre completo *', 'autocomplete="name" maxlength="80"')}
      ${campo('tel', 'Tu teléfono *', 'type="tel" inputmode="tel" autocomplete="tel" maxlength="25"')}
      ${campo('entrega', 'Dirección o forma de entrega', 'maxlength="160"')}
    </div>
    <p class="nota-pago">Al pulsar el botón se abre el WhatsApp de AXIZ con el mensaje de tu pago ya escrito. Solo adjunta allí el capture de tu comprobante.</p>
    <div class="pie-carrito"><button class="btn solido" style="width:100%" type="button" data-action="confirmar">
      Ya pagué: enviar por WhatsApp <span class="ico">${icons.enlace}</span></button>
      <p style="text-align:center;margin:.9rem 0 1.4rem"><button type="button" class="q" data-action="vaciar" style="font-size:.62rem;letter-spacing:.22em;text-transform:uppercase;color:var(--hueso-dim);text-decoration:underline;text-underline-offset:4px">Vaciar carrito</button></p></div>`;
}

function mensajeWhatsApp() {
  const f = S.form, m = (S.cfg.datos_pago || [])[S.metodo];
  const lineas = S.cart.map((it, i) => {
    const p = prod(it.id);
    return `${i + 1}. ${p.nombre} | Talla ${it.talla} | Cant. ${it.qty} | ${money(precioFinal(p) * it.qty)}`;
  });
  return ['Hola AXIZ, ya efectué el pago de mi pedido.', '',
    'PEDIDO', ...lineas, '',
    `Total del pedido: ${money(totalCarrito())}`,
    `Monto pagado: ${f.monto.trim() || money(totalCarrito())}`,
    m ? `Método de pago: ${m.metodo}` : null,
    `Referencia: ${f.ref.trim()}`,
    f.banco.trim() ? `Banco de origen: ${f.banco.trim()}` : null, '',
    'MIS DATOS',
    `Nombre: ${f.nombre.trim()}`,
    `Teléfono: ${f.tel.trim()}`,
    f.entrega.trim() ? `Entrega: ${f.entrega.trim()}` : null, '',
    'Adjunto el capture de mi comprobante de pago. Quedo atento a la confirmación.'
  ].filter(x => x !== null).join('\n');
}

async function confirmarPedido() {
  limpiarCarrito();
  if (!S.cart.length) { aviso('Tu carrito está vacío.'); pintarCarrito(); return; }
  for (const [k, t] of [['ref', 'la referencia del pago'], ['nombre', 'tu nombre'], ['tel', 'tu teléfono']]) {
    if (!S.form[k].trim()) {
      aviso(`Escribe ${t}.`);
      const i = document.querySelector(`[data-campo="${k}"]`); i?.classList.add('mal'); i?.focus(); return;
    }
  }
  const url = enlaceWhatsApp(S.cfg.whatsapp, mensajeWhatsApp());
  const items = S.cart.map(it => ({ producto_id: it.id, nombre: prod(it.id).nombre, talla: it.talla, cantidad: it.qty, precio: precioFinal(prod(it.id)) }));
  const nota = `Ref ${S.form.ref.trim()} | ${S.form.nombre.trim()} | ${S.form.tel.trim()}`.slice(0, 300);
  try { await Promise.race([db.from('pedidos_log').insert({ items, total: totalCarrito(), nota }), new Promise(r => setTimeout(r, 900))]); } catch {}
  window.location.href = url;
}

function agregar(id) {
  const p = prod(id), t = S.sel[id];
  if (p.proximamente) { aviso('Esta pieza estará disponible pronto.'); return false; }
  if (!t) { aviso('Selecciona una talla.'); return false; }
  const disp = Number(p.tallas?.[t] || 0);
  const it = S.cart.find(x => x.id === id && x.talla === t);
  if ((it?.qty || 0) + 1 > disp) { aviso('No hay más unidades en esa talla.'); return false; }
  it ? it.qty++ : S.cart.push({ id, talla: t, qty: 1 });
  guardarCarrito(); pintarCarrito(); aviso('Agregado al carrito.'); return true;
}

/* ------------------------------------------------------------------ */
/* Paneles y eventos                                                   */
/* ------------------------------------------------------------------ */
function abrirPanel(id) {
  cerrarPaneles(); $('#' + id).classList.add('on'); $('#' + id).setAttribute('aria-hidden', 'false');
  $('#velo').classList.add('on'); document.body.classList.add('bloqueado');
}
function cerrarPaneles() {
  document.querySelectorAll('.panel').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-hidden', 'true'); });
  $('#velo').classList.remove('on'); document.body.classList.remove('bloqueado');
}
function cerrar() { S.fichaId = null; cerrarPaneles(); }

const acciones = {
  'abrir-carrito': () => { pintarCarrito(); abrirPanel('carrito'); },
  cerrar,
  abrir: d => { S.fichaId = d.id; pintarFicha(); abrirPanel('ficha'); },
  talla: d => { S.sel[d.id] = d.t; pintarEstrella(); if (S.fichaId) pintarFicha(); },
  agregar: d => { agregar(d.id); pintarEstrella(); if (S.fichaId) pintarFicha(); },
  comprar: d => { if (agregar(d.id)) { pintarCarrito(); abrirPanel('carrito'); } },
  gal: d => { S.gi[d.k] = (S.gi[d.k] || 0) + Number(d.d); repintarGaleria(d.k); },
  'gal-ir': d => { S.gi[d.k] = Number(d.i); repintarGaleria(d.k); },
  mas: d => mover(d.k, 1), menos: d => mover(d.k, -1),
  quitar: d => { const [id, t] = d.k.split('|'); S.cart = S.cart.filter(x => !(x.id === id && x.talla === t)); guardarCarrito(); pintarCarrito(); },
  vaciar: () => { S.cart = []; guardarCarrito(); pintarCarrito(); },
  metodo: (d, el) => { S.metodo = Number(el.value); pintarCarrito(); },
  copiar: async (d, el, ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const ok = await copiarTexto(textoMetodo(S.cfg.datos_pago[Number(d.i)]));
    aviso(ok ? 'Datos copiados.' : 'No se pudo copiar. Selecciona el texto manualmente.');
  },
  confirmar: confirmarPedido,
  carr: d => { const c = $('#catalogo'); c.scrollBy({ left: Number(d.dir) * (c.clientWidth * .8), behavior: 'smooth' }); }
};

function repintarGaleria(k) { k.startsWith('est') ? pintarEstrella() : pintarFicha(); }

function mover(k, delta) {
  const [id, t] = k.split('|'); const it = S.cart.find(x => x.id === id && x.talla === t); if (!it) return;
  const disp = Number(prod(id)?.tallas?.[t] || 0);
  if (delta > 0 && it.qty + 1 > disp) { aviso('No hay más unidades en esa talla.'); return; }
  it.qty += delta; if (it.qty <= 0) S.cart = S.cart.filter(x => x !== it);
  guardarCarrito(); pintarCarrito();
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-action]'); if (!el) return;
  if (el.dataset.action === 'metodo') return;     // lo gestiona 'change'
  const fn = acciones[el.dataset.action]; if (fn) fn(el.dataset, el, ev);
});
document.addEventListener('change', ev => {
  if (ev.target.dataset?.action === 'metodo') acciones.metodo({}, ev.target);
});
document.addEventListener('input', ev => {
  const c = ev.target.dataset?.campo; if (!c) return;
  S.form[c] = ev.target.value; ev.target.classList.remove('mal');
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') cerrar(); });

/* ------------------------------------------------------------------ */
/* Bienvenida                                                          */
/* ------------------------------------------------------------------ */
function iniciarBienvenida() {
  const b = $('#bienvenida');
  let visto = false; try { visto = sessionStorage.getItem('axiz_bienvenida') === '1'; } catch {}
  if (visto) { b.remove(); document.body.classList.remove('bloqueado'); return; }
  let hecho = false;
  const entrar = () => {
    if (hecho) return; hecho = true;
    try { sessionStorage.setItem('axiz_bienvenida', '1'); } catch {}
    b.classList.add('salir'); document.body.classList.remove('bloqueado');
    window.scrollTo(0, 0); setTimeout(() => b.remove(), 1400);
  };
  $('#b-entrar').addEventListener('click', entrar);
  b.addEventListener('wheel', entrar, { passive: true });
  b.addEventListener('touchmove', entrar, { passive: true });
  document.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') entrar(); }, { once: true });
  setTimeout(entrar, 9000);
}

/* ------------------------------------------------------------------ */
pintarIconos();
iniciarBienvenida();
await cargar();

// Tiempo real: cualquier cambio desde el panel se refleja sin recargar.
let t;
const refrescar = () => { clearTimeout(t); t = setTimeout(cargar, 350); };
db.channel('axiz-tienda')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, refrescar)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'producto_imagenes' }, refrescar)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion_tienda' }, refrescar)
  .subscribe();
