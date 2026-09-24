-- ============================================================================
-- 0011_set_branch_timezones.sql
-- Set default timezone for Moroccan branches.
-- Run after 0010.
-- ============================================================================

-- Set timezone for branches in Morocco
-- Using Africa/Casablanca which handles DST automatically
update public.branches
set timezone = 'Africa/Casablanca'
where timezone = 'UTC';