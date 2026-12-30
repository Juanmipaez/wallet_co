-- pgTAP tests for institution_presets (#74): the seeded rows, checks, who may
-- read and write, and the accounts.preset_code foreign key. Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(13);

-- ---------------------------------------------------------------------------
-- Structure, seed and checks (as the postgres superuser)
-- ---------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.institution_presets'::regclass),
  'RLS is enabled on institution_presets'
);

select results_eq(
  $$ select code from public.institution_presets order by sort_order $$,
  $$ values ('bancolombia'), ('nu'), ('bbva'), ('nequi'), ('davivienda') $$,
  'the migration seeds the five Colombian presets, in display order'
);

select is(
  (select count(*)::int from public.institution_presets
    where jsonb_typeof(defaults -> 'products') <> 'array'
       or jsonb_array_length(defaults -> 'products') = 0),
  0,
  'every preset lists at least one product'
);

select is(
  (select count(*)::int from public.institution_presets p,
     jsonb_array_elements(p.defaults -> 'products') product
    where product -> 'engine_settings' ?| array['rate', 'rate_ea', 'statement_day', 'due_day']),
  0,
  'no preset carries rates or per-customer card days'
);

select throws_ok(
  $$ insert into public.institution_presets (code, name, country, color) values ('BAD CODE', 'X', 'CO', '#000000') $$,
  '23514', null,
  'a code is lower-case letters, digits and underscores'
);

select throws_ok(
  $$ insert into public.institution_presets (code, name, country, color) values ('xbank', 'X', 'CO', 'red') $$,
  '23514', null,
  'a color is #rrggbb'
);

select throws_ok(
  $$ insert into public.institution_presets (code, name, country, color, defaults) values ('xbank', 'X', 'CO', '#000000', '[]') $$,
  '23514', null,
  'defaults is a JSON object'
);

-- ---------------------------------------------------------------------------
-- Signed-in user: reads presets, can't change them; accounts must name one
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'pgtap-presets@test.invalid');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "dddddddd-dddd-dddd-dddd-dddddddddddd", "role": "authenticated"}',
  true
);

select is(
  (select count(*)::int from public.institution_presets),
  5,
  'signed-in users read every preset'
);

select throws_ok(
  $$ insert into public.institution_presets (code, name, country, color) values ('xbank', 'X', 'CO', '#000000') $$,
  '42501', null,
  'signed-in users cannot add presets'
);

select throws_ok(
  $$ update public.institution_presets set color = '#000000' where code = 'nu' $$,
  '42501', null,
  'signed-in users cannot change presets'
);

select lives_ok(
  $$ insert into public.accounts (name, type, currency, preset_code, color, opening_date)
     values ('Nu Ahorros', 'savings', 'COP', 'nu', '#820ad1', '2026-12-01') $$,
  'an account can start from a preset'
);

select throws_ok(
  $$ insert into public.accounts (name, type, currency, preset_code, opening_date)
     values ('Fake', 'savings', 'COP', 'no_such_bank', '2026-12-01') $$,
  '23503', null,
  'preset_code must name an existing preset'
);

-- ---------------------------------------------------------------------------
-- Anonymous: nothing
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.institution_presets $$,
  '42501', null,
  'anon cannot read presets'
);

select * from finish();
rollback;
