# 0001. Tech stack: Next.js + Supabase + TypeScript PWA

- **Status:** Accepted
- **Date:** 2026-11-08

## Context

The app has to be usable on an iPhone within weeks, not months, by one developer who is also a student. It must support sign-in for friends, keep each user's data private, and leave a path to a native app later without a rewrite of the business logic.

## Decision

- **TypeScript everywhere** (frontend, server, finance engine).
- **Next.js (App Router)** for the web app, delivered as an installable **PWA**.
- **Supabase** for Postgres, Auth and Row Level Security.
- **Tailwind + shadcn/ui + Motion** for the UI.
- **Vercel** for hosting and the nightly cron job.
- The finance logic lives in a framework-free module (`src/lib/finance`) so a future React Native / Expo app can reuse it.

## Alternatives considered

- **Native iOS app (Swift) or React Native first:** App Store cost and review, slower iteration, and desktop would need a second app.
- **Firebase / MongoDB:** a ledger is relational (accounts → transactions → categories → budgets); SQL constraints, joins and RLS fit better.
- **Custom backend (Express/NestJS + own auth):** more to build and secure before the first useful feature.

## Consequences

- One codebase covers iPhone and desktop; no App Store.
- iOS PWA limits apply (e.g., push notifications only once installed to the home screen).
- Supabase and Vercel free tiers bound early usage; both can be self-hosted or replaced later because the schema is plain Postgres.
- Discipline required: no framework imports inside `src/lib/finance`.
