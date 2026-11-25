# 0007. Postgres functions for writes that must touch several rows at once

- **Status:** Proposed
- **Date:** 2026-11-25

## Context
A transfer (#21) is two `transactions` rows that only make sense together:
money out of one account and the same amount into another. If only one leg
is saved, edited or deleted, a balance is silently wrong, and balances are
derived from the ledger (ADR 0002), so nothing would correct it.

The app writes through supabase-js (PostgREST). Each request is its own
database transaction, so two `update` calls from a server action can't be
made atomic: the second can fail after the first succeeded. More multi-row
writes are coming (cross-currency transfers in #23, card purchases with
installments in M2, reconcile).

## Decision
- Writes that must change several rows together go through a **Postgres
  function** called with `supabase.rpc(...)`, which runs in one database
  transaction. The functions are `security invoker`, so RLS, the column grants
  (ADR 0004) and the existing guard triggers apply exactly as for a direct write.
  `execute` is revoked from `public`/`anon` and granted to `authenticated`.
- When one plain statement already does the job (e.g. deleting a transfer:
  `delete … where transfer_group_id = …`), use the statement, not a function.
- The invariant is also enforced in the database by a **deferred constraint
  trigger** (`transactions_transfer_pair`), checked at commit, so a code path
  that bypasses the function can't leave half a transfer behind. pgTAP tests
  use `set constraints … immediate` to see it fail per statement.
- Functions that only read related rows (e.g. `transfer_counterpart`) can be
  embedded by PostgREST as computed relationships instead of a second query.

## Alternatives considered
- **Two calls from the server action, with a compensating delete on failure.**
  Not atomic: a crash or timeout between the calls leaves one leg.
- **`security definer` functions that check `auth.uid()` themselves.** Bypass
  RLS and the grants, so every check would need re-writing by hand. Invoker
  keeps one set of rules.
- **Store a transfer as one row with two account columns.** Breaks "balance =
  opening + sum of the account's transactions" and the per-account indexes;
  cross-currency transfers need two amounts anyway (SPEC §7).

## Consequences
- Some business logic lives in SQL migrations; it's covered by pgTAP
  (`supabase/tests/transfers.test.sql`) and run in CI.
- Changing a function means a new migration (`create or replace`), like any
  schema change. `pnpm db:types` picks up its arguments for `rpc`.
- Argument types from the generated types say `number` for `bigint`; money is
  passed with `dbBigint` (exact string), as for inserts.
