# AXIZ · La marca que se adapta a todo

Tienda pública + panel de gestión privado, sobre un único proyecto de Supabase.
Sitio estático (HTML, CSS y JavaScript sin paso de compilación): se despliega gratis en GitHub Pages, Netlify o Vercel.

```
index.html          Sistema A: tienda pública (solo lectura)
admin.html          Sistema B: panel de gestión (Supabase Auth + permiso de administrador)
diagnostico.html    Pruebas previas al lanzamiento
css/  js/           Estilos y lógica (js/config.js lleva las claves PÚBLICAS)
supabase/schema.sql Tablas, RLS, bucket de fotos y realtime
scripts/            Generador de js/config.js desde .env
.env.example        Variables de entorno de referencia
```

## 1. Base de datos (Supabase)

El esquema ya fue aplicado al proyecto **AXIZ** (`kyhuaigsvglcvdhjpfbw`). Si algún día creas otro proyecto, pega `supabase/schema.sql` en *SQL Editor > Run*.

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
