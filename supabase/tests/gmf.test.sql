-- pgTAP tests for GMF, the 4×1000 (#36): the transactions_gmf trigger, the
-- gmf_exempt rules on accounts and category_usage ignoring engine rows.
-- Same fixtures as src/lib/finance/gmf.test.ts. Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(32);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-gmf-a@test.invalid');

-- Made-up accounts: one that pays GMF, one exempt, one in USD.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date, gmf_exempt)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 100000000, '2026-11-01', false),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Exenta', 'savings', 'COP', 0, '2026-11-01', true),
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Dólares', 'savings', 'USD', 0, '2026-11-01', true);

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

-- Helpers: the fee of an outflow, by its note.
create temporary view fee as
select o.note, f.id, f.account_id, f.date, f.amount_minor, f.kind, f.source, f.engine_key,
       (select c.system_key from public.categories c where c.id = f.category_id) as system_key
from public.transactions o
join public.transactions f on f.parent_tx_id = o.id;
grant select on fee to authenticated;

-- An expense of 100.000 COP from the account that pays GMF.
insert into public.transactions (account_id, date, amount_minor, kind, category_id, note)
values ('a0000000-0000-0000-0000-000000000001', '2026-11-20', -10000000, 'expense',
        (select id from public.categories where kind = 'expense' and not is_system limit 1), 'mercado');

select is(
  (select amount_minor from fee where note = 'mercado'), -40000::bigint,
  '100.000 COP pays 400 COP of GMF'
);
select is(
  (select balance_minor from public.account_balances
   where account_id = 'a0000000-0000-0000-0000-000000000001'),
  '89960000',
  'the balance drops 100.400 (1.000.000 − 100.000 − 400)'
);
select results_eq(
  $$ select kind::text, source, date, system_key from fee where note = 'mercado' $$,
  $$ values ('fee', 'engine', '2026-11-20'::date, 'interest_fees') $$,
  'the fee is an engine row in Intereses y comisiones, dated like the outflow'
);
select is(
  (select engine_key from fee where note = 'mercado'),
  'gmf:' || (select id from public.transactions where note = 'mercado'),
  'engine_key is gmf:<outflow id>'
);

-- Rounding up to the minor unit: 1.234,01 COP → 493,604 → 494 minor.
insert into public.transactions (account_id, date, amount_minor, kind, note)
values ('a0000000-0000-0000-0000-000000000001', '2026-11-20', -123401, 'adjustment', 'ajuste');
select is_empty($$ select 1 from fee where note = 'ajuste' $$, 'adjustments don''t pay GMF');
update public.transactions set kind = 'expense',
  category_id = (select id from public.categories where kind = 'expense' and not is_system limit 1)
where note = 'ajuste';
select is(
  (select amount_minor from fee where note = 'ajuste'), -494::bigint,
  'the fee rounds up to the minor unit (and appears when the kind becomes expense)'
);

-- Editing the outflow.
update public.transactions set amount_minor = -5000000 where note = 'mercado';
select is((select amount_minor from fee where note = 'mercado'), -20000::bigint,
  'changing the amount updates the fee');

update public.transactions set date = '2026-11-21' where note = 'mercado';
select is((select date from fee where note = 'mercado'), '2026-11-21'::date,
  'changing the date moves the fee');

select is((select count(*)::int from fee where note = 'mercado'), 1,
  'edits update the fee in place: still one fee');

update public.transactions set note = 'mercado' where note = 'mercado';
select is((select count(*)::int from fee where note = 'mercado'), 1,
  'saving again changes nothing (idempotent)');

update public.transactions set account_id = 'a0000000-0000-0000-0000-000000000002'
where note = 'mercado';
select is_empty($$ select 1 from fee where note = 'mercado' $$,
  'moving the outflow to an exempt account removes the fee');

update public.transactions set account_id = 'a0000000-0000-0000-0000-000000000001'
where note = 'mercado';
select is((select account_id from fee where note = 'mercado'),
  'a0000000-0000-0000-0000-000000000001'::uuid,
  'moving it back brings the fee back');

update public.transactions set amount_minor = 5000000, kind = 'income',
  category_id = (select id from public.categories where kind = 'income' and not is_system limit 1)
where note = 'mercado';
select is_empty($$ select 1 from fee where note = 'mercado' $$,
  'an outflow that becomes income loses its fee');

-- Changing gmf_exempt applies from then on.
update public.transactions set amount_minor = -10000000, kind = 'expense',
  category_id = (select id from public.categories where kind = 'expense' and not is_system limit 1)
where note = 'mercado';
update public.accounts set gmf_exempt = true where id = 'a0000000-0000-0000-0000-000000000001';
select is((select count(*)::int from fee where note = 'mercado'), 1,
  'marking the account exempt keeps the fees it already has');
update public.transactions set note = 'mercado (editado)' where note = 'mercado';
select is((select count(*)::int from fee where note = 'mercado (editado)'), 1,
  'editing only the note of an old outflow leaves its fee alone');
update public.accounts set gmf_exempt = false where id = 'a0000000-0000-0000-0000-000000000001';

-- Exempt and foreign-currency accounts, income.
insert into public.transactions (account_id, date, amount_minor, kind, note) values
  ('a0000000-0000-0000-0000-000000000002', '2026-11-20', -10000000, 'expense', 'exenta'),
  ('a0000000-0000-0000-0000-000000000003', '2026-11-20', -10000, 'expense', 'usd'),
  ('a0000000-0000-0000-0000-000000000001', '2026-11-20', 10000000, 'income', 'sueldo');
select is_empty($$ select 1 from fee where note in ('exenta', 'usd', 'sueldo') $$,
  'no fee from exempt or USD accounts, nor on income');

-- Transfers: only the outgoing leg, from the paying account.
select public.create_transfer('a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002', 2000000, 2000000, null, '2026-11-22', 'a exenta');
select results_eq(
  $$ select f.amount_minor, f.account_id from fee f where f.note = 'a exenta' $$,
  $$ values (-8000::bigint, 'a0000000-0000-0000-0000-000000000001'::uuid) $$,
  'a transfer pays GMF once, on the outgoing leg'
);

select public.create_transfer('a0000000-0000-0000-0000-000000000002',
  'a0000000-0000-0000-0000-000000000001', 2000000, 2000000, null, '2026-11-22', 'desde exenta');
select is_empty($$ select 1 from fee where note = 'desde exenta' $$,
  'money coming into the paying account pays nothing');

select public.create_transfer('a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000003', 4000000, 1000, 0.00025, '2026-11-22', 'a dólares');
select is((select amount_minor from fee where note = 'a dólares'), -16000::bigint,
  'a cross-currency transfer pays GMF on its COP leg');

-- Users can't touch the fee itself.
select is_empty(
  $$ update public.transactions set amount_minor = -1
     where engine_key = 'gmf:' || (select id from public.transactions where note = 'a exenta' and amount_minor < 0)
     returning 1 $$,
  'A can''t edit a fee'
);
select is_empty(
  $$ delete from public.transactions
     where engine_key = 'gmf:' || (select id from public.transactions where note = 'a exenta' and amount_minor < 0)
     returning 1 $$,
  'A can''t delete a fee directly'
);
select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-20', -400, 'fee') $$,
  '42501', null,
  'A can''t write a fee'
);

-- Deleting the outflow deletes its fee (on delete cascade, through RLS).
delete from public.transactions where note = 'mercado (editado)';
select is_empty($$ select 1 from fee where note = 'mercado (editado)' $$,
  'deleting the outflow deletes its fee');
select is(
  (select count(*)::int from public.transactions where engine_key like 'gmf:%'
   and parent_tx_id not in (select id from public.transactions)),
  0,
  'no orphan fees'
);

-- Deleting a transfer deletes the fee of its outgoing leg.
delete from public.transactions where note = 'a exenta';
select is_empty($$ select 1 from public.transactions t where t.amount_minor = -8000 $$,
  'deleting a transfer deletes its fee');

-- gmf_exempt rules on accounts.
select lives_ok(
  $$ update public.accounts set gmf_exempt = false where id = 'a0000000-0000-0000-0000-000000000002' $$,
  'A can mark a COP savings account as paying GMF'
);
select throws_ok(
  $$ update public.accounts set gmf_exempt = false where id = 'a0000000-0000-0000-0000-000000000003' $$,
  '23514', null,
  'a USD account can''t pay GMF'
);
select throws_ok(
  $$ insert into public.accounts (name, type, currency, opening_date, gmf_exempt)
     values ('Visa', 'credit_card', 'COP', '2026-11-01', false) $$,
  '23514', null,
  'a credit card can''t pay GMF'
);
select throws_ok(
  $$ update public.accounts set type = 'cash' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514', null,
  'an account that pays GMF can''t become cash without becoming exempt'
);

-- gmf_fee(transaction): the computed relationship the activity list embeds.
select is(
  (select (public.gmf_fee(t)).amount_minor from public.transactions t where t.note = 'a dólares' and t.amount_minor < 0),
  -16000::bigint,
  'gmf_fee returns an outflow''s fee'
);
select is(
  (select count(*)::int from public.transactions t, public.gmf_fee(t) f where t.note = 'sueldo'),
  0,
  'gmf_fee is empty for a transaction without a fee'
);

-- category_usage counts only what the user recorded.
select is(
  (select use_count from public.category_usage u
   join public.categories c on c.id = u.category_id where c.system_key = 'interest_fees'),
  0,
  'fees don''t count as uses of Intereses y comisiones'
);

reset role;
select * from finish();
rollback;
