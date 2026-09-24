-- ============================================================================
-- 0010_fix_attendance_timezone.sql
-- Fix attendance check-in/out to handle timezone correctly.
--
-- Problem: current_date uses database timezone (UTC), but branches may be
-- in different timezones. An employee working past midnight gets date mismatch.
--
-- Solution: 
--   * Add timezone column to branches (default 'UTC')
--   * Check-in: use branch's local date for the attendance row
--   * Check-out: find the open attendance row (last_logout is null) for
--     that branch/employee, regardless of date
-- ============================================================================

-- 1) Add timezone to branches
alter table public.branches
    add column if not exists timezone text not null default 'UTC';

-- Update existing branches to UTC (they'll need to be set properly per branch)
-- update public.branches set timezone = 'Africa/Casablanca' where name like '%Tangier%' or name like '%Casablanca%' or name like '%Rabat%' or name like '%Fes%' or name like '%Marrakech%';

-- 2) Helper function: get branch's local date from a timestamp
create or replace function public.branch_local_date(p_branch_id uuid, p_ts timestamptz default now())
returns date
language sql
stable
as $$
    select (p_ts at time zone tz)::date
    from public.branches
    where id = p_branch_id
      and tz = timezone;
$$;

-- 3) Recreate branch_check_in with branch local date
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
    v_login_ts timestamptz := now();
    v_local_date date;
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

    -- Get branch's local date for this timestamp
    v_local_date := public.branch_local_date(p_branch_id, v_login_ts);

    insert into public.attendance (date, branch_id, employee_id, first_login)
    values (v_local_date, p_branch_id, p_employee_id, v_login_ts)
    on conflict (branch_id, employee_id, date) do nothing
    returning id into v_id;

    if v_id is not null then
        insert into public.attendance_punches (branch_id, employee_id, punch_type, punched_at)
        values (p_branch_id, p_employee_id, 'in', v_login_ts);
        return jsonb_build_object('ok', true, 'code', 'CHECKED_IN');
    end if;

    -- Already has a row today and is still inside
    if exists (
        select 1
        from public.attendance a
        where a.branch_id = p_branch_id
          and a.employee_id = p_employee_id
          and a.date = v_local_date
          and a.last_logout is null
    ) then
        return jsonb_build_object('ok', true, 'code', 'ALREADY_PRESENT');
    end if;

    return jsonb_build_object('ok', true, 'code', 'ALREADY_CHECKED_OUT');
end $$;

-- 4) Recreate branch_check_out to find open attendance row (not by current_date)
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
    v_logout_ts timestamptz := now();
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

    -- Find the OPEN attendance row for this branch/employee (last_logout is null)
    -- This handles shifts that cross midnight / date boundaries
    update public.attendance
       set last_logout = v_logout_ts
     where branch_id = p_branch_id
       and employee_id = p_employee_id
       and last_logout is null
     returning id into v_id;

    if v_id is null then
        return jsonb_build_object('ok', false, 'code', 'NOT_PRESENT');
    end if;

    insert into public.attendance_punches (branch_id, employee_id, punch_type, punched_at)
    values (p_branch_id, p_employee_id, 'out', v_logout_ts);

    return jsonb_build_object('ok', true, 'code', 'CHECKED_OUT');
end $$;

-- 5) Grant execute
grant execute on function public.branch_check_in to authenticated;
grant execute on function public.branch_check_out to authenticated;