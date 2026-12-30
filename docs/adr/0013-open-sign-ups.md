# 0013. Open sign-ups: invite gate removed

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
#76 (PR #88, [ADR 0012](0012-invite-gate-in-app-metadata.md), superseded by this one) made an invite code mandatory for every new account: a
trigger on `auth.users` set `app_metadata.invite_required`, the proxy kept
flagged users on `/welcome`, and `redeem_invite_code` cleared the flag. It went
live in production on 2026-12-30 18:14 UTC and worked.

The owner then decided the app should be open to anyone, anywhere (#89). An
invite code is not how people should get in, so the gate is removed entirely:
no optional code field and no on/off switch.

Anyone who signed up while the gate was live is still flagged and stuck on the
welcome screen. Merging to `main` deploys the app and applies migrations
separately, so for about a minute the old code can run against the new schema,
or the new code against the old one.

## Decision
- A new migration drops the `on_auth_user_require_invite` trigger and
  `public.require_invite_code()`, then removes `invite_required` from
  `raw_app_meta_data` on every `auth.users` row. The trigger goes first, so
  no account can be flagged after the backfill.
- The proxy and route rules read only `user_metadata.onboarded` again, so a
  stale token that still carries the flag gets through.
- The welcome step goes back to name and currency only. It no longer calls
  `redeem_invite_code`.
- `public.invite_codes` and `public.redeem_invite_code` are **kept** for now.
  The previously deployed code calls the function on every welcome submit; with
  no flag left it returns `ok` and uses nothing. A follow-up migration drops
  both once nothing deployed calls them.
- `profiles.invite_code_used` stays: it records who redeemed a code while the
  gate was live.

## Alternatives considered
- **Make the code optional** (a field that does nothing if empty): keeps code
  and docs for a feature nobody needs, and suggests codes still matter.
- **An on/off switch** (a setting the trigger or proxy reads): more moving parts
  for a gate the owner doesn't plan to turn back on. If one is ever needed,
  ADR 0012 and PR #88 show how.
- **Drop the table and function in the same migration:** the old deployed code
  would get an error on every welcome submit for about a minute after the
  merge. That breaks CLAUDE.md's rule against dropping what deployed code still
  reads.
- **Leave existing flags and let new code ignore them:** works for the app, but
  leaves dead flags in `app_metadata` that a future gate could misread.

## Consequences
- Anyone can create an account and use the app straight away. RLS still limits
  each account to its own rows.
- Both deploy orders are safe. If the old code runs after the migration, the
  flags are gone, so its proxy lets users through and `redeem_invite_code`
  returns `ok`. If the new code runs before the migration, it ignores the flag,
  and the migration then clears any flag set in that window.
- `invite_codes` and `redeem_invite_code` stay in the schema, unused, until
  the follow-up drops them. `.claude/rules/database.md` and SPEC §5.2 mark them
  as such.
- The SPEC §10 rule from ADR 0012 stays: any future gate reads `app_metadata`,
  never `user_metadata`.
