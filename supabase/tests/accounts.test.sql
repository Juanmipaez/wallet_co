-- pgTAP tests for public.accounts: RLS, grants and checks. Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-acc-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-acc-b@test.invalid');

-- B's account, created as postgres.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'Cuenta de B', 'wallet', 'COP', 100000, '2026-11-01');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.accounts'::regclass),
  'RLS is enabled on accounts'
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
  $$ insert into public.accounts (name, type, currency, opening_balance_minor, opening_date, color)
     values ('Tarjeta BBVA', 'credit_card', 'COP', -56190500, '2026-11-01', '#1d4ed8') $$,
  'a user can create an account without sending user_id'
);

select is(
  (select user_id from public.accounts where name = 'Tarjeta BBVA'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'user_id defaults to the signed-in user'
);

select is(
  (select opening_balance_minor from public.accounts where name = 'Tarjeta BBVA'),
  -56190500::bigint,
  'a debt is stored as a negative bigint'
);

select results_eq(
  $$ select name from public.accounts $$,
  $$ values ('Tarjeta BBVA') $$,
  'a user only sees their own accounts'
);

select throws_ok(
  $$ insert into public.accounts (user_id, name, type, currency, opening_date)
     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Intruso', 'cash', 'COP', '2026-11-01') $$,
  '42501', null,
  'a user cannot set user_id (no column grant)'
);

select is_empty(
  $$ update public.accounts set name = 'hacked'
     where id = 'b0000000-0000-0000-0000-000000000001' returning id $$,
  'a user cannot update someone else''s account'
);

select is_empty(
  $$ delete from public.accounts
     where id = 'b0000000-0000-0000-0000-000000000001' returning id $$,
  'a user cannot delete someone else''s account'
);

select lives_ok(
  $$ update public.accounts set archived_at = now(), name = 'Tarjeta vieja'
     where name = 'Tarjeta BBVA' $$,
  'a user can rename and archive their own account'
);

select throws_ok(
  $$ update public.accounts set last_reconciled_at = now() $$,
  '42501', null,
  'a user cannot change server-owned columns (last_reconciled_at)'
);

select throws_ok(
  $$ insert into public.accounts (name, type, currency, opening_date)
     values ('   ', 'cash', 'COP', '2026-11-01') $$,
  '23514', null,
  'name cannot be blank'
);

select throws_ok(
  $$ insert into public.accounts (name, type, currency, opening_date)
     values ('Caja', 'cash', 'cop', '2026-11-01') $$,
  '23514', null,
  'currency must be 3 uppercase letters'
);

select throws_ok(
  $$ insert into public.accounts (name, type, currency, opening_date, color)
     values ('Caja', 'cash', 'COP', '2026-11-01', 'red') $$,
  '23514', null,
  'color must be a #rrggbb hex value'
);

select throws_ok(
  $$ insert into public.accounts (name, type, currency, opening_date)
     values ('Caja', 'piggy_bank', 'COP', '2026-11-01') $$,
  '22P02', null,
  'type must be one of the account_type values'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.accounts $$,
  '42501', null,
  'anon cannot read accounts'
);

reset role;

select is(
  (select name from public.accounts where id = 'b0000000-0000-0000-0000-000000000001'),
  'Cuenta de B',
  'the other user''s account is unchanged'
);

select * from finish();
rollback;
