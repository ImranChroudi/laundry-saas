-- ============================================================================
-- 0003_auth_branches.sql
-- Branch management (admin) + many-to-many branch/employee access.
--
-- Design notes:
--  * No password column anywhere. Employees authenticate through Supabase Auth
--    (Option B); a branch is a business location, not an auth identity.
--  * `deleted_at` is the soft-delete source of truth; `is_deleted` is a
--    stored generated column so the two can never disagree. Restore = set
--    deleted_at = null.
--  * Email/phone uniqueness applies only to live rows (partial unique indexes
--    WHERE deleted_at IS NULL) so deleted branches never block reuse.
--  * Access is checked dynamically per request via RLS: deactivating a branch
--    takes effect immediately, no session invalidation needed.
--  * last_login / last_logout are branch-ACTIVITY audit fields (branch work
--    sessions), NOT auth state. They are never updated by the login flow.
--  * Naming guidance: a "branch" = location, a "user" = authenticated person,
--    a "branch employee" = user granted access to one or more branches.
--
-- Run this in the Supabase Dashboard → SQL Editor (after 0001 / 0002).
-- ============================================================================

-- 1) Branches ---------------------------------------------------------------
create table public.branches (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text not null,
  phone       text,
  is_active   boolean not null default true,
  deleted_at  timestamptz,
  is_deleted  boolean generated always as (deleted_at is not null) stored,
  last_login  timestamptz,
  last_logout timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One live branch owns an email / phone number; deleted rows may be reused.
create unique index branches_email_active_uq on public.branches (lower(email)) where deleted_at is null;
create unique index branches_phone_active_uq on public.branches (phone) where deleted_at is null and phone is not null;

create index branches_active_idx on public.branches (is_active) where deleted_at is null;

create trigger branches_touch_updated_at
  before update on public.branches
  for each row execute function public.touch_updated_at();

-- 2) Branch ↔ employee access (many-to-many) --------------------------------
-- User identity source: auth.users.id (profiles.id is identical and 1:1, but
-- auth.users is the driver and never depends on the profile trigger).
create table public.branch_user_access (
  branch_id  uuid not null references public.branches(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (branch_id, user_id)
);

create index branch_user_access_user_idx on public.branch_user_access (user_id);

-- 3) Admin helper -----------------------------------------------------------
-- SECURITY DEFINER to avoid RLS recursion inside policies. Mirrors
-- is_super_admin(); a "manager" for branches is super_admin or admin.
create or replace function public.is_admin()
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
      and p.role in ('super_admin', 'admin', 'accountant')
  );
$$;

-- 4) RLS ---------------------------------------------------------------------
alter table public.branches            enable row level security;
alter table public.branch_user_access  enable row level security;

-- branches: admins manage every row; employees may only read their assigned,
-- non-deleted branches (usage/reads). Deactivation is enforced dynamically.
create policy "branches admins all"
  on public.branches for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "branches employees read assigned"
  on public.branches for select
  using (
    (is_deleted = false)
    and exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- branch_user_access: owners may see their own assignments; admins manage all.
create policy "branch_user_access owners select"
  on public.branch_user_access for select
  using (auth.uid() = user_id);

create policy "branch_user_access admins all"
  on public.branch_user_access for all
  using (public.is_admin())
  with check (public.is_admin());

-- NOTE: there is intentionally no "employees write" policy — an employee can
-- never assign themselves to a branch.

grant execute on function public.is_admin() to authenticated;