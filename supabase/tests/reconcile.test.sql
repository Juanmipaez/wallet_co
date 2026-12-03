-- pgTAP tests for reconcile (#41): reconcile_account and the update policy
-- that keeps reconcile adjustments from being edited. Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

-- Signup seeds the "Ajustes" system categories for both users.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-reconcile-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-reconcile-b@test.invalid');

-- Made-up accounts, created as postgres.
insert into public.accounts
  (id, user_id, name, type, currency, opening_balance_minor, opening_date, archived_at)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 100000000, '2026-11-01', null),     -- 1.000.000 COP
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Tarjeta', 'credit_card', 'COP', -50000000, '2026-11-01', null), -- owes 500.000 COP
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Vieja', 'cash', 'COP', 0, '2026-11-01', now()),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Cuenta de B', 'wallet', 'COP', 0, '2026-11-01', null);

-- An expense of 20.000 on the savings account, so the balance isn't only the opening.
insert into public.transactions (user_id, account_id, date, amount_minor, kind)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001',
        '2026-11-20', -2000000, 'expense');

-- A's timezone, to check "today" is the user's.
update public.profiles set timezone = 'Pacific/Kiritimati'
where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- Reconcile rows of an account, with their category's system key.
create temporary view adjustment as
select t.id, t.account_id, t.date, t.amount_minor, t.kind::text, t.source,
       (select c.system_key from public.categories c where c.id = t.category_id) as system_key
from public.transactions t
where t.source = 'reconcile';
grant select on adjustment to authenticated;

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

-- Savings: the app has 980.000, the bank says 1.030.000 → +50.000.
select is(
  public.reconcile_account('a0000000-0000-0000-0000-000000000001', 103000000),
  5000000::bigint,
  'returns the difference posted (bank − app)'
);
select results_eq(
  $$ select kind, source, amount_minor, system_key from adjustment
     where account_id = 'a0000000-0000-0000-0000-000000000001' $$,
  $$ values ('adjustment', 'reconcile', 5000000::bigint, 'adjustments_in') $$,
  'money in is an adjustment in "Ajustes" (income)'
);
select is(
  (select date from adjustment where account_id = 'a0000000-0000-0000-0000-000000000001'),
  (now() at time zone 'Pacific/Kiritimati')::date,
  'the adjustment is dated today in the user''s timezone'
);
select is(
  (select balance_minor from public.account_balances
   where account_id = 'a0000000-0000-0000-0000-000000000001'),
  '103000000',
  'the balance now matches the bank'
);
select isnt(
  (select last_reconciled_at from public.accounts
   where id = 'a0000000-0000-0000-0000-000000000001'),
  null,
  'the account remembers when it was reconciled'
);

-- Same balance again: nothing to post.
select is(
  public.reconcile_account('a0000000-0000-0000-0000-000000000001', 103000000),
  0::bigint,
  'a difference of 0 returns 0'
);
select is(
  (select count(*) from adjustment where account_id = 'a0000000-0000-0000-0000-000000000001'),
  1::bigint,
  'a difference of 0 posts nothing'
);

-- Card: the app says you owe 500.000, the bank says 520.000 → −20.000.
select is(
  public.reconcile_account('a0000000-0000-0000-0000-000000000002', -52000000),
  -2000000::bigint,
  'owing more on a card posts a negative difference'
);
select results_eq(
  $$ select amount_minor, system_key from adjustment
     where account_id = 'a0000000-0000-0000-0000-000000000002' $$,
  $$ values (-2000000::bigint, 'adjustments_out') $$,
  'money out is an adjustment in "Ajustes" (expense)'
);

-- Rejections.
select throws_ok(
  $$ select public.reconcile_account('b0000000-0000-0000-0000-000000000001', 100) $$,
  'P0002', 'account not found',
  'another user''s account can''t be reconciled'
);
select throws_ok(
  $$ select public.reconcile_account('a0000000-0000-0000-0000-000000000003', 100) $$,
  '23514', 'an archived account can''t be reconciled',
  'an archived account can''t be reconciled'
);
select throws_ok(
  $$ select public.reconcile_account('a0000000-0000-0000-0000-000000000001', null) $$,
  '23514', 'the balance is required',
  'the balance is required'
);

-- A reconcile adjustment can't be edited (the update matches no row)...
update public.transactions set amount_minor = 1
where account_id = 'a0000000-0000-0000-0000-000000000002' and source = 'reconcile';
select is(
  (select amount_minor from adjustment where account_id = 'a0000000-0000-0000-0000-000000000002'),
  -2000000::bigint,
  'a reconcile adjustment can''t be edited'
);
-- ...but user rows still can.
select lives_ok(
  $$ update public.transactions set note = 'editado'
     where account_id = 'a0000000-0000-0000-0000-000000000001' and source = 'user' $$,
  'user rows can still be edited'
);
select is(
  (select note from public.transactions
   where account_id = 'a0000000-0000-0000-0000-000000000001' and source = 'user'),
  'editado',
  'the edit of a user row is saved'
);
-- ...and deleting one undoes it.
delete from public.transactions
where account_id = 'a0000000-0000-0000-0000-000000000002' and source = 'reconcile';
select is_empty(
  $$ select 1 from adjustment where account_id = 'a0000000-0000-0000-0000-000000000002' $$,
  'a reconcile adjustment can be deleted'
);

-- ---------------------------------------------------------------------------
-- Not signed in
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok(
  $$ select public.reconcile_account('a0000000-0000-0000-0000-000000000001', 100) $$,
  '42501', null,
  'anon can''t call reconcile_account'
);

select * from finish();
rollback;
