-- ============================================================================
-- 0004_branch_operations.sql
-- Branch detail operations: cash balance, expenses, employees, services.
--
--  * cash_balance lives ON branches (single source of truth). Super Admin edits
--    it via a guarded server action that also appends a row to branch_cash_log
--    (audit). Admins can read it; regular users cannot write it.
--  * expenses: amount + description, filterable by created_at date, deletable.
--  * employees: auto-generated globally-unique 5-digit matricule (UNIQUE
--    constraint enforces it; the app retries on conflict). salary NUMERIC.
--  * services: soft delete via deleted_at (is_deleted generated), optional
--    serial number behind an has_serial toggle.
--  * RLS: admins (super_admin/admin, is_admin()) manage all four; branch
--    employees can only READ rows of their assigned branch.
--
-- Run after 0003 (needs public.is_admin() and public.branch_user_access).
-- ============================================================================

-- 1) Cash balance on branches ------------------------------------------------
alter table public.branches
  add column if not exists cash_balance numeric(12,2) not null default 0;

-- Cash adjustment audit trail (new balance after every super-admin edit).
create table public.branch_cash_log (
  id         uuid primary key default gen_random_uuid(),
  branch_id  uuid not null references public.branches(id) on delete cascade,
  amount     numeric(12,2) not null,
  note       text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index branch_cash_log_branch_idx
  on public.branch_cash_log (branch_id, created_at desc);

-- 2) Expenses ----------------------------------------------------------------
create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  branch_id   uuid not null references public.branches(id) on delete cascade,
  amount      numeric(10,2) not null check (amount >= 0),
  description text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index expenses_branch_created_idx
  on public.expenses (branch_id, created_at desc);

create trigger expenses_touch_updated_at
  before update on public.expenses
  for each row execute function public.touch_updated_at();

-- 3) Employees ---------------------------------------------------------------
create table public.employees (
  id         uuid primary key default gen_random_uuid(),
  branch_id  uuid not null references public.branches(id) on delete cascade,
  name       text not null,
  matricule  text not null unique, -- globally unique 5-digit identifier
  salary     numeric(10,2) not null default 0 check (salary >= 0),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index employees_branch_idx on public.employees (branch_id);

create trigger employees_touch_updated_at
  before update on public.employees
  for each row execute function public.touch_updated_at();

-- 4) Services ----------------------------------------------------------------
create table public.services (
  id            uuid primary key default gen_random_uuid(),
  branch_id     uuid not null references public.branches(id) on delete cascade,
  name          text not null,
  price         numeric(10,2) not null default 0 check (price >= 0),
  has_serial    boolean not null default false,
  serial_number text,
  deleted_at    timestamptz,
  is_deleted    boolean generated always as (deleted_at is not null) stored,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index services_branch_idx on public.services (branch_id);

create trigger services_touch_updated_at
  before update on public.services
  for each row execute function public.touch_updated_at();

-- 5) RLS ---------------------------------------------------------------------
alter table public.expenses         enable row level security;
alter table public.employees        enable row level security;
alter table public.services         enable row level security;
alter table public.branch_cash_log enable row level security;

-- employees: admins manage all; branch employees read their branch's crew.
create policy "employees admins all"
  on public.employees for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "employees branch staff read"
  on public.employees for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = employees.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- expenses: same shape.
create policy "expenses admins all"
  on public.expenses for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "expenses branch staff read"
  on public.expenses for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = expenses.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- services: staff may only read live services of their branch.
create policy "services admins all"
  on public.services for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "services branch staff read live"
  on public.services for select
  using (
    (is_deleted = false)
    and exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = services.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- cash log: read-only for admins (writes flow through the super-admin action
-- using the service-role client, which bypasses RLS and asserts the role).
create policy "branch_cash_log admins read"
  on public.branch_cash_log for select
  using (public.is_admin());