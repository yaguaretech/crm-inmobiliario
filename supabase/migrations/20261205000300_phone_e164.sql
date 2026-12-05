-- Client phones are normalized to E.164 with the agency's country, so the local and the
-- international form of the same number are one client: in Paraguay (595) `0982 000 222`,
-- `982 000 222`, `595982000222` and `+595 982 000 222` are all 595982000222.
--
-- - organizations.phone_country: the country calling code without "+" ("595", "54"), set at onboarding.
-- - app.normalize_phone(phone, country) is the only rule; the API compares through it too
--   (app.normalize_org_phone) and the mock (web/src/mocks/db.ts) mirrors it.
-- - Only Paraguay drops the trunk "0" and adds the code (also the "0" people keep after the code,
--   as in "+595 0981…"). Other countries (Argentina, with its mobile
--   "9" and local "15") and agencies without a country keep the digits as written, as before,
--   until there is a real agency there. "+…" and "00…" are international everywhere.
-- - clients.phone_normalized stops being a generated column (it cannot read the organization): a
--   trigger sets it on every insert and update. Existing agencies have no country yet, so nothing
--   changes for their clients until app.set_phone_country (end of this file) sets one.

alter table public.organizations add column phone_country text
  check (phone_country ~ '^[1-9][0-9]{0,2}$');

create function app.normalize_phone(p_phone text, p_country text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  raw text := btrim(coalesce(p_phone, ''));
  d text := regexp_replace(raw, '\D', '', 'g');
begin
  if raw like '+%' then
    null;                           -- already international
  elsif d like '00%' then
    d := substr(d, 3);              -- international dialing prefix
  elsif p_country = '595' then
    if not (d like '595%' and length(d) >= 11) then
      return '595' || regexp_replace(d, '^0+', '');  -- local: drop the trunk 0, add the code
    end if;                         -- else international, written without "+"
  else
    return d;
  end if;
  -- International. People often keep the local 0 after the code ("+595 0981…", "+595 (0)981…").
  if p_country = '595' and d like '5950%' then
    return '595' || regexp_replace(substr(d, 4), '^0+', '');
  end if;
  return d;
end
$$;

-- The caller's agency (API lookups: duplicate check, ?phone=).
create function app.normalize_org_phone(p_phone text) returns text
language sql stable set search_path = ''
as $$
  select app.normalize_phone(p_phone, (select o.phone_country from public.organizations o where o.id = app.org_id()))
$$;

revoke execute on function app.normalize_phone(text, text), app.normalize_org_phone(text) from public, anon;
grant execute on function app.normalize_phone(text, text), app.normalize_org_phone(text) to authenticated, service_role;

alter table public.clients alter column phone_normalized drop expression;

-- SECURITY DEFINER: reads the client's own organization even when RLS would hide it (the
-- service role, imports); it only reads phone_country.
create function app.clients_normalize_phone() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.phone_normalized := app.normalize_phone(
    new.phone, (select o.phone_country from public.organizations o where o.id = new.org_id));
  return new;
end
$$;

create trigger clients_normalize_phone before insert or update on public.clients
  for each row execute function app.clients_normalize_phone();

-- Onboarding takes the country (optional, so existing calls keep working).
drop function app.create_organization(text, text, jsonb);
create function app.create_organization(p_slug text, p_name text, p_branding jsonb, p_phone_country text default null)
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

  insert into public.organizations (slug, name, settings, phone_country)
  values (lower(p_slug), p_name, jsonb_build_object('branding', p_branding), p_phone_country)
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

revoke execute on function app.create_organization(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function app.create_organization(text, text, jsonb, text) to service_role;

-- Setting or changing an agency's country (service role):
--   select * from app.set_phone_country('<org_id>', '595');
-- recomputes its clients. Where two would end up with the same number, one keeps it (the one
-- already stored that way, else the oldest) and the others keep their old value; the function
-- returns those, to merge them by hand (editing one of them answers 409 until then).
-- New agencies get the country in create_organization and need none of this.
create function app.set_phone_country(p_org uuid, p_country text)
returns table (client_id uuid, client_name text, client_phone text)
language plpgsql security definer set search_path = ''
as $$
begin
  update public.organizations set phone_country = p_country where id = p_org;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0002';
  end if;

  -- Re-saving a client runs clients_normalize_phone with the new country.
  update public.clients c set phone = c.phone
  from (
    select c2.id, row_number() over (
             partition by app.normalize_phone(c2.phone, p_country)
             order by c2.phone_normalized = app.normalize_phone(c2.phone, p_country) desc, c2.created_at, c2.id) as n
    from public.clients c2 where c2.org_id = p_org
  ) x
  where x.id = c.id and x.n = 1 and c.phone_normalized is distinct from app.normalize_phone(c.phone, p_country);

  return query
    select c.id, c.name, c.phone from public.clients c
    where c.org_id = p_org and c.phone_normalized is distinct from app.normalize_phone(c.phone, p_country)
    order by c.created_at, c.id;
end
$$;

revoke execute on function app.set_phone_country(uuid, text) from public, anon, authenticated;
grant execute on function app.set_phone_country(uuid, text) to service_role;
