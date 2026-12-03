# 0010. The nightly engine job replays each account's history

- **Status:** Proposed
- **Date:** 2026-12-02

## Context
Daily savings interest (#37, SPEC §6.2) depends on time and on every
transaction of the account, so it belongs in the nightly job (SPEC §6.5,
ADR 0009), not in a trigger. Each day's interest is rounded to the minor unit,
and the rounding remainder must be carried to the next day or the balance
drifts away from the bank's. The job must also catch up after missed nights
and be safe to run twice.

The job runs in a cron route with the secret key (service_role). Until now
service_role had no access to user tables: the migrations revoke the default
grants (ADR 0004) and only `fx_rates` got some back.

## Decision
- **No stored engine state.** Each run reads the account's opening balance,
  rate history and money per day (`account_daily_flows`, interest apart) and
  replays every day from the first interest day (the later of the opening date
  and the first rate). Days already posted count with their posted amount;
  only days after the last posting, up to the owner's yesterday, are new.
- **The carry is only the rounding remainder** of each day's own computation,
  always under half a minor unit. A backdated transaction changes future days
  only; it never comes back as a lump of back-interest. Reconcile corrects any
  gap with the bank.
- **Posted rows are never rewritten.** They're inserted with
  `on conflict (account_id, engine_key) do nothing`, so running twice, or two
  runs at once, changes nothing. For the API to target it, the partial unique
  index on `(account_id, engine_key)` becomes a plain unique constraint (same
  meaning: rows without a key never clash).
- **Narrow grants for service_role:** select on accounts, account_rates,
  categories, profiles and transactions; insert on the transactions columns an
  engine row needs; execute on `account_daily_flows`, which no user can call.
  No update or delete.
- The math is the pure `dailySavingsInterest` in `src/lib/finance/savings.ts`;
  the job (`src/lib/engines/run.ts`) gets its database access injected, like
  the FX sync.

## Alternatives considered
- **Store the carry (and the last posted day) per account.** Faster, but a
  second source of truth that has to stay in step with the ledger, and a
  migration for a table users never see. The issue's call: revisit only if the
  replay gets slow.
- **Carry the full difference between computed and posted interest.** Exact
  over the account's life, but a backdated deposit would post weeks of
  interest in one row the next night, which no bank does.
- **Recompute and update past postings.** Balances shown on past days would
  change under the user; posted interest is history, like the bank's.
- **A security-definer SQL function that posts.** Keeps the partial index, but
  moves the math or the writes into SQL, away from the tested TypeScript engine.

## Consequences
- The job reads each account's whole history every night: one row per day with
  activity, paged in 1.000s. Fine for personal use; a stored checkpoint is the
  fix if it ever isn't.
- A rate or transaction entered for a day that's already posted doesn't
  repost that day. The account's reconcile (#41) is the way to fix the balance.
- Turning interest off stops new postings; past ones stay.
- service_role can now read every user's data. It's still only used in
  `src/app/api/cron/**` (SPEC §10), and the grants are tested in
  `supabase/tests/savings_interest.test.sql`.
- The card engine (#39) can reuse the same job, deps pattern and grants.
