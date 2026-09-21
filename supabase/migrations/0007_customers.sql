-- ============================================================================
-- 0007_customers.sql
-- Customers, scoped to a branch, for the branch dashboard.
--
-- Design notes (mirrors 0003/0004 conventions exactly):
--   * a customer belongs to ONE branch (branch_id NOT NULL). Branch staff
--     manage the customers of their assigned branch only.
--   * `deleted_at` is the soft-delete source of truth; `is_deleted` is a
--     stored generated column so the two can never disagree (same pattern as
--     `branches`). Restore = set deleted_at = null.
--   * phone is nullable and NOT unique (reuse is fine across branches).
--   * timestamps come from the DB (now()), never the client clock (rule 10).
--   * RLS: admins manage all; branch staff READ + WRITE (create/edit/delete)
--     customers of their assigned branch via `branch_user_access`.
--
-- Run in the Supabase Dashboard → SQL Editor after 0006.
-- ============================================================================

create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  branch_id  uuid not null references public.branches(id) on delete cascade,
  name       text not null,
  phone      text,
  deleted_at timestamptz,
  is_deleted boolean generated always as (deleted_at is not null) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index customers_branch_created_idx
  on public.customers (branch_id, created_at desc)
  where deleted_at is null;

create index customers_branch_name_idx
  on public.customers (branch_id, name)
  where deleted_at is null;

create trigger customers_touch_updated_at
  before update on public.customers
  for each row execute function public.touch_updated_at();

-- RLS -------------------------------------------------------------------------
alter table public.customers enable row level security;

-- admins manage all customers.
create policy "customers admins all"
  on public.customers for all
  using (public.is_admin())
  with check (public.is_admin());

-- branch staff manage customers of their assigned branch (read + write).
create policy "customers branch staff all"
  on public.customers for all
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = customers.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  )
  with check (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = customers.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );
