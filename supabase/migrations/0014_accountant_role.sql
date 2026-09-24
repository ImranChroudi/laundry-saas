-- ============================================================================
-- 0014_accountant_role.sql  (PART 1 of 2 — enum value ONLY)
-- ============================================================================
-- IMPORTANT: this file deliberately contains ONLY the `alter type ... add
-- value 'accountant'`. PostgreSQL FORBIDS using an enum value inside the same
-- transaction that added it (error 55P04, "new enum values must be committed
-- before they can be used"). Since Supabase runs each migration in its own
-- transaction, the enum value MUST live in its own file so it is committed
-- before 0015 (is_accountant() / has_financial_access / RPC / policies)
-- references it.
--
-- Runs after 0013_admin_management.sql (needs public.user_role + profiles).
-- ============================================================================

do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    where t.typname = 'user_role'
      and e.enumlabel = 'accountant'
  ) then
    alter type public.user_role add value 'accountant';
  end if;
end;
$$;
