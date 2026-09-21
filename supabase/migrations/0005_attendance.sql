-- ============================================================================
-- 0005_attendance.sql
-- Daily attendance + "currently present" tracking per branch employee.
--
--  * one row per (branch, employee, date) — enforced by a unique index, so an
--    employee can NEVER get a second check-in for the same day (business rule 2).
--  * first_login  = first (only) check-in of the day. Created via `on conflict
--    do nothing` → never overwritten (business rule 3).
--  * last_logout  = final checkout. An employee is CURRENTLY PRESENT when the
--    row has last_logout IS NULL (rules 4 & 5).
--  * both timestamps come from the DATABASE (now()/current_date), never from
--    the client device clock (rule 10).
--  * writes happen ONLY through SECURITY DEFINER functions so the branch-
--    membership check also happens server-side in SQL (rule 1) and the caller
--    can never punch attendance for another branch (rule 8).
--  * RLS: admins manage all; branch staff may READ their own branch only, and
--    write via the RPCs.
--
-- Run after 0004 (needs public.touch_updated_at(), public.is_admin(),
-- public.branch_user_access, public.employees).
-- ============================================================================

create table public.attendance (
  id          uuid primary key default gen_random_uuid(),
  date        date not null,
  branch_id   uuid not null references public.branches(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  first_login timestamptz not null,
  last_logout timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One attendance per employee per branch per day (business rule 2 & 9).
create unique index attendance_branch_employee_date_uidx
  on public.attendance (branch_id, employee_id, date);

create index attendance_branch_date_idx
  on public.attendance (branch_id, date desc);

create trigger attendance_touch_updated_at
  before update on public.attendance
  for each row execute function public.touch_updated_at();

-- RLS -----------------------------------------------------------------------
alter table public.attendance enable row level security;

create policy "attendance admins all"
  on public.attendance for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "attendance branch staff read own branch"
  on public.attendance for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = attendance.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- RPCs -----------------------------------------------------------------------
-- SECURITY DEFINER so presence logic + timestamps live in the DB. Both verify
-- the calling user actually belongs to the branch, then act atomically.

create or replace function public.branch_check_in(
  p_branch_id  uuid,
  p_employee_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := (select auth.uid());
  v_id     uuid;
begin
  if not exists (
    select 1
    from public.branch_user_access a
    where a.branch_id = p_branch_id and a.user_id = v_caller
  ) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  -- Rule 1: belongs to the branch AND is active.
  if not exists (
    select 1
    from public.employees e
    where e.id = p_employee_id
      and e.branch_id = p_branch_id
      and e.is_active = true
  ) then
    return jsonb_build_object('ok', false, 'code', 'EMPLOYEE_NOT_FOUND');
  end if;

  -- Rule 2/3: insert only once; on conflict do NOTHING (never overwrite).
  insert into public.attendance (date, branch_id, employee_id, first_login)
  values (current_date, p_branch_id, p_employee_id, now())
  on conflict (branch_id, employee_id, date) do nothing
  returning id into v_id;

  if v_id is not null then
    return jsonb_build_object('ok', true, 'code', 'CHECKED_IN');
  end if;

  -- Already has a row today and is still inside → no-op, idempotent.
  if exists (
    select 1
    from public.attendance a
    where a.branch_id = p_branch_id
      and a.employee_id = p_employee_id
      and a.date = current_date
      and a.last_logout is null
  ) then
    return jsonb_build_object('ok', true, 'code', 'ALREADY_PRESENT');
  end if;

  return jsonb_build_object('ok', true, 'code', 'ALREADY_CHECKED_OUT');
end $$;

create or replace function public.branch_check_out(
  p_branch_id  uuid,
  p_employee_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := (select auth.uid());
  v_id     uuid;
begin
  if not exists (
    select 1
    from public.branch_user_access a
    where a.branch_id = p_branch_id and a.user_id = v_caller
  ) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  -- Employee must belong to this branch (active or not, they still must leave).
  if not exists (
    select 1
    from public.employees e
    where e.id = p_employee_id and e.branch_id = p_branch_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'EMPLOYEE_NOT_FOUND');
  end if;

  -- Rule 5: only a currently-present employee can check out.
  update public.attendance
     set last_logout = now()
   where branch_id = p_branch_id
     and employee_id = p_employee_id
     and date = current_date
     and last_logout is null
   returning id into v_id;

  if v_id is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_PRESENT');
  end if;

  return jsonb_build_object('ok', true, 'code', 'CHECKED_OUT');
end $$;