-- Tenancy: organizations, optional modules, memberships and the JWT hook.
-- See docs/adr/001-multi-tenant.md. Every business table carries org_id and is filtered by
-- RLS with app.org_id(), which only trusts the token's org_id claim when the user still
-- holds an active membership in that organization.

create schema if not exists app;
comment on schema app is 'Helpers for RLS and onboarding. Not exposed through the Data API.';

-- ───────── organizations ─────────

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$' and slug not in ('www', 'app', 'crm', 'api')),
  name text not null check (btrim(name) <> ''),
  -- {"branding": Branding, "limits": {...}}. Branding follows the contract's Branding schema.
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default now()
);

-- Optional modules. Specific features of one customer live here, never in the core.
create table public.organization_modules (
  org_id uuid not null references public.organizations (id) on delete cascade,
  module_key text not null check (module_key in ('aguavista', 'chatbot', 'meta_inbox', 'public_lots')),
  enabled boolean not null default false,
  -- Public config of the module, returned by /me (e.g. the Aguavista master plan).
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (org_id, module_key)
);

-- ───────── people ─────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (btrim(full_name) <> ''),
  email text not null,
  created_at timestamptz not null default now()
);

create table public.memberships (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('admin', 'agent')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
-- The token carries one organization, so a user has one active membership at a time.
create unique index memberships_one_active_per_user on public.memberships (user_id) where active;

-- Yaguaretech staff. Managed with the service role only; no policy gives access to it.
create table public.superadmins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ───────── RLS helpers ─────────
-- SECURITY DEFINER so they can read memberships whatever its policies say. Policies call
-- them as `(select app.org_id())` so Postgres evaluates them once per statement.

create function app.org_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.org_id
  from public.memberships m
  where m.user_id = auth.uid()
    and m.active
    and m.org_id = nullif(auth.jwt() ->> 'org_id', '')::uuid
$$;

create function app.org_role() returns text
language sql stable security definer set search_path = ''
as $$
  select m.role
  from public.memberships m
  where m.user_id = auth.uid()
    and m.active
    and m.org_id = nullif(auth.jwt() ->> 'org_id', '')::uuid
$$;

create function app.is_admin() returns boolean
language sql stable set search_path = ''
as $$ select coalesce(app.org_role() = 'admin', false) $$;

create function app.has_module(p_key text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_modules om
    where om.org_id = app.org_id() and om.module_key = p_key and om.enabled
  )
$$;

-- ───────── JWT: Custom Access Token Hook ─────────
-- Enable it in Authentication → Hooks (or supabase/config.toml). It adds `org_id` and
-- `org_role`. Not `role`: Supabase uses that claim for the Postgres role (authenticated).

create function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  claims jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  m record;
begin
  select org_id, role into m
  from public.memberships
  where user_id = (event ->> 'user_id')::uuid and active;

  if m.org_id is null then
    claims := claims - 'org_id' - 'org_role';
  else
    claims := claims || jsonb_build_object('org_id', m.org_id::text, 'org_role', m.role);
  end if;
  return jsonb_set(event, '{claims}', claims);
end
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant select on table public.memberships to supabase_auth_admin;

-- ───────── public branding (login screen, no session) ─────────

create function public.organization_branding(p_slug text)
returns table (slug text, branding jsonb)
language sql stable security definer set search_path = ''
as $$
  select o.slug, coalesce(o.settings -> 'branding', '{}'::jsonb)
  from public.organizations o
  where o.slug = lower(p_slug)
$$;

-- ───────── grants and RLS ─────────

revoke all on schema app from public;
grant usage on schema app to anon, authenticated, service_role;
revoke execute on all functions in schema app from public;
grant execute on function app.org_id(), app.org_role(), app.is_admin(), app.has_module(text) to authenticated, service_role;
revoke execute on function public.organization_branding(text) from public;
grant execute on function public.organization_branding(text) to anon, authenticated, service_role;

alter table public.organizations enable row level security;
alter table public.organization_modules enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.superadmins enable row level security;

create policy "members read their organization" on public.organizations
  for select to authenticated using (id = (select app.org_id()));

create policy "members read their modules" on public.organization_modules
  for select to authenticated using (org_id = (select app.org_id()));

create policy "members read memberships of their organization" on public.memberships
  for select to authenticated using (org_id = (select app.org_id()));

create policy "auth admin reads memberships for the JWT hook" on public.memberships
  for select to supabase_auth_admin using (true);

create policy "members read profiles of their organization" on public.profiles
  for select to authenticated using (
    id = (select auth.uid())
    or exists (
      select 1 from public.memberships m
      where m.user_id = profiles.id and m.org_id = (select app.org_id())
    )
  );

-- Writes to these tables go through onboarding functions (service role), not the client.
grant select on public.organizations, public.organization_modules, public.profiles, public.memberships to authenticated;
