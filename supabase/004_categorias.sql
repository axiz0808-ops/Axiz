-- Categorias de productos (editables desde el panel). Sin categorias por defecto.
create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 40),
  orden int not null default 0,
  activa boolean not null default true,
  creado_en timestamptz not null default now()
);
create unique index if not exists categorias_nombre_uq on public.categorias (lower(nombre));
alter table public.productos add column if not exists categoria_id uuid references public.categorias(id) on delete set null;
create index if not exists productos_categoria_idx on public.productos (categoria_id);
alter table public.categorias enable row level security;
grant select on public.categorias to anon, authenticated;
grant insert, update, delete on public.categorias to authenticated;
drop policy if exists categorias_leer on public.categorias;
drop policy if exists categorias_ins on public.categorias;
drop policy if exists categorias_upd on public.categorias;
drop policy if exists categorias_del on public.categorias;
create policy categorias_leer on public.categorias for select using (activa or (select public.es_admin()));
create policy categorias_ins on public.categorias for insert to authenticated with check ((select public.es_admin()));
create policy categorias_upd on public.categorias for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy categorias_del on public.categorias for delete to authenticated using ((select public.es_admin()));
do $$ begin alter publication supabase_realtime add table public.categorias; exception when duplicate_object then null; end $$;
