# 0005. Email one-time code instead of magic link

- **Status:** Accepted
- **Date:** 2026-11-17

## Context

SPEC §3.1 planned Google OAuth plus an email **magic link**. wallet_co is used mainly as a PWA installed on the iPhone home screen. On iOS, a link tapped in Mail opens in Safari, not in the installed app. The two don't share cookies, so the session would land in Safari and the app would stay signed out. Opening the email on another device has the same problem.

## Decision

- Email sign-in sends a **6-digit one-time code** that the user types in the app (`verifyOtp` with `type: "email"`). iOS offers to autofill it from Mail.
- The same email also contains a fallback **link** to `/auth/confirm?token_hash=…`. It works when the email is opened on the same browser the app runs in.
- The code lasts 10 minutes, and a new one can be requested every 60 seconds (`supabase/config.toml`).
- **No passwords.** The first sign-in creates the account. Google stays as the second option.

## Alternatives considered

- **Magic link only:** breaks the installed iPhone app, as described above.
- **Email + password:** works everywhere, but needs sign-up, password rules, reset and change flows, and means storing password hashes. That's more surface for a personal finance app. Supabase can add passwords to the same accounts later if users ask for them.

## Consequences

- Signing in takes one extra step (typing or autofilling 6 digits).
- The email template lives in `supabase/templates/sign-in.html` (Spanish). It can't use the i18n catalogs or `src/config/app.ts`, so a rename has to update the template too.
- The production Supabase project needs the same template, code length and expiry (issue #7).
