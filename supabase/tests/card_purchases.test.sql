-- pgTAP tests for card purchases with installments (#38): RLS, the guard, the
-- rate on the purchase date (and following the rate history), the clean-up
-- triggers and create_card_purchase / update_card_purchase.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(38);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-cards-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-cards-b@test.invalid');

-- Made-up accounts: two cards and a savings account for A, a card for B.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Visa', 'credit_card', 'COP', 0, '2026-09-01'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Mastercard', 'credit_card', 'COP', 0, '2026-09-01'),
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 0, '2026-09-01'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Tarjeta de B', 'credit_card', 'COP', 0, '2026-09-01');

-- The Visa's rate changes on 15 Oct; the Mastercard has no rate.
insert into public.account_rates (user_id, account_id, rate_ea, effective_from) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 0.2921, '2026-09-01'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 0.30, '2026-10-15');

-- B's purchase, written as the owner.
insert into public.transactions (id, user_id, account_id, date, amount_minor, kind, category_id)
values ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'b0000000-0000-0000-0000-000000000001', '2026-10-01', -5000000, 'expense',
        (select id from public.categories
         where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and kind = 'expense' and not is_system
         limit 1));
insert into public.card_purchases (transaction_id, user_id, installments)
values ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 6);

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

-- Helper: a purchase with its transaction, by note.
create temporary view purchase as
select t.note, t.account_id, t.date, t.amount_minor, t.kind,
       cp.transaction_id, cp.user_id, cp.installments, cp.rate_ea_at_purchase, cp.is_international
from public.transactions t
left join public.card_purchases cp on cp.transaction_id = t.id;
grant select on purchase to authenticated;

create temporary table cat as
select
  (select id from public.categories where kind = 'expense' and not is_system limit 1) as expense,
  (select id from public.categories where kind = 'income' and not is_system limit 1) as income;
grant select on cat to authenticated;

-- create_card_purchase: the expense and its installments together.
select isnt(
  public.create_card_purchase(
    'a0000000-0000-0000-0000-000000000001', '2026-10-01', -12000000,
    (select expense from cat), 12, false, 'nevera'),
  null,
  'create_card_purchase returns the new transaction''s id'
);
select results_eq(
  $$ select kind::text, amount_minor, installments, is_international, user_id
     from purchase where note = 'nevera' $$,
  $$ values ('expense', -12000000::bigint, 12, false, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid) $$,
  'it saves an expense with 12 installments, owned by A'
);
select is(
  (select rate_ea_at_purchase from purchase where note = 'nevera'),
  0.29210000::numeric,
  'the rate is the card''s rate on the purchase date'
);
select is(
  (select balance_minor from public.account_balances
   where account_id = 'a0000000-0000-0000-0000-000000000001'),
  '-12000000',
  'the card''s balance shows the purchase'
);

-- The rate follows the card's rate history.
insert into public.account_rates (account_id, rate_ea, effective_from)
values ('a0000000-0000-0000-0000-000000000001', 0.25, '2026-09-20');
select is(
  (select rate_ea_at_purchase from purchase where note = 'nevera'),
  0.25000000::numeric,
  'a rate added before the purchase date replaces it'
);
update public.account_rates set rate_ea = 0.26
where account_id = 'a0000000-0000-0000-0000-000000000001' and effective_from = '2026-09-20';
select is(
  (select rate_ea_at_purchase from purchase where note = 'nevera'),
  0.26000000::numeric,
  'fixing that rate updates it'
);
delete from public.account_rates
where account_id = 'a0000000-0000-0000-0000-000000000001' and effective_from = '2026-09-20';
select is(
  (select rate_ea_at_purchase from purchase where note = 'nevera'),
  0.29210000::numeric,
  'deleting that rate goes back to the one before'
);

-- update_card_purchase: the transaction and its installments together.
select ok(
  public.update_card_purchase(
    (select transaction_id from purchase where note = 'nevera'),
    'a0000000-0000-0000-0000-000000000001', '2026-10-20', -12000000,
    (select expense from cat), 24, true, 'nevera'),
  'update_card_purchase returns true for A''s purchase'
);
select results_eq(
  $$ select date, installments, is_international, rate_ea_at_purchase from purchase where note = 'nevera' $$,
  $$ values ('2026-10-20'::date, 24, true, 0.30000000::numeric) $$,
  'a new date and installments; the rate is the one on the new date'
);
select ok(
  public.update_card_purchase(
    (select transaction_id from purchase where note = 'nevera'),
    'a0000000-0000-0000-0000-000000000002', '2026-10-20', -12000000,
    (select expense from cat), 24, true, 'nevera'),
  'the purchase can move to another card'
);
select is(
  (select rate_ea_at_purchase from purchase where note = 'nevera'),
  null::numeric,
  'on a card with no rate yet, the rate is null'
);
insert into public.account_rates (account_id, rate_ea, effective_from)
values ('a0000000-0000-0000-0000-000000000002', 0.28, '2026-10-01');
select is(
  (select rate_ea_at_purchase from purchase where note = 'nevera'),
  0.28000000::numeric,
  'adding that card''s first rate fills it in'
);

-- The rate is the database's, not the user's.
select throws_ok(
  $$ update public.card_purchases set rate_ea_at_purchase = 0
     where transaction_id = (select transaction_id from purchase where note = 'nevera') $$,
  '42501', null,
  'A can''t write the rate'
);
select lives_ok(
  $$ update public.card_purchases set installments = 3
     where transaction_id = (select transaction_id from purchase where note = 'nevera') $$,
  'A can change the installments'
);

-- Checks.
select throws_ok(
  $$ update public.card_purchases set installments = 0
     where transaction_id = (select transaction_id from purchase where note = 'nevera') $$,
  '23514', null,
  'at least 1 installment'
);
select throws_ok(
  $$ update public.card_purchases set installments = 49
     where transaction_id = (select transaction_id from purchase where note = 'nevera') $$,
  '23514', null,
  'at most 48 installments'
);
select throws_ok(
  $$ select public.create_card_purchase(
       'a0000000-0000-0000-0000-000000000003', '2026-10-01', -1000000,
       (select expense from cat), 12, false, 'no es tarjeta') $$,
  '23514', 'a card purchase must be an expense on a credit card',
  'only on a credit card'
);
select is_empty(
  $$ select 1 from purchase where note = 'no es tarjeta' $$,
  'a failed create_card_purchase saves nothing (not even the transaction)'
);

insert into public.transactions (account_id, date, amount_minor, kind, category_id, note)
values ('a0000000-0000-0000-0000-000000000001', '2026-10-05', 500000, 'income',
        (select income from cat), 'reembolso');
select throws_ok(
  $$ insert into public.card_purchases (transaction_id, installments)
     values ((select transaction_id from purchase where note = 'reembolso'), 12) $$,
  '23514', null,
  'only on an expense'
);

-- Clean-up when the transaction stops being a card expense.
insert into public.transactions (account_id, date, amount_minor, kind, category_id, note)
values ('a0000000-0000-0000-0000-000000000001', '2026-10-05', -300000, 'expense',
        (select expense from cat), 'zapatos');
select is(
  (select installments from purchase where note = 'zapatos'),
  null::int,
  'an expense saved without installments has no row (counts as 1)'
);
select ok(
  public.update_card_purchase(
    (select id from public.transactions where note = 'zapatos'),
    'a0000000-0000-0000-0000-000000000001', '2026-10-05', -300000,
    (select expense from cat), 6, false, 'zapatos'),
  'update_card_purchase adds the installments to an existing expense'
);
select is(
  (select installments from purchase where note = 'zapatos'),
  6,
  'it now has 6 installments'
);
update public.transactions set account_id = 'a0000000-0000-0000-0000-000000000003'
where note = 'zapatos';
select is(
  (select transaction_id from purchase where note = 'zapatos'),
  null::uuid,
  'moving it to a savings account removes its installments'
);

select ok(
  public.update_card_purchase(
    (select id from public.transactions where note = 'zapatos'),
    'a0000000-0000-0000-0000-000000000001', '2026-10-05', -300000,
    (select expense from cat), 6, false, 'zapatos'),
  'back on the card'
);
update public.transactions set kind = 'income', amount_minor = 300000, category_id = (select income from cat)
where note = 'zapatos';
select is(
  (select transaction_id from purchase where note = 'zapatos'),
  null::uuid,
  'turning it into an income removes its installments'
);
select ok(
  public.update_card_purchase(
    (select id from public.transactions where note = 'zapatos'),
    'a0000000-0000-0000-0000-000000000001', '2026-10-05', -300000,
    (select expense from cat), 6, false, 'zapatos'),
  'an income can become a card expense'
);

-- update_card_purchase only rewrites expenses and incomes.
select is(
  public.update_card_purchase(
    'b2000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001', '2026-10-05', -300000,
    (select expense from cat), 6, false, null),
  false,
  'update_card_purchase returns false for B''s transaction'
);
select lives_ok(
  $$ select public.create_transfer(
       'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001',
       100000, 100000, null, '2026-10-05', 'pago') $$,
  'A pays the card from savings'
);
select is(
  public.update_card_purchase(
    (select id from public.transactions where note = 'pago' and amount_minor > 0),
    'a0000000-0000-0000-0000-000000000001', '2026-10-05', -100000,
    (select expense from cat), 6, false, 'pago'),
  false,
  'update_card_purchase returns false for a transfer leg'
);

-- Deleting the transaction (quick-add Undo) deletes its purchase.
delete from public.transactions where note = 'zapatos';
select is(
  (select count(*) from public.card_purchases)::int, 1,
  'deleting the transaction deletes its installments (only nevera is left)'
);

-- An account that stops being a card loses its purchases.
update public.accounts set type = 'other' where id = 'a0000000-0000-0000-0000-000000000002';
select is_empty(
  $$ select 1 from public.card_purchases $$,
  'a card that becomes another type has no purchases any more'
);

-- RLS: B's purchase.
select is_empty(
  $$ select 1 from public.card_purchases where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  'A can''t see B''s purchases'
);
select throws_ok(
  $$ insert into public.card_purchases (transaction_id, installments)
     values ('b2000000-0000-0000-0000-000000000001', 12) $$,
  '23514', null,
  'A can''t add installments to B''s transaction'
);
select throws_ok(
  $$ insert into public.card_purchases (transaction_id, user_id, installments)
     values ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 12) $$,
  '42501', null,
  'A can''t set user_id'
);
select is_empty(
  $$ update public.card_purchases set installments = 1
     where transaction_id = 'b2000000-0000-0000-0000-000000000001' returning 1 $$,
  'A can''t change B''s purchase'
);
select is_empty(
  $$ delete from public.card_purchases
     where transaction_id = 'b2000000-0000-0000-0000-000000000001' returning 1 $$,
  'A can''t delete B''s purchase'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.card_purchases $$,
  '42501', null,
  'anon cannot read card purchases'
);

reset role;

select is(
  (select installments from public.card_purchases
   where transaction_id = 'b2000000-0000-0000-0000-000000000001'),
  6,
  'B''s purchase is unchanged'
);

select * from finish();
rollback;
