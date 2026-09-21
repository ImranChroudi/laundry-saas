-- ============================================================================
-- 0006_attendance_punch_log.sql
-- Raw time-clock log: every check-in AND check-out is appended as its own
-- timestamped event row, in addition to the daily attendance summary.
--
--  * attendance            = per-day summary (first_login / last_logout).
--  * attendance_punches    = every single punch, newest-first audit trail.
--  * both timestamps come from the DATABASE (now()); the calendar view constrains (branch, employee, date).
--
-- The branch_check_in / branch_check_out functions from 0005 are re-created
-- (same signatures, `create or replace`) so each successful punch also appends
-- a raw event. Safe to run regardless of whether 0005 has already been applied.
--
-- RLS: admins manage all; branch employees may only READ their own branch.
-- Run after 0005.
-- ============================================================================

create type public.attendance_punch_type as enum ('in', 'out');

create table public.attendance_punches (
  id          uuid primary key default gen_random_uuid(),
  branch_id   uuid not null references public.branches(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  punch_type  public.attendance_punch_type not null,
  punched_at  timestamptz not null default now()
);

create index attendance_punches_branch_time_idx
  on public.attendance_punches (branch_id, punched_at desc);

create index attendance_punches_employee_time_idx
  on public.attendance_punches (employee_id, punched_at desc);

alter table public.attendance_punches enable row level security;

create policy "attendance_punches admins all"
  on public.attendance_punches for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "attendance_punches branch staff read own branch"
  on public.attendance_punches for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = attendance_punches.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- Check-in also appends an 'in' punch (only when a brand-new check-in is made,
-- never on a duplicate re-entry).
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

  if not exists (
    select 1
    from public.employees e
    where e.id = p_employee_id
      and e.branch_id = p_branch_id
      and e.is_active = true
  ) then
    return jsonb_build_object('ok', false, 'code', 'EMPLOYEE_NOT_FOUND');
  end if;

  insert into public.attendance (date, branch_id, employee_id, first_login)
  values (current_date, p_branch_id, p_employee_id, now())
  on conflict (branch_id, employee_id, date) do nothing
  returning id into v_id;

  if v_id is not null then
    insert into public.attendance_punches (branch_id, employee_id, punch_type)
    values (p_branch_id, p_employee_id, 'in');
    return jsonb_build_object('ok', true, 'code', 'CHECKED_IN');
  end if;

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

-- Check-out appends an 'out' punch for every completed leave.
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

  if not exists (
    select 1
    from public.employees e
    where e.id = p_employee_id and e.branch_id = p_branch_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'EMPLOYEE_NOT_FOUND');
  end if;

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

  insert into public.attendance_punches (branch_id, employee_id, punch_type)
  values (p_branch_id, p_employee_id, 'out');

  return jsonb_build_object('ok', true, 'code', 'CHECKED_OUT');
end $$;