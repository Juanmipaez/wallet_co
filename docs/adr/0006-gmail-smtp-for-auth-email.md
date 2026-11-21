# 0006. Gmail SMTP for sign-in emails

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Sign-in uses a 6-digit email code (ADR 0005), which needs our own email template. On the Supabase free plan, the built-in email sender doesn't allow custom templates (`entitlement_required: auth.email_templates`), and it only delivers to the project's team members, a few emails per hour. Its default template sends a link with no code, which doesn't work in the installed iPhone app.

The app is for the owner and one or two people close to them, not the public. There's no custom domain, and buying one isn't planned.

## Decision

Production sign-in emails go through **Gmail SMTP** (`smtp.gmail.com:587`) using the owner's Gmail account and a Google **app password**. The address and app password live in `supabase/.env` (git-ignored) and are sent to Supabase with `supabase config push`. They are never committed. Emails show the sender name "wallet_co".

## Alternatives considered

- **Supabase Pro plan:** allows templates with the built-in sender, but costs US$25/month.
- **Resend (or similar) with a custom domain:** proper transactional email, but needs a domain.
- **Resend without a domain:** its test sender only delivers to the account owner, so other users couldn't sign in.
- **Google sign-in only:** no email needed, but it requires a Google account, and the code flow is what works best in the installed iPhone app.

## Consequences

- Anyone can receive a sign-in code, within Gmail's limit (about 500 emails/day, far more than needed).
- Emails come from the owner's personal Gmail address.
- If the Google account's password changes or the app password is revoked, sign-in emails stop until a new app password is pushed.
- Moving to a domain-based provider later only changes `[remotes.production.auth.email.smtp]` in `supabase/config.toml`; no app code changes.
