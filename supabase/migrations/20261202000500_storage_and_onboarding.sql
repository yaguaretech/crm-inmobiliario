-- Storage: one private bucket, one folder per organization (`<org_id>/...`).
-- Members read their organization's files; admins upload and replace them.

insert into storage.buckets (id, name, public)
values ('org-files', 'org-files', false)
on conflict (id) do nothing;

create policy "members read their organization's files" on storage.objects
  for select to authenticated
  using (bucket_id = 'org-files' and (storage.foldername(name))[1] = (select app.org_id())::text);

create policy "admins upload to their organization's folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'org-files' and (storage.foldername(name))[1] = (select app.org_id())::text and (select app.is_admin()));

create policy "admins replace their organization's files" on storage.objects
  for update to authenticated
  using (bucket_id = 'org-files' and (storage.foldername(name))[1] = (select app.org_id())::text and (select app.is_admin()));

create policy "admins delete their organization's files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'org-files' and (storage.foldername(name))[1] = (select app.org_id())::text and (select app.is_admin()));

-- ───────── onboarding (service role only) ─────────
-- Adding a real estate agency is data, not a deploy:
--   select app.create_organization('slug', 'Nombre', '{"display_name": ..., "primary": ..., "primary_ink": ...}');
--   -- invite the first admin with a magic link (Supabase Auth), then:
--   select app.add_member('<org_id>', '<auth user id>', 'admin', 'Nombre Apellido', 'email@...');
--   -- optional modules start off:
--   update organization_modules set enabled = true, config = '{...}' where org_id = ... and module_key = '...';

create function app.create_organization(p_slug text, p_name text, p_branding jsonb)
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
    ('cambio_etapa', 'Cambio de etapa', 7, 'stage_change', true)
  ) as t (key, name, pos, fields, system);

  insert into public.organization_modules (org_id, module_key, enabled)
  select v_org, k, false
  from unnest(array['aguavista', 'chatbot', 'meta_inbox', 'public_lots']) as k;

  return v_org;
end
$$;

create function app.add_member(p_org uuid, p_user uuid, p_role text, p_full_name text, p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (p_user, p_full_name, p_email)
  on conflict (id) do update set full_name = excluded.full_name, email = excluded.email;

  insert into public.memberships (org_id, user_id, role, active)
  values (p_org, p_user, p_role, true)
  on conflict (org_id, user_id) do update set role = excluded.role, active = true;
end
$$;

revoke execute on function app.create_organization(text, text, jsonb) from public, anon, authenticated;
revoke execute on function app.add_member(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function app.create_organization(text, text, jsonb), app.add_member(uuid, uuid, text, text, text) to service_role;
