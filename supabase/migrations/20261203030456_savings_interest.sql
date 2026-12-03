-- Daily savings interest and the nightly engine job (#37, SPEC §6.2 · §6.5,
-- ADR 0010). The job (src/app/api/cron/engines) runs with the secret key as
-- service_role: it reads each interest account's history, computes the
-- missing days in src/lib/finance/savings.ts and inserts them, skipping any
-- engine_key that already exists.

-- ---------------------------------------------------------------------------
-- engine_key uniqueness as a plain constraint. Same meaning as the partial
-- index it replaces (rows without an engine_key never clash: nulls are
-- distinct), but the API's "insert, skip duplicates" (ON CONFLICT
-- (account_id, engine_key) DO NOTHING) can only target a non-partial one.
-- ---------------------------------------------------------------------------
drop index public.transactions_account_engine_key_key;

alter table public.transactions
  add constraint transactions_account_engine_key_key unique (account_id, engine_key);

-- ---------------------------------------------------------------------------
-- An account's money per day, for replaying its balance: interest postings
-- apart from everything else (the engine needs to know which days are already
-- posted). Sums as text so a bigint sum never passes through a float. One row
-- per day with transactions, oldest first; the job pages through it.
-- Only the job calls it (service_role); users read their own transactions.
-- ---------------------------------------------------------------------------
create function public.account_daily_flows(p_account_id uuid)
returns table (date date, flow_minor text, interest_minor text)
language sql
stable
set search_path = ''
as $$
  select t.date,
         coalesce(sum(t.amount_minor) filter (where t.kind <> 'interest'), 0)::text,
         coalesce(sum(t.amount_minor) filter (where t.kind = 'interest'), 0)::text
  from public.transactions t
  where t.account_id = p_account_id
  group by t.date
  order by t.date;
$$;

revoke execute on function public.account_daily_flows(uuid) from public, anon, authenticated;
grant execute on function public.account_daily_flows(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- What the job may touch (ADR 0004: explicit grants; service_role bypasses
-- RLS but still needs them). Read the accounts, their rates, the system
-- category, the user's timezone and transactions; insert engine rows. No
-- update or delete: posted interest is never rewritten.
-- transactions_guard runs as the caller, so it also needs to read accounts
-- and categories.
-- ---------------------------------------------------------------------------
grant select on table
  public.accounts, public.account_rates, public.categories, public.profiles, public.transactions
  to service_role;
grant insert (user_id, account_id, date, amount_minor, kind, category_id, source, engine_key)
  on table public.transactions to service_role;
