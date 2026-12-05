-- A lead can only be assigned to an active member of its organization.
-- The foreign key (org_id, assigned_agent_id) → memberships only checks that the person was
-- ever a member: someone who left (active = false) could still get new leads. Leads that were
-- already theirs keep the assignment (the admin reassigns them); only new assignments are checked.
-- Raises foreign_key_violation (23503), like assigning someone of another organization: the API answers 422.

create or replace function app.leads_before_write() returns trigger
language plpgsql set search_path = ''
as $$
declare
  caller_role text := app.org_role();  -- null for the service role and migrations
  user_request boolean := app.is_user_request();
begin
  if tg_op = 'INSERT' then
    if new.stage_id is null then
      select s.id into new.stage_id from public.stages s
      where s.org_id = new.org_id order by s.position limit 1;
    end if;
    if caller_role = 'agent' then
      new.assigned_agent_id := auth.uid();
    end if;
    if user_request then
      new.created_by := auth.uid();
      new.created_at := now();
      new.updated_at := now();
      new.last_interaction_at := null;  -- only interactions move it
    end if;
    perform app.check_assignable(new.org_id, new.assigned_agent_id);
    return new;
  end if;

  if new.org_id <> old.org_id or new.client_id <> old.client_id then
    raise exception 'org_id and client_id cannot change' using errcode = '42501';
  end if;
  if caller_role = 'agent' and new.assigned_agent_id is distinct from old.assigned_agent_id then
    raise exception 'Solo un admin puede reasignar leads' using errcode = '42501';
  end if;
  if new.assigned_agent_id is distinct from old.assigned_agent_id then
    perform app.check_assignable(new.org_id, new.assigned_agent_id);
  end if;
  if user_request then
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.created_via := old.created_via;
    new.last_interaction_at := old.last_interaction_at;
  end if;
  new.updated_at := now();
  return new;
end
$$;

-- SECURITY INVOKER: members read the memberships of their organization (RLS), which is all
-- this needs; the service role and the owner read them all.
create function app.check_assignable(p_org uuid, p_user uuid) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if p_user is not null and not exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = p_user and m.active
  ) then
    raise exception 'Asesor inválido: no es un miembro activo de la inmobiliaria' using errcode = '23503';
  end if;
end
$$;

revoke execute on function app.check_assignable(uuid, uuid) from public, anon;
grant execute on function app.check_assignable(uuid, uuid) to authenticated, service_role;
