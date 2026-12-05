-- pgTAP tests for the budget (#52): budget_months, budget_assignments,
-- set_budget_assignment, account_balances_on and who may see or change what.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-budget-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-budget-b@test.invalid');

-- Made-up categories.
insert into public.categories (id, user_id, name, kind) values
  ('a4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mercado pgtap', 'expense'),
  ('a4000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sueldo pgtap', 'income'),
  ('a4000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Antojos pgtap', 'expense'),
  ('b4000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Secreto pgtap', 'expense');

-- Made-up accounts: one opened in November with movements, one opened in December.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 200000000, '2026-11-01'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Billetera', 'wallet', 'USD', 10000, '2026-12-02'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Secreta', 'savings', 'COP', 100, '2026-11-01');

insert into public.transactions (user_id, account_id, date, amount_minor, kind) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001',
   '2026-11-15', -30000000, 'expense'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001',
   '2026-12-01', 400000000, 'income');

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

-- set_budget_assignment
select lives_ok(
  $$ select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000001', 100000000) $$,
  'A can assign money to an expense category'
);

select results_eq(
  $$ select bm.month::text, ba.amount_minor
     from public.budget_assignments ba join public.budget_months bm on bm.id = ba.budget_month_id $$,
  $$ values ('2026-12', 100000000::bigint) $$,
  'the month row and the assignment are created'
);

select lives_ok(
  $$ select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000001', 150000000) $$,
  'A can change an assignment'
);

select results_eq(
  $$ select amount_minor from public.budget_assignments $$,
  $$ values (150000000::bigint) $$,
  'changing an assignment replaces the amount'
);

select is(
  (select count(*)::int from public.budget_months),
  1,
  'changing an assignment reuses the month row'
);

select lives_ok(
  $$ select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000001', 0) $$,
  'A can set an assignment to 0'
);

select is(
  (select count(*)::int from public.budget_assignments),
  0,
  'an assignment of 0 deletes the row'
);

select is(
  (select count(*)::int from public.budget_months),
  1,
  'the month row stays: it marks where the budget starts'
);

select throws_ok(
  $$ select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000001', -1) $$,
  '23514', null,
  'an assignment can''t be negative'
);

select throws_ok(
  $$ select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000002', 1000) $$,
  '23514', null,
  'money can''t be assigned to an income category'
);

select throws_ok(
  $$ select public.set_budget_assignment('2026-12', 'b4000000-0000-0000-0000-000000000001', 1000) $$,
  '23514', null,
  'money can''t be assigned to another user''s category'
);

select throws_ok(
  $$ select public.set_budget_assignment('2026-13', 'a4000000-0000-0000-0000-000000000001', 1000) $$,
  '23514', null,
  'the month must be a real YYYY-MM month'
);

select throws_ok(
  $$ update public.budget_assignments set user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  '42501', null,
  'A cannot change an assignment''s owner'
);

-- Editing a category's kind away from expense gives its money back.
select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000003', 5000000);
update public.categories set kind = 'income' where id = 'a4000000-0000-0000-0000-000000000003';

select is(
  (select count(*)::int from public.budget_assignments
   where category_id = 'a4000000-0000-0000-0000-000000000003'),
  0,
  'a category that becomes income loses its assignments'
);

-- Deleting a category deletes its assignments.
select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000001', 7000000);
delete from public.categories where id = 'a4000000-0000-0000-0000-000000000001';

select is(
  (select count(*)::int from public.budget_assignments),
  0,
  'deleting a category deletes its assignments'
);

-- account_balances_on
select results_eq(
  $$ select account_id, currency::text, balance_minor from public.account_balances_on('2026-11-30') $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'COP', '170000000') $$,
  'balances at the end of a day: only accounts opened by then, movements up to that day'
);

select results_eq(
  $$ select account_id, balance_minor from public.account_balances_on('2026-12-02') order by account_id $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, '570000000'),
            ('a0000000-0000-0000-0000-000000000002'::uuid, '10000') $$,
  'later days include later movements and accounts'
);

-- ---------------------------------------------------------------------------
-- Signed in as B: sees none of A's budget
-- ---------------------------------------------------------------------------
select public.set_budget_assignment('2026-12', 'a4000000-0000-0000-0000-000000000003', 0);

select set_config(
  'request.jwt.claims',
  '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}',
  true
);

select is(
  (select count(*)::int from public.budget_months),
  0,
  'B cannot see A''s budget months'
);

select is_empty(
  $$ select 1 from public.account_balances_on('2026-11-30')
     where account_id = 'a0000000-0000-0000-0000-000000000001' $$,
  'B cannot see A''s balances'
);

select lives_ok(
  $$ select public.set_budget_assignment('2026-12', 'b4000000-0000-0000-0000-000000000001', 1000) $$,
  'B can assign in the same month as A'
);

select is(
  (select count(*)::int from public.budget_assignments),
  1,
  'B sees only their own assignment'
);

select throws_ok(
  $$ insert into public.budget_assignments (budget_month_id, category_id, amount_minor)
     select bm.id, 'a4000000-0000-0000-0000-000000000003'::uuid, 1000
     from public.budget_months bm $$,
  '23514', null,
  'B cannot assign to A''s category'
);

-- ---------------------------------------------------------------------------
-- Not signed in
-- ---------------------------------------------------------------------------
reset role;
set local role anon;

select throws_ok(
  $$ select 1 from public.budget_assignments $$,
  '42501', null,
  'anon cannot read budget assignments'
);

select throws_ok(
  $$ select public.set_budget_assignment('2026-12', gen_random_uuid(), 1) $$,
  '42501', null,
  'anon cannot call set_budget_assignment'
);

select * from finish();
rollback;
