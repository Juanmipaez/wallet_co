-- pgTAP tests for transfers (#21, #23): create_transfer / update_transfer, the pair
-- check (both legs always together) and who may call what. Everything rolls back.
--
-- The pair check is deferred to commit. Tests run inside one transaction, so
-- `set constraints … immediate` makes it fire at the end of each statement.
begin;

create extension if not exists pgtap with schema extensions;

select plan(37);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-transfer-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-transfer-b@test.invalid');

-- Made-up accounts and amounts.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Billetera', 'wallet', 'COP', 50000000, '2026-11-01'),           -- 500.000 COP
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Tarjeta', 'credit_card', 'COP', -20000000, '2026-11-01'),        -- owes 200.000 COP
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 0, '2026-11-01'),
  ('a0000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Dólares', 'savings', 'USD', 0, '2026-11-01'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Cuenta de B', 'wallet', 'COP', 0, '2026-11-01');

set constraints public.transactions_transfer_pair immediate;

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

-- Pay 150.000 of the card from the wallet.
create temporary table pay (group_id uuid) on commit drop;
grant all on pay to authenticated;
insert into pay
select public.create_transfer(
  'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
  15000000, 15000000, null, '2026-11-20', 'Pago tarjeta');

select is(
  (select count(*)::int from public.transactions where transfer_group_id = (select group_id from pay)),
  2,
  'create_transfer writes two legs with the same group'
);

select is(
  (select array_agg(amount_minor order by amount_minor) from public.transactions
    where transfer_group_id = (select group_id from pay)),
  array[-15000000, 15000000]::bigint[],
  'one leg goes out and the other comes in, for the same amount'
);

select ok(
  (select bool_and(kind = 'transfer' and category_id is null and note = 'Pago tarjeta'
                   and date = '2026-11-20' and user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
     from public.transactions where transfer_group_id = (select group_id from pay)),
  'both legs are transfers of the caller, with no category and the same date and note'
);

select is(
  (select array_agg(balance_minor order by account_id) from public.account_balances
    where account_id in ('a0000000-0000-0000-0000-000000000001',
                         'a0000000-0000-0000-0000-000000000002')),
  array['35000000', '-5000000'],
  'both balances move: the wallet down, the card debt down'
);

select is(
  (select c.account_id from public.transactions t, public.transfer_counterpart(t) c
    where t.transfer_group_id = (select group_id from pay) and t.amount_minor < 0),
  'a0000000-0000-0000-0000-000000000002'::uuid,
  'transfer_counterpart finds the other leg'
);

-- Edit: 120.000 from Ahorros instead, a day later.
select ok(
  public.update_transfer((select group_id from pay),
    'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002',
    12000000, 12000000, null, '2026-11-21', null),
  'update_transfer reports it found the transfer'
);

select is(
  (select array_agg(account_id::text || ' ' || amount_minor || ' ' || date order by amount_minor)
     from public.transactions where transfer_group_id = (select group_id from pay)),
  array['a0000000-0000-0000-0000-000000000003 -12000000 2026-11-21',
        'a0000000-0000-0000-0000-000000000002 12000000 2026-11-21'],
  'update_transfer rewrites both legs together'
);

select is(
  (select count(*)::int from public.transactions
    where transfer_group_id = (select group_id from pay) and note is not null),
  0,
  'update_transfer can clear the note'
);

select is(
  public.update_transfer('f0000000-0000-0000-0000-000000000000',
    'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
    100, 100, null, '2026-11-21'),
  false,
  'update_transfer returns false for a transfer that does not exist'
);

-- Half-written transfers are rejected.
select throws_ok(
  $$ delete from public.transactions
      where transfer_group_id = (select group_id from pay) and amount_minor < 0 $$,
  '23514', null,
  'deleting only one leg is rejected'
);

select throws_ok(
  $$ update public.transactions set amount_minor = 999
      where transfer_group_id = (select group_id from pay) and amount_minor > 0 $$,
  '23514', null,
  'changing the amount of only one leg is rejected'
);

select throws_ok(
  $$ update public.transactions set date = '2026-11-22'
      where transfer_group_id = (select group_id from pay) and amount_minor > 0 $$,
  '23514', null,
  'changing the date of only one leg is rejected'
);

select throws_ok(
  $$ update public.transactions set kind = 'income'
      where transfer_group_id = (select group_id from pay) and amount_minor > 0 $$,
  '23514', null,
  'a leg cannot turn into an income'
);

select throws_ok(
  $$ update public.transactions
        set category_id = (select id from public.categories where system_key = 'other_income')
      where transfer_group_id = (select group_id from pay) and amount_minor > 0 $$,
  '23514', null,
  'a transfer leg cannot have a category'
);

-- Invalid transfers.
select throws_ok(
  $$ select public.create_transfer('a0000000-0000-0000-0000-000000000001',
       'a0000000-0000-0000-0000-000000000001', 100, 100, null, '2026-11-20') $$,
  '23514', null,
  'a transfer to the same account is rejected'
);

select throws_ok(
  $$ select public.create_transfer('a0000000-0000-0000-0000-000000000001',
       'a0000000-0000-0000-0000-000000000003', 100, 99, null, '2026-11-20') $$,
  '23514', null,
  'a same-currency transfer whose legs do not cancel out is rejected'
);

select throws_ok(
  $$ select public.create_transfer('a0000000-0000-0000-0000-000000000001',
       'a0000000-0000-0000-0000-000000000003', 100, 100, 1, '2026-11-20') $$,
  '23514', null,
  'a same-currency transfer with an exchange rate is rejected'
);

select throws_ok(
  $$ select public.create_transfer('a0000000-0000-0000-0000-000000000001',
       'a0000000-0000-0000-0000-000000000004', 100000000, 27839, null, '2026-11-20') $$,
  '23514', null,
  'a cross-currency transfer without an exchange rate is rejected'
);

select throws_ok(
  $$ select public.create_transfer('a0000000-0000-0000-0000-000000000001',
       'a0000000-0000-0000-0000-000000000002', 0, 0, null, '2026-11-20') $$,
  '23514', null,
  'a transfer of zero is rejected'
);

select throws_ok(
  $$ select public.create_transfer('a0000000-0000-0000-0000-000000000001',
       'b0000000-0000-0000-0000-000000000001', 100, 100, null, '2026-11-20') $$,
  '23514', null,
  'a transfer into another user''s account is rejected'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, transfer_group_id)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-20', -100, 'transfer',
             gen_random_uuid()) $$,
  '23514', null,
  'a lone transfer leg is rejected'
);

-- Deleting the whole group in one statement works and restores the balances.
select lives_ok(
  $$ delete from public.transactions where transfer_group_id = (select group_id from pay) $$,
  'deleting both legs together works'
);

select is(
  (select array_agg(balance_minor order by account_id) from public.account_balances
    where account_id in ('a0000000-0000-0000-0000-000000000002',
                         'a0000000-0000-0000-0000-000000000003')),
  array['-20000000', '0'],
  'deleting the transfer restores both balances'
);

-- Cross-currency (#23): 1.000.000 COP from the wallet become US$ 278,39.
-- Each leg keeps its own currency's amount; both store the implied rate
-- (USD per 1 COP = 278,39 / 1.000.000).
delete from pay;
insert into pay
select public.create_transfer(
  'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004',
  100000000, 27839, 0.00027839, '2026-11-20');

select is(
  (select array_agg(account_id::text || ' ' || amount_minor || ' ' || fx_rate order by amount_minor)
     from public.transactions where transfer_group_id = (select group_id from pay)),
  array['a0000000-0000-0000-0000-000000000001 -100000000 0.0002783900',
        'a0000000-0000-0000-0000-000000000004 27839 0.0002783900'],
  'a cross-currency transfer stores each leg in its own currency and the same rate'
);

select is(
  (select array_agg(balance_minor order by account_id) from public.account_balances
    where account_id in ('a0000000-0000-0000-0000-000000000001',
                         'a0000000-0000-0000-0000-000000000004')),
  array['-50000000', '27839'],
  'both balances move by their own leg'
);

select throws_ok(
  $$ update public.transactions set fx_rate = 0.0003
      where transfer_group_id = (select group_id from pay) and amount_minor > 0 $$,
  '23514', null,
  'changing the rate of only one leg is rejected'
);

-- Edit: the bank credited US$ 280,00 instead.
select ok(
  public.update_transfer((select group_id from pay),
    'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004',
    100000000, 28000, 0.00028, '2026-11-20'),
  'update_transfer rewrites a cross-currency transfer'
);

select is(
  (select array_agg(amount_minor || ' ' || fx_rate order by amount_minor)
     from public.transactions where transfer_group_id = (select group_id from pay)),
  array['-100000000 0.0002800000', '28000 0.0002800000'],
  'both legs get the new amounts and rate'
);

-- Edit: it was a same-currency transfer after all; the rate goes away.
select ok(
  public.update_transfer((select group_id from pay),
    'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
    5000000, 5000000, null, '2026-11-20'),
  'update_transfer turns a cross-currency transfer into a same-currency one'
);

select is(
  (select count(*)::int from public.transactions
    where transfer_group_id = (select group_id from pay) and fx_rate is null),
  2,
  'a same-currency transfer has no rate on either leg'
);

select lives_ok(
  $$ delete from public.transactions where transfer_group_id = (select group_id from pay) $$,
  'deleting the cross-currency transfer works'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, category_id, fx_rate)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-20', -100, 'expense',
             (select id from public.categories where system_key = 'other_expense'), 1) $$,
  '23514',
  'new row for relation "transactions" violates check constraint "transactions_fx_rate_only_on_transfers"',
  'only transfer legs can have an exchange rate'
);

-- ---------------------------------------------------------------------------
-- Signed in as B (A makes one more transfer first)
-- ---------------------------------------------------------------------------
delete from pay;
insert into pay
select public.create_transfer(
  'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
  100000, 100000, null, '2026-11-20');

select set_config(
  'request.jwt.claims',
  '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}',
  true
);

select is(
  public.update_transfer(
    (select group_id from pay),
    'b0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001',
    100, 100, null, '2026-11-20'),
  false,
  'B cannot edit A''s transfer: it looks missing'
);

select is(
  (select count(*)::int from public.transactions t, public.transfer_counterpart(t) c),
  0,
  'B sees no transfer legs, nor their counterparts'
);

select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind, transfer_group_id)
     values ('b0000000-0000-0000-0000-000000000001', '2026-11-20', 100, 'transfer',
             (select group_id from pay)) $$,
  '23514', null,
  'B cannot join a leg to A''s transfer group'
);

-- ---------------------------------------------------------------------------
-- Not signed in
-- ---------------------------------------------------------------------------
reset role;
set local role anon;

select throws_ok(
  $$ select public.create_transfer('a0000000-0000-0000-0000-000000000001',
       'a0000000-0000-0000-0000-000000000003', 100, 100, null, '2026-11-20') $$,
  '42501', null,
  'anon cannot call create_transfer'
);

select throws_ok(
  $$ select public.update_transfer(gen_random_uuid(), 'a0000000-0000-0000-0000-000000000001',
       'a0000000-0000-0000-0000-000000000003', 100, 100, null, '2026-11-20') $$,
  '42501', null,
  'anon cannot call update_transfer'
);

select * from finish();
rollback;
