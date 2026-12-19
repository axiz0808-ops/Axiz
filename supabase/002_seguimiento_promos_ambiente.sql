-- =====================================================================
-- AXIZ · Parte 2: seguimiento de pedidos, codigos promocionales,
-- musica ambiental y temporadas.  (Ya aplicado al proyecto AXIZ.)
-- =====================================================================

-- 1. PEDIDOS: datos del cliente, codigo de seguimiento e historial -----
alter table public.pedidos_log
  add column if not exists codigo text,
  add column if not exists cliente_nombre text not null default '',
  add column if not exists cliente_tel text not null default '',
  add column if not exists referencia text not null default '',
  add column if not exists monto_pagado text not null default '',
  add column if not exists metodo text not null default '',
  add column if not exists entrega text not null default '',
  add column if not exists codigo_promo text not null default '',
  add column if not exists descuento numeric(10,2) not null default 0 check (descuento >= 0),
  add column if not exists nota_cliente text not null default '',
  add column if not exists historial jsonb not null default '[]'::jsonb;

create unique index if not exists pedidos_codigo_uq on public.pedidos_log (codigo) where codigo is not null;

drop policy if exists pedidos_insertar on public.pedidos_log;
create policy pedidos_insertar on public.pedidos_log for insert to anon, authenticated
  with check (
    estado = 'enviado_whatsapp' and total >= 0
    and jsonb_array_length(items) between 1 and 100
    and (codigo is null or codigo ~ '^AX-[A-Z0-9]{8}$')
  );

-- Historial automatico de estados (con fecha) y mensaje al cliente protegido.
create or replace function public.pedido_antes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.nota_cliente := '';
    new.historial := jsonb_build_array(jsonb_build_object('estado', new.estado, 'fecha', now()));
  elsif new.estado is distinct from old.estado then
    new.historial := coalesce(old.historial, '[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('estado', new.estado, 'fecha', now()));
  end if;
  return new;
end; $$;
drop trigger if exists pedido_antes_t on public.pedidos_log;
create trigger pedido_antes_t before insert or update on public.pedidos_log
  for each row execute function public.pedido_antes();

-- 2. CODIGOS PROMOCIONALES ---------------------------------------------
create table if not exists public.codigos_promocionales (
  codigo      text primary key check (codigo = upper(codigo) and codigo ~ '^[A-Z0-9_-]{3,24}$'),
  tipo        text not null check (tipo in ('porcentaje','monto')),
  valor       numeric(10,2) not null check (valor > 0),
  producto_id uuid references public.productos(id) on delete cascade,  -- null = todo el pedido
  activo      boolean not null default true,
  usos_max    integer check (usos_max is null or usos_max > 0),
  usos        integer not null default 0,
  vence       timestamptz,
  creado_en   timestamptz not null default now(),
  check (tipo <> 'porcentaje' or valor <= 100)
);
alter table public.codigos_promocionales enable row level security;
drop policy if exists promos_admin on public.codigos_promocionales;
create policy promos_admin on public.codigos_promocionales for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
grant select, insert, update, delete on public.codigos_promocionales to authenticated;

create or replace function public.pedido_promo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.codigo_promo <> '' then
    update public.codigos_promocionales set usos = usos + 1 where codigo = upper(new.codigo_promo);
  end if;
  return new;
end; $$;
drop trigger if exists pedido_promo_t on public.pedidos_log;
create trigger pedido_promo_t after insert on public.pedidos_log
  for each row execute function public.pedido_promo();

-- Los codigos NO son legibles: el cliente solo puede validar uno que ya conoce.
create or replace function public.validar_codigo(p_codigo text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('codigo', c.codigo, 'tipo', c.tipo, 'valor', c.valor, 'producto_id', c.producto_id)
  from public.codigos_promocionales c
  where c.codigo = upper(trim(p_codigo)) and c.activo
    and (c.vence is null or c.vence > now())
    and (c.usos_max is null or c.usos < c.usos_max)
  limit 1;
$$;

-- 3. SEGUIMIENTO PUBLICO (sin datos personales) -------------------------
create or replace function public.seguimiento(p_codigo text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'codigo', p.codigo, 'estado', p.estado, 'historial', p.historial,
    'nota', p.nota_cliente, 'total', p.total, 'creado', p.creado_en,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('nombre', i->>'nombre', 'talla', i->>'talla', 'cantidad', i->'cantidad')), '[]'::jsonb)
              from jsonb_array_elements(p.items) i))
  from public.pedidos_log p where p.codigo = upper(trim(p_codigo)) limit 1;
$$;

grant execute on function public.validar_codigo(text), public.seguimiento(text) to anon, authenticated;

-- 4. MUSICA Y TEMPORADAS -----------------------------------------------
alter table public.configuracion_tienda
  add column if not exists musica_url text not null default '',
  add column if not exists musica_volumen numeric(3,2) not null default 0.25 check (musica_volumen between 0 and 1),
  add column if not exists musica_activa boolean not null default false,
  add column if not exists temporada text not null default 'auto'
    check (temporada in ('auto','ninguna','navidad','ano_nuevo','reyes','madre','padre','nino','confeti')),
  add column if not exists temporada_mensaje text not null default '';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ambiente', 'ambiente', true, 20971520,
        array['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/aac','audio/webm','audio/x-m4a'])
on conflict (id) do update set public = true, file_size_limit = 20971520,
  allowed_mime_types = array['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/aac','audio/webm','audio/x-m4a'];

drop policy if exists "ambiente_leer"   on storage.objects;
drop policy if exists "ambiente_subir"  on storage.objects;
drop policy if exists "ambiente_editar" on storage.objects;
drop policy if exists "ambiente_borrar" on storage.objects;
create policy "ambiente_leer"   on storage.objects for select using (bucket_id = 'ambiente');
create policy "ambiente_subir"  on storage.objects for insert to authenticated with check (bucket_id = 'ambiente' and public.es_admin());
create policy "ambiente_editar" on storage.objects for update to authenticated using (bucket_id = 'ambiente' and public.es_admin());
create policy "ambiente_borrar" on storage.objects for delete to authenticated using (bucket_id = 'ambiente' and public.es_admin());

-- 5. REALTIME: avisos de pedidos nuevos al administrador ----------------
do $$ begin
  begin alter publication supabase_realtime add table public.pedidos_log; exception when duplicate_object then null; end;
end $$;
