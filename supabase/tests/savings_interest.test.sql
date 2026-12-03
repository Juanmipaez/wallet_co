-- pgTAP tests for the savings-interest job's database side (#37): the
-- engine_key constraint, account_daily_flows and the service_role grants.
-- Made-up data. Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-interest-a@test.invalid');

insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date, engine_settings)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Cajita', 'savings', 'COP', 200000000, '2026-11-01', '{"interest_enabled": true, "day_count": 365}');

insert into public.account_rates (user_id, account_id, rate_ea, effective_from)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 0.0935, '2026-11-01');

-- A user's deposit and withdrawal on 11-02 (the withdrawal from an exempt
-- account pays no GMF, so the day's flow is exactly their sum).
insert into public.transactions (user_id, account_id, date, amount_minor, kind, category_id)
select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', '2026-11-02', v.amount, v.kind::public.tx_kind,
       (select c.id from public.categories c
        where c.user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and c.system_key = v.key)
from (values (5000000, 'income', 'other_income'), (-1000000, 'expense', 'other_expense')) as v(amount, kind, key);

-- ---------------------------------------------------------------------------
-- engine_key: a plain unique constraint, same meaning as the old partial index
-- ---------------------------------------------------------------------------
select col_is_unique('public', 'transactions', array['account_id', 'engine_key']::name[],
  'transactions has unique (account_id, engine_key)');
select is(
  (select count(*)::int from pg_indexes
   where schemaname = 'public' and tablename = 'transactions' and indexdef ilike '%engine_key%where%'),
  0, 'no partial index on engine_key');

-- ---------------------------------------------------------------------------
-- As the job: service_role
-- ---------------------------------------------------------------------------
set local role service_role;

-- What the job reads.
select lives_ok($$ select id, opening_balance_minor::text, engine_settings from public.accounts $$,
  'service_role reads accounts');
select lives_ok($$ select rate_ea::text, effective_from from public.account_rates $$,
  'service_role reads account_rates');
select lives_ok($$ select user_id, timezone from public.profiles $$, 'service_role reads profiles');
select lives_ok($$ select id from public.categories where system_key = 'savings_interest' $$,
  'service_role reads categories');

-- Posting a day, the way the API's "insert, skip duplicates" does.
prepare post_day(date, bigint) as
  insert into public.transactions
    (user_id, account_id, date, amount_minor, kind, category_id, source, engine_key)
  values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', $1, $2, 'interest',
     (select c.id from public.categories c
      where c.user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and c.system_key = 'savings_interest'),
     'engine', 'interest:' || $1)
  on conflict (account_id, engine_key) do nothing;

select lives_ok($$ execute post_day('2026-11-01', 48983) $$, 'service_role posts a day of interest');
select lives_ok($$ execute post_day('2026-11-01', 99999) $$, 'posting the same day again is skipped, not an error');
select is(
  (select array_agg(amount_minor) from public.transactions where engine_key = 'interest:2026-11-01'),
  array[48983::bigint], 'the first posting stays as it was');

select throws_ok(
  $$ insert into public.transactions
       (user_id, account_id, date, amount_minor, kind, category_id, source, engine_key)
     select user_id, account_id, date, 1, kind, category_id, source, engine_key
     from public.transactions where engine_key = 'interest:2026-11-01' $$,
  '23505', null, 'a plain duplicate engine_key is still rejected');

select lives_ok($$ execute post_day('2026-11-02', 49000) $$, 'service_role posts the next day');

select results_eq(
  $$ select date::text, flow_minor, interest_minor
     from public.account_daily_flows('a0000000-0000-0000-0000-000000000001') $$,
  $$ values ('2026-11-01', '0', '48983'), ('2026-11-02', '4000000', '49000') $$,
  'account_daily_flows: one row per day, oldest first, interest apart, sums as text');

-- What the job may not do.
select throws_ok(
  $$ update public.transactions set amount_minor = 1 where engine_key = 'interest:2026-11-01' $$,
  '42501', null, 'service_role can''t rewrite a posting');
select throws_ok(
  $$ delete from public.transactions where engine_key = 'interest:2026-11-01' $$,
  '42501', null, 'service_role can''t delete a posting');
select throws_ok(
  $$ update public.accounts set name = 'x' $$,
  '42501', null, 'service_role can''t change accounts');

reset role;

-- ---------------------------------------------------------------------------
-- Users can't call the job's function
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);
select throws_ok(
  $$ select * from public.account_daily_flows('a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'authenticated can''t call account_daily_flows');
reset role;

set local role anon;
select throws_ok(
  $$ select * from public.account_daily_flows('a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'anon can''t call account_daily_flows');
reset role;

-- And users still can't write interest themselves (RLS, #20).
set local role authenticated;
select throws_ok(
  $$ insert into public.transactions (account_id, date, amount_minor, kind)
     values ('a0000000-0000-0000-0000-000000000001', '2026-11-03', 100, 'interest') $$,
  '42501', null, 'a user can''t post interest');
reset role;

select * from finish();
rollback;
