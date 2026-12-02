-- Module `aguavista`: where each unit of one development sits on its master plan.
-- Belongs to the module, not to the core catalog. Rows are invisible unless the
-- organization has the module on (the API also answers 404 with require_module).
-- The plan itself (image, sectors, financing plans) lives in organization_modules.config.

create table public.aguavista_lots (
  unit_id uuid primary key,
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  number text not null,
  block text not null,              -- manzana
  sector text not null,
  front_m numeric check (front_m is null or front_m > 0),
  features text[] not null default '{}',
  -- [[x, y], ...] normalized 0–1 over the plan image; null = not drawn yet.
  polygon jsonb check (polygon is null or jsonb_typeof(polygon) = 'array'),
  approximate boolean not null default false,
  foreign key (unit_id, org_id) references public.units (id, org_id) on delete cascade
);
create index aguavista_lots_org_idx on public.aguavista_lots (org_id);

alter table public.aguavista_lots enable row level security;

create policy "members read lots when the module is on" on public.aguavista_lots
  for select to authenticated
  using (org_id = (select app.org_id()) and (select app.has_module('aguavista')));
create policy "admins write lots when the module is on" on public.aguavista_lots
  for all to authenticated
  using (org_id = (select app.org_id()) and (select app.is_admin()) and (select app.has_module('aguavista')))
  with check (org_id = (select app.org_id()) and (select app.is_admin()) and (select app.has_module('aguavista')));

grant select, insert, update, delete on public.aguavista_lots to authenticated;

-- PATCH /modules/aguavista/lots/{unit_id}: any member changes the lot status
-- (assumption pending confirmation). Units are otherwise admin-only, hence the function.
-- Raises no_data_found (P0002) when the lot is not visible: the API answers 404.
create function public.aguavista_set_lot_status(p_unit_id uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_org uuid := app.org_id();
begin
  if v_org is null or not app.has_module('aguavista') then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_status is null or p_status not in ('disponible', 'reservado', 'vendido') then
    raise exception 'Estado inválido' using errcode = '23514';
  end if;
  update public.units u
  set status = p_status
  from public.aguavista_lots l
  where l.unit_id = u.id and u.id = p_unit_id and u.org_id = v_org and l.org_id = v_org;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
end
$$;

revoke execute on function public.aguavista_set_lot_status(uuid, text) from public, anon;
grant execute on function public.aguavista_set_lot_status(uuid, text) to authenticated;
