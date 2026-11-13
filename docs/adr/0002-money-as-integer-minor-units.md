# 0002. Money as integer minor units; balances derived from the ledger

- **Status:** Accepted
- **Date:** 2026-11-08

## Context

Floating-point numbers can't represent most decimal amounts exactly (`0.1 + 0.2 !== 0.3`). Interest is posted daily, so tiny rounding errors compound. Stored balances also drift from the transactions that should explain them, and a finance app that can't explain its numbers is worthless.

## Decision

- Store every amount as a **`bigint` of minor units** of its currency (COP 1.234,56 → `123456`), always with a currency code.
- Do rate math with **decimal.js**; round only when posting, half-up to the currency's minor unit, carrying the remainder forward.
- **Never store balances.** A balance is the opening balance plus the sum of transactions. Engines (interest, card interest, GMF) generate transactions; they never edit a balance.
- Engine transactions carry a deterministic `engine_key` and are upserted, so posting is idempotent.

## Alternatives considered

- **`numeric` / decimal columns for amounts:** exact, but mixes currencies with different minor units and invites float conversion in JavaScript.
- **Stored running balances:** faster reads, but drift and double-counting bugs are hard to detect. Can be added later as a cache if needed.

## Consequences

- Every amount in TypeScript is a branded `Minor` bigint; formatting goes through one helper.
- Balance queries aggregate transactions; indexes on `(user_id, account_id, date)` keep this fast at personal scale.
- Reconciling with the bank is just one `adjustment` transaction.
