-- Installment interest on credit cards (#39, SPEC §6.3, §6.5).
-- The nightly engine job posts each statement's cycle interest as an
-- `installment_interest` row (engine_key card_interest:YYYY-MM). It already
-- reads accounts, categories, profiles and transactions and inserts
-- transactions (savings_interest migration); it also needs each card
-- expense's installments and rate. Read only: the job never writes
-- card_purchases. service_role bypasses RLS but still needs the grant
-- (ADR 0004).
grant select on table public.card_purchases to service_role;
