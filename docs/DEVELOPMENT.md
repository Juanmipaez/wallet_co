# Development guide

The details the [README](../README.md) leaves out: local sign-in, nightly jobs, tests, the database, deployment and the app icon.

## Local setup

Requirements: Node.js 24+, [pnpm](https://pnpm.io) (version pinned in `package.json`), Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started). CI pins the CLI version in `.github/workflows/ci.yml`; keep your local one in step.

```bash
pnpm install
supabase start              # local Postgres + Auth in Docker; prints the URL and keys
cp .env.example .env.local  # fill in the values below
pnpm dev                    # http://localhost:3000
```

`.env.local`:

| Variable | Local value | Used by |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `API_URL` from `supabase status` | the whole app |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` from `supabase status` | the whole app |
| `SUPABASE_SECRET_KEY` | `SECRET_KEY` from `supabase status` | cron routes only |
| `CRON_SECRET` | any 32+ characters, e.g. `openssl rand -hex 32` | cron routes only |

The last two are only needed to run the nightly jobs locally. Local Supabase Studio runs at http://127.0.0.1:54323 and the test inbox for sign-in emails at http://127.0.0.1:54324.

## Signing in locally

- **Email:** enter any address on `/login`. The 6-digit code (and a fallback link) arrives in the local inbox at http://127.0.0.1:54324. No real email is sent.
- **Invite code:** a new account is asked for one on the welcome screen. Use `WALLET-DEV` (from `supabase/seed.sql`; run `supabase db reset` if it's missing).
- **Google** (optional): needs your own OAuth client.
  1. In [Google Cloud Console](https://console.cloud.google.com), create a project, then go to **Google Auth Platform**: set up branding (app name, support email), choose audience **External**, and add yourself as a test user.
  2. **Clients → Create client → Web application**:
     - Authorized JavaScript origins: `http://localhost:3000`
     - Authorized redirect URIs: `http://127.0.0.1:54321/auth/v1/callback`
  3. `cp supabase/.env.example supabase/.env`, paste the client ID and secret, then `supabase stop && supabase start`.

## Nightly jobs

Two cron routes, scheduled in `vercel.json` at 05:10 UTC (00:10 Bogotá):

- `/api/cron/fx`: fetches the day's exchange rates (TRM + ECB, [ADR 0008](adr/0008-fx-rate-sources-and-daily-fetch.md)).
- `/api/cron/engines`: posts savings interest and card installment interest ([ADR 0010](adr/0010-nightly-engine-job-replays-history.md)). Safe to run again: it skips what's already posted.

Both require `Authorization: Bearer <CRON_SECRET>`, which Vercel Cron sends on its own. To run them locally (with `pnpm dev` running and both cron variables in `.env.local`):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/fx
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/engines
```

`supabase db reset` wipes the local rates; call the fx route again to refill them.

## Tests

```bash
pnpm lint
pnpm typecheck
pnpm test                   # unit tests (Vitest)
pnpm test src/lib/finance   # finance engine only
pnpm test:db                # database and RLS tests (pgTAP, needs supabase start)
```

End-to-end tests drive the app in Chromium at phone size (375 px), in light and dark mode. Each run signs up a new throwaway user through the real email-code login, reading the code from the local test inbox. They need `supabase start`; they start `pnpm dev` themselves, or reuse one that's already running.

```bash
pnpm exec playwright install chromium   # once, downloads the browser
pnpm test:e2e                           # run them all
pnpm test:e2e:ui                        # watch them run, step by step
```

## Database changes

```bash
supabase migration new <name>   # then write the SQL
supabase db reset               # rebuild the local DB from migrations + seed
pnpm db:types                   # regenerate src/lib/db/types.ts and commit it with the migration
```

Migrations are append-only: never edit one that's been committed. CI fails if `src/lib/db/types.ts` doesn't match the migrations.

## Try it on your iPhone

1. Phone and computer on the same Wi-Fi. Run `pnpm dev` and note the **Network** address it prints (e.g. `http://192.168.1.26:3000`).
2. Open that address in **Safari** on the iPhone and sign in with an email code (read it at http://127.0.0.1:54324 on the computer).
3. Share → **Add to Home Screen**. The icon opens wallet_co full screen.

The fallback link in the email points to `localhost`, so on the phone use the code. If the page doesn't load, allow port 3000 in the computer's firewall.

## Deployment

- **App:** Vercel. Every push to `main` deploys to production (https://wallet-co.vercel.app); every pull request gets its own preview URL, posted on the PR.
- **Database and auth:** a Supabase cloud project, linked with `supabase link --project-ref aklytpjsaaxrbvksnwnc`. Previews share the production database.

### Vercel environment variables

| Variable | Environments | Where to get it |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Production, Preview | Supabase → Settings → API Keys |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Production, Preview | Supabase → Settings → API Keys |
| `SUPABASE_SECRET_KEY` | **Production only** | Supabase → Settings → API Keys |
| `CRON_SECRET` | **Production only** | `openssl rand -hex 32` |

The secret key bypasses RLS: it's read only by `src/app/api/cron/**`, never goes in Preview, and never gets a `NEXT_PUBLIC_` prefix.

### Migrations

**Migrations reach production automatically.** When a merge to `main` touches `supabase/migrations/`, the **Migrate production** workflow (`.github/workflows/migrate.yml`) runs `supabase db push` against the cloud project. It needs one repository secret, `SUPABASE_ACCESS_TOKEN` (supabase.com → Account → Access Tokens), added under GitHub → Settings → Secrets and variables → Actions. Vercel deploys at the same time, so for about a minute the new code may run before its migration; migrations only add things, so that's at worst a short error on the new feature.

Previews share the production database, so a PR that adds a migration can't be fully tried on its preview URL until it's merged.

If the workflow fails, fix the cause, re-run it from the Actions tab, or apply the migrations by hand:

```bash
supabase db push --remote --dry-run   # shows which migrations would run
supabase db push --remote
```

### Auth settings

Auth settings (site URL, redirect URLs, code length, email template) live in `supabase/config.toml`. The `[remotes.production]` block overrides the local values for the cloud project. To change them:

```bash
supabase config diff    # preview: only the lines you meant to change should appear
supabase config push
```

Sign-in emails go through Gmail SMTP ([ADR 0006](adr/0006-gmail-smtp-for-auth-email.md)). Before the first `config push`, copy `supabase/.env.example` to `supabase/.env` and fill in `SUPABASE_AUTH_SMTP_USER` (your Gmail address) and `SUPABASE_AUTH_SMTP_PASS` (a Google app password: Google Account → Security → 2-Step Verification → App passwords).

### Invite codes

New accounts need an invite code on the welcome screen ([ADR 0012](adr/0012-invite-gate-in-app-metadata.md)); users from before #76 are never asked. There's no admin UI: create and check codes in Supabase → **SQL Editor** (it runs as `postgres`, which can read the table; users can't). Codes are uppercase letters, digits and dashes, 4–32 characters. Keep a random part of at least 8 characters so they can't be guessed.

```sql
-- A personal code (one use). Send the returned code to one person.
insert into public.invite_codes (code)
values ('AMIGO-' || upper(encode(extensions.gen_random_bytes(4), 'hex')))
returning code;

-- A shared code: 5 uses, valid for 30 days.
insert into public.invite_codes (code, max_uses, expires_at)
values ('FAMILIA-' || upper(encode(extensions.gen_random_bytes(4), 'hex')), 5, now() + interval '30 days')
returning code;

-- Stop a code from working.
update public.invite_codes set expires_at = now() where code = 'AMIGO-XXXXXXXX';

-- Codes and how often each was used; who used which.
select code, uses, max_uses, expires_at, created_at from public.invite_codes order by created_at desc;
select p.invite_code_used, u.email, u.created_at
from public.profiles p join auth.users u on u.id = p.user_id
where p.invite_code_used is not null
order by u.created_at desc;

-- Accounts that never finished the welcome step (e.g. strangers who signed up
-- before invite codes). Delete any you don't recognize in Authentication → Users.
select id, email, created_at, last_sign_in_at
from auth.users
where coalesce((raw_user_meta_data ->> 'onboarded')::boolean, false) = false
order by created_at;
```

## README screenshots

`pnpm screenshots` (with `supabase start` running) signs up a demo user with made-up data through the real UI, then saves Home, quick-add, a card's page and Budget at 375 px, in light and dark, to `docs/screenshots/`. The script is `e2e/screenshots.ts`, with its own config (`playwright.screenshots.config.ts`), so `pnpm test:e2e` doesn't touch the images. Recapture after a visible UI change and commit the PNGs.

## App icon

All icons come from `public/icons/icon.svg` (and `icon-maskable.svg`, the same art scaled into Android's safe zone). After editing them, regenerate:

```bash
rsvg-convert -w 192 -h 192 public/icons/icon.svg -o public/icons/icon-192.png
rsvg-convert -w 512 -h 512 public/icons/icon.svg -o public/icons/icon-512.png
rsvg-convert -w 512 -h 512 public/icons/icon-maskable.svg -o public/icons/icon-maskable-512.png
rsvg-convert -w 180 -h 180 public/icons/icon.svg -o src/app/apple-icon.png
cp public/icons/icon.svg src/app/icon.svg
```
