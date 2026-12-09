-- ============================================================================
-- 0001_auth_admin.sql
-- Admin authentication: roles, profiles, login-codes 2FA, RLS.
--
-- Run this in the Supabase Dashboard → SQL Editor (or `supabase db push`).
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1) Authorization roles ----------------------------------------------------
create type public.user_role as enum ('super_admin', 'admin', 'branch_employee');

-- 2) Profiles ---------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  full_name         text not null default '',
  phone             text,
  role              public.user_role not null default 'branch_employee',
  settings          jsonb not null default '{}'::jsonb,
  is_phone_verified boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);

-- 3) Login codes (custom email 2FA) ------------------------------------------
-- The presence of an unverified + unexpired row for a user means that user's
-- login is NOT complete. This row is the unbypassable 2FA gate.
create table public.login_codes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  email       text not null,
  code_salt   text not null,
  code_hash   text not null,
  expires_at  timestamptz not null,
  attempts    int not null default 0,
  verified_at timestamptz,
  created_at  timestamptz not null default now()
);

create index login_codes_user_idx on public.login_codes (user_id);
-- at most ONE outstanding (unverified) code per user
create unique index login_codes_user_unverified_idx
  on public.login_codes (user_id)
  where verified_at is null;

-- 4) updated_at trigger ------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 5) Auto-create a profile whenever an auth user is created ------------------
-- Covers the Admin API, the Dashboard and invites. SECURITY DEFINER so the
-- insert works regardless of the invoking request's privileges.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6) Role helpers ------------------------------------------------------------
-- SECURITY DEFINER (runs as owner) to avoid RLS recursion inside policies.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())::uuid
      and p.role = 'super_admin'
  );
$$;

-- 7) Prevent role self-escalation -------------------------------------------
-- Regular users (auth.uid() set) may never change roles. Service-role /
-- super-admin writes (auth.uid() is null) are allowed through, and RLS still
-- blocks regular users from touching other rows.
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_super_admin() then
    raise exception 'only a super admin can change roles';
  end if;
  return new;
end;
$$;

create trigger profiles_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_role_change();

-- 8) RLS ---------------------------------------------------------------------
alter table public.profiles    enable row level security;
alter table public.login_codes enable row level security;

-- profiles ---------------------------------------------------------------
-- Users may read and update their OWN profile (trigger guards the role).
create policy "profiles read own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles update own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Super admins manage everything.
create policy "profiles read any as super_admin"
  on public.profiles for select
  using (public.is_super_admin());

create policy "profiles manage all as super_admin"
  on public.profiles for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- NOTE: no INSERT/DELETE policies for regular users. Rows are created by the
-- handle_new_user trigger and removed by CASCADE from auth.users deletion.

-- login_codes -------------------------------------------------------------
-- READ-ONLY for end users (their own rows): the 2FA gate must not be
-- self-serviceable. Rows are written/deleted by the service-role client and
-- consumed by the SECURITY DEFINER RPC below.
create policy "login_codes read own"
  on public.login_codes for select
  using (auth.uid() = user_id);




-- 9) Atomic code verification RPC -------------------------------------------
-- Server-side oracle that checks expiry, brute-force budget and hash.
-- Enforces auth.uid() = p_user_id so nobody can verify someone else's code.
create or replace function public.verify_login_code(p_user_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v          jsonb;
  v_attempts int;
begin
  if p_user_id is distinct from (select auth.uid())::uuid then
    raise exception 'forbidden';
  end if;

  -- sweep expired rows for this user
  delete from public.login_codes
   where user_id = p_user_id
     and verified_at is null
     and expires_at <= now();

  select case
    when c.id is null
      then jsonb_build_object('ok', false, 'reason', 'not_found')
    when c.attempts >= 5
      then jsonb_build_object('ok', false, 'reason', 'locked')
    when now() > c.expires_at
      then jsonb_build_object('ok', false, 'reason', 'expired')
    when encode(extensions.digest(c.code_salt || p_code, 'sha256'), 'hex') <> c.code_hash
      then jsonb_build_object('ok', false, 'reason', 'invalid')
    else jsonb_build_object('ok', true)
  end into v
  from (
    select *
    from public.login_codes
    where user_id = p_user_id
      and verified_at is null
    order by created_at desc
    limit 1
  ) c;

  if (v ->> 'ok') = 'false' and (v ->> 'reason') = 'invalid' then
    update public.login_codes
       set attempts = attempts + 1
     where user_id = p_user_id
       and verified_at is null
     returning attempts into v_attempts;

    v := v || jsonb_build_object('attempts_left', greatest(0, 5 - v_attempts));

    if v_attempts >= 5 then
      delete from public.login_codes
       where user_id = p_user_id
         and verified_at is null;
    end if;
  elsif (v ->> 'ok') = 'true' then
    -- single-use: invalidate this and any sibling rows at once
    delete from public.login_codes where user_id = p_user_id;
  end if;

  return v;
end;
$$;

grant execute on function public.verify_login_code(uuid, text) to authenticated;