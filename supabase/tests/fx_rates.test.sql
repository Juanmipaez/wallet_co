-- pgTAP tests for fx_rates (#23): checks, who may read and write, and
-- fx_rates_on (latest rate on or before a day). Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(16);

-- Start from an empty table: a local DB may hold rates fetched by the cron
-- route. Rolled back at the end like everything else.
delete from public.fx_rates;

-- Made-up rates. COP has a gap on 11-22 and 11-23; EUR stops on 11-20.
insert into public.fx_rates (date, quote, rate_per_usd, source) values
  ('2026-11-20', 'COP', 4000.5, 'trm'),
  ('2026-11-21', 'COP', 4010.25, 'trm'),
  ('2026-11-24', 'COP', 4020, 'trm'),
  ('2026-11-19', 'EUR', 0.9, 'ecb'),
  ('2026-11-20', 'EUR', 0.91, 'ecb');

-- ---------------------------------------------------------------------------
-- Structure and checks (as the postgres superuser)
-- ---------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.fx_rates'::regclass),
  'RLS is enabled on fx_rates'
);

select throws_ok(
  $$ insert into public.fx_rates (date, quote, rate_per_usd, source) values ('2026-11-20', 'USD', 1, 'ecb') $$,
  '23514', null,
  'USD is never stored (it is always 1)'
);

select throws_ok(
  $$ insert into public.fx_rates (date, quote, rate_per_usd, source) values ('2026-11-20', 'MXN', 0, 'ecb') $$,
  '23514', null,
  'a rate must be positive'
);

select throws_ok(
  $$ insert into public.fx_rates (date, quote, rate_per_usd, source) values ('2026-11-20', 'mxn', 18, 'ecb') $$,
  '23514', null,
  'quote must be an upper-case ISO code'
);

select throws_ok(
  $$ insert into public.fx_rates (date, quote, rate_per_usd, source) values ('2026-11-20', 'MXN', 18, 'other') $$,
  '23514', null,
  'source must be trm or ecb'
);

select throws_ok(
  $$ insert into public.fx_rates (date, quote, rate_per_usd, source) values ('2026-11-20', 'COP', 4000, 'trm') $$,
  '23505', null,
  'one rate per day and currency'
);

-- ---------------------------------------------------------------------------
-- fx_rates_on
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select quote::text, date, rate_per_usd from public.fx_rates_on('2026-11-24') order by quote $$,
  $$ values ('COP', '2026-11-24'::date, '4020.0000000000'), ('EUR', '2026-11-20'::date, '0.9100000000') $$,
  'fx_rates_on gives each currency''s latest rate on or before the day'
);

select results_eq(
  $$ select quote::text, date from public.fx_rates_on('2026-11-23') where quote = 'COP' $$,
  $$ values ('COP', '2026-11-21'::date) $$,
  'a day with no rate falls back to the last known one, with its date'
);

select is(
  (select count(*)::int from public.fx_rates_on('2026-11-18')),
  0,
  'no rate before the first known day'
);

-- ---------------------------------------------------------------------------
-- Signed-in user: read only
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'pgtap-fx@test.invalid');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "cccccccc-cccc-cccc-cccc-cccccccccccc", "role": "authenticated"}',
  true
);

select is(
  (select count(*)::int from public.fx_rates),
  5,
  'signed-in users read every rate'
);

select is(
  (select count(*)::int from public.fx_rates_on('2026-11-24')),
  2,
  'signed-in users can call fx_rates_on'
);

select throws_ok(
  $$ insert into public.fx_rates (date, quote, rate_per_usd, source) values ('2026-11-25', 'COP', 1, 'trm') $$,
  '42501', null,
  'signed-in users cannot insert rates'
);

select throws_ok(
  $$ update public.fx_rates set rate_per_usd = 1 where quote = 'COP' $$,
  '42501', null,
  'signed-in users cannot change rates'
);

select throws_ok(
  $$ delete from public.fx_rates $$,
  '42501', null,
  'signed-in users cannot delete rates'
);

-- ---------------------------------------------------------------------------
-- Anonymous: nothing
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.fx_rates $$,
  '42501', null,
  'anon cannot read rates'
);

-- ---------------------------------------------------------------------------
-- service_role (the cron route): upserts
-- ---------------------------------------------------------------------------
reset role;
set local role service_role;

insert into public.fx_rates (date, quote, rate_per_usd, source) values
  ('2026-11-24', 'COP', 4021, 'trm'),
  ('2026-11-25', 'COP', 4030, 'trm')
on conflict (date, quote) do update
  set rate_per_usd = excluded.rate_per_usd, source = excluded.source;

select is(
  (select array_agg(rate_per_usd order by date) from public.fx_rates
    where quote = 'COP' and date >= '2026-11-24'),
  array[4021, 4030]::numeric[],
  'the service role upserts rates (insert new days, update existing ones)'
);

select * from finish();
rollback;
