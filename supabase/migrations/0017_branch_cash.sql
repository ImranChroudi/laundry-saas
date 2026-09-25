-- ============================================================================
-- 0017_branch_cash.sql
-- Per-branch cash balance table with audit log.
-- Each branch has exactly one cash row (enforced by unique(branch_id)).
-- ============================================================================

-- 1) Cash table ---------------------------------------------------------------
create table public.branch_cash (
    id              uuid primary key default gen_random_uuid(),
    branch_id       uuid not null
        references public.branches(id)
        on delete cascade,
    balance         numeric(12,2) not null default 0,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now(),
    unique (branch_id)
);

create index branch_cash_branch_idx on public.branch_cash (branch_id);

-- 2) Cash audit log (manual admin adjustments only) ----------------------------
create table public.branch_cash_log (
    id              uuid primary key default gen_random_uuid(),
    branch_id       uuid not null
        references public.branches(id)
        on delete cascade,
    amount          numeric(12,2) not null,
    note            text,
    created_by      uuid
        references public.profiles(id)
        on delete set null,
    created_at      timestamptz not null default now()
);

create index branch_cash_log_branch_idx
    on public.branch_cash_log (branch_id, created_at desc);

-- 3) Auto-update updated_at ---------------------------------------------------
create trigger branch_cash_touch_updated_at
    before update on public.branch_cash
    for each row execute function public.touch_updated_at();

-- 4) RLS ----------------------------------------------------------------------
alter table public.branch_cash      enable row level security;
alter table public.branch_cash_log  enable row level security;

-- Admins (super_admin + admin) can read cash for branches they have financial access to
create policy "branch_cash admin read"
    on public.branch_cash for select
    using (public.has_financial_access(branch_id));

-- Super admin can write cash (manual adjustments)
create policy "branch_cash super_admin write"
    on public.branch_cash for all
    using (public.is_super_admin())
    with check (public.is_super_admin());

-- Branch employees can update cash for their assigned branch (for order payments)
create policy "branch_cash branch_employee write"
    on public.branch_cash for update
    using (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = branch_cash.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    )
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = branch_cash.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    );

-- Cash log: admins read within their financial scope
create policy "branch_cash_log admin read"
    on public.branch_cash_log for select
    using (public.has_financial_access(branch_id));

-- Branch employees can insert cash log for their branch
create policy "branch_cash_log branch_employee insert"
    on public.branch_cash_log for insert
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = branch_cash_log.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    );

-- 5) Seed existing branches with a cash row (balance = 0) ---------------------
insert into public.branch_cash (branch_id)
select id from public.branches
on conflict (branch_id) do nothing;

-- 6) Grants -------------------------------------------------------------------
grant select on public.branch_cash to authenticated;
grant insert, update on public.branch_cash to authenticated;
grant select on public.branch_cash_log to authenticated;
grant insert on public.branch_cash_log to authenticated;