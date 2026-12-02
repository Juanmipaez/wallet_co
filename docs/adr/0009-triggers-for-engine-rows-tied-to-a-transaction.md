# 0009. Database triggers for engine rows tied to one user transaction

- **Status:** Proposed
- **Date:** 2026-12-02

## Context
Some engine rows depend on exactly one transaction the user writes. The
first is the GMF fee (#36, SPEC §6.4): every expense or outgoing transfer
leg from a non-exempt COP account costs 0,4 % more, and the in-app balance
must match the bank as soon as the expense is saved. Editing the outflow must
update the fee and deleting it must delete the fee.

Users can't write engine rows (`source = 'engine'`): RLS and the column
grants (ADR 0004) block it, so the nightly job (SPEC §6.5) can't be the only
one to repost something the user just changed. The service-role key is
allowed only in the cron routes.

## Decision
- An engine row that is a pure function of **one** transaction is written by
  an `after insert or update` **trigger** on `transactions`, in the same
  database transaction as the user's write. For GMF that's `transactions_gmf`.
- The trigger is `security definer` (`set search_path = ''`, `execute`
  revoked from everyone): it writes as the owner, but only the row linked to
  `new`, which the caller was already allowed to write. It fires only when the
  columns its math depends on change, and never for engine rows.
- The row links to its source with `parent_tx_id … on delete cascade`, so a
  delete needs no trigger, and has a deterministic `engine_key`
  (`gmf:<tx id>`), so it's updated in place.
- The math also lives in `src/lib/finance` (`gmfFee`, `appliesGmf`), tested
  with the same fixtures as the pgTAP tests, so the two can't drift unnoticed.
- Engine rows that depend on time or on many transactions (daily interest,
  card statements) stay in the nightly job.

## Alternatives considered
- **Post the fee from the server action.** Two requests, not atomic; it
  would also need the service-role key or a grant that lets users write
  engine rows.
- **Post it in the nightly job.** The balance would be wrong until the next
  night, and every edit would leave a stale fee until then.
- **A `security invoker` function the action calls (ADR 0007).** Every write
  path (quick-add, the form, transfers, later imports) would have to remember
  to call it; a trigger can't be forgotten.

## Consequences
- Balances are right the moment an outflow is saved, and Undo and delete
  clean up through the cascade.
- The GMF rule exists twice (SQL and TypeScript). The shared fixtures and the
  comments in both files are the guard.
- `category_usage` must ignore engine rows, or fees would rank "Intereses y
  comisiones" first in quick-add. Lists show the fee under its outflow through
  the `gmf_fee` computed relationship.
- #38 (card installments) may follow this pattern if it needs rows derived
  from a single purchase.
