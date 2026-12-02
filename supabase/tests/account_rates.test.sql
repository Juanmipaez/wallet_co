-- pgTAP tests for account_rates and engine_settings (#35): who may see or
-- change rates, the checks on them, and the engine_settings column.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-rates-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-rates-b@test.invalid');

-- Made-up accounts and rates.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Cajita', 'savings', 'COP', 0, '2026-11-01'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Tarjeta', 'credit_card', 'COP', 0, '2026-11-01'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'Cuenta de B', 'savings', 'COP', 0, '2026-11-01');

insert into public.account_rates (id, user_id, account_id, rate_ea, effective_from) values
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'b0000000-0000-0000-0000-000000000001', 0.10, '2026-11-01');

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
  $$ insert into public.account_rates (account_id, rate_ea, effective_from)
     values ('a0000000-0000-0000-0000-000000000001', 0.0935, '2026-11-01') $$,
  'A can add a rate to their account'
);

select is(
  (select user_id from public.account_rates where account_id = 'a0000000-0000-0000-0000-000000000001' and effective_from = '2026-11-01'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'user_id comes from the session'
);

select is(
  (select rate_ea from public.account_rates where account_id = 'a0000000-0000-0000-0000-000000000001' and effective_from = '2026-11-01'),
  0.09350000::numeric,
  'the rate is stored exactly'
);

select throws_ok(
  $$ insert into public.account_rates (account_id, rate_ea, effective_from)
     values ('a0000000-0000-0000-0000-000000000001', 0.11, '2026-11-01') $$,
  '23505', null,
  'one rate per account and date'
);

select lives_ok(
  $$ insert into public.account_rates (account_id, rate_ea, effective_from)
     values ('a0000000-0000-0000-0000-000000000001', 0.11, '2026-11-01')
     on conflict (account_id, effective_from) do update
     set account_id = excluded.account_id, rate_ea = excluded.rate_ea,
         effective_from = excluded.effective_from $$,
  'A can upsert the rate of a date (every column in the SET, as PostgREST does)'
);

select is(
  (select rate_ea from public.account_rates where account_id = 'a0000000-0000-0000-0000-000000000001' and effective_from = '2026-11-01'),
  0.11000000::numeric,
  'the upsert replaced the rate'
);

select throws_ok(
  $$ insert into public.account_rates (account_id, rate_ea, effective_from)
     values ('a0000000-0000-0000-0000-000000000001', -0.01, '2026-12-01') $$,
  '23514', null,
  'a rate can''t be negative'
);

select throws_ok(
  $$ insert into public.account_rates (account_id, rate_ea, effective_from)
     values ('a0000000-0000-0000-0000-000000000001', 1.5, '2026-12-01') $$,
  '23514', null,
  'a rate can''t be over 100 % E.A.'
);

select throws_ok(
  $$ insert into public.account_rates (account_id, rate_ea, effective_from)
     values ('b0000000-0000-0000-0000-000000000001', 0.2, '2026-12-01') $$,
  '23514', 'account not found',
  'A can''t add a rate to B''s account'
);

select throws_ok(
  $$ insert into public.account_rates (user_id, account_id, rate_ea, effective_from)
     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
             'b0000000-0000-0000-0000-000000000001', 0.2, '2026-12-01') $$,
  '42501', null,
  'A can''t set user_id'
);

select throws_ok(
  $$ update public.account_rates set account_id = 'b0000000-0000-0000-0000-000000000001'
     where account_id = 'a0000000-0000-0000-0000-000000000001' and effective_from = '2026-11-01' $$,
  '23514', 'account not found',
  'A can''t move a rate to B''s account'
);

select is_empty(
  $$ select 1 from public.account_rates where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  'A can''t see B''s rates'
);

select is_empty(
  $$ update public.account_rates set rate_ea = 0.5
     where id = 'b1000000-0000-0000-0000-000000000001' returning 1 $$,
  'A can''t change B''s rate'
);

select is_empty(
  $$ delete from public.account_rates
     where id = 'b1000000-0000-0000-0000-000000000001' returning 1 $$,
  'A can''t delete B''s rate'
);

select lives_ok(
  $$ delete from public.account_rates where account_id = 'a0000000-0000-0000-0000-000000000001' and effective_from = '2026-11-01' $$,
  'A can delete their rate'
);

-- engine_settings: user-editable, but always a JSON object.
select lives_ok(
  $$ update public.accounts set engine_settings = '{"statement_day": 30, "due_day": 15}'
     where id = 'a0000000-0000-0000-0000-000000000002' $$,
  'A can save engine settings'
);

select throws_ok(
  $$ update public.accounts set engine_settings = '[]'
     where id = 'a0000000-0000-0000-0000-000000000002' $$,
  '23514', null,
  'engine settings must be a JSON object'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.account_rates $$,
  '42501', null,
  'anon cannot read rates'
);

reset role;

select is(
  (select rate_ea from public.account_rates where id = 'b1000000-0000-0000-0000-000000000001'),
  0.10000000::numeric,
  'B''s rate is unchanged'
);

-- Rates go with their account.
delete from public.accounts where id = 'b0000000-0000-0000-0000-000000000001';
select is_empty(
  $$ select 1 from public.account_rates where id = 'b1000000-0000-0000-0000-000000000001' $$,
  'deleting an account deletes its rates'
);

select * from finish();
rollback;
