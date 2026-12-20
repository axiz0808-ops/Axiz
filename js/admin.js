import { db, CONFIG, esc, money, stockTotal, estadoStock, icons, aviso } from './nucleo.js';
import { TEMPORADAS, temporadaAuto } from './temporadas.js';

const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const A = { tab: 'resumen', prods: [], cfg: null, pedidos: [], E: null, nuevos: 0, filtro: 'todos', busca: '', promos: [] };

/* ===================== Acceso ===================== */
function pantallaLogin(msg = '') {
  app.innerHTML = `<div class="login"><form id="f-login" autocomplete="on">
    <h1 class="serif">AXIZ</h1><p class="s">Gestión privada</p>
    <label class="c">Correo<input type="email" id="l-mail" required autocomplete="username"></label>
    <label class="c">Contraseña<input type="password" id="l-pass" required autocomplete="current-password"></label>
    <div class="err" id="l-err">${esc(msg)}</div>
    <button class="btn solido" style="width:100%" type="submit">Entrar</button>
    <p style="margin-top:1.4rem;text-align:center"><a href="index.html" style="font-size:.64rem;letter-spacing:.26em;text-transform:uppercase;color:var(--hueso-dim)">Volver a la tienda</a></p>
  </form></div>`;
  $('#f-login').addEventListener('submit', async e => {
    e.preventDefault();
    $('#l-err').textContent = '';
    const { error } = await db.auth.signInWithPassword({ email: $('#l-mail').value.trim(), password: $('#l-pass').value });
    if (error) { $('#l-err').textContent = 'Credenciales incorrectas.'; return; }
    await verificar();
  });
}

async function verificar() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return pantallaLogin();
  const { data, error } = await db.rpc('es_admin');
  if (error || data !== true) {             // sesion valida pero sin permiso: fuera
    await db.auth.signOut();
    location.replace('index.html');
    return;
  }
  await iniciarPanel();
}

/* ===================== Panel ===================== */
const GRUPOS = [['Inicio', [['resumen', 'Resumen']]], ['Ventas', [['pedidos', 'Pedidos'], ['promos', 'Promociones']]],
  ['Catálogo', [['productos', 'Productos'], ['categorias', 'Categorías'], ['apariencia', 'Apariencia']]], ['Marca', [['diseno', 'Diseño y bienvenida'], ['ambiente', 'Audio y temporadas']]],
  ['Ajustes', [['pagos', 'Pagos y soporte']]]];
async function iniciarPanel() {
  app.innerHTML = `<div class="adm-top"><div><a class="marca" href="index.html" title="Ver tienda">AXIZ</a><small>Gestión</small></div>
    <div style="display:flex;gap:1rem;align-items:center">
      <a href="index.html" target="_blank" rel="noopener" style="font-size:.64rem;letter-spacing:.26em;text-transform:uppercase;color:var(--hueso-dim)">Ver tienda</a>
      <button class="btn borde chico" id="salir" type="button">Salir</button></div></div>
    <div class="tabs" id="tabs">
      ${GRUPOS.map(([g, ts]) => `<div class="grupo"><small>${g}</small><div>${ts.map(([k, t]) => `<button type="button" data-t="${k}">${t}${k === 'pedidos' ? '<span id="badge-ped" class="tag" hidden></span>' : ''}</button>`).join('')}</div></div>`).join('')}</div>
    <div class="adm-main" id="vista"></div><div id="modal-sitio"></div>`;
  $('#salir').onclick = async () => { await db.auth.signOut(); location.reload(); };
  $('#tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { A.tab = b.dataset.t; if (A.tab === 'pedidos') { A.nuevos = 0; badge(); } render(); } };
  await recargar();
  escucharPedidos();
}

async function recargar() {
  const [p, c, k] = await Promise.all([
    db.from('productos').select('*, producto_imagenes(*)').order('orden').order('creado_en', { ascending: false }),
    db.from('configuracion_tienda').select('*').eq('id', 1).maybeSingle(),
    db.from('categorias').select('*').order('orden').order('nombre')
  ]);
  A.cats = k.data || [];
  if (p.error) { aviso('Error al leer productos: ' + p.error.message); return; }
  A.prods = p.data.map(x => ({ ...x, imgs: (x.producto_imagenes || []).sort((a, b) => a.orden - b.orden) }));
  A.cfg = c.data;
  render();
}

function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === A.tab));
  ({ resumen: vResumen, categorias: vCategorias, productos: vProductos, apariencia: vApariencia, diseno: vDiseno, ambiente: vAmbiente, promos: vPromos, pagos: vPagos, pedidos: vPedidos })[A.tab]();
}

/* ===================== Resumen ===================== */
async function vResumen() {
  $('#vista').innerHTML = '<h2 class="serif">Resumen</h2><p class="ayuda">Cómo va tu tienda: visitas, origen del tráfico y pedidos.</p><div id="res-c">Cargando…</div>';
  const [rv, ped] = await Promise.all([db.rpc('resumen_visitas', { p_dias: 14 }), db.from('pedidos_log').select('estado,total,creado_en')]);
  if (rv.error) { $('#res-c').innerHTML = `<p class="err">No se pudo leer el contador de visitas: ${esc(rv.error.message)}</p>`; return; }
  const v = rv.data, pe = ped.data || [];
  const nuevos = pe.filter(x => x.estado === 'enviado_whatsapp').length;
  const vendido = pe.filter(x => !['cancelado', 'enviado_whatsapp'].includes(x.estado)).reduce((s, x) => s + Number(x.total), 0);
  const kpi = (n, t, s = '') => `<div class="kpi"><b>${n}</b><span>${t}</span>${s ? `<small>${s}</small>` : ''}</div>`;
  const max = Math.max(1, ...v.dias.map(d => d.visitas)), W = 700, H = 170, bw = W / v.dias.length;
  const barras = v.dias.map((d, i) => { const h = Math.round((d.visitas / max) * (H - 30)); return `<g><title>${d.dia}: ${d.visitas} visitas (${d.unicos} personas)</title><rect x="${i * bw + 6}" y="${H - 18 - h}" width="${bw - 12}" height="${Math.max(h, 2)}" fill="currentColor" opacity="${d.dia === v.dias.at(-1).dia ? 1 : .55}"/><text x="${i * bw + bw / 2}" y="${H - 3}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".6">${d.dia.slice(8)}</text></g>`; }).join('');
  const lista = (arr, k) => arr.length ? arr.map(o => `<div class="fila-g"><span>${esc(o[k])}</span><div><i style="width:${Math.round(o.n / Math.max(...arr.map(x => x.n)) * 100)}%"></i></div><b>${o.n}</b></div>`).join('') : '<p style="color:var(--hueso-dim);font-size:.85rem">Aún sin datos.</p>';
  const e = v.embudo, pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  $('#res-c').innerHTML = `<div class="kpis">
      ${kpi(v.hoy_unicos, 'Personas hoy', `${v.hoy} visitas`)}${kpi(v.total_unicos, 'Personas en total', `${v.total} visitas`)}
      ${kpi(nuevos, 'Pedidos por atender', '<a href="#" data-ir="pedidos" style="text-decoration:underline">Ver pedidos</a>')}${kpi(money(vendido), 'Vendido y en gestión', `${pe.length} pedidos en total`)}</div>
    <div class="caja"><h3>Visitas de los últimos 14 días</h3><svg viewBox="0 0 ${W} ${H}" style="width:100%;color:var(--hueso)" role="img" aria-label="Visitas por día">${barras}</svg></div>
    <div class="cols-3">
      <div class="caja"><h3>De dónde llegan</h3>${lista(v.origenes, 'origen')}</div>
      <div class="caja"><h3>Dispositivos</h3>${lista(v.dispositivos, 'dispositivo')}</div>
      <div class="caja"><h3>Del interés a la compra</h3>
        <div class="fila-g"><span>Visitaron</span><div><i style="width:100%"></i></div><b>${e.visitantes}</b></div>
        <div class="fila-g"><span>Agregaron al carrito</span><div><i style="width:${e.visitantes ? Math.round(e.carrito / e.visitantes * 100) : 0}%"></i></div><b>${e.carrito}</b></div>
        <div class="fila-g"><span>Abrieron el pago</span><div><i style="width:${e.visitantes ? Math.round(e.checkout / e.visitantes * 100) : 0}%"></i></div><b>${e.checkout}</b></div>
        <div class="fila-g"><span>Hicieron pedido</span><div><i style="width:${e.visitantes ? Math.round(e.pedidos / e.visitantes * 100) : 0}%"></i></div><b>${e.pedidos}</b></div>
        <small style="color:var(--hueso-dim)">Conversión: ${pc(e.pedidos, e.visitantes)} de las personas que visitaron (14 días).</small></div></div>
    <p class="ayuda" style="margin-top:1.4rem">El contador no guarda datos personales y no cuenta tus propias visitas cuando tienes la sesión del panel abierta en ese navegador. El origen se detecta por el enlace desde donde llega la persona (TikTok, Instagram, WhatsApp...). Tip: agrega <b>?utm_source=tiktok</b> al enlace que pongas en cada red para medirla con exactitud.</p>`;
  $('#res-c').onclick = e => { const a = e.target.closest('[data-ir]'); if (a) { e.preventDefault(); A.tab = a.dataset.ir; render(); } };
}

/* ===================== Categorías ===================== */
function vCategorias() {
  const cats = A.cats || [], cuenta = id => A.prods.filter(p => p.categoria_id === id).length;
  $('#vista').innerHTML = `<h2 class="serif">Categorías</h2>
    <p class="ayuda">Agrupan tus productos en la tienda (por ejemplo: Relojes, Pantalones). El cliente toca una categoría y ve solo esas piezas. Una categoría sin productos no se muestra. Asigna la categoría dentro de cada producto.</p>
    <form id="f-cat" class="fila-cat"><input id="c-nombre" maxlength="40" placeholder="Nombre de la nueva categoría" required><button class="btn solido" type="submit">Agregar</button></form>
    <div class="err" id="c-err"></div>
    ${cats.length ? `<div class="caja">${cats.map(c => `<div class="cat-fila" data-id="${c.id}">
      <input class="c-nom" value="${esc(c.nombre)}" maxlength="40" aria-label="Nombre">
      <input class="c-ord" type="number" step="1" value="${c.orden}" aria-label="Orden" title="Orden (menor = primero)">
      <label class="check" style="margin:0"><input type="checkbox" class="c-act" ${c.activa ? 'checked' : ''}> Visible</label>
      <small>${cuenta(c.id)} producto(s)</small>
      <button type="button" class="btn borde chico" data-a="guardar">Guardar</button>
      <button type="button" class="btn borde chico" data-a="borrar">Eliminar</button></div>`).join('')}</div>` : '<p class="ayuda">Aún no hay categorías. Crea la primera arriba.</p>'}`;
  $('#f-cat').onsubmit = async e => {
    e.preventDefault();
    const nombre = $('#c-nombre').value.trim(); if (!nombre) return;
    const { error } = await db.from('categorias').insert({ nombre, orden: (A.cats || []).length });
    if (error) { $('#c-err').textContent = error.code === '23505' ? 'Ya existe una categoría con ese nombre.' : error.message; return; }
    aviso('Categoría creada.'); await recargar();
  };
  $('#vista').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const fila = b.closest('.cat-fila'), id = fila.dataset.id;
    if (b.dataset.a === 'guardar') {
      const { error } = await db.from('categorias').update({ nombre: fila.querySelector('.c-nom').value.trim(), orden: Number(fila.querySelector('.c-ord').value) || 0, activa: fila.querySelector('.c-act').checked }).eq('id', id);
      if (error) { aviso(error.message); return; } aviso('Guardado.'); await recargar();
    } else if (b.dataset.a === 'borrar') {
      if (!confirm('¿Eliminar esta categoría? Los productos quedan sin categoría.')) return;
      const { error } = await db.from('categorias').delete().eq('id', id);
      if (error) { aviso(error.message); return; } aviso('Categoría eliminada.'); await recargar();
    }
  };
}

/* ===================== Productos ===================== */
function vProductos() {
  const est = A.cfg?.producto_estrella_id;
  $('#vista').innerHTML = `<div class="barra"><div><h2 class="serif">Productos</h2>
    <p class="ayuda" style="margin:0">Crea, edita o pausa prendas. El producto estrella aparece al inicio de la tienda.</p></div>
    <button class="btn solido chico" id="nuevo" type="button">Nuevo producto</button></div>
    <table class="resp"><thead><tr><th></th><th>Producto</th><th>Precio</th><th>Inventario</th><th>Estado</th><th></th></tr></thead><tbody>
    ${A.prods.map(p => `<tr>
      <td>${p.imgs[0] ? `<img src="${esc(p.imgs[0].url)}" alt="">` : ''}</td>
      <td><strong>${esc(p.nombre)}</strong>${p.id === est ? '<span class="tag">Estrella</span>' : ''}</td>
      <td>${money(p.precio)}${p.precio_oferta != null ? ` <span class="tag">${money(p.precio_oferta)}</span>` : ''}</td>
      <td>${stockTotal(p)} u. · ${estadoStock(p).texto}</td>
      <td>${p.proximamente ? 'Próximamente' : p.activo ? 'Activo' : 'Pausado'}</td>
      <td><div class="row-acc" data-id="${p.id}">
        <button data-a="editar" type="button">Editar</button>
        <button data-a="pausar" type="button">${p.activo ? 'Pausar' : 'Activar'}</button>
        <button data-a="prox" type="button">${p.proximamente ? 'Lanzar a la venta' : 'Próximamente'}</button>
        <button data-a="estrella" type="button">${p.id === est ? 'Quitar estrella' : 'Hacer estrella'}</button>
        <button data-a="borrar" class="pel" type="button">Eliminar</button></div></td></tr>`).join('')
      || '<tr><td colspan="6" style="color:var(--hueso-dim)">Aún no hay productos.</td></tr>'}
    </tbody></table>`;
  $('#nuevo').onclick = () => abrirEditor(null);
  $('#vista tbody').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.closest('[data-id]').dataset.id, p = A.prods.find(x => x.id === id);
    if (b.dataset.a === 'editar') abrirEditor(p);
    if (b.dataset.a === 'pausar') { const { error } = await db.from('productos').update({ activo: !p.activo }).eq('id', id); fin(error, p.activo ? 'Producto pausado.' : 'Producto activado.'); }
    if (b.dataset.a === 'prox') { const { error } = await db.from('productos').update({ proximamente: !p.proximamente }).eq('id', id); fin(error, p.proximamente ? 'Producto a la venta.' : 'Marcado como próximamente.'); }
    if (b.dataset.a === 'estrella') { const nuevo = id === est ? null : id; const { error } = await db.from('configuracion_tienda').update({ producto_estrella_id: nuevo }).eq('id', 1); fin(error, nuevo ? 'Producto estrella actualizado.' : 'Sin producto estrella.'); }
    if (b.dataset.a === 'borrar') {
      if (!confirm(`¿Eliminar "${p.nombre}" y sus fotos de forma permanente?`)) return;
      if (p.imgs.length) await db.storage.from(CONFIG.BUCKET).remove(p.imgs.map(i => i.ruta));
      const { error } = await db.from('productos').delete().eq('id', id); fin(error, 'Producto eliminado.');
    }
  };
}
async function fin(error, ok) { if (error) aviso('Error: ' + error.message); else { aviso(ok); await recargar(); } }

/* ----- Editor ----- */
function abrirEditor(p) {
  A.E = {
    id: p?.id || crypto.randomUUID(), nuevo: !p,
    imgs: (p?.imgs || []).map(i => ({ id: i.id, url: i.url, ruta: i.ruta, etiqueta: i.etiqueta })),
    quitadas: [],
    tallas: Object.entries(p?.tallas || {}).map(([t, c]) => [t, c])
  };
  if (!p) A.E.tallas = [['S', 0], ['M', 0], ['L', 0], ['XL', 0]];
  const v = p || { nombre: '', descripcion: '', detalle_tecnico: '', precio: '', precio_oferta: '', etiqueta_oferta: '', activo: true, orden: 0 };
  $('#modal-sitio').innerHTML = `<div id="velo" class="on" style="z-index:90"></div>
    <aside class="panel on" style="width:min(860px,100%);z-index:100"><div class="panel-head"><h3 class="serif">${p ? 'Editar producto' : 'Nuevo producto'}</h3>
    <button type="button" id="ed-x" aria-label="Cerrar">${icons.cerrar}</button></div>
    <form class="panel-cuerpo" id="f-prod"><div class="form-g">
      <label class="c full">Nombre<input id="p-nombre" required maxlength="120" value="${esc(v.nombre)}"></label>
      <label class="c full">Historia / descripción<textarea id="p-desc">${esc(v.descripcion)}</textarea></label>
      <label class="c full">Descripción técnica (tela, corte, cuidados)<textarea id="p-tec">${esc(v.detalle_tecnico)}</textarea></label>
      <label class="c">Precio normal (USD)<input id="p-precio" type="number" step="0.01" min="0" required value="${esc(v.precio)}"></label>
      <label class="c">Precio de oferta (vacío = sin oferta)<input id="p-oferta" type="number" step="0.01" min="0" value="${esc(v.precio_oferta ?? '')}"></label>
      <label class="c">Categoría<select id="p-cat"><option value="">Sin categoría</option>${(A.cats || []).map(c => `<option value="${c.id}" ${v.categoria_id === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
      <label class="c">Etiqueta de oferta<input id="p-etq" maxlength="30" placeholder="Ej. Edición limitada" value="${esc(v.etiqueta_oferta)}"></label>
      <label class="c">Orden en el catálogo<input id="p-orden" type="number" step="1" value="${esc(v.orden)}"></label>
      <div class="full"><div class="tallas-t" style="margin-top:0">Tallas e inventario exacto</div><div id="tallas-ed"></div>
        <button type="button" class="btn borde chico" id="add-talla">Agregar talla</button></div>
      <div class="full" style="margin-top:1.8rem"><div class="tallas-t" style="margin-top:0">Fotografías (frente, espalda, detalle)</div>
        <div id="imgs-ed"></div>
        <label class="btn borde chico" style="cursor:pointer;margin-top:.4rem">Subir fotos<input type="file" id="p-files" accept="image/jpeg,image/png,image/webp,image/avif" multiple style="display:none"></label></div>
      <label class="check full"><input type="checkbox" id="p-activo" ${v.activo ? 'checked' : ''}> Visible en la tienda</label>
      <label class="check full"><input type="checkbox" id="p-estrella" ${A.cfg?.producto_estrella_id === A.E.id ? 'checked' : ''}> Producto estrella: aparece grande arriba, como lo más vendido</label>
      <label class="check full"><input type="checkbox" id="p-prox" ${v.proximamente ? 'checked' : ''}> Próximamente: se muestra, pero todavía no se puede comprar</label>
    </div><div class="err" id="ed-err"></div>
    <button class="btn solido" style="width:100%" type="submit" id="ed-guardar">Guardar producto</button></form></aside>`;
  pintarTallasEd(); pintarImgsEd();
  $('#ed-x').onclick = cerrarEditor; $('#modal-sitio #velo').onclick = cerrarEditor;
  $('#add-talla').onclick = () => { leerTallasEd(); A.E.tallas.push(['', 0]); pintarTallasEd(); };
  $('#p-files').onchange = e => {
    for (const f of e.target.files) A.E.imgs.push({ file: f, url: URL.createObjectURL(f), etiqueta: A.E.imgs.length === 0 ? 'frente' : A.E.imgs.length === 1 ? 'espalda' : 'detalle' });
    e.target.value = ''; pintarImgsEd();
  };
  $('#f-prod').onsubmit = guardarProducto;
}
function cerrarEditor() { $('#modal-sitio').innerHTML = ''; A.E = null; }

function pintarTallasEd() {
  $('#tallas-ed').innerHTML = A.E.tallas.map(([t, c], i) => `<div class="t-fila">
    <label class="c" style="margin:0">Talla<input class="t-n" value="${esc(t)}" maxlength="10"></label>
    <label class="c" style="margin:0">Cantidad<input class="t-c" type="number" min="0" step="1" value="${esc(c)}"></label>
    <button type="button" class="btn borde chico" data-q="${i}" aria-label="Quitar talla">Quitar</button></div>`).join('');
  $('#tallas-ed').onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; leerTallasEd(); A.E.tallas.splice(Number(b.dataset.q), 1); pintarTallasEd(); };
}
function leerTallasEd() {
  A.E.tallas = [...document.querySelectorAll('#tallas-ed .t-fila')].map(r => [r.querySelector('.t-n').value, r.querySelector('.t-c').value]);
}
function pintarImgsEd() {
  const E = A.E;
  $('#imgs-ed').innerHTML = E.imgs.map((m, i) => `<div class="img-fila" data-i="${i}">
    <img src="${esc(m.url)}" alt="">
    <label class="c" style="margin:0">Vista<select class="i-etq">${['frente', 'espalda', 'detalle', 'tela', 'otra'].map(o => `<option ${m.etiqueta === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
    <div class="ctrl"><button type="button" data-m="-1" aria-label="Subir">${icons.izq}</button><button type="button" data-m="1" aria-label="Bajar">${icons.der}</button><button type="button" data-m="x" aria-label="Quitar">${icons.cerrar}</button></div></div>`).join('')
    || '<p style="color:var(--hueso-dim);font-size:.85rem;margin-bottom:.6rem">Sin fotos todavía. La primera es la portada.</p>';
  $('#imgs-ed').onchange = e => { if (e.target.classList.contains('i-etq')) E.imgs[Number(e.target.closest('[data-i]').dataset.i)].etiqueta = e.target.value; };
  $('#imgs-ed').onclick = e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const i = Number(b.closest('[data-i]').dataset.i);
    if (b.dataset.m === 'x') { const [r] = E.imgs.splice(i, 1); if (r.id) E.quitadas.push(r); }
    else { const j = i + Number(b.dataset.m); if (j >= 0 && j < E.imgs.length) [E.imgs[i], E.imgs[j]] = [E.imgs[j], E.imgs[i]]; }
    pintarImgsEd();
  };
}

async function comprimir(file) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.88));
    return blob && blob.size < file.size ? { blob, ext: 'webp', type: 'image/webp' } : null;
  } catch { return null; }
}

async function guardarProducto(e) {
  e.preventDefault();
  const E = A.E, err = $('#ed-err'), btn = $('#ed-guardar'); err.textContent = '';
  leerTallasEd();
  const tallas = {}; for (const [t, c] of E.tallas) { const n = t.trim().toUpperCase(); if (n) tallas[n] = Math.max(0, parseInt(c, 10) || 0); }
  const precio = parseFloat($('#p-precio').value);
  const oferta = $('#p-oferta').value === '' ? null : parseFloat($('#p-oferta').value);
  if (oferta != null && oferta >= precio) { err.textContent = 'El precio de oferta debe ser menor al precio normal.'; return; }
  btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    const fila = { id: E.id, nombre: $('#p-nombre').value.trim(), descripcion: $('#p-desc').value, detalle_tecnico: $('#p-tec').value,
      precio, precio_oferta: oferta, etiqueta_oferta: $('#p-etq').value.trim(), tallas, activo: $('#p-activo').checked, proximamente: $('#p-prox').checked, categoria_id: $('#p-cat').value || null,
      orden: parseInt($('#p-orden').value, 10) || 0 };
    let r = await db.from('productos').upsert(fila); if (r.error) throw r.error;
    const quiereEst = $('#p-estrella').checked, eraEst = A.cfg?.producto_estrella_id === E.id;
    if (quiereEst !== eraEst) { r = await db.from('configuracion_tienda').update({ producto_estrella_id: quiereEst ? E.id : null }).eq('id', 1); if (r.error) throw r.error; }

    if (E.quitadas.length) {
      await db.storage.from(CONFIG.BUCKET).remove(E.quitadas.map(i => i.ruta));
      r = await db.from('producto_imagenes').delete().in('id', E.quitadas.map(i => i.id)); if (r.error) throw r.error;
    }
    for (let i = 0; i < E.imgs.length; i++) {
      const m = E.imgs[i];
      if (m.id) { r = await db.from('producto_imagenes').update({ orden: i, etiqueta: m.etiqueta }).eq('id', m.id); if (r.error) throw r.error; continue; }
      const z = await comprimir(m.file);
      const ext = z?.ext || (m.file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const ruta = `${E.id}/${crypto.randomUUID()}.${ext}`;
      const up = await db.storage.from(CONFIG.BUCKET).upload(ruta, z?.blob || m.file, { cacheControl: '31536000', contentType: z?.type || m.file.type });
      if (up.error) throw up.error;
      const { data: { publicUrl } } = db.storage.from(CONFIG.BUCKET).getPublicUrl(ruta);
      r = await db.from('producto_imagenes').insert({ producto_id: E.id, url: publicUrl, ruta, etiqueta: m.etiqueta, orden: i }); if (r.error) throw r.error;
    }
    cerrarEditor(); aviso('Producto guardado.'); await recargar();
  } catch (x) {
    err.textContent = 'No se pudo guardar: ' + (x.message || x); btn.disabled = false; btn.textContent = 'Guardar producto';
  }
}

/* ===================== Apariencia ===================== */
function vApariencia() {
  const c = A.cfg || {};
  const op = (name, val, t, d) => `<label class="${c[name] === val ? 'on' : ''}"><input type="radio" name="${name}" value="${val}" ${c[name] === val ? 'checked' : ''}>${t}<small>${d}</small></label>`;
  $('#vista').innerHTML = `<h2 class="serif">Apariencia del catálogo</h2><p class="ayuda">Los cambios se guardan al instante y se reflejan en la tienda en tiempo real.</p>
    <div class="tallas-t">Visualización</div><div class="opc" id="o-vista">${op('vista', 'cuadricula', 'Cuadrícula editorial', 'Piezas en rejilla con ritmo asimétrico.')}${op('vista', 'carrusel', 'Carrusel horizontal', 'Deslizable, una fila continua.')}</div>
    <div class="tallas-t">Tamaño de tarjeta</div><div class="opc" id="o-tam">${op('tarjeta_tamano', 'pequena', 'Pequeña', 'Más piezas visibles.')}${op('tarjeta_tamano', 'mediana', 'Mediana', 'Equilibrada.')}${op('tarjeta_tamano', 'grande', 'Grande', 'Protagonismo de la foto.')}</div>
    <div class="tallas-t">Formato de foto</div><div class="opc" id="o-fmt">${op('tarjeta_formato', 'vertical', 'Vertical', 'Proporción 4:5.')}${op('tarjeta_formato', 'cuadrado', 'Cuadrado', 'Proporción 1:1.')}${op('tarjeta_formato', 'horizontal', 'Horizontal', 'Proporción 5:4.')}</div>`;
  $('#vista').onchange = async e => {
    if (e.target.type !== 'radio') return;
    const { error } = await db.from('configuracion_tienda').update({ [e.target.name]: e.target.value }).eq('id', 1);
    if (error) return aviso('Error: ' + error.message);
    A.cfg[e.target.name] = e.target.value; aviso('Apariencia guardada.'); vApariencia();
  };
}


/* ===================== Diseño y bienvenida ===================== */
const TEMA_BASE = { fondo: '#000000', bfondo: '#000000', fondo2: '#0e0e0e', productos: '#1b1b1b', texto: '#ffffff', titulos: '#ffffff', acento: '#808080' };
const COLORES = [['fondo', 'Fondo de la página'], ['bfondo', 'Fondo de la bienvenida'], ['fondo2', 'Fondo de secciones y paneles'],
  ['productos', 'Fondo de los productos'], ['texto', 'Color de las letras'], ['titulos', 'Títulos y AXIZ'], ['acento', 'Detalles y líneas']];
const rutaDe = u => (u.split('/object/public/' + CONFIG.BUCKET + '/')[1] || '');

async function subirFondo(f, prefijo) {
  const z = await comprimir(f), ext = z?.ext || (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ruta = `_tema/${prefijo}-${crypto.randomUUID()}.${ext}`;
  const up = await db.storage.from(CONFIG.BUCKET).upload(ruta, z?.blob || f, { cacheControl: '31536000', contentType: z?.type || f.type });
  if (up.error) throw up.error;
  return db.storage.from(CONFIG.BUCKET).getPublicUrl(ruta).data.publicUrl;
}

function vDiseno() {
  const c = A.cfg || {}, t = { ...TEMA_BASE, ...(c.tema || {}) };
  const foto = (id, titulo, url) => `<label class="c">${titulo}<div style="display:flex;gap:1rem;align-items:center;margin-top:.5rem;flex-wrap:wrap">
      ${url ? `<img src="${esc(url)}" alt="" style="width:90px;height:60px;object-fit:cover">` : '<span style="color:var(--hueso-dim);text-transform:none;letter-spacing:0">Sin foto</span>'}
      <input type="file" id="${id}" accept="image/jpeg,image/png,image/webp" style="margin:0;flex:1 1 200px">
      ${url ? `<button type="button" class="btn borde chico" data-quitar="${id}">Quitar</button>` : ''}</div></label>`;
  $('#vista').innerHTML = `<h2 class="serif">Diseño y bienvenida</h2>
    <p class="ayuda">Cambia los textos de la pantalla de entrada, los colores de toda la tienda y pon fotos de fondo. Se ve en la tienda al instante.</p>
    <form id="f-diseno" style="max-width:700px">
      <div class="tallas-t" style="margin-top:0">Pantalla de bienvenida</div>
      <label class="c">Mensaje principal<input id="d-titulo" maxlength="80" value="${esc(c.bienvenida_titulo)}"></label>
      <label class="c">Frase secundaria (opcional)<input id="d-sub" maxlength="120" value="${esc(c.bienvenida_subtitulo)}"></label>
      <label class="c">Texto del botón<input id="d-boton" maxlength="30" value="${esc(c.bienvenida_boton)}"></label>
      ${foto('d-foto-b', 'Foto de fondo de la bienvenida', c.bienvenida_fondo_url)}
      <div class="tallas-t">Fondo de la tienda</div>
      ${foto('d-foto-t', 'Foto de fondo para toda la tienda (se oscurece sola para que se lea)', c.fondo_tienda_url)}
      <div class="tallas-t">Colores</div>
      <div class="form-g">${COLORES.map(([k, n]) => `<label class="c">${n}<input type="color" id="t-${k}" value="${esc(t[k])}" style="height:48px;padding:.2rem"></label>`).join('')}</div>
      <button type="button" class="btn borde chico" id="d-reset" style="margin-bottom:1.4rem">Restaurar paleta original (negro, gris, blanco)</button>
      <div class="err" id="d-err"></div>
      <button class="btn solido" type="submit" style="width:100%">Guardar diseño</button></form>`;
  $('#d-reset').onclick = () => Object.entries(TEMA_BASE).forEach(([k, v]) => { $('#t-' + k).value = v; });
  $('#f-diseno').addEventListener('click', async e => {
    const b = e.target.closest('[data-quitar]'); if (!b) return;
    const col = b.dataset.quitar === 'd-foto-b' ? 'bienvenida_fondo_url' : 'fondo_tienda_url';
    const r = rutaDe(c[col] || ''); if (r) await db.storage.from(CONFIG.BUCKET).remove([r]);
    const { error } = await db.from('configuracion_tienda').update({ [col]: '' }).eq('id', 1); fin(error, 'Foto quitada.');
  });
  $('#f-diseno').onsubmit = async e => {
    e.preventDefault(); $('#d-err').textContent = '';
    try {
      const cambios = { bienvenida_titulo: $('#d-titulo').value.trim() || 'Bienvenido, querido cliente.',
        bienvenida_subtitulo: $('#d-sub').value.trim(), bienvenida_boton: $('#d-boton').value.trim() || 'Ver colección',
        tema: Object.fromEntries(Object.keys(TEMA_BASE).map(k => [k, $('#t-' + k).value])) };
      for (const [id, col, pre] of [['d-foto-b', 'bienvenida_fondo_url', 'bienvenida'], ['d-foto-t', 'fondo_tienda_url', 'tienda']]) {
        const f = $('#' + id).files[0]; if (!f) continue;
        cambios[col] = await subirFondo(f, pre);
        const viejo = rutaDe(c[col] || ''); if (viejo) await db.storage.from(CONFIG.BUCKET).remove([viejo]);
      }
      const { error } = await db.from('configuracion_tienda').update(cambios).eq('id', 1);
      if (error) throw error;
      aviso('Diseño guardado.'); await recargar();
    } catch (x) { $('#d-err').textContent = 'No se pudo guardar: ' + (x.message || x); }
  };
}

/* ===================== Pagos y WhatsApp ===================== */
const pagoATexto = arr => (arr || []).map(m => [m.metodo, ...(m.lineas || []).map(l => l.label ? `${l.label}: ${l.valor}` : l.valor)].join('\n')).join('\n\n');
function textoAPago(t) {
  return t.split(/\n\s*\n/).map(b => b.split('\n').map(s => s.trim()).filter(Boolean)).filter(b => b.length).map(b => ({
    metodo: b[0], lineas: b.slice(1).map(l => { const i = l.indexOf(':'); return i > 0 ? { label: l.slice(0, i).trim(), valor: l.slice(i + 1).trim() } : { label: '', valor: l }; })
  }));
}
function vPagos() {
  const c = A.cfg || {};
  $('#vista').innerHTML = `<h2 class="serif">Pagos y soporte</h2>
    <p class="ayuda">Los datos de pago se muestran en el carrito con botón de copiar. Cada método es un bloque separado por una línea en blanco: primera línea el nombre, luego "Etiqueta: valor".</p>
    <form id="f-pago" style="max-width:640px">
      <label class="c">WhatsApp de pedidos (solo dígitos con código de país)<input id="g-wa" inputmode="numeric" value="${esc(c.whatsapp || '')}"></label>
      <label class="c">WhatsApp de soporte técnico (botón flotante de la tienda)<input id="g-sop" inputmode="numeric" value="${esc(c.soporte_whatsapp || c.whatsapp || '')}"></label>
      <label class="c">Datos de pago<textarea id="g-pago" style="min-height:260px">${esc(pagoATexto(c.datos_pago))}</textarea></label>
      <div class="err" id="g-err"></div><button class="btn solido" type="submit" style="width:100%">Guardar</button></form>`;
  $('#f-pago').onsubmit = async e => {
    e.preventDefault();
    const wa = $('#g-wa').value.replace(/\D/g, ''), sop = $('#g-sop').value.replace(/\D/g, '');
    if (wa.length < 10 || sop.length < 10) { $('#g-err').textContent = 'Revisa los números de WhatsApp.'; return; }
    const { error } = await db.from('configuracion_tienda').update({ whatsapp: wa, soporte_whatsapp: sop, datos_pago: textoAPago($('#g-pago').value) }).eq('id', 1);
    if (error) { $('#g-err').textContent = error.message; return; }
    aviso('Datos guardados.'); await recargar();
  };
}

/* ===================== Pedidos y seguimiento ===================== */
const ESTADOS = [['enviado_whatsapp', 'Pedido recibido'], ['preparando', 'Preparando pedido'], ['gestion_envio', 'En gestión de envío'], ['en_camino', 'En camino'], ['entregado', 'Entregado'], ['cancelado', 'Cancelado']];
const nombreEstado = k => (ESTADOS.find(e => e[0] === k) || [k, k])[1];
const telWa = t => { let d = String(t || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '58' + d.slice(1); return d; };

function badge() {
  const b = $('#badge-ped'); if (!b) return;
  b.hidden = !A.nuevos; b.textContent = A.nuevos ? `${A.nuevos} nuevo${A.nuevos > 1 ? 's' : ''}` : '';
}
function sonido() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)(), t = ac.currentTime;
    [[880, 0], [1318.5, .16], [1760, .34]].forEach(([f, d]) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.18, t + d + .02); g.gain.exponentialRampToValueAtTime(.001, t + d + .5);
      o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + .55);
    });
  } catch {}
}
function escucharPedidos() {
  db.channel('admin-pedidos')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pedidos_log' }, ({ new: p }) => {
      const quien = p.cliente_nombre || 'un cliente';
      if (A.tab !== 'pedidos') { A.nuevos++; badge(); }
      aviso(`Nuevo pedido de ${quien} por ${money(p.total)}`, 7000); sonido();
      try { if (Notification.permission === 'granted') new Notification('AXIZ · Nuevo pedido', { body: `${quien} · ${money(p.total)} · ref ${p.referencia || '-'}` }); } catch {}
      if (A.tab === 'pedidos') vPedidos();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pedidos_log' }, () => { if (A.tab === 'pedidos' && !document.activeElement?.closest('.nota-cli')) vPedidos(); })
    .subscribe();
}

function cardPedido(p) {
  const nuevo = p.estado === 'enviado_whatsapp';
  const wa = telWa(p.cliente_tel);
  const msg = `Hola ${p.cliente_nombre || ''}, tu pedido ${p.codigo || ''} está: ${nombreEstado(p.estado)}.`;
  return `<article class="ped ${nuevo ? 'nuevo' : ''}" data-id="${p.id}">
    <header><div><strong>${esc(p.cliente_nombre || 'Cliente')}</strong> ${p.codigo ? `<span class="tag">${esc(p.codigo)}</span>` : ''}${nuevo ? '<span class="tag">Nuevo</span>' : ''}${p.codigo ? `<span class="tag">${p.pago_informado ? 'Pago informado' : 'Pagará por WhatsApp'}</span>` : ''}</div>
      <small>${new Date(p.creado_en).toLocaleString('es-VE')}</small></header>
    <div class="ped-g">
      <div><small>Piezas</small>${(p.items || []).map(i => `${esc(i.nombre)} · ${esc(i.talla)} · x${esc(i.cantidad)}`).join('<br>')}</div>
      <div><small>Pago</small><b>${money(p.total)}</b>${p.descuento > 0 ? ` <span class="tag">${esc(p.codigo_promo)} −${money(p.descuento)}</span>` : ''}<br>${esc(p.metodo)}<br>Ref <b>${esc(p.referencia || '-')}</b> · ${esc(p.monto_pagado)}</div>
      <div><small>Cliente</small>${esc(p.cliente_tel)}<br>${esc(p.entrega)}${wa ? `<br><a href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" style="text-decoration:underline">Escribir por WhatsApp</a>` : ''}${!p.cliente_nombre && p.nota ? `<br>${esc(p.nota)}` : ''}</div>
    </div>
    <div class="est-botones" role="group" aria-label="Estado del pedido">${ESTADOS.map(([k, l]) => `<button type="button" data-est="${k}" class="${p.estado === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="nota-cli"><input placeholder="Mensaje para el cliente (guía de envío, tiempo estimado...)" maxlength="200" value="${esc(p.nota_cliente)}"><button type="button" class="btn borde chico" data-nota>Guardar mensaje</button></div>
  </article>`;
}

function listaPedidos() {
  const q = A.busca.trim().toLowerCase();
  const f = A.pedidos.filter(p => {
    const okF = { todos: true, nuevos: p.estado === 'enviado_whatsapp', proceso: ['preparando', 'gestion_envio', 'en_camino'].includes(p.estado), entregados: p.estado === 'entregado', cancelados: p.estado === 'cancelado' }[A.filtro];
    return okF && (!q || [p.cliente_nombre, p.codigo, p.referencia, p.cliente_tel].join(' ').toLowerCase().includes(q));
  });
  $('#ped-lista').innerHTML = f.map(cardPedido).join('') || '<p style="color:var(--hueso-dim)">No hay pedidos con ese filtro.</p>';
}

async function vPedidos() {
  $('#vista').innerHTML = `<div class="barra"><div><h2 class="serif">Pedidos y seguimiento</h2>
    <p class="ayuda" style="margin:0">Cada pago informado llega aquí con aviso y sonido. Cambia el estado con un toque y el cliente lo ve en su pantalla de Seguimiento.</p></div>
    <button class="btn borde chico" id="avisos" type="button">Activar avisos del navegador</button></div>
    <div class="barra" style="gap:.6rem"><select id="f-est" style="max-width:240px;margin:0">${[['todos', 'Todos'], ['nuevos', 'Nuevos (por verificar)'], ['proceso', 'En proceso'], ['entregados', 'Entregados'], ['cancelados', 'Cancelados']].map(([k, t]) => `<option value="${k}" ${A.filtro === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <input id="f-q" placeholder="Buscar por nombre, código, referencia o teléfono" value="${esc(A.busca)}" style="max-width:420px;margin:0"></div>
    <div id="ped-lista">Cargando…</div>`;
  const { data, error } = await db.from('pedidos_log').select('*').order('creado_en', { ascending: false }).limit(200);
  if (error) { $('#ped-lista').textContent = error.message; return; }
  A.pedidos = data; listaPedidos();
  $('#f-est').onchange = e => { A.filtro = e.target.value; listaPedidos(); };
  $('#f-q').oninput = e => { A.busca = e.target.value; listaPedidos(); };
  $('#avisos').onclick = async () => { try { const r = await Notification.requestPermission(); aviso(r === 'granted' ? 'Avisos activados.' : 'Avisos no permitidos por el navegador.'); } catch { aviso('Este navegador no admite avisos.'); } };
  $('#ped-lista').onclick = async e => {
    const art = e.target.closest('.ped'); if (!art) return; const id = art.dataset.id;
    const b = e.target.closest('[data-est]');
    if (b) { const { error } = await db.from('pedidos_log').update({ estado: b.dataset.est }).eq('id', id); if (error) return aviso('Error: ' + error.message); aviso('Estado: ' + nombreEstado(b.dataset.est)); await vPedidos(); }
    if (e.target.closest('[data-nota]')) { const v = art.querySelector('.nota-cli input').value.trim(); const { error } = await db.from('pedidos_log').update({ nota_cliente: v }).eq('id', id); aviso(error ? error.message : 'Mensaje guardado: el cliente lo verá.'); }
  };
}

/* ===================== Promociones ===================== */
async function vPromos() {
  const { data, error } = await db.from('codigos_promocionales').select('*').order('creado_en', { ascending: false });
  if (error) { $('#vista').innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  A.promos = data;
  $('#vista').innerHTML = `<h2 class="serif">Promociones</h2>
    <p class="ayuda">Crea códigos de descuento. Puedes aplicarlos a todo el pedido o a un producto en particular, con tope de usos y fecha de vencimiento. El cliente los escribe en el carrito.</p>
    <form id="f-promo" class="form-g" style="max-width:760px;margin-bottom:2rem">
      <label class="c">Código (letras y números)<input id="m-cod" required maxlength="24" placeholder="AXIZ20" style="text-transform:uppercase"></label>
      <label class="c">Tipo<select id="m-tipo"><option value="porcentaje">Porcentaje (%)</option><option value="monto">Monto fijo (USD)</option></select></label>
      <label class="c">Valor<input id="m-val" type="number" step="0.01" min="0.01" required placeholder="20"></label>
      <label class="c">Aplica a<select id="m-prod"><option value="">Todo el pedido</option>${A.prods.map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></label>
      <label class="c">Máximo de usos (vacío = ilimitado)<input id="m-max" type="number" min="1" step="1"></label>
      <label class="c">Vence el (opcional)<input id="m-vence" type="date"></label>
      <label class="check full"><input type="checkbox" id="m-activo" checked> Activo</label>
      <div class="err full" id="m-err"></div>
      <button class="btn solido full" type="submit">Guardar código</button></form>
    <table class="resp"><thead><tr><th>Código</th><th>Descuento</th><th>Aplica a</th><th>Usos</th><th>Vence</th><th>Estado</th><th></th></tr></thead><tbody>
    ${data.map(c => `<tr data-c="${esc(c.codigo)}"><td><strong>${esc(c.codigo)}</strong></td>
      <td>${c.tipo === 'porcentaje' ? Number(c.valor) + '%' : money(c.valor)}</td>
      <td>${esc(A.prods.find(p => p.id === c.producto_id)?.nombre || 'Todo el pedido')}</td>
      <td>${c.usos}${c.usos_max ? ' / ' + c.usos_max : ''}</td><td>${c.vence ? new Date(c.vence).toLocaleDateString('es-VE') : '-'}</td>
      <td>${c.activo ? 'Activo' : 'Pausado'}</td>
      <td><div class="row-acc"><button type="button" data-a="editar">Editar</button><button type="button" data-a="pausar">${c.activo ? 'Pausar' : 'Activar'}</button><button type="button" class="pel" data-a="borrar">Eliminar</button></div></td></tr>`).join('')
      || '<tr><td colspan="7" style="color:var(--hueso-dim)">Aún no hay códigos.</td></tr>'}</tbody></table>`;
  $('#f-promo').onsubmit = async e => {
    e.preventDefault(); $('#m-err').textContent = '';
    const cod = $('#m-cod').value.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(cod)) { $('#m-err').textContent = 'El código debe tener de 3 a 24 letras o números, sin espacios.'; return; }
    const val = parseFloat($('#m-val').value);
    if ($('#m-tipo').value === 'porcentaje' && val > 100) { $('#m-err').textContent = 'El porcentaje no puede ser mayor a 100.'; return; }
    const fila = { codigo: cod, tipo: $('#m-tipo').value, valor: val, producto_id: $('#m-prod').value || null,
      usos_max: $('#m-max').value ? parseInt($('#m-max').value, 10) : null, vence: $('#m-vence').value ? new Date($('#m-vence').value + 'T23:59:59').toISOString() : null, activo: $('#m-activo').checked };
    const { error } = await db.from('codigos_promocionales').upsert(fila); if (error) { $('#m-err').textContent = error.message; return; }
    aviso('Código guardado.'); vPromos();
  };
  $('#vista tbody').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const cod = b.closest('[data-c]').dataset.c, c = A.promos.find(x => x.codigo === cod);
    if (b.dataset.a === 'pausar') { const { error } = await db.from('codigos_promocionales').update({ activo: !c.activo }).eq('codigo', cod); aviso(error ? error.message : 'Actualizado.'); vPromos(); }
    if (b.dataset.a === 'borrar') { if (!confirm(`¿Eliminar el código ${cod}?`)) return; const { error } = await db.from('codigos_promocionales').delete().eq('codigo', cod); aviso(error ? error.message : 'Código eliminado.'); vPromos(); }
    if (b.dataset.a === 'editar') {
      $('#m-cod').value = c.codigo; $('#m-tipo').value = c.tipo; $('#m-val').value = c.valor; $('#m-prod').value = c.producto_id || '';
      $('#m-max').value = c.usos_max ?? ''; $('#m-vence').value = c.vence ? c.vence.slice(0, 10) : ''; $('#m-activo').checked = c.activo; scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
}

/* ===================== Musica y temporadas ===================== */
async function vAmbiente() {
  const c = A.cfg || {}, auto = temporadaAuto(), vol = Math.round((Number(c.musica_volumen) || .25) * 100);
  const opc = [['auto', 'Automática según la fecha'], ['ninguna', 'Sin temporada'], ...Object.entries(TEMPORADAS).map(([k, t]) => [k, t.nombre])];
  $('#vista').innerHTML = `<h2 class="serif">Música y temporadas</h2>
    <p class="ayuda">Música ambiental suave para la tienda y efectos de temporada discretos, con su logotipo propio. Usa música con licencia para uso comercial.</p>
    <form id="f-amb" style="max-width:700px">
      <div class="tallas-t" style="margin-top:0">Música ambiental</div>
      <label class="check"><input type="checkbox" id="a-activa" ${c.musica_activa ? 'checked' : ''}> Activar música en la tienda (el cliente puede silenciarla con el botón del menú)</label>
      <label class="c">Archivo de audio (mp3, m4a, ogg o wav, hasta 20 MB)
        <input type="file" id="a-file" accept="audio/*"></label>
      ${c.musica_url ? `<audio controls src="${esc(c.musica_url)}" style="width:100%;margin-bottom:1rem"></audio><button type="button" class="btn borde chico" id="a-quitar" style="margin-bottom:1.2rem">Quitar música</button>` : '<p class="ayuda">Aún no hay música cargada.</p>'}
      <label class="c">Volumen: <span id="a-vol-t">${vol}%</span><input type="range" id="a-vol" min="0" max="100" value="${vol}" style="padding:0"></label>
      <label class="check"><input type="checkbox" id="a-sonidos" ${c.sonidos_activos !== false ? 'checked' : ''}> Sonidos de la tienda: pitido al agregar al carrito y recordatorio de compra pendiente</label>
      <div class="tallas-t">Temporada</div>
      <label class="c">Efecto y banda de la tienda<select id="a-temp">${opc.map(([k, t]) => `<option value="${k}" ${c.temporada === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <p class="ayuda">En modo automático hoy se mostraría: <b>${auto === 'ninguna' ? 'ninguna temporada' : esc(TEMPORADAS[auto].nombre)}</b>. Navidad del 1 al 30 de diciembre; Año Nuevo del 31 de diciembre al 3 de enero; Reyes del 4 al 7 de enero; Día de la Madre, del Padre y del Niño la semana previa al tercer domingo de mayo, junio y julio.</p>
      <label class="c">Mensaje personalizado (opcional)<input id="a-msg" maxlength="60" placeholder="Ej. Feliz Navidad de parte de AXIZ" value="${esc(c.temporada_mensaje)}"></label>
      <div class="tallas-t">Logotipos de temporada</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:.8rem;margin-bottom:1.6rem">${Object.values(TEMPORADAS).map(t => `<div style="border:1px solid var(--linea);padding:1rem;text-align:center;color:var(--hueso)">${t.emblema}<div style="font-size:.6rem;letter-spacing:.2em;text-transform:uppercase;color:var(--hueso-dim);margin-top:.5rem">${esc(t.nombre)}</div></div>`).join('')}</div>
      <div class="err" id="a-err"></div>
      <button class="btn solido" type="submit" style="width:100%">Guardar</button></form>`;
  $('#a-vol').oninput = e => { $('#a-vol-t').textContent = e.target.value + '%'; };
  const rutaDe = u => (u.split('/object/public/ambiente/')[1] || '');
  $('#a-quitar')?.addEventListener('click', async () => {
    const r = rutaDe(c.musica_url); if (r) await db.storage.from('ambiente').remove([r]);
    const { error } = await db.from('configuracion_tienda').update({ musica_url: '', musica_activa: false }).eq('id', 1); fin(error, 'Música quitada.');
  });
  $('#f-amb').onsubmit = async e => {
    e.preventDefault(); $('#a-err').textContent = '';
    try {
      const cambios = { musica_activa: $('#a-activa').checked, musica_volumen: Number($('#a-vol').value) / 100, sonidos_activos: $('#a-sonidos').checked, temporada: $('#a-temp').value, temporada_mensaje: $('#a-msg').value.trim() };
      const f = $('#a-file').files[0];
      if (f) {
        if (f.size > 20 * 1024 * 1024) throw new Error('El audio pesa más de 20 MB.');
        const ext = (f.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '');
        const ruta = `musica/${crypto.randomUUID()}.${ext}`;
        const up = await db.storage.from('ambiente').upload(ruta, f, { cacheControl: '31536000', contentType: f.type || 'audio/mpeg' });
        if (up.error) throw up.error;
        const viejo = rutaDe(c.musica_url || ''); if (viejo) await db.storage.from('ambiente').remove([viejo]);
        cambios.musica_url = db.storage.from('ambiente').getPublicUrl(ruta).data.publicUrl;
      }
      if (cambios.musica_activa && !(cambios.musica_url || c.musica_url)) throw new Error('Sube un archivo de audio antes de activar la música.');
      const { error } = await db.from('configuracion_tienda').update(cambios).eq('id', 1); if (error) throw error;
      aviso('Guardado.'); await recargar();
    } catch (x) { $('#a-err').textContent = 'No se pudo guardar: ' + (x.message || x); }
  };
}

/* ===================== Arranque ===================== */
db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') pantallaLogin(); });
await verificar();
