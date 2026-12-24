# wallet_co

**A mobile-first personal finance app that simulates your real bank products, so your balances match your bank without bank sync.**

**Live:** https://wallet-co.vercel.app · **Status:** M0–M3 done, working on **M4 — Polish** (see [Roadmap](#roadmap)).

Most budgeting apps treat every account as a plain number. wallet_co models how each product actually behaves:

- a savings pocket that pays **9.35 % E.A.** gets its interest posted every night;
- a credit card with purchases deferred to **12 installments** shows the interest building up before the statement closes;
- a Colombian account that isn't exempt from the **4×1000 tax** gets the fee added to every outflow.

Every once in a while you type in the real balance from your bank. wallet_co shows the difference, and you can see the math behind every automatic transaction.

<p align="center">
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png"><img src="docs/screenshots/home-light.png" width="200" alt="Home: net worth, safe to spend today, this month's budget and the next card payment"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/quick-add-dark.png"><img src="docs/screenshots/quick-add-light.png" width="200" alt="Quick-add: a 45.000 expense in Restaurantes on the Visa card, with the number pad"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/card-dark.png"><img src="docs/screenshots/card-light.png" width="200" alt="Credit card page: last statement, current cycle with interest so far, and a purchase at 00 DE 12"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/budget-dark.png"><img src="docs/screenshots/budget-light.png" width="200" alt="Budget: safe to spend, money left to assign and a card payment marked as covered"></picture>
</p>

<p align="center"><sub>Home · Quick-add · Credit card · Budget. Made-up demo data, captured with <code>pnpm screenshots</code>.</sub></p>

## Features

- **Quick-add in 3 taps:** amount → category → save.
- **Every product, any currency:** savings, wallets, credit cards, loans, CDTs, investments and cash, in COP, USD, EUR and more, with daily exchange rates.
- **Product engines:** daily savings interest, card installments and statement interest, 4×1000 (GMF), run by a nightly job.
- **Reconcile instead of sync:** enter the real balance and wallet_co posts an adjustment.
- **Plan & track budget:** assign income, track spending by category, expected income, "safe to spend today" and a check that each card payment is covered.
- **Installable PWA** with dark mode, built for the iPhone home screen.
- **Private by design:** row-level security per user, no bank credentials stored.

Full scope and math: [`docs/SPEC.md`](docs/SPEC.md).

## Tech stack

TypeScript (strict) · Next.js App Router · Tailwind CSS + shadcn/ui · Supabase (Postgres, Auth, RLS) · zod · decimal.js · Vitest + Playwright · Vercel + Vercel Cron. Why these: [ADR 0001](docs/adr/0001-tech-stack.md).

## How it works

- **The ledger is the source of truth:** amounts are integer minor units, and balances are always computed from transactions, never stored ([ADR 0002](docs/adr/0002-money-as-integer-minor-units.md)).
- **The finance engine** (`src/lib/finance`) is pure TypeScript with no framework imports, so it's fully unit-tested.
- **Nightly jobs** (`src/app/api/cron/`) fetch exchange rates and post engine transactions. Each posting has a deterministic key, so running a job twice changes nothing.

## Getting started

Requirements: Node.js 24+, pnpm, Docker and the Supabase CLI.

```bash
pnpm install
supabase start              # local Postgres + Auth; prints the URL and keys
cp .env.example .env.local  # paste API_URL and PUBLISHABLE_KEY from supabase status
pnpm dev                    # http://localhost:3000
```

Sign in with any email: the code arrives in the local inbox at http://127.0.0.1:54324.

Google sign-in, running the nightly jobs locally and trying the app on an iPhone are covered in [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Run the app locally |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Checks that must pass before a PR |
| `pnpm test:db` | Database and RLS tests (needs `supabase start`) |
| `pnpm test:e2e` | End-to-end tests in Chromium at 375 px (needs `supabase start`) |
| `pnpm screenshots` | Recapture the README screenshots (needs `supabase start`) |
| `supabase migration new <name>` | Create a migration |
| `supabase db reset` | Rebuild the local DB from migrations + seed |
| `pnpm db:types` | Regenerate `src/lib/db/types.ts` after a migration |

## Deployment

- Every push to `main` deploys to production on Vercel; every PR gets a preview URL.
- Migrations reach the Supabase cloud project automatically through the **Migrate production** workflow when a merge to `main` touches `supabase/migrations/`.
- `SUPABASE_SECRET_KEY` and `CRON_SECRET` go in Vercel for **Production only**; they're used only by the cron routes.

Env vars, manual migrations and auth settings: [`docs/DEVELOPMENT.md` › Deployment](docs/DEVELOPMENT.md#deployment).

## Roadmap

| Milestone | Scope | Status |
|---|---|---|
| M0 — Skeleton | Next.js + Supabase + auth + RLS, deploy, installable PWA, CI | ✅ Done |
| M1 — Ledger | Accounts, categories, labels, transactions, quick-add, transfers, FX | ✅ Done |
| M2 — Engines | Savings interest, card engine, GMF, nightly job, reconcile | ✅ Done |
| M3 — Budget | Budget months, expected income, safe to spend, card coverage, dashboard | ✅ Done |
| M4 — Polish | i18n, language choice, bank presets, interest-leak alert, invite codes, privacy page, account deletion, PWA polish | 🔨 In progress |

Later: recurring payments, statement import, Apple Pay shortcut, bill splitting, bank sync. Details in [SPEC §3.2](docs/SPEC.md#32-explicitly-out-of-v1-roadmap).

## Docs

- [Product & technical spec](docs/SPEC.md)
- [Development guide](docs/DEVELOPMENT.md)
- [Architecture decision records](docs/adr/)
- [Git workflow](docs/GIT_WORKFLOW.md)

## How it's built

I build wallet_co with Claude Code as a coding assistant. I write the product spec and the architecture decisions ([SPEC](docs/SPEC.md), [ADRs](docs/adr/)), set the rules it follows ([`CLAUDE.md`](CLAUDE.md), [`.claude/rules/`](.claude/rules/)), and review, test and commit every change through pull requests.

## License

All rights reserved for now. A license will be chosen before the first public release.
