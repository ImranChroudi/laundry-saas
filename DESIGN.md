# Design System — laundry SaaS (`soap-laundry`)

> Every rule below is derived from code in this repo. Citations point at the file that
> defines the rule. Where the code disagrees with itself, the conflict is listed in
> **11. Inconsistencies found** instead of being silently normalised.

---

## 1. Overview

| Area | What the project actually uses | Source |
| --- | --- | --- |
| Framework | Next.js 16 App Router, React 19 | `package.json` |
| Styling | Tailwind CSS v4, CSS-first (`@import "tailwindcss"`, `@theme inline`) — **no `tailwind.config.*`** | `src/app/globals.css`, `postcss.config.mjs` |
| Tokens | oklch CSS variables in `:root` / `.dark`, exposed through `@theme inline` | `src/app/globals.css` |
| Primitives | shadcn-style files in `src/components/ui/*`, built on `radix-ui` + `cva` | `src/components/ui/button.tsx`, `badge.tsx`, `card.tsx` |
| Icons | `lucide-react`, sized `size-4` / `size-5` / `size-6` | `src/components/ui/button.tsx` (`[&_svg:not([class*='size-'])]:size-4`) |
| Fonts | Cairo (`--font-cairo`) is **both** `--font-sans` and `--font-heading`; mono is a system stack | `src/app/layout.tsx`, `src/app/globals.css` |
| Copy | `ar` (default) + `fr` dictionaries, cookie `lang` | `src/lib/i18n/get-dictionary.ts`, `src/lib/i18n/dictionaries.ts` |
| Direction | `<html lang dir>` set from the cookie; logical CSS utilities | `src/app/layout.tsx:61` |
| Money / dates | `Intl` with `dateLocale` (`ar-MA` / `fr-FR`), currency `MAD` | `src/lib/format.ts`, `src/lib/i18n/dictionaries.ts` |
| Feedback | `sonner` toasts + inline `text-destructive` errors | `src/components/ui/sonner.tsx`, `src/components/ui/form.tsx` |
| Testing | Vitest (`npm test`) — no visual/regression tooling | `package.json`, `vitest.config.ts` |

**Foundation rules**

- **R1** — Never add a `tailwind.config.*`. New tokens go into `@theme inline` + `:root`/`.dark` in `src/app/globals.css`.
- **R2** — Build UI from `src/components/ui/*`. Do not restyle raw `<button>`, `<input>`, `<select>` or `<table>`.
- **R3** — Route files are server components that fetch and translate; interactive boards live in a sibling `"use client"` file and receive `dict` as a prop (e.g. `src/app/branch/customers/page.tsx` → `customers-board.tsx`).
- **R4** — `dict` is the only source of user-visible copy. Type it as `Dict` and thread it, never `useTranslation()`.
- **R5** — Three visual layers, do not mix them: **app chrome** (`DashboardShell`, `BranchNav`), **workspace pages** (`BranchPageHeader` + `Card`), **marketing** (`src/app/page.tsx`, `src/app/store/**` with larger type and gradients).

---

## 2. Colors

All colours are semantic tokens; the palette is the **only** approved source.

| Token | Light (`:root`) | Dark (`.dark`) | Use |
| --- | --- | --- | --- |
| `background` | `oklch(0.977 0.004 250)` | `oklch(0.145 0.012 258)` | page canvas |
| `foreground` | `oklch(0.215 0.045 258)` | `oklch(0.985 0 0)` | body text |
| `card` / `popover` | `oklch(1 0 0)` | `oklch(0.205/0.21 …)` | surfaces |
| `primary` | `oklch(0.598 0.14 241)` brand blue | `oklch(0.65 0.13 241)` | primary action, active nav, links |
| `secondary` | `oklch(0.365 0.12 254.9)` brand navy | `oklch(0.28 0.03 258)` | inverted panels, secondary action |
| `premium` | `oklch(0.36 0.11 252)` | — | premium/plan accents |
| `success` | `oklch(0.62 0.17 152)` | `oklch(0.7 0.16 152)` | completed, paid, active |
| `warning` | `oklch(0.8 0.15 80)` | `oklch(0.82 0.14 80)` | pending, late, storage risk |
| `info` | `oklch(0.65 0.14 245)` | `oklch(0.7 0.13 245)` | ready, neutral informational |
| `muted` / `muted-foreground` | grey surface / `oklch(0.53 0.03 258)` | — | secondary text, disabled surfaces |
| `accent` | `oklch(0.955 0.012 241)` | — | hover wash |
| `destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` | delete, cancelled, errors |
| `border` / `input` / `ring` | grey lines / `oklch(0.62 0.12 241)` | white 10–15% alpha | structure and focus |

Source: `src/app/globals.css` (`@theme inline`, `:root`, `.dark`).

**Tinting convention:** status colours are used as a 10–20% wash plus the solid colour for
the label, never as a solid fill for large areas. `Badge` encodes this:
`bg-success/12 text-success`, `bg-warning/15`, `bg-info/12`, `bg-destructive/10`
(`src/components/ui/badge.tsx:13-20`).

| Meaning | Classes | Source |
| --- | --- | --- |
| Pending order | `warning` | `src/app/branch/orders/order-utils.ts` |
| Ready order | `info` | same |
| Completed order | `success` | same |
| Cancelled order | `destructive` | same |
| Card start-edge stripe | `bg-warning` / `bg-info` / `bg-success` / `bg-destructive` | `STATUS_STRIPES`, same file |
| Active nav item | `bg-primary/8 text-primary ring-1 ring-primary/10` | `src/components/branch/branch-nav.tsx:249`, `src/components/admin/admin-nav.tsx:282` |
| Warning card | `border-destructive/40` | `src/app/branch/orders/order-card.tsx:75` |

- **R6** — Colour through a token (`bg-primary`, `text-muted-foreground`, `border-destructive/40`), never a raw palette value (`text-blue-600`, `bg-emerald-500`).
- **R7** — One meaning per token: do not use `info` for "success" or `primary` for "warning".
- **R8** — Pair every solid status fill with its `*-foreground` token; washes use `/<opacity>` of the same token.
- **R9** — Status → colour must come from `STATUS_VARIANTS` / `STATUS_STRIPES` (`src/app/branch/orders/order-utils.ts`), not inline conditionals.
- **R10** — Marketing gradients may combine `secondary → primary → sky-*` (`src/app/(auth)/layout.tsx:27`, `src/app/page.tsx:496`). These are documented exceptions, not a template for app screens.
- **R11** — Translucent layers on brand/dark surfaces use `bg-white/10` (9 uses) or `bg-primary-foreground/20` (`src/app/branch/products/branch-products.tsx:202`), not arbitrary alphas.

**Documented colour exceptions** (see also I3):

| Hardcoded value | Where | Why it exists |
| --- | --- | --- |
| `#25D366`, `#1DB954`, `#1ebe5b` | orders / store / add-order | WhatsApp brand green |
| `emerald-600/700` | `order-card.tsx:258`, `finish-order-dialog.tsx`, `branch-home/hero.tsx:62` | "finished" CTA and live dot |
| `blue-600` / `violet-600` | `contact-actions.tsx:40,43`, `send-sms-dialog.tsx:88`, `warn-customer-dialog.tsx:146` | call / SMS channel identity |
| `sky-*`, `fuchsia`, `amber` | landing, store, auth, dashboard preview | decorative/marketing only |

---

## 3. Typography

**Family**

| Token | Value | Use |
| --- | --- | --- |
| `--font-sans` | `var(--font-cairo)` | everything by default (`html { @apply font-sans }`) |
| `--font-heading` | same Cairo | all headings and card titles |
| `--font-mono` | `"SF Mono", ui-monospace, …` | order numbers, customer numbers, codes |

Source: `src/app/globals.css` (`@theme inline`, `@layer base`), `src/app/layout.tsx` (Cairo 400–800).

**Scale in use**

| Role | Classes | Source |
| --- | --- | --- |
| Page title (workspace) | `font-heading text-xl font-bold tracking-tight sm:text-2xl` | `src/components/branch/page-header.tsx:41` |
| Page title (admin list) | `font-heading text-xl font-bold sm:text-2xl` | `src/components/admin/catalog-page-header.tsx:18` |
| Page title (dashboard) | `font-heading text-2xl font-bold` | `src/app/admin/dashboard-board.tsx:184` |
| Form-page title | `font-heading text-xl font-bold tracking-tight sm:text-2xl` | `src/app/branch/orders/new/add-order-form.tsx:712` |
| Marketing hero | `font-heading text-4xl leading-[1.05] font-black tracking-tight sm:text-5xl lg:text-6xl` | `src/app/store/[slug]/page.tsx:115` |
| Card title | `font-heading text-base leading-snug font-medium` | `src/components/ui/card.tsx` (`CardTitle`) |
| Section/stat label | `text-sm` / `text-xs` + `font-medium` / `font-semibold` | `src/app/admin/dashboard-board.tsx:140-171` |
| Body | `text-sm` (326 uses) | throughout |
| Meta / helper | `text-xs text-muted-foreground` (183 uses) | `src/components/branch/page-header.tsx:44` |
| Numerals (money, counts, dates) | `tabular-nums` (66 uses) | `src/app/branch/orders/order-card.tsx:88` |
| IDs / order numbers | `font-mono … tabular-nums` | `src/app/branch/orders/order-card.tsx:87` |

- **R12** — Headings always carry `font-heading`; body copy never does.
- **R13** — One `h1` per page, using the workspace scale (`text-xl sm:text-2xl`). Marketing pages are the only place `text-3xl`+ is allowed.
- **R14** — Weights: `font-bold` for `h1`, `font-semibold` for emphasis/values, `font-medium` for control labels and nav, `font-black` only in marketing heroes.
- **R15** — Add `tracking-tight` with any heading ≥ `text-xl`; never add letter-spacing to body text.
- **R16** — Any rendered number that can change (money, counts, timers, order numbers) gets `tabular-nums`.
- **R17** — `font-mono` is reserved for identifiers (order number, customer number, counters), not for prices.
- **R18** — Do not introduce new arbitrary sizes (`text-[13px]`). The existing `text-[10px]`/`text-[11px]` uses are metadata micro-labels; prefer `text-xs` for new work (see I6).

---

## 4. Spacing, radius, shadows

### Spacing

| Context | Value | Source |
| --- | --- | --- |
| Page stack | `grid gap-5` (lists) or `grid gap-6` (forms/detail) | `orders-list.tsx:318`, `add-order-form.tsx:697` |
| Main content padding | `px-4 py-6 sm:px-6 sm:py-8` (`pb-24` for mobile nav) | `src/app/branch/layout.tsx:42` |
| Admin main | `p-4 pb-24 sm:p-6` inside `max-w-6xl` | `src/components/layout/dashboard-shell.tsx:43` |
| Page header → content | header component, `gap-4` internal | `src/components/branch/page-header.tsx:23` |
| Card body | `p-4` via `--card-spacing` (default 4, `size="sm"` 3) | `src/components/ui/card.tsx` |
| Field stack | `grid gap-1.5` | `src/app/branch/orders/new/add-order-form.tsx:772` |
| Button row | `flex flex-wrap items-center gap-2` | `src/components/branch/page-header.tsx:47` |
| Two-column form | `lg:grid-cols-[minmax(0,1fr)_23rem] xl:…25rem` | `src/app/branch/orders/new/add-order-form.tsx:738` |
| Content width | `max-w-6xl` (workspace and admin) | `src/app/branch/layout.tsx:42`, `dashboard-shell.tsx:43` |
| Centered dialog content | `sm:max-w-md` (default), `sm:max-w-lg` (tall detail), `sm:max-w-2xl` (big editor) | `customers-board.tsx:444`, `order-detail-dialog.tsx:67`, `plans-panel.tsx:206` |

### Radius

`--radius: 0.75rem` drives every other step (`src/app/globals.css`).

| Utility | Computed | Used for |
| --- | --- | --- |
| `rounded-sm` | `0.4875rem` | tiny chips |
| `rounded-md` | `0.6375rem` | compact controls |
| `rounded-lg` | `0.75rem` | buttons, select triggers |
| `rounded-xl` | `1.0125rem` | cards, inputs, nav items, avatars tiles |
| `rounded-2xl` | `1.3125rem` | dialogs, icon tiles, quick actions |
| `rounded-3xl` | `1.6875rem` | heroes, marketing panels, store cards |
| `rounded-full` | `9999px` | badges, pills, avatars, dots |

- **R19** — Surfaces: card/input/nav = `rounded-xl`; dialog/icon tile = `rounded-2xl`; hero = `rounded-3xl`; pills/avatars/badges = `rounded-full`.
- **R20** — Never hardcode a pixel radius. Use the utility whose step you mean.
- **R21** — Spacing follows the 1/2/3/4/5/6 scale; new page stacks use `gap-5` or `gap-6`, never `space-y-*` on the page root.

### Shadows

| Token | Class | Use | Source |
| --- | --- | --- | --- |
| `--shadow-card` | `shadow-card` | resting cards, order cards, toasts (19 uses) | `globals.css`, `orders-list.tsx` |
| `--shadow-card-hover` | `shadow-card-hover` | hover lift (7 uses) | `customers-board.tsx:222`, `branch-products.tsx:157` |
| `--shadow-lifted` | `shadow-lifted` | dialogs, heroes, primary CTAs (13 uses) | `dialog.tsx:63`, `(auth)/layout.tsx:53` |
| Tailwind `shadow-sm` | `shadow-sm` | buttons, inputs | `button.tsx`, `input.tsx` |

- **R22** — Cards use `shadow-card` + `ring-1 ring-foreground/[0.06]`; they do not use `border` and `shadow` together for the same edge.
- **R23** — Hover elevation is `hover:shadow-card-hover`, optionally with `hover:-translate-y-0.5` (`quick-actions.tsx:31`, `src/app/page.tsx:292`).
- **R24** — Dialogs and one hero per page may use `shadow-lifted`; nothing else.

---

## 5. Components

| Component | File | Rule |
| --- | --- | --- |
| `Button` | `src/components/ui/button.tsx` | one primary action per view; `variant` + `size` only |
| `Badge` | `src/components/ui/badge.tsx` | status/labels; `rounded-full`, never a button |
| `Card` | `src/components/ui/card.tsx` | all panels; compose `CardHeader/Title/Description/Content/Footer` |
| `Input` / `Textarea` / `Label` | `src/components/ui/{input,textarea,label}.tsx` | form controls, 32px default height |
| `Form*` | `src/components/ui/form.tsx` | RHF-bound fields with `FormMessage` |
| `Dialog` | `src/components/ui/dialog.tsx` | edit/create, non-destructive |
| `AlertDialog` | `src/components/ui/alert-dialog.tsx` | destructive confirmation |
| `Select` | `src/components/ui/select.tsx` | ≤ ~10 options, filterable lists |
| `Switch` / `Checkbox` | `src/components/ui/{switch,checkbox}.tsx` | booleans / multi-select |
| `Table` | `src/components/ui/table.tsx` | dense admin data |
| `EmptyState` | `src/components/ui/empty-state.tsx` | every empty collection |
| `Skeleton` | `src/components/ui/skeleton.tsx` | route-level loading |
| `Toaster` | `src/components/ui/sonner.tsx` | action feedback (mounted once in root layout) |
| `Sheet` | `src/components/ui/sheet.tsx` | mobile navigation drawer |
| `Tabs` / `TabSelect` | `src/components/ui/tabs.tsx`, `tab-select.tsx` | in-page sections; `TabSelect` is currently unused |

**Button** — variants `default | outline | secondary | success | ghost | destructive | link`;
sizes `default h-8 | xs h-6 | sm h-7 | lg h-9 | icon size-8 | icon-xs/-sm/-lg`.
Base: `rounded-lg text-sm font-medium`, `focus-visible:ring-3 focus-visible:ring-ring/50`,
`active:translate-y-px`, `disabled:opacity-50` (`button.tsx:8-47`).

| Intent | Use |
| --- | --- |
| Primary submit / "add" | `variant="default"` (optionally `size="lg"`) |
| Secondary / toolbar | `variant="outline"` |
| Inverted panel action | `variant="secondary"` |
| Confirm-finish flow | `variant="success"` |
| Destructive inline | `variant="destructive"` (tinted, not solid) |
| Icon-only | `size="icon*"` + `aria-label` |

**Badge** — `h-5 rounded-full px-2 text-xs font-medium`; variants
`default | secondary | success | warning | info | destructive | outline | ghost | link`
(`badge.tsx:9-24`). Use `success/warning/info/destructive` for state, `outline` for
neutral attributes, `default/secondary` for boolean active/inactive
(`src/super-admin/components/users/users-board.tsx:474-479`).

**Card** — `rounded-xl bg-card px-3 py-(--card-spacing) shadow-card ring-1 ring-foreground/[0.06] text-sm`;
`size="sm"` shrinks spacing to 3. Flush panels are a recurring override:
`className="gap-0 overflow-hidden py-0"` + inner `p-4`
(`src/app/branch/orders/new/add-order-form.tsx:748`, `1437`).

**Dialog** — `rounded-2xl bg-popover p-4 shadow-lifted ring-1 ring-foreground/10`,
default `sm:max-w-sm`; override with `sm:max-w-md` for forms and
`max-h-[85dvh] overflow-y-auto sm:max-w-lg` for long detail
(`dialog.tsx:63`, `order-detail-dialog.tsx:67`). `AlertDialog` is `rounded-2xl`,
`sm:max-w-sm`, and centres its header (`alert-dialog.tsx:55-66`).

**Table** — wrapper `relative w-full overflow-x-auto`; header `h-10 px-2 text-start`,
rows `border-b hover:bg-muted/50` (`table.tsx:8-52`). Table pages pair it with a
`Card` + toolbar, never with ad-hoc grid rows.

**Navigation** — active item uses `bg-primary/8 text-primary ring-1 ring-primary/10` plus a 4×20px `bg-primary` end bar (`branch-nav.tsx:245-260`, `admin-nav.tsx:277-298`). `aria-current="page"` is set in `branch-nav.tsx:242` but currently **missing** on the admin sidebar's primary links (`admin-nav.tsx:272-286`; only the branch-tab links set it at `:342`) — see the design review finding C1. Mobile uses a fixed bottom bar
(`fixed inset-x-0 bottom-0`, `pb-[env(safe-area-inset-bottom)]`, `branch-nav.tsx:124`)
or a `Sheet`.

- **R25** — One `variant="default"` button per screen region; everything else is `outline`/`ghost`.
- **R26** — Destructive actions use `AlertDialog` + `variant="destructive"`; never a bare `confirm()`.
- **R27** — Icon-only buttons always get `aria-label` (see `orders-list.tsx:333`).
- **R28** — Links that look like buttons use `<Button asChild><Link …>`; never nest `<Link><Button>` (see I1).
- **R29** — Dialogs are for focused create/edit/confirm. Full workflows (new order, edit order) are full pages (`src/app/branch/orders/new/add-order-form.tsx`).
- **R30** — Forms: `Label htmlFor` + `Input id`, field wrapper `grid gap-1.5`, error text `text-destructive text-xs` (`form.tsx:147`), required fields marked in the label copy.
- **R31** — Dense tabular data uses `Table`; card lists are for orders/products where each row is a rich object.
- **R32** — Every collection renders `EmptyState` when empty (`empty-state.tsx`), with an action when the user can fix it (`orders-list.tsx:344`).
- **R33** — Loading uses `Skeleton`/`skeleton` for route shells and `<Loader2 className="animate-spin" />` inside the pending button; the button is also `disabled`.
- **R34** — Success/failure of a mutation ends in `toast.success` / `toast.error` from `sonner` (102 call sites).

---

## 6. Page patterns

### Branch workspace page

```tsx
<div className="grid gap-5">
  <BranchPageHeader
    icon={ShoppingBag}
    title={o.title}
    description={o.description}
    actions={<Button size="lg"><Plus />{o.add}</Button>}
  />
  <Card><CardContent className="space-y-4">…</CardContent></Card>
</div>
```

Source: `src/app/branch/orders/orders-list.tsx:317-371`. Header icon tile is
`bg-primary/10 text-primary ring-primary/10 size-11 rounded-2xl`
(`src/components/branch/page-header.tsx:33`).

### Admin / super-admin page

`DashboardShell` supplies the sticky translucent header
(`bg-background/80 backdrop-blur-md border-b`), the nav slot, and
`<main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6">`
(`src/components/layout/dashboard-shell.tsx:16-45`). Pages start with an `h1`
(`font-heading text-2xl font-bold`) and stack with `grid gap-6`.

### List page anatomy

`BranchPageHeader` → optional filter row (`Input` with `absolute start-3` search icon,
`Select` filters, `Button variant="outline" size="sm"`) → `Card` → grid/table →
pagination (`PaginationControls`, `text-muted-foreground text-sm` + `Button variant="outline" size="icon"`,
`src/app/admin/branches/[branchId]/pagination.tsx`).

### Full-page form

Header with back `Button size="icon-lg" variant="outline"` + `ArrowRight`
(`add-order-form.tsx:701-710`), then a two-column grid
`lg:grid-cols-[minmax(0,1fr)_23rem]` with the summary card sticky at the end
(`add-order-form.tsx:738`, `1437`). Summary card header uses
`bg-secondary text-secondary-foreground` with `bg-white/10` icon tile and
`text-white/70` helper copy (`add-order-form.tsx:1438-1451`).

### Public store / marketing

`StoreShell` gives a sticky floating pill nav (`sticky top-3 z-50 px-3`), the store
name/logo, language switcher and WhatsApp CTA (`src/components/store/store-shell.tsx:57`).
Marketing allows `rounded-3xl`, `shadow-lifted`, `bg-gradient-to-br from-secondary via-primary to-sky-600`,
`font-black` and `text-6xl` (`src/app/store/[slug]/page.tsx:298`, `src/app/page.tsx:496`).

- **R35** — Workspace pages never use hero gradients or `font-black`; those belong to marketing/store surfaces.
- **R36** — Filters live in the same `Card` as the results, above them, never in a separate floating panel.
- **R37** — Pagination only renders when `pageCount > 1` (`pagination.tsx:23`).
- **R38** — Detail pages start with a back link using `ChevronRight` + `rtl:rotate-180` (`branch-detail-board.tsx:208`).

---

## 7. Status & feedback

| Order status | Badge | Stripe | Where |
| --- | --- | --- | --- |
| `pending` | `warning` | `bg-warning` | `order-utils.ts` |
| `ready` | `info` | `bg-info` | `order-utils.ts` |
| `completed` | `success` | `bg-success` | `order-utils.ts` |
| `cancelled` | `destructive` | `bg-destructive` | `order-utils.ts` |

| Feedback | Pattern | Source |
| --- | --- | --- |
| Mutation success | `toast.success(dict…)` | 38 call sites |
| Mutation failure | `toast.error(dict…)` | 64 call sites |
| Pending action | `disabled` + `<Loader2 className="animate-spin" />` | 58 disabled / 34 spinners |
| Field error | `<p className="text-destructive text-xs">` via `FormMessage` | `form.tsx:147` |
| Empty list | `EmptyState` inside a `Card` | `orders-list.tsx:340-360` |
| Section fetch error | `SectionError` with retry label | `src/app/admin/branches/[branchId]/section-error.tsx` |
| Route loading | `Skeleton` blocks (`skeleton` shimmer) | `src/app/admin/branches/[branchId]/loading.tsx` |
| Destructive confirm | `AlertDialog` with description + destructive action | `customers-board.tsx`, `branches-board.tsx` |

- **R39** — Never leave a mutation silent: end in a toast or an inline error, and always revalidate the affected path.
- **R40** — A pending async button is `disabled` and shows `Loader2` in place of its leading icon; it keeps its width.
- **R41** — Errors say what failed and what to do, in the user's language, and never leak the raw DB error (`formatSupabaseError`, `src/lib/supabase/errors.ts`).
- **R42** — `toast.warning`/`toast.info` exist in `sonner.tsx` but are not used; prefer `error` + inline explanation, or add warning intentionally (see I8).
- **R43** — Empty ≠ error: an empty collection uses `EmptyState`; a failed fetch uses `SectionError`/`EmptyState` with retry, never a toast alone.

---

## 8. RTL & i18n

| Concern | Implementation | Source |
| --- | --- | --- |
| Locale storage | cookie `lang`, `maxAge` 1 year, `sameSite: "lax"` | `src/lib/i18n/get-dictionary.ts:28-34` |
| Default | `ar` | same, `DEFAULT_LANG` |
| Document | `<html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>` | `src/app/layout.tsx:61` |
| Copy | `dictionaries.ar` / `dictionaries.fr` typed as `Dict` | `src/lib/i18n/dictionaries.ts` |
| Dates | `Intl.DateTimeFormat(dict.branches.dateLocale)` → `ar-MA` / `fr-FR` | `src/lib/format.ts`, `order-utils.ts:38` |
| Money | `Intl.NumberFormat(…, { style: "currency", currency: "MAD" })` | `src/lib/format.ts:3-10` |
| Customer number | zero-padded to 5 digits, `dir="ltr"` | `src/lib/format.ts:23-28` |
| Template strings | `replaceTemplate(dict.x, { count: … })` | `src/lib/template.ts` |
| Switch UI | `LanguageSwitcher` writes the cookie and refreshes | `src/components/auth/language-switcher.tsx` |
| Clerk | `arSA` / `frFR` localisation | `src/app/layout.tsx:48` |

- **R44** — Use logical utilities only: `ms-* me-* ps-* pe-* start-* end-* text-start text-end` (23/3/25/24/24/25/21/33 uses). No `ml/mr/pl/pr/left/right` for layout (see I7).
- **R45** — Direction-sensitive icons flip explicitly: `rtl:rotate-180` on chevrons/arrows (`upgrade-board.tsx:65`, `branch-detail-board.tsx:208`).
- **R46** — Phone numbers, IDs, currency amounts and codes get `dir="ltr"` so Arabic doesn't reorder them (109 uses).
- **R47** — Never concatenate translated fragments; use `replaceTemplate` (`{count}`, `{current}`, `{total}`).
- **R48** — All new copy goes into **both** `ar` and `fr` dictionaries; no literal strings in components (see I10 for the existing exception).
- **R49** — Server components read the dictionary; client components receive it as a `dict: Dict` prop.

---

## 9. Accessibility

- **R50** — Every icon-only control has `aria-label` from `dict` (`branch-nav.tsx:187`, `pagination.tsx:33`, `password-input.tsx:29`), not only a `title`.
- **R51** — Current navigation item sets `aria-current="page"` (`branch-nav.tsx:133`).
- **R52** — Interactive cards built from `<div>` must add `role="button"`, `tabIndex={0}` and an Enter handler (`order-card.tsx:66-72`); prefer a real `<button>`/`<Link>` for new work.
- **R53** — Controls keep the shared focus treatment: `focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50` (`button.tsx`, `input.tsx`, `select.tsx`).
- **R54** — Dialogs need a `DialogTitle`; add a `DialogDescription` whenever the intent is not self-evident (see `customers-board.tsx:449`; several order dialogs currently ship title-only — see review M13/M17).
- **R55** — Form fields: visible `Label` bound with `htmlFor`/`id`, `aria-invalid` on error, error text adjacent. There are 24 `<label>` vs 31 `htmlFor` in the tree — new fields must always pair them.
- **R56** — Respect motion preferences: custom animations already disable under `prefers-reduced-motion` (`globals.css`); do not add JS animations that ignore it.
- **R57** — Keep default touch targets at `h-8` (32px) and icon buttons at `size-8`; `size="sm"` (28px) is for dense desktop toolbars, not primary mobile actions. Mobile nav items are `px-3 py-2` with a 20px icon.
- **R58** — Decorative icons/graphics get `aria-hidden` (`order-card.tsx:78`); informative ones get a text alternative.

---

## 10. Do / Don't

| Do | Don't |
| --- | --- |
| `bg-primary text-primary-foreground` | `bg-[#2563eb]` or `bg-blue-600` for app UI |
| `text-muted-foreground text-sm` for helper copy | `text-gray-500 text-[13px]` |
| `shadow-card ring-1 ring-foreground/[0.06]` for panels | stacked `border shadow-lg` on every card |
| `grid gap-5` / `gap-6` page stacks | `space-y-7` page roots |
| `rounded-xl` cards, `rounded-2xl` dialogs | `rounded-[13px]` |
| `STATUS_VARIANTS[status]` | a new `switch (status)` colour map in a component |
| `toast.success(dict...)` after a server action | silent success or `alert()` |
| `EmptyState` + CTA | a blank card or "No data" sentence |
| `<Button asChild><Link …>` | `<Link><Button …></Link>` |
| logical `ms-* / start-*` | `ml-* / left-*` |
| `dir="ltr"` around phone/IDs | relying on RTL bidi for numbers |
| `text-xl sm:text-2xl` page titles | `text-3xl` in workspace pages |
| `font-heading` on headings only | `font-heading` on paragraphs |

---

## 11. Inconsistencies found

| # | What | Evidence | Proposed standard | Why |
| --- | --- | --- | --- | --- |
| I1 | Button inside Link | `orders-list.tsx:345,362` `<Link><Button>` | `<Button asChild><Link>` (see `order-card.tsx:230`, `add-order-form.tsx:702`) | nested interactive elements break keyboard/screen-reader semantics and the `asChild` variant exists |
| I2 | Two page-title systems | `BranchPageHeader` (3 pages) + `CatalogPageHeader` (4 admin pages) + 23 hand-written `<h1>` | use `BranchPageHeader` for branch, `CatalogPageHeader` for admin; a plain `PageHeader` for the rest | titles drift in size/weight (`font-bold` vs `font-semibold`, `text-xl` vs `text-2xl`) |
| I3 | Hardcoded palette colours | 66 raw palette utilities (`text-emerald-600`, `bg-blue-600`, `bg-sky-500`, `from-fuchsia-500`, …), concentrated in landing/store/channel buttons | keep only brand-external channels (WhatsApp) and marketing gradients; move app-state colours to `success/info/premium` | semantic tokens are the documented system, raw colors break dark mode and theming (`globals.css`) |
| I4 | `bg-emerald/10 text-emerald` | `src/app/admin/dashboard-board.tsx:120` | `bg-success/10 text-success` | no `emerald` token exists, so the class resolves to nothing |
| I5 | Dark mode is defined but unreachable | full `.dark` block in `globals.css`; `next-themes` imported only in `sonner.tsx`; 0 `ThemeProvider` | either add a theme toggle/provider or delete the `.dark` block | 26 `dark:` utilities currently never activate |
| I6 | Ad-hoc micro type | 15× `text-[10px]`, 19× `text-[11px]`, 1× `text-[0.8rem]` | `text-xs` for meta, `text-[11px]` only for uppercase nav captions | arbitrary sizes are hard to audit and break the scale |
| I7 | Physical direction utilities | `branches-board.tsx:323,387` `ml-1` | `ms-1` (logical utilities are already the norm: `ms-*` 23×, `ps-*` 25×, `pe-*` 24×) | breaks French LTR / Arabic RTL parity |
| I8 | Toast levels unused | `sonner.tsx` styles success/error/warning/info; code uses only success/error | use `toast.warning` for reversible risk (late order, low stock) or remove the mapping | the visual language promises a level the app never speaks |
| I9 | Two `cn` import paths | 44× `from "cn"`, 3× `from "@/lib/utils"` (`utils.ts` re-exports `cn`) | always `from "cn"` (or flip all 47 to `@/lib/utils`) | two import specifiers for one function confuse codemods and lint rules |
| I10 | Metadata/brand copy bypasses i18n | hardcoded Arabic `title` strings in `src/app/**/page.tsx`, brand "مصبة" in `layout.tsx:17-24` | add `metadata` generation from `dict` or document Arabic-only metadata | the UI is bilingual but tabs/SEO are Arabic-only |
| I11 | `TabSelect` is dead code and English-only | `tab-select.tsx:16` `placeholder="Select..."`, 0 imports | delete it or wire it to `dict` | an unused component with a hardcoded English string is a trap |
| I12 | Label margin fights field gap | `label.tsx` `mb-3` vs `grid gap-1.5` in `add-order-form.tsx:772` | drop `mb-3` and let the field wrapper own spacing | produces 12px + 6px inconsistent rhythm |
| I13 | Two card-density idioms | default `Card` padding vs `gap-0 overflow-hidden py-0` + inner `p-4` (`add-order-form.tsx:748,1437`) | add a `flush` variant/prop to `Card` | the override is repeated and easy to get wrong |
| I14 | Header action sizes drift | `orders-list.tsx:331-344` mixes `size="sm"` toolbar buttons with a `size="lg"` add CTA; form saves use `size="lg"` (`add-order-form.tsx:1561,1633,1642`) | `sm` for toolbars, `default`/`lg` for the primary action in that region | inconsistent hit areas for the same "add" action |
| I15 | `role="button"` div used once | `order-card.tsx:66` | expose `OrderCard` as a `<button>`/`<Link>` wrapper | manual key handling misses Space and nested-interactive rules |
| I16 | Icon buttons labelled with `title` only | `orders-list.tsx:330,340` (`title={o.refresh}`, `title={o.notifyPrefTitle}`) | add `aria-label` (keep `title` as a tooltip if wanted) | `title` is not a reliable accessible name on touch/screen readers |

**Resolution order suggested:** I1, I4, I7 (cheap, semantic), then I3, I5 (system-wide), then I2, I12, I13, I14 (visual consistency), then I10, I11 (i18n cleanup).

---

## 12. Checklist

Before shipping UI work:

- [ ] No new hardcoded colours outside the documented exceptions.
- [ ] All new copy added to `ar` **and** `fr`, rendered through `dict`.
- [ ] Layout uses logical utilities; icons that imply direction have `rtl:rotate-180`.
- [ ] Numbers use `tabular-nums`; phones/IDs use `dir="ltr"`.
- [ ] Page uses the shared header (`BranchPageHeader` / `CatalogPageHeader`) and `max-w-6xl` main.
- [ ] Panels are `Card` with `shadow-card`; spacing follows `gap-5/6` and `p-4`.
- [ ] New control sizes come from `Button`/`Input`/`Select` variants, not ad-hoc heights.
- [ ] Status chips use `Badge` + `STATUS_VARIANTS`.
- [ ] Every mutation ends in success/error feedback and revalidates.
- [ ] Pending buttons are `disabled` and show a spinner.
- [ ] Empty, loading and error states are all designed.
- [ ] Destructive actions use `AlertDialog` with a description.
- [ ] Icon-only buttons have `aria-label`; form fields have `htmlFor` + `id`.
- [ ] Dialog has a title (and description when non-obvious).
- [ ] Checked in both `ar` (RTL) and `fr` (LTR) at 360px, 768px and 1280px.

---

## Summary

- **58 rules** (R1–R58) across 12 sections.
- **16 inconsistencies** (I1–I16), each with a proposed standard and reason.
- **TODO — ask the owner:**
  1. Should dark mode be shipped (add a `ThemeProvider` + toggle) or should the `.dark` block be removed?
  2. Is Arabic-only `<title>`/metadata intentional, or should it follow the `lang` cookie?
  3. Are the WhatsApp/SMS/call brand colours allowed to stay outside the token system, or should they become `--color-whatsapp` / `--color-sms` / `--color-call` tokens?
  4. Is `TabSelect` planned work or should it be deleted?
  5. Which header component is the target standard for admin pages that currently hand-roll `<h1>`?
