-- pgTAP tests for account deletion (#78, ADR 0014): delete_my_account removes
-- the caller's auth user and, through the cascades, every row they own,
-- without touching anyone else's. Made-up data. Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(22);

-- Signup creates each user's profile and default categories.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-delete-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-delete-b@test.invalid');

-- A sign-in session for A, to check auth's own rows go too.
insert into auth.sessions (id, user_id)
values ('a9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

-- Made-up accounts, created as postgres.
insert into public.accounts
  (id, user_id, name, type, currency, opening_balance_minor, opening_date, gmf_exempt)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 100000000, '2026-11-01', false),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Tarjeta', 'credit_card', 'COP', 0, '2026-11-01', true),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Cuenta de B', 'savings', 'COP', 0, '2026-11-01', true);

insert into public.account_rates (user_id, account_id, rate_ea, effective_from) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 0.0935, '2026-11-01'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000002', 0.2921, '2026-11-01'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001', 0.10, '2026-11-01');

-- A custom category with a subcategory, besides the system ones.
insert into public.categories (id, user_id, name, kind, parent_id) values
  ('a4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mercado pgtap', 'expense', null),
  ('a4000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Frutas pgtap', 'expense',
   'a4000000-0000-0000-0000-000000000001');

-- An expense from the non-exempt account (posts a GMF row), an income, and a
-- card purchase in 6 installments.
insert into public.transactions (id, user_id, account_id, date, amount_minor, kind, category_id) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-11-20', -10000000, 'expense',
   'a4000000-0000-0000-0000-000000000002'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-11-21', 5000000, 'income',
   (select id from public.categories
    where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and system_key = 'other_income')),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000002', '2026-11-22', -60000000, 'expense',
   'a4000000-0000-0000-0000-000000000001'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'b0000000-0000-0000-0000-000000000001', '2026-11-20', 100, 'income', null);

insert into public.card_purchases (transaction_id, user_id, installments)
values ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 6);

-- An engine row (savings interest), as the nightly job writes it.
insert into public.transactions
  (user_id, account_id, date, amount_minor, kind, category_id, source, engine_key)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', '2026-11-30', 7400,
   'interest',
   (select id from public.categories
    where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and system_key = 'savings_interest'),
   'engine', 'interest:2026-11-30');

insert into public.labels (id, user_id, name) values
  ('a3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Viaje'),
  ('b3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Secreto');
insert into public.transaction_labels (transaction_id, label_id, user_id) values
  ('a1000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  ('b1000000-0000-0000-0000-000000000001', 'b3000000-0000-0000-0000-000000000001',
   'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

-- ---------------------------------------------------------------------------
-- Signed in as A: the rows written through the user's own functions
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

select public.create_transfer('a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002', 2000000, 2000000, null, '2026-11-25', 'Pago tarjeta');
select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000001', 50000000);
insert into public.expected_income (date, amount_minor, currency, account_id)
values ('2026-12-20', 100000000, 'COP', 'a0000000-0000-0000-0000-000000000001');

reset role;

-- Rows per table for a user, read as postgres (no RLS).
create function pg_temp.rows_of(uid uuid)
returns table (tbl text, n int)
language sql
as $$
  select 'profiles', count(*)::int from public.profiles where user_id = uid
  union all select 'accounts', count(*)::int from public.accounts where user_id = uid
  union all select 'account_rates', count(*)::int from public.account_rates where user_id = uid
  union all select 'categories', count(*)::int from public.categories where user_id = uid
  union all select 'transactions', count(*)::int from public.transactions where user_id = uid
  union all select 'card_purchases', count(*)::int from public.card_purchases where user_id = uid
  union all select 'labels', count(*)::int from public.labels where user_id = uid
  union all select 'transaction_labels', count(*)::int from public.transaction_labels where user_id = uid
  union all select 'budget_months', count(*)::int from public.budget_months where user_id = uid
  union all select 'budget_assignments', count(*)::int from public.budget_assignments where user_id = uid
  union all select 'expected_income', count(*)::int from public.expected_income where user_id = uid
$$;

-- The seed really reached every table, so the zeros below mean something.
select is(
  (select count(*)::int from pg_temp.rows_of('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') where n = 0),
  0,
  'before: A has rows in every user table'
);
select ok(
  exists (select 1 from public.transactions
          where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and source = 'engine'
            and kind = 'fee'),
  'before: A has a GMF row'
);
select ok(
  exists (select 1 from public.transactions
          where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and transfer_group_id is not null),
  'before: A has a transfer'
);

create temporary table b_before as
select * from pg_temp.rows_of('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

-- ---------------------------------------------------------------------------
-- Who can call it
-- ---------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.delete_my_account()', 'execute'),
  'anon cannot execute delete_my_account'
);
select ok(
  has_function_privilege('authenticated', 'public.delete_my_account()', 'execute'),
  'authenticated can execute delete_my_account'
);

-- Authenticated role but no user in the token: refused, nothing deleted.
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok(
  $$ select public.delete_my_account() $$,
  '42501', 'not signed in',
  'without a user in the token it refuses'
);
reset role;
select is(
  (select count(*)::int from auth.users
   where id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')),
  2,
  'the refused call deleted nobody'
);

-- ---------------------------------------------------------------------------
-- A deletes their account
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);
select lives_ok($$ select public.delete_my_account() $$, 'A can delete their own account');
reset role;

select is_empty(
  $$ select 1 from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'A''s auth user is gone'
);
select is_empty(
  $$ select 1 from auth.sessions where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'A''s sessions are gone'
);

-- One check per table, so a failure names the table that kept rows.
select is(n, 0, 'after: A has no rows in ' || tbl)
from pg_temp.rows_of('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

select results_eq(
  $$ select tbl, n from pg_temp.rows_of('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') order by tbl $$,
  $$ select tbl, n from b_before order by tbl $$,
  'B''s rows are untouched'
);

select * from finish();
rollback;
