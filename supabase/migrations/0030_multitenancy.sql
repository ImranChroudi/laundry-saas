-- ============================================================================
-- 0030_multitenancy.sql
-- Multi-tenancy + Clerk identity.
--
-- Adds:
--   * organizations (tenant root)
--   * subscriptions (billing history per organization)
--   * branches.organization_id, profiles.organization_id, orders.organization_id
--   * profiles.clerk_id / password_hash / email / branch_id
--
-- Identity change: Clerk becomes the primary identity source.
--   * profiles.id is a standalone uuid (default gen_random_uuid()).
--   * The auth.users FK on profiles.id and the on_auth_user_created trigger
--     are removed.
--   * The other FKs that pointed at auth.users (branch_user_access.user_id,
--     branch_cash_log.created_by, branch_order_counter_audit.changed_by) are
--     re-pointed at profiles(id), otherwise Clerk users could not be inserted.
--
-- Auth methods per profile:
--   * Clerk ........... clerk_id is set (unique when present).
--   * Email/password .. password_hash is set (bcrypt via pgcrypto).
--   clerk_id is intentionally NULLABLE because your spec allows email/password
--   accounts that never touch Clerk. Uniqueness is enforced with a partial
--   unique index.
--
-- Existing data is backfilled into one "Default Organization".
--
-- NOTE: this migration intentionally does NOT rewrite the existing RLS
-- policies on branches/profiles/orders (you asked for new-table RLS only).
-- Those policies still use auth.uid(), which is NULL for Clerk users until
-- you wire Clerk -> Supabase third-party auth or update the policies. See the
-- follow-up note at the bottom of this file.
--
-- Apply AFTER 0029. Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) organizations
-- ---------------------------------------------------------------------------
create table if not exists public.organizations (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(btrim(name)) > 0),
  slug                text not null unique
                      check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  subscription_status text not null default 'trialing'
                      check (subscription_status in (
                        'trialing', 'active', 'past_due', 'canceled',
                        'unpaid', 'paused', 'incomplete', 'incomplete_expired'
                      )),
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2) subscriptions
-- ---------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null
                  references public.organizations(id) on delete cascade,
  plan_id         text not null,
  status          text not null default 'trialing'
                  check (status in (
                    'trialing', 'active', 'past_due', 'canceled',
                    'unpaid', 'paused', 'incomplete', 'incomplete_expired'
                  )),
  start_date      timestamptz not null default now(),
  end_date        timestamptz,
  created_at      timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

create index if not exists subscriptions_org_idx
  on public.subscriptions (organization_id);

create index if not exists subscriptions_status_idx
  on public.subscriptions (status);

-- ---------------------------------------------------------------------------
-- 3) New columns on existing tables
-- ---------------------------------------------------------------------------
alter table public.branches
  add column if not exists organization_id uuid;

alter table public.profiles
  add column if not exists organization_id uuid,
  add column if not exists clerk_id        text,
  add column if not exists password_hash   text,
  add column if not exists email           text,
  add column if not exists branch_id       uuid;

alter table public.orders
  add column if not exists organization_id uuid;

-- ---------------------------------------------------------------------------
-- 4) Decouple profiles from Supabase Auth (Clerk becomes primary)
-- ---------------------------------------------------------------------------
alter table public.profiles
  alter column id set default gen_random_uuid();

-- Remove the FK(s) from profiles.id to auth.users.
do $$
declare
  r record;
begin
  if to_regclass('auth.users') is null then
    return;
  end if;

  for r in
    select c.conname
    from pg_constraint c
    where c.conrelid  = 'public.profiles'::regclass
      and c.contype   = 'f'
      and c.confrelid = 'auth.users'::regclass
  loop
    execute format('alter table public.profiles drop constraint %I', r.conname);
  end loop;
end;
$$;

-- Remove the trigger/function that auto-created profiles for auth.users.
-- Wrapped so a locked-down project (no ownership of auth.*) can still migrate:
-- the trigger is ignored and the legacy function is left in place.
do $$
declare
  v_auth_users oid := to_regclass('auth.users');
  v_can_drop   boolean := v_auth_users is null;
begin
  if v_auth_users is not null then
    begin
      execute 'drop trigger if exists on_auth_user_created on auth.users';
      v_can_drop := true;
    exception
      when insufficient_privilege then
        raise notice 'Skipping auth.users trigger drop: insufficient privilege.';
    end;
  end if;

  if v_can_drop then
    execute 'drop function if exists public.handle_new_user()';
  end if;
end;
$$;

-- Re-point every remaining auth.users FK at profiles(id).
--   branch_user_access.user_id .......... on delete cascade
--   branch_cash_log.created_by .......... on delete set null
--   branch_order_counter_audit.changed_by on delete set null
do $$
declare
  r      record;
  v_on   text;
begin
  if to_regclass('auth.users') is null then
    return;
  end if;

  for r in
    select c.conname,
           c.conrelid::regclass as tbl,
           a.attname as col
    from pg_constraint c
    join pg_attribute a
      on a.attrelid = c.conrelid
     and a.attnum   = c.conkey[1]
    where c.contype   = 'f'
      and c.confrelid = 'auth.users'::regclass
      and c.conrelid <> 'public.profiles'::regclass
      -- Only application tables. `auth.*` tables (e.g. auth.identities) also
      -- reference auth.users but are owned by Supabase and must not be touched.
      and c.connamespace = 'public'::regnamespace
  loop
    v_on := case
      when r.tbl = 'public.branch_user_access'::regclass then 'cascade'
      else 'set null'
    end;

    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format(
      'alter table %s add constraint %I foreign key (%I) references public.profiles(id) on delete %s',
      r.tbl, r.conname, r.col, v_on
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) Backfill
-- ---------------------------------------------------------------------------

-- 5a) email from the legacy Supabase Auth users, where still available.
do $$
begin
  if to_regclass('auth.users') is not null then
    execute $q$
      update public.profiles p
      set email = u.email
      from auth.users u
      where u.id = p.id
        and p.email is null
        and u.email is not null
    $q$;
  end if;
end;
$$;

-- 5b) profiles.branch_id from branch_user_access when the user has exactly one.
update public.profiles p
set branch_id = x.branch_id
from (
  select user_id, (array_agg(branch_id))[1] as branch_id
  from public.branch_user_access
  group by user_id
  having count(*) = 1
) x
where x.user_id = p.id
  and p.branch_id is null;

-- 5c) One default organization for all existing rows.
do $$
declare
  v_org uuid;
begin
  select id into v_org
  from public.organizations
  order by created_at
  limit 1;

  if v_org is null then
    insert into public.organizations (name, slug, subscription_status)
    values ('Default Organization', 'default', 'active')
    returning id into v_org;
  end if;

  update public.branches
  set organization_id = v_org
  where organization_id is null;

  update public.profiles
  set organization_id = v_org
  where organization_id is null;
end;
$$;

-- 5d) orders inherit their branch's organization.
update public.orders o
set organization_id = b.organization_id
from public.branches b
where b.id = o.branch_id
  and o.organization_id is null;

-- ---------------------------------------------------------------------------
-- 6) NOT NULL + foreign keys
-- ---------------------------------------------------------------------------
alter table public.branches alter column organization_id set not null;
alter table public.profiles alter column organization_id set not null;
alter table public.orders   alter column organization_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'branches_organization_id_fkey'
      and conrelid = 'public.branches'::regclass
  ) then
    alter table public.branches
      add constraint branches_organization_id_fkey
      foreign key (organization_id)
      references public.organizations(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_organization_id_fkey'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_organization_id_fkey
      foreign key (organization_id)
      references public.organizations(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_organization_id_fkey'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_organization_id_fkey
      foreign key (organization_id)
      references public.organizations(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_branch_id_fkey'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_branch_id_fkey
      foreign key (branch_id)
      references public.branches(id) on delete set null;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) Indexes
-- ---------------------------------------------------------------------------
create index if not exists branches_org_idx on public.branches (organization_id);
create index if not exists profiles_org_idx on public.profiles (organization_id);
create index if not exists profiles_branch_idx on public.profiles (branch_id);
create index if not exists orders_org_idx on public.orders (organization_id);

-- One profile per Clerk user (ignoring email/password-only accounts).
create unique index if not exists profiles_clerk_id_key
  on public.profiles (clerk_id)
  where clerk_id is not null;

-- One profile per email inside an organization.
create unique index if not exists profiles_org_email_key
  on public.profiles (organization_id, lower(email))
  where email is not null;

-- ---------------------------------------------------------------------------
-- 8) Keep orders.organization_id consistent with their branch
-- ---------------------------------------------------------------------------
create or replace function public.set_order_organization()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  select b.organization_id
  into new.organization_id
  from public.branches b
  where b.id = new.branch_id;

  if new.organization_id is null then
    raise exception 'branch % has no organization', new.branch_id;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_set_organization on public.orders;
create trigger orders_set_organization
  before insert or update of branch_id on public.orders
  for each row execute function public.set_order_organization();

-- ---------------------------------------------------------------------------
-- 9) Optional email/password auth helpers (bcrypt, never plaintext)
-- ---------------------------------------------------------------------------
create or replace function public.set_profile_password(
  p_profile_id uuid,
  p_password   text
)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if p_password is null or length(p_password) < 8 then
    raise exception 'password must be at least 8 characters';
  end if;

  update public.profiles
  set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 12)),
      updated_at    = now()
  where id = p_profile_id;

  if not found then
    raise exception 'profile % not found', p_profile_id;
  end if;
end;
$$;

create or replace function public.verify_profile_password(
  p_email    text,
  p_password text
)
returns uuid
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select p.id
  from public.profiles p
  where lower(p.email) = lower(p_email)
    and p.password_hash is not null
    and p.password_hash = extensions.crypt(p_password, p.password_hash)
  limit 1;
$$;

-- Login runs server-side with the service role; never expose these to clients.
revoke all on function public.set_profile_password(uuid, text)   from public;
revoke all on function public.verify_profile_password(text, text) from public;
revoke all on function public.set_profile_password(uuid, text)   from anon, authenticated;
revoke all on function public.verify_profile_password(text, text) from anon, authenticated;
grant execute on function public.set_profile_password(uuid, text)   to service_role;
grant execute on function public.verify_profile_password(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 10) RLS for the new tables only
-- ---------------------------------------------------------------------------
create or replace function public.current_clerk_id()
returns text
language sql
stable
as $$
  select nullif(auth.jwt() ->> 'sub', '');
$$;

create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.organization_id
  from public.profiles p
  where p.clerk_id = public.current_clerk_id()
  limit 1;
$$;

create or replace function public.is_org_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.clerk_id = public.current_clerk_id()
      and p.role in ('super_admin', 'admin')
      and p.organization_id = public.current_org_id()
  );
$$;

alter table public.organizations enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "organizations members read" on public.organizations;
create policy "organizations members read"
  on public.organizations for select
  to authenticated
  using (id = public.current_org_id());

drop policy if exists "organizations admins update" on public.organizations;
create policy "organizations admins update"
  on public.organizations for update
  to authenticated
  using (id = public.current_org_id() and public.is_org_admin())
  with check (id = public.current_org_id());

drop policy if exists "subscriptions members read" on public.subscriptions;
create policy "subscriptions members read"
  on public.subscriptions for select
  to authenticated
  using (organization_id = public.current_org_id());

-- No INSERT/UPDATE/DELETE policies: billing writes go through service_role.

-- ---------------------------------------------------------------------------
-- 11) Grants
-- ---------------------------------------------------------------------------
-- The base migration relied on Supabase default privileges, but the API
-- returned 42501 "permission denied for table profiles" on this project.
-- These grants fix that for every existing table and for future ones.
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public
  to authenticated;
grant all privileges on all tables in schema public
  to service_role;
grant usage, select on all sequences in schema public
  to authenticated, service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant all on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;

-- ============================================================================
-- FOLLOW-UP — handled by 0031_clerk_auth.sql
-- ----------------------------------------------------------------------------
-- The existing policies on branches/profiles/orders/etc. still authorize via
-- auth.uid(), which is NULL for Clerk users. 0031 replaces auth.uid() with
-- public.current_profile_id() (which resolves profiles.clerk_id from the Clerk
-- JWT `sub` claim) in every affected function and policy. Apply 0031 after
-- this file; it is safe to re-run.
--
-- Also consider adding organization_id to customers, employees, services,
-- expenses and attendance later, or deriving tenant scope through branches.
-- ============================================================================
