-- pgTAP tests for invite codes (#76, ADR 0012): the new-user flag, the
-- table's lockdown and redeem_invite_code.
-- Run with `pnpm test:db` (needs `supabase start`). Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(22);

-- Made-up users. Ana and Beto sign up after the migration; Carla stands in
-- for a user from before it, so her flag is removed by hand.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'pgtap-ana@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'pgtap-beto@test.invalid'),
  ('33333333-3333-3333-3333-333333333333', 'pgtap-carla@test.invalid');

update auth.users set raw_app_meta_data = raw_app_meta_data - 'invite_required'
 where id = '33333333-3333-3333-3333-333333333333';

insert into public.invite_codes (code, max_uses, uses, expires_at) values
  ('PGTAP-OK', 2, 0, null),
  ('PGTAP-ONE', 1, 0, now() + interval '1 day'),
  ('PGTAP-EXPIRED', 5, 0, now() - interval '1 second'),
  ('PGTAP-FULL', 1, 1, null);

-- ---------------------------------------------------------------------------
-- Structure and the signup flag (as the postgres superuser)
-- ---------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invite_codes'::regclass),
  'RLS is enabled on invite_codes'
);

select is(
  (select (raw_app_meta_data ->> 'invite_required')::boolean from auth.users
    where id = '11111111-1111-1111-1111-111111111111'),
  true,
  'a new auth user is marked invite_required'
);

select throws_ok(
  $$ insert into public.invite_codes (code) values ('bad code') $$,
  '23514', null,
  'codes are uppercase letters, digits and dashes'
);

select throws_ok(
  $$ update public.invite_codes set uses = 3 where code = 'PGTAP-OK' $$,
  '23514', null,
  'uses can''t go past max_uses'
);

-- ---------------------------------------------------------------------------
-- Signed in as Ana (needs a code)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}',
  true
);

select throws_ok($$ select * from public.invite_codes $$, '42501', null,
  'a user cannot read invite codes');
select throws_ok($$ insert into public.invite_codes (code) values ('MINE-1234') $$, '42501', null,
  'a user cannot create invite codes');
select throws_ok($$ update public.invite_codes set uses = 0 $$, '42501', null,
  'a user cannot change invite codes');
select throws_ok($$ delete from public.invite_codes $$, '42501', null,
  'a user cannot delete invite codes');

select is(public.redeem_invite_code('NOPE-1234'), 'invalid', 'an unknown code is invalid');
select is(public.redeem_invite_code(''), 'invalid', 'an empty code is invalid');
select is(public.redeem_invite_code('PGTAP-EXPIRED'), 'expired', 'an expired code is refused');
select is(public.redeem_invite_code('PGTAP-FULL'), 'used_up', 'a used-up code is refused');
select is(public.redeem_invite_code('  pgtap-ok '), 'ok',
  'a valid code works, ignoring case and surrounding spaces');
select is(public.redeem_invite_code('PGTAP-ONE'), 'ok',
  'redeeming again after success is ok');

-- ---------------------------------------------------------------------------
-- Signed in as Carla (from before invite codes)
-- ---------------------------------------------------------------------------
select set_config(
  'request.jwt.claims',
  '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}',
  true
);

select is(public.redeem_invite_code('PGTAP-ONE'), 'ok',
  'a user who needs no code gets ok');

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok($$ select * from public.invite_codes $$, '42501', null,
  'anon cannot read invite codes');
select throws_ok($$ select public.redeem_invite_code('PGTAP-OK') $$, '42501', null,
  'anon cannot redeem codes');

-- ---------------------------------------------------------------------------
-- Results (as postgres)
-- ---------------------------------------------------------------------------
reset role;

select results_eq(
  $$ select code, uses from public.invite_codes where code like 'PGTAP-%' order by code $$,
  $$ values ('PGTAP-EXPIRED', 0), ('PGTAP-FULL', 1), ('PGTAP-OK', 1), ('PGTAP-ONE', 0) $$,
  'only Ana''s one successful redemption was counted'
);

select is(
  (select invite_code_used from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'),
  'PGTAP-OK',
  'the redeemed code is stored in the profile'
);

select is(
  (select raw_app_meta_data ? 'invite_required' from auth.users
    where id = '11111111-1111-1111-1111-111111111111'),
  false,
  'redeeming clears invite_required'
);

select results_eq(
  $$ select (u.raw_app_meta_data ->> 'invite_required')::boolean, p.invite_code_used
     from auth.users u join public.profiles p on p.user_id = u.id
     where u.id = '22222222-2222-2222-2222-222222222222' $$,
  $$ values (true, null::text) $$,
  'Ana redeeming doesn''t touch Beto'
);

select is(
  (select invite_code_used from public.profiles where user_id = '33333333-3333-3333-3333-333333333333'),
  null,
  'a user who needs no code uses nothing'
);

select * from finish();
rollback;
