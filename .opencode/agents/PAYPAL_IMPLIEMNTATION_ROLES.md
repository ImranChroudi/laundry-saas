# PayPal Integration — Role & Implementation Guide (Project-Specific)

> **Status:** updated 2026-12-18 after Stage 2 decisions were answered.
> All product decisions are recorded in section 1.1; the Stage 3
> architecture proposal is in section 5. No PayPal code has been written yet.
>
> **Next gate:** product owner approval of the section 5 architecture before
> any implementation.

---

## Purpose

Use this document as the working guide for adding PayPal payments to **this**
SaaS project.

This is one coordinated implementation workflow, not a request to create
multiple autonomous agents. OpenCode takes on the relevant role at each stage
and consults this file whenever that role is needed.

The first task — repository analysis — is already complete. Its findings are
summarised in section 2.

---

## 0. Verified project facts (do not re-assume these)

### Stack and structure

- **Framework:** Next.js **16.3.5**, App Router, React **19.2.8**, TypeScript 5.
- **Package manager:** npm (`package-lock.json`).
- **UI:** Tailwind v4 + shadcn/Radix primitives, Cairo font, RTL Arabic default
  and French. All user-visible copy lives in
  `src/lib/i18n/dictionaries.ts` (`ar` + `fr`).
- **Backend:** no separate API server. Server Components, Server Actions, and
  one Next.js route handler are the backend.
- **Database:** Supabase Postgres. Migrations live in `supabase/migrations/`
  (`0001` … `0038`). Generated DB types: `src/types/database.ts`.
- **Auth:** Clerk (`@clerk/nextjs` 7.10.11) with Supabase RLS. Clerk session is
  resolved to a `profiles` row by `clerk_id` (email auto-link when unambiguous)
  in `src/lib/auth/guard.ts`.
- **Mobile app:** none. This is one responsive web app with PWA support
  (`next-pwa`, `public/manifest.json`).
- **Deployment:** Vercel-style environment (the metadata base points at
  `*.vercel.app`), but there is **no `vercel.json`**, no CI config, no cron
  configuration, and no scheduled-job infrastructure.

### Terminology mapping (critical)

The generic guide uses “customer” for the paying account. In this project:

| Generic guide term | Actual project term | Actual surface |
| --- | --- | --- |
| Customer / tenant | **Organization** (`organizations`) | Tenant root |
| Customer billing interface | **Organization admin dashboard** | `/admin` (role `admin`) |
| Customer’s branch interface | **Branch employee interface** | `/branch` (role `branch_employee`) |
| Platform admin | **Super admin** | `/super-admin` (role `super_admin`) |
| “Customers” in the database | Laundry customers of a branch | `public.customers` — **not** billing customers |

The payer is the organization admin. Branch employees are staff of that
organization, not the paying customer. The product owner must confirm who sees
grace-period alerts and who is allowed to pay.

### Current billing/subscription model

- `organizations` has `subscription_status` and `plan_id`.
- `plans` has `price`, `currency` (default **MAD**), `features[]`, `is_active`.
- `subscriptions` exists, but is only used to record “upgrade requests” as
  `status = 'incomplete'`. It is not a real billing history.
- Onboarding creates an organization with `subscription_status = 'trialing'`
  and the chosen plan, but **does not create a subscription row and does not
  store a trial end date** (`src/actions/onboarding.ts`).
- The 14-day trial advertised on the landing page and FAQ is **not enforced or
  tracked anywhere**.
- Access is granted only when the organization status is `active` or
  `trialing` (`organizationAllowsLogin()` in `src/lib/auth/guard.ts`).
  Everything else is blocked immediately — there is no grace period.
- Super admin can only toggle `active` ⇄ `paused` and manually assign a plan
  (`src/super-admin/actions/organizations.ts`, `plans.ts`).
- Tenant plan upgrades are **request-only**: `src/actions/upgrade.ts` inserts an
  `incomplete` subscription and waits for the platform team. This conflicts
  with the confirmed requirement that customers can upgrade/downgrade
  themselves.
- Feature entitlement is derived from `plans.features` plus
  `organization_features` overrides (`src/lib/features-server.ts`). It
  **fails open** when plan data is missing, and most server actions do not
  re-check features. It is not tied to subscription status or expiry.
- There are **no invoices, payments, payment attempts, webhook events, trial
  end dates, billing periods, grace deadlines, or cancellation records**.
- There is **no branch-count enforcement** even though the landing page
  promises 1 / 3 / unlimited branches.
- Landing prices are hardcoded in dictionaries: starter 199, professional 399,
  enterprise **799**. The database seeds enterprise at **699**. Decision
  (2026-12-18): **699 is authoritative**; the landing/dictionary copy must be
  corrected to 699.

### Existing tenant data

Migration `0033_plans_features.sql` backfilled all existing organizations to
`enterprise`, and the default organization was created as `active`. Existing
tenants therefore have **no payment history and no due date**. A grandfathering
policy is required before billing is switched on.

### Currency decision (resolved 2026-12-18)

- Prices stay denominated in **MAD** for display (`plans.price` + `currency =
  'MAD'`, `formatMoney()` keeps MAD).
- PayPal is charged in **USD**, converted server-side at a **documented fixed
  rate**. The rate, rounding rule, and effective date must live in one
  server-side constant/config module (for example
  `src/lib/billing/currency.ts`), never in the browser and never duplicated in
  UI copy.
- The conversion must be applied **only** at PayPal order creation; stored
  prices remain MAD. The PayPal order stores the charged USD amount, the MAD
  reference amount, and the rate used so invoices are reproducible.
- Suggested starting rate to confirm: `1 USD = 10 MAD`, prices rounded to two
  decimals (199 → $19.90, 399 → $39.90, 699 → $69.90). Do **not** hardcode
  this until the product owner signs off on the number.
- `src/lib/format.ts` must gain a currency-aware variant so billing screens can
  show both MAD (plan price) and USD (amount charged).

### PayPal account (resolved 2026-12-18)

A PayPal Business **Sandbox** app is available. Credentials (client ID, client
secret, webhook ID) go into server-side env only; the client ID may be exposed
to the browser only if the chosen PayPal SDK requires it.

### UI, notifications, jobs, audit

- Billing-related UI today:
  - `/admin/features` — feature list and upgrade CTA.
  - `/admin/upgrade` — upgrade request form only.
  - `/super-admin/organizations` — plan select, feature overrides, activate /
    pause toggle.
  - `/super-admin/plans` — plan CRUD.
- No billing page, payment history, invoice view, grace alert, failed-payment
  view, renewal view, or cancellation view.
- No server-side notification/email system. `nodemailer` and SMTP env keys
  exist, but no `sendMail` is used. Existing order “notifications” are
  client-side WhatsApp/SMS links (`src/lib/order-notification.ts`).
- Only one API route exists: `src/app/api/branch/orders/check-basket/route.ts`.
  There is no webhook endpoint.
- No cron or background job. Grace expiry and suspension must either be
  computed lazily on request or use a scheduler the product owner approves.
- Audit trail exists only for branch cash (`branch_cash_log`) and order
  counters (`branch_order_counter_audit`). Platform admin actions are not
  audited.

### Security and data-integrity findings

- **Critical:** the RLS policy `organizations admins update` lets an
  organization admin update their own organization row, and default grants give
  `authenticated` update on all columns. A tenant admin could try to change
  `plan_id` or `subscription_status` directly through PostgREST. Billing work
  must lock this down (column privileges/RLS) and keep billing writes behind
  server-side service-role code.
- New tables inherit broad `authenticated` grants from migration `0030`.
  Payment/invoice/webhook tables must explicitly enable RLS with no
  `authenticated` write policies and/or revoke grants.
- `getOrganizationFeatures()` returns all features when plan data cannot be
  read. For paid access, entitlement checks must fail closed or defer to the
  subscription gate.
- Suspended organizations currently redirect signed-in users to `/onboarding`
  (because `getSessionProfile()` returns `null`), where the onboarding form is
  shown and then rejects them as “already a member”. This needs a proper
  “subscription suspended” state.
- Migration `0038_service_categories.sql` exists but was previously noted as
  not applied to the remote database. Verify remote migration state before
  numbering a new billing migration.

### Testing and environment

- Vitest node tests in `tests/`; 75 passing tests at analysis time.
- `tests/helpers/fake-supabase.ts` provides an in-memory Supabase query-builder
  fake; `tests/helpers/harness.ts` wires auth/session fixtures. New billing
  actions can follow the same pattern.
- No Playwright/E2E suite in the repository.
- `.env.local` conventions:
  - public: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
    `NEXT_PUBLIC_CLERK_*`
  - server-only: `SUPABASE_SERVICE_ROLE_KEY`, `CLERK_SECRET_KEY`,
    `SMTP_*`, `SUPER_ADMIN_*`
- No PayPal SDK is installed and no PayPal/Stripe/provider code exists.
- Verification commands: `npx tsc --noEmit`, ESLint on changed files,
  `npm test`, `npm run build`. Do not run `next build` while a dev server owns
  the same `.next` directory.

---

## 1. Confirmed product requirements

Treat these as confirmed by the product owner.

### Payment model

- Use **PayPal Checkout** for customer-initiated, **one-time monthly** payments.
- Each month, the customer opens the billing area and chooses to pay through
  PayPal.
- **Do not** implement automatic monthly charging, recurring billing
  agreements, or automatic subscription payments.
- After checkout, verify the payment on the server with PayPal before marking
  the invoice/payment successful or renewing access.
- **Never** trust a frontend success redirect, browser state, or
  client-submitted payment status as proof of payment.

### Grace period and alerts

- The customer receives a **5-day grace period** when a payment is due but not
  completed.
- During grace: **full access** for the organization admin and branch staff,
  with visible banners.
- After day 5: the **whole organization is blocked**; the admin can still reach
  the billing area to pay, and a successful payment restores access
  automatically.
- Show a clear alert in:
  1. the organization admin interface (`/admin`);
  2. the branch interface (`/branch`) as a non-blocking banner;
  3. the platform admin interface (`/super-admin`).
- The alert must explain the payment issue and the deadline.
- Access/suspension policy must be enforced on the server, not only hidden in
  the UI.

### Cancellation

There is **no customer-initiated cancellation flow**. Cancellation happens by
non-payment: after the paid period and the 5-day grace, the organization is
blocked. Super admin can still activate/pause manually. Do not build a cancel
button or treat cancellation as a separate billing event.

### Plan changes

- Customers can upgrade/downgrade **without platform admin approval**. The
  current request-only flow must be replaced.
- **Upgrades:** apply immediately; the customer pays the new plan's full
  monthly USD price for a fresh period starting now.
- **Downgrades:** scheduled and applied at the end of the current paid period.
- **No proration, refunds, or credits.**
- Features follow the effective plan as soon as the change takes effect.

### Admin capabilities

The platform admin interface (`/super-admin`, role `super_admin`) should
support:

- viewing all organizations’ subscriptions;
- viewing payment history;
- manually activating or suspending a subscription;
- extending a free trial;
- changing a customer’s plan;
- viewing failed payments and overdue subscriptions;
- viewing upcoming renewals and cancellations.

All admin actions must be authorized on the server and recorded in an audit
trail. This project needs a new audit mechanism for billing actions.

### Payment verification

- Customers initiate each monthly payment themselves.
- PayPal verification happens automatically on the server.
- Admins must not manually approve each successful PayPal payment.

---

## 1.1 Decisions log

Confirmed by the product owner on 2026-12-18. Treat these as settled.

| # | Decision | Value |
| --- | --- | --- |
| D1 | PayPal account | Business Sandbox app ready |
| D2 | Charge currency | USD, converted server-side from MAD |
| D3 | Conversion | `1 USD = 10 MAD`, rounded to 2 decimals (199→19.90, 399→39.90, 699→69.90) |
| D4 | Enterprise price | **699 MAD** (database authoritative; fix landing copy) |
| D5 | Trial | 14 days from onboarding, chosen plan's full features |
| D6 | Trial end | Organization becomes unpaid, enters 5-day grace |
| D7 | Grace | Days 1–5 after due date: full access (admin + branch) with banners |
| D8 | After grace | Whole organization blocked; admin can still reach billing to pay |
| D9 | Restore | Successful payment restores access automatically |
| D10 | Billing anchor | Period anchored to activation/payment date, not calendar month |
| D11 | Upgrades | Immediate; pay the new plan's full monthly price for a new period |
| D12 | Downgrades | Effective at end of current paid period |
| D13 | Proration | None; no refunds or credits |
| D14 | Trial extension | Super admin can extend from `/super-admin` |
| D15 | Existing tenants | 30 free days from go-live, then normal billing |
| D16 | Cancellation | No self-service cancellation; non-payment + super-admin pause only |
| D17 | Branch alerts | Non-blocking banner during grace; blocked screen after day 5 |
| D18 | Scheduling | Vercel Cron for deadlines/reconciliation **plus** lazy checks on request |
| D19 | Invoices | Payment history only (no PDF, no tax fields) |
| D20 | RLS hardening | Approved: lock `organizations` billing columns and new billing tables |

---

## 2. Stage 1 analysis summary (completed)

### Current lifecycle

1. **Sign-up / onboarding**
   - Clerk identity is created.
   - `/onboarding` creates an organization with `subscription_status =
     'trialing'` and `plan_id` (chosen active plan, or `starter`).
   - No `subscriptions` row, no trial end, no payment record.
   - Redirects to `/admin/branches?new=1`.

2. **Login / access**
   - `getSessionProfile()` resolves Clerk → profile via the service client.
   - Non-super-admin users are allowed only when the organization status is
     `active` or `trialing`.
   - No expiry check, no grace state.

3. **Plan change**
   - `/admin/upgrade` inserts an `incomplete` subscription request.
   - Super admin manually selects a plan in `/super-admin/organizations`.
   - No effective date, proration, invoice, or payment.

4. **Entitlement**
   - `getOrganizationFeatures()` reads plan + overrides.
   - Page-level `requireFeature` guards some pages.
   - Feature access is independent of subscription status/expiry.
   - Fails open when plan tables are unavailable.

### Relevant files

| Concern | Files |
| --- | --- |
| Auth / tenant gate | `src/lib/auth/guard.ts`, `src/lib/auth/roles.ts`, `src/proxy.ts` |
| Supabase clients | `src/lib/supabase/server.ts`, `src/lib/supabase/service.ts` |
| Onboarding | `src/app/(auth)/onboarding/page.tsx`, `src/actions/onboarding.ts` |
| Plans / features | `supabase/migrations/0033_plans_features.sql`, `0035_online_store.sql`, `src/lib/features.ts`, `src/lib/features-server.ts`, `src/super-admin/plans.ts` |
| Upgrade request | `src/actions/upgrade.ts`, `src/app/admin/upgrade/page.tsx`, `src/app/admin/upgrade/upgrade-board.tsx` |
| Super-admin org/plan controls | `src/super-admin/actions/organizations.ts`, `src/super-admin/actions/plans.ts`, `src/super-admin/components/organizations-panel.tsx`, `src/super-admin/components/plans-panel.tsx`, `src/super-admin/data.ts` |
| Dashboards / alerts surfaces | `src/components/layout/dashboard-shell.tsx`, `src/app/admin/layout.tsx`, `src/app/branch/layout.tsx`, `src/components/branch/branch-nav.tsx` |
| Formatting | `src/lib/format.ts` (hardcodes MAD) |
| Landing pricing | `src/components/landing/pricing-section.tsx`, `src/lib/i18n/dictionaries.ts` |
| DB types | `src/types/database.ts` |
| Tests | `tests/helpers/fake-supabase.ts`, `tests/helpers/harness.ts`, `tests/actions/*` |

### Gap summary

- No PayPal integration, no payment attempts, no invoices, no webhook route.
- No trial end, billing period, due date, grace deadline, or cancellation data.
- No grace-aware access gate; non-active statuses are blocked immediately.
- No platform-admin payment/overdue/renewal views.
- No self-service plan change (only request + manual assignment).
- No audit trail for billing/admin actions.
- No server notification channel for payment alerts.
- No scheduler for expiry/suspension/reconciliation.
- Remaining product decisions: cancellation, existing-tenant grandfathering,
  alert audience, notifications, scheduler, invoices/tax, RLS approval.

---

## 3. Stage 2 — product questions (all answered 2026-12-18)

Ask only these; the rest of the guide’s generic questions are already answered
by the repository.

1. ~~**PayPal account and currency**~~ — **RESOLVED 2026-12-18.**
   - PayPal Business Sandbox app is available.
   - Charge currency: **USD**, converted server-side from the MAD plan price at
     a documented fixed rate (see “Currency decision” in section 0).
   - Enterprise price: **699 MAD** (database) is authoritative; fix the landing
     copy.

2. ~~**Existing tenants**~~ — **RESOLVED 2026-12-18.**
   - Every existing organization gets **30 free days from go-live**, then a due
     date and normal billing.

3. ~~**Trial rules**~~ — **RESOLVED 2026-12-18.**
   - 14 days starting when onboarding completes.
   - The organization gets the full features of the plan it chose.
   - At trial end the organization becomes unpaid and enters the 5-day grace
     flow (full access for 5 days, then full block).
   - Super admin may extend the trial from `/super-admin`.

4. ~~**Monthly due date and grace**~~ — **RESOLVED 2026-12-18.**
   - Billing period is anchored to the activation/payment date (not the
     calendar month); each successful payment starts a new period.
   - Payment is due on the period end date.
   - Days 1–5 after the due date: full access for the organization admin **and**
     branch staff, with banners.
   - After day 5: the whole organization (admin + branch) is blocked until
     payment; the admin can still reach the billing area to pay.
   - A later successful payment restores access automatically.

5. ~~**Cancellation**~~ — **RESOLVED 2026-12-18.**
   - No self-service cancellation flow.
   - The customer simply stops paying; after paid period + 5-day grace the
     organization is blocked. Super admin can activate/pause manually.

6. ~~**Plan changes**~~ — **RESOLVED 2026-12-18.**
   - Upgrades apply immediately; the customer pays the new plan's full monthly
     price for a fresh period starting now.
   - Downgrades apply at the end of the current paid period.
   - No proration, no refunds, no credits.
   - Features follow the effective plan immediately after the change takes
     effect.

7. ~~**Who pays and who sees alerts**~~ — **RESOLVED 2026-12-18.**
   - Payer is the organization admin (`/admin`); branch staff cannot pay.
   - Branch staff see a non-blocking grace banner; after day 5 the whole
     organization gets the blocked screen (admin keeps billing access).
   - Platform billing management is restricted to `super_admin`.

8. ~~**Notification channel**~~ — **RESOLVED 2026-12-18.**
   - In-app banners only (admin + branch + platform admin alert list).
   - No email/WhatsApp infrastructure added.

9. ~~**Scheduling**~~ — **RESOLVED 2026-12-18.**
   - Add a Vercel Cron route for deadline enforcement and PayPal
     reconciliation, **and** keep lazy status checks on request as fallback.

10. ~~**Invoices and tax**~~ — **RESOLVED 2026-12-18.**
    - Payment history only: amount, currency, rate, PayPal IDs, date, plan.
    - No PDF invoices, no tax/VAT fields, no invoice numbers.

11. ~~**Security hardening approval**~~ — **RESOLVED 2026-12-18.**
    - Approved: tighten `organizations` update RLS policy and grants so tenant
      admins cannot write `plan_id`, `subscription_status`, or billing columns.

---

## 4. Roles

### 4.1 Project Analyst

Completed. Deliverable is section 2. If the repository changes materially,
re-run the analysis before architecture.

### 4.2 Software Architect

Design the smallest solution that fits this stack:

- Supabase migration for billing data and security fixes.
- Server-side PayPal client/service module.
- Server actions for create/capture/verify and plan changes.
- A webhook route for asynchronous PayPal events.
- Grace-aware subscription state evaluation in the auth/entitlement layer.
- UI additions inside the existing dashboards and design system.
- Audit logging using a new table (or an existing project pattern if one is
  added first).
- No new backend service, queue, or parallel architecture unless approved.

Before implementation, present:

- data-model changes and migration plan;
- state machine for payment and subscription status;
- checkout/verification/webhook flow;
- idempotency and deduplication strategy;
- grace/suspension rules and where they are enforced;
- admin override and audit design;
- UI changes;
- security considerations;
- test plan and environment requirements;
- trade-offs and unresolved decisions.

Wait for explicit approval.

### 4.3 Backend Engineer

- Create PayPal orders on the server with the official PayPal API/SDK.
- Validate plan, amount, currency, organization, and billing period on the
  server; never trust the browser.
- Capture/complete payment server-side and verify the result with PayPal before
  recording it as paid.
- Store PayPal order/capture/payer/transaction IDs.
- Persist payment attempts and failures.
- Make capture and webhook processing idempotent.
- Renew entitlement transactionally and only after verification.
- Enforce tenant ownership, branch access, and admin authorization.
- Implement grace/suspension only after the rules are confirmed.
- Add validation, logging, error handling, and tests.
- Use the service-role client only in trusted server modules; never expose it
  to the browser.

### 4.4 PayPal & Security Specialist

Verify:

- PayPal secrets exist only in server-side env/secret storage.
- No secret appears in client bundles, logs, responses, or git.
- Webhook signatures are verified with PayPal’s supported method.
- Webhook event IDs are stored/deduplicated.
- Webhook processing is idempotent under retries and out-of-order delivery.
- Payment amount, currency, merchant context, and status are checked before
  acceptance.
- Customer/admin endpoints enforce authorization and tenant boundaries.
- Billing tables are protected by RLS/grants; tenant admins cannot write
  `plan_id`, `subscription_status`, payments, or invoices.
- Sandbox and Live configuration are clearly separated.
- Use official PayPal documentation for current endpoints, event names, SDK
  methods, and verification behavior.

### 4.5 Frontend Engineer

Use the existing design system, dictionaries, routing, and state patterns.

Tenant admin (`/admin`):

- current plan and subscription status;
- current billing period and next due date (if the model supports it);
- clear PayPal payment action;
- checkout progress, success, cancellation, and failure states;
- payment history;
- self-service upgrade/downgrade;
- visible grace-period alert with deadline/remaining time;
- clear restricted/suspended state.

Branch (`/branch`):

- grace/suspension alert if the product owner confirms branch visibility;
- no payment controls unless explicitly approved.

Platform admin (`/super-admin`):

- subscription overview and payment history;
- failed/overdue views;
- upcoming renewals and cancellations;
- activate/suspend, extend trial, change plan;
- confirmations and visible results;
- billing audit history.

Add all copy to `src/lib/i18n/dictionaries.ts` for `ar` and `fr`.

Frontend state is presentation only. The backend remains authoritative.

### 4.6 QA Engineer

Test at minimum:

**Payment**

- correct plan/amount/currency is sent to PayPal;
- successful payment is verified server-side;
- cancelled checkout does not mark paid;
- declined/failed payment is handled;
- forged frontend success cannot activate access;
- repeated capture requests do not duplicate renewal;
- duplicate webhook events do not duplicate payment/renewal;
- invalid webhook signature is rejected;
- wrong amount/currency/organization/transaction is rejected.

**Lifecycle**

- payment renews the correct organization;
- unpaid due payment enters the agreed grace state;
- tenant and platform admin alerts appear;
- access changes only per confirmed policy;
- suspension happens only after the deadline;
- later payment restores access per policy;
- cancellation follows its separate rules.

**Plans and admin**

- self-service upgrade/downgrade works and enforces the confirmed effective
  date/price rules;
- one organization cannot change another organization’s plan;
- admin-only actions reject ordinary users;
- trial extension and manual activation/suspension work;
- every admin action is authorized and auditable;
- tenant admins cannot self-update billing columns via Supabase.

Run PayPal Sandbox before any Live transaction. Run `npx tsc --noEmit`,
ESLint on changed files, `npm test`, and `npm run build`.

---

## 5. Stage 3 — concrete architecture proposal (awaiting approval)

All product decisions are settled (section 1.1). This is the proposed design.
**No code is written until this section is approved.**

### 5.1 Database — migration `0039_billing.sql`

> Prerequisite: confirm `0038_service_categories.sql` is applied remotely; if
> not, apply it first so numbering stays contiguous.

**`organizations` — new columns**

| Column | Type | Purpose |
| --- | --- | --- |
| `trial_ends_at` | `timestamptz` | end of 14-day trial |
| `current_period_start` | `timestamptz` | start of paid period |
| `current_period_end` | `timestamptz` | due date |
| `grace_ends_at` | `timestamptz` | due date + 5 days |
| `billing_currency` | `text not null default 'USD'` | charged currency |
| `pending_plan_id` | `text references plans(id)` | scheduled downgrade |
| `pending_plan_effective_at` | `timestamptz` | when downgrade applies |

`subscription_status` keeps its existing check values; the state machine maps
them as follows:

| Stored status | Meaning | Access |
| --- | --- | --- |
| `trialing` | inside 14-day trial | full |
| `active` | paid period valid | full |
| `past_due` | due date passed, inside 5-day grace | full + banners |
| `unpaid` | grace expired | blocked (admin → billing only) |
| `paused` | super admin paused | blocked |
| `canceled` / `incomplete` / `incomplete_expired` | legacy/terminal | blocked |

**`billing_payments`**

- `id uuid pk`, `organization_id`, `plan_id`
- `status` in `pending | completed | failed | refunded`
- `amount_mad numeric(10,2)`, `amount_usd numeric(10,2)`,
  `fx_rate numeric(10,4)` (MAD per USD)
- `paypal_order_id text unique`, `paypal_capture_id text unique`,
  `paypal_payer_id text`, `paypal_status text`
- `period_start`, `period_end`, `created_at`, `completed_at`,
  `failure_reason`, `raw jsonb`
- Indexes on `(organization_id, created_at desc)` and `status`.

**`paypal_webhook_events`**

- `event_id text pk`, `event_type`, `resource_id`, `payload jsonb`,
  `status` in `received | processed | failed | ignored`, `error`,
  `received_at`, `processed_at`.

**`billing_audit_log`**

- `id`, `organization_id`, `actor_profile_id`, `actor_role`, `action`,
  `before jsonb`, `after jsonb`, `metadata jsonb`, `created_at`.
- Written by every super-admin billing action and every payment completion.

**Security (approved, D20)**

- `enable row level security` on all three tables; **no** policies for
  `authenticated`/`anon` → only the service-role client can touch them.
- Explicitly `revoke all on ... from anon, authenticated`.
- Replace the `organizations admins update` policy so it only permits
  non-billing columns, and add column-level revokes:
  `revoke update (plan_id, subscription_status, trial_ends_at,
  current_period_start, current_period_end, grace_ends_at,
  pending_plan_id, pending_plan_effective_at) on public.organizations
  from authenticated;`
- All billing writes go through service-role server code only.

**Backfill (D15)**

- Existing organizations: `subscription_status = 'active'`,
  `current_period_start = now()`, `current_period_end = now() + 30 days`,
  `grace_ends_at = current_period_end + 5 days`.
- Onboarding (new orgs): `subscription_status = 'trialing'`,
  `trial_ends_at = now() + 14 days`, `grace_ends_at = trial_ends_at + 5 days`.

### 5.2 Server modules

```
src/lib/billing/
  currency.ts   MAD→USD rate (10), rounding, amount formatting helpers
  state.ts      status derivation, access matrix, grace/period math
  paypal.ts     OAuth token cache, createOrder, captureOrder, getOrder,
                verifyWebhookSignature (PayPal verify-webhook-signature API)
  service.ts    createPaymentAttempt, completePayment (RPC-backed),
                applyPlanChange, expireOverdue, reconcilePending
  audit.ts      billing_audit_log writer
src/actions/billing.ts            tenant: pay, history, plan change
src/super-admin/actions/billing.ts platform: activate/suspend, extend trial,
                                   change plan, read payments/overdue
src/app/api/webhooks/paypal/route.ts
src/app/api/cron/billing/route.ts  (CRON_SECRET-protected)
vercel.json                        cron schedule (e.g. hourly)
```

- Payment completion uses a single Postgres function
  (`complete_billing_payment(p_payment_id, ...)`) that locks the payment row
  `for update`, rejects non-`pending` rows, writes the payment, extends the
  period, sets `active`, clears grace, and writes audit — one transaction.
- The webhook and the browser capture path call the **same** function, so
  double capture is idempotent.
- `src/lib/auth/guard.ts` gains `getBillingAccess(org, now)`:
  - `trialing | active | past_due` → allow;
  - `unpaid | paused | canceled | ...` → redirect to a real
    `/billing-blocked` page (admin) or branch blocked screen, except
    `/admin/billing`, which stays reachable to pay.
- `src/lib/features-server.ts` stops failing open for paid plans: if plan data
  is missing, return no features and log.

### 5.3 Payment flow

1. **Create order** — server action validates Clerk session + org, reads the
   plan row server-side, computes `amount_usd = round(price_mad / 10, 2)`,
   creates a PayPal order (`intent: CAPTURE`, `custom_id = payment id`),
   inserts `billing_payments` as `pending`, returns only the order ID.
2. **Capture** — browser calls the server action with the order ID; server
   captures with PayPal, then checks `status = COMPLETED`, currency `USD`,
   amount equals the stored amount, and `custom_id` matches the payment row.
   Only then calls `complete_billing_payment`.
3. **Webhook** — verify signature through PayPal's API, insert `event_id`
   (duplicate → 200 no-op), re-fetch the order/capture from PayPal, and call
   the same completion function. Payload alone is never trusted.
4. **Cron** — `past_due` → `unpaid` when `grace_ends_at < now()`; reconcile
   `pending` payments older than 15 minutes by querying PayPal; log every run.

### 5.4 UI

- `/admin/billing` — current plan, status badge, period dates, USD amount,
  PayPal button, success/cancel/error states, payment history, grace banner
  with countdown.
- `/admin/upgrade` — becomes self-service plan change: upgrade = pay now,
  downgrade = schedule for period end (shows effective date).
- `src/components/layout/dashboard-shell.tsx` — grace/blocked banner for admin.
- `src/app/branch/layout.tsx` — non-blocking grace banner; blocked screen
  after day 5.
- `/super-admin/billing` — subscriptions, payments, overdue, upcoming
  downgrades, activate/suspend, extend trial, change plan, audit log.
- All copy in `src/lib/i18n/dictionaries.ts` (`ar` + `fr`), RTL-safe,
  shadcn/Tailwind tokens.

### 5.4.1 Embedded card payments (ACDC / CardFields)

- **Form**: clicking "Pay by card" on `/admin/billing` or `/admin/upgrade`
  opens a shadcn `Dialog` containing PayPal CardFields (hosted iframes for
  name, number, expiry, CVV). Card data never reaches our DOM or servers.
- **SDK**: `src/components/billing/paypal-sdk.ts` loads
  `components=buttons,funding-eligibility,card-fields`
  (`enable-funding=card`; sandbox adds `buyer-country=US` for local testing).
- **Order**: `createPaypalOrderAction({ method: "card" })` creates the order
  with `payment_source.card.attributes.verification.method = SCA_WHEN_REQUIRED`
  and `experience_context` (`NO_SHIPPING`, `PAY_NOW`, return/cancel URLs from
  `APP_URL` or the request host) so 3D Secure challenge is supported.
- **3DS + capture**: the SDK handles the 3DS challenge before `onApprove`;
  `onApprove` then calls the existing `capturePaypalOrderAction`, which
  captures and verifies server-side and completes via the idempotent RPC.
- **Method marker**: migration `0040_billing_payment_method.sql` adds
  `billing_payments.payment_method` (`paypal` | `card`, default `paypal`).
  Pending-order reuse is scoped to the same method so a card order is never
  reused by the wallet button.
- **Fallback**: if `CardFields.isEligible()` is false (ACDC not enabled for the
  account, ineligible buyer, or outage), the button falls back to the hosted
  `fundingSource: card` PayPal button; if that is also ineligible, only the
  standard PayPal button is shown.
- **Prerequisite**: enable "Advanced Credit and Debit Card Payments" for the
  PayPal app (sandbox and live). US merchant accounts are eligible.

### 5.5 Tests

- `tests/billing/currency.test.ts` — MAD→USD rounding.
- `tests/billing/state.test.ts` — trial/grace/blocked boundaries.
- `tests/billing/complete-payment.test.ts` — idempotent double completion,
  wrong amount/currency, non-pending row.
- `tests/billing/webhook.test.ts` — bad signature, duplicate event, replay.
- `tests/billing/plan-change.test.ts` — upgrade now, downgrade at period end.
- `tests/billing/authorization.test.ts` — cross-org access, non-admin actions.
- Manual Sandbox checklist: success, cancel, decline, webhook replay, cron run.
- `npx tsc --noEmit`, ESLint on changed files, `npm test`, `npm run build`.

### 5.6 Trade-offs / notes

- Fixed FX rate (`1 USD = 10 MAD`) is simple and reproducible but not a live
  market rate; it must be documented in the UI/terms.
- Lazy checks + hourly cron means a blocked org might see one extra request of
  access before the cron flips status; the guard computes status from
  timestamps at request time, so this is avoided.
- No refunds flow; refunds remain a manual PayPal-dashboard operation, logged
  in `billing_audit_log` by super admin.
- No PDF invoices; payment history table is the receipt.

---

## 6. Recommended integration sequence (draft — start only after approval)

1. **Freeze billing decisions** — **DONE 2026-12-18** (see section 1.1).
   - Currency, trial, due date/grace, cancellation, plan changes, alerts,
     scheduler, invoices, existing tenants, and RLS approval are settled.

2. **Prepare PayPal**
   - Create/verify a PayPal Business Sandbox app.
   - Obtain client ID, client secret, and webhook ID.
   - Add Sandbox credentials to server-side env; add public client ID only if
     the browser SDK requires it.
   - Register the webhook URL and required event types.

3. **Add the billing migration**
   - Verify applied migrations.
   - Add billing fields/tables, audit log, indexes, RLS/grants.
   - Fix the organizations update policy.
   - Regenerate `src/types/database.ts`.

4. **Build the billing domain layer**
   - Currency/amount calculation from the server-side plan row.
   - Subscription/payment state machine.
   - Grace and due-date calculation.
   - Idempotency keys and transaction boundaries.

5. **Implement PayPal order creation**
   - Server action validates session, organization, plan, amount, currency,
     billing period.
   - Create the PayPal order server-side.
   - Persist a payment attempt in `pending` state.
   - Return only the PayPal order ID/client token needed by the browser.

6. **Implement capture and server verification**
   - Capture or verify the order with PayPal.
   - Check amount, currency, merchant, payer, and status.
   - Record payment/invoice transactionally.
   - Renew the organization’s paid period and update entitlement.
   - Handle cancellation, decline, and retry states.

7. **Implement the webhook**
   - Public route with PayPal signature verification.
   - Store event ID before/while processing; reject duplicates.
   - Re-fetch the order/capture from PayPal when needed.
   - Process out-of-order events safely.
   - Never trust the webhook payload alone for amount/status.

8. **Enforce subscription state**
   - Update the auth/entitlement gate to use the confirmed due/grace rules.
   - Ensure all server actions/pages are blocked consistently.
   - Add the proper suspended/grace UX; remove the onboarding redirect bug.

9. **Build tenant billing UI**
   - Plan, status, period, due date, PayPal button, progress/success/failure.
   - Payment history.
   - Grace banner with deadline.
   - Restricted/suspended explanation.

10. **Build self-service plan changes**
    - Replace the request-only flow.
    - Apply the confirmed effective-date/proration rules.
    - Recalculate features and show the result.

11. **Build super-admin billing views**
    - Subscriptions, payments, failed/overdue, renewals, cancellations.
    - Activate/suspend, extend trial, change plan.
    - Audit log for every action.

12. **Add alerts**
    - Admin banner.
    - Branch banner (confirmed: non-blocking during grace, blocked after).
    - Platform admin alert/list.
    - In-app only; no email/WhatsApp infrastructure.

13. **Add scheduled processing** (approved: Vercel Cron + lazy fallback)
    - Grace expiry/suspension.
    - Payment reconciliation for missed webhooks.
    - Reminder generation.
    - Lazy status check on every request as a safety net.

14. **Add i18n and polish**
    - Arabic and French copy in `dictionaries.ts`.
    - RTL/mobile checks.
    - Follow existing shadcn/Tailwind patterns.

15. **Test and verify**
    - Unit/integration tests.
    - PayPal Sandbox end-to-end.
    - `npx tsc --noEmit`, ESLint, `npm test`, `npm run build`.
    - Report exactly what passed/failed.

16. **Go-live checklist**
    - Live credentials and webhook configured.
    - Secrets absent from the repository/logs.
    - Sandbox and Live separated.
    - Explicit owner approval before enabling Live.
    - Manual reconciliation/refund procedure documented.

---

## 7. Mandatory workflow

### Stage 1 — Analyse only

Completed on 2026-12-18. Do not modify files, install packages, run
migrations, or touch PayPal until the product owner approves the next stage.

### Stage 2 — Ask project-specific questions

Completed 2026-12-18. All answers are recorded in section 1.1.

### Stage 3 — Propose architecture

Present the data model, migration plan, PayPal flow, webhook/idempotency
design, state transitions, grace/notification behavior, UI changes, security,
test plan, and unresolved decisions. Wait for approval.

### Stage 4 — Implement in small steps

After approval:

- implement incrementally;
- follow existing conventions;
- add/update tests alongside code;
- do not refactor unrelated areas;
- do not run destructive migrations or touch production data without explicit
  approval;
- keep secrets out of the repository;
- use Sandbox first.

### Stage 5 — Verify and report

Run the relevant tests, lint, type check, and build. Report what passed and
failed, files changed, migrations added, required env variables (without
values), Sandbox setup/test instructions, and remaining manual steps before
Live.

---

## 8. Non-negotiable rules

1. Analyse before coding.
2. Fit the existing stack; do not replace Next.js, Supabase, Clerk, or the
   server-action pattern.
3. Ask before deciding; do not invent billing policies.
4. No automatic monthly charging; payments are customer-initiated one-time
   PayPal Checkout payments.
5. Verify on the server; a frontend redirect is never proof of payment.
6. Protect credentials; PayPal secrets stay server-side.
7. Make processing idempotent; retries must not duplicate payments/renewals.
8. Separate payment status from subscription status.
9. Enforce access on the backend; UI visibility is not authorization.
10. Respect tenant and branch isolation.
11. Use Sandbox first; do not enable Live without explicit approval.
12. Preserve existing functionality; avoid unrelated refactors.
13. Keep an audit trail for important admin/billing actions.
14. Do not claim completion until tests and build checks have actually run.
15. Lock down billing writes in the database; tenant admins must not be able
    to change plan/subscription/payment records directly.
16. Keep all UI copy in `src/lib/i18n/dictionaries.ts` for Arabic and French.

---

## 9. Start instruction

Stage 1 analysis and Stage 2 product decisions are complete. The Stage 3
architecture proposal is in section 5. Wait for explicit approval of section 5,
then implement in the order of section 6. **Do not implement anything until
that approval is given.**
