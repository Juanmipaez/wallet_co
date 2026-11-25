# wallet_co

**A mobile-first personal finance app that simulates your real bank products, so your balances match your bank without bank sync.**

> 🚧 **Status:** in early development. Currently working on **M0 — Skeleton**. See the [roadmap](#roadmap).
>
> **Live:** https://wallet-co.vercel.app

Most budgeting apps either cost money for the useful parts or treat every account as a plain number. wallet_co models how each product actually behaves:

- a savings pocket that pays **9.35 % E.A. daily** gets its interest posted every night;
- a credit card that defers purchases to **12 installments** shows the interest that's accruing before the statement even closes;
- a Colombian account that isn't exempt from the **4×1000 tax** gets the fee added to every outflow.

You type the real balance once in a while, wallet_co shows the difference, and you can see the math behind every automatic transaction.

## Features (v1 plan)

- **3-second quick-add:** amount → category → save, with a calculator-style keypad.
- **Every product, any currency:** savings, wallets, credit cards, loans, CDTs, investments, cash. COP, USD, EUR and more, with daily FX rates.
- **Product engines:** daily interest from an E.A. rate, card installments and statement interest, 4×1000 (GMF).
- **Reconcile instead of sync:** enter the real balance and wallet_co posts an adjustment.
- **Plan & track budget:** assign income as it arrives, track spending by category, a "safe to spend today" number, and a check that your card payments are covered.
- **Installable PWA:** add to the iPhone home screen; works on desktop too.
- **Private by design:** row-level security per user, no bank credentials ever stored.

Full scope and math: [`docs/SPEC.md`](docs/SPEC.md).

## Tech stack

| Layer | Choice |
|---|---|
| Language | TypeScript (strict) |
| Web app | Next.js (App Router), React Server Components |
| UI | Tailwind CSS, shadcn/ui, Motion |
| Database & auth | Supabase (Postgres + Row Level Security + Auth) |
| Validation & math | zod, decimal.js |
| Tests | Vitest, Playwright |
| Hosting | Vercel (+ Vercel Cron for nightly engines) |

Why these: [ADR 0001](docs/adr/0001-tech-stack.md).

## Architecture

```mermaid
flowchart LR
  UI["Next.js PWA<br/>(quick-add, budget, accounts)"] -->|server actions| DB[(Supabase Postgres<br/>ledger + RLS)]
  CRON["Nightly job<br/>Vercel Cron"] --> ENG
  ENG["Finance engine<br/>src/lib/finance<br/>(pure TypeScript)"] -->|engine transactions| DB
  DB -->|transactions| ENG
  FX["FX rates<br/>(TRM + others)"] --> CRON
```

- **The ledger is the source of truth.** Balances are always computed from transactions; nothing stores a balance. See [ADR 0002](docs/adr/0002-money-as-integer-minor-units.md).
- **The finance engine is pure TypeScript** with no framework imports, so it's fully unit-tested and can be reused by a future native app.
- **Engine postings are idempotent:** each automatic transaction has a deterministic key, so re-running the nightly job changes nothing.

## Roadmap

| Milestone | Scope | Status |
|---|---|---|
| **M0 — Skeleton** | Next.js + Supabase + auth + RLS, deployed, installable PWA, CI | 🔨 In progress |
| **M1 — Ledger** | Accounts, categories, labels, transactions, quick-add, transfers, FX | ⏳ Planned |
| **M2 — Engines** | Savings interest, credit card engine, GMF, nightly job, reconcile | ⏳ Planned |
| **M3 — Budget** | Plan & track budget, expected income, safe-to-spend, dashboard | ⏳ Planned |
| **M4 — Polish** | Onboarding, i18n, invites, privacy, account deletion | ⏳ Planned |

Later: recurring payments, statement import, Apple Pay shortcut, bill splitting, bank sync via an aggregator. Details in [SPEC §3.2](docs/SPEC.md#32-explicitly-out-of-v1-roadmap).

## Getting started

Requirements: Node.js 24+, [pnpm](https://pnpm.io) (the version is pinned in `package.json`), Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
pnpm install
supabase start              # local Postgres + Auth in Docker; prints the URL and keys
cp .env.example .env.local  # paste API_URL and PUBLISHABLE_KEY from the output above
pnpm dev                    # http://localhost:3000
```

`supabase status` prints the keys again. Local Supabase Studio runs at http://127.0.0.1:54323 and the test inbox for sign-in emails at http://127.0.0.1:54324.

### Signing in locally

- **Email:** enter any address on `/login`. The 6-digit code (and a fallback link) arrives in the local inbox at http://127.0.0.1:54324. No real email is sent.
- **Google** (optional): needs your own OAuth client.
  1. In [Google Cloud Console](https://console.cloud.google.com), create a project, then go to **Google Auth Platform**: set up branding (app name, support email), choose audience **External**, and add yourself as a test user.
  2. **Clients → Create client → Web application**:
     - Authorized JavaScript origins: `http://localhost:3000`
     - Authorized redirect URIs: `http://127.0.0.1:54321/auth/v1/callback`
  3. `cp supabase/.env.example supabase/.env`, paste the client ID and secret, then `supabase stop && supabase start`.

### Try it on your iPhone

1. Phone and computer on the same Wi-Fi. Run `pnpm dev` and note the **Network** address it prints (e.g. `http://192.168.1.26:3000`).
2. Open that address in **Safari** on the iPhone and sign in with an email code (read it at http://127.0.0.1:54324 on the computer).
3. Share → **Add to Home Screen**. The icon opens wallet_co full screen.

The fallback link in the email points to `localhost`, so on the phone use the code. If the page doesn't load, allow port 3000 in the computer's firewall.

### App icon

All icons come from `public/icons/icon.svg` (and `icon-maskable.svg`, the same art scaled into Android's safe zone). After editing them, regenerate:

```bash
rsvg-convert -w 192 -h 192 public/icons/icon.svg -o public/icons/icon-192.png
rsvg-convert -w 512 -h 512 public/icons/icon.svg -o public/icons/icon-512.png
rsvg-convert -w 512 -h 512 public/icons/icon-maskable.svg -o public/icons/icon-maskable-512.png
rsvg-convert -w 180 -h 180 public/icons/icon.svg -o src/app/apple-icon.png
cp public/icons/icon.svg src/app/icon.svg
```

Checks (all must pass before a PR):

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:db                # database tests (needs supabase start)
```

End-to-end tests drive the app in Chromium at phone size (375 px), in light and dark mode. Each run signs up a new throwaway user through the real email-code login, reading the code from the local test inbox. They need `supabase start`; they start `pnpm dev` themselves, or reuse one that's already running.

```bash
pnpm exec playwright install chromium   # once, downloads the browser
pnpm test:e2e                           # run them all
pnpm test:e2e:ui                        # watch them run, step by step
```

Database changes:

```bash
supabase migration new <name>   # then write the SQL
supabase db reset               # rebuild the local DB from migrations + seed
pnpm db:types                   # regenerate src/lib/db/types.ts and commit it with the migration
```

## Deployment

- **App:** Vercel. Every push to `main` deploys to production (https://wallet-co.vercel.app); every pull request gets its own preview URL, posted on the PR.
- **Database and auth:** a Supabase cloud project, linked with `supabase link --project-ref aklytpjsaaxrbvksnwnc`. Previews share the production database.
- **Vercel environment variables** (Production and Preview): `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from Supabase → Settings → API Keys. Never add the secret key.

**Migrations reach production automatically.** When a merge to `main` touches `supabase/migrations/`, the **Migrate production** workflow (`.github/workflows/migrate.yml`) runs `supabase db push` against the cloud project. It needs one repository secret, `SUPABASE_ACCESS_TOKEN` (supabase.com → Account → Access Tokens), added under GitHub → Settings → Secrets and variables → Actions. Vercel deploys at the same time, so for about a minute the new code may run before its migration; migrations only add things, so that's at worst a short error on the new feature.

Previews share the production database, so a PR that adds a migration can't be fully tried on its preview URL until it's merged.

If the workflow fails, fix the cause, re-run it from the Actions tab, or apply the migrations by hand:

```bash
supabase db push --remote --dry-run   # shows which migrations would run
supabase db push --remote
```

Auth settings (site URL, redirect URLs, code length, email template) live in `supabase/config.toml`. The `[remotes.production]` block overrides the local values for the cloud project. To change them:

```bash
supabase config diff    # preview: only the lines you meant to change should appear
supabase config push
```

Sign-in emails go through Gmail SMTP ([ADR 0006](docs/adr/0006-gmail-smtp-for-auth-email.md)). Before the first `config push`, copy `supabase/.env.example` to `supabase/.env` and fill in `SUPABASE_AUTH_SMTP_USER` (your Gmail address) and `SUPABASE_AUTH_SMTP_PASS` (a Google app password: Google Account → Security → 2-Step Verification → App passwords).

## Project docs

- [Product & technical spec](docs/SPEC.md)
- [Architecture decision records](docs/adr/)
- [Git workflow](docs/GIT_WORKFLOW.md): branches, commits, PRs and releases

## License

All rights reserved for now. A license will be chosen before the first public release.
