# 0003. No bank sync in v1: simulate products and reconcile

- **Status:** Accepted
- **Date:** 2026-11-08

## Context

Apps like Wallet by BudgetBakers sync banks through licensed aggregators (Salt Edge, Yodlee) over regulated open-banking APIs. In Colombia, mandatory open finance was set by Decreto 0368 of 2026, but the Superfinanciera's implementation schedule was extended by Decreto 1489 of 2026, so standard bank APIs aren't available to third-party apps yet. Aggregators that cover Colombia (Belvo, Prometeo) are free only for development and require a commercial contract in production. Holding other people's bank data also brings Ley 1581 de 2012 (habeas data) obligations.

## Decision

v1 has **no bank sync**. Instead:

- each account runs a **product engine** (daily interest, card installment interest, GMF) that generates the transactions the bank would;
- the user **reconciles** by typing the real balance, and the app posts the difference as an adjustment;
- capture is made fast enough (quick-add) that manual entry isn't a burden.

The data model keeps a `source` on transactions so a sync provider can be added later behind an interface.

## Alternatives considered

- **Belvo development tier for the owner only:** possible, but doesn't scale to friends and adds a dependency before the core works.
- **Screen scraping:** fragile and requires storing credentials. Rejected.

## Consequences

- Zero cost, no credentials, simpler compliance.
- Accuracy depends on modeling each bank correctly; bank behaviors are documented in SPEC §6 with evidence and tested against real statements.
- Revisit when Colombian open finance is operational (v3 roadmap).
