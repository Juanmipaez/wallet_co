# 0008. Exchange-rate sources and the daily fetch job

- **Status:** Proposed
- **Date:** 2026-11-25

## Context

Accounts can be in COP, USD or EUR, and each user has a base currency (SPEC §7). To add accounts in different currencies, the app needs a rate per currency per day: today's for the accounts total (#23), each transaction's date for budget and reports (M3). Rates must be free, need no account with a provider if possible, and match what a Colombian user would compute: COP is converted at the **TRM**, the official rate certified daily by the Superintendencia Financiera.

Checked on 2026-11-25:

- **TRM on datos.gov.co** (Socrata dataset `32sa-8pi3`): official, free, no key. Each row has a value and a validity range (`vigenciadesde`–`vigenciahasta`): a Friday's TRM covers the weekend, and Monday too when it's a holiday. History back to 1991.
- **Frankfurter v2** (`api.frankfurter.dev`): free, no key, no quotas, open source (MIT), can be self-hosted. Serves rates from 100+ central banks, either blended or per provider. Its *blended* COP rate isn't the TRM (3607.64 vs 3592.03 that day), but its `BANREP` provider copies the TRM dataset (only the start date of each range). Its `ECB` provider gives the ECB reference rates (no weekends or ECB holidays).
- **ExchangeRate-API open access** (`open.er-api.com`): no key, but latest rates only (no history), attribution required, sources unclear.
- Others (Open Exchange Rates, exchangerate.host, CurrencyLayer) need an account and a key on their free tiers.

This is also the first code that writes with the Supabase **secret key** (service_role), since `fx_rates` is global and users can't write it (SPEC §5).

## Decision

- **COP: the TRM straight from datos.gov.co.** Each row is written once per day of its validity range, so weekends and holidays have their official rate.
- **Other currencies (EUR today): the ECB through Frankfurter v2**, always with `providers=ECB` (never the blend). Days the ECB doesn't publish use the last known rate.
- **`fx_rates`** stores units of each currency per 1 USD per day (`rate_per_usd`), plus `source` (`trm`/`ecb`). USD is always 1 and isn't stored. `fx_rates_on(date)` returns each currency's latest rate on or before a date, as text so it never passes through a float.
- **A rate more than 4 days old is "stale"** and the UI says so (SPEC §7: missing day → last known rate, flagged). 4 days covers an ECB long weekend.
- **A daily Vercel Cron route, `GET /api/cron/fx`**, at 05:10 UTC (00:10 Bogotá): today's TRM is already certified then, and the ECB's latest is yesterday's. It catches up from the last stored day of each source (from 2026-01-01 on the first run) and upserts by `(date, quote)`, so running it twice changes nothing. One source failing doesn't stop the other; the route then answers 502 so Vercel shows the run as failed.
- **Separate from the engines job** (SPEC §6.5, M2): each job fails, retries and can be run by hand on its own. (Vercel Cron calls routes with GET; §6.5 says POST and should be fixed in M2.)
- **The secret key** (`SUPABASE_SECRET_KEY`) is only read in `src/app/api/cron/_lib/admin-client.ts`, used only by `src/app/api/cron/**`, and set in Vercel for **Production only**. Cron routes require `Authorization: Bearer <CRON_SECRET>` (Vercel sends it), compared in constant time; a missing or short secret refuses every request.

## Alternatives considered

- **Frankfurter for both (`BANREP` + `ECB`):** one client and one API, but COP would depend on a third party copying the official data, and weekend/holiday days would have to be filled in by us. The TRM endpoint is just as simple and is the source itself.
- **Frankfurter's blended rates:** one call for everything, but the COP rate differs from the TRM, which is what users and banks compare against.
- **`pg_cron` + `pg_net` inside Supabase:** no secret key in Vercel at all, but the fetching, parsing and validation would live in SQL, harder to test than TypeScript with zod and Vitest.
- **A paid or keyed API:** more currencies and intraday rates we don't need; one more account and secret to manage.
- **Fetch rates on demand when a page needs them:** no job to run, but every page view would depend on two external APIs, and history for reports would be fetched over and over.

## Consequences

- Adding a currency to `SUPPORTED_CURRENCIES` fetches it from the ECB automatically, as long as the ECB publishes it (it covers ~30, including MXN and BRL). Others need another provider here.
- The app depends on two free external services. If one is down, the cron run fails for that source, the app keeps using the last known rate, and the stale note appears after 4 days. The next successful run fills the gap.
- Vercel needs two new Production env vars, `CRON_SECRET` and `SUPABASE_SECRET_KEY`. Vercel Hobby runs each cron at most once a day, within the scheduled hour.
- Rates fetched locally only exist in the local DB. `supabase db reset` wipes them; call the route again to refill (README).
