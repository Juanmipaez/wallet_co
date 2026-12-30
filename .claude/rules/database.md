---
paths:
  - "supabase/**/*"
  - "src/lib/db/**/*.ts"
---

# Database rules

- Schema follows SPEC §5. Every user-owned table has `id uuid primary key default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (maintained by a shared trigger).
- Every user-owned table gets `alter table … enable row level security;` plus select/insert/update/delete policies `using (user_id = auth.uid())` / `with check (user_id = auth.uid())` **in the same migration that creates it**.
- **Exception: `profiles`** is 1:1 with `auth.users`, so `user_id` is its primary key (no separate `id`, per SPEC §5.2). It has only select and update policies: the signup trigger creates the row and deleting the auth user cascades, so users never insert or delete it.
- **Exception: `transaction_labels`** is a join table: primary key `(transaction_id, label_id)` (SPEC §5.2), plus `user_id` and `created_at` for RLS. No `id` or `updated_at` (links are added or removed, never changed), so no update policy or grant.
- **Exception: `card_purchases`** is 1:1 with `transactions`, so `transaction_id` is its primary key (no `id`, per SPEC §5.2), plus `user_id`, `created_at` and `updated_at`.
- **Exception: `invite_codes`** is owner-only, not user-owned: no `id`, `user_id` or `updated_at`, RLS on with **no** policies and no grants. Unused since #89 (ADR 0013); it and `redeem_invite_code` are dropped in a follow-up. Don't build on them.
- Grant access explicitly in the migration (`auto_expose_new_tables = false` in `supabase/config.toml`): `revoke all … from anon, authenticated`, then grant only what the policies need. Prefer column-level `grant update (…)` so users can't change `user_id` or server-owned columns.
- Write policies as `(select auth.uid())`, not bare `auth.uid()`, so Postgres evaluates it once per query.
- Trigger and `security definer` functions use `set search_path = ''` and `revoke execute … from public, anon, authenticated`.
- Every table's RLS is covered by pgTAP tests in `supabase/tests/` (`pnpm test:db`, also run in CI).
- A new user-owned table also goes in `pg_temp.rows_of` in `supabase/tests/delete_account.test.sql`, which checks account deletion (#78, ADR 0014) leaves no rows behind.
- Global read-only tables (`fx_rates`, `institution_presets`): RLS enabled, `select` allowed to `authenticated`, no write policies (writes only via service role in the cron route).
- Money columns are `bigint` minor units with a currency; rates are `numeric(12,8)`. Never `real`, `double precision` or `money`.
- Index every foreign key and the hot paths: `transactions (user_id, account_id, date)`, `transactions (user_id, date)`, `transactions (user_id, category_id, date)`.
- `transactions.engine_key` is unique per account: constraint `unique (account_id, engine_key)` (rows without a key never clash, since nulls are distinct). A plain constraint, not a partial index, so the API can upsert on it (#37).
- Use Postgres enums for `account_type` and `tx_kind`; add values with `alter type … add value` in new migrations.
- After any migration: run `supabase db reset` and `pnpm db:types`, and commit the regenerated types with the migration.
- Institution presets live in migrations, not the seed: production needs them, and the seed never runs there. A new or changed preset is a new migration (`institution_presets`, #74). Seed (`supabase/seed.sql`) is for a demo user's sample data, local dev only.
