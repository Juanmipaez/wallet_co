-- Local dev seed, applied by `supabase db reset`.
-- Institution presets and the demo user's sample data arrive with their tables (M1).
-- Made-up data only: never real statements, balances or account numbers.

-- Invite codes (#76). WALLET-DEV is for signing up locally and for e2e; the
-- other two exist so e2e can show the expired and used-up errors.
insert into public.invite_codes (code, max_uses, uses, expires_at) values
  ('WALLET-DEV', 1000000, 0, null),
  ('E2E-EXPIRED', 1000000, 0, '2026-01-01 00:00:00+00'),
  ('E2E-USED-UP', 1, 1, null);
