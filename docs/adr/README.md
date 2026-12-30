# Architecture Decision Records

Short documents that record an important technical decision, why it was made, and what it costs. One decision per file, numbered in order. Once accepted, an ADR isn't rewritten; a later ADR supersedes it.

| # | Decision | Status |
|---|---|---|
| [0001](0001-tech-stack.md) | Tech stack: Next.js + Supabase + TypeScript PWA | Accepted |
| [0002](0002-money-as-integer-minor-units.md) | Money as integer minor units; balances derived from the ledger | Accepted |
| [0003](0003-no-bank-sync-in-v1.md) | No bank sync in v1: simulate products and reconcile | Accepted |
| [0004](0004-explicit-grants-and-tested-rls.md) | Explicit table grants and pgTAP-tested RLS | Accepted |
| [0005](0005-email-code-sign-in.md) | Email one-time code instead of magic link | Accepted |
| [0006](0006-gmail-smtp-for-auth-email.md) | Gmail SMTP for sign-in emails | Accepted |
| [0007](0007-db-functions-for-multi-row-writes.md) | Postgres functions for writes that must touch several rows at once | Accepted |
| [0008](0008-fx-rate-sources-and-daily-fetch.md) | Exchange-rate sources (TRM + ECB) and the daily fetch job | Accepted |
| [0009](0009-triggers-for-engine-rows-tied-to-a-transaction.md) | Database triggers for engine rows tied to one user transaction | Accepted |
| [0010](0010-nightly-engine-job-replays-history.md) | The nightly engine job replays each account's history | Accepted |
| [0011](0011-security-definer-for-reconcile.md) | `reconcile_account` runs as `security definer` | Accepted |
| [0012](0012-invite-gate-in-app-metadata.md) | Invite gate: a flag in `app_metadata`, cleared by a `security definer` function | Superseded by 0013 |
| [0013](0013-open-sign-ups.md) | Open sign-ups: invite gate removed | Accepted |
| [0014](0014-account-deletion-via-security-definer.md) | Account deletion through a `security definer` function, not the service-role key | Accepted |
| [0015](0015-request-locale-from-profile.md) | UI language from `profiles.locale`, read inside `<Suspense>`; system categories translated until renamed | Accepted |

## Template

Copy this into `NNNN-short-title.md`:

```markdown
# NNNN. Title

- **Status:** Proposed | Accepted | Superseded by NNNN
- **Date:** YYYY-MM-DD

## Context
What problem or force makes a decision necessary?

## Decision
What we chose, stated plainly.

## Alternatives considered
What else was on the table and why it lost.

## Consequences
What gets easier, what gets harder, what we must now do.
```
