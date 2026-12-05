-- ============================================================================
-- 0033_plans_features.sql
-- Plan-based feature flags.
--
--   * `plans`               : subscription plans, each bundling a set of
--                             feature keys (see src/lib/features.ts).
--   * `organizations.plan_id`: the plan an organization is subscribed to.
--   * `organization_features`: per-organization overrides. A row with
--                             `enabled = false` turns a plan feature off for
--                             that organization; missing rows default to on.
--
-- Feature keys are validated in the app, not with a CHECK constraint, so new
-- features can ship without another migration. Unknown keys are ignored.
--
-- Apply AFTER 0032. Safe to re-run (seeds use `on conflict do nothing`).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) plans
-- ---------------------------------------------------------------------------
create table if not exists public.plans (
  id          text primary key
              check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (length(btrim(name)) > 0),
  description text,
  price       numeric(10, 2) not null default 0,
  currency    text not null default 'MAD',
  features    text[] not null default '{}',
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2) organizations.plan_id
-- ---------------------------------------------------------------------------
alter table public.organizations
  add column if not exists plan_id text
  references public.plans(id) on delete set null;

create index if not exists organizations_plan_idx
  on public.organizations (plan_id);

-- ---------------------------------------------------------------------------
-- 3) organization_features (per-tenant overrides)
-- ---------------------------------------------------------------------------
create table if not exists public.organization_features (
  organization_id uuid not null
                  references public.organizations(id) on delete cascade,
  feature_key     text not null,
  enabled         boolean not null default true,
  updated_at      timestamptz not null default now(),
  primary key (organization_id, feature_key)
);

create index if not exists organization_features_org_idx
  on public.organization_features (organization_id);

-- Only the service-role client reads/writes these tables (super-admin and
-- feature guards). RLS with no policies keeps them closed to anon users.
alter table public.plans enable row level security;
alter table public.organization_features enable row level security;

-- ---------------------------------------------------------------------------
-- 4) Seed plans
-- ---------------------------------------------------------------------------
insert into public.plans (id, name, description, price, currency, features, sort_order)
values
  (
    'starter',
    'Essentielle',
    'Pour une seule succursale qui démarre.',
    199,
    'MAD',
    array['customers', 'products', 'reports'],
    1
  ),
  (
    'business',
    'Professionnelle',
    'Pour les laveries qui grandissent : dépenses, livraison et alertes de stock.',
    399,
    'MAD',
    array['customers', 'products', 'expenses', 'reports', 'delivery', 'low_stock_alerts'],
    2
  ),
  (
    'enterprise',
    'Entreprise',
    'Toutes les fonctionnalités, y compris les retraits planifiés.',
    699,
    'MAD',
    array[
      'customers', 'products', 'expenses', 'reports', 'delivery',
      'low_stock_alerts', 'pickup_scheduling'
    ],
    3
  )
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 5) Backfill existing tenants, then materialise their plan features
-- ---------------------------------------------------------------------------
-- Existing tenants keep every feature: put them on the top plan. New
-- organizations are created with `starter` by the onboarding action.
update public.organizations
set plan_id = 'enterprise'
where plan_id is null;


insert into public.organization_features (organization_id, feature_key, enabled)
select o.id, f, true
from public.organizations o
join public.plans p on p.id = o.plan_id
cross join lateral unnest(p.features) as f
on conflict (organization_id, feature_key) do nothing;
