# Project State Audit — laundrySaas

- **Audit date:** 2026-12-20
- **Repository:** `/Users/macbookpro/Desktop/laundrySaas` (branch `main`, HEAD `b4303d4`, "feat(billing): embed PayPal card fields checkout dialog")
- **Scope:** read-only audit; the only file created is this report. No packages installed, no migrations run, no database connection opened, no existing files modified.
- **Evidence labels:** `[VERIFIED]` = observed directly in repo files or command output. `[INFERRED]` = deduced from code/config but not executed end-to-end. `[UNKNOWN]` = not verifiable from the repository (remote state, dashboard config, live behaviour).
- **Secret rule:** only environment-variable **names** appear here; no values are reproduced.

### Read-depth note

- **Read in depth (full or near-full):** `package.json`, `next.config.ts`, `vercel.json`, `vitest.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `src/proxy.ts`, `src/lib/auth/guard.ts`, `src/lib/auth/roles.ts`, `src/lib/features.ts`, `src/lib/features-server.ts`, `src/lib/billing/state.ts`, `src/lib/billing/currency.ts`, `src/lib/billing/paypal.ts`, `src/lib/billing/service.ts`, `src/lib/billing/queries.ts`, `src/actions/billing.ts`, `src/app/api/webhooks/paypal/route.ts`, `src/app/api/cron/billing/route.ts`, `src/app/api/branch/orders/check-basket/route.ts`, `src/actions/store.ts`, `src/lib/store.ts`, `src/actions/onboarding.ts`, `src/super-admin/actions/billing.ts`, `src/super-admin/actions/organizations.ts`, `src/super-admin/billing-data.ts`, `src/lib/format.ts`, `src/lib/order-notification.ts`, layouts (`src/app/layout.tsx`, `admin/layout.tsx`, `branch/layout.tsx`, `super-admin/layout.tsx`), tenant billing/upgrade/blocked pages (`src/app/admin/billing/page.tsx`, `src/app/admin/upgrade/page.tsx`, `src/app/billing-blocked/page.tsx`, `src/app/admin/store/page.tsx`, `src/app/admin/features/page.tsx`), migrations `0033`, `0039`, `0040`, key sections of `0030`, `0031`, `0035`, and the PayPal implementation guide `.opencode/agents/PAYPAL_IMPLIEMNTATION_ROLES.md`.
- **Skimmed (targeted reads / greps):** migrations `0001`–`0038` (grepped table/function/policy definitions and read headers; did not read every line), `src/lib/i18n/dictionaries.ts` (spot-checked pricing, billing and feature keys; ~2,900 lines), UI components under `src/components/**`, `src/app/admin/**`, `src/app/branch/**`, `src/super-admin/components/**`, `src/actions/orders.ts` and `src/actions/branch-operations.ts` (grepped guards/feature checks, read portions), `src/services/**` (grepped `isBasketAvailable`), tests (test titles and counts only, not every assertion).
- **Not read / not run:** full `src/app/(auth)/login` and marketing components; every SQL line of migrations `0001`–`0032`; `supabase/combined_migrations.sql` beyond the tail and a billing grep; live Supabase database; PayPal dashboard/sandbox; `next build` (not run because a `next dev` process was active on `.next` — see §9).

---

## 1. Project Overview

- **What it is:** a multi-tenant laundry-management SaaS covering organizations → branches, staff, attendance, walk-in orders, customers, services/categories, retail products, expenses, branch cash, financial/reporting pages, an online storefront, and monthly PayPal billing. `[VERIFIED]` — routes/pages in §3; DB tables in §4; `docs/plan developement.txt`, `docs/stack.txt`.
- **Architecture:** single Next.js App Router application; server components, server actions, and three route handlers are the backend; no separate API service. `[VERIFIED]` — `package.json`, `src/app`, `src/actions`, `src/app/api`.
- **Identity:** Clerk (`@clerk/nextjs` 7.10.11) is the identity provider; Supabase Postgres enforces Row Level Security using the Clerk session token through `current_profile_id()`. `[VERIFIED]` — `src/lib/supabase/server.ts:9-46`, `supabase/migrations/0031_clerk_auth.sql`, `docs/clerk-setup.md`.
- **Roles:** `super_admin`, `admin`, `accountant`, `branch_employee` (`user_role` enum). `[VERIFIED]` — `src/lib/auth/roles.ts:5-10`, `src/types/database.ts` (`Enums`).
- **Language:** Arabic default (`ar`), French (`fr`) toggle via `lang` cookie; dictionaries hold both. `[VERIFIED]` — `src/lib/i18n/get-dictionary.ts:11-26`.
- **Billing model (implemented):** one-time monthly PayPal Checkout in USD (fixed `1 USD = 10 MAD`), 14-day trial, 5-day grace, org-wide block after grace, self-service immediate upgrades, end-of-period downgrades, no self-service cancellation, hourly Vercel cron, payment history only. `[VERIFIED]` — `src/lib/billing/state.ts`, `src/lib/billing/currency.ts`, `src/actions/billing.ts`, `supabase/migrations/0039_billing.sql`, `vercel.json`.
- **Repo state:** last commits are billing work (`361b55d`, `b371fb6`, `b4303d4`); only uncommitted change is a pre-existing user edit to `src/app/store/[slug]/order/online-order-form.tsx` (commented out services card block), left untouched. `[VERIFIED]` — `git log --oneline -8`, `git status --short`, `git diff`.
- **Deployment target:** Vercel-style (`vercel.json` cron, `metadataBase` points at `https://hicham-laundry.vercel.app`); no CI configuration found. `[VERIFIED]` — `vercel.json`, `src/app/layout.tsx:20`, no `.github` directory.

---

## 2. Repository Structure & Tech Stack

### 2.1 Stack (detected from `package.json` and config)

| Area | Detected | Evidence |
| --- | --- | --- |
| Framework | Next.js `16.3.5` (App Router), React `19.2.8`, TypeScript `5` | `package.json`, `tsconfig.json` |
| Styling/UI | Tailwind v4 (`@tailwindcss/postcss`), shadcn/Radix (`radix-ui`, `shadcn`, `class-variance-authority`), `lucide-react`, `sonner`, `tw-animate-css` | `package.json` |
| Forms/validation | Zod `4.6.5`, React Hook Form `7.88`, `@hookform/resolvers` | `package.json` |
| Data | `@supabase/supabase-js` `2.116.0` (no `@supabase/ssr`), `@tanstack/react-query` | `package.json`, `src/lib/supabase/*` |
| Auth | `@clerk/nextjs` `7.10.11`, `@clerk/backend`, `@clerk/localizations` | `package.json`, `src/app/layout.tsx` |
| Database | Supabase Postgres, SQL migrations in `supabase/migrations` | `supabase/migrations/*` |
| Testing | Vitest `3.2.7` (node environment); no Playwright/E2E | `package.json`, `vitest.config.ts`, `tests/` |
| PWA | `next-pwa` `5.6.0`; disabled in development; caches fonts, images and `https://*.supabase.co/*` (NetworkFirst) | `next.config.ts:10-62`, `public/manifest.json` |
| Charts/motion | `recharts` `3.10.1`, `gsap` `3.15.1`, `date-fns` | `package.json` |
| Email | `nodemailer` `10.0.10` installed, **no usage found** in `src/` | `package.json`; `grep -rn "nodemailer\|sendMail\|createTransport" src` → none |
| Payments | Plain `fetch` PayPal REST client (Orders v2 + verify-webhook-signature); **no PayPal/Stripe SDK** | `src/lib/billing/paypal.ts:1-9`, `package.json` |
| Lint | ESLint `9` + `eslint-config-next` `16.3.5` | `package.json`, `eslint.config.mjs` |

### 2.2 Scripts (`package.json`)

`dev` (`next dev`), `build` (`next build`), `start`, `lint` (`eslint`), `test` (`vitest run`), `test:watch`, `create-super-admin` (`tsx scripts/create-super-admin.ts`), `seed-orders` (`tsx scripts/seed-orders.ts`). `[VERIFIED]`

### 2.3 Top-level layout

- `src/app/**` — routes, layouts, pages, route handlers.
- `src/actions/**` — server actions (`orders`, `branches`, `branch-operations`, `customers`, `reports`, `financial`, `attendance`, `billing`, `store`, `onboarding`, `admin-dashboard`, `branch-account`, `order-counters`). `[VERIFIED]` — `ls src/actions`.
- `src/super-admin/**` — platform actions (`billing`, `organizations`, `plans`, `users`), data loaders, panels, nav. `[VERIFIED]`
- `src/lib/**` — auth, billing, supabase clients, features, store, i18n, validators, formatting, cash, phone, notification helpers. `[VERIFIED]`
- `src/services/**` — branch-scoped query/mutation services (`orders`, `customers`, `products`, `services`, `employees`, `expenses`, `attendance`, `branches`, `cash`, `users`, `auth`, `product-sales`, `branch-home`), `result.ts`. `[VERIFIED]`
- `src/components/**` — billing, branch, admin, landing, layout, features, UI primitives. `[VERIFIED]`
- `src/types/database.ts` — hand/generated Supabase DB types.
- `supabase/migrations/0001`–`0040`, `supabase/combined_migrations.sql`, `supabase/.temp/cli-latest`.
- `tests/**` — `billing/`, `actions/`, `validators/`, `helpers/`, `stubs/`. `[VERIFIED]`
- `scripts/` — `create-super-admin.ts`, `seed-orders.ts`. `docs/` — `clerk-setup.md`, `stack.txt`, `plan developement.txt`. `steps/` — `step1.txt`…`step8.txt`. `.opencode/agents/PAYPAL_IMPLIEMNTATION_ROLES.md` — billing spec/decisions D1–D20. `[VERIFIED]`

---

## 3. Routes, Pages & HTTP Endpoints

### 3.1 Pages (30 `page.tsx` files) `[VERIFIED]`

| Route | Guard / access | Feature gate | Notes / evidence |
| --- | --- | --- | --- |
| `/` | public | — | Landing/marketing (`src/app/page.tsx`) |
| `/login` | public; redirects signed-in users by role | — | `src/app/(auth)/login/page.tsx`, `redirectIfAuthenticated()` `guard.ts:398-424` |
| `/sign-up` | public | — | `src/app/(auth)/sign-up/page.tsx` |
| `/onboarding` | Clerk session, no profile yet | — | creates org (`trialing`, 14-day trial) + admin profile; `src/actions/onboarding.ts` |
| `/admin` | `requireAdmin` via layout | — | dashboard; first-branch redirect logic `admin/layout.tsx:40-58` |
| `/admin/billing` | `requireAdmin({allowBillingBlocked:true})` | — | only admin route reachable when blocked (`admin/layout.tsx:28-29`); super_admin redirected to `/super-admin/billing` (`admin/billing/page.tsx:23-27`) |
| `/admin/upgrade` | `requireAdmin()` (no blocked exception) | — | self-service upgrades/downgrades (`admin/upgrade/page.tsx:19`) |
| `/admin/features` | `requireOperational` | — | shows plan feature state (`admin/features/page.tsx:15-30`) |
| `/admin/branches` | `requireAdmin` | — | first-branch form exempt from redirect (`admin/layout.tsx:40-58`) |
| `/admin/branches/[branchId]` | `requireAdmin` + branch scope in page/data | — | branch detail tabs; passes `low_stock_alerts` to UI only (`branches/[branchId]/page.tsx:31`) |
| `/admin/employees` | `requireAdmin` (layout) | — | page guard read via layout; actions use admin check |
| `/admin/expenses` | `requireAdmin` + `requireFeature("expenses")` | expenses | `admin/expenses/page.tsx:24` |
| `/admin/products` | `requireAdmin` + `requireFeature("products")` | products, low_stock_alerts display | `admin/products/page.tsx:24,29,51` |
| `/admin/reports` | `requireAdmin` + `requireFeature("reports")` | reports | `admin/reports/page.tsx:21` |
| `/admin/service-distribution` | `requireAdmin` + `requireFeature("reports")` | reports | `admin/service-distribution/page.tsx:19` |
| `/admin/services` | `requireAdmin` (layout) | — | `admin/services/page.tsx:27` uses `getEnabledFeatures` for UI only |
| `/admin/store` | `requireOperational` + `hasFeature("online_store")` | online_store | shows locked state when disabled (`admin/store/page.tsx:21-31`) |
| `/branch` | `requireBranch` | — | branch home (`src/app/branch/page.tsx`) |
| `/branch/orders` | `requireBranch` | pickup_scheduling/delivery UI toggles | `branch/orders/page.tsx:24`, `orders-list.tsx:103-104` |
| `/branch/orders/new` | `requireBranch` | pickup_scheduling UI toggle | `branch/orders/new/page.tsx:40`, `add-order-form.tsx:158` |
| `/branch/customers` | `requireBranch` + `requireFeature("customers")` | customers | `branch/customers/page.tsx:20` |
| `/branch/products` | `requireBranch` + `requireFeature("products")` | products | `branch/products/page.tsx:12` |
| `/store/[slug]` | public | online_store + published + billing-active via `hasFeature` | `loadPublishedStore` (`src/lib/store.ts:142-162`) |
| `/store/[slug]/order` | public | online_store | online order form; file has pre-existing uncommitted user edit |
| `/billing-blocked` | signed-in, blocked non-admin | — | branch staff/accountant blocked screen; admins redirected to `/admin/billing?blocked=1` (`src/app/billing-blocked/page.tsx:27-45`) |
| `/super-admin` | `requireSuperAdminArea` (layout) | — | platform overview |
| `/super-admin/billing` | `requireSuperAdminArea` (layout) | — | platform billing panel |
| `/super-admin/organizations` | `requireSuperAdminArea` | — | org plan/features/active controls |
| `/super-admin/plans` | `requireSuperAdminArea` | — | plan CRUD |
| `/super-admin/users` | `requireSuperAdminArea`; actions use `requireSuperAdmin` | — | admin/accountant management via Clerk + Supabase |

Layouts: root (`ClerkProvider`, Cairo font, metadata, RTL/lang), `(auth)`, `admin` (billing banner + nav + first-branch redirect), `branch` (billing banner + nav), `super-admin`. `[VERIFIED]` — `find src/app -name "layout.tsx"`.

### 3.2 HTTP route handlers (3) `[VERIFIED]`

| Endpoint | Auth | Behaviour | Evidence |
| --- | --- | --- | --- |
| `POST /api/branch/orders/check-basket` | calls `requireBranch()` | reads `{branchId, basketNumber, excludeOrderId}` from body and calls `isBasketAvailable` (RLS client); catches all errors and returns 500 JSON | `src/app/api/branch/orders/check-basket/route.ts:5-37`, `src/services/orders.service.ts:140-174` |
| `POST /api/webhooks/paypal` | PayPal signature verification (`verify-webhook-signature`), fail-closed if `PAYPAL_WEBHOOK_ID` missing | stores/dedupes event by `event_id`; handles `PAYMENT.CAPTURE.COMPLETED`, `CHECKOUT.ORDER.COMPLETED`, `PAYMENT.CAPTURE.DENIED`; re-fetches order from PayPal and verifies before `complete_billing_payment` | `src/app/api/webhooks/paypal/route.ts`, `src/lib/billing/paypal.ts:295-336` |
| `GET/POST /api/cron/billing` | `Authorization: Bearer $CRON_SECRET` (rejects if unset) | runs `syncBillingLifecycle()` + `reconcilePendingPayments()` hourly via Vercel cron `0 * * * *` | `src/app/api/cron/billing/route.ts:10-42`, `vercel.json` |

---

## 4. Database

### 4.1 Migration history `[VERIFIED]`

- 41 SQL files in `supabase/migrations/`, numbered `0001`–`0040`, plus `supabase/combined_migrations.sql`.
- Duplicate numeric prefixes exist: `0010_*` (2 files), `0011_*` (2 files), `0014_*` (2 files). Numbering gaps: no `0018`, `0019`, `0024`, `0025`. Ordering is lexicographic and manual (SQL editor), not CLI-tracked. `[VERIFIED]` — `ls supabase/migrations`.
- `combined_migrations.sql` ends at the Clerk/RLS rewrite (0031-era) and **contains no billing objects** (`grep "0039\|billing_payments\|complete_billing_payment" supabase/combined_migrations.sql` → none). `docs/clerk-setup.md` still recommends pasting it for a fresh database, so fresh-database setup is stale relative to `0032`–`0040`. `[VERIFIED]`
- **Remote application state:** not queryable from this environment (no Supabase CLI installed, no DB connection made). Previous work context indicated `0039` was confirmed applied and `0040` was not confirmed; treat both as `[UNKNOWN]` until verified in the dashboard. `[UNKNOWN]`

### 4.2 Tables (29 typed tables in `src/types/database.ts`) `[VERIFIED]`

| Group | Tables |
| --- | --- |
| Identity/tenancy | `organizations`, `profiles`, `login_codes`, `branch_user_access`, `subscriptions` |
| Branches/ops | `branches`, `employees`, `attendance`, `attendance_punches`, `branch_cash`, `branch_cash_log`, `expenses` |
| Catalog | `services`, `service_categories`, `products` |
| Sales/orders | `customers`, `orders`, `order_items`, `basket_occupied`, `branch_order_counters`, `branch_order_counter_audit`, `product_sales`, `product_sale_items` |
| Online store | `store_settings` |
| Plans/features | `plans`, `organization_features` |
| Billing | `billing_payments`, `paypal_webhook_events`, `billing_audit_log` |

Enums: `user_role`, `attendance_punch_type`. `[VERIFIED]` — `src/types/database.ts`.

Key schema notes:

- **`organizations`** gained `organization_id`-related tenancy columns and `plan_id` (`0030`, `0033`), then billing columns `trial_ends_at`, `current_period_start`, `current_period_end`, `grace_ends_at`, `billing_currency` (default `'USD'`), `pending_plan_id`, `pending_plan_effective_at` (`0039_billing.sql:33-40`). `subscription_status` check allows `trialing | active | past_due | canceled | unpaid | paused | incomplete | incomplete_expired` (`0030_multitenancy.sql:60-68`). `[VERIFIED]`
- **`plans`** (`id` slug-checked, `name`, `description`, `price numeric(10,2)`, `currency` default `MAD`, `features text[]`, `is_active`, `sort_order`) seeded with `starter` 199, `business` 399, `enterprise` 699 in MAD; `0035` appends `online_store` to `business` and `enterprise`; `enterprise` has all 8 feature keys across seeds/updates (`0033_plans_features.sql:68-111`, `0035_online_store.sql:82-91`). `[VERIFIED]`
- **`organization_features`** holds per-tenant overrides; RLS enabled with no policies → service-role only (`0033:63-65`). `[VERIFIED]`
- **`store_settings`** one row per organization, RLS enabled with no policies → service-role only (`0035_online_store.sql:22-55`). `[VERIFIED]`
- **`orders`** gained `pickup_at` (`0032`), `source` (`walk_in | online`) and `customer_note` (`0035`), pickup/delivery address and lat/lng (`0036`). `[VERIFIED]` — migration headers and `src/actions/store.ts:252-279`.
- **`services`** gained `category_id`, `show_in_store`, `image_url` via `0037`/`0038`; `service_categories` is branch-scoped with soft delete (`0038`). `[VERIFIED]` — migration headers, `src/lib/store.ts:195-220`, `src/lib/validators/branch-operations.ts`.
- **Billing tables** (`0039_billing.sql:45-110`):
  - `billing_payments`: `id`, `organization_id`, `plan_id`, `status` (`pending|completed|failed|refunded`), `amount_mad`, `amount_usd`, `fx_rate`, `paypal_order_id` unique, `paypal_capture_id` unique, `paypal_payer_id`, `paypal_status`, `period_start`, `period_end`, `failure_reason`, `created_by`, `created_at`, `completed_at`; plus `payment_method` (`paypal|card`, default `paypal`) added by `0040_billing_payment_method.sql:9-24`. `[VERIFIED]`
  - `paypal_webhook_events`: `event_id` PK, `event_type`, `resource_id`, `payload`, `status` (`received|processed|failed|ignored`), `error`, timestamps. `[VERIFIED]`
  - `billing_audit_log`: `id`, `organization_id`, `actor_profile_id`, `actor_role`, `action`, `before`, `after`, `metadata`, `created_at`. `[VERIFIED]`

### 4.3 Functions / RPCs in generated types (17) `[VERIFIED]`

`complete_billing_payment`, `verify_login_code`, `is_super_admin`, `is_admin`, `is_accountant`, `has_financial_access`, `branch_check_in`, `branch_check_out`, `next_branch_order_number`, `create_order_with_cash`, `update_order_with_cash`, `mark_order_paid`, `finish_order`, `soft_delete_order`, `increase_order_counter`, `get_branch_finance_summary`, `get_finance_report` (`src/types/database.ts`, `Functions`). Exact SQL-vs-types parity for every signature was not diffed in depth. `[UNKNOWN]`

**`complete_billing_payment`** (`0039_billing.sql:189-329`): `security definer`, revoked from `public/anon/authenticated`, granted to `service_role` only. Locks the payment row `for update`; returns `alreadyCompleted: true` if already `completed`; rejects non-`pending`; rejects duplicate `paypal_capture_id`; locks the organization row; sets payment `completed`, stores capture/payer/status/period; sets org `active`, `plan_id = payment.plan_id`, clears trial, sets `current_period_start/end` (`now()` / `now() + interval '1 month'`), `grace_ends_at = period_end + 5 days`; clears pending downgrade when the paid plan matches the pending plan or is an upgrade; writes `payment.completed` audit row. `[VERIFIED]`

### 4.4 RLS and security hardening `[VERIFIED]`

- `billing_payments`, `paypal_webhook_events`, `billing_audit_log`: RLS enabled, `revoke all ... from anon, authenticated`, `grant all ... to service_role` (`0039_billing.sql:114-125`). `[VERIFIED]`
- `organizations`: `revoke update ... from public, anon, authenticated`; `grant update (name, slug) ... to authenticated`; `grant update ... to service_role` (`0039:131-135`). A `before update` trigger `organizations_guard_billing_columns()` raises `42501` if `authenticated`/`anon` changes `plan_id`, `subscription_status`, trial/period/grace dates, `billing_currency`, `pending_plan_*` (`0039:141-180`). `[VERIFIED]`
- `plans`, `organization_features`, `store_settings`: RLS enabled with no policies (closed to anon/authenticated; service-role only). `[VERIFIED]`
- Branch-scoped RLS policies were rewritten for Clerk in `0031_clerk_auth.sql` (e.g. `profiles read own`, `orders branch staff all`, `order_items branch staff all`, `basket_occupied branch staff all`, `customers branch staff all`, `services branch staff read live`, `products branch staff read live`, etc.) using `current_profile_id()` / `current_org_id()`. `[VERIFIED]` — `0031:520-845` (spot-read; not every policy line audited).
- `login_codes` and `verify_login_code` remain in the schema from the pre-Clerk 2FA flow; no runtime usage was found in app code during greps. `[INFERRED]` (legacy remnants; full call-site audit not performed).

---

## 5. Authentication & Authorization

### 5.1 Identity resolution `[VERIFIED]`

- `src/proxy.ts` runs `clerkMiddleware`, sets `x-pathname` header for layouts, and does **not** do role checks (`proxy.ts:4-24`).
- `resolveProfileForClerkUser()` (`guard.ts:187-259`) resolves Clerk `userId` → `profiles` row via service client:
  1. lookup by `profiles.clerk_id`; retries transient errors 3 times (`guard.ts:107-150`);
  2. on first sign-in, if `clerk_id` is null and exactly one profile matches the Clerk email (escaped ILIKE), links `clerk_id` + `email`; ambiguous matches are refused (`guard.ts:208-258`).
- `getSessionProfile()` (`guard.ts:164-174`) returns `null` for billing-blocked non-super-admin profiles. `resolveSessionProfile()` (`guard.ts:181-185`) skips the billing gate for blocked/grace screens.
- Navigation away from auth pages: `redirectIfAuthenticated()` sends blocked admins to `/admin/billing?blocked=1` and blocked branch staff to `/billing-blocked` (`guard.ts:398-424`). `[VERIFIED]`

### 5.2 Guards `[VERIFIED]` (all in `src/lib/auth/guard.ts`)

| Guard | Requires | Billing handling |
| --- | --- | --- |
| `requireAdmin({allowBillingBlocked?})` | active profile with dashboard role (`super_admin`, `admin`, `accountant`); attaches `branchScope` from `branch_user_access` | non-super-admin blocked → `redirect("/admin/billing?blocked=1")` unless `allowBillingBlocked` (`:268-303`) |
| `requireRole([...])` | `requireAdmin` + role allow-list | same as `requireAdmin` |
| `requireSuperAdmin()` | `requireRole(["super_admin"])` | super_admin bypasses billing block |
| `requireSuperAdminArea()` | `requireAdmin`; non-super-admin → `/admin` | `:363-367` |
| `requireOperational()` | `super_admin` + `admin` | `:377-379` |
| `requireFinancial()` | `super_admin` + `admin` + `accountant` | `:382-384` |
| `requireBranch()` | active `branch_employee`, not dashboard role, assigned branch via `branch_user_access`/`profiles.branch_id` | blocked → `/billing-blocked` (`:462-520`) |
| `canAccessBranch()` | role/session branch-scope check | `:330-337` |

- `roles.ts` defines `canAccessDashboard`, `canOperate`, `canAccessFinancial`, `canLogin`, `isBranchEmployee`, `toBranchScope`, `hasBranchScopeAccess`. `[VERIFIED]` — `src/lib/auth/roles.ts`.
- Login 2FA is now Clerk-side (comment `src/lib/auth/roles.ts:93`; `docs/clerk-setup.md`), not Supabase `login_codes`. `[VERIFIED]`
- Password policy is enforced by the Clerk instance (docs cite 15+ characters); `scripts/create-super-admin.ts` bootstraps/promotes a super admin from env (`SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`) via Clerk Backend API + Supabase service role. `[VERIFIED]` — script header, `docs/clerk-setup.md:66-96`.

### 5.3 Tenant isolation model `[INFERRED]`

- Clerk token → Supabase RLS for all RLS-client queries (`getSupabase()`), tenant derived from `profiles.organization_id`.
- Admin actions additionally enforce branch scope in app code (`actions/branches.ts`, `canAccessBranch`).
- Service-role client bypasses RLS and is used deliberately in guards, onboarding, billing, features, storefront, and super-admin/select admin actions; safety therefore depends on each caller doing its own auth check. `[VERIFIED]` usage sites; residual risk in §11.

---

## 6. Supabase Usage

### 6.1 Clients `[VERIFIED]`

| Client | File | Auth | Use |
| --- | --- | --- | --- |
| Server RLS client `getSupabase()` | `src/lib/supabase/server.ts:34-55` | `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `accessToken` from Clerk `auth().getToken()`, cached per request with React `cache()` | server components/actions/route handlers acting as the signed-in user |
| Browser client `createClient()` | `src/lib/supabase/client.ts:26-47` | anon key + `window.Clerk.session.getToken()` | client components (if any; most reads happen server-side) |
| Service client `createServiceClient()` | `src/lib/supabase/service.ts:14-30` | `SUPABASE_SERVICE_ROLE_KEY`; throws if missing; `persistSession:false`, `autoRefreshToken:false` | privileged server code only |

- No `@supabase/ssr`; rationale documented in `server.ts:19-23` and `client.ts:19-25` (SSR helper incompatible with `accessToken`). `[VERIFIED]`

### 6.2 Where service-role is used

- Guards (`profiles` lookup/link), onboarding (org + first admin creation with rollback), feature resolution (`getOrganizationFeatures`), billing modules (queries, service, actions, webhook, cron), super-admin actions/data (organizations, plans, users, billing), online storefront (`src/lib/store.ts`, `createOnlineOrderAction`), admin dashboard action, auth service, notifications etc. `[VERIFIED]` — greps across `src/actions`, `src/super-admin`, `src/lib`, `src/services`.
- Browser exposure check: service client is in `"server-only"` modules (`src/lib/supabase/service.ts:1`), and `SUPABASE_SERVICE_ROLE_KEY` is not a `NEXT_PUBLIC_*` variable. `[VERIFIED]`

### 6.3 Auth/RLS bridge

- `0031_clerk_auth.sql` adds `public.current_profile_id()` mapping `auth.jwt() ->> 'sub'` → `profiles.id` (with legacy UUID fallback) and rewrote functions/policies that used `auth.uid()`. `[VERIFIED]` — migration header + helpers.
- `docs/clerk-setup.md` documents the required Clerk ↔ Supabase third-party-auth integration and the `role: authenticated` claim requirement. `[UNKNOWN]` whether the remote dashboard currently matches these instructions.

### 6.4 Environment variables (names only)

- Present in `.env.local` (names only): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL` (empty), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` (empty), `SMTP_PASS` (empty), `SMTP_FROM` (empty), `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL`, `CRON_SECRET`, `PAYPAL_ENV`, `PAYPAL_API_URL`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` (empty). `[VERIFIED]` — `sed -E 's/=.*//' .env.local`. `.env*` is gitignored and no env files are tracked (`git ls-files | grep '^\.env'` → none). `[VERIFIED]`
- Referenced in code: `APP_URL`, `CLERK_SECRET_KEY`, `CRON_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NODE_ENV`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV`, `PAYPAL_WEBHOOK_ID`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`. `[VERIFIED]` — grep of `process.env.*`.
- **Unused variable:** `PAYPAL_API_URL` is defined in `.env.local` but not referenced anywhere in `src/`, `scripts/`, or `next.config.ts`; `src/lib/billing/paypal.ts:64-68` derives the base URL solely from `PAYPAL_ENV === "live"`. `[VERIFIED]`
- **`NEXT_PUBLIC_*` safety:** the only `NEXT_PUBLIC_*` vars read are Supabase URL/anon key (expected public, publishable key equivalents). PayPal client ID is read server-side (`process.env.PAYPAL_CLIENT_ID`) and passed as a prop (`admin/billing/page.tsx:54`, `admin/upgrade/page.tsx:36`), so no secret is exposed; bank/card data never touches our servers (CardFields iframes). `[VERIFIED]`
- **Secrets scan:** no hardcoded credentials found in `src/`, `scripts/`, `docs/`, or config. Only placeholders in `docs/clerk-setup.md:35-36` (`pk_test_...`, `sk_test_...`) and a dummy test value in `tests/billing/paypal.test.ts:38`. A `git log -S` scan over history for `sk_live` and `PAYPAL_CLIENT_SECRET=` returned nothing. `[VERIFIED]` (grep-based; not a full binary/history secret scan).

---

## 7. Billing & Subscriptions (PayPal)

Spec/decision source: `.opencode/agents/PAYPAL_IMPLIEMNTATION_ROLES.md` (D1–D20, architecture §5, workflow §6–8). Implementation commits `361b55d`, `b371fb6`, `b4303d4`. `[VERIFIED]`

### 7.1 State model & math `[VERIFIED]`

- `src/lib/billing/state.ts`: `GRACE_DAYS = 5`, `TRIAL_DAYS = 14`, `EXISTING_TENANT_FREE_DAYS = 30` (`:19-21`). Blocked statuses: `paused`, `canceled`, `incomplete`, `incomplete_expired` (`:25-30`). `unpaid` is terminal blocked (`:126-134`). Unknown status fails closed (`:136-144`).
- `evaluateBillingState(org, now)` derives phase from timestamps, so delayed cron never leaves stale access: `trial` (before `trial_ends_at`), `active` (before `current_period_end`), `grace` (until `grace_ends_at`, default due + 5 days), `blocked` after; grace/days-left computed live (`:98-179`). `past_due` with a missing due date returns phase `grace` while `grace_ends_at` is still in the future (`:154-161`).
- `desiredStoredStatus()` returns `past_due` for grace, `unpaid` for blocked, `trialing`/`active` for reachable phases (`:182-188`). `paymentDue()` true in grace or blocked (`:191-193`).
- `src/lib/billing/currency.ts`: `BILLING_CURRENCY = "USD"`, `DISPLAY_CURRENCY = "MAD"`, `MAD_PER_USD = 10`, `madToUsd` rounds to 2 decimals (`:11-23`), `toPaypalAmount` formats `"19.90"` (`:26-28`), `usdAmountMatches` compares cents (`:31-36`), `addBillingMonth` clamps month-end in UTC (`:43-63`). `formatMoney`/`formatUsd` in `src/lib/format.ts:3-24`.
- Persisted period math: `complete_billing_payment` uses `now()` and `now() + interval '1 month'` and sets `grace_ends_at = period_end + interval '5 days'` (`0039_billing.sql:200-204, 263-273`). MySQL/Postgres month interval clamps Jan 31 → Feb 28/29 (consistent with `addBillingMonth`), `[INFERRED]` from PostgreSQL semantics; not executed here.
- Onboarding creates `trialing` org with `trialDates(now)` (trial end + grace end) and selected active plan (fallback `starter`) (`src/actions/onboarding.ts:75-96`). Migration `0039:181-188` backfills existing `active/trialing/incomplete` orgs to `active` with 30 free days from apply time (D15). `[VERIFIED]` in SQL; remote execution `[UNKNOWN]`.

### 7.2 Server flow `[VERIFIED]`

- **`createPaypalOrderAction(input)`** (`src/actions/billing.ts:158-351`):
  - `requireAdmin({ allowBillingBlocked: true })`; role must be exactly `admin` (`:162-165`).
  - rejects manually blocked statuses (`paused/canceled/incomplete*`) (`:181-183`);
  - loads org + current plan server-side via service client; optional `planId` = upgrade only if active, MAD, and price strictly higher; else renew effective/pending-due plan (`:189-222`);
  - blocks early renewal if not due (`:224-228`), converts price MAD→USD server-side (`:230-234`);
  - reuses a pending payment/order created in the last 30 minutes for same org/plan/amount/method (`:238-265`);
  - inserts `billing_payments` `pending` with `amount_mad`, `amount_usd`, `fx_rate`, `payment_method`, `created_by` (`:267-285`);
  - calls `createPaypalOrder` (`intent: CAPTURE`, `custom_id = payment.id`, `PayPal-Request-Id = payment.id`, USD amount); for `method: "card"` adds `payment_source.card.attributes.verification.method = "SCA_WHEN_REQUIRED"` and `experience_context` with `NO_SHIPPING`, `PAY_NOW`, and return/cancel URLs (`src/lib/billing/paypal.ts:182-241`; `billing.ts:287-307`);
  - records failures via `recordPaymentFailure`, stores `paypal_order_id`/`paypal_status`, writes audit `payment.checkout_started` or `plan.upgrade_checkout_started` (`:308-342`).
  - `returnUrl`/`cancelUrl` use `resolveAppOrigin()`: `APP_URL` if set, else request host/proto (`:83-109`); **both card URLs hardcode `/admin/billing`** even when checkout starts on `/admin/upgrade` (`:299-304`).
- **`capturePaypalOrderAction({orderId})`** (`actions/billing.ts:358-440`):
  - admin-only + billing-blocked allowed (`:362-365`);
  - payment must belong to session org; `completed` returns idempotent success; only `pending` accepted (`:373-388`);
  - captures via PayPal, on failure re-fetches order and accepts only `COMPLETED` (handles webhook/retry race) (`:390-412`);
  - `verifyPaypalOrderForPayment` checks order status `COMPLETED`, matching `custom_id`, currency `USD`, amount equals stored `amount_usd`, completed capture with matching currency/amount (`src/lib/billing/service.ts:67-110`);
  - on verification failure marks failed; otherwise calls `completeBillingPayment` RPC (idempotent) and revalidates paths (`:414-439`).
- **`schedulePlanDowngradeAction`** (`actions/billing.ts:447-540`): admin-only; target must be active MAD plan with lower price than current; if no future period/trial end applies immediately, else stores `pending_plan_id` + `pending_plan_effective_at = current_period_end ?? trial_ends_at`; audited (`plan.downgrade_applied` / `plan.downgrade_scheduled`).
- **`cancelScheduledPlanChangeAction`** (`actions/billing.ts:543-583`): clears pending plan, audited `plan.downgrade_cancelled`.
- **Webhook** (`src/app/api/webhooks/paypal/route.ts`): JSON parse → signature verification via PayPal `/v1/notifications/verify-webhook-signature` (requires `PAYPAL_WEBHOOK_ID`; fails closed if missing, `paypal.ts:295-313`) → dedupe on `paypal_webhook_events.event_id` (processed/ignored duplicates return 200; failed events may retry; unique race handled) → ignores irrelevant event types → locates payment by `paypal_order_id` from event resource/related order id → `PAYMENT.CAPTURE.DENIED` marks pending failed → otherwise re-fetches order from PayPal, verifies, calls `completeBillingPayment`, marks event processed and revalidates paths; errors mark event failed and return 500 so PayPal retries (`route.ts:44-224`).
- **Cron** (`src/app/api/cron/billing/route.ts`, `vercel.json` hourly):
  - `syncBillingLifecycle()` (`service.ts:203-318`) iterates all orgs: applies due pending downgrades (updates `plan_id`, clears pending, audit `plan.downgrade_applied`); for non-manual-blocked statuses transitions `active/trialing/past_due` → `past_due` or `unpaid` per derived phase, sets `grace_ends_at` if missing, audit `subscription.*`.
  - `reconcilePendingPayments()` (`service.ts:330-377`) checks up to 25 pending payments with `paypal_order_id` older than 15 minutes against PayPal; completes verified ones; marks `VOIDED` orders failed.
  - Auth: requires `CRON_SECRET`; rejects if unset (`route.ts:10-15, 29-42`).

### 7.3 PayPal client `[VERIFIED]`

- `src/lib/billing/paypal.ts`: no SDK, `fetch` with timeouts; OAuth2 client-credentials token cached in-memory with 60s safety margin (`:86-140`); `createPaypalOrder` (`POST /v2/checkout/orders`), `capturePaypalOrder` (`POST .../capture`), `getPaypalOrder` (`GET`), webhook header reader + `verifyPaypalWebhookSignature` (`:243-336`). Base URL: `PAYPAL_ENV === "live"` → `api-m.paypal.com`, else sandbox (`:64-68`). Secrets read from `PAYPAL_CLIENT_ID`/`PAYPAL_CLIENT_SECRET` only server-side; errors throw `PaypalApiError` (`:11-21, 70-77`).
- Test helper `resetPaypalTokenCache()` exists for tests (`:81-84`).

### 7.4 Tenant UI `[VERIFIED]`

- `/admin/billing` (`src/app/admin/billing/page.tsx`) loads `getOrganizationBillingDetails` (service-role, last 20 payments, plans, evaluation, `src/lib/billing/queries.ts:59-144`); renders `BillingBoard` with status badge, dates/grace countdown, plan/pending plan, payment history table, `PaypalCheckoutButton` (wallet + card modal), cancel scheduled downgrade, payment history only (no invoices/PDF); passes `clientId` and `sandbox` flags.
- `/admin/upgrade` (`src/app/admin/upgrade/page.tsx`, `upgrade-board.tsx`) shows plans, current/pending plan, upgrade via `PaypalCheckoutButton` (pay now) and downgrade scheduling/cancel via actions. **Blocked admins cannot open this page** because layout/page use non-exempt `requireAdmin()` (`admin/layout.tsx:28-29`, `upgrade/page.tsx:19`), even though the underlying actions allow blocked admins.
- `/billing-blocked` (`src/app/billing-blocked/page.tsx`): blocked screen for branch staff/accountant with localized explanation, sign-out and home buttons.
- `BillingBanner` rendered in admin layout (non-super-admin) and branch layout (`admin/layout.tsx:66-72`, `branch/layout.tsx:41`, `src/components/billing/billing-banner.tsx`), driven by `session.billing` evaluation; `canPay` only for `admin`.
- `PaypalCheckoutButton` (`src/components/billing/paypal-checkout-button.tsx`): loads SDK via `src/components/billing/paypal-sdk.ts` (`components=buttons,funding-eligibility,card-fields`, sandbox `buyer-country=US`); on eligibility uses `PaypalCardDialog` (modal with hosted CardFields iframes, order created with `method: "card"`, capture through existing action after 3DS handled by SDK), else falls back to hosted `fundingSource: card` button, else standard PayPal button (`grep` evidence `paypal-checkout-button.tsx:30-197,235-255`; `paypal-card-dialog.tsx:42-104`). `[VERIFIED]` by code; live sandbox behaviour `[UNKNOWN]`.
- i18n: `billing` dictionary blocks exist in both `ar` (`dictionaries.ts:536`) and `fr` (`dictionaries.ts:2305`); full prose not proof-read. `[VERIFIED]` existence; copy quality not audited.

### 7.5 Super-admin billing `[VERIFIED]`

- `/super-admin/billing` guarded by `requireSuperAdminArea` layout + `requireSuperAdmin` in actions; `getSuperAdminBillingData()` loads all orgs with derived phase/due/grace/plan/pending plan, last 100 payments, last 100 audit rows, plans (`src/super-admin/billing-data.ts:28-157`); `BillingAdminPanel` exposes activate/pause (`setOrganizationActiveAction`), plan change (`setOrganizationPlanAction`), extend trial (`extendTrialAction`) and lists payments/audit/org subscriptions (`src/super-admin/components/billing-admin-panel.tsx`).
- `/super-admin/organizations` exposes plan assignment and feature toggles (`setOrganizationPlanAction`, `setOrganizationFeatureAction`); `/super-admin/plans` plan CRUD (`upsertPlanAction`); `/super-admin/users` creates/updates/deactivates admin/accountant accounts via Clerk + Supabase (`src/super-admin/actions/users.ts`). `[VERIFIED]`
- Audit writes: `writeBillingAudit()` → `billing_audit_log` (never throws to callers, `src/lib/billing/service.ts:35-51`). Audited actions observed: payment checkout/completion/failure-related, plan upgrade/downgrade (started/applied/scheduled/cancelled), subscription status changes via cron, manual activate/pause, trial extended, admin plan change. **Not audited:** `upsertPlanAction` (plan create/edit/delete?) and `setOrganizationFeatureAction` (feature override toggle) — no `writeBillingAudit` call in those functions (`src/super-admin/actions/plans.ts`). `[VERIFIED]`
- `extendTrialAction` (`src/super-admin/actions/billing.ts:29-118`): requires super admin; days `1..90`; rejects only `subscription_status === "paused"` (not `canceled`/`incomplete*`/`unpaid`); bases new trial end on later of now/existing trial end/current period end; sets `trialing`, new trial/grace end, clears current period, moves pending downgrade effective date to new trial end; audited `trial.extended`.
- `setOrganizationActiveAction` (`src/super-admin/actions/organizations.ts:29-99`): super admin only; refuses deactivating own org; `active=true` sets `active` with fresh 1-month period + grace (manual override), `active=false` sets `paused`; audited `subscription.manually_activated` / `subscription.manually_paused`.

### 7.6 Entitlement & billing enforcement `[VERIFIED]`

- `getOrganizationFeatures()` (`src/lib/features-server.ts:64-159`): reads billing columns from `organizations` with service client; **billing blocked → `enabled: []`** defense-in-depth (`:86-99`); no `plan_id` → no features; loads plan + `organization_features`; plan features filtered only by explicit override `false`; **missing plan row fails closed** (`:123-139`); **organization lookup error returns legacy all-features `LEGACY_STATE`** (`:76-84`), as does missing-schema. `configured:false` legacy path is still reachable on transient/non-schema org read error.
- `hasFeature()` and `requireFeature()` (`features-server.ts:162-184`): super_admin bypass in `requireFeature`/`getEnabledFeatures`; failure redirects to `/admin` (or specified) with `?error=feature_disabled&feature=...`.
- Guards (`guard.ts`) implement access blocking on every request (lazy, timestamp-derived): admin → `/admin/billing?blocked=1`, branch → `/billing-blocked`, login redirects blocked non-admins accordingly. Cron updates stored status hourly. `[VERIFIED]`

---

## 8. Feature Matrix

> The user's note says a "PayPal guide" feature list would be pasted after the prompt. No separate pasted list exists in this workspace; the matrix below is built from the in-repo spec `.opencode/agents/PAYPAL_IMPLIEMNTATION_ROLES.md` (confirmed requirements §1, decisions D1–D20, architecture §5, sequence §6, rules §8) and the repo itself. If the intended list differs, this matrix should be updated.

### 8.1 Product features

| Feature | Status | Evidence |
| --- | --- | --- |
| Self-service sign-up + organization onboarding (Clerk + `trialing`) | DONE | `src/actions/onboarding.ts`, `(auth)/sign-up`, `(auth)/onboarding` |
| Tenant isolation (org → branches, RLS) | DONE | `0030`, `0031`, guards, RLS clients |
| Branch management + branch-scope assignments | DONE | `src/actions/branches.ts`, `/admin/branches`, `/admin/branches/[branchId]` |
| Roles `super_admin` / `admin` / `accountant` / `branch_employee` | DONE | `roles.ts`, `0031`, guards, `/super-admin` |
| Employees + attendance (check-in/out, punches) | DONE | `attendance`/`attendance_punches` tables, `actions/attendance.ts`, `services/attendance.service.ts` |
| Walk-in orders lifecycle (create/update/delete/paid/finish, cash sync, counters) | DONE | `actions/orders.ts`, `orders.service.ts`, SQL RPCs, tests in `tests/actions/orders.*` |
| Customers per branch (phone matching, customer numbers) | DONE | `actions/customers.ts`, `lib/phone.ts`, `0023_customer_numbers.sql` |
| Services + categories (branch-scoped, soft delete, serial updates) | DONE | `actions/branch-operations.ts`, `0038_service_categories.sql`, `tests/validators/service-category.test.ts` |
| Retail products + inventory/sales + photos bucket | DONE | `0027_products.sql`, `0037_store_catalog.sql` policies, `products.service.ts`, `/admin/products`, `/branch/products` |
| Expenses + branch cash ledger with audit | DONE | `expenses`, `branch_cash`, `branch_cash_log`, `lib/cash.ts`, `actions/branch-operations.ts` |
| Reports / finance / service distribution | DONE | `actions/reports.ts`, `actions/financial.ts`, `/admin/reports`, `/admin/service-distribution` (lint error in `reports.ts:124`) |
| Online storefront (public `/store/[slug]`, settings, online order request) | DONE | `src/lib/store.ts`, `src/actions/store.ts`, `0035`–`0037`; feature-gated |
| Pickup scheduling (`pickup_at`, late badge/filter) | PARTIAL | Schema `0032`, forms/UI toggled by `pickup_scheduling` feature, stored in orders; **no server-side feature enforcement** (feature key only read in UI pages: `branch/orders/page.tsx`, `orders-list.tsx:103`, `new/add-order-form.tsx:158`; `store.ts:191-198` accepts `pickupAt` without checking `pickup_scheduling`) |
| Delivery (`delivery`, address, fee, coords) | PARTIAL | Order fields + store `offers_delivery` check (`src/actions/store.ts:151-159`); `delivery` plan feature only toggles order-list UI (`orders-list.tsx:104`), **not enforced server-side** |
| Low-stock alerts | PARTIAL | Inventory helper/UI prop (`admin/products/page.tsx:51`, `branches/[branchId]/products-panel`), **no server enforcement** of `low_stock_alerts` |
| Plan-based feature flags + per-org overrides | DONE | `plans`, `organization_features`, `src/lib/features.ts`, `features-server.ts`, `/super-admin/plans`, `/super-admin/organizations` |
| Feature gating on pages | PARTIAL | Enforced on expenses, products, reports, service-distribution, customers (branch), store; not on orders/services/branches/employees pages; **server actions mostly ungated** (see §10 P2) |
| Branch count limits (1 / 3 / unlimited advertised) | MISSING | No branch-limit check found (`grep` `max.*branch\|branch.*limit\|limit.*branch` → none in `src`/`supabase`); landing copy promises limits (`dictionaries.ts` pricing) `[VERIFIED]` |
| Order/customer notifications | PARTIAL / STUB | Client-side WhatsApp/SMS link generators only (`src/lib/order-notification.ts:66-71`, French message `:42-64`); `nodemailer`/SMTP env unused; no server SMS/WhatsApp integration (`docs/stack.txt` mentions server-side SMS/WhatsApp as intended) |
| PWA / offline shell | DONE (with caveat) | `next-pwa` in `next.config.ts`; runtime caches Supabase API NetworkFirst — see risk R3 |
| Arabic default + French toggle + RTL | DONE | `get-dictionary.ts`, `dictionaries.ts`, root layout `dir` handling, Clerk localizations |
| Dark/light theme, responsive UI, shadcn components | DONE | `next-themes`, components in `src/components/ui`, layouts |
| Landing page / pricing / FAQs (699 MAD) | DONE | `src/app/page.tsx`, `dictionaries.ts:235-300, 2025`; price matches DB seed |
| Legal pages / terms referencing fixed FX rate | MISSING / UNKNOWN | Guide §5.6 says fixed FX must be documented in UI/terms; no terms/legal page found in routes (`find src/app -name page.tsx`) |
| Branch/employee self-service storefront publishing | DONE | `/admin/store` settings; requires `online_store` (enabled for `business`/`enterprise` by `0035`) |

### 8.2 PayPal guide features / acceptance requirements

| # | Requirement (guide reference) | Status | Evidence |
| --- | --- | --- | --- |
| B1 | One-time monthly PayPal Checkout; no recurring/automatic billing (D1–D3, §1) | DONE | `paypal.ts` creates `intent: CAPTURE` orders; no vault/subscription APIs; `actions/billing.ts`; guide §8.4 |
| B2 | Server-side order creation; plan/price/currency computed on server (D2–D4, §5.3) | DONE | `actions/billing.ts:158-351`; `currency.ts`; prices from `plans` table |
| B3 | USD conversion at fixed `1 USD = 10 MAD`, rounded to 2 decimals; MAD reference + rate stored (D2–D4) | DONE | `currency.ts:11-36`; `billing_payments.amount_mad/amount_usd/fx_rate` (`0039:52-55`) |
| B4 | Enterprise price 699 MAD authoritative; landing copy corrected (D4) | DONE | `0033:68-111` (699); `dictionaries.ts:267,2025` (699) |
| B5 | Server-side capture + verification of status/amount/currency/custom_id/capture (no trust in browser) (§1, §5.3) | DONE | `service.ts:67-110`; `actions/billing.ts:390-436` |
| B6 | Webhook signature verification via PayPal API; fail closed | DONE (config incomplete) | `paypal.ts:295-336`, `route.ts:65-78`; **`PAYPAL_WEBHOOK_ID` is empty in `.env.local`**, so all webhooks currently fail closed `[VERIFIED]` config gap |
| B7 | Webhook event ID dedupe + idempotent processing on retries/duplicates | DONE | `route.ts:86-128, 144-222`; `paypal_webhook_events`; tests in `tests/billing/webhook.test.ts` |
| B8 | Idempotent payment completion & period renewal (row lock, duplicate capture reject) | DONE | `0039:189-329`; `tests/billing/complete-payment.test.ts` |
| B9 | 14-day trial from onboarding with chosen plan features (D5) | DONE | `onboarding.ts:85-96`; `state.ts:63-69`; `0039` backfill separate |
| B10 | Existing tenants 30 free days from go-live, then normal billing (D15) | DONE in SQL (remote apply `[UNKNOWN]`) | `0039:181-188`; earlier context says 0039 applied, unverified here |
| B11 | 5-day grace: full access for admin + branch staff with visible banners (D6–D7, D17) | DONE | `state.ts`; `admin/layout.tsx:66-72`; `branch/layout.tsx:41`; `billing-banner.tsx`; timer-derived on every request |
| B12 | Whole org blocked after grace; admin can still reach billing to pay; branch blocked screen (D8) | DONE (with upgrade-route caveat) | `guard.ts:268-303, 462-475`; `/billing-blocked`; `admin/layout.tsx:28-29`; `/admin/upgrade` unreachable when blocked (§10 P1) |
| B13 | Successful payment restores access automatically (D9) | DONE | `complete_billing_payment` sets `active`/new period; guards derive from timestamps; `capturePaypalOrderAction` + webhook |
| B14 | No customer-initiated cancellation; non-payment + super-admin pause only (D16) | DONE | No cancel-subscription action/UI; `state.ts` blocked statuses; `setOrganizationActiveAction` |
| B15 | Self-service immediate upgrades at new plan's full monthly USD price (D11) | DONE | `actions/billing.ts:194-204,224-234`; `upgrade-board.tsx`; tests `actions.test.ts` |
| B16 | Self-service downgrades scheduled at period end; no proration/refunds/credits (D12–D13) | DONE | `actions/billing.ts:447-583`; `syncBillingLifecycle` applies pending downgrades; `complete_billing_payment` clears pending appropriately |
| B17 | Super-admin: all org subscriptions, payments, failed/overdue, renewals/downgrades, activate/suspend, extend trial, change plan (D14, §1 "Admin capabilities") | DONE | `super-admin/billing-data.ts`, `components/billing-admin-panel.tsx`, `/super-admin/billing`, `/super-admin/organizations`, actions; "cancellations" list N/A because self-cancel doesn't exist |
| B18 | Every admin billing action authorized server-side + audit trail | PARTIAL | `requireSuperAdmin` everywhere; `billing_audit_log` writes for payments, activation/pause, plan assignment, downgrade, trial; **missing audit for plan CRUD and per-org feature toggle** (`src/super-admin/actions/plans.ts`) |
| B19 | RLS hardening: tenant admins cannot write billing columns/payment tables (D20) | DONE in SQL (remote apply `[UNKNOWN]`) | `0039:114-180`; `0040_billing_payment_method.sql` adds only `payment_method` (`paypal|card` check); `complete_billing_payment` restricted to service_role |
| B20 | Tenant billing UI: plan, status, period, due date, USD price, checkout states, payment history, grace banner/countdown, blocked state (§5.4) | DONE | `/admin/billing`, `billing-board.tsx`, `billing-banner.tsx`, `/billing-blocked` |
| B21 | Self-service plan-change UI replacing request-only flow | DONE | `/admin/upgrade`, `upgrade-board.tsx`; old `src/actions/upgrade.ts` no longer exists (`ls src/actions` → only `billing.ts`) |
| B22 | Branch grace banner (non-blocking) and blocked screen; no payment controls for branch staff | DONE | `branch/layout.tsx:41`; `guard.ts:462-475`; `billing-banner.tsx` `canPay` omitted for branch |
| B23 | Embedded card fields (ACDC/CardFields) on `/admin/billing` + `/admin/upgrade`, modal dialog, full 3DS flow, hosted card fallback (§5.4.1) | DONE in code; sandbox `[UNKNOWN]` | `paypal-sdk.ts`, `paypal-card-dialog.tsx`, `paypal-checkout-button.tsx`; `paypal.ts:214-230`; `0040` payment_method; tests in `actions.test.ts` (card-fields order). Live 3DS not exercised here |
| B24 | Only customer-initiated monthly payment; ledger of pending/failed/refunded payments | DONE | `billing_payments` statuses/cols; `recordPaymentFailure`; history UI |
| B25 | In-app banners/lists only; no email/WhatsApp infrastructure added (D-Notifications) | DONE | No billing mailer; `nodemailer` unused; banners in admin/branch; super-admin billing panel list |
| B26 | Vercel Cron hourly for lifespan + reconciliation **and** lazy checks on request (D18) | DONE | `vercel.json`, `api/cron/billing/route.ts`, `service.ts:203-377`, `state.ts` guard lazy evaluation |
| B27 | Invoices: payment history only, no PDF/tax fields (D19) | DONE | `billing_payments` + history tables; no invoice routes/PDF libs |
| B28 | Arabic + French copy for all billing screens | DONE (existence) | `dictionaries.ts:536` (ar) and `:2305` (fr); copy not proof-read line-by-line |
| B29 | Tests per guide §5.5/§4.6: currency, state, complete-payment, webhook, plan-change, authorization + payment/actions | DONE (adapted naming) | 8 billing test files / 76 tests: `actions` 25, `complete-payment` 11, `cron` 5, `currency` 6, `paypal` 8, `state` 11, `webhook` 10; plan-change and authorization cases live in `actions.test.ts` (guide's `plan-change.test.ts`/`authorization.test.ts` names were not created). `[VERIFIED]` |
| B30 | QA: forged frontend success rejected, wrong amount/currency/org rejected, duplicate capture/webhook rejected, invalid signature rejected | DONE in unit tests | `tests/billing/{actions,webhook,complete-payment,state,currency,paypal,cron}.test.ts`; mocked PayPal fetch (no live calls) |
| B31 | Verification: `npx tsc --noEmit`, ESLint on changed files, `npm test`, `npm run build` | PARTIAL | tsc pass, tests pass, ESLint full run 1 error/38 warnings (§9); `npm run build` NOT run (active dev server owns `.next`) |
| B32 | PayPal Sandbox end-to-end (success, cancel, decline, webhook replay, cron run, 3DS card) before Live | UNKNOWN / NOT DONE here | No automated or manual sandbox evidence in repo; no live transaction attempted |
| B33 | Go-live checklist: live credentials/webhook configured, secrets absent, sandbox/live separated, explicit owner approval, refund/reconciliation procedure documented | PARTIAL / UNKNOWN | PayPal env separation via `PAYPAL_ENV`; secrets not in repo; `PAYPAL_WEBHOOK_ID` empty and `APP_URL` empty; no documented manual refund/reconciliation runbook found in `docs/`; owner approval/sandbox results `[UNKNOWN]` |

---

## 9. Quality Checks

All commands run with the project's Node `v20.20.0` / npm `10.8.0` on 2026-12-20. Read-only checks only.

### 9.1 Type-check `[VERIFIED]`

```
$ npx tsc --noEmit
(no output)
TSC_EXIT=0
```

### 9.2 ESLint `[VERIFIED]`

```
$ npm run lint   # eslint
✖ 39 problems (1 error, 38 warnings)
  1 error and 0 warnings potentially fixable with the `--fix` option.
```

- **Error:** `src/actions/reports.ts:124:7` — `'IncompleteOrdersQuery' is never reassigned. Use 'const' instead` (`prefer-const`).
- Warnings include unused imports/vars (e.g. `src/app/admin/branches/[branchId]/counter-panel.tsx` unused `Badge`/`Table*`; `src/app/store/[slug]/order/online-order-form.tsx` unused `Minus`/`Plus`/`Sparkles`/`Trash2`/`setQuantity`; `src/app/layout.tsx` unused `AppSplash`) and `<img>` element warnings in auth layout, branch nav, landing header/footer, dashboard shell. Full warning list was truncated in output; count is exact (`39 problems`). `[VERIFIED]`

### 9.3 Tests `[VERIFIED]`

```
$ npm test   # vitest run
 ✓ tests/billing/cron.test.ts (5 tests)
 ✓ tests/actions/orders.delete.test.ts (13 tests)
 ✓ tests/billing/webhook.test.ts (10 tests)
 ✓ tests/validators/service-category.test.ts (11 tests)
 ✓ tests/actions/orders.update.test.ts (21 tests)
 ✓ tests/actions/orders.create.test.ts (30 tests)
 ✓ tests/billing/actions.test.ts (25 tests)
 ✓ tests/billing/paypal.test.ts (8 tests)
 ✓ tests/billing/currency.test.ts (6 tests)
 ✓ tests/billing/complete-payment.test.ts (11 tests)
 ✓ tests/billing/state.test.ts (11 tests)

 Test Files  11 passed (11)
      Tests  151 passed (151)
   Duration  3.64s (transform 3.42s, setup 0ms, collect 8.27s, tests 1.79s, environment 7ms, prepare 4.23s)
```

- Billing coverage: 7 files above + `actions.test.ts` = 76 billing tests; orders actions 64; validator 11. `[VERIFIED]`
- Not covered by any test: React/client components (`PaypalCheckoutButton`, `PaypalCardDialog`, banners), `src/lib/auth/guard.ts`, pages/layouts, `check-basket` route, `createOnlineOrderAction`/storefront, super-admin actions, live PayPal network/3DS, webhook signature endpoint (mocked), RLS policies against a real Postgres. `[VERIFIED]` by test-file listing and test titles.

### 9.4 Build `[NOT RUN]`

- An active `next dev` process (Next `16.3.5`, PID 15269 / `node .../next dev`) owns `.next`; the billing guide explicitly says not to run `next build` while a dev server owns the same `.next` directory. Build result is therefore `[UNKNOWN]`. `[VERIFIED]` process list; not executed.

### 9.5 Repo hygiene `[VERIFIED]`

- `git status --short`: ` M src/app/store/[slug]/order/online-order-form.tsx` only (pre-existing user edit; services card commented out — 3 insertions, 2 deletions). No other changes before this report.
- No CI workflows (`.github` absent). No `coverage/`, no Playwright config.
- `next.config.ts` uses `next-pwa` (`dest: "public"`, register/skipWaiting, disabled in dev).

---

## 10. Problems Found

Severity is a recommendation based on impact; all findings cite code.

| # | Severity | Problem | Evidence |
| --- | --- | --- | --- |
| P1 | High | **Blocked admins cannot open `/admin/upgrade`** (or `/admin/features`), even though billing actions deliberately allow blocked admins and the upgrade page is the only self-service upgrade UI. Admin layout exempts only `/admin/billing`; upgrade page calls `requireAdmin()` without `allowBillingBlocked`. Result: a blocked org can renew its current plan on `/admin/billing` but cannot upgrade at the same time; `/admin/upgrade` redirects back to `/admin/billing?blocked=1`. | `src/app/admin/layout.tsx:26-29`, `src/app/admin/upgrade/page.tsx:19`, `src/actions/billing.ts:162,362,451,545` `[VERIFIED]` |
| P2 | High | **Feature gating is inconsistent and mostly UI-only.** Pages gate `expenses`, `products`, `reports`, `service-distribution`, `customers`, `online_store`. Server actions for expenses (`upsertExpenseAction`, `deleteExpenseAction`), products, services, employees, branches, attendance, cash adjustments, order create/update and customer mutations do **not** re-check `hasFeature`; only `actions/store.ts` checks `online_store`. `delivery`, `pickup_scheduling`, `low_stock_alerts` are only used to hide/show UI controls and to pass props (e.g. `orders-list.tsx:103-104`, `add-order-form.tsx:158`, `admin/products/page.tsx:51`, `branch-detail-board.tsx:104`), and `store.ts:191-198` accepts `pickupAt` without checking `pickup_scheduling`. A tenant can still call ungated actions or set fields directly. | `grep` feature key usage in §8.1; `src/actions/branch-operations.ts:61-150,151-800`; `src/actions/orders.ts` (only `requireBranch`, no `hasFeature`); `src/actions/store.ts` `[VERIFIED]` |
| P3 | High | **Feature lookup fails open on organization read errors.** `getOrganizationFeatures()` returns `LEGACY_STATE` with **all 8 features enabled** whenever the `organizations` select returns any error (only logs non-missing-schema errors), e.g. transient DB/network errors or a query error. Missing plan row fails closed, blocked billing fails closed, but an org read failure grants all features. | `src/lib/features-server.ts:76-84` (compare `:123-139`), `:38-44` `[VERIFIED]` |
| P4 | Medium | **`/api/branch/orders/check-basket` ignores the session branch and swallows auth redirects.** It calls `requireBranch()` but reads `branchId` from the request body and passes it to `isBasketAvailable` (RLS client). If the body branch differs from the employee's branch, cross-branch data blocks rely solely on RLS (`basket_occupied` policy). Also the outer `catch` converts `requireBranch()`'s redirect/throw into a 500 JSON response. | `src/app/api/branch/orders/check-basket/route.ts:5-37`; `src/services/orders.service.ts:140-174`; `0031_clerk_auth.sql:699-720` `[VERIFIED]` code path; RLS exact scoping not executed `[INFERRED]` |
| P5 | Medium | **Webhook processing is disabled in the current environment.** `PAYPAL_WEBHOOK_ID` is empty in `.env.local`; `verifyPaypalWebhookSignature` fails closed, so every PayPal webhook POST returns 401. Capture-action path still works, but async webhooks and denied-capture events will not process (reconciliation only covers pending orders older than 15 min that are captured, not denials). | `.env.local` names inspection; `src/lib/billing/paypal.ts:295-304`; `src/app/api/webhooks/paypal/route.ts:76-78` `[VERIFIED]` config gap |
| P6 | Medium | **3DS return/cancel URLs always point to `/admin/billing`**, even for card checkout started from `/admin/upgrade`. Also `APP_URL` is empty so URLs fall back to the incoming Host/X-Forwarded-Host header; any host/redirect misconfiguration affects the 3DS flow. | `src/actions/billing.ts:83-109, 287-305`; `.env.local` `APP_URL` empty `[VERIFIED]` |
| P7 | Medium | **Public storefront action logs customer PII to server logs.** `createOnlineOrderAction` contains leftover debug `console.log(input)`, `console.log(parsed)`, `console.log(services)`, `console.log("order : ", order)` — customer name, phone, addresses, note and order data end up in logs. | `src/actions/store.ts:107-115, 131-135, 252-285` `[VERIFIED]` |
| P8 | Medium | **`extendTrialAction` only rejects `paused` orgs.** `canceled`, `incomplete`, `incomplete_expired`, `unpaid` orgs can be flipped back to `trialing` by a super admin (unpaid may be intended rescue; canceled/incomplete may be surprising). | `src/super-admin/actions/billing.ts:53-55, 75-90` `[VERIFIED]` |
| P9 | Medium | **Audit-log gaps for platform configuration.** `upsertPlanAction` (create/update plan, including price and feature list) and `setOrganizationFeatureAction` (per-org override toggle) do not call `writeBillingAudit`. Only `setOrganizationPlanAction` audits. Product requirement says every admin action on billing/plans is recorded. | `src/super-admin/actions/plans.ts` (single `writeBillingAudit` call in `setOrganizationPlanAction`) `[VERIFIED]` |
| P10 | Medium | **PWA service worker caches Supabase API responses** with `NetworkFirst` for `https://*.supabase.co/*` (24h, 32 entries) even while app is authenticated. On shared devices or after sign-out, cached tenant GET responses may be served or persist in Cache Storage. | `next.config.ts:50-59`, `:10-61` `[VERIFIED]` config; runtime impact `[INFERRED]` |
| P11 | Low–Medium | **Advertised branch limits are not enforced.** Landing/pricing promises 1 / 3 / unlimited branches, but no branch-count check exists in actions or DB policies; any plan can create unlimited branches. | `grep` branch limit → none; `dictionaries.ts` pricing copy; `src/actions/branches.ts` `[VERIFIED]` |
| P12 | Low–Medium | **Manual migration process has drift hazards.** Duplicate numeric prefixes (`0010`, `0011`, `0014`) and gaps (`0018`, `0019`, `0024`, `0025`); no Supabase CLI; `combined_migrations.sql` stops before `0032` and omits billing; `0040` remote application unconfirmed. | `ls supabase/migrations`; `grep` combined file; `docs/clerk-setup.md:86-94` `[VERIFIED]` |
| P13 | Low | **ESLint error** `prefer-const` in `src/actions/reports.ts:124` fails a clean lint; 38 warnings (unused imports/vars, `<img>` usage). | §9.2 `[VERIFIED]` |
| P14 | Low | **`PAYPAL_API_URL` env var is unused** while present in `.env.local`; base URL is controlled only by `PAYPAL_ENV`. Similarly SMTP env vars and `nodemailer` are present but unused (guide says notifications are in-app only). | grep of env usage; `src/lib/billing/paypal.ts:64-68` `[VERIFIED]` |
| P15 | Low | **Stale documentation/defaults:** `README.md` is untouched `create-next-app` boilerplate; root `metadataBase` hardcoded to `https://hicham-laundry.vercel.app` (`src/app/layout.tsx:20`); the PayPal guide header still says "No PayPal code has been written yet… awaiting approval" although code is implemented/committed. `[VERIFIED]` |
| P16 | Low | **`login_codes` + `verify_login_code` legacy artifacts** remain in schema/types after Clerk migration; no runtime call sites found in app code. Risk of confusion only. | `src/types/database.ts`, `0001_auth_admin.sql`, `grep` `[VERIFIED]` schema; unused `[INFERRED]` |
| P17 | Low | **Customer/self-service signup has no abuse control visible** (no CAPTCHA/rate limit in `createOrganizationAction` or `createOnlineOrderAction`); public storefront inserts customers/orders with service role. | `src/actions/onboarding.ts`, `src/actions/store.ts` `[INFERRED]` (no rate-limit code seen) |

---

## 11. Risks & Open Questions

### 11.1 Top risks (ranked)

1. **Billing go-live is not verified end-to-end.** `PAYPAL_WEBHOOK_ID` empty (webhooks 401), `APP_URL` empty (host-fallback 3DS URLs), migration `0040` remote application unconfirmed, ACDC/CardFields dashboard enablement unverified, no sandbox transaction evidence, `npm run build` not run. `[VERIFIED]` gaps / `[UNKNOWN]` live state.
2. **Entitlement bypass:** feature gating is not enforced in most server actions and fails open with all features on organization-read errors; delivery/pickup/low-stock and paid modules can be used or mutated outside plan entitlements. `[VERIFIED]` P2/P3.
3. **Data-privacy & client caching:** PWA caches Supabase responses; public order action logs customer PII (`console.log(input)`); both are easy to fix but must be handled before real customer traffic. `[VERIFIED]` P7/P10.
4. **Schema/remote drift:** manual SQL editor migrations, duplicate prefixes, stale `combined_migrations.sql`, generated types edited by hand; risk of runtime failures or RLS gaps on the live DB (e.g. `0040 payment_method` column missing would make `createPaypalOrderAction` fail insert). `[VERIFIED]` process / `[UNKNOWN]` current drift.
5. **Audit/compliance gaps on platform changes:** plan pricing/feature edits and per-org feature toggles are not logged; trial extension can revive non-paused statuses. `[VERIFIED]` P8/P9.
6. **Operational fragility:** no CI, one lint error, no E2E/UI tests, stale README/guide status, hardcoded metadata base and host-derived 3DS URLs. `[VERIFIED]`.

### 11.2 Open questions

1. Is the "PayPal guide" feature list the in-repo `.opencode/agents/PAYPAL_IMPLIEMNTATION_ROLES.md`, or a separate document still to be pasted?
2. Are migrations `0039` and `0040` actually applied to the remote Supabase project? (No CLI here; needs dashboard confirmation before billing can be trusted.)
3. Desired behavior for a blocked admin: should `/admin/upgrade` be reachable while blocked (upgrade + pay in one step), or must they renew the current plan on `/admin/billing` first?
4. Should all plan features (`expenses`, `products`, `customers`, `delivery`, `pickup_scheduling`, `low_stock_alerts`, `reports`) be enforced server-side in every action, not just page-level?
5. Should branch-count limits (1/3/unlimited) be enforced server-side, or should the landing copy be adjusted?
6. On organization-lookup errors, should `getOrganizationFeatures` fail closed (no features) like the missing-plan path, rather than fail open to all features?
7. Should card 3DS return/cancel URLs point to the originating page (`/admin/upgrade` vs `/admin/billing`), and should `APP_URL` be set as a required deploy variable?
8. Next step priority: fix the P1–P9 issues (as a follow-up change), or keep this strictly an audit deliverable?

---

## 12. Roadmap / Recommended Next Steps

Ordered by risk reduction; no code changes made here.

### Phase 0 — Billing go-live gate (do before enabling Live)
1. Apply/verify migrations `0039` and `0040` remotely; confirm `billing_payments.payment_method` exists. `[P12]`
2. Set `PAYPAL_WEBHOOK_ID` and `APP_URL` (HTTPS production origin); register PayPal webhook events (`PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `CHECKOUT.ORDER.COMPLETED`) pointing to `/api/webhooks/paypal`. `[P5, P6]`
3. Enable PayPal ACDC/CardFields in sandbox + live; run manual sandbox checklist: mint trial org, grace/block transitions, wallet pay, embedded card pay incl. 3DS, cancel, decline, duplicate capture, webhook replay, cron manual POST with `CRON_SECRET`, verify audit rows and RLS with a tenant token. `[B6, B23, B32, B33]`
4. Confirm `CRON_SECRET` in Vercel and that hourly cron invokes GET with Bearer secret (`vercel.json`). `[B26]`
5. Run `npm run build` with the dev server stopped and record output. `[§9.4]`

### Phase 1 — Correctness & security fixes
1. Make `/admin/upgrade` (and decide on `/admin/features`) reachable for billing-blocked admins consistently with `allowBillingBlocked` actions; add test coverage. `[P1]`
2. Enforce `hasFeature` / `requireFeature` in expense, product, service, employee, customer, cash and order actions; enforce `pickup_scheduling`/`delivery`/`low_stock_alerts` server-side where applicable. `[P2]`
3. Change `getOrganizationFeatures` org-read error path to fail closed (or explicitly surface error) instead of `LEGACY_STATE`. `[P3]`
4. Fix `check-basket` to scope `branchId` to the authenticated branch session and preserve redirects/auth errors. `[P4]`
5. Fix card return/cancel URLs to carry the originating route (e.g. return path param) and require `APP_URL` in production. `[P6]`
6. Remove `console.log` statements that leak customer/order data from `createOnlineOrderAction` (and any others found in audit). `[P7]`
7. Restrict `extendTrialAction` to allowed statuses (or explicitly document rescue behavior), and add audit entries for plan CRUD + feature toggle. `[P8, P9]`
8. Exclude Supabase auth/PostgREST from PWA cache or make caching opt-in/public-only; clean Cache Storage on sign-out. `[P10]`
9. Fix `prefer-const` in `reports.ts` and clean warnings opportunistically. `[P13]`

### Phase 2 — Product completeness
1. Decide and implement branch-count enforcement per plan or update marketing copy. `[P11]`
2. If server-side SMS/WhatsApp is intended (per `docs/stack.txt`), implement or remove unused `nodemailer`/SMTP env; otherwise document client-side-only notifications. `[§8.1]`
3. Add terms/legal note for fixed FX `1 USD = 10 MAD` and non-refundable monthly billing (guide §5.6). `[B33]`
4. Refresh docs: README, fresh-DB migration instructions (`combined_migrations.sql` parity), guide status banner, metadata base config. `[P15]`

### Phase 3 — Engineering hygiene
1. Add CI (type-check, lint, test, build) and resolve migration numbering by switching to a tracked migration tool or consolidating duplicates/adding a migration index. `[P12]`
2. Add tests for guards, route handlers (`check-basket`), storefront action, super-admin actions and client billing components (Vitest + Testing Library or Playwright E2E). `[§9.3]`
3. Introduce a generated-types workflow from the remote schema to eliminate hand-edited `database.ts` drift. `[P12]`
4. Manual refund/reconciliation runbook for Live (guide §5.6/§6.16). `[B33]`

---

### Appendix A — Test inventory `[VERIFIED]`

| File | Tests |
| --- | --- |
| `tests/billing/actions.test.ts` | 25 |
| `tests/billing/complete-payment.test.ts` | 11 |
| `tests/billing/cron.test.ts` | 5 |
| `tests/billing/currency.test.ts` | 6 |
| `tests/billing/paypal.test.ts` | 8 |
| `tests/billing/state.test.ts` | 11 |
| `tests/billing/webhook.test.ts` | 10 |
| `tests/actions/orders.create.test.ts` | 30 |
| `tests/actions/orders.update.test.ts` | 21 |
| `tests/actions/orders.delete.test.ts` | 13 |
| `tests/validators/service-category.test.ts` | 11 |
| **Total** | **151** |

### Appendix B — Environment variable inventory (names only)

- App/runtime: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, `CRON_SECRET`, `NODE_ENV`.
- Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL`.
- PayPal: `PAYPAL_ENV`, `PAYPAL_API_URL` (unused in code), `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` (empty locally).
- Bootstrap/mail: `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (SMTP not used in code).
- No `.env*` files are tracked; no secret values are included in this report. `[VERIFIED]`
