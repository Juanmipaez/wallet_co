---
paths:
  - "src/lib/finance/**/*.ts"
---

# Finance engine rules

- This module must stay pure and portable (it will be reused by a future Expo app). Allowed imports: `decimal.js`, `zod`, and other files in `src/lib/finance/`. Nothing else.
- Configure decimal.js once in `src/lib/finance/decimal.ts` (precision ≥ 34, `ROUND_HALF_UP`) and import `D` from there.
- Money type: `type Minor = bigint & { readonly __brand: 'Minor' }`. Convert to/from Decimal only inside helper functions in `money.ts`. Currency exponents come from a single `CURRENCY_EXPONENT` map (COP 2, USD 2, EUR 2, JPY 0, …).
- Round only at posting time, half-up to the currency's minor unit. Carry unrounded remainders forward so daily interest doesn't drift.
- Rate helpers (`eaToDaily`, `eaToMonthly`, `mvToEa`, `eaToMv`) take and return Decimal fractions (`0.0935`, not `9.35`).
- Dates are `YYYY-MM-DD` strings or a tiny `LocalDate` value type. Never JS `Date` objects with timezones inside the engine. "Today" is always an argument.
- Engines are functions of the form `(account, settings, rates, transactions, fromDate, toDate) => EnginePosting[]`, where each posting has a deterministic `engineKey`.
- Every bank behavior is a setting, not a hard-coded branch. If a behavior is unverified, mark the setting with `// UNVERIFIED:` and a reference to SPEC §6.

## Required tests (Vitest, colocated as `*.test.ts`)

- Rate conversions round-trip: `mvToEa(eaToMv(x)) ≈ x`.
- Nu cajita: 2.000.000 COP at 9,35 % E.A., day count 365 → ≈ 489,8 COP for one day.
- BBVA statement fixture (SPEC §6.3): cycle interest within ±0,5 % of 6.892; pago total 561.905; pago mínimo 11.692.
- Idempotency: running an engine twice over the same range returns identical `engineKey`s and amounts.
- Catch-up: a 10-day gap produces exactly 10 daily postings.
- Rate change mid-month uses each day's effective rate.
