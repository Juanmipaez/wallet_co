# wallet_co — personal finance PWA

Mobile-first budgeting and finance app (Wallet by BudgetBakers alternative). Users mirror every financial product they own — savings accounts, wallets, credit cards, loans, CDTs, investments, in any currency — and the app simulates each product (daily interest, card installment interest, GMF 4×1000) so the in-app balance matches the bank. Multi-user; each user's data is private.

**Product spec, data model and all finance math live in `docs/SPEC.md`. Read the relevant section before implementing or changing a feature.** If code and spec disagree, stop and ask which one is right.

The owner is a CS student building this for daily personal use first and as a portfolio project. Prefer working, simple, well-tested code over clever abstractions. Ship small vertical slices.

## Git: the owner makes every commit

The commit history must be the owner's own work. **You never change git state.**

- Never run `git add`, `commit`, `push`, `pull`, `merge`, `rebase`, `reset`, `restore`, `checkout`, `switch`, `branch <name>`, `stash`, `tag`, `cherry-pick`, `clean`, `init`, `remote`, or `gh pr create/merge`, `gh repo`, `gh release`. Never add co-author or "Generated with" lines anywhere. `.claude/settings.json` also denies these.
- Read-only git is fine: `git status`, `git diff`, `git log`, `git show`, `git branch --show-current`.
- **Before starting a task**, run `git branch --show-current`. If it prints `main`, stop and suggest a branch name following `docs/GIT_WORKFLOW.md` §4 (e.g. `feat/12-quick-add`) and the command to create it (`git switch -c …`). Wait until the owner confirms.
- Keep each task's changes within the purpose of the current branch. If something unrelated needs fixing, mention it instead of doing it.
- PRs are **squash merged** (GIT_WORKFLOW §4): each PR becomes one commit on `main`, titled with the PR title.
- **At the end of each task**, give: the commit (one is enough; Conventional Commit message `type(scope): summary`, scopes in GIT_WORKFLOW §4, with the exact `git add <paths>` and `git commit -m "…"` commands), and the PR title (a valid Conventional Commit, since it becomes the commit on `main`) and description following `.github/pull_request_template.md`. Don't split a task into several commits unless the owner asks.
- The owner is learning git: the first time you suggest a command that hasn't appeared before in the session, add a one-line explanation of what it does.

## Stack

- TypeScript (strict) everywhere. Package manager: **pnpm**.
- Next.js App Router, React Server Components by default; `"use client"` only where interaction needs it.
- Tailwind CSS + shadcn/ui components (in `src/components/ui/`) + Motion for animation.
- Supabase: Postgres, Auth (Google + email one-time code), Row Level Security. Supabase CLI for local dev and migrations.
- zod for all validation (forms, server actions, `engine_settings` JSON).
- decimal.js for all rate math. Vitest for unit tests, Playwright for e2e (in `e2e/`, Chromium at 375 px).
- Hosting: Vercel, with Vercel Cron for the nightly engine job.

Use the latest stable versions at scaffold time. Ask before adding any dependency not listed here.

## Commands

<!-- Update this list when the project is scaffolded or scripts change. -->
- `pnpm dev` — run the app locally
- `pnpm lint` / `pnpm typecheck` / `pnpm test` — must all pass before a task is done
- `pnpm test src/lib/finance` — finance engine tests only
- `pnpm test:e2e` — end-to-end tests in a real browser (needs `supabase start`; starts `pnpm dev` itself)
- `supabase start` — local Postgres + Auth
- `supabase migration new <name>` — create a migration
- `supabase db reset` — rebuild local DB from migrations + seed
- `pnpm db:types` — regenerate `src/lib/db/types.ts` from the local DB

## Layout

```
src/
  app/                  # routes (App Router). (auth)/, (app)/, api/
  components/ui/        # shadcn/ui primitives — don't hand-edit beyond theming
  components/           # app components, grouped by feature
  lib/finance/          # PURE finance engine — see rules below
  lib/db/               # Supabase clients, generated types, queries
  lib/i18n/             # message catalogs: es-CO (default), en
  config/app.ts         # app name, defaults
supabase/migrations/    # SQL migrations (append-only)
supabase/seed.sql       # dev seed data + institution presets
docs/SPEC.md            # source of truth for scope and math
docs/adr/               # architecture decision records (numbered)
docs/GIT_WORKFLOW.md    # branches, commit messages, PRs, releases
.github/                # PR and issue templates, CI workflows
.claude/                # shared Claude Code settings + path-scoped rules
```

## Non-negotiable rules

- **Money is never a float.** Amounts are integer minor units (`bigint` in SQL, `bigint`/branded `Minor` type in TS) plus a currency code. Rates use decimal.js. Never `Number(x) * rate` on money.
- **Balances are derived, never stored.** Balance = opening balance + sum of transactions. Engines generate transactions; nothing updates a balance column.
- **Sign convention:** `amount_minor > 0` = money into the account, `< 0` = out. A credit card you owe money on has a negative balance.
- **`src/lib/finance` is pure:** no imports from `next`, `react`, `@supabase/*`, no I/O, no `Date.now()` / `new Date()` without an argument. Pass "today" in. Every exported function has unit tests.
- **Engine postings are idempotent:** every engine-generated transaction has a deterministic `engine_key` and is upserted. Running the job twice must change nothing.
- **RLS on every user table** (`user_id = auth.uid()`). The service-role key is only used in `src/app/api/cron/**`, never in client code or server actions.
- **Dates:** a transaction's `date` is a local calendar date (`date` column) in the user's timezone, not a timestamp. Use the profile timezone (default `America/Bogota`) to decide "today".
- **Never store bank credentials or full card numbers.** Last 4 digits max.
- **Migrations are append-only.** Never edit a migration that has been committed; add a new one.

## Conventions

- Code, identifiers, comments and commit messages in English. All user-facing strings go through `src/lib/i18n` — no hard-coded UI text. Spanish (`es-CO`) is the default locale.
- Format money only via `formatMoney(minor, currency, locale)` in `src/lib/finance/money.ts`. COP shows no decimals unless non-zero.
- Mutations go through server actions in `src/app/**/actions.ts`, validated with zod, returning `{ ok: true, data } | { ok: false, error }`.
- Components: function components, named exports, one component per file, files in kebab-case.
- Design mobile-first at 375 px. Tap targets ≥ 44 px. Respect iOS safe areas and `prefers-reduced-motion`. Support dark mode.
- Quick-add is the most important flow: amount → category → save in ≤ 3 taps (SPEC §8.1). Don't add steps to it without asking.

## Workflow

- For any feature touching money math, the schema, or more than ~3 files: write a short plan first (files, migration, tests) and wait for approval.
- For finance engine work: write or update the test first, using the fixtures in SPEC §6 (BBVA statement, Nu cajita example). Show the expected vs. actual numbers.
- Work milestone by milestone (SPEC §4). Don't build roadmap items (SPEC §3.2) unless asked.
- Before saying a task is done: run `pnpm lint && pnpm typecheck && pnpm test` and report the result. For UI changes, add or update an e2e test in `e2e/` and run `pnpm test:e2e`. Then give the commit and PR (see Git above).
- When you learn a bank-specific behavior (e.g., how a bank computes installments), add it to SPEC §6 with the evidence, not just to the code.
- When a choice changes the architecture (new dependency or service, a schema pattern, a spec rule reversed), draft an ADR in `docs/adr/` with the template in `docs/adr/README.md` and add it to the index.
- When a task is meant to close a GitHub issue, say which one so the owner can write `Closes #N` in the PR.
- Never put real personal financial data (statements, balances, account numbers) in code, fixtures or seeds beyond what SPEC already contains. Use made-up data.

## Domain vocabulary

E.A. = effective annual rate · fecha de corte = statement date · fecha límite = due date · cuota = installment (`00 DE 12` = deferred to 12, first not yet billed) · pago total / mínimo = full / minimum payment · CDT = certificate of deposit · cajita = Nu savings pocket · GMF / 4×1000 = 0.4 % tax on outflows · TRM = official USD/COP rate. Full glossary in SPEC §11.
