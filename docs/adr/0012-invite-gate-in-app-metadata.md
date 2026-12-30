# 0012. Invite gate: a flag in `app_metadata`, cleared by a `security definer` function

- **Status:** Superseded by 0013
- **Date:** 2026-12-30

## Context
Sign-ups are open in production (email code, ADR 0005), so anyone can create
an account. While the app is early, only invited people should get in (#76):
a new user types an invite code on the welcome screen, and without a valid one
they can't reach the app. Users who already exist must not be affected.

The proxy decides where a request goes from the session's JWT claims, without
a database query (`src/lib/db/proxy.ts`). Until now the only flag was
`user_metadata.onboarded`. But any signed-in user can write `user_metadata`
through the Auth API (`auth.updateUser`). We checked locally: setting
`onboarded` from a user token works, and changing `app_metadata` is refused
with `403 not_admin`. A gate on `user_metadata` could be skipped from the
browser console.

## Decision
- A `BEFORE INSERT` trigger on `auth.users` sets
  `raw_app_meta_data.invite_required = true` on every new account (email code
  or Google). GoTrue keeps the key: it's in the first token it issues, and
  later sign-ins merge into it.
- The proxy sends a signed-in user to `/welcome` while `invite_required` is
  true (as well as while `onboarded` isn't).
- `public.redeem_invite_code(code)` is **`security definer`** with
  `set search_path = ''`. It locks the caller's `auth.users` row and then the
  code row. It checks that the code exists, hasn't expired and has uses left,
  and returns `ok`, `invalid`, `expired` or `used_up`. On `ok` it adds one use,
  records the code in `profiles.invite_code_used` and removes `invite_required`.
  A caller without the flag gets `ok` and uses nothing, so the welcome action
  can always call it, and a retry after a failed later step costs no use.
  `execute` is granted to `authenticated` only.
- `invite_codes` has RLS on, no policies and no grants: users can't read it at
  all. The owner creates codes in the SQL editor (DEVELOPMENT.md › Invite
  codes). Codes are personal by default (`max_uses = 1`).
- After redeeming, the welcome action refreshes the session, so the new token
  no longer carries the flag.

## Alternatives considered
- **Gate on `user_metadata`** (next to `onboarded`): users can write it, so it
  isn't a gate.
- **Mark invited users instead of new ones** (`app_metadata.invited`, backfilled
  for existing users): tokens issued before the migration lack the mark, so
  existing users would bounce to `/welcome` until their token refreshes. And if
  the new code ran before the migration (or the migration failed), everyone
  would be locked out. Flagging new sign-ups fails open instead: the gate is
  simply off until the trigger exists.
- **Custom access token hook** reading the profile: puts the flag in a public
  table, but needs `[auth.hook.custom_access_token]` in `config.toml`, a
  `config push`, and a hook that runs on every token issued. If the hook
  errors, nobody can sign in.
- **`before_user_created` auth hook** rejecting sign-ups without a code: no
  account would exist without a code, but the code would have to be typed on
  the login page and passed through sign-in metadata. #76 puts it on the
  welcome screen, and Google sign-in can't carry it.

## Consequences
- This is the first migration that adds a trigger on `auth.users` that writes
  `app_metadata`, and the first function that updates `auth.users`. Both rely
  on `postgres` having UPDATE on `auth.users` (true locally, PG 17). Check it
  in production after the deploy by redeeming a code with a test email. If it
  fails there, only new sign-ups are blocked.
- The gate covers the app's routes, not the Data API. A signed-up account
  without a code can still call the API with its own session, but RLS limits it
  to its own empty rows.
- Codes could be guessed by calling the function repeatedly. There's no attempt
  limit in v1, so codes carry a random part of at least 8 characters.
- Users from before #76 keep `invite_code_used = null` forever. Accounts that
  signed up before the gate but never onboarded are let through as well.
  DEVELOPMENT.md has a query to list them.
- Gates must read `app_metadata`, never `user_metadata` (SPEC §10).
