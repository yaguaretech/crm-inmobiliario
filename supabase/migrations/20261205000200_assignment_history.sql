-- A lead's reassignment is logged in its history, like a stage change: a system interaction
-- «Cambio de asesor» (fields = 'assignment') written by a trigger in the same transaction.
-- details = {"from_agent": {"id", "name"} | null, "to_agent": {"id", "name"} | null}: the name is
-- kept so the history still names someone who later left the agency (they leave /agents); it is
-- null only when the agent's user was deleted (see app.agent_ref).
-- It does not move leads.last_interaction_at: reassigning is not contact with the client.

alter table public.interaction_types drop constraint interaction_types_fields_check;
alter table public.interaction_types add constraint interaction_types_fields_check
  check (fields in ('none', 'amount', 'financing', 'stage_change', 'assignment'));

-- Existing organizations get the type; new ones get it from create_organization.
insert into public.interaction_types (org_id, key, name, position, fields, system)
select o.id, 'reasignacion', 'Cambio de asesor',
       coalesce((select max(t.position) + 1 from public.interaction_types t where t.org_id = o.id), 0),
       'assignment', true
from public.organizations o
on conflict (org_id, key) do nothing;

create or replace function app.create_organization(p_slug text, p_name text, p_branding jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  if p_branding is null or p_branding ->> 'display_name' is null
     or p_branding ->> 'primary' is null or p_branding ->> 'primary_ink' is null then
    raise exception 'branding needs display_name, primary and primary_ink' using errcode = '23514';
  end if;

  insert into public.organizations (slug, name, settings)
  values (lower(p_slug), p_name, jsonb_build_object('branding', p_branding))
  returning id into v_org;

  insert into public.stages (org_id, name, position, kind)
  select v_org, s.name, s.pos, s.kind
  from (values
    ('Nuevo', 0, 'open'),
    ('Contactado', 1, 'open'),
    ('Visita agendada', 2, 'open'),
    ('Visita hecha', 3, 'open'),
    ('Oferta', 4, 'open'),
    ('Cerrado', 5, 'won'),
    ('Perdido', 6, 'lost')
  ) as s (name, pos, kind);

  insert into public.interaction_types (org_id, key, name, position, fields, system)
  select v_org, t.key, t.name, t.pos, t.fields, t.system
  from (values
    ('nota', 'Nota', 0, 'none', false),
    ('llamada', 'Llamada', 1, 'none', false),
    ('mensaje', 'Mensaje', 2, 'none', false),
    ('visita', 'Visita', 3, 'none', false),
    ('presupuesto', 'Presupuesto', 4, 'amount', false),
    ('financiacion', 'Financiación', 5, 'financing', false),
    ('oferta', 'Oferta', 6, 'amount', false),
    ('cambio_etapa', 'Cambio de etapa', 7, 'stage_change', true),
    ('reasignacion', 'Cambio de asesor', 8, 'assignment', true)
  ) as t (key, name, pos, fields, system);

  insert into public.organization_modules (org_id, module_key, enabled)
  select v_org, k, false
  from unnest(array['aguavista', 'chatbot', 'meta_inbox', 'public_lots']) as k;

  return v_org;
end
$$;

create or replace function app.interactions_before_insert() returns trigger
language plpgsql set search_path = ''
as $$
declare
  t_fields text;
  d jsonb := coalesce(new.details, '{}'::jsonb);
  cur text := d ->> 'currency';
begin
  select fields into t_fields from public.interaction_types where id = new.type_id;
  if t_fields is null then  -- unknown, or of another organization (hidden by RLS)
    raise exception 'Tipo de interacción inválido' using errcode = '23514';
  end if;
  new.body := nullif(btrim(new.body), '');
  new.occurred_at := coalesce(new.occurred_at, now());  -- explicit null = now, as in the contract
  if app.is_user_request() then
    new.created_at := now();
  end if;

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
  elsif t_fields = 'assignment' then
    new.details := jsonb_build_object('from_agent', d -> 'from_agent', 'to_agent', d -> 'to_agent');
  else
    if cur is null or cur not in ('USD', 'PYG', 'ARS') then
      raise exception 'Elegí la moneda' using errcode = '23514';
    end if;
    if t_fields = 'amount' then
      if coalesce(jsonb_typeof(d -> 'amount'), '') <> 'number' or (d ->> 'amount')::numeric < 1 then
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

create or replace function app.interactions_bump_lead() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- A reassignment is not contact with the client: the lead must still show as unattended.
  if exists (select 1 from public.interaction_types t where t.id = new.type_id and t.fields = 'assignment') then
    return null;
  end if;
  update public.leads
  set last_interaction_at = new.occurred_at
  where id = new.lead_id
    and (last_interaction_at is null or last_interaction_at < new.occurred_at);
  return null;
end
$$;

-- {id, name} of an agent, or null when there is none. The id is always kept: when the agent's
-- user is deleted, the foreign key sets assigned_agent_id to null (this trigger runs) after
-- their profile is already gone, so the name is null but the history still says someone had it.
create function app.agent_ref(p_user uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select case when p_user is null then null
         else jsonb_build_object('id', p_user, 'name', (select p.full_name from public.profiles p where p.id = p_user)) end
$$;
revoke execute on function app.agent_ref(uuid) from public, anon, authenticated;

create function app.leads_log_assignment() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.interactions (org_id, lead_id, type_id, body, details, author_id, occurred_at)
  select new.org_id, new.id, t.id, null,
         jsonb_build_object('from_agent', app.agent_ref(old.assigned_agent_id), 'to_agent', app.agent_ref(new.assigned_agent_id)),
         auth.uid(), now()
  from public.interaction_types t
  where t.org_id = new.org_id and t.key = 'reasignacion';
  return null;
end
$$;

create trigger leads_assignment_changed after update of assigned_agent_id on public.leads
  for each row when (old.assigned_agent_id is distinct from new.assigned_agent_id)
  execute function app.leads_log_assignment();
