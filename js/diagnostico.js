import { db, CONFIG, esc, enlaceWhatsApp } from './nucleo.js';

const lista = document.getElementById('res');
const fila = (nombre, estado, detalle = '') => {
  const t = { ok: 'Correcto', fail: 'Fallo', skip: 'Omitido' }[estado];
  lista.insertAdjacentHTML('beforeend', `<li><span class="est ${estado}">${t}</span><div>${esc(nombre)}<small>${esc(detalle)}</small></div></li>`);
};

// PNG transparente de 1x1 para la prueba de subida
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));

async function correr() {
  lista.innerHTML = '';

  fila('Configuración cargada', CONFIG.SUPABASE_URL.startsWith('https://') && CONFIG.SUPABASE_KEY.length > 20 ? 'ok' : 'fail', CONFIG.SUPABASE_URL);

  const c = await db.from('configuracion_tienda').select('*').eq('id', 1).maybeSingle();
  fila('Lectura de configuracion_tienda', c.data ? 'ok' : 'fail', c.error?.message || (c.data ? `Vista: ${c.data.vista} · tarjeta: ${c.data.tarjeta_tamano}/${c.data.tarjeta_formato}` : 'No existe la fila id = 1. Ejecuta supabase/schema.sql.'));

  const p = await db.from('productos').select('id,nombre,activo, producto_imagenes(url)').eq('activo', true);
  fila('Lectura pública de productos', p.error ? 'fail' : 'ok', p.error?.message || `${p.data.length} producto(s) activo(s) visibles`);

  const estrella = c.data?.producto_estrella_id;
  fila('Producto estrella', !estrella ? 'skip' : (p.data || []).some(x => x.id === estrella) ? 'ok' : 'fail',
    !estrella ? 'Aún no hay uno elegido en el panel.' : 'Definido y visible.');

  const conFotos = (p.data || []).filter(x => x.producto_imagenes?.length);
  if (conFotos.length) {
    const url = conFotos[0].producto_imagenes[0].url;
    try { const r = await fetch(url, { method: 'HEAD' }); fila('Foto pública accesible', r.ok ? 'ok' : 'fail', `${r.status} · ${url}`); }
    catch (e) { fila('Foto pública accesible', 'fail', e.message); }
  } else fila('Foto pública accesible', 'skip', 'Ningún producto tiene fotos todavía.');

  const { data: { session } } = await db.auth.getSession();

  if (!session) {
    // Con el rol publico, escribir DEBE fallar.
    const t = await db.from('productos').insert({ nombre: '_prueba', precio: 1 }).select();
    if (t.error) fila('Escritura pública bloqueada (RLS)', 'ok', 'El visitante no puede modificar productos.');
    else { await db.from('productos').delete().eq('id', t.data[0].id); fila('Escritura pública bloqueada (RLS)', 'fail', 'PELIGRO: un visitante pudo insertar. Revisa las políticas RLS.'); }
    const l = await db.from('pedidos_log').select('id').limit(1);
    fila('Pedidos no legibles por el público', (l.data || []).length === 0 ? 'ok' : 'fail', 'El registro de pedidos es privado.');
    fila('Subida de imágenes', 'skip', 'Inicia sesión en admin.html y vuelve a correr las pruebas.');
  } else {
    const ad = await db.rpc('es_admin');
    fila('Sesión de administrador', ad.data === true ? 'ok' : 'fail', ad.data === true ? session.user.email : 'Este usuario no está en la tabla administradores.');
    if (ad.data === true) {
      const ruta = `_diagnostico/prueba-${Date.now()}.png`;
      const up = await db.storage.from(CONFIG.BUCKET).upload(ruta, PNG, { contentType: 'image/png' });
      if (up.error) fila('Subida de imágenes (Storage)', 'fail', up.error.message);
      else {
        const { data: { publicUrl } } = db.storage.from(CONFIG.BUCKET).getPublicUrl(ruta);
        let visible = false; try { visible = (await fetch(publicUrl, { method: 'HEAD' })).ok; } catch {}
        const del = await db.storage.from(CONFIG.BUCKET).remove([ruta]);
        fila('Subida de imágenes (Storage)', visible && !del.error ? 'ok' : 'fail', visible ? 'Subida, visible por URL pública y borrada.' : 'Se subió pero la URL pública no responde.');
      }
    }
  }

  // Funciones públicas nuevas (seguimiento, códigos, visitas)
  const cols = ['sonidos_activos', 'soporte_whatsapp', 'temporada', 'musica_url'];
  const faltan = cols.filter(k => c.data && !(k in c.data));
  fila('Columnas de configuración al día', faltan.length ? 'fail' : 'ok', faltan.length ? `Faltan: ${faltan.join(', ')}. Ejecuta supabase/002 y 003.` : 'Audio, temporadas y soporte disponibles.');
  const sg = await db.rpc('seguimiento', { p_codigo: 'AX-00000000' });
  fila('Seguimiento de pedidos (función pública)', sg.error ? 'fail' : 'ok', sg.error?.message || 'Responde correctamente (código de prueba no existe, es lo esperado).');
  const vc = await db.rpc('validar_codigo', { p_codigo: 'PRUEBA-INEXISTENTE' });
  fila('Códigos promocionales (función pública)', vc.error ? 'fail' : 'ok', vc.error?.message || 'Responde correctamente.');
  if (!session) {
    const vi = await db.from('visitas').insert({ visitante: 'diagnostico', tipo: 'visita', origen: 'diagnostico', dispositivo: 'pc' });
    fila('Contador de visitas', vi.error ? 'fail' : 'ok', vi.error?.message || 'Se registró una visita de prueba.');
  }

  const link = enlaceWhatsApp(c.data?.whatsapp, 'Prueba de AXIZ: enlace de WhatsApp funcionando.');
  const numero = (c.data?.whatsapp || CONFIG.WHATSAPP).replace(/\D/g, '');
  lista.insertAdjacentHTML('beforeend', `<li><span class="est ${numero.length >= 10 ? 'ok' : 'fail'}">${numero.length >= 10 ? 'Correcto' : 'Fallo'}</span><div>Enlace de WhatsApp<small>Número +${esc(numero)} · <a href="${esc(link)}" target="_blank" rel="noopener" style="text-decoration:underline">Abrir enlace de prueba</a></small></div></li>`);
}

document.getElementById('rerun').onclick = correr;
await correr();
