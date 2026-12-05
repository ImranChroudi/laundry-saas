# Clerk authentication setup

Clerk is now the identity provider. Supabase no longer stores credentials; it
still enforces Row Level Security for every query.

```
Browser ──Clerk session cookie──▶ Next.js (proxy + server components)
                                      │
                                      │ auth().getToken()   (Clerk session token)
                                      ▼
                              Supabase PostgREST
                                      │  Authorization: Bearer <Clerk JWT>
                                      │  (verified against Clerk's JWKS)
                                      ▼
                         current_profile_id() ──▶ profiles.id ──▶ RLS
```

## 1. Create the Clerk application

1. Create an application at <https://dashboard.clerk.com>.
2. **User & Authentication → Email, Phone, Username**: enable **Email address**
   and **Password**. Disable every other sign-in method you do not use.
3. **User & Authentication → Restrictions**: **Sign-ups** can stay enabled —
   the app exposes `/sign-up`. After signing up, the user is sent to
   `/onboarding`, where they create their own organization and become that
   organization's `admin` (never a `super_admin`). Disable sign-ups instead if
   you want accounts to be created exclusively from `/super-admin/users`.
4. **User & Authentication → Password**: this project's instance requires
   **15+ characters**. The UI and `create-super-admin` script validate 15, but
   the Clerk instance is the source of truth — adjust the app's messages if you
   change the policy.
5. Copy the keys from **API keys** into `.env.local`:

   ```bash
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...
   ```

   In development you can let the CLI provision temporary keys instead:

   ```bash
   npx clerk@latest init
   ```

## 2. Connect Clerk as a Supabase third-party auth provider

Supabase verifies the Clerk **session token** directly against Clerk's public
JWKS endpoint, so no secret has to be shared and no JWT template is needed.

1. In Clerk: open **Configure → Integrations → Supabase** (or the
   [Connect with Supabase](https://dashboard.clerk.com/setup/supabase) page) and
   activate the integration. This adds `"role": "authenticated"` to every
   session token.
   - Without that claim Supabase runs requests as `anon` and RLS denies them.
   - If you prefer to add it manually: **Sessions → Customize session token**
     and add the claim `{ "role": "authenticated" }`.
2. In Supabase: **Authentication → Sign In / Providers → Third-Party Auth →
   Add provider → Clerk**, and paste your Clerk domain
   (`your-app.clerk.accounts.dev`).
3. Copy that same domain into `supabase/config.toml` for local development:

   ```toml
   [auth.third_party.clerk]
   enabled = true
   domain = "your-app.clerk.accounts.dev"
   ```

The app passes the raw session token (`getToken()`) as the Supabase access
token, so nothing else is required in code.

> **Deprecated alternative:** the old Clerk JWT-template flow (a template named
> `supabase` signed with the Supabase JWT secret) still works. If you use it,
> call `getToken({ template: "supabase" })` in
> `src/lib/supabase/server.ts` and `src/lib/supabase/client.ts`.

## 3. Apply the database migrations

Run these in the Supabase SQL editor, in order:

1. `supabase/migrations/0030_multitenancy.sql` — organizations, subscriptions,
   `organization_id`, Clerk columns, bcrypt helpers, grants.
2. `supabase/migrations/0031_clerk_auth.sql` — adds `public.current_profile_id()`
   (maps the Clerk JWT `sub` to `profiles.id`) and rewrites every function and
   RLS policy that used `auth.uid()`.

Both files are idempotent and safe to re-run. For a **fresh** database, paste
`supabase/combined_migrations.sql` once instead (it already contains 0030 and
0031).

## 4. Create the first super admin

```bash
npx tsx scripts/create-super-admin.ts
```

It reads `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` from `.env.local`, creates
(or updates) the Clerk user, links it to a `profiles` row in the default
organization, and assigns `super_admin`. The password must satisfy the Clerk
instance policy (15+ characters here). Remove those two variables afterwards.

## 5. Provision other users

Everything else happens in the app:

- **Admin / accountant** — sign in as super admin, open `/super-admin/users`, create
  the user (Clerk account + profile + branch scope). Deleting a user revokes the
  Clerk identity.
- **Branch employee** — open a branch detail page and create/reset the branch
  login. The branch e-mail is the login, and the profile is scoped to that
  branch.
- **Password reset** — Clerk's “Forgot password?” flow is built into the
  `/login` screen (e-mail code).
- **MFA** — enable TOTP / backup codes in the Clerk dashboard if needed; Clerk
  handles the challenge inside `/login`.
- **Self sign-up** — `/sign-up` lets a person create a Clerk account. If a
  pre-provisioned profile with the same e-mail exists (`clerk_id` still null),
  the first sign-in links it. Otherwise the account lands on `/onboarding`,
  creates an organization (`trialing`) and becomes its `admin`. The first branch
  the admin creates automatically grants them access to it.

### Migrating users that only exist in Supabase Auth

Supabase password hashes cannot be exported to Clerk. For every existing user:

1. create the Clerk account (from `/super-admin/users`, the branch screen, or the
   Clerk dashboard) with the same e-mail;
2. the next sign-in links the existing profile automatically (`clerk_id`);
3. communicate the new password (or send a Clerk password-reset e-mail).

The `0030` migration backfills `profiles.email` from `auth.users`, which is what
makes the automatic link possible.

## How the app resolves identity

`src/lib/auth/guard.ts` resolves the Clerk user to a profile:

1. look up `profiles.clerk_id = clerk user id`;
2. on first sign-in, link a pre-provisioned profile by e-mail
   (`profiles.email`, unique per organization);
3. reject the session when no active profile exists.

Server actions use `profile.id` for every FK (`branch_user_access.user_id`,
`branch_cash_log.created_by`, …). The Clerk id itself is only used for
authentication and the Supabase `sub` claim.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| `permission denied for table …` after sign-in | Clerk is not registered as a third-party auth provider, or session tokens lack the `role: "authenticated"` claim. |
| `new row violates row-level security policy` | The Clerk integration is active but `0031` was not applied, so `current_profile_id()` still resolves via `auth.uid()`. |
| Sign-in works, then `/admin` bounces to `/login?error=no_access` | No `profiles` row with that e-mail / `clerk_id`, or the profile is inactive. |
| `profiles` lookup returns nothing on the first request | `0030`/`0031` not applied, or the profile has no `email`. |
| Branch employee lands on `/admin` | Profile role is still `branch_employee`? Check `profiles.role`. |
| `form_password_length_too_short` when creating a user | The Clerk instance requires 15+ characters; the forms and bootstrap script enforce 15. |
