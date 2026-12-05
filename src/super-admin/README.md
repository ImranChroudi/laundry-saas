# Super admin module

All cross-tenant (super admin) functionality lives here so it can be split
into its own service later. The Next.js routes under `src/app/super-admin` are
thin adapters: they only guard access, resolve the dictionary, and render the
components exported by this folder.

## Layout

```
src/super-admin/
  index.ts                    Server-facing public API (data + actions + types)
  data.ts                     "server-only" cross-tenant queries (service role)
  actions/
    index.ts                  "use server" barrel for the module's mutations
    organizations.ts          Activate/deactivate an organization
    users.ts                  User management (create/edit/deactivate/delete)
  types.ts                    Serializable view models shared with the UI
  components/
    index.ts                  UI-facing public API
    super-admin-nav.tsx       Section navigation (also links to shared pages)
    super-admin-overview.tsx  Dashboard composition (organizations + users)
    organizations-panel.tsx   Organizations table + activate/deactivate dialog
    users-overview.tsx        Read-only cross-tenant user table
    users/
      users-board.tsx         Tenant user management (CRUD)
      user-form-dialog.tsx    Create/edit user dialog
  README.md
```

## Routes (adapters in `src/app/super-admin`)

| Route | Adapter | Renders |
| --- | --- | --- |
| `/super-admin` | `page.tsx` + `layout.tsx` | Global stats + organizations + users overview |
| `/super-admin/organizations` | `organizations/page.tsx` | Organizations management |
| `/super-admin/users` | `users/page.tsx` | User management (create/edit/deactivate/delete) |

`layout.tsx` guards the whole section with `requireSuperAdminArea()` (signed-in
non-super-admins are redirected to `/admin`). Shared operational pages
(`/admin/branches`, `/admin/reports`) remain under `/admin` and are linked from
`SuperAdminNav`.

## Import rules

Only import through the entrypoints, never the internal files:

- Server code (pages, route handlers): `@/super-admin`
- Client/UI code: `@/super-admin/components`
- Shared types: `@/super-admin` (re-exported)

Inside the module, dependencies point **out** to shared app infrastructure only:
`@/lib/auth/*`, `@/lib/supabase/*`, `@/lib/i18n/*`, `@/components/ui/*`.
Nothing outside the module may import `data.ts`, `actions/*`, or the
individual component files. Keeping that rule makes extraction mechanical.

## Path to a microservice

The module is already a vertical slice. To extract it:

1. Move `data.ts` and `actions/` into the new service (e.g. a small API with
   `GET /overview`, `POST /organizations/:id/status`, and the user CRUD
   endpoints).
2. Replace their bodies in this folder with an HTTP client that keeps the same
   exported signatures (`getSuperAdminOverview`,
   `setOrganizationActiveAction`). Nothing else has to change.
3. Keep `types.ts` as the shared contract (or publish it as a small package).
4. Leave `components/` and the route adapters in the Next.js app; they only
   depend on the entrypoints above.

`data.ts` uses the Supabase service-role client on purpose: a super admin must
see every organization and profile, regardless of the caller's tenant. The
service must therefore be protected by its own authorization check (today:
`requireSuperAdminArea()` in the layout and `requireSuperAdmin()` in every
action).
