-- ============================================================================
-- 0014_fix_branch_local_date.sql
-- Fix migration 0010: `branch_local_date` referenced a non-existent `tz`
-- column on `branches`, so it failed to create and 0010 only partially
-- applied. Recreate the helper and the check-in/out RPCs correctly.
--   * `branch_local_date` casts via `branches.timezone` (was `tz`).
--   * Check-in re-opens an employee's same-day row after a checkout, so they
--     can register presence again after leaving mid-shift (before, this
--     returned ALREADY_CHECKED_OUT with ok=true and silently did nothing).
--   * Check-out closes only the most recent open row: an employee can leave
--     many stale open rows behind, and closing them all used to crash with
--     "query returned more than one row".
-- Idempotent: safe to re-run in the Dashboard SQL editor.
-- ============================================================================

-- 1) Ensure timezone column exists (no-op if 0010 already added it)
alter table public.branches
    add column if not exists timezone text not null default 'UTC';

-- 2) Helper function: get branch's local date from a timestamp
create or replace function public.branch_local_date(p_branch_id uuid, p_ts timestamptz default now())
returns date
language sql
stable
as $$
    select (p_ts at time zone b.timezone)::date
    from public.branches b
    where b.id = p_branch_id;
$$;

-- 3) Recreate branch_check_in with branch local date + same-day re-entry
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

    -- Re-entry after a same-day checkout: re-open the row so the employee is
    -- present again (their punch history still records every in/out).
    update public.attendance
       set last_logout = null
     where branch_id = p_branch_id
       and employee_id = p_employee_id
       and date = v_local_date
       and last_logout is not null
     returning id into v_id;

    if v_id is not null then
        insert into public.attendance_punches (branch_id, employee_id, punch_type, punched_at)
        values (p_branch_id, p_employee_id, 'in', v_login_ts);
        return jsonb_build_object('ok', true, 'code', 'CHECKED_IN');
    end if;

    -- Already inside (any device / duplicate submit)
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

-- 4) Recreate branch_check_out to close the most recent open row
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
    v_rows   int := 0;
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

    update public.attendance
       set last_logout = v_logout_ts
     where id = (
        select id
        from public.attendance
        where branch_id = p_branch_id
          and employee_id = p_employee_id
          and last_logout is null
        order by first_login desc
        limit 1
     );

    get diagnostics v_rows = row_count;

    if v_rows = 0 then
        return jsonb_build_object('ok', false, 'code', 'NOT_PRESENT');
    end if;

    insert into public.attendance_punches (branch_id, employee_id, punch_type, punched_at)
    values (p_branch_id, p_employee_id, 'out', v_logout_ts);

    return jsonb_build_object('ok', true, 'code', 'CHECKED_OUT');
end $$;

-- 5) Grant execute
grant execute on function public.branch_check_in to authenticated;
grant execute on function public.branch_check_out to authenticated;