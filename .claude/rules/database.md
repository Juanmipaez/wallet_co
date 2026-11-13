---
paths:
  - "supabase/**/*"
  - "src/lib/db/**/*.ts"
---

# Database rules

- Schema follows SPEC §5. Every user-owned table has `id uuid primary key default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (maintained by a shared trigger).
- Every user-owned table gets `alter table … enable row level security;` plus select/insert/update/delete policies `using (user_id = auth.uid())` / `with check (user_id = auth.uid())` **in the same migration that creates it**.
- Global read-only tables (`fx_rates`, `institution_presets`): RLS enabled, `select` allowed to `authenticated`, no write policies (writes only via service role in the cron route).
- Money columns are `bigint` minor units with a currency; rates are `numeric(12,8)`. Never `real`, `double precision` or `money`.
- Index every foreign key and the hot paths: `transactions (user_id, account_id, date)`, `transactions (user_id, date)`, `transactions (user_id, category_id, date)`.
- `transactions.engine_key` has a partial unique index `(account_id, engine_key) where engine_key is not null`.
- Use Postgres enums for `account_type` and `tx_kind`; add values with `alter type … add value` in new migrations.
- After any migration: run `supabase db reset` and `pnpm db:types`, and commit the regenerated types with the migration.
- Seed (`supabase/seed.sql`) contains institution presets (BBVA, Bancolombia, Nu, Nequi, Davivienda, Banco de Bogotá, Daviplata, Revolut, Wise) and a demo user's sample data for local dev only.
