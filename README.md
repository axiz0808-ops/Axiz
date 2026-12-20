# AXIZ · La marca que se adapta a todo

Tienda pública + panel de gestión privado, sobre un único proyecto de Supabase.
Sitio estático (HTML, CSS y JavaScript sin paso de compilación): se despliega gratis en GitHub Pages, Netlify o Vercel.

```
index.html          Sistema A: tienda pública (solo lectura)
admin.html          Sistema B: panel de gestión (Supabase Auth + permiso de administrador)
diagnostico.html    Pruebas previas al lanzamiento
css/  js/           Estilos y lógica (js/config.js lleva las claves PÚBLICAS)
supabase/schema.sql Tablas, RLS, bucket de fotos y realtime (base)
supabase/002_*.sql  Seguimiento de pedidos, códigos promocionales, audio y temporadas
supabase/004_*.sql  Categorías de productos
supabase/003_*.sql  Visitas, pago informado, soporte, optimización de políticas
js/temporadas.js    Efectos y emblemas de temporada (Navidad, Año Nuevo, Reyes, Madre, Padre, Niño)
404.html robots.txt sitemap.xml .nojekyll   Publicación y buscadores
scripts/            Generador de js/config.js desde .env
.env.example        Variables de entorno de referencia
```

## 1. Base de datos (Supabase)

El esquema ya fue aplicado al proyecto **AXIZ** (`kyhuaigsvglcvdhjpfbw`). Si algún día creas otro proyecto, pega en *SQL Editor > Run*, en este orden: `supabase/schema.sql`, `002_seguimiento_promos_ambiente.sql` y `003_visitas_pagos_optimizacion.sql` y `004_categorias.sql`.

### Crear tu usuario administrador (obligatorio, una sola vez)

1. Supabase > **Authentication > Sign In / Providers**: desactiva **Allow new users to sign up** (así nadie más puede registrarse).
2. **Authentication > Users > Add user**: tu correo y contraseña; marca *Auto Confirm User*.
3. **SQL Editor**, con tu correo real:
   ```sql
   insert into public.administradores (email) values ('tu-correo@ejemplo.com');
   ```

Los permisos de escritura dependen de esa tabla, no solo de "estar logueado".

## 2. Variables de entorno y GitHub

`js/config.js` contiene la URL del proyecto y la clave **publishable** (pública por diseño; solo puede hacer lo que permite RLS). La clave `service_role` **nunca** se usa ni se sube.

Para cambiar de proyecto: copia `.env.example` a `.env`, edítalo y ejecuta `node scripts/generar-config.mjs`. `.env` está en `.gitignore`.

```bash
git remote add origin https://github.com/TU-USUARIO/axiz.git
git push -u origin main
```

## 3. Publicar

- **GitHub Pages**: Settings > Pages > Deploy from branch > `main` / root. Tienda en `/`, panel en `/admin.html`.
- **Netlify / Vercel**: importa el repo. Sin build; directorio de salida: raíz.

Después, en Supabase > Authentication > URL Configuration, agrega tu dominio publicado como *Site URL*.

## Dominio propio (axiz.shop)

El archivo `CNAME` ya contiene `axiz.shop`. Para activarlo:

1. En tu registrador de dominio, crea estos registros DNS: cuatro registros **A** para `@` con los valores `185.199.108.153`, `185.199.109.153`, `185.199.110.153` y `185.199.111.153`, y un registro **CNAME** para `www` hacia `axiz0808-ops.github.io`.
2. GitHub > Settings > Pages > **Custom domain**: escribe `axiz.shop`, guarda y marca **Enforce HTTPS** cuando aparezca disponible (puede tardar hasta unas horas).
3. Supabase > Authentication > URL Configuration: **Site URL** = `https://axiz.shop`.

## 4. Verificación paso a paso

1. **Conexión**: entra a `/admin.html`, inicia sesión, crea un producto con dos fotos y pulsa *Hacer estrella*.
2. **Reflejo**: abre la tienda en una ventana de incógnito. Debes ver la bienvenida y, al entrar, el producto con sus dos fotos. Cambia Apariencia en el panel: la tienda se actualiza sola.
3. **Cierre**: agrega una talla al carrito, copia los datos de pago y pulsa *Confirmar y enviar comprobante*. Debe abrir WhatsApp con el número +58 412-0106247 y el pedido escrito.
4. **Diagnóstico**: abre `/diagnostico.html` (con sesión iniciada en el panel para incluir la prueba de subida). Todo debe decir *Correcto*.
5. **Seguridad**: en incógnito, abre `/admin.html`: solo muestra el login; una sesión sin permiso de administrador es expulsada a la tienda.

## Notas

- Precios en USD. El inventario es por talla; el estado (disponible / últimas unidades / agotado) se calcula del total. "Últimas unidades" = 5 o menos.
- El stock no se descuenta solo: el pedido se cierra por WhatsApp, así que descuentas desde el panel al confirmar el pago.
- Prueba local: `python3 -m http.server 8000` y abre `http://localhost:8000`.

## 5. Qué hay en el panel (admin.html)

| Grupo | Sección | Para qué sirve |
|---|---|---|
| Inicio | **Resumen** | Visitas de hoy y totales, gráfico de 14 días, origen (TikTok, Instagram, WhatsApp), dispositivos y embudo visita → carrito → pago → pedido |
| Ventas | **Pedidos** | Pedidos nuevos en tiempo real con aviso sonoro; estados Pedido recibido → Preparando → Gestionando envío → En camino → Entregado; etiqueta "Pago informado" o "Pagará por WhatsApp" |
| Ventas | **Promociones** | Códigos de descuento por producto o generales |
| Catálogo | **Productos** / **Categorías** / **Apariencia** | Fotos, precios, estrella, próximamente / formato de la tienda |
| Marca | **Diseño y bienvenida** | Colores, fondos y textos de bienvenida |
| Marca | **Audio y temporadas** | Música ambiental (sube el audio aquí), sonidos de la tienda y temporada |
| Ajustes | **Pagos y soporte** | WhatsApp de pedidos, WhatsApp de soporte técnico y datos de pago |

Los audios se guardan en el bucket público `ambiente` de Supabase Storage y se suben desde *Audio y temporadas*. Usa solo música con licencia.

## 6. Experiencia de compra

- Cada compra abre WhatsApp con un mensaje formal (saludo según la hora, productos, total y código de seguimiento). La referencia de pago es opcional: el interruptor "Ya realicé el pago" cambia el texto del mensaje.
- Pitido al agregar y barra "compra pendiente" con recordatorio si el cliente se detiene.
- Botón flotante de soporte técnico (abajo a la derecha) que abre WhatsApp con "Necesito ayuda".
- Seguimiento del pedido para el cliente con su código `AX-XXXXXXXX`.

## 7. Seguridad

Solo la clave publishable está en el repo. Las escrituras exigen que el correo esté en `administradores`. Las visitas no guardan datos personales. Desactiva el registro público de usuarios en Supabase Auth.

## 8. Código QR

En `qr/` están `axiz-qr.png` y `axiz-qr.svg` (solo el código, para imprimir en lo que quieras) y `axiz-tarjeta-qr.png` (tarjeta lista para imprimir o compartir). Apuntan a `https://axiz.shop/?utm_source=qr`, así el Resumen del panel cuenta cuántas visitas llegan por el QR.
