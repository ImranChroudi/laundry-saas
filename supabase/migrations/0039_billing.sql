-- ============================================================================
-- 0039_billing.sql
-- PayPal Checkout billing (one-time monthly payments, manual renewal).
--
--   * organizations: trial / billing-period / grace timestamps, scheduled
--     downgrade columns, and the USD charge currency.
--   * billing_payments: one row per PayPal checkout attempt. The row is
--     created as `pending` before the PayPal order exists and completed only
--     after the server verifies the capture with PayPal.
--   * paypal_webhook_events: deduplication log keyed by PayPal event id.
--   * billing_audit_log: audit trail for billing/super-admin actions.
--   * complete_billing_payment(...): row-locked idempotent completion used by
--     both the capture action and the webhook handler.
--
-- Security:
--   * All new billing tables have RLS enabled and NO policies for
--     authenticated/anon; only the service-role client can read/write them.
--   * organizations billing columns are revoked from authenticated/anon and
--     guarded by a trigger, so tenant admins cannot self-assign plans or
--     subscription status through PostgREST.
--
-- Existing tenants (D15): every organization that has never been billed gets
-- 30 free days from this migration (paused/unpaid organizations are left
-- untouched).
--
-- Apply AFTER 0038. Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) organizations: billing columns
-- ---------------------------------------------------------------------------
alter table public.organizations
  add column if not exists trial_ends_at              timestamptz,
  add column if not exists current_period_start       timestamptz,
  add column if not exists current_period_end         timestamptz,
  add column if not exists grace_ends_at              timestamptz,
  add column if not exists billing_currency           text not null default 'USD',
  add column if not exists pending_plan_id            text
    references public.plans(id) on delete set null,
  add column if not exists pending_plan_effective_at  timestamptz;

-- ---------------------------------------------------------------------------
-- 2) billing_payments
-- ---------------------------------------------------------------------------
create table if not exists public.billing_payments (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null
                    references public.organizations(id) on delete cascade,
  plan_id           text not null references public.plans(id),
  status            text not null default 'pending'
                    check (status in ('pending', 'completed', 'failed', 'refunded')),
  amount_mad        numeric(10, 2) not null check (amount_mad >= 0),
  amount_usd        numeric(10, 2) not null check (amount_usd > 0),
  fx_rate           numeric(10, 4) not null check (fx_rate > 0),
  paypal_order_id   text unique,
  paypal_capture_id text unique,
  paypal_payer_id   text,
  paypal_status     text,
  period_start      timestamptz,
  period_end        timestamptz,
  failure_reason    text,
  created_by        uuid references public.profiles(id) on delete set null,
  created_at        timestamptz not null default now(),
  completed_at      timestamptz
);

create index if not exists billing_payments_org_idx
  on public.billing_payments (organization_id, created_at desc);

create index if not exists billing_payments_status_idx
  on public.billing_payments (status);

-- ---------------------------------------------------------------------------
-- 3) paypal_webhook_events
-- ---------------------------------------------------------------------------
create table if not exists public.paypal_webhook_events (
  event_id     text primary key,
  event_type   text not null,
  resource_id  text,
  payload      jsonb not null default '{}'::jsonb,
  status       text not null default 'received'
               check (status in ('received', 'processed', 'failed', 'ignored')),
  error        text,
  received_at  timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists paypal_webhook_events_status_idx
  on public.paypal_webhook_events (status);

-- ---------------------------------------------------------------------------
-- 4) billing_audit_log
-- ---------------------------------------------------------------------------
create table if not exists public.billing_audit_log (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid references public.organizations(id) on delete set null,
  actor_profile_id  uuid references public.profiles(id) on delete set null,
  actor_role        text,
  action            text not null,
  before            jsonb,
  after             jsonb,
  metadata          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);

create index if not exists billing_audit_log_org_idx
  on public.billing_audit_log (organization_id, created_at desc);

create index if not exists billing_audit_log_created_idx
  on public.billing_audit_log (created_at desc);

-- ---------------------------------------------------------------------------
-- 5) RLS + grants: billing tables are service-role only
-- ---------------------------------------------------------------------------
alter table public.billing_payments enable row level security;
alter table public.paypal_webhook_events enable row level security;
alter table public.billing_audit_log enable row level security;

revoke all on public.billing_payments from anon, authenticated;
revoke all on public.paypal_webhook_events from anon, authenticated;
revoke all on public.billing_audit_log from anon, authenticated;

grant all on public.billing_payments to service_role;
grant all on public.paypal_webhook_events to service_role;
grant all on public.billing_audit_log to service_role;

-- ---------------------------------------------------------------------------
-- 6) organizations: tenant admins may not write billing columns
-- ---------------------------------------------------------------------------
-- 0030 granted table-level UPDATE to `authenticated`; a column-level REVOKE
-- alone would not override that table privilege, so replace it with an
-- explicit allow-list of the non-billing columns organizations may edit.
revoke update on public.organizations from public, anon, authenticated;
grant update (name, slug) on public.organizations to authenticated;
grant update on public.organizations to service_role;

-- Defense in depth: even if column grants ever drift, reject billing-column
-- writes that arrive as anon/authenticated. The service-role client is
-- unaffected. SECURITY INVOKER on purpose: current_user is the statement's
-- role.
create or replace function public.guard_organization_billing_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.plan_id is distinct from old.plan_id
      or new.subscription_status is distinct from old.subscription_status
      or new.trial_ends_at is distinct from old.trial_ends_at
      or new.current_period_start is distinct from old.current_period_start
      or new.current_period_end is distinct from old.current_period_end
      or new.grace_ends_at is distinct from old.grace_ends_at
      or new.billing_currency is distinct from old.billing_currency
      or new.pending_plan_id is distinct from old.pending_plan_id
      or new.pending_plan_effective_at is distinct from old.pending_plan_effective_at
    then
      raise exception 'billing columns are managed by the platform'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists organizations_guard_billing_columns
  on public.organizations;
create trigger organizations_guard_billing_columns
  before update on public.organizations
  for each row execute function public.guard_organization_billing_columns();

-- ---------------------------------------------------------------------------
-- 7) Backfill: 30 free days for existing tenants (D15)
-- ---------------------------------------------------------------------------
update public.organizations
set subscription_status = 'active',
    trial_ends_at = null,
    current_period_start = now(),
    current_period_end = now() + interval '30 days',
    grace_ends_at = now() + interval '35 days'
where current_period_end is null
  and subscription_status in ('active', 'trialing', 'incomplete');

-- ---------------------------------------------------------------------------
-- 8) complete_billing_payment — idempotent, row-locked completion
-- ---------------------------------------------------------------------------
-- Called from the capture action and from the PayPal webhook handler. Locks
-- the payment row so retries/replays cannot extend the organization twice.
create or replace function public.complete_billing_payment(
  p_payment_id uuid,
  p_capture_id text,
  p_payer_id text default null,
  p_paypal_status text default 'COMPLETED',
  p_audit_actor uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.billing_payments%rowtype;
  v_org public.organizations%rowtype;
  v_period_start timestamptz := now();
  v_period_end timestamptz := now() + interval '1 month';
  v_clear_pending boolean;
  v_capture_id text := nullif(btrim(coalesce(p_capture_id, '')), '');
begin
  select * into v_payment
  from public.billing_payments
  where id = p_payment_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'payment_not_found');
  end if;

  if v_payment.status = 'completed' then
    return jsonb_build_object(
      'ok', true,
      'alreadyCompleted', true,
      'organizationId', v_payment.organization_id,
      'paymentId', v_payment.id
    );
  end if;

  if v_payment.status <> 'pending' then
    return jsonb_build_object(
      'ok', false,
      'reason', 'payment_not_pending',
      'status', v_payment.status
    );
  end if;

  if v_capture_id is not null and exists (
    select 1 from public.billing_payments
    where paypal_capture_id = v_capture_id
      and id <> v_payment.id
  ) then
    return jsonb_build_object('ok', false, 'reason', 'duplicate_capture');
  end if;

  select * into v_org
  from public.organizations
  where id = v_payment.organization_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'organization_not_found');
  end if;

  -- Scheduled downgrade is applied when the paid plan equals the scheduled
  -- plan; an upgrade to a different plan supersedes any scheduled downgrade.
  v_clear_pending :=
    v_org.pending_plan_id is not null
    and (
      v_payment.plan_id = v_org.pending_plan_id
      or v_payment.plan_id <> coalesce(v_org.plan_id, '')
    );

  update public.billing_payments
  set status = 'completed',
      paypal_capture_id = coalesce(v_capture_id, paypal_capture_id),
      paypal_payer_id = coalesce(nullif(btrim(coalesce(p_payer_id, '')), ''), paypal_payer_id),
      paypal_status = coalesce(nullif(btrim(coalesce(p_paypal_status, '')), ''), 'COMPLETED'),
      period_start = v_period_start,
      period_end = v_period_end,
      completed_at = now(),
      failure_reason = null
  where id = v_payment.id;

  update public.organizations
  set plan_id = v_payment.plan_id,
      subscription_status = 'active',
      trial_ends_at = null,
      current_period_start = v_period_start,
      current_period_end = v_period_end,
      grace_ends_at = v_period_end + interval '5 days',
      pending_plan_id = case when v_clear_pending then null else pending_plan_id end,
      pending_plan_effective_at = case when v_clear_pending then null else pending_plan_effective_at end
  where id = v_org.id;

  insert into public.billing_audit_log (
    organization_id,
    actor_profile_id,
    actor_role,
    action,
    before,
    after,
    metadata
  )
  values (
    v_org.id,
    p_audit_actor,
    case when p_audit_actor is null then 'system' else 'admin' end,
    'payment.completed',
    jsonb_build_object(
      'subscription_status', v_org.subscription_status,
      'plan_id', v_org.plan_id,
      'current_period_end', v_org.current_period_end,
      'grace_ends_at', v_org.grace_ends_at
    ),
    jsonb_build_object(
      'subscription_status', 'active',
      'plan_id', v_payment.plan_id,
      'current_period_end', v_period_end,
      'grace_ends_at', v_period_end + interval '5 days'
    ),
    jsonb_build_object(
      'payment_id', v_payment.id,
      'paypal_order_id', v_payment.paypal_order_id,
      'paypal_capture_id', v_capture_id,
      'amount_usd', v_payment.amount_usd,
      'amount_mad', v_payment.amount_mad,
      'fx_rate', v_payment.fx_rate
    )
  );

  return jsonb_build_object(
    'ok', true,
    'alreadyCompleted', false,
    'organizationId', v_org.id,
    'paymentId', v_payment.id,
    'planId', v_payment.plan_id,
    'periodStart', v_period_start,
    'periodEnd', v_period_end
  );
end;
$$;

revoke all on function public.complete_billing_payment(uuid, text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.complete_billing_payment(uuid, text, text, text, uuid)
  to service_role;
