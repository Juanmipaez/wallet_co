# 0014. Account deletion through a `security definer` function

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
Users must be able to delete their account and all their data (#78, SPEC
§3.1 Legal and §10, Ley 1581). Every `public` table already references
`auth.users` with `on delete cascade`, so deleting the auth user is enough.
That row belongs to Supabase Auth, though. Signed-in users have no rights on
`auth.users`, and the usual Supabase way, `auth.admin.deleteUser`, needs the
service-role key. CLAUDE.md allows that key only in the cron routes
(`src/app/api/cron/**`), never in server actions.

## Decision
- `public.delete_my_account()` is **`security definer`** with
  `set search_path = ''`. It takes no arguments and runs
  `delete from auth.users where id = auth.uid()`, so a caller can only ever
  delete themselves. It refuses (`42501`) when there is no user in the token.
- `execute` goes to `authenticated` only, not `anon` or `public`.
- The settings server action `deleteAccount` checks the typed confirmation
  word with zod and calls the function. Then it signs the device out
  (`scope: "local"`, which clears the cookies without asking the server) and
  redirects to `/login?deleted=1`.
- `supabase/tests/delete_account.test.sql` seeds a user with rows in every
  user table and checks that none remain afterwards, that their auth sessions
  are gone, and that another user's rows are untouched.

## Alternatives considered
- **A route handler using the service-role key and `auth.admin.deleteUser`.**
  It goes through Auth's own API, but it puts the most powerful key in an
  ordinary user-facing route. CLAUDE.md rules that out.
- **A Supabase Edge Function holding the key.** It keeps the key out of
  Next.js, but adds a new service to deploy, configure and test for one call.

## Consequences
- The access token in the user's browser stays valid until it expires, but
  it names a user who no longer exists, so RLS returns nothing. The refresh
  token is deleted with the user, so the session can't be renewed.
- The delete skips Supabase Auth's API, so Auth hooks for deleted users
  wouldn't run. We use none. Revisit this if we add any.
- A new user-owned table must keep `on delete cascade` on `user_id` (it is
  already in `.claude/rules/database.md`). Add it to the count in
  `delete_account.test.sql` too.
- Like ADR 0011, the function bypasses RLS, so its only check (`auth.uid()`)
  must stay covered by pgTAP.
