-- Catalog: developments and units. Every member reads; only admins write.
-- Images live in Storage under `<org_id>/...`; tables keep the object path, the API
-- turns it into a URL.

create table public.developments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  city text not null,
  address text,
  status text,                      -- construction status, free text
  description text not null default '',
  financing text,
  cover_path text check (cover_path is null or cover_path like org_id::text || '/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id)
);
create index developments_org_name_idx on public.developments (org_id, lower(name));

create table public.units (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  development_id uuid,              -- null = resale outside a development
  code text not null,
  title text not null check (btrim(title) <> ''),
  kind text not null check (kind in ('lote', 'casa', 'departamento', 'duplex', 'monoambiente', 'local', 'oficina', 'deposito')),
  operation text not null check (operation in ('venta', 'alquiler')),
  status text not null default 'disponible' check (status in ('disponible', 'reservado', 'vendido')),
  city text not null,
  area_m2 numeric check (area_m2 is null or area_m2 > 0),
  price numeric check (price is null or price >= 0),
  currency text not null default 'USD' check (currency in ('USD', 'PYG', 'ARS')),
  cover_path text check (cover_path is null or cover_path like org_id::text || '/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, code),
  foreign key (development_id, org_id) references public.developments (id, org_id) on delete set null (development_id)
);
create index units_org_development_idx on public.units (org_id, development_id);

create trigger developments_system_columns before insert or update on public.developments
  for each row execute function app.system_columns();
create trigger units_system_columns before insert or update on public.units
  for each row execute function app.system_columns();

-- A lead's property of interest must belong to the same organization.
alter table public.leads
  add foreign key (unit_id, org_id) references public.units (id, org_id) on delete set null (unit_id),
  add foreign key (development_id, org_id) references public.developments (id, org_id) on delete set null (development_id);
create index leads_unit_idx on public.leads (unit_id) where unit_id is not null;
create index leads_development_idx on public.leads (development_id) where development_id is not null;

alter table public.developments enable row level security;
alter table public.units enable row level security;

create policy "members read developments" on public.developments
  for select to authenticated using (org_id = (select app.org_id()));
create policy "admins write developments" on public.developments
  for all to authenticated
  using (org_id = (select app.org_id()) and (select app.is_admin()))
  with check (org_id = (select app.org_id()) and (select app.is_admin()));

create policy "members read units" on public.units
  for select to authenticated using (org_id = (select app.org_id()));
create policy "admins write units" on public.units
  for all to authenticated
  using (org_id = (select app.org_id()) and (select app.is_admin()))
  with check (org_id = (select app.org_id()) and (select app.is_admin()));

grant select, insert, update, delete on public.developments, public.units to authenticated;
