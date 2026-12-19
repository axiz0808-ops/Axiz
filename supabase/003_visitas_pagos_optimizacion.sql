-- =====================================================================
-- AXIZ · Parte 3: visitas, pago opcional, soporte, optimizacion y seguridad
-- =====================================================================

-- 1. Pedidos: el cliente indica si ya pago o pagara por WhatsApp
alter table public.pedidos_log add column if not exists pago_informado boolean not null default false;

-- 2. Ajustes de la tienda
alter table public.configuracion_tienda
  add column if not exists sonidos_activos boolean not null default true,
  add column if not exists soporte_whatsapp text not null default '584120106247';

-- 3. Contador de visitas (sin datos personales: id aleatorio por navegador)
create table if not exists public.visitas (
  id          bigint generated always as identity primary key,
  creado_en   timestamptz not null default now(),
  visitante   text not null check (visitante ~ '^[a-z0-9-]{8,40}$'),
  tipo        text not null check (tipo in ('visita','carrito','checkout')),
  origen      text not null default 'directo' check (char_length(origen) <= 40),
  dispositivo text not null default 'otro' check (dispositivo in ('movil','escritorio','tablet','otro'))
);
create index if not exists visitas_fecha_idx on public.visitas (creado_en);
alter table public.visitas enable row level security;
drop policy if exists visitas_insertar on public.visitas;
drop policy if exists visitas_leer on public.visitas;
create policy visitas_insertar on public.visitas for insert to anon, authenticated with check (true);
create policy visitas_leer on public.visitas for select to authenticated using ((select public.es_admin()));
grant insert on public.visitas to anon, authenticated;
grant select on public.visitas to authenticated;

create or replace function public.resumen_visitas(p_dias integer default 14)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb; d integer; hoy date := (now() at time zone 'America/Caracas')::date; desde timestamptz;
begin
  if not public.es_admin() then raise exception 'no autorizado'; end if;
  d := greatest(1, least(coalesce(p_dias, 14), 90));
  desde := now() - make_interval(days => d);
  select jsonb_build_object(
    'hoy',           (select count(*) from public.visitas where tipo = 'visita' and (creado_en at time zone 'America/Caracas')::date = hoy),
    'hoy_unicos',    (select count(distinct visitante) from public.visitas where tipo = 'visita' and (creado_en at time zone 'America/Caracas')::date = hoy),
    'total',         (select count(*) from public.visitas where tipo = 'visita'),
    'total_unicos',  (select count(distinct visitante) from public.visitas where tipo = 'visita'),
    'dias', (select coalesce(jsonb_agg(jsonb_build_object('dia', t.dia, 'visitas', t.v, 'unicos', t.u) order by t.dia), '[]'::jsonb)
             from (select g::date as dia, coalesce(x.v, 0) as v, coalesce(x.u, 0) as u
                   from generate_series(hoy - (d - 1), hoy, interval '1 day') g
                   left join (select (creado_en at time zone 'America/Caracas')::date as dia, count(*) as v, count(distinct visitante) as u
                              from public.visitas where tipo = 'visita' group by 1) x on x.dia = g::date) t),
    'origenes', (select coalesce(jsonb_agg(jsonb_build_object('origen', o.origen, 'n', o.n) order by o.n desc), '[]'::jsonb)
                 from (select origen, count(distinct visitante) as n from public.visitas
                       where tipo = 'visita' and creado_en >= desde group by 1 order by 2 desc limit 8) o),
    'dispositivos', (select coalesce(jsonb_agg(jsonb_build_object('dispositivo', o.dispositivo, 'n', o.n) order by o.n desc), '[]'::jsonb)
                     from (select dispositivo, count(distinct visitante) as n from public.visitas
                           where tipo = 'visita' and creado_en >= desde group by 1) o),
    'embudo', jsonb_build_object(
      'visitantes', (select count(distinct visitante) from public.visitas where tipo = 'visita'   and creado_en >= desde),
      'carrito',    (select count(distinct visitante) from public.visitas where tipo = 'carrito'  and creado_en >= desde),
      'checkout',   (select count(distinct visitante) from public.visitas where tipo = 'checkout' and creado_en >= desde),
      'pedidos',    (select count(*) from public.pedidos_log where creado_en >= desde))
  ) into r;
  return r;
end; $$;
revoke all on function public.resumen_visitas(integer) from public, anon;
grant execute on function public.resumen_visitas(integer) to authenticated;

-- 4. Politicas sin duplicados y con es_admin() evaluado una sola vez
drop policy if exists productos_leer  on public.productos;
drop policy if exists productos_admin on public.productos;
create policy productos_leer on public.productos for select using (activo = true or (select public.es_admin()));
create policy productos_ins  on public.productos for insert to authenticated with check ((select public.es_admin()));
create policy productos_upd  on public.productos for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy productos_del  on public.productos for delete to authenticated using ((select public.es_admin()));

drop policy if exists imagenes_leer  on public.producto_imagenes;
drop policy if exists imagenes_admin on public.producto_imagenes;
create policy imagenes_leer on public.producto_imagenes for select
  using ((select public.es_admin()) or exists (select 1 from public.productos p where p.id = producto_id and p.activo = true));
create policy imagenes_ins on public.producto_imagenes for insert to authenticated with check ((select public.es_admin()));
create policy imagenes_upd on public.producto_imagenes for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy imagenes_del on public.producto_imagenes for delete to authenticated using ((select public.es_admin()));

drop policy if exists config_leer  on public.configuracion_tienda;
drop policy if exists config_admin on public.configuracion_tienda;
create policy config_leer on public.configuracion_tienda for select using (true);
create policy config_ins  on public.configuracion_tienda for insert to authenticated with check ((select public.es_admin()));
create policy config_upd  on public.configuracion_tienda for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy config_del  on public.configuracion_tienda for delete to authenticated using ((select public.es_admin()));

drop policy if exists pedidos_admin on public.pedidos_log;
create policy pedidos_leer on public.pedidos_log for select to authenticated using ((select public.es_admin()));
create policy pedidos_upd  on public.pedidos_log for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy pedidos_del  on public.pedidos_log for delete to authenticated using ((select public.es_admin()));

-- 5. Indices de llaves foraneas
create index if not exists promos_producto_idx on public.codigos_promocionales (producto_id);
create index if not exists config_estrella_idx on public.configuracion_tienda (producto_estrella_id);

-- 6. Las funciones de trigger no deben poder llamarse desde la API
revoke execute on function public.pedido_promo(), public.pedido_antes(), public.tocar_actualizado_en() from public, anon, authenticated;
