-- Interest-leak alert (#75, SPEC §6.3): the card's page warns about a
-- purchase put on installments by someone who pays in full. Dismissing the
-- warning is remembered on the purchase, so it stays dismissed on every device.
--
-- Null on every existing row (not dismissed): no backfill. The existing RLS
-- policies on card_purchases already limit updates to the user's own rows.

alter table public.card_purchases
  add column leak_dismissed_at timestamptz;

comment on column public.card_purchases.leak_dismissed_at is
  'When the user dismissed the interest-leak alert for this purchase (#75); null = not dismissed.';

-- Explicit grants (ADR 0004): users may set only this column, besides the
-- ones they already could.
grant update (leak_dismissed_at) on table public.card_purchases to authenticated;
