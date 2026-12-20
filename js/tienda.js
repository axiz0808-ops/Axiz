import { db, CONFIG, esc, money, enOferta, precioFinal, stockTotal, estadoStock,
         pintarIconos, icons, copiarTexto, aviso, enlaceWhatsApp, tono } from './nucleo.js';
import { iniciarTemporada } from './temporadas.js';

const $ = (s, r = document) => r.querySelector(s);
const CLAVE_CARRITO = 'axiz_carrito_v1';

const S = {
  cfg: { vista: 'cuadricula', tarjeta_tamano: 'mediana', tarjeta_formato: 'vertical',
         producto_estrella_id: null, whatsapp: CONFIG.WHATSAPP, datos_pago: [], tema: {},
         bienvenida_titulo: 'Bienvenido, querido cliente.', bienvenida_subtitulo: '', bienvenida_boton: 'Ver colección', bienvenida_fondo_url: '', fondo_tienda_url: '',
         musica_url: '', musica_volumen: 0.25, musica_activa: false, temporada: 'auto', temporada_mensaje: '',
         sonidos_activos: true, soporte_whatsapp: CONFIG.WHATSAPP },
  prods: [],
  cart: leerCarrito(),
  sel: {},          // talla elegida por producto
  gi: {},           // indice de galeria por "ambito:id"
  fichaId: null,
  metodo: 0,
  form: { nombre: '', tel: '', ref: '', banco: '', monto: '', entrega: '' },
  promo: null,
  pagado: false,
  seg: { codigo: '', datos: null, error: '', cargando: false },
  cats: [], catSel: null
};
const venta = () => S.prods.filter(p => !p.proximamente && (!S.catSel || p.categoria_id === S.catSel));
const proximos = () => S.prods.filter(p => p.proximamente);

function leerCarrito() { try { return JSON.parse(localStorage.getItem(CLAVE_CARRITO)) || []; } catch { return []; } }
function guardarCarrito() { try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(S.cart)); } catch {} }
const prod = id => S.prods.find(p => p.id === id);

/* ------------------------------------------------------------------ */
/* Carga de datos                                                      */
/* ------------------------------------------------------------------ */
async function cargar() {
  const [c, p, k] = await Promise.all([
    db.from('configuracion_tienda').select('*').eq('id', 1).maybeSingle(),
    db.from('productos').select('*, producto_imagenes(*)').eq('activo', true)
      .order('orden', { ascending: true }).order('creado_en', { ascending: false }),
    db.from('categorias').select('*').eq('activa', true).order('orden').order('nombre')
  ]);
  S.cats = k?.data || [];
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
  const hx = /^#[0-9a-f]{6}$/i.test(t.fondo || '') ? t.fondo : '#e8e7e4', n = parseInt(hx.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255, c = lum > 0.5 ? '0,0,0' : '255,255,255';
  st.setProperty('--linea', `rgba(${c},.14)`); st.setProperty('--linea-fuerte', `rgba(${c},.34)`);
  const ff = S.cfg.fondo_tienda_url;
  if (ff) st.setProperty('--fondo-img', `url("${ff.replace(/"/g, '%22')}")`); else st.removeProperty('--fondo-img');
  document.body.classList.toggle('con-fondo', !!ff);
  iniciarTemporada(S.cfg); configurarMusica();
  $('#soporte').href = enlaceWhatsApp(S.cfg.soporte_whatsapp || S.cfg.whatsapp, 'Hola, necesito ayuda con AXIZ.');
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
  pintarEstrella(); pintarCategorias(); pintarCatalogo(); pintarProximamente(); pintarCarrito();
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
  const est = false;
  const insignia = p.proximamente ? '<span class="badge soon">Próximamente</span>'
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

function pintarCategorias() {
  const usadas = new Set(S.prods.filter(p => !p.proximamente).map(p => p.categoria_id));
  const lista = S.cats.filter(c => usadas.has(c.id));
  if (S.catSel && !lista.some(c => c.id === S.catSel)) S.catSel = null;
  const el = $('#cats'); el.hidden = lista.length < 1;
  el.innerHTML = lista.length ? `<button type="button" class="chip${!S.catSel ? ' on' : ''}" data-action="cat" data-id="">Todo</button>` +
    lista.map(c => `<button type="button" class="chip${S.catSel === c.id ? ' on' : ''}" data-action="cat" data-id="${c.id}">${esc(c.nombre)}</button>`).join('') : '';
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
function descuento() {
  const pr = S.promo; if (!pr) return 0;
  const base = S.cart.reduce((s, it) => (!pr.producto_id || pr.producto_id === it.id) ? s + precioFinal(prod(it.id)) * it.qty : s, 0);
  const d = pr.tipo === 'porcentaje' ? base * Number(pr.valor) / 100 : Math.min(Number(pr.valor), base);
  return Math.round(d * 100) / 100;
}
const totalPagar = () => Math.max(0, Math.round((totalCarrito() - descuento()) * 100) / 100);
const cuentaCarrito = () => S.cart.reduce((s, it) => s + it.qty, 0);

function textoMetodo(m) {
  return [m.metodo, ...(m.lineas || []).map(l => l.label ? `${l.label}: ${l.valor}` : l.valor)].join('\n');
}

function pintarCarrito() {
  const n = cuentaCarrito(), c = $('#cuenta'), antes = c.textContent;
  c.textContent = n ? n : '';
  if (n && String(n) !== antes) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  actualizarPendiente();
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
    <div class="promo">${S.promo && descuento() > 0
      ? `<div class="promo-ok"><span>Código ${esc(S.promo.codigo)} aplicado</span><button type="button" data-action="quitar-promo">Quitar</button></div>`
      : `<label class="fp">Código promocional<span class="promo-fila"><input id="promo-in" maxlength="24" autocomplete="off"><button type="button" class="copiar" data-action="aplicar-promo">Aplicar</button></span></label>`}</div>
    ${descuento() > 0 ? `<div class="linea-desc"><span>Descuento</span><span>− ${money(descuento())}</span></div>` : ''}
    <div class="total"><span>Total a pagar</span><strong>${money(totalPagar())}</strong></div>
    ${metodos.length ? `<div class="pago-t">1. Datos de pago</div>` + metodos.map((m, i) => `
      <label class="metodo ${i === S.metodo ? 'on' : ''}">
        <input type="radio" name="metodo" value="${i}" ${i === S.metodo ? 'checked' : ''} data-action="metodo">
        <header><h4>${esc(m.metodo)}</h4>
          <button type="button" class="copiar" data-action="copiar" data-i="${i}"><span class="ico">${icons.copiar}</span>Copiar datos</button></header>
        <dl>${(m.lineas || []).map(l => `<dt>${esc(l.label)}</dt><dd>${esc(l.valor)}</dd>`).join('')}</dl>
      </label>`).join('') : ''}
    <div class="pago-t">2. ¿Cómo continúas?</div>
    <div class="conmuta" role="group" aria-label="Estado del pago">
      <button type="button" class="${S.pagado ? 'on' : ''}" data-action="pago" data-v="1">Ya realicé el pago</button>
      <button type="button" class="${!S.pagado ? 'on' : ''}" data-action="pago" data-v="0">Pagaré por WhatsApp</button></div>
    <div class="form-pago">
      ${campo('nombre', 'Tu nombre *', 'autocomplete="name" maxlength="80"')}
      ${campo('tel', 'Tu teléfono <small>(opcional)</small>', 'type="tel" inputmode="tel" autocomplete="tel" maxlength="25"')}
      ${S.pagado ? campo('ref', 'Número de referencia <small>(opcional)</small>', 'inputmode="numeric" autocomplete="off" maxlength="40"')
        + campo('monto', 'Monto pagado <small>(opcional)</small>', `placeholder="${money(totalPagar())}" maxlength="30"`)
        + campo('banco', 'Banco desde el que pagaste <small>(opcional)</small>', 'maxlength="40"') : ''}
      ${campo('entrega', 'Dirección o forma de entrega <small>(opcional)</small>', 'maxlength="160"')}
    </div>
    <p class="nota-pago">${S.pagado
      ? 'Se abrirá el WhatsApp de AXIZ con un mensaje formal informando tu pago. Adjunta allí el capture de tu comprobante.'
      : 'Se abrirá el WhatsApp de AXIZ con tu pedido listo para que coordinen el pago contigo. Recibirás un código para seguirlo.'}</p>
    <div class="pie-carrito"><button class="btn solido" style="width:100%" type="button" data-action="confirmar">
      ${S.pagado ? 'Enviar comprobante por WhatsApp' : 'Continuar por WhatsApp'} <span class="ico">${icons.enlace}</span></button>
      <p style="text-align:center;margin:.9rem 0 1.4rem"><button type="button" class="q" data-action="vaciar" style="font-size:.62rem;letter-spacing:.22em;text-transform:uppercase;color:var(--hueso-dim);text-decoration:underline;text-underline-offset:4px">Vaciar carrito</button></p></div>`;
}

const saludo = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; };

function mensajeWhatsApp(codigo) {
  const f = S.form, m = (S.cfg.datos_pago || [])[S.metodo], d = descuento();
  const lineas = S.cart.map((it, i) => {
    const p = prod(it.id);
    return `${i + 1}. ${p.nombre} | Talla ${it.talla} | Cant. ${it.qty} | ${money(precioFinal(p) * it.qty)}`;
  });
  const totales = [
    d > 0 ? `Subtotal: ${money(totalCarrito())}` : null,
    d > 0 ? `Código promocional ${S.promo.codigo}: -${money(d)}` : null,
    `Total del pedido: ${money(totalPagar())}`];
  const datos = ['DATOS DEL CLIENTE', `Nombre: ${f.nombre.trim()}`,
    f.tel.trim() ? `Teléfono: ${f.tel.trim()}` : null, f.entrega.trim() ? `Entrega: ${f.entrega.trim()}` : null];
  if (S.pagado) return [`${saludo()}, estimado equipo de AXIZ.`, '',
    'Por medio del presente les informo que he realizado el pago de mi pedido. A continuación el detalle:', '',
    'PEDIDO', ...lineas, '', ...totales,
    `Monto pagado: ${f.monto.trim() || money(totalPagar())}`,
    m ? `Método de pago: ${m.metodo}` : null,
    f.ref.trim() ? `Referencia: ${f.ref.trim()}` : null,
    f.banco.trim() ? `Banco de origen: ${f.banco.trim()}` : null, '',
    ...datos, '', `Código de seguimiento: ${codigo}`, '',
    'Adjunto el capture de mi comprobante de pago. Agradezco su confirmación. Quedo atento y muchas gracias.'
  ].filter(x => x !== null).join('\n');
  return [`${saludo()}, estimado equipo de AXIZ.`, '',
    'Estoy interesado en concretar la compra de las siguientes piezas y deseo coordinar el pago por este medio:', '',
    'PEDIDO', ...lineas, '', ...totales,
    m ? `Método de pago de preferencia: ${m.metodo}` : null, '',
    ...datos, '', `Código de seguimiento: ${codigo}`, '',
    '¿Podrían indicarme cómo proceder con el pago? Muchas gracias.'
  ].filter(x => x !== null).join('\n');
}

const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function nuevoCodigo() {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return 'AX-' + [...b].map(x => ALFA[x % ALFA.length]).join('');
}
const misCodigos = () => { try { return JSON.parse(localStorage.getItem('axiz_pedidos')) || []; } catch { return []; } };
function guardarCodigo(c) { try { localStorage.setItem('axiz_pedidos', JSON.stringify([c, ...misCodigos().filter(x => x !== c)].slice(0, 8))); } catch {} }

async function aplicarPromo() {
  const v = ($('#promo-in')?.value || '').trim().toUpperCase();
  if (!v) { aviso('Escribe tu código promocional.'); return; }
  const { data, error } = await db.rpc('validar_codigo', { p_codigo: v });
  if (error || !data) { aviso('Código no válido, vencido o agotado.'); return; }
  S.promo = data;
  if (descuento() <= 0) { S.promo = null; aviso('Este código no aplica a los productos de tu carrito.'); return; }
  pintarCarrito(); aviso('Código aplicado.');
}

async function confirmarPedido() {
  limpiarCarrito();
  if (!S.cart.length) { aviso('Tu carrito está vacío.'); pintarCarrito(); return; }
  if (!S.form.nombre.trim()) {
    aviso('Escribe tu nombre para continuar.');
    const i = document.querySelector('[data-campo="nombre"]'); i?.classList.add('mal'); i?.focus(); return;
  }
  if (S.promo) {                                   // se revalida justo antes de enviar
    const { data } = await db.rpc('validar_codigo', { p_codigo: S.promo.codigo });
    if (!data) { S.promo = null; pintarCarrito(); aviso('Tu código promocional ya no es válido. Revisa el total.'); return; }
    S.promo = data;
  }
  const f = S.form, m = (S.cfg.datos_pago || [])[S.metodo], d = descuento(), codigo = nuevoCodigo();
  const url = enlaceWhatsApp(S.cfg.whatsapp, mensajeWhatsApp(codigo));
  const fila = {
    codigo, total: totalPagar(), descuento: d, codigo_promo: d > 0 ? S.promo.codigo : '', pago_informado: S.pagado,
    items: S.cart.map(it => ({ producto_id: it.id, nombre: prod(it.id).nombre, talla: it.talla, cantidad: it.qty, precio: precioFinal(prod(it.id)) })),
    cliente_nombre: f.nombre.trim().slice(0, 80), cliente_tel: f.tel.trim().slice(0, 25),
    referencia: S.pagado ? f.ref.trim().slice(0, 40) : '', monto_pagado: S.pagado ? f.monto.trim().slice(0, 30) : '',
    metodo: m?.metodo || '', entrega: f.entrega.trim().slice(0, 160),
    nota: `${S.pagado ? 'Pago informado' : 'Pagará por WhatsApp'} | ${f.nombre.trim()} | ${f.tel.trim()}`.slice(0, 300)
  };
  let ok = false;
  try { const r = await Promise.race([db.from('pedidos_log').insert(fila), new Promise(r => setTimeout(() => r({ error: true }), 3000))]); ok = !r.error; } catch {}
  if (ok) {
    guardarCodigo(codigo); S.cart = []; S.promo = null; guardarCarrito();
    try { sessionStorage.setItem('axiz_ver_seg', codigo); } catch {}
  }
  window.location.href = url;
}

/* ------------------------------------------------------------------ */
/* Compra pendiente, sonidos y visitas                                 */
/* ------------------------------------------------------------------ */
const hayPanel = () => !!document.querySelector('.panel.on');
function actualizarPendiente() {
  const b = $('#pendiente'); if (!b) return;
  const visible = S.cart.length > 0 && !hayPanel() && !$('#bienvenida');
  b.hidden = !visible;
  if (S.cart.length) $('#pend-det').textContent = `${cuentaCarrito()} ${cuentaCarrito() === 1 ? 'pieza' : 'piezas'} · ${money(totalPagar())}`;
}
function sonar_ui(tipo) { if (S.cfg.sonidos_activos) tono(tipo); }
let ultimaAccion = Date.now(), recordatorios = 0;
['pointerdown', 'keydown', 'scroll'].forEach(e => addEventListener(e, () => { ultimaAccion = Date.now(); }, { passive: true }));
setInterval(() => {
  if (!S.cart.length || hayPanel() || $('#bienvenida') || recordatorios >= 3) return;
  if (Date.now() - ultimaAccion > 40000) {
    recordatorios++; ultimaAccion = Date.now();
    const b = $('#pendiente'); b.hidden = false; b.classList.remove('sacude'); void b.offsetWidth; b.classList.add('sacude');
    sonar_ui('recordatorio');
  }
}, 5000);

const vid = (() => { try { let v = localStorage.getItem('axiz_vid'); if (!v) { v = crypto.randomUUID(); localStorage.setItem('axiz_vid', v); } return v; } catch { return crypto.randomUUID(); } })();
function origenVisita() {
  const q = new URLSearchParams(location.search);
  let h = (q.get('utm_source') || q.get('ref') || '').toLowerCase();
  if (!h) { try { h = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch {} }
  if (!h || h === location.hostname) return 'directo';
  for (const [k, v] of [['tiktok', 'tiktok'], ['instagram', 'instagram'], ['facebook', 'facebook'], ['fb.', 'facebook'], ['whatsapp', 'whatsapp'], ['wa.me', 'whatsapp'], ['google', 'google'], ['youtube', 'youtube'], ['twitter', 'twitter'], ['t.co', 'twitter']]) if (h.includes(k)) return v;
  return h.replace(/[^a-z0-9.\-]/g, '').slice(0, 40) || 'otro';
}
function registrar(tipo) {
  try { if (Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k))) return; } catch {}   // no contar al administrador
  const k = 'axiz_ev_' + tipo;
  try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch {}
  const ua = navigator.userAgent, disp = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|android|iphone/i.test(ua) ? 'movil' : 'escritorio';
  db.from('visitas').insert({ visitante: vid.toLowerCase(), tipo, origen: origenVisita(), dispositivo: disp }).then(() => {}, () => {});
}

function agregar(id) {
  const p = prod(id), t = S.sel[id];
  if (p.proximamente) { aviso('Esta pieza estará disponible pronto.'); return false; }
  if (!t) { aviso('Selecciona una talla.'); return false; }
  const disp = Number(p.tallas?.[t] || 0);
  const it = S.cart.find(x => x.id === id && x.talla === t);
  if ((it?.qty || 0) + 1 > disp) { aviso('No hay más unidades en esa talla.'); return false; }
  it ? it.qty++ : S.cart.push({ id, talla: t, qty: 1 });
  guardarCarrito(); pintarCarrito(); aviso('Agregado al carrito.'); sonar_ui('ok'); registrar('carrito'); return true;
}

/* ------------------------------------------------------------------ */
/* Seguimiento de pedidos                                              */
/* ------------------------------------------------------------------ */
const PASOS_SEG = [
  ['enviado_whatsapp', 'Pedido recibido', 'Recibimos tu pedido y lo estamos verificando con tu pago.'],
  ['preparando', 'Preparando tu pedido', 'Estamos alistando tus prendas.'],
  ['gestion_envio', 'En gestión de envío', 'Coordinamos la entrega de tu pedido.'],
  ['en_camino', 'En camino', 'Tu pedido ya va hacia ti.'],
  ['entregado', 'Entregado', 'Tu pedido ya está en tus manos.']
];
const fechaHora = f => new Date(f).toLocaleString('es-VE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
let pollSeg;

function pintarSeg() {
  const s = S.seg, el = $('#seg-cuerpo'), mios = misCodigos();
  let res = '';
  if (s.cargando) res = '<p class="vacio" style="font-size:1.2rem">Buscando tu pedido…</p>';
  else if (s.error) res = `<p class="seg-err">${esc(s.error)}</p>`;
  else if (s.datos) {
    const d = s.datos, idx = PASOS_SEG.findIndex(p => p[0] === d.estado), cancel = d.estado === 'cancelado';
    const cuando = k => { const h = (d.historial || []).filter(x => x.estado === k).pop(); return h ? fechaHora(h.fecha) : ''; };
    res = `<div class="seg-res"><h4>${esc(d.codigo)}</h4>
      <p class="piezas">${(d.items || []).map(i => `${esc(i.nombre)} · Talla ${esc(i.talla)} · x${esc(i.cantidad)}`).join('<br>')}<br>Total ${money(d.total)}</p>
      ${cancel ? '<p class="seg-nota">Este pedido fue cancelado. Escríbenos por WhatsApp si necesitas ayuda.</p>' :
      `<ol class="pasos-seg">${PASOS_SEG.map(([k, t, sub], i) => `<li class="${i < idx ? 'hecho' : i === idx ? (idx === PASOS_SEG.length - 1 ? 'hecho' : 'actual') : ''}"><i></i><b>${t}</b><small>${sub}</small>${i <= idx && cuando(k) ? `<time>${cuando(k)}</time>` : ''}</li>`).join('')}</ol>`}
      ${d.nota ? `<p class="seg-nota">${esc(d.nota)}</p>` : ''}</div>`;
  } else res = '<p class="nota-pago">Escribe el código de seguimiento que recibiste al confirmar tu pago (empieza con AX-).</p>';
  const valor = esc(s.codigo);
  el.innerHTML = `<div class="seg-buscar"><input id="seg-in" value="${valor}" placeholder="AX-XXXXXXXX" maxlength="11" autocomplete="off">
    <button type="button" class="btn solido chico" data-action="buscar-seg" style="flex:0 0 auto">Ver</button></div>
    ${mios.length ? `<div class="seg-mis">${mios.map(c => `<button type="button" class="${c === s.codigo ? 'on' : ''}" data-action="ver-seg" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}${res}`;
}

async function buscarSeg(codigo, silencioso) {
  const c = (codigo || '').trim().toUpperCase();
  if (!/^AX-[A-Z0-9]{8}$/.test(c)) { S.seg = { codigo: c, datos: null, error: 'Revisa el código: tiene el formato AX-XXXXXXXX.', cargando: false }; pintarSeg(); return; }
  if (!silencioso) { S.seg = { codigo: c, datos: null, error: '', cargando: true }; pintarSeg(); }
  const { data, error } = await db.rpc('seguimiento', { p_codigo: c });
  S.seg = { codigo: c, datos: data || null, cargando: false, error: error ? 'No pudimos consultar ahora. Intenta de nuevo.' : (!data ? 'No encontramos un pedido con ese código.' : '') };
  if ($('#seguimiento').classList.contains('on')) { const f = document.activeElement?.id === 'seg-in'; pintarSeg(); if (f) $('#seg-in')?.focus(); }
}

function abrirSeg(codigo) {
  pintarSeg(); abrirPanel('seguimiento');
  const c = codigo || S.seg.codigo || misCodigos()[0];
  if (c) buscarSeg(c);
  clearInterval(pollSeg); pollSeg = setInterval(() => { if (S.seg.datos) buscarSeg(S.seg.codigo, true); }, 20000);
}

/* ------------------------------------------------------------------ */
/* Musica ambiental                                                    */
/* ------------------------------------------------------------------ */
let audio, fade;
const musicaApagada = () => { try { return localStorage.getItem('axiz_musica') === 'off'; } catch { return false; } };
function iconoMusica() {
  const b = $('#btn-musica'), sonando = audio && !audio.paused;
  b.innerHTML = `<span class="ico">${sonando ? icons.sonido : icons.silencio}</span>`; b.classList.toggle('on', !!sonando);
  b.setAttribute('aria-label', sonando ? 'Silenciar música' : 'Activar música');
}
function volumenObjetivo() { return Math.min(1, Math.max(0, Number(S.cfg.musica_volumen) || .25)); }
function sonar() {
  if (!audio) return; clearInterval(fade); audio.volume = 0;
  audio.play().then(() => {
    const meta = volumenObjetivo(); fade = setInterval(() => { audio.volume = Math.min(meta, audio.volume + meta / 25); if (audio.volume >= meta) clearInterval(fade); }, 100);
    iconoMusica();
  }).catch(() => iconoMusica());
}
function configurarMusica() {
  const btn = $('#btn-musica'), url = S.cfg.musica_url;
  if (!url || !S.cfg.musica_activa) { clearInterval(fade); audio?.pause(); btn.hidden = true; return; }
  btn.hidden = false;
  if (!audio) { audio = new Audio(); audio.loop = true; audio.preload = 'none'; }
  if (audio.getAttribute('src') !== url) { const sonaba = !audio.paused; audio.src = url; if (sonaba) sonar(); }
  if (!audio.paused) audio.volume = volumenObjetivo();
  iconoMusica();
}
function arrancarMusica() { if (audio && audio.paused && !musicaApagada()) sonar(); }
document.addEventListener('pointerdown', ev => { if (!ev.target.closest?.('#btn-musica')) arrancarMusica(); });

/* ------------------------------------------------------------------ */
/* Paneles y eventos                                                   */
/* ------------------------------------------------------------------ */
function abrirPanel(id) {
  cerrarPaneles(); $('#' + id).classList.add('on'); $('#' + id).setAttribute('aria-hidden', 'false');
  $('#velo').classList.add('on'); document.body.classList.add('bloqueado'); actualizarPendiente();
}
function cerrarPaneles() {
  clearInterval(pollSeg);
  document.querySelectorAll('.panel').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-hidden', 'true'); });
  $('#velo').classList.remove('on'); document.body.classList.remove('bloqueado'); actualizarPendiente();
}
function cerrar() { S.fichaId = null; cerrarPaneles(); }

const acciones = {
  'abrir-carrito': () => { pintarCarrito(); abrirPanel('carrito'); registrar('checkout'); },
  cerrar,
  abrir: d => { S.fichaId = d.id; pintarFicha(); abrirPanel('ficha'); },
  cat: d => { S.catSel = d.id || null; pintarCategorias(); pintarCatalogo(); revelar(); },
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
  pago: d => { S.pagado = d.v === '1'; pintarCarrito(); },
  'aplicar-promo': aplicarPromo,
  'quitar-promo': () => { S.promo = null; pintarCarrito(); },
  'abrir-seg': () => abrirSeg(),
  'buscar-seg': () => buscarSeg($('#seg-in')?.value),
  'ver-seg': d => buscarSeg(d.c),
  musica: () => {
    if (!audio) return;
    if (audio.paused) { try { localStorage.setItem('axiz_musica', 'on'); } catch {} sonar(); }
    else { clearInterval(fade); audio.pause(); try { localStorage.setItem('axiz_musica', 'off'); } catch {} iconoMusica(); }
  },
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
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') cerrar();
  if (ev.key === 'Enter' && ev.target.id === 'seg-in') buscarSeg(ev.target.value);
  if (ev.key === 'Enter' && ev.target.id === 'promo-in') aplicarPromo();
});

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
    arrancarMusica(); b.classList.add('salir'); document.body.classList.remove('bloqueado');
    window.scrollTo(0, 0); setTimeout(() => { b.remove(); actualizarPendiente(); }, 1400);
  };
  $('#b-entrar').addEventListener('click', entrar);
  b.addEventListener('wheel', entrar, { passive: true });
  b.addEventListener('touchmove', entrar, { passive: true });
  document.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') entrar(); }, { once: true });
  setTimeout(entrar, 9000);
}

/* ------------------------------------------------------------------ */
pintarIconos();
registrar('visita');
iniciarBienvenida();
await cargar();

// Al volver de WhatsApp tras pagar, se muestra el seguimiento del pedido recien creado.
function mostrarSegPendiente() {
  let c = null; try { c = sessionStorage.getItem('axiz_ver_seg'); sessionStorage.removeItem('axiz_ver_seg'); } catch {}
  if (c) { $('#bienvenida')?.remove(); document.body.classList.remove('bloqueado'); abrirSeg(c); }
}
mostrarSegPendiente();
addEventListener('pageshow', ev => { if (ev.persisted) mostrarSegPendiente(); });

// Tiempo real: cualquier cambio desde el panel se refleja sin recargar.
let t;
const refrescar = () => { clearTimeout(t); t = setTimeout(cargar, 350); };
db.channel('axiz-tienda')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, refrescar)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'producto_imagenes' }, refrescar)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion_tienda' }, refrescar)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'categorias' }, refrescar)
  .subscribe();
