# 0004. Explicit table grants and pgTAP-tested RLS

- **Status:** Accepted
- **Date:** 2026-11-16

## Context

Every user's financial data must stay private (SPEC §10), and RLS is the only thing standing between one signed-in user and another's rows. By default, Supabase exposes every new table in `public` to the Data API roles (`anon`, `authenticated`) with full privileges. RLS then has to block everything that shouldn't happen. A forgotten policy, or a policy that's too broad, fails silently: nothing errors, and data leaks.

## Decision

- `auto_expose_new_tables = false` in `supabase/config.toml`. Each migration that creates a table runs `revoke all … from anon, authenticated` and then grants only what its policies need. Updates use column-level grants (`grant update (col, …)`) so users can't change `user_id` or server-owned columns.
- Policies use `(select auth.uid())` so Postgres evaluates it once per query instead of once per row.
- Trigger and `security definer` functions set `search_path = ''` and have `execute` revoked from `public`, `anon` and `authenticated`.
- Every table's RLS and grants are covered by pgTAP tests in `supabase/tests/`, run with `supabase test db`. CI runs them on every PR and also checks that `src/lib/db/types.ts` matches the migrations.

## Alternatives considered

- **Keep Supabase's default auto-exposure and rely on RLS alone:** fewer lines per migration, but there's only one layer of defense, and a missing policy fails open.
- **Test RLS from Vitest against a running Supabase:** possible, but it needs the whole stack and auth plumbing in unit tests. pgTAP ships with the Supabase CLI, runs inside a transaction that rolls back, and needs no new dependency.
- **Run the database tests only locally:** saves 1–2 minutes of CI per PR, but RLS regressions could reach `main` unnoticed.

## Consequences

- Each new table needs explicit grants in its migration. Forgetting them fails closed: the app gets `permission denied` instead of leaking data.
- Each new table needs pgTAP tests (own rows visible, other users' rows not, anon refused).
- CI has a second job that starts Postgres in Docker, adding about 1–2 minutes per PR.
- The cloud project must use the same setting, so this has to be checked when deploying (issue #7).
