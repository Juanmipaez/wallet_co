-- pgTAP tests for dismissing the interest-leak alert (#75): a user can set
-- leak_dismissed_at on their own card purchases only, and it doesn't open up
-- the columns the database writes. Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(7);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-leak-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-leak-b@test.invalid');

-- Made-up cards, one each, with a purchase at 12 installments.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Visa', 'credit_card', 'COP', 0, '2026-09-01'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Tarjeta de B', 'credit_card', 'COP', 0, '2026-09-01');

insert into public.account_rates (user_id, account_id, rate_ea, effective_from) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 0.2921, '2026-09-01');

insert into public.transactions (id, user_id, account_id, date, amount_minor, kind, category_id)
values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-10-01', -11000000, 'expense',
   (select id from public.categories
    where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and kind = 'expense' and not is_system
    limit 1)),
  ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'b0000000-0000-0000-0000-000000000001', '2026-10-01', -5000000, 'expense',
   (select id from public.categories
    where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and kind = 'expense' and not is_system
    limit 1));
insert into public.card_purchases (transaction_id, user_id, installments) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 12),
  ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 12);

select is(
  (select leak_dismissed_at from public.card_purchases
   where transaction_id = 'a2000000-0000-0000-0000-000000000001'),
  null,
  'a purchase starts not dismissed'
);

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

select isnt_empty(
  $$ update public.card_purchases set leak_dismissed_at = now()
     where transaction_id = 'a2000000-0000-0000-0000-000000000001' returning 1 $$,
  'A can dismiss the alert on their own purchase'
);
select is_empty(
  $$ update public.card_purchases set leak_dismissed_at = now()
     where transaction_id = 'b2000000-0000-0000-0000-000000000001' returning 1 $$,
  'A can''t dismiss it on B''s purchase'
);
select throws_ok(
  $$ update public.card_purchases set rate_ea_at_purchase = 0
     where transaction_id = 'a2000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'A still can''t write the rate'
);
select throws_ok(
  $$ update public.card_purchases set user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     where transaction_id = 'a2000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'A still can''t change user_id'
);

reset role;

select is(
  (select rate_ea_at_purchase from public.card_purchases
   where transaction_id = 'a2000000-0000-0000-0000-000000000001'),
  0.2921::numeric(12,8),
  'dismissing keeps the rate the database looked up'
);
select is(
  (select leak_dismissed_at from public.card_purchases
   where transaction_id = 'b2000000-0000-0000-0000-000000000001'),
  null,
  'B''s purchase is still not dismissed'
);

select * from finish();
rollback;
