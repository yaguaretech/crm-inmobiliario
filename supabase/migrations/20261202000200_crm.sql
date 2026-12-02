-- Clients, leads, stages and interactions.
-- Rules (same as web/src/mocks/handlers.ts and docs/api/openapi-v1.yaml):
-- - every member reads every client, lead and interaction of the organization
--   (assumption pending confirmation with the first customer);
-- - an agent edits only the leads assigned to them; only an admin reassigns;
-- - an agent who creates a lead is always assigned to it;
-- - client phone is unique per organization (normalized to digits);
-- - cross-organization references are impossible: foreign keys include org_id.

-- ───────── stages and interaction types (data, created at onboarding) ─────────

create table public.stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  position int not null,
  kind text not null check (kind in ('open', 'won', 'lost')),
  unique (id, org_id),
  unique (org_id, position) deferrable initially deferred
);

create table public.interaction_types (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  key text not null check (key ~ '^[a-z_]+$'),
  name text not null check (btrim(name) <> ''),
  position int not null,
  fields text not null check (fields in ('none', 'amount', 'financing', 'stage_change')),
  system boolean not null default false,
  unique (id, org_id),
  unique (org_id, key)
);

-- ───────── clients ─────────

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  phone text not null,
  phone_normalized text generated always as (regexp_replace(phone, '\D', '', 'g')) stored
    check (length(phone_normalized) >= 6),
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  -- The API answers 409 duplicate_phone on this constraint.
  constraint clients_org_phone_key unique (org_id, phone_normalized)
);
create index clients_org_name_idx on public.clients (org_id, lower(name));

-- ───────── leads ─────────
-- unit_id / development_id get their foreign keys in the catalog migration.

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  client_id uuid not null,
  unit_id uuid,
  development_id uuid,
  channel text not null check (channel in ('whatsapp', 'instagram', 'facebook', 'web', 'referido', 'otro')),
  operation text not null check (operation in ('compra', 'alquiler')),
  stage_id uuid not null,
  assigned_agent_id uuid,
  created_via text not null default 'formulario' check (created_via in ('formulario', 'ia', 'import')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_interaction_at timestamptz,
  unique (id, org_id),
  foreign key (client_id, org_id) references public.clients (id, org_id) on delete cascade,
  foreign key (stage_id, org_id) references public.stages (id, org_id),
  -- The assignee must be a member of the same organization.
  foreign key (org_id, assigned_agent_id) references public.memberships (org_id, user_id)
    on delete set null (assigned_agent_id)
);
create index leads_org_stage_idx on public.leads (org_id, stage_id);
create index leads_org_agent_idx on public.leads (org_id, assigned_agent_id);
create index leads_client_idx on public.leads (client_id);

-- ───────── interactions ─────────

create table public.interactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null default app.org_id() references public.organizations (id) on delete cascade,
  lead_id uuid not null,
  type_id uuid not null,
  body text,
  details jsonb not null default '{}'::jsonb,
  author_id uuid references public.profiles (id) on delete set null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (lead_id, org_id) references public.leads (id, org_id) on delete cascade,
  foreign key (type_id, org_id) references public.interaction_types (id, org_id)
);
create index interactions_lead_idx on public.interactions (org_id, lead_id, occurred_at desc);

-- ───────── triggers ─────────

create function app.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

create trigger clients_touch before update on public.clients
  for each row execute function app.touch_updated_at();

-- Defaults and permissions that RLS cannot express per column.
-- Raises insufficient_privilege (42501): the API answers 403.
create function app.leads_before_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  caller_role text := app.org_role();  -- null for the service role and migrations
begin
  if tg_op = 'INSERT' then
    if new.stage_id is null then
      select s.id into new.stage_id from public.stages s
      where s.org_id = new.org_id order by s.position limit 1;
    end if;
    if caller_role = 'agent' then
      new.assigned_agent_id := auth.uid();
    end if;
    if caller_role is not null then
      new.created_by := auth.uid();
    end if;
    return new;
  end if;

  if new.org_id <> old.org_id or new.client_id <> old.client_id then
    raise exception 'org_id and client_id cannot change' using errcode = '42501';
  end if;
  if caller_role = 'agent' and new.assigned_agent_id is distinct from old.assigned_agent_id then
    raise exception 'Solo un admin puede reasignar leads' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger leads_before_insert before insert on public.leads
  for each row execute function app.leads_before_write();
create trigger leads_before_update before update on public.leads
  for each row execute function app.leads_before_write();

-- A stage change is logged as a system interaction in the same transaction.
create function app.leads_log_stage_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.interactions (org_id, lead_id, type_id, body, details, author_id, occurred_at)
  select new.org_id, new.id, t.id, null,
         jsonb_build_object('from_stage_id', old.stage_id, 'to_stage_id', new.stage_id),
         auth.uid(), now()
  from public.interaction_types t
  where t.org_id = new.org_id and t.key = 'cambio_etapa';
  return null;
end
$$;

create trigger leads_stage_changed after update of stage_id on public.leads
  for each row when (old.stage_id is distinct from new.stage_id)
  execute function app.leads_log_stage_change();

-- `details` must match the type's `fields` and is stored clean (no extra keys).
-- Raises check_violation (23514): the API answers 422.
create function app.interactions_before_insert() returns trigger
language plpgsql set search_path = ''
as $$
declare
  t_fields text;
  d jsonb := coalesce(new.details, '{}'::jsonb);
  cur text := d ->> 'currency';
begin
  select fields into t_fields from public.interaction_types where id = new.type_id;
  new.body := nullif(btrim(new.body), '');

  if new.occurred_at > now() + interval '1 minute' then
    raise exception 'La fecha no puede ser futura' using errcode = '23514';
  end if;

  if t_fields = 'none' then
    if new.body is null then
      raise exception 'Escribí qué pasó' using errcode = '23514';
    end if;
    new.details := '{}'::jsonb;
  elsif t_fields = 'stage_change' then
    new.details := jsonb_build_object('from_stage_id', d -> 'from_stage_id', 'to_stage_id', d -> 'to_stage_id');
  else
    if cur is null or cur not in ('USD', 'PYG', 'ARS') then
      raise exception 'Elegí la moneda' using errcode = '23514';
    end if;
    if t_fields = 'amount' then
      if jsonb_typeof(d -> 'amount') <> 'number' or (d ->> 'amount')::numeric < 1 then
        raise exception 'Cargá un monto mayor a cero' using errcode = '23514';
      end if;
      new.details := jsonb_build_object('amount', d -> 'amount', 'currency', cur);
    elsif t_fields = 'financing' then
      if coalesce(jsonb_typeof(d -> 'down_payment'), '') <> 'number' or (d ->> 'down_payment')::numeric < 0
         or coalesce(jsonb_typeof(d -> 'installments'), '') <> 'number' or (d ->> 'installments')::numeric < 1
         or coalesce(jsonb_typeof(d -> 'installment'), '') <> 'number' or (d ->> 'installment')::numeric < 1 then
        raise exception 'Completá anticipo, cantidad de cuotas y valor de la cuota' using errcode = '23514';
      end if;
      new.details := jsonb_build_object(
        'plan_name', nullif(btrim(d ->> 'plan_name'), ''),
        'down_payment', d -> 'down_payment',
        'installments', round((d ->> 'installments')::numeric)::int,
        'installment', d -> 'installment',
        'currency', cur
      );
    end if;
  end if;
  return new;
end
$$;

create trigger interactions_before_insert before insert on public.interactions
  for each row execute function app.interactions_before_insert();

-- Keeps leads.last_interaction_at at the most recent occurred_at.
create function app.interactions_bump_lead() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.leads
  set last_interaction_at = new.occurred_at
  where id = new.lead_id
    and (last_interaction_at is null or last_interaction_at < new.occurred_at);
  return null;
end
$$;

create trigger interactions_bump_lead after insert on public.interactions
  for each row execute function app.interactions_bump_lead();

-- ───────── RLS ─────────

alter table public.stages enable row level security;
alter table public.interaction_types enable row level security;
alter table public.clients enable row level security;
alter table public.leads enable row level security;
alter table public.interactions enable row level security;

create policy "members read stages" on public.stages
  for select to authenticated using (org_id = (select app.org_id()));

create policy "members read interaction types" on public.interaction_types
  for select to authenticated using (org_id = (select app.org_id()));

create policy "members read clients" on public.clients
  for select to authenticated using (org_id = (select app.org_id()));
create policy "members create clients" on public.clients
  for insert to authenticated with check (org_id = (select app.org_id()));
create policy "members edit clients" on public.clients
  for update to authenticated
  using (org_id = (select app.org_id())) with check (org_id = (select app.org_id()));
create policy "admins delete clients" on public.clients
  for delete to authenticated using (org_id = (select app.org_id()) and (select app.is_admin()));

create policy "members read leads" on public.leads
  for select to authenticated using (org_id = (select app.org_id()));
create policy "members create leads" on public.leads
  for insert to authenticated with check (org_id = (select app.org_id()));
create policy "admins and the assigned agent edit leads" on public.leads
  for update to authenticated
  using (org_id = (select app.org_id()) and ((select app.is_admin()) or assigned_agent_id = (select auth.uid())))
  with check (org_id = (select app.org_id()));
create policy "admins delete leads" on public.leads
  for delete to authenticated using (org_id = (select app.org_id()) and (select app.is_admin()));

create policy "members read interactions" on public.interactions
  for select to authenticated using (org_id = (select app.org_id()));
-- Same permission as editing the lead; system types (stage change) only come from triggers.
create policy "admins and the assigned agent log interactions" on public.interactions
  for insert to authenticated with check (
    org_id = (select app.org_id())
    and author_id = (select auth.uid())
    and exists (
      select 1 from public.leads l
      where l.id = lead_id and l.org_id = interactions.org_id
        and ((select app.is_admin()) or l.assigned_agent_id = (select auth.uid()))
    )
    and exists (
      select 1 from public.interaction_types t
      where t.id = type_id and t.org_id = interactions.org_id and not t.system
    )
  );
-- The history is append-only: no update or delete policies.

grant select on public.stages, public.interaction_types to authenticated;
grant select, insert, update, delete on public.clients, public.leads to authenticated;
grant select, insert on public.interactions to authenticated;
