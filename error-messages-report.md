# Error Messages Report

**Date:** 2026-12-13
**Scope:** every user-facing error surface — toasts, alerts, inline form validation, banners, section error cards, API error responses, 404/500 pages, and both dictionaries (`ar` default, `fr`).
**Agent:** `.opencode/agents/error-messages-report.md`
**Mode:** audit only. **No source file was modified.**

---

## 1. Why no code was edited

`git status` before starting showed substantial work in progress:

- **39 modified tracked files** (~1,317 insertions / 818 deletions), including `src/actions/*`, `src/app/**`, `src/lib/**`, `next.config.ts`, `package.json`.
- **Untracked:** `.opencode/`, `DESIGN.md`, `tests/`, `vitest.config.ts`, `src/app/branch/branch-home/`.

The agent rules say: *"If there are uncommitted changes, tell the user and do not overwrite them."* You chose **audit + report only**, so this file contains the proposed old → new mapping and the exact files to touch later. Nothing was reverted, reformatted, or overwritten.

---

## 2. What was reviewed

| Surface | Coverage |
|---|---|
| `toast.error` call sites | 65 |
| Server-action error returns (`actions/`, `super-admin/`) | 226 `return { ok: false, error: ... }` |
| Raw Zod issue surfaces (`issues[0].message`) | 12 |
| Dictionary (`ar` + `fr`) | ~3,088 lines, all sections |
| API routes | 1 (`api/branch/orders/check-basket`) |
| Error/404/500 pages | none exist (see §6-D) |
| Auth/Clerk flows | login, sign-up, onboarding, password reset, sign-out |

---

## 3. Baseline verification (run, not modified)

| Check | Result |
|---|---|
| `npm test` | ✅ 64/64 passed (3 files) |
| `npx tsc --noEmit` | ✅ clean |
| `npm run build` | ✅ succeeded |
| `npm run lint` | ⚠️ 1 pre-existing error, 27 warnings |

The lint error is unrelated to messages and already present in your working tree:
`src/actions/reports.ts:124` — `'IncompleteOrdersQuery' is never reassigned. Use 'const' instead`.

---

## 4. Findings

Legend for **Languages**: `ar` = Arabic dictionary, `fr` = French dictionary. "Existing key" means no new text is needed — reuse the dict entry.

### A. Hardcoded English or wrong-language text shown to users

| # | File:Line | Old message (as rendered) | Proposed (ar) | Proposed (fr) | Languages |
|---|---|---|---|---|---|
| A1 | `src/app/admin/branches/branches-board.tsx:596` | `Invalid amount` | `dict.branchDetail.amountRequired` → **أدخل المبلغ** | `Saisissez un montant` | ar + fr (existing keys) |
| A2 | `src/app/admin/branches/branches-board.tsx:611` | `Cash adjusted successfully` (success, adjacent) | `dict.branchDetail.adjustSuccess` → **تم تحديث الرصيد النقدي** | `Trésorerie mise à jour` | ar + fr (existing keys) |
| A3 | `src/app/admin/branches/[branchId]/branch-detail-board.tsx:142` | `Products error` (fallback; key is required so it should never render) | Remove `?? "Products error"`; keep `d.productsError` → **تعذّر تحميل المنتجات** | `Impossible de charger les produits` | ar + fr (existing key) |
| A4 | `src/lib/i18n/dictionaries.ts:1214` (`ar.orders.daysOld`) | `depuis {days} jours` (French in the Arabic UI; used in `order-card.tsx:136`, `order-detail-dialog.tsx:194`) | **منذ {days} يوم** | `Il y a {days} jours` (unchanged) | ar only |
| A5 | `src/lib/i18n/dictionaries.ts:1222` (`ar.orders.refresh`) | `Actualiser` (French in the Arabic UI; used in `orders-list.tsx:330`) | **تحديث** | `Actualiser` (unchanged) | ar only |
| A6 | `src/lib/i18n/dictionaries.ts:521` (`ar.branches.loginPasswordHint`, rendered at `branch-form-dialog.tsx:293`) | `تُستخدم مع بريد الفرع لتسجيل الدخول عبر Clerk. 15 حرفاً على الأقل...` — exposes the vendor name **Clerk** to users | **تُستخدم مع بريد الفرع لتسجيل الدخول. 15 حرفاً على الأقل. يمكن للمسؤول الأعلى إعادة تعيينها لاحقاً.** | **Utilisé avec l'e-mail du point de vente pour se connecter. 15 caractères minimum. Le super admin peut le réinitialiser ensuite.** | ar + fr (`fr` line 2062) |
| A7 | `src/lib/i18n/dictionaries.ts:1085` (`ar.orders.matriculeRequiredDescription`) | `يجب تسجيل الماتريكول (تسجيل الحضور) قبل إضافة طلب جديد...` — transliterated field jargon | **يجب تسجيل حضورك قبل إضافة طلب جديد. سجّل رقم تعريف الموظف من الصفحة الرئيسية أولاً.** | unchanged (`matricule` is a real French word) | ar only |
| A8 | `src/lib/i18n/dictionaries.ts:1086` (`ar.orders.matriculeRequiredAlert`) | `لا يمكن إضافة طلب: يرجى تسجيل الماتريكول أولاً من الصفحة الرئيسية` | **لا يمكن إضافة طلب قبل تسجيل حضورك. سجّل رقم تعريف الموظف من الصفحة الرئيسية أولاً.** | unchanged | ar only |

> Terminology consistency: `branchHome.matricule*` already uses **رقم التعريف**, so A7/A8 should follow it.

---

### B. Raw / technical validation messages that can reach users

Root cause: server actions return `parsed.error.issues[0].message` directly. Zod's default messages are **English and technical** (`Invalid UUID`, `Too small: expected string to have >=1 characters`, `Invalid option: expected one of ...`).

| # | File:Line | Old message (example actually produced) | Proposed (ar) | Proposed (fr) | Languages |
|---|---|---|---|---|---|
| B1 | `src/lib/validators/branch-operations.ts:197` | `Phone number must be at least 10 digits and contain only numbers` (hardcoded English, returned by `createOrderAction`/`updateOrderAction`) | New `orders.customerPhoneInvalid`: **أدخل رقم هاتف صحيحاً (10 أرقام على الأقل).** | **Saisissez un numéro de téléphone valide (au moins 10 chiffres).** | ar + fr |
| B2 | `src/lib/validators/branch-operations.ts:7` (`const uuid = z.string().uuid()`) and all call sites | `Invalid UUID` | New `validation.invalidSelection`: **تعذّر التحقق من العنصر المحدد. أعد تحميل الصفحة وحاول مرة أخرى.** | **La sélection est invalide. Rechargez la page et réessayez.** | ar + fr |
| B2a | Same bare `uuid` in `src/lib/validators/customers.ts:5` | `Invalid UUID` | reuse `validation.invalidSelection` | reuse | ar + fr |
| B2b | `src/lib/validators/branch-account.ts:8` and password `.max(72)` at `:13`/`:28` | `Invalid UUID` / `Too big: expected string to have <=72 characters` | reuse `validation.invalidSelection`; password max → `validation.passwordMax` (already exists: **كلمة المرور طويلة جداً** / **mot de passe trop long**) | reuse | ar + fr |
| B2c | `src/lib/validators/users.ts:47,68` (`z.enum(MANAGED_ROLES)`), `:29` (`z.string().uuid()`), `:62,84,91` (`id`) | `Invalid option: expected one of "admin"\|"accountant"` / `Invalid UUID` | reuse `validation.invalidSelection`; add `validation.invalidChoice` if a role-specific message is preferred → **اختر نوع مستخدم صحيحاً.** / **Choisissez un type d'utilisateur valide.** | ar + fr |
| B2d | `src/lib/validators/branch-operations.ts:179-208` (order schema: `service_id`, `customer_id`, `employee_id`, `status`, `payment_method`, `serial_number`, `basket_numbers`) | `Invalid UUID` / `Invalid option...` / `Too small...` | reuse `validation.invalidSelection` + add `orders.invalidStatus`, `orders.invalidPaymentMethod`, `orders.serialInvalid`, `orders.basketInvalid` (see §5) | ar + fr |
| B2e | `src/lib/validators/store.ts:59-83` (public online order: `slug`, `customerName.max(120)`, `customerPhone.max(30)`, `fulfillment`, addresses, coordinates, `serviceId`, `quantity`) | `Too small: expected string to have >=1 characters`, `Invalid option: expected one of "pickup"\|"delivery"`, `Invalid UUID`, etc. | Localize each field with existing `store.public.order.*` keys where possible; add `store.public.order.invalidDelivery` and `store.public.order.quantityInvalid` (§5) | ar + fr |
| B3 | All `parsed.error.issues[0].message` returns: `src/actions/orders.ts:499,728`; `src/actions/customers.ts:125,171`; `src/actions/branch-account.ts:62,91`; `src/actions/branch-operations.ts` (already guarded to generic — safe); `src/actions/branches.ts:112,200`; `src/actions/order-counters.ts:47`; `src/actions/onboarding.ts:50`; `src/actions/store.ts:116`; `src/super-admin/actions/users.ts:197,293` | Any Zod default, as above | Add **one** shared helper (`src/lib/validators/user-message.ts`): `firstIssueMessage(dict, issues)` that (1) returns the issue message when it is already from a dict key, (2) otherwise maps `invalid_type` / `too_small` / `too_big` / `invalid_value` / `invalid_format` to localized `validation.*`, (3) logs the original issue server-side. Replace all 12 call sites. | ar + fr |
| B4 | `src/app/api/branch/orders/check-basket/route.ts:14-16, 41-48` | `Missing branchId or basketNumber`, raw `error.message` (PostgREST), `Internal server error` | Route is **dead** (no caller in repo; superseded by `checkBasketAvailabilityAction` in `src/actions/orders.ts:1383`). Preferred: delete it. If kept: **تعذّر التحقق من السلة، حاول مرة أخرى.** / **Impossible de vérifier le panier, réessayez.** and never return `error.message`. | ar + fr |
| B5 | `src/actions/reports.ts:355` | Maps a **database failure** to `dict.reports.notAuthorized` → "غير مصرح لك بهذا الإجراء" (misleading cause) | New `reports.genericError`: **تعذّر تحميل التقارير، حاول مرة أخرى.** | **Impossible de charger les rapports, réessayez.** | ar + fr |
| B6 | `src/actions/financial.ts:86` | Only one of `from`/`to` supplied → `dict.reports.notAuthorized` (misleading) | New `reports.rangeRequired`: **اختر تاريخ البداية وتاريخ النهاية معاً.** | **Choisissez une date de début et une date de fin ensemble.** | ar + fr |
| B7 | `src/lib/clerk/errors.ts:43` | Fallback returns raw Clerk `longMessage` / `String(error)` | Not rendered today (used only for detection in `isClerkPasswordPolicyError` / `isClerkEmailTakenError`). Keep, but document "never render directly"; if it ever reaches a UI, map to `dict.userManagement.genericError` / `dict.branchDetail.genericError` and log the original. | — | — |

---

### C. Dictionary wording improvements (quality, not leakage)

| # | File:Line | Old message | Proposed (ar) | Proposed (fr) | Languages |
|---|---|---|---|---|---|
| C1 | `src/lib/i18n/dictionaries.ts:807` / `:2351` | `فشل رفع الصورة` / `Échec du téléversement` — states failure but no next step | **تعذّر رفع الصورة. حاول مرة أخرى.** | **Impossible de téléverser l'image. Réessayez.** | ar + fr |
| C2 | `src/lib/i18n/dictionaries.ts:598` / `:2140` | `قيمة العداد غير صالحة` / `Valeur de compteur invalide` — vague | **أدخل رقماً صحيحاً للعداد.** | **Saisissez un nombre valide pour le compteur.** | ar + fr |
| C3 | `src/lib/i18n/dictionaries.ts:1190` (`orders.smsFailed`) | `فشل في إرسال رسالة التأكيد` — **unused key**, duplicates the better `smsSendFailed` | Delete the key **or** align it: **تعذّر إرسال رسالة التأكيد. تحقق من رقم الهاتف وحاول مرة أخرى.** | **Impossible d'envoyer le message de confirmation. Vérifiez le numéro de téléphone et réessayez.** | ar + fr |
| C4 | `src/lib/i18n/dictionaries.ts:2421` | `genericError` in `fr.branchDetail` is mis-indented (valid TS, cosmetic) | re-indent under `branchDetail` | — | — |

> Note: `branchDetail.uploadFailed` is used for two different failures (products and services image upload). The code cannot prove the cause, so the proposed message avoids claiming "file too large" / "wrong format".

---

### D. Missing error surfaces

| # | Location | Problem | Proposed |
|---|---|---|---|
| D1 | `src/app/**` (no `not-found.tsx`) | `notFound()` is called in `admin/branches/[branchId]/page.tsx:29,134`, `store/[slug]/page.tsx:57`, `store/[slug]/order/page.tsx:33`. Users get Next's default English 404 page in an Arabic/French app. | Add `src/app/not-found.tsx` (server component, `getDict()`): **الصفحة غير موجودة** — **قد يكون الرابط قديماً أو أن الصفحة حُذفت. ارجع إلى لوحة التحكم.** / **Page introuvable** — **Le lien est peut-être obsolète ou la page a été supprimée. Retournez au tableau de bord.** |
| D2 | `src/app/**` (no `error.tsx` / `global-error.tsx`) | Any unhandled runtime error shows Next's default English error page / white screen. | Add `src/app/error.tsx` (client component) and `src/app/global-error.tsx`: **حدث خطأ غير متوقع** — **تعذّر إكمال العملية. حاول مرة أخرى، وإذا استمرت المشكلة تواصل مع الدعم.** / **Une erreur inattendue s'est produite** — **L'opération n'a pas pu aboutir. Réessayez ; si le problème persiste, contactez le support.** Log the technical error with `console.error` only. |
| D3 | `src/lib/features-server.ts:142-144` | `requireFeature` redirects with `?error=feature_disabled&feature=…`, but **no page reads this flag**. The user is bounced to the dashboard with no explanation. | Read the flag in `admin/layout.tsx` / `branch/layout.tsx` (or dashboard board) and show a toast/banner using the existing `dict.features.upgradeHint` (**هذه الميزة غير مشمولة في خطتك الحالية وتتطلب ترقية.** / French equivalent). Alternatively show it on `/admin/upgrade`. |

> Other page-level error states were verified as already localized: `admin/products`, `admin/expenses`, `admin/employees`, `admin/services`, `admin/branches`, branch-detail sections all render `dict.*Error` via `SectionError`, and raw DB details are only `console.error`-ed server-side.

---

## 5. Proposed new dictionary keys (exact text)

Add to both `ar` and `fr`; keep the existing structural type (`Dict` derives from `ar`).

| Key | ar | fr |
|---|---|---|
| `validation.invalidSelection` | تعذّر التحقق من العنصر المحدد. أعد تحميل الصفحة وحاول مرة أخرى. | La sélection est invalide. Rechargez la page et réessayez. |
| `validation.invalidChoice` | اختر قيمة صحيحة من القائمة. | Choisissez une valeur valide dans la liste. |
| `validation.invalidInput` | تعذّر التحقق من البيانات المدخلة. راجع الحقول وحاول مرة أخرى. | Les données saisies sont invalides. Vérifiez les champs et réessayez. |
| `orders.customerPhoneInvalid` | أدخل رقم هاتف صحيحاً (10 أرقام على الأقل). | Saisissez un numéro de téléphone valide (au moins 10 chiffres). |
| `orders.invalidStatus` | اختر حالة طلب صحيحة. | Choisissez un statut de commande valide. |
| `orders.invalidPaymentMethod` | اختر طريقة دفع صحيحة. | Choisissez un mode de paiement valide. |
| `orders.serialInvalid` | أدخل رقماً تسلسلياً صحيحاً. | Saisissez un numéro de série valide. |
| `orders.basketInvalid` | أدخل رقم سلة صحيحاً (حرف واحد على الأقل). | Saisissez un numéro de panier valide (au moins un caractère). |
| `reports.genericError` | تعذّر تحميل التقارير، حاول مرة أخرى. | Impossible de charger les rapports, réessayez. |
| `reports.rangeRequired` | اختر تاريخ البداية وتاريخ النهاية معاً. | Choisissez une date de début et une date de fin ensemble. |
| `store.public.order.invalidDelivery` | اختر طريقة استلام صحيحة. | Choisissez un mode de réception valide. |
| `store.public.order.quantityInvalid` | أدخل كمية صحيحة. | Saisissez une quantité valide. |
| `system.notFoundTitle` | الصفحة غير موجودة | Page introuvable |
| `system.notFoundDescription` | قد يكون الرابط قديماً أو أن الصفحة حُذفت. ارجع إلى لوحة التحكم. | Le lien est peut-être obsolète ou la page a été supprimée. Retournez au tableau de bord. |
| `system.errorTitle` | حدث خطأ غير متوقع | Une erreur inattendue s'est produite |
| `system.errorDescription` | تعذّر إكمال العملية. حاول مرة أخرى، وإذا استمرت المشكلة تواصل مع الدعم. | L'opération n'a pas pu aboutir. Réessayez ; si le problème persiste, contactez le support. |

Reuse instead of adding when possible:
`branches.loginPasswordHint`, `branchDetail.amountRequired`, `branchDetail.adjustSuccess`, `branchDetail.productsError`, `branchDetail.uploadFailed`, `counters.invalidValue`, `orders.matriculeRequired*`, `validation.passwordMax`, `features.upgradeHint`.

---

## 6. Test and code coupling

| File:Line | Dependency | Action |
|---|---|---|
| `tests/actions/orders.create.test.ts:393` | `expect(result.error).toMatch(/at least 10 digits/i)` — asserts the hardcoded English B1 text | Update to `expect(result.error).toBe(dict.orders.customerPhoneInvalid)` (or a localized regex) **in the same change** as B1. |
| `tests/actions/orders.create.test.ts:378-382` | Comment claims Zod v4 ignores `.uuid("message")` and only asserts "some error" | **Verified wrong for zod 4.6.5**: `z.string().uuid("CUSTOM")` does return `CUSTOM`. After switching `orderSchema.branch_id` to `branchId(dict)`, assert `dict.catalog.branchRequired`. |
| `tests/helpers/*`, `tests/actions/orders.update.test.ts`, `orders.delete.test.ts` | Assert dict-based errors only | No change expected. |

No test currently asserts the other messages changed in §4, so the remaining edits are low-risk.

---

## 7. Skipped / intentionally unchanged

| Item | Why skipped |
|---|---|
| `console.error` / `console.log` everywhere (incl. `src/actions/store.ts:110,114,134,284`) | Agent rules: leave logs and developer-only messages unchanged. **Side note:** these `console.log(input)` / `console.log(order)` lines log customer name/phone in production; worth removing separately as a privacy fix, not a message fix. |
| Success toasts (except A2, which is hardcoded English) | Out of scope ("error messages"); A2 is reported because it is the same hardcoded block as A1. |
| SMS templates `orders.smsReadyMessage`, `warnMessageFr`, `warnMessageAr` | Customer SMS language appears to be a product decision (French template is used for both UI languages). Changing it would alter what customers receive. Needs product confirmation. |
| `switchLanguage: "FR"` (ar) / `"ع"` (fr) | Intentional language-switch labels. |
| Internal codes: `"unauthorized"` (`src/actions/admin-dashboard.ts:95`), `CASH_READ_FAILED` / `CASH_UPDATE_FAILED` / `CASH_CONFLICT` (`src/lib/cash.ts`), Supabase/Postgres codes | Never rendered — callers map them to dict messages (verified). |
| `initialError={error?.message}` in `src/app/admin/branches/page.tsx:46` | Raw DB message is passed as a prop, but `branches-board.tsx:246-249` renders only `dict.branches.genericError`. Safe today; tighten to a boolean later. |
| `sr-only` "Close" in `src/components/ui/dialog.tsx` / `sheet.tsx` | Accessibility labels, not error messages; untranslated in both languages. Worth a separate i18n pass. |
| Hardcoded Arabic `<Metadata title>` on `/login` and `/sign-up` | Not an error message; French users still get Arabic tab titles. Separate issue. |
| `src/lib/supabase/service.ts:19-21` config `throw` | Developer-only startup error; surfaces as the (currently missing) 500 page, which D2 fixes. |
| Pre-existing lint error `src/actions/reports.ts:124` | Unrelated `prefer-const`; not caused by messages. |
| Removing the unused `check-basket` API route | Requires owner approval; deleting a route is a behavior change. |
| Editing any file | Blocked by the 39 uncommitted files + untracked work; this run is audit-only. |

---

## 8. Suggested implementation order (when the tree is clean or you approve edits)

1. **Dictionary-only, zero-risk** — A4, A5, A6, A7, A8, C1, C2, C3, C4. No component or logic change.
2. **Component literals** — A1, A2, A3 (reuse existing keys; no new strings).
3. **Validators + shared mapper** — B1, B2 series, B3, plus the §5 keys. Then update the two test assertions (§6).
4. **Error surfaces** — D1, D2, D3; B5, B6 (correct misleading causes); B4 (delete or localize the dead route).
5. **Re-run** `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run lint`; confirm no new warnings.

**Expected footprint:** ~6 dictionary sections, 4 validators, 12 action call sites, 3 components, 2 new pages (`not-found.tsx`, `error.tsx`), 1 new helper, 1 test file, 1 dead route (optional delete).

---

## 9. Compliance notes (what already follows the rules)

- `login.invalidCredentials` is deliberately non-specific (**البريد الإلكتروني أو كلمة المرور غير صحيحة** / *Adresse e-mail ou mot de passe incorrect*) — does not reveal which field failed.
- `forgot.success` is non-revealing: *"إذا كان البريد الإلكتروني مسجلاً، ستتلقى رسالة…"*.
- Attendance, branches, users, plans, organizations, orders, customers, cash, and reports all map DB/Clerk failures to localized messages via `mapLoginError`, `mapInsertError`, `mapUserError`, `branchLoginError`, `mapUserError`, and per-action `dict.*` guards.
- `SectionError` renders only localized text; technical details are logged server-side (`section-error.tsx` comment + `page.tsx`).
- Placeholders (`{number}`, `{days}`, `{name}`, `{count}`, …) are preserved in every proposal above.
