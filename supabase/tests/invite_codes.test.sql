-- pgTAP tests for open sign-ups (#89, ADR 0013): the invite gate from #76 is
-- gone, and invite_codes stays locked down until a follow-up drops it.
-- Run with `pnpm test:db` (needs `supabase start`). Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(13);

-- A made-up user who signs up now.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'pgtap-ana@test.invalid');

insert into public.invite_codes (code, max_uses, uses, expires_at) values
  ('PGTAP-OK', 2, 0, null);

-- ---------------------------------------------------------------------------
-- The gate is gone (as the postgres superuser)
-- ---------------------------------------------------------------------------
select hasnt_trigger('auth', 'users', 'on_auth_user_require_invite',
  'the invite trigger on auth.users is gone');
select hasnt_function('public', 'require_invite_code',
  'the function that flagged new users is gone');

select is(
  (select coalesce(raw_app_meta_data ? 'invite_required', false) from auth.users
    where id = '11111111-1111-1111-1111-111111111111'),
  false,
  'a new auth user carries no invite_required flag'
);

select is(
  (select count(*)::int from auth.users where raw_app_meta_data ? 'invite_required'),
  0,
  'no auth user carries the invite_required flag'
);

-- ---------------------------------------------------------------------------
-- invite_codes stays locked down until it's dropped (ADR 0004)
-- ---------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invite_codes'::regclass),
  'RLS is still enabled on invite_codes'
);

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

-- The code deployed before #89 calls this on every welcome submit for about a
-- minute after the merge. With no flag, any code (even none) gets 'ok'.
select is(public.redeem_invite_code('PGTAP-OK'), 'ok',
  'redeem_invite_code lets an unflagged user through');
select is(public.redeem_invite_code(''), 'ok',
  'redeem_invite_code lets an unflagged user through without a code');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok($$ select * from public.invite_codes $$, '42501', null,
  'anon cannot read invite codes');

-- ---------------------------------------------------------------------------
-- Results (as postgres)
-- ---------------------------------------------------------------------------
reset role;

select results_eq(
  $$ select c.uses, p.invite_code_used
     from public.invite_codes c, public.profiles p
     where c.code = 'PGTAP-OK' and p.user_id = '11111111-1111-1111-1111-111111111111' $$,
  $$ values (0, null::text) $$,
  'letting an unflagged user through uses no code and records none'
);

select * from finish();
rollback;
