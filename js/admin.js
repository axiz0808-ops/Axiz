import { db, CONFIG, esc, money, stockTotal, estadoStock, icons, aviso } from './nucleo.js';

const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const A = { tab: 'productos', prods: [], cfg: null, pedidos: [], E: null };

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
async function iniciarPanel() {
  app.innerHTML = `<div class="adm-top"><div><a class="marca" href="index.html" title="Ver tienda">AXIZ</a><small>Gestión</small></div>
    <div style="display:flex;gap:1rem;align-items:center">
      <a href="index.html" target="_blank" rel="noopener" style="font-size:.64rem;letter-spacing:.26em;text-transform:uppercase;color:var(--hueso-dim)">Ver tienda</a>
      <button class="btn borde chico" id="salir" type="button">Salir</button></div></div>
    <div class="tabs" id="tabs">
      ${[['productos', 'Productos'], ['apariencia', 'Apariencia'], ['diseno', 'Diseño y bienvenida'], ['pagos', 'Pagos y WhatsApp'], ['pedidos', 'Pedidos']]
        .map(([k, t]) => `<button type="button" data-t="${k}">${t}</button>`).join('')}</div>
    <div class="adm-main" id="vista"></div><div id="modal-sitio"></div>`;
  $('#salir').onclick = async () => { await db.auth.signOut(); location.reload(); };
  $('#tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { A.tab = b.dataset.t; render(); } };
  await recargar();
}

async function recargar() {
  const [p, c] = await Promise.all([
    db.from('productos').select('*, producto_imagenes(*)').order('orden').order('creado_en', { ascending: false }),
    db.from('configuracion_tienda').select('*').eq('id', 1).maybeSingle()
  ]);
  if (p.error) { aviso('Error al leer productos: ' + p.error.message); return; }
  A.prods = p.data.map(x => ({ ...x, imgs: (x.producto_imagenes || []).sort((a, b) => a.orden - b.orden) }));
  A.cfg = c.data;
  render();
}

function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === A.tab));
  ({ productos: vProductos, apariencia: vApariencia, diseno: vDiseno, pagos: vPagos, pedidos: vPedidos })[A.tab]();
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
      precio, precio_oferta: oferta, etiqueta_oferta: $('#p-etq').value.trim(), tallas, activo: $('#p-activo').checked, proximamente: $('#p-prox').checked,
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
  $('#vista').innerHTML = `<h2 class="serif">Pagos y WhatsApp</h2>
    <p class="ayuda">Estos datos se muestran en el carrito con botón de copiar. Cada método es un bloque separado por una línea en blanco: primera línea el nombre, luego "Etiqueta: valor".</p>
    <form id="f-pago" style="max-width:640px">
      <label class="c">WhatsApp oficial (solo dígitos con código de país)<input id="g-wa" inputmode="numeric" value="${esc(c.whatsapp || '')}"></label>
      <label class="c">Datos de pago<textarea id="g-pago" style="min-height:260px">${esc(pagoATexto(c.datos_pago))}</textarea></label>
      <div class="err" id="g-err"></div><button class="btn solido" type="submit" style="width:100%">Guardar</button></form>`;
  $('#f-pago').onsubmit = async e => {
    e.preventDefault();
    const wa = $('#g-wa').value.replace(/\D/g, '');
    if (wa.length < 10) { $('#g-err').textContent = 'Número de WhatsApp inválido.'; return; }
    const { error } = await db.from('configuracion_tienda').update({ whatsapp: wa, datos_pago: textoAPago($('#g-pago').value) }).eq('id', 1);
    if (error) { $('#g-err').textContent = error.message; return; }
    aviso('Datos guardados.'); await recargar();
  };
}

/* ===================== Pedidos ===================== */
async function vPedidos() {
  $('#vista').innerHTML = `<h2 class="serif">Pedidos</h2><p class="ayuda">Se registran cuando el cliente pulsa el botón de WhatsApp. Úsalo como bitácora y actualiza el estado manualmente.</p><div id="ped">Cargando…</div>`;
  const { data, error } = await db.from('pedidos_log').select('*').order('creado_en', { ascending: false }).limit(100);
  if (error) { $('#ped').textContent = error.message; return; }
  $('#ped').innerHTML = `<table class="resp"><thead><tr><th>Fecha</th><th>Piezas</th><th>Total</th><th>Pago / cliente</th><th>Estado</th></tr></thead><tbody>${data.map(p => `<tr>
    <td>${new Date(p.creado_en).toLocaleString('es-VE')}</td>
    <td>${p.items.map(i => `${esc(i.nombre)} (${esc(i.talla)}) x${esc(i.cantidad)}`).join('<br>')}</td>
    <td>${money(p.total)}</td>
    <td>${esc(p.nota)}</td>
    <td><select data-id="${p.id}">${['enviado_whatsapp', 'pagado', 'entregado', 'cancelado'].map(s => `<option ${p.estado === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')
    || '<tr><td colspan="5" style="color:var(--hueso-dim)">Sin pedidos todavía.</td></tr>'}</tbody></table>`;
  $('#ped').onchange = async e => { if (e.target.dataset.id) { const { error } = await db.from('pedidos_log').update({ estado: e.target.value }).eq('id', e.target.dataset.id); aviso(error ? error.message : 'Estado actualizado.'); } };
}

/* ===================== Arranque ===================== */
db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') pantallaLogin(); });
await verificar();
