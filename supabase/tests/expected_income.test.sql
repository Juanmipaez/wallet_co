-- pgTAP tests for expected income (#54): expected_income, its guards,
-- receive_expected_income, and who may see or change what.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(30);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-expected-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-expected-b@test.invalid');

-- Made-up categories.
insert into public.categories (id, user_id, name, kind) values
  ('a4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Freelance pgtap', 'income'),
  ('a4000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mercado pgtap', 'expense'),
  ('b4000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Secreto pgtap', 'income');

-- Made-up accounts.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 0, '2026-11-01'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Dólares', 'wallet', 'USD', 0, '2026-11-01'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Secreta', 'savings', 'COP', 0, '2026-11-01');

insert into public.transactions (id, user_id, account_id, date, amount_minor, kind) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-12-01', -5000000, 'expense'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-12-02', 9000000, 'income'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'b0000000-0000-0000-0000-000000000001', '2026-12-02', 100, 'income');

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

select lives_ok(
  $$ insert into public.expected_income (date, amount_minor, currency, note)
     values ('2026-12-20', 100000000, 'COP', 'Proyecto') $$,
  'A can add expected income with only a date, an amount and a currency'
);

select results_eq(
  $$ select user_id, status, received_tx_id from public.expected_income
     where note = 'Proyecto' $$,
  $$ values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'expected', null::uuid) $$,
  'a new item is the user''s and expected'
);

select lives_ok(
  $$ insert into public.expected_income (date, amount_minor, currency, account_id, category_id, note)
     values ('2026-12-15', 50000, 'USD',
             'a0000000-0000-0000-0000-000000000002', 'a4000000-0000-0000-0000-000000000001', 'Cliente USD') $$,
  'A can add expected income into an account and an income category'
);

select throws_ok(
  $$ insert into public.expected_income (date, amount_minor, currency, account_id)
     values ('2026-12-15', 50000, 'COP', 'a0000000-0000-0000-0000-000000000002') $$,
  '23514', null,
  'the currency must be the account''s'
);

select throws_ok(
  $$ insert into public.expected_income (date, amount_minor, currency, category_id)
     values ('2026-12-15', 50000, 'COP', 'a4000000-0000-0000-0000-000000000002') $$,
  '23514', null,
  'an expense category can''t be expected'
);

select throws_ok(
  $$ insert into public.expected_income (date, amount_minor, currency) values ('2026-12-15', 0, 'COP') $$,
  '23514', null,
  'the amount must be more than 0'
);

select throws_ok(
  $$ insert into public.expected_income (date, amount_minor, currency, status)
     values ('2026-12-15', 100, 'COP', 'received') $$,
  '42501', null,
  'A can''t insert a status'
);

select throws_ok(
  $$ update public.expected_income set user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     where note = 'Proyecto' $$,
  '42501', null,
  'A can''t move an item to another user'
);

-- Edit and cancel
select lives_ok(
  $$ update public.expected_income set amount_minor = 120000000, date = '2026-12-22'
     where note = 'Proyecto' $$,
  'A can edit an item'
);

select lives_ok(
  $$ update public.expected_income set status = 'cancelled'
     where note = 'Cliente USD' $$,
  'A can cancel an item'
);

select throws_ok(
  $$ update public.expected_income set status = 'received'
     where note = 'Cliente USD' $$,
  '23514', null,
  'an item can''t be received without a transaction'
);

select lives_ok(
  $$ update public.expected_income set status = 'expected'
     where note = 'Cliente USD' $$,
  'A can restore a cancelled item'
);

-- Linking directly: only the user's income transactions
select throws_ok(
  $$ update public.expected_income
     set status = 'received', received_tx_id = 'a1000000-0000-0000-0000-000000000001'
     where note = 'Cliente USD' $$,
  '23514', null,
  'an expense can''t receive expected income'
);

select throws_ok(
  $$ update public.expected_income
     set status = 'received', received_tx_id = 'b1000000-0000-0000-0000-000000000001'
     where note = 'Cliente USD' $$,
  '23514', null,
  'another user''s income can''t receive A''s expected income'
);

-- receive_expected_income
select lives_ok(
  $$ select public.receive_expected_income(
       (select id from public.expected_income where note = 'Proyecto'), 'a0000000-0000-0000-0000-000000000001',
       '2026-12-21', 118000000, 'a4000000-0000-0000-0000-000000000001', 'Pago proyecto') $$,
  'A can mark an item received'
);

select results_eq(
  $$ select t.account_id, t.date, t.amount_minor, t.kind::text, t.category_id, t.note, t.source
     from public.expected_income e join public.transactions t on t.id = e.received_tx_id
     where e.note = 'Proyecto' and e.status = 'received' $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, '2026-12-21'::date, 118000000::bigint,
             'income', 'a4000000-0000-0000-0000-000000000001'::uuid, 'Pago proyecto', 'user') $$,
  'receiving creates the income transaction with the amount received and links it'
);

select throws_ok(
  $$ select public.receive_expected_income(
       (select id from public.expected_income where note = 'Proyecto'), 'a0000000-0000-0000-0000-000000000001',
       '2026-12-21', 118000000, null, null) $$,
  'P0002', null,
  'an item can''t be received twice'
);

select throws_ok(
  $$ update public.expected_income set status = 'cancelled'
     where note = 'Proyecto' $$,
  '23514', null,
  'a received item can''t be cancelled while it''s linked'
);

select throws_ok(
  $$ select public.receive_expected_income(
       (select id from public.expected_income where note = 'Cliente USD'), 'a0000000-0000-0000-0000-000000000002',
       '2026-12-21', 50000, 'a4000000-0000-0000-0000-000000000002', null) $$,
  '23514', null,
  'receiving into an expense category fails'
);

select is(
  (select status from public.expected_income where note = 'Cliente USD'),
  'expected',
  'a failed receive changes nothing'
);

select throws_ok(
  $$ select public.receive_expected_income(
       (select id from public.expected_income where note = 'Cliente USD'), 'a0000000-0000-0000-0000-000000000002',
       '2026-12-21', 0, null, null) $$,
  '23514', null,
  'receiving 0 fails'
);

-- Deleting the income transaction makes the item expected again.
select lives_ok(
  $$ delete from public.transactions t
     using public.expected_income e
     where e.note = 'Proyecto' and t.id = e.received_tx_id $$,
  'A can delete the income transaction of a received item'
);

select results_eq(
  $$ select status, received_tx_id from public.expected_income
     where note = 'Proyecto' $$,
  $$ values ('expected', null::uuid) $$,
  'the item is expected again'
);

select lives_ok(
  $$ delete from public.expected_income where note = 'Cliente USD' $$,
  'A can delete an item'
);

-- Keep A's item id for B's tests (B can't look it up).
select set_config('test.item_a', (select id::text from public.expected_income where note = 'Proyecto'), true);

-- ---------------------------------------------------------------------------
-- Signed in as B: sees none of A's expected income
-- ---------------------------------------------------------------------------
select set_config(
  'request.jwt.claims',
  '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}',
  true
);

select is(
  (select count(*)::int from public.expected_income),
  0,
  'B cannot see A''s expected income'
);

select is_empty(
  $$ update public.expected_income set note = 'mine'
     where id = current_setting('test.item_a')::uuid returning id $$,
  'B cannot change A''s expected income'
);

select throws_ok(
  $$ select public.receive_expected_income(
       current_setting('test.item_a')::uuid, 'b0000000-0000-0000-0000-000000000001',
       '2026-12-21', 100, null, null) $$,
  'P0002', null,
  'B cannot receive A''s expected income'
);

select throws_ok(
  $$ insert into public.expected_income (date, amount_minor, currency, account_id)
     values ('2026-12-15', 100, 'COP', 'a0000000-0000-0000-0000-000000000001') $$,
  '23514', null,
  'B cannot expect money into A''s account'
);

-- ---------------------------------------------------------------------------
-- Not signed in
-- ---------------------------------------------------------------------------
reset role;
set local role anon;

select throws_ok(
  $$ select 1 from public.expected_income $$,
  '42501', null,
  'anon cannot read expected income'
);

select throws_ok(
  $$ select public.receive_expected_income(gen_random_uuid(), gen_random_uuid(), '2026-12-01', 1, null, null) $$,
  '42501', null,
  'anon cannot call receive_expected_income'
);

select * from finish();
rollback;
