-- pgTAP tests for public.profiles: signup trigger, defaults, RLS and grants.
-- Run with `pnpm test:db` (needs `supabase start`). Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

-- Two made-up users. Inserting into auth.users fires the signup trigger.
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'pgtap-ana@test.invalid', '{"full_name": "Ana Prueba"}'),
  ('22222222-2222-2222-2222-222222222222', 'pgtap-beto@test.invalid', '{}');

-- ---------------------------------------------------------------------------
-- Structure and signup trigger (as the postgres superuser)
-- ---------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'RLS is enabled on profiles'
);

select is(
  (select count(*)::int from public.profiles
    where user_id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')),
  2,
  'signup creates one profile per user'
);

select is(
  (select display_name from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'),
  'Ana Prueba',
  'display_name comes from the auth metadata full_name'
);

select results_eq(
  $$ select base_currency::text, locale, timezone from public.profiles
     where user_id = '22222222-2222-2222-2222-222222222222' $$,
  $$ values ('COP', 'es-CO', 'America/Bogota') $$,
  'new profiles get the SPEC defaults'
);

select throws_ok(
  $$ update public.profiles set locale = 'fr' where user_id = '22222222-2222-2222-2222-222222222222' $$,
  '23514', null,
  'locale must be es-CO or en'
);

select throws_ok(
  $$ update public.profiles set base_currency = 'cop' where user_id = '22222222-2222-2222-2222-222222222222' $$,
  '23514', null,
  'base_currency must be 3 uppercase letters'
);

update public.profiles
   set created_at = '2000-01-01', updated_at = '2000-01-01'
 where user_id = '22222222-2222-2222-2222-222222222222';

select is(
  (select updated_at from public.profiles where user_id = '22222222-2222-2222-2222-222222222222'),
  now(),
  'the updated_at trigger overwrites updated_at on every update'
);

-- ---------------------------------------------------------------------------
-- Signed in as Ana
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}',
  true
);

select results_eq(
  $$ select user_id from public.profiles $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid) $$,
  'a user only sees their own profile'
);

select lives_ok(
  $$ update public.profiles set display_name = 'Ana P.', locale = 'en'
     where user_id = '11111111-1111-1111-1111-111111111111' $$,
  'a user can update their own editable fields'
);

select is(
  (select display_name from public.profiles),
  'Ana P.',
  'the update to their own profile is saved'
);

select is_empty(
  $$ update public.profiles set display_name = 'hacked'
     where user_id = '22222222-2222-2222-2222-222222222222' returning user_id $$,
  'a user cannot update someone else''s profile'
);

select throws_ok(
  $$ update public.profiles set user_id = '22222222-2222-2222-2222-222222222222' $$,
  '42501', null,
  'a user cannot change user_id'
);

select throws_ok(
  $$ update public.profiles set invite_code_used = 'FREE' $$,
  '42501', null,
  'a user cannot set invite_code_used'
);

select throws_ok(
  $$ insert into public.profiles (user_id) values ('33333333-3333-3333-3333-333333333333') $$,
  '42501', null,
  'a user cannot insert profiles'
);

select throws_ok(
  $$ delete from public.profiles $$,
  '42501', null,
  'a user cannot delete profiles'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.profiles $$,
  '42501', null,
  'anon cannot read profiles'
);

reset role;

select is(
  (select display_name from public.profiles where user_id = '22222222-2222-2222-2222-222222222222'),
  null,
  'the other user''s profile is unchanged'
);

select * from finish();
rollback;
