-- =====================================================================
-- AXIZ · Esquema completo para Supabase
-- Ejecutar una sola vez en: Supabase > SQL Editor
-- =====================================================================

-- 1. ADMINISTRADORES ---------------------------------------------------
-- Solo los correos listados aqui tienen permiso de escritura.
create table if not exists public.administradores (
  email text primary key
);
alter table public.administradores enable row level security;
-- Sin politicas: nadie puede leerla ni editarla desde la API.
-- Solo se administra desde el SQL Editor.

create or replace function public.es_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.administradores a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 2. PRODUCTOS --------------------------------------------------------
create table if not exists public.productos (
  id              uuid primary key default gen_random_uuid(),
  nombre          text not null,
  descripcion     text not null default '',
  detalle_tecnico text not null default '',
  precio          numeric(10,2) not null check (precio >= 0),
  precio_oferta   numeric(10,2) check (precio_oferta is null or precio_oferta >= 0),
  etiqueta_oferta text not null default '',
  -- Inventario exacto por talla. Ejemplo: {"S": 4, "M": 10, "L": 0}
  tallas          jsonb not null default '{}'::jsonb
                  check (jsonb_typeof(tallas) = 'object'),
  activo          boolean not null default true,
  proximamente    boolean not null default false,  -- visible pero no comprable
  orden           integer not null default 0,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

-- 3. IMAGENES ---------------------------------------------------------
create table if not exists public.producto_imagenes (
  id          uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos(id) on delete cascade,
  url         text not null,
  ruta        text not null,              -- ruta dentro del bucket (para borrar)
  etiqueta    text not null default 'frente',  -- frente | espalda | detalle | otra
  orden       integer not null default 0,
  creado_en   timestamptz not null default now()
);
create index if not exists producto_imagenes_producto_idx
  on public.producto_imagenes (producto_id, orden);

-- 4. CONFIGURACION (una sola fila) -------------------------------------
create table if not exists public.configuracion_tienda (
  id                  integer primary key default 1 check (id = 1),
  vista               text not null default 'cuadricula' check (vista in ('carrusel','cuadricula')),
  tarjeta_tamano      text not null default 'mediana'    check (tarjeta_tamano in ('pequena','mediana','grande')),
  tarjeta_formato     text not null default 'vertical'   check (tarjeta_formato in ('vertical','cuadrado','horizontal')),
  producto_estrella_id uuid references public.productos(id) on delete set null,
  whatsapp            text not null default '584120106247',
  datos_pago          jsonb not null default '[]'::jsonb check (jsonb_typeof(datos_pago) = 'array'),
  bienvenida_titulo   text not null default 'Bienvenido, querido cliente.',
  bienvenida_subtitulo text not null default '',
  bienvenida_boton    text not null default 'Ver colección',
  bienvenida_fondo_url text not null default '',
  fondo_tienda_url    text not null default '',
  -- Colores editables: fondo, bfondo, fondo2, productos, texto, titulos, acento (hex #rrggbb)
  tema                jsonb not null default '{}'::jsonb check (jsonb_typeof(tema) = 'object'),
  actualizado_en      timestamptz not null default now()
);

insert into public.configuracion_tienda (id, datos_pago)
values (1, '[
  {"metodo":"Pago Movil","lineas":[
    {"label":"Banco","valor":"Completar en el panel"},
    {"label":"Telefono","valor":"04120106247"},
    {"label":"Cedula","valor":"Completar en el panel"}]},
  {"metodo":"Divisas","lineas":[
    {"label":"Metodo","valor":"Completar en el panel"}]}
]'::jsonb)
on conflict (id) do nothing;

-- 5. PEDIDOS (registro al pulsar "enviar por WhatsApp") ----------------
create table if not exists public.pedidos_log (
  id        uuid primary key default gen_random_uuid(),
  creado_en timestamptz not null default now(),
  items     jsonb not null check (jsonb_typeof(items) = 'array'),
  total     numeric(10,2) not null check (total >= 0),
  estado    text not null default 'enviado_whatsapp',
  nota      text not null default ''
);

-- 6. TRIGGER actualizado_en -------------------------------------------
create or replace function public.tocar_actualizado_en()
returns trigger language plpgsql set search_path = '' as $$
begin new.actualizado_en = now(); return new; end; $$;

drop trigger if exists productos_touch on public.productos;
create trigger productos_touch before update on public.productos
  for each row execute function public.tocar_actualizado_en();

drop trigger if exists config_touch on public.configuracion_tienda;
create trigger config_touch before update on public.configuracion_tienda
  for each row execute function public.tocar_actualizado_en();

-- 7. ROW LEVEL SECURITY -----------------------------------------------
alter table public.productos            enable row level security;
alter table public.producto_imagenes    enable row level security;
alter table public.configuracion_tienda enable row level security;
alter table public.pedidos_log          enable row level security;

-- Productos: el publico solo ve los activos; el admin ve y edita todo.
drop policy if exists productos_leer   on public.productos;
drop policy if exists productos_admin  on public.productos;
create policy productos_leer  on public.productos for select
  using (activo = true or public.es_admin());
create policy productos_admin on public.productos for all
  to authenticated using (public.es_admin()) with check (public.es_admin());

-- Imagenes: lectura publica (solo de productos activos), escritura admin.
drop policy if exists imagenes_leer  on public.producto_imagenes;
drop policy if exists imagenes_admin on public.producto_imagenes;
create policy imagenes_leer on public.producto_imagenes for select
  using (
    public.es_admin()
    or exists (select 1 from public.productos p
               where p.id = producto_id and p.activo = true)
  );
create policy imagenes_admin on public.producto_imagenes for all
  to authenticated using (public.es_admin()) with check (public.es_admin());

-- Configuracion: lectura publica, escritura admin.
drop policy if exists config_leer  on public.configuracion_tienda;
drop policy if exists config_admin on public.configuracion_tienda;
create policy config_leer on public.configuracion_tienda for select using (true);
create policy config_admin on public.configuracion_tienda for all
  to authenticated using (public.es_admin()) with check (public.es_admin());

-- Pedidos: cualquiera puede registrar uno; solo el admin los lee/gestiona.
drop policy if exists pedidos_insertar on public.pedidos_log;
drop policy if exists pedidos_admin    on public.pedidos_log;
create policy pedidos_insertar on public.pedidos_log for insert
  to anon, authenticated
  with check (estado = 'enviado_whatsapp' and total >= 0 and jsonb_array_length(items) between 1 and 100);
create policy pedidos_admin on public.pedidos_log for all
  to authenticated using (public.es_admin()) with check (public.es_admin());

-- 7b. PERMISOS DE LA API (GRANT) ---------------------------------------
-- RLS filtra filas; los GRANT dan acceso a la tabla. Se necesitan ambos.
grant usage on schema public to anon, authenticated;
grant select on public.productos, public.producto_imagenes, public.configuracion_tienda to anon;
grant insert on public.pedidos_log to anon;
grant select, insert, update, delete
  on public.productos, public.producto_imagenes, public.configuracion_tienda, public.pedidos_log
  to authenticated;
revoke all on public.administradores from anon, authenticated;
grant execute on function public.es_admin() to anon, authenticated;

-- 8. REALTIME ---------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.productos;            exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.producto_imagenes;    exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.configuracion_tienda; exception when duplicate_object then null; end;
end $$;

-- 9. STORAGE (bucket publico "productos") -----------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 8388608,
        array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update
  set public = true, file_size_limit = 8388608,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif'];

drop policy if exists "productos_storage_leer"   on storage.objects;
drop policy if exists "productos_storage_subir"  on storage.objects;
drop policy if exists "productos_storage_editar" on storage.objects;
drop policy if exists "productos_storage_borrar" on storage.objects;

create policy "productos_storage_leer" on storage.objects for select
  using (bucket_id = 'productos');
create policy "productos_storage_subir" on storage.objects for insert
  to authenticated with check (bucket_id = 'productos' and public.es_admin());
create policy "productos_storage_editar" on storage.objects for update
  to authenticated using (bucket_id = 'productos' and public.es_admin());
create policy "productos_storage_borrar" on storage.objects for delete
  to authenticated using (bucket_id = 'productos' and public.es_admin());

-- 10. TU USUARIO ADMINISTRADOR ----------------------------------------
-- Despues de crear tu usuario en Authentication > Users, ejecuta
-- (cambiando el correo):
--
--   insert into public.administradores (email) values ('tu-correo@ejemplo.com');
--
