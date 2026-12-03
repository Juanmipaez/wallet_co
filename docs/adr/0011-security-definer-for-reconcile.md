# 0011. `reconcile_account` runs as `security definer`

- **Status:** Proposed
- **Date:** 2026-12-02

## Context
Reconcile (#41, SPEC §3.1, principle 4) does two writes that must succeed or
fail together: it posts the difference between the bank balance and the app's
balance as an `adjustment`, and it sets `accounts.last_reconciled_at`. ADR 0007
says such writes go through a Postgres function, and that the function runs
as the caller (`security invoker`) so RLS and the column grants apply.

Here that doesn't work as is: `transactions.source` and
`accounts.last_reconciled_at` are server-owned columns (ADR 0004). Users have
no grant on them, so an invoker function can't write `source = 'reconcile'`
or the date.

The difference must also be computed from the ledger as it is when saving, not
from a balance the browser read earlier, or two reconciles at once (two tabs, a
double tap) would both post it.

## Decision
- `reconcile_account(account_id, balance_minor)` is **`security definer`**
  with `set search_path = ''`. It checks the caller itself: `auth.uid()` must
  be set, the account must be theirs and not archived. Users never get a grant
  on `source` or `last_reconciled_at`.
- It locks the account row (`for update`), computes
  `balance − (opening + sum of transactions)` in the database, inserts the
  adjustment only when the difference isn't 0, and sets
  `last_reconciled_at = now()`. "Today" is the profile's timezone.
- `execute` is granted to `authenticated` only. pgTAP
  (`supabase/tests/reconcile.test.sql`) covers another user's account, an
  archived account and anon.
- This is an exception to ADR 0007's "invoker" rule, for functions that must
  write server-owned columns. Other multi-row writes stay `security invoker`.

## Alternatives considered
- **Invoker function plus grants on `source` and `last_reconciled_at`.** Users
  could then set them directly through the API: mark any row as a reconcile
  adjustment, or fake the reconcile date. An extra RLS check could limit
  `source`, but not the date, and the server-owned columns test would go.
- **Two calls from the server action** (insert the adjustment, then update the
  date with a privileged client). Not atomic, and the service-role key is only
  for cron routes (CLAUDE.md).

## Consequences
- The function bypasses RLS, so its ownership checks are hand-written and must
  stay covered by pgTAP. The guard triggers on `transactions` still run.
- Reconcile adjustments (`source = 'reconcile'`) can be deleted but not
  edited: the update policy now allows only `source = 'user'` rows. Deleting
  one undoes it; reconciling again corrects it.
