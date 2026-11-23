-- pgTAP tests for public.transactions and public.account_balances:
-- RLS, grants, ownership/kind/sign rules, derived balances and category deletion.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(30);

-- Signup seeds default categories for both users.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-tx-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-tx-b@test.invalid');

-- Accounts with known ids, created as postgres. Made-up amounts.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Billetera', 'wallet', 'COP', 10000000, '2026-11-01'),          -- 100.000 COP
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Tarjeta', 'credit_card', 'COP', -5000000, '2026-11-01'),        -- owes 50.000 COP
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Vacía', 'cash', 'COP', 0, '2026-11-01'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Cuenta de B', 'wallet', 'COP', 0, '2026-11-01');

-- A category of A's with a known id, so it can be deleted later.
insert into public.categories (id, user_id, name, kind)
values ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'Mascotas', 'expense'),
       ('c0000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'Categoría de B', 'expense');

-- B's transaction and an engine row of A's, created as postgres.
insert into public.transactions (id, user_id, account_id, date, amount_minor, kind)
values ('d0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'b0000000-0000-0000-0000-000000000001', '2026-11-20', -100000, 'expense');
insert into public.transactions (id, user_id, account_id, date, amount_minor, kind, source, engine_key)
values ('d0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'a0000000-0000-0000-0000-000000000002', '2026-11-20', -120000, 'fee', 'engine',
        'test:engine-row');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.transactions'::regclass),
  'RLS is enabled on transactions'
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

select lives_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, category_id, note)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-21', -2500000, 'expense',
             (select id from public.categories where name = 'Mercado'), 'Mercado del mes') $$,
  'a user can record an expense without sending user_id'
);

select is(
  (select user_id from public.transactions where note = 'Mercado del mes'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'user_id defaults to the signed-in user'
);

select is(
  (select source from public.transactions where note = 'Mercado del mes'),
  'user',
  'source defaults to user'
);

select lives_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, category_id)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', 30000000, 'income',
             (select id from public.categories where name = 'Salario')) $$,
  'a user can record an income'
);

select lives_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, category_id)
     values ('a0000000-0000-0000-0000-000000000002', '2026-11-22', -8000000, 'expense',
             'c0000000-0000-0000-0000-000000000001') $$,
  'a user can record a card purchase'
);

select results_eq(
  $$ select note from public.transactions where note is not null $$,
  $$ values ('Mercado del mes') $$,
  'a user only sees their own transactions'
);

-- Balances: opening + sum of transactions.
select results_eq(
  $$ select account_id::text, balance_minor from public.account_balances order by account_id $$,
  $$ values
       ('a0000000-0000-0000-0000-000000000001', '37500000'),  -- 100.000 − 25.000 + 300.000
       ('a0000000-0000-0000-0000-000000000002', '-13120000'), -- −50.000 − 80.000 − 1.200 fee
       ('a0000000-0000-0000-0000-000000000003', '0') $$,     -- no transactions
  'balance = opening balance + sum of transactions, only for the user''s accounts'
);

select lives_ok(
  $$ update public.transactions set amount_minor = -3000000 where note = 'Mercado del mes' $$,
  'a user can edit their own transaction'
);

select is(
  (select balance_minor from public.account_balances
   where account_id = 'a0000000-0000-0000-0000-000000000001'),
  '37000000',
  'the balance follows an edited amount'
);

-- Sign and kind rules.
select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', 5000, 'expense') $$,
  '23514', null,
  'an expense must be negative'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', -5000, 'income') $$,
  '23514', null,
  'an income must be positive'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', 0, 'adjustment') $$,
  '23514', null,
  'an amount cannot be zero'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, category_id)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', -5000, 'expense',
             (select id from public.categories where name = 'Salario')) $$,
  '23514', 'the category kind doesn''t match the transaction',
  'an expense cannot use an income category'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', -5000, 'fee') $$,
  '42501', null,
  'a user cannot create engine kinds (fee)'
);

-- Ownership.
select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind)
     values ('b0000000-0000-0000-0000-000000000001', '2026-11-22', -5000, 'expense') $$,
  '23514', 'account not found',
  'a user cannot post into someone else''s account'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, category_id)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', -5000, 'expense',
             'c0000000-0000-0000-0000-000000000002') $$,
  '23514', 'category not found',
  'a user cannot use someone else''s category'
);

-- Grants.
select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, source, engine_key)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-22', -5000, 'expense',
             'engine', 'x') $$,
  '42501', null,
  'a user cannot set source or engine_key (no column grant)'
);

select is_empty(
  $$ update public.transactions set note = 'hacked'
     where id = 'd0000000-0000-0000-0000-000000000001' returning id $$,
  'a user cannot update someone else''s transaction'
);

select is_empty(
  $$ delete from public.transactions
     where id = 'd0000000-0000-0000-0000-000000000001' returning id $$,
  'a user cannot delete someone else''s transaction'
);

select is_empty(
  $$ delete from public.transactions
     where id = 'd0000000-0000-0000-0000-000000000002' returning id $$,
  'a user cannot delete an engine row'
);

-- Locks on accounts and categories that have transactions.
select throws_ok(
  $$ update public.accounts set currency = 'USD'
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514', 'an account with transactions can''t change currency',
  'an account with transactions cannot change currency'
);

select lives_ok(
  $$ update public.accounts set currency = 'USD'
     where id = 'a0000000-0000-0000-0000-000000000003' $$,
  'an account without transactions can still change currency'
);

select throws_ok(
  $$ update public.categories set kind = 'income'
     where id = 'c0000000-0000-0000-0000-000000000001' $$,
  '23514', 'a category with transactions can''t change kind',
  'a category with transactions cannot change kind'
);

-- Deleting a category moves its transactions to "Otros gastos".
select lives_ok(
  $$ delete from public.categories where id = 'c0000000-0000-0000-0000-000000000001' $$,
  'a user can delete a category that has transactions'
);

select is(
  (select c.system_key from public.transactions t
   join public.categories c on c.id = t.category_id
   where t.account_id = 'a0000000-0000-0000-0000-000000000002' and t.kind = 'expense'),
  'other_expense',
  'its transactions move to "Otros gastos"'
);

select lives_ok(
  $$ delete from public.transactions where note = 'Mercado del mes' $$,
  'a user can delete their own transaction'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.transactions $$,
  '42501', null,
  'anon cannot read transactions'
);

select throws_ok(
  $$ select * from public.account_balances $$,
  '42501', null,
  'anon cannot read balances'
);

reset role;

-- Deleting a user removes everything, even with "Otros" going at the same time.
select lives_ok(
  $$ delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'deleting a user with transactions and categories succeeds'
);

select * from finish();
rollback;
