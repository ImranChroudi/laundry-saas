-- ============================================================================
-- 0021_services_branch_staff_update_serial.sql
-- Allow branch employees to update serial_number of their branch's services.
-- ============================================================================

-- Branch employees can update serial_number of their branch's services
create policy "services branch staff update serial"
  on public.services for update
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = services.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  )
  with check (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = services.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );