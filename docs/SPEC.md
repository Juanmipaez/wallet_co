# wallet_co — Product & Technical Spec (v1)

> Name: **wallet_co** (renamed from "Plata" on 2026-11-18). Rename freely; nothing in the code should hard-code it except `src/config/app.ts`.
> Last updated: 2026-11-08. Owner: Juan Miguel Páez. Architecture decisions: `docs/adr/`.

## 1. Product in one paragraph

A mobile-first personal finance web app (installable PWA, iPhone first, works on desktop) where each user mirrors **all** their financial products — savings accounts, digital wallets, credit cards, loans, CDTs, investments, in any currency — and the app **simulates how each product behaves** (daily interest, card installments and statement interest, GMF) so the in-app balance matches the real bank balance. Budgeting uses a "plan & track" method that works with irregular income and heavy credit-card use. Adding an expense must take ~3 seconds. Multi-user with sign-in so friends can use it; each user's data is fully private.

**Not a bank. No money movement. No bank credentials stored. No bank sync in v1.**

## 2. Principles

1. **Fast capture beats features.** If quick-add is slow, nothing else matters.
2. **The ledger is the truth.** Balances are always derived from transactions. Engines *generate* transactions; they never mutate balances directly.
3. **Explainable money.** Every automatic transaction (interest, fee, installment) links to the rule that produced it, and the UI can show the math.
4. **Reconcile, don't sync.** The user types the real bank balance; the app shows the difference and posts an adjustment.
5. **Generic first, presets second.** Any institution, any currency, any product. Colombian presets (BBVA, Nu, Bancolombia, Nequi…) only pre-fill fields.

## 3. v1 scope

### 3.1 In scope

| Area | Feature |
|---|---|
| Auth | Supabase Auth: Google OAuth + email one-time code (6 digits, typed in the app; the email also has a fallback link). No passwords. See ADR 0005. Sign-ups are open to anyone: no invite code (#89, ADR 0013; the invite gate from #76 was removed). |
| Onboarding | **M1:** one welcome screen after the first sign-in: name and base currency (COP, USD, EUR; default COP); timezone detected from the browser (fallback America/Bogota). **M4:** language choice (once the whole UI is translated), first accounts from presets, default categories. *As built (#73):* the welcome step starts with a language picker (Español / English), defaulting to the browser's `Accept-Language` (any `es-*` → `es-CO`, any `en-*` → `en`, else `es-CO`). Picking one switches the whole screen at once, and it is saved to `profiles.locale` with the rest of the step. Settings › Idioma changes it later: one tap saves it (server action, zod-validated) and the whole app re-renders in the new language, still signed in. *As built (#74):* saving the welcome step goes on to an optional step, `/welcome/accounts` ("Agrega tus cuentas"): the presets (§5.2) are listed by institution with their products as checkboxes. A ticked product asks for today's balance ("cuánto tienes" / "cuánto debes" for cards), and a card also for its día de corte and día límite, because a card without them isn't set up (§5.3). "Crear cuentas" validates every account with the account form's rules and inserts them all in one statement, in COP, opened today, named after the institution (plus the type when it has several: "BBVA Tarjeta de crédito"). "Omitir por ahora" goes home. The user is already onboarded at that point, so leaving the step never blocks the app. Default categories were already seeded at sign-up (M1). |
| Accounts | All types (§5.2). Any currency. Archive (soft delete). Reorder. Optional institution preset for logo/color. *As built (#74):* the new-account form starts with "Empezar desde un banco": picking an institution (then one of its products, if it has several) fills in name, type, currency, color and engine settings, keeping the typed balance and date. Everything stays editable; "Ninguno" forgets the preset and keeps the fields. The account stores `preset_code` and the preset's color, which the color picker offers as an extra swatch. No preset has a logo yet (`logo_url` null), so accounts keep their type icon. |
| Transactions | Expense, income, transfer (same- and cross-currency), adjustment, engine-generated (interest, fee, installment interest). Edit, delete, duplicate. Notes. |
| Categories | User-defined, kind `income` or `expense`, two levels (parent → child). Icon + color. Seeded defaults. |
| Labels | Free-form, many per transaction. Filter and report by label. |
| Quick-add | Number pad first, category chips by frequency, default account = last used, ≤ 3 taps (§8.1). |
| Savings engine | Daily interest from the E.A. rate, posted daily, with configurable day count and rate history (§6.2). |
| Credit card engine | Statement day, due day, rate history, per-purchase installments, interest from purchase date to statement date, statement projection, "interest leak" alert (§6.3). |
| GMF (4×1000) | Per-account `gmf_exempt` flag; auto-generated fee on outflows from non-exempt COP accounts (§6.4). |
| Other types | Loan, CDT, investment, cash, other → **manual-balance** accounts in v1 (balance changes via transactions and reconcile only). |
| Reconcile | Enter real balance → show diff → post `adjustment` transaction. Last-reconciled date per account. |
| Multi-currency | Per-account currency, per-user base currency, daily FX rates, cross-currency transfers store both legs (§7). |
| Budget | "Plan & track" monthly budget (§9): assign received income, expected income items, category progress, safe-to-spend, card coverage check. |
| Dashboard | Net worth (base currency), accounts by group, budget summary, upcoming card due dates. |
| PWA | Manifest, icons, standalone display, dark mode, iOS safe areas. iOS splash screens (one startup image per device size) in M4. *As built (#80):* a portrait startup image for every iPhone screen size that runs iOS 26 (iPhone 11 / SE 2nd gen and newer), in light and dark, picked by `prefers-color-scheme` like the rest of the theme: the app background (`#ffffff` / `#0a0a0a`, same as `theme-color`) with the icon glyph centered. Generated from the app icon by `pnpm splash` (DEVELOPMENT.md › iOS splash screens). iOS copies the splash at install time, so a change shows only after re-adding the app to the Home Screen. |
| i18n | UI strings in `es-CO` (default) and `en`. Number/date formatting by locale. *As built (#72, ADR 0015):* every signed-in screen, the shell (header, tab bar, quick-add) and `<html lang>` follow `profiles.locale`, read per request inside `<Suspense>` (the shell's instant fallback has no text). Login is `es-CO` (no profile yet). The welcome step follows the browser's language or the one picked there (#73), and Settings › Idioma changes it later (Onboarding row above). Server-action and validation errors are catalog keys. Money, dates and sorting format by the profile locale; amounts are **typed** es-CO style in every locale (`1.234,56`, `25k`), and the number pad's decimal key is `,` (locale-aware input is a follow-up). System categories show in the user's language until renamed (§5.2). |
| Legal | Privacy policy + terms page (Ley 1581 de 2012). Account deletion that wipes all user data. *As built (#77):* `/privacy` and `/terms` (Spanish, binding) and `/privacy/en`, `/terms/en` (English translation), public to everyone (§10); linked from login ("Al continuar aceptas…", the consent Ley 1581 asks for before collecting data) and Settings. *As built (#78):* Settings › "Eliminar cuenta" deletes the user and all their data (§10, ADR 0014). |

### 3.2 Explicitly out of v1 (roadmap)

- **v2:** recurring/planned transactions; loan amortization engine; CDT engine; envelope rollover & savings goals; CSV/XLSX statement import with dedupe; Apple Pay Shortcut endpoint (`POST /api/quick-add` with personal token); natural-language quick-add (`25k almuerzo nequi`); push notifications (due dates, budget alerts); offline queue for quick-add; card late-payment (mora) interest; Sign in with Apple; savings monthly payout, per-day rounding and interest withholding (retención en la fuente); French-method card installments; lazy engine catch-up when an account is opened. *(The last three were cut from M2 on 2026-12-02: none of the owner's products need them yet.)*
- **v3:** bank-alert email parsing; shared groups & bill splitting; investments price feeds; MCP server / public API; bank sync via aggregator (Belvo) behind a provider interface; native app (Expo) reusing `src/lib/finance`.

## 4. Milestones

Each milestone ends with something usable and deployed, a GitHub milestone with its issues closed, and a release tag (see `docs/GIT_WORKFLOW.md` §5).

| # | Name | Done when | Release |
|---|---|---|---|
| M0 | Skeleton | Next.js + Supabase + auth + RLS + deploy to Vercel + PWA installable on iPhone. CI (GitHub Actions) runs lint, typecheck, test on every PR. | `v0.1.0` |
| M1 | Ledger | Welcome step (name, base currency), accounts, categories, labels, transactions, quick-add, transfers (incl. cross-currency), FX rates, balances, account list. | `v0.2.0` |
| M2 | Engines | `src/lib/finance` money/rate utils, savings engine, card engine + statement view, GMF, nightly posting job, reconcile. BBVA fixture test passes. | `v0.3.0` |
| M3 | Budget | Budget months, assignments, expected income, safe-to-spend, card coverage, dashboard. | `v0.4.0` |
| M4 | Polish & friends | Onboarding presets and language choice, i18n complete, interest-leak alert, privacy page, account deletion, Lighthouse PWA pass, iOS splash screens. | `v1.0.0` |

**Suggested M0 issues (one branch + PR each):**
1. `chore/m0-scaffold`: Next.js + TypeScript strict + Tailwind + ESLint + Vitest, pnpm scripts (`lint`, `typecheck`, `test`). `create-next-app` refuses a non-empty folder, so scaffold into a temporary directory and move the files in, keeping this repo's `README.md`, `.gitignore` (merge entries) and docs.
2. `ci/m0-github-actions`: workflow running `pnpm lint`, `pnpm typecheck`, `pnpm test` on pull requests to `main`.
3. `feat/m0-supabase`: Supabase CLI, local config, first migration (`profiles` + shared `updated_at` trigger + RLS), typed clients.
4. `feat/m0-auth`: Google + email-code sign-in, protected `(app)` routes, sign-out.
5. `feat/m0-pwa`: manifest, icons, iOS meta tags, safe areas, dark mode shell with bottom tab bar.
6. `chore/m0-deploy`: Vercel project, environment variables, preview deploys per PR.

## 5. Data model

All tables have `id uuid pk default gen_random_uuid()`, `user_id uuid not null references auth.users on delete cascade`, `created_at`, `updated_at`. **RLS on every table:** `user_id = auth.uid()` for select/insert/update/delete. Exception: `fx_rates` and `institution_presets` are global read-only.

### 5.1 Money representation

- Amounts are `bigint` **minor units** of the row's currency (ISO 4217 exponent: COP = 2, USD = 2, JPY = 0). `1.234.567,89 COP` → `123456789`.
- Every amount column has a sibling `currency char(3)` or inherits it from its account.
- Rates are `numeric(12,8)` as decimal fractions (`0.0935` = 9.35 % E.A.). Never floats in TS — use `decimal.js`.
- Sign convention: in `transactions.amount_minor`, **positive = money into the account, negative = out**. Credit card balances are therefore negative when you owe money.

### 5.2 Tables

```sql
profiles            (user_id pk, display_name, base_currency char(3), locale, timezone, invite_code_used)
-- invite_code_used: the code a user redeemed while the invite gate was live
--   (#76, 2026-12-30, removed in #89). Null for everyone else; nothing sets it now.

invite_codes        (code text pk, max_uses int default 1, uses int, expires_at timestamptz null, created_at)
-- Unused since #89 (ADR 0013): sign-ups are open. Left from the invite gate
--   (#76, ADR 0012): RLS on, no policies, no grants. redeem_invite_code(code)
--   still exists but just returns 'ok', since no user carries the
--   invite_required flag any more. A follow-up drops both.

accounts            (name, type account_type, currency char(3), institution text null,
                     preset_code text null, color, icon, sort_order int, archived_at,
                     opening_balance_minor bigint, opening_date date,
                     gmf_exempt bool default true,
                     last_reconciled_at timestamptz null,
                     engine_settings jsonb not null default '{}')   -- validated by zod per type (§5.3)
-- engine_settings (#35): written by the user through the account form (zod in
--   the server action); the database only checks it's a JSON object. Accounts
--   from before M2 hold '{}', which reads as "interest off" / "card not set up".
-- account_type: cash | savings | checking | wallet | credit_card | loan | cdt | investment | other

account_rates       (account_id, rate_ea numeric(12,8), effective_from date)  -- rate history
                     unique (account_id, effective_from)
-- As built (#35): rate_ea between 0 and 1 (0–100 % E.A.); a guard trigger checks
--   the account is the user's. A rate change is a new row; saving a rate on a
--   date that already has one replaces it (upsert). Rows go with their account.
--   Managed on the account's page: shown for cards, and for savings, checking
--   and wallets once interest is on.

categories          (name, kind ('income'|'expense'), parent_id null, icon, color,
                     is_fixed bool default false,   -- fixed vs flexible (safe-to-spend)
                     is_system bool default false,  -- created by the app, can't be deleted/archived
                     system_key text null,          -- how engines find system rows (never by name)
                     archived_at)
                     unique (user_id, system_key)
                     unique (user_id, kind, parent_id, lower(name)) nulls not distinct
-- Two levels max; a child has its parent's kind; system categories are top-level
-- and can't have children. Deleting a parent deletes its children.
-- system_key: interest_fees, adjustments_out, other_expense (expense);
--             savings_interest, adjustments_in, other_income (income).
-- "Otros gastos"/"Otros ingresos" are system rows so they always exist as the
-- fallback category (e.g. for transactions whose category is deleted).
-- Names are user data, seeded in es-CO. A system row whose name is still its
-- default (in any catalog: "Otros gastos" or "Other expenses") shows in the
-- user's locale (`categories.systemNames`); once renamed it shows as stored
-- (#72, ADR 0015). Seeded user categories (Mercado, Transporte…) stay as stored.

labels              (name, color)  unique (user_id, lower(name))
-- Name stored trimmed, 1–30 characters. color null = not chosen yet (labels
--   created inline from a transaction); the app shows a neutral dot.
-- Deleting a label removes it from its transactions; they stay.

transactions        (account_id, date date,               -- local date in user timezone
                     amount_minor bigint, kind tx_kind,
                     category_id null, note text null, merchant text null,
                     transfer_group_id uuid null,         -- links both legs of a transfer
                     fx_rate numeric(20,10) null,         -- for cross-currency legs
                     source ('user'|'engine'|'reconcile'),
                     engine_key text null,                -- idempotency for engine rows
                     parent_tx_id uuid null)              -- e.g. GMF fee → its outflow
                     unique (account_id, engine_key)      -- nulls distinct: only engine rows clash
-- tx_kind: expense | income | transfer | adjustment | interest | fee | installment_interest
-- amount_minor <> 0. Sign by kind: expense, fee, installment_interest < 0;
--   income, interest > 0; transfer and adjustment either way.
--   (A refund is not a positive expense in v1: record it as income.)
-- The account and category must belong to the same user; the category's kind
--   matches the money's direction (income if amount > 0, else expense).
-- Users create expense/income/transfer/adjustment; interest, fee and
--   installment_interest come only from the engine job. Engine rows
--   (source = 'engine') can't be edited or deleted by users.
-- Reconcile (#41, ADR 0011): reconcile_account(account, balance) posts
--   balance − (opening + sum of transactions) as one `adjustment` with
--   source = 'reconcile', dated today in the profile timezone, in "Ajustes"
--   (adjustments_in if > 0, adjustments_out if < 0), and sets the account's
--   last_reconciled_at. A difference of 0 posts nothing and only sets the date.
--   The balance compared is the one the app shows (every transaction, future-
--   dated included). Reconcile rows can be deleted (undo) but not edited: only
--   source = 'user' rows can be updated.
-- Transfer (#21): two `transfer` rows sharing transfer_group_id, one < 0 out of
--   the "from" account and one > 0 into the "to" account. Same user, two
--   different accounts, same date, no category (a transfer is neither expense
--   nor income, so it never counts in totals).
--   Same currency: the legs cancel out and fx_rate is null on both.
--   Cross-currency (#23, §7): each leg has its own amount in its own account's
--   currency and both store the same fx_rate (> 0); fx_rate is set on
--   nothing else.
--   Both legs are written together by create_transfer(from, to, amount_out,
--   amount_in, fx_rate, date, note) / update_transfer(group, …same…) and
--   deleted together by transfer_group_id; a deferred pair check rejects
--   anything else (ADR 0007). transfer_counterpart(tx) returns the other leg
--   (for "Nequi → BBVA", and its amount when editing).
-- Deleting a category moves its transactions to "Otros gastos"/"Otros ingresos".
-- An account with transactions can't change currency; a category with
--   transactions can't change kind.

account_balances    VIEW (account_id, balance_minor text)   -- security_invoker
                     = opening_balance_minor + sum(transactions.amount_minor)
                     -- text so the bigint sum never passes through a float

category_usage      VIEW (category_id, use_count int, last_account_id)  -- security_invoker
                     -- use_count: transactions in the last 90 days (quick-add chip order)
                     -- last_account_id: account of the latest transaction (date, created_at)
                     -- Both ignore engine rows (#36): fees aren't the user's choices.

transaction_labels  (transaction_id, label_id)  pk(transaction_id, label_id)
                     -- plus user_id (RLS) and created_at; no id/updated_at:
                     -- a link is only added or removed, never changed.
-- Labels (#22): expense and income only; transfers and engine rows can't be
--   labelled (a guard trigger checks that, and that the transaction and the
--   label are the user's). At most 10 per transaction.
-- set_transaction_labels(tx, names[]) makes `names` the transaction's labels in
--   one DB transaction, matching names ignoring case and creating the missing
--   ones (that's "new label" from the form). The app calls it right after
--   saving the transaction: two requests, since lost labels never change a
--   balance. If it fails on create the app deletes the new row so the user
--   retries; on edit the form stays open and saving again is safe.

card_purchases      (transaction_id pk, installments int,           -- 1..48
                     rate_ea_at_purchase numeric(12,8),
                     is_international bool default false,
                     leak_dismissed_at timestamptz)                -- #75: interest-leak alert dismissed; null = not
-- As built (#38): 1:1 with its transaction (transaction_id is the pk, no id;
--   plus user_id for RLS), deleted with it. Only for an expense on a
--   credit_card account (guard trigger). A card expense without a row (recorded
--   before #38) counts as 1 installment.
-- rate_ea_at_purchase = rate_ea_on(account, date): the card's latest
--   account_rates row on or before the purchase date, null if it has none.
--   Written only by the database, and looked up again whenever the purchase's
--   date or card changes or the card's rate history changes (a rate added,
--   fixed or deleted), so it's always the rate in effect on that date.
-- When the transaction stops being a card expense (other account or kind) or
--   the account stops being a card, the row is deleted.
-- The app writes a card expense and its row together with
--   create_card_purchase(account, date, amount, category, installments,
--   is_international, note) / update_card_purchase(tx, …same…) (ADR 0007).
--   update_card_purchase also adds a row to an expense that had none.

expected_income     (date date, amount_minor bigint, currency, account_id null,
                     category_id null, note, status ('expected'|'received'|'cancelled'),
                     received_tx_id null)
-- As built (#54): amount_minor > 0 in `currency`; with an account, the
--   currency is the account's. The category, if any, is an income one. A new
--   item is `expected`; status = 'received' exactly when received_tx_id is set,
--   to one of the user's `income` transactions (one item per transaction).
--   Cancelled items can be restored. Deleting the account or category keeps
--   the item without it; deleting the income transaction makes the item
--   expected again.
-- receive_expected_income(item, account, date, amount, category, note) is
--   "Mark received": it creates the income transaction (the amount that
--   arrived, in the account's currency) and links the item, in one
--   transaction (ADR 0007). Only `expected` items can be received or edited.

budget_months       (month char(7) 'YYYY-MM')  unique (user_id, month)
budget_assignments  (budget_month_id, category_id, amount_minor bigint)  -- base currency
                     unique (budget_month_id, category_id)
-- #52: a month row exists once the user assigns money in it; the earliest one
--   is where the budget starts. Only expense categories (guard trigger); a
--   parent and its children can each have an amount. amount_minor > 0: no row
--   means 0. Deleting a category, or changing it to income, removes its
--   assignments (the money goes back to To assign).
-- set_budget_assignment(month, category_id, amount_minor) creates the month
--   row if needed and inserts, updates or (0) deletes, in one transaction.
-- account_balances_on(date): each account opened by that day, with its
--   balance at the end of it (opening + transactions dated up to it).

fx_rates            (date date, quote char(3), rate_per_usd numeric(20,10),  -- global
                     source ('trm'|'ecb'), created_at, updated_at)
                     pk (date, quote)
-- Units of `quote` per 1 USD on that day (ADR 0008). USD is always 1 and isn't
--   stored. No id/user_id: one global row per day and currency. Signed-in users
--   read; only the cron route writes (secret key).
-- fx_rates_on(date) returns each quote's latest rate on or before the date,
--   with that rate's own date (older = no rate that day), as text.

institution_presets (code pk, name, country, color, logo_url, defaults jsonb)  -- global
-- As built (#74): plus sort_order, created_at, updated_at. No id/user_id: one
--   global row per institution. Signed-in users read; nobody writes from the
--   app. The rows are seeded by the migration (production needs them), so a
--   preset changes only through a new migration. Seeded: bancolombia, nu, bbva,
--   nequi, davivienda (country CO → accounts in COP), logo_url null.
-- defaults = { "products": [{ "type": account_type, "engine_settings": {…} }] },
--   one product per type, parsed by zod in src/lib/presets/schemas.ts against
--   §5.3; an invalid row is not offered. Presets never carry interest rates
--   (they change too often; the user adds them in account_rates) nor
--   per-customer card fields (statement/due days, credit limit, last 4).
-- accounts.preset_code references institution_presets(code), on delete set null.
```

### 5.3 `engine_settings` per account type (zod-validated)

```ts
savings | checking | wallet: {
  interest_enabled: boolean       // default false
  day_count: 365 | 360            // default 365
}

credit_card: {
  statement_day: number           // día de corte, 1..31, e.g. 30 (clamp to month end)
  due_day: number                 // fecha límite, 1..31, e.g. 15 (next month)
  credit_limit_minor?: string     // minor units as a string, never a JSON number
  default_installments: number    // 1..48, default 1; BBVA default seen: 12
  default_installments_international?: number  // 1..48; BBVA: 36
  interest_day_count: 365 | 360   // default 365
  interest_count_inclusive: boolean // default true (see §6.3 fixture)
  card_last4?: string             // display only, exactly 4 digits
}

cash | loan | cdt | investment | other: {}
```

- Schemas and parsers: `src/lib/finance/engine-settings.ts`. Unknown keys are dropped; invalid interest settings read as the defaults (interest off) and invalid card settings as "not set up", so the engines never post from bad JSON.
- A card needs only the two days; the account form requires them. Changing an account's type saves the new type's settings (the old ones are dropped).
- Money and rates in this JSON are strings, never numbers (§5.1).
- A preset's product (§5.2, #74) may set: for savings, checking and wallets, both fields; for cards, only `default_installments`, `default_installments_international`, `interest_day_count` and `interest_count_inclusive`. Anything else is dropped. Seeded values: Nu savings `interest_enabled: true` (§6.2, cajitas pay daily interest), BBVA card 12 / 36 installments (above); everything else is the defaults.

## 6. Finance engine (`src/lib/finance`)

Pure TypeScript. **No imports from Next, React, Supabase, or `Date.now()`.** Inputs in, transactions-to-post out. Fully unit-tested.

### 6.1 Rate conversions

Effective annual (E.A.) to periodic:

$$i_d = (1 + \text{EA})^{1/B} - 1 \qquad i_m = (1 + \text{EA})^{1/12} - 1$$

where $B$ is the account's day count (365 or 360). Colombian statements also quote **M.V.** (mensual vencida), the monthly nominal rate: $\text{EA} = (1 + i_{MV})^{12} - 1$. Provide `eaToDaily`, `eaToMonthly`, `mvToEa`, `eaToMv` (`src/lib/finance/rates.ts`). Since M.V. is the monthly periodic rate, `eaToMv` = `eaToMonthly` (BBVA: 29,21 % E.A. = 2,16 % M.V.).

As built (#35): the user types a rate as E.A. or M.V. (`9,35` or `9.35`, up to 6 decimals); it's stored as E.A. with 8 decimals, so an M.V. rate is converted and rounded half-up. Above 100 % E.A. is rejected as a typo. The account page shows the current rate in both bases.

### 6.2 Savings interest

For each local day $t$ with end-of-day balance $S_t > 0$ and rate $\text{EA}_t$ in effect that day (from `account_rates`):

$$I_t = S_t \cdot i_d(\text{EA}_t)$$

- Post an `interest` transaction each day; the next day's balance includes it (daily compounding). This is how Nu cajitas pay.
- Rounding: half-up to the currency's minor unit. Keep the unrounded remainder per account so drift doesn't accumulate (`engine_key = interest:YYYY-MM-DD`).

**Example (test fixture):** 2.000.000 COP at 9,35 % E.A., B = 365 → $i_d \approx 0.00024492$ → ≈ **489,83 COP/day**.

As built (#37, ADR 0010):
- `dailySavingsInterest` in `src/lib/finance/savings.ts`; the nightly job (§6.5) is the only poster. Accounts: savings, checking and wallets, not archived, with `interest_enabled`.
- First interest day = the later of `opening_date` and the first rate's `effective_from`. A day earns interest on its closing balance (the day's own transactions count; its own interest doesn't) and the posting is dated that day, so it counts from the next day on.
- Rounding: half-up to the minor unit of `balance × i_d + carry`; the carry is only that rounding remainder (always < ½ minor unit), recomputed by replaying from the first interest day (no stored state). Already-posted days count with their posted amount but carry only their own rounding remainder, so a backdated transaction changes future days and never posts a lump of back-interest.
- Nothing is posted on a day with a balance ≤ 0, a 0 % rate, or an amount that rounds to 0 (the carry keeps it).
- Rows: kind `interest`, system category `savings_interest`, `source = 'engine'`, `engine_key = interest:<day>`. Never updated or deleted: a change to a posted day doesn't repost it; reconcile fixes the balance. Turning interest off stops new postings; past ones stay.
- Fixtures (`savings.test.ts`): 48.983 minor units on day 1 (489,83 COP); then 48.996 and 49.007 (compounding + carry); a 10-day gap → 10 postings; rate change 9,35 % → 8,25 % on day 16 → 49.151 then 43.602.

### 6.3 Credit card

Cycle: purchases dated in $(\text{prev\_statement}, \text{statement}]$ belong to that statement. Due date = `due_day` of the following month.

**Per purchase** with $n$ installments, amount $P$, rate $\text{EA}_p$ at purchase date:

- $n = 1$: no interest if the statement is paid in full by the due date.
- $n > 1$: interest accrues daily from purchase date to statement date, **even before the first installment is billed** (installment shows as `00 DE n`):

$$I_{\text{cycle}} = \sum_p P_p \cdot i_d(\text{EA}_p) \cdot d_p, \qquad d_p = (\text{statement} - \text{purchase}) + [\text{inclusive}]$$

- From the next cycle, installment $k$ is billed. v1 bills **fixed principal**: principal $P/n$ plus interest on the remaining principal for the cycle's days. **Unverified for BBVA**: add a fixture once a statement with `01 DE 12` lines exists. If a bank turns out to use the French method ($C = P\dfrac{i_m}{1-(1+i_m)^{-n}}$), it comes back as a setting (roadmap, §3.2).

**Statement projection:**
- `pago_total` = all outstanding principal + cycle interest + fees.
- `pago_minimo` = installments due this cycle + cycle interest + fees + 1-installment charges.
- Card payments are `transfer` transactions from a cash account into the card (not expenses).
- Interest posts as `installment_interest` on the statement date, category = system "Interest & fees", `engine_key = card_interest:YYYY-MM`.

**Fixture — real BBVA Visa statement (corte 30-09-2026, tasa 29,21 % E.A.):** purchases (day of Sept, COP): 4:110000, 5:13750, 5:7450, 9:24640, 9:40850, 12:12100, 12:3915, 13:79500, 13:85000, 13:6698, 19:4904, 20:7917, 21:54915, 22:53604, 24:32000, 27:7980, 27:4990 — all at 12 installments — plus one 4.800 insurance charge at 1 installment, 0 %.
- Facturación = **555.013** ✓
- Bank interest = **6.892**. Model (B = 365, inclusive, simple daily) = **6.883,92**. Other variants: exclusive 6.497; B = 360 inclusive 6.979; compounded inclusive 6.931.
- Test: model result within **±0,5 %** of 6.892. Pago total = 561.905; pago mínimo = 11.692 (= 4.800 + 6.892).

As built (#39):
- `src/lib/finance/statement.ts`: `cycleOf`, `installmentNumber`, `installmentPrincipal`, `cycleInterest`, `statementProjection`, `cardInterestPostings`. Dates are local `YYYY-MM-DD`; a statement day past the month's end is its last day (corte 30 → 28-02), and the next cycle starts there. The due date is `due_day` of the following month, capped the same way.
- A purchase stays one expense for its full amount on its date, so the balance already owes it all; billing an installment changes nothing. The engine posts only the cycle interest.
- Interest is simple daily interest per purchase, $P \cdot i_d \cdot d$, summed and rounded half-up **once per statement** (no carry needed). Each purchase uses its `rate_ea_at_purchase` for every installment; no rate (null), 0 % or 1 installment → no interest.
  - First cycle (`00 DE n`): $d$ = statement − purchase, + 1 if `interest_count_inclusive`.
  - Installment $k \ge 1$: on the principal not yet billed, $P - \text{round}((k-1)P/n)$, for the whole cycle: $d$ = statement − previous statement (the inclusive flag doesn't apply). Installments are rounded so the $n$ add up to $P$ exactly. Nothing after installment $n$.
- Projection (amounts > 0): facturación = purchases dated in the cycle; `pago_total` = principal still owed (this cycle's purchases + the unbilled part of older installment purchases) + interest; `pago_minimo` = installments billed + this cycle's 1-installment purchases + interest. Fees are 0 in v1 (insurance-type charges are 1-installment purchases).
- v1 assumes every earlier statement was paid as billed: no interest on an unpaid balance, no late interest (mora), none on the opening balance. Statements before the card's `opening_date` post nothing.
- BBVA fixture (`statement.test.ts`): model interest **6.883,92** (−0,12 % vs 6.892); facturación 555.013 ✓. With the bank's interest the formulas give pago total 561.905 ✓ and pago mínimo 11.692 ✓; with the model's, 561.896,92 and 11.683,92.

**Interest-leak alert:** if a card purchase has $n > 1$ and the user's history shows they pay `pago_total` every cycle, show "This purchase on n installments will cost ≈ $X in interest. Switch it to 1 installment in your bank app." (BBVA: app → card → *Cambio de plazo de una compra puntual*.)

As built (#75), in `src/lib/finance/leak.ts` and `purchaseLifetimeInterest` in `statement.ts`:
- **Pays in full** (`paysInFull`): checks the last **3** statements whose due date has passed (a statement is due through the end of its due date), leaving out those dated before the card's `opening_date`. On each, the card's debt at the statement date (−balance, so the opening balance, refunds and posted interest count) less everything that came into the card from the day after the statement through the due date must leave at most **1 %** of the debt. That's leeway for the app's interest being a little off the bank's. Paying before the statement date counts, since it lowers the balance. Whatever is left unpaid stays in the balance, so it counts against the next statement too. A statement that owed nothing is paid. A card with no statement due yet counts as paying in full: a new card is when the alert helps most.
- **Which purchases** (`leakAlerts`): $n > 1$, a rate above 0, not dismissed, and still in time to switch: from the purchase through the due date of the first statement it's on (`00 DE n`). Newest first. None if the user doesn't pay in full.
- **Interest shown** (`purchaseLifetimeInterest`): the purchase's line on every statement from `00 DE n` through `n DE n`, with the same formula as `cycleInterest`, summed unrounded and rounded once. It's an estimate (≈), since the bank rounds each statement as a whole. Example: 110.000 COP on 2026-09-04 at 12 installments, 29,21 % E.A. (statement on the 30th) ≈ **17.312,41**, of which 2.085,99 is on the first statement. Computed separately in Python with the same rules.
- **Dismissing** sets `card_purchases.leak_dismissed_at` (null = not dismissed), so it holds on every device. Changing the purchase to 1 installment in the app also removes the alert.
- The bank's how-to comes from the card's preset (`accounts.preset_code`, #74), as an i18n string per preset code. Only BBVA has one so far. A card without a preset shows no hint.

### 6.4 GMF (4×1000)

For any outflow (expense, outgoing transfer leg) from an account with `currency = 'COP'` and `gmf_exempt = false`, post a linked `fee` of $-\lceil 0.004 \cdot |A| \rceil$ minor units, `parent_tx_id` = outflow, `engine_key = gmf:<tx_id>`. Deleting/editing the outflow updates or deletes the fee. v1 ignores the exempt-account monthly threshold; note it in the UI.

As built (#36, ADR 0009):
- The trigger `transactions_gmf` writes the fee in the same database transaction as the outflow, so the balance is right at once: a 100.000 COP expense lowers it by 100.400. The rule is mirrored in `src/lib/finance/gmf.ts` (`gmfFee`, `appliesGmf`) with the same fixtures.
- Fee: same account and date as the outflow, system category `interest_fees`. Rounding up to the centavo is **unverified** (banks may round to whole pesos): change both places, with a statement as evidence, if a real one disagrees.
- Applies to `expense` rows and the outgoing leg of a transfer (including the COP leg of a cross-currency one). Never to income, adjustments or engine rows.
- Only COP savings, checking and wallets can be non-exempt (a check constraint); the account form offers "Esta cuenta cobra el 4×1000" only for them and saves every other account as exempt.
- Recomputed only when the outflow's amount, account, kind or date changes, using the account's flag at that moment: changing `gmf_exempt` applies from then on (existing fees stay, no backfill), and editing just the note of an old outflow never adds a fee.
- Deleting the outflow deletes the fee (`parent_tx_id … on delete cascade`); users can't edit or delete a fee directly.
- Lists show the fee under its outflow ("4×1000 −$ 400"), through the `gmf_fee` computed relationship; rows with a `parent_tx_id` aren't listed on their own.

### 6.5 Posting job

- `GET /api/cron/engines` (protected by `CRON_SECRET`), scheduled daily at 00:10 America/Bogota (05:10 UTC) via Vercel Cron, which only sends GET.
- For each account with an engine: compute all missing periods since the last engine row up to yesterday (catch-up), upsert by `engine_key`. **Idempotent** — running twice changes nothing.

As built (#37, ADR 0010): `runEngines` in `src/lib/engines/run.ts`, with the database access injected (`src/app/api/cron/engines/db.ts`). "Yesterday" is each owner's, from `profiles.timezone`. Rows are inserted with `on conflict (account_id, engine_key) do nothing`. The job reads each account's money per day through `account_daily_flows` (service_role only), paged by 1.000. One failing account doesn't stop the rest; the route answers 502 with the failed account ids so the run shows as failed in Vercel. service_role has select on accounts, account_rates, categories, profiles and transactions and insert on transactions, never update or delete.

Cards (#39): every unarchived `credit_card` with valid settings gets one `installment_interest` row per statement dated up to yesterday (amount < 0, dated on the statement, system category `interest_fees`, `engine_key = card_interest:YYYY-MM`), from the first statement holding a purchase with $n > 1$. Statements already posted are skipped and never recomputed: a backdated purchase doesn't change a posted statement; reconcile fixes the balance. service_role also has select on `card_purchases`.

## 7. Multi-currency

- `fx_rates` stores **quote per USD** per day; any pair converts via USD cross: $\text{rate}_{A\to B} = r_B / r_A$.
- Sources (ADR 0008): **COP** from the official **TRM** (datos.gov.co dataset `32sa-8pi3`), one row per day of each TRM's validity range, so weekends and holidays have their official rate. **Other currencies** from the **ECB** reference rates via Frankfurter v2 (`providers=ECB`, never the blended rate). Both free, no key.
- Daily fetch: `GET /api/cron/fx` (Vercel Cron, `CRON_SECRET`), 05:10 UTC = 00:10 Bogotá, separate from the engines job (§6.5). Catches up from the last stored day per source (from 2026-01-01 on the first run) and upserts by `(date, quote)`: idempotent.
- Missing day → use the last known rate. A rate more than **4 days** old is flagged as stale in the UI.
- Cross-currency transfer = two `transfer` rows sharing `transfer_group_id`; each stores its own `amount_minor` in its account's currency and the implied `fx_rate`. Never derive one leg from the other after the fact.
  - `fx_rate` = units of the **"to" currency per 1 unit of the "from" currency**, in major units, from the two typed amounts, rounded half-up to the column's 10 decimals (`impliedRate`). Both legs store the same value. Amounts whose rate rounds to 0 or reaches 10¹⁰ are rejected as a typo. Example: 1.000.000 COP → US$ 278,39 stores 0.0002783900.
  - The form asks for the amount sent (in the "from" currency) and the amount **received** (in the "to" currency). Received is pre-filled by converting at today's stored rate and can be overwritten with what the bank actually credited; with no rate for either currency it starts empty and is required. Quick-add shows the field inline, pre-filled, so a transfer still saves without an extra tap (§8.1).
  - The UI quotes the rate the way people read it: 1 unit of the stronger currency, ≥ 1 ("1 USD = 3.921,50 COP"), computed from the amounts (`quotedRate`), 2 decimals from 10 up, else 4.
- Reports and budget convert to base currency **at the transaction date's rate**. Net worth converts at **today's** rate.

## 8. UX

### 8.1 Quick-add (the most important screen)

1. Floating "+" button on every screen (bottom-right, thumb zone) → sheet opens **directly on a calculator-style number pad**. Supports `+ − × ÷` and `k`/`m` suffixes (`25k` = 25.000).
2. Type toggle at top: Expense (default) / Income / Transfer.
3. Category chips below the amount, sorted by usage frequency, top 8 visible + "more".
4. Account chip pre-filled with last-used account for that category; tap to change.
5. Date defaults to today; note, labels and installments (cards only, default from account) are one tap away in an expander.
6. Save → haptic-like animation, sheet closes, toast with **Undo**.

Target: amount + category + save = **3 taps** for the common case.

**As built (#20):**
- Pad: `7 8 9 ÷ / 4 5 6 × / 1 2 3 − / , 0 ⌫ + / 000 k m ✓`. Holding ⌫ clears. `×`/`÷` bind tighter than `+`/`−`; the math is exact (decimal.js) and rounds half-up to the currency's minor unit once, at the end (`src/lib/finance/calc.ts`). A result ≤ 0, a division by zero or a half-typed expression can't be saved. The full transaction form accepts the same expressions.
- Chips: "usage" = transactions in the last 90 days (`category_usage` view). Ties and unused categories go alphabetically, system categories last. A category picked from "more" takes the last chip's place.
- Account: last used with the chosen category → last used at all → first active account; a manual pick wins.
- Labels joined with #22 (below); installments with #38 (below).
- Undo toast stays 5 s; Undo deletes the transaction. The sheet and toast don't slide with `prefers-reduced-motion`.
- The sheet loads its data when opened (never in the layout), so it never slows a page down.

**As built (#21, transfers):**
- The toggle is Gasto / Ingreso / Transferencia; Gasto stays the default.
- In Transferencia the category chips become "To" account chips: the other active accounts in the "from" account's currency, in display order. The account chip reads "Desde …" and keeps the same default (last used → first active).
- Transfer + amount + "to" chip + save = 4 taps (one more than an expense, for the toggle).
- "Last used account" counts a transfer's "from" account, not the one it went to.
- Undo deletes both legs. Activity shows both legs ("Nequi → BBVA", amount in a neutral colour); tapping either opens the whole transfer. An existing transfer can't switch to expense/income (delete and record again).

**As built (#22, labels):**
- The expander (calendar button, "Fecha, nota y etiquetas") holds date, note and labels; the button is outlined when any of them is set. Labels don't add a tap to the common flow.
- Label picker (quick-add and the full form, not for transfers): tap a label to toggle it, or type a name and "Agregar". Typing an existing name (any case) picks that label; a new name becomes a label when the transaction is saved. Undo removes the transaction, not labels it created.
- Activity: labels show as small pills after the note and account. A chip row above the list (only when the user has labels) filters by one label: `/activity?label=<id>`, "Todos" clears it. Editing from a filtered list returns to it.
- Settings › Etiquetas: labels sorted by name with their use count; rename, recolor (category swatches) and delete (warns how many transactions lose it).

**As built (#38, installments):**
- For an expense on a credit card only. The expander button reads "Fecha, nota, etiquetas y cuotas" and the installments come first in it: a 1–48 select and a "Compra internacional" checkbox. The full form shows the same fields under the category.
- The installments start at the card's `default_installments`, or `default_installments_international` when "international" is checked (1 for a card that isn't set up), so the 3-tap flow saves the default with no extra tap. A pick stays while the account stays the same; another account or toggling "international" goes back to the default. The expander button is outlined when the user picked or checked "international".
- Editing opens with what was saved; a card expense recorded before #38 opens at 1.
- Activity shows "12 cuotas" in the row's subtitle when there's more than one installment.

### 8.2 Look & feel

- Mobile-first at 375 px width; desktop uses a two-column layout (list + detail).
- Bottom tab bar on mobile: Home · Accounts · Budget · Activity. Settings in the header.
- Dark mode by default following the system. Large, legible numbers. Money in tabular figures.
- Motion: subtle (sheet slides, number ticks), respect `prefers-reduced-motion`.
- Amounts formatted by locale: `es-CO` → `$ 1.234.567`, `en` → `COP 1,234,567` (hide cents for COP unless non-zero).

### 8.3 Key screens

- **Home:** net worth, "safe to spend today", budget bar, next card due ("BBVA · 15 nov · $561.905 · covered ✅"), last 5 transactions.
  - *As built (#57):* under the greeting, top to bottom:
    - **"Patrimonio neto"**: the same box as Accounts' total (active accounts at today's rate, §7), with the converted, stale (> 4 days) and missing-rate notes.
    - **"Disponible para gastar hoy"**: the Budget screen's card (§9).
    - **"Presupuesto de este mes"**: "Gastado $X de $Y" (everything spent in any expense category vs. everything assigned this month), a bar and "Quedan $Z" or, in red, "Te pasaste $Z". With nothing assigned or spent it invites to plan. Taps through to Budget.
    - **"Tienes $X sin asignar"** (#62): this month's To assign (§9, the same number as Budget's "Por asignar", not a second calculation), as a link to Budget. Hidden when To assign ≤ 0: the budget bar and Budget's red card already cover overspending.
    - **"Próximo pago de tarjeta"**: the first card by due date from the coverage check (§9), as on Budget; "Ver todas" goes to Budget when more cards owe something. Hidden when no card owes anything.
    - **"Cuotas por terminar"** (#64): purchases on active, set-up cards with $n > 1$ installments that have already started and have 1 or 2 left to bill (`INSTALLMENTS_ENDING_SOON_LEFT`), as of each card's last closed statement, like the card's "Compras a cuotas" (`purchaseProgress`, no new math). Each row shows the purchase (note, else category), the card, the bank's format ("11 DE 12") and the principal not yet billed ("Faltan $X"), and opens the card's page. Fewest left first, then by card name, then oldest purchase. Hidden when there are none. Decided 2026-12-09 (#64): a purchase still at `00 DE n` isn't listed even when $n = 2$: it hasn't started, so nothing is ending.
    - **"Ingresos por llegar"** (#61): expected income (§9) still `expected` and dated up to 7 days from today (`EXPECTED_DUE_SOON_DAYS`), overdue ones included, oldest first, so overdue items come first ("Pago proyecto · 3 dic · Nequi · Atrasado · $500.000"). Each has "Marcar recibido", which opens `/budget/expected/[id]/receive?from=home`: its back link and saving return to Home. The row itself doesn't open the edit form on Home; "Ver todos" goes to Budget. Hidden when nothing is due or overdue.
    - **"Cuentas por conciliar"** (#63): active (non-archived) accounts of every type, cards and loans included, whose last check against the bank is more than 30 days old (`RECONCILE_REMINDER_DAYS`). The last check is the later of the last reconcile (`last_reconciled_at` as a local date in the profile timezone) and the opening date: the opening balance is typed "as of" that date, usually copied from the bank, so it counts as a check. Most overdue first; each row shows the name and "Conciliada hace 45 días" (last check was a reconcile) or "Sin conciliar desde hace 45 días" (counted from the opening date), and opens `/accounts/[id]/reconcile?from=home`: its back link, Cancel and saving return to Home. Hidden when every account is up to date. Decided 2026-12-09 (#63): one N for every type (no per-statement rule for cards and loans yet); counted from the opening date, not from when the account was added to the app; 30 days.
    - **"Últimos movimientos"**: the 5 newest, by day like Activity; "Ver todos" opens Activity. Editing one comes back to Home.
    - With no accounts yet, Home only offers "Agregar cuenta".
- **Account detail:** balance, simulated vs. last reconciled, transaction list, engine settings, "Reconcile" button, "Show the math" for any engine row.
  - *As built (#41):* under the balance, "Conciliada hoy con el banco" / "Conciliada con el banco el 2 dic" / "Aún no la has conciliado con el banco". "Conciliar" (hidden for archived accounts) opens `/accounts/[id]/reconcile`: one field, "¿Cuánto tienes según el banco?" or, for cards and loans, "¿Cuánto debes según el banco?" (positive, like the opening balance; a leading "−" is allowed). A live preview shows the app balance, the bank balance and the signed difference before confirming. Tapping a reconcile adjustment shows a hint and Delete only.
  - *As built (#42):* tapping an engine row opens "Cómo se calculó" (`/activity/[id]/edit`, read-only; a full page like the reconcile hint, not a sheet, to avoid a new dependency). Engine rows don't store their inputs, so the math is redone from the account's data today with the engine's own functions, and shown next to the posted amount:
    - **Savings interest:** that day's closing balance, E.A. rate, day count, daily rate $(1+\text{EA})^{1/B}-1$, balance × daily rate, the carry in, the total, the amount rounded half-up and the carry out (`savingsInterestDay`, the same replay as `dailySavingsInterest`).
    - **Card interest:** the cycle, day count and inclusive flag, then one line per purchase bearing interest (`Cuota 00 DE 12`, principal × daily rate × days), the unrounded sum and the total rounded once (`cycleInterestBreakdown`, which `cycleInterest` is built on).
    - **GMF:** fee rows aren't listed on their own, so an outflow with a fee links to it ("Ver cálculo del 4×1000 (−$ 400)"): outflow, 0,4 %, the exact amount and the fee rounded up (`gmfBreakdown`), with a link back to the outflow.
    - If the recomputed amount differs from the posted one (a backdated change after posting), an amber note says so and points to reconcile; posted rows are never recalculated.
- **Card detail:** current cycle spend, projected pago total / mínimo, interest so far this cycle, purchases with installments, leak alerts.
  - *As built (#40):* on a set-up card's page, under the balance:
    - **"Último corte"**: the last closed statement's pago total and mínimo and its due date, shown until the due date passes (and only if it billed anything). These are the statement's amounts; payments made since don't reduce them.
    - **"Ciclo actual"**: next statement and due dates, purchases of the cycle so far (facturación), interest accrued up to today (`interestThrough`: the cycle formula counting days up to today), and the projected pago total and mínimo at the statement date, "if you don't buy anything else before the statement".
    - **"Compras a cuotas"**: purchases with $n > 1$ that still have installments to bill, newest first, in the bank's format (`00 DE 12` = billed by the last closed statement), with a progress bar and the principal not yet billed (`purchaseProgress`). Hidden when there are none.
    - The page reads the card's expenses from the last 50 months (a purchase can't bill longer than 48 statements) through RLS (`src/lib/db/card-purchases.ts`).
  - *As built (#75):* **"Intereses que puedes evitar"**, above "Compras a cuotas", only on the card's page (not on Home). It lists each purchase from the interest-leak alert (§6.3) with its name, date and amount, "Esta compra a n cuotas te costará ≈ $X en intereses. Pásala a 1 cuota en la app de tu banco.", the bank's how-to when the card has a preset, and a dismiss button (✕, 44 px). Hidden when there are none. The pays-in-full check reads the card's balance on the first statement checked (`account_balances_on`) and its transactions through the last due date (`src/lib/db/card-leak.ts`).
- **Budget:** to-assign at top, categories with assigned / spent / left, expected income list, card coverage.
  - *As built (#52):* `/budget?month=YYYY-MM`, from the oldest account's month through next month (default: this month). A month switcher; the "Por asignar" card (red with "Asignaste $X más de lo que tienes" when negative) with its parts: "Dinero inicial" in the first month or "Del mes anterior", "Recibido este mes", "Asignado este mes". Below, "Gastos": each expense category with an inline amount field (the category's own amount) that saves on leaving it or Enter; blank = 0. A parent with assigned children also shows "$X con subcategorías". Archived categories appear only while they have money assigned or spending that month.
  - *As built (#53):* under each row with money assigned or spent, a bar and "Gastado $X · Quedan $Y" (red "Gastado $X · Te pasaste $Y" when spent > assigned, including spending with nothing assigned). A parent's bar compares its total with its children against its spending with theirs. Spending in a currency with no rate is left out and named on the "Por asignar" card.
  - *As built (#54):* "Ingresos esperados" under "Por asignar": every pending item (any date, "Atrasado" when its date has passed), plus those received or cancelled dated in the month, with "Esperado hasta fin de mes" ($\text{Expected}_m$). "+" adds one at `/budget/expected/new` (amount, account or currency, date, income category, note; all but amount and date optional). Tapping a pending item edits it or cancels it (`/budget/expected/[id]/edit`); a cancelled one has "Restaurar"; a received one links to its transaction. "Marcar recibido" opens `/budget/expected/[id]/receive`, pre-filled from the item and dated today; the amount can change. When To assign is negative and expected money covers it, the card is amber ("$X de lo asignado depende de dinero que aún no llega"), with the uncovered part in red, and relying categories show "Cuenta con dinero esperado".

## 9. Budget: "plan & track"

Per month $m$, all values in base currency:

- $\text{Received}_m$ = sum of `income` **and `interest`** (savings interest) transactions dated in $m$, on any account (excluding transfers and adjustments), plus the opening balances of cash accounts opened in $m$ (a wallet added later with money in it). Decided 2026-12-03 (#52).
- **Cash accounts** = `cash`, `savings`, `checking`, `wallet` (`BUDGET_CASH_TYPES`). Cards, loans, CDTs and investments aren't money to assign.
- **Start month** $s$ = the earliest month with a budget (`budget_months`), or the viewed month if that's earlier or there's no budget yet.
- **Starting money** = the cash accounts' balances at the end of the month before $s$, each converted at that day's rate. It's $\text{Carryover}_s$. Not the opening balances: money spent before budgeting started is gone. Card debt at the start isn't subtracted; the card coverage check handles cards. Decided 2026-12-05 (#52).
- $\text{Carryover}_m$ = $\text{ToAssign}_{m-1}$ for $m > s$ (unassigned money rolls forward, negative too; category leftovers do **not** roll over in v1).
- $\text{ToAssign}_m = \text{Received}_m + \text{Carryover}_m - \sum \text{Assigned}_{m,c}$. Show red if negative.
- **Parents and children:** money can be assigned to a parent and to its children; each assignment counts once in To assign, and a parent's row shows its own amount plus its children's. "Ajustes" (`adjustments_out`) isn't offered.
- **Conversion:** amounts are summed exactly per day and currency, then converted at that day's rate (the last known one on or before it) and rounded half-up once. A currency with no rate yet is left out and named on screen.
- $\text{Spent}_{m,c}$ = expenses in category $c$ (and its children) dated in $m$, including engine charges (`fee`, `installment_interest`) in their system category. **Card purchases count at purchase date**, not when the card is paid. Card payments are transfers and never count as spending.
- **Expected income:** user-entered items for money not yet received. Shown separately; can be "pre-assigned" but the UI marks those categories as *relying on expected money*. Marking an item received links it to the real income transaction.
  - $\text{Expected}_m$ = items still `expected` dated up to the end of $m$ (overdue ones included), each converted at the latest rate known for $m$: it hasn't arrived, so it has no rate of its own. It's never added to To assign.
  - **Covered** = $\min(\max(0, -\text{ToAssign}_m), \text{Expected}_m)$: the part of a negative To assign that expected money makes up; the rest is short.
  - **Relying categories:** the month's assignments from the most recently changed back (`updated_at`, ties by category id) until they add up to Covered. The money assigned last is the money that wasn't there. A category is marked for its own assignment, not its children's. Decided 2026-12-05 (#54).
  - Received income counts in $\text{Received}$ on the transaction's date, like any income.
- **Safe to spend today** = $\dfrac{\max\left(0,\ \sum_{g} \max\left(0, \sum_{c \in g,\ \text{flexible}} (\text{Assigned}_{m,c} - \text{Spent}_{m,c})\right) - \text{Short}_m\right)}{\text{days left in } m \text{ (incl. today)}}$, rounded down to the minor unit. Only for the current month ("today" from the profile timezone).
  - **Groups:** each $g$ is a parent with its children, like the rows' bars: money assigned to a parent covers its children's spending. Within a group only the flexible members (`is_fixed = false`) count, each by its own setting (a fixed child under a flexible parent is left out, and the reverse). An overspent group adds 0, so it never eats into another group's money. Decided 2026-12-05 (#55).
  - $\text{Short}_m$ = the part of a negative To assign that expected income doesn't cover (see Covered above). A safe number doesn't include money you neither have nor expect. Decided 2026-12-05 (#55).
- **Card coverage check** for each card's next due date $D$: $\text{Owed}_D$ vs. $\text{Cash}_{\text{now}} + \text{Expected}_{\le D} - \text{OtherDues}_{\le D}$, where Cash = balances of cash/savings/checking/wallet accounts. States: covered ✅ / covered only with expected money ⚠️ / short ❌ with amount.
  - **Paid** = transfers into the card dated after the last statement date, up to today.
  - $\text{Owed}_D$: while the last statement isn't fully paid and its due date hasn't passed, $D$ = its due date and Owed = its pago total − Paid. Otherwise $D$ = the current cycle's due date and Owed = the cycle's projected pago total (§6.3, "if you don't buy more") less what was paid beyond the last statement, never below 0. Earlier statements count as paid as billed, like the engine. Decided 2026-12-05 (#56).
  - **Debt the card had when it was added** (a negative opening balance) counts as a 1-installment charge on its opening date, without interest, so the statement that closes that cycle bills it. Decided 2026-12-05 (#56).
  - $\text{Expected}_{\le D}$ = items still `expected` dated up to $D$, overdue ones included. $\text{OtherDues}_{\le D}$ = the other cards' Owed whose due date is on or before $D$ (cards due the same day count each other). Everything is compared in base currency at today's rate (the last known one); a card's amount is shown in its own currency.
  - Shown on the Budget screen for the current month, by due date; cards that owe nothing are left out. `src/lib/finance/card-coverage.ts`.

## 10. Security & privacy

- Never store bank credentials or full card numbers (last 4 digits max).
- RLS on every user table; the service-role key is only used server-side in the cron route.
- Gates read only what users can't write: `app_metadata` (ADR 0012), never `user_metadata`, which any signed-in user can change through the Auth API.
- Account deletion deletes all rows (cascade) and the auth user.
  - *As built (#78):* Settings › "Eliminar cuenta" explains what is erased and asks the user to type `ELIMINAR` (`DELETE` in English; case ignored). The server action calls `public.delete_my_account()`, a `security definer` function that takes no arguments and deletes only `auth.uid()` from `auth.users` (ADR 0014). No service-role key is involved. Every `public` table cascades from `auth.users`, and so do auth's own sessions and identities. Then the device is signed out and lands on `/login?deleted=1`, which confirms the deletion. `supabase/tests/delete_account.test.sql` checks that no rows remain in any user table and that other users are untouched.
- No third-party analytics with financial data. Error reporting must scrub amounts and notes.
- Privacy policy in Spanish referencing Ley 1581 de 2012 (habeas data).
  - *As built (#77):* the proxy lets everyone, signed in or not, open `/privacy`, `/terms` and their `/en` versions (`isPublicPage` in `src/lib/auth/routes.ts`). The text lives in `src/lib/i18n/messages/legal/`. It names `wallet_co` as the responsible party, with no personal details. Requests go by replying to the sign-in code email, which comes from the owner's Gmail (ADR 0006), so no address is written in the repo. It lists the processors and where their servers are: Supabase (us-east-1), Vercel (US) and Gmail SMTP (sign-in codes). Because those servers are in the US, it also covers the international transfer. It states the Ley 1581 deadlines: 10 business days for queries, 15 for claims. Since #78, users delete their account themselves from Settings; asking by email still works.

## 11. Glossary (Colombian finance terms)

| Term | Meaning |
|---|---|
| E.A. | Efectiva anual — effective annual rate |
| M.V. | Mensual vencida — monthly rate paid at period end |
| Fecha de corte | Statement closing date |
| Fecha límite de pago | Payment due date |
| Cuota / "00 DE 12" | Installment; `00 DE 12` = deferred to 12, first not yet billed |
| Pago total / Pago mínimo | Full balance / minimum payment |
| CDT | Certificado de depósito a término — certificate of deposit |
| Cajita | Nu Colombia savings pocket with daily interest |
| GMF / 4×1000 | Gravamen a los movimientos financieros — 0,4 % tax on outflows |
| Retención en la fuente | Tax withheld at source (e.g., on interest) |
| TRM | Tasa representativa del mercado — official USD/COP rate |
| PSE | Online bank payment network |
| Tasa de usura | Legal maximum interest rate |
