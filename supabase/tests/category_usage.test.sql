-- pgTAP tests for public.category_usage: RLS, 90-day counts, last account.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(7);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-usage-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-usage-b@test.invalid');

-- Made-up accounts and categories with known ids.
insert into public.accounts (id, user_id, name, type, currency, opening_date) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Nequi', 'wallet', 'COP', '2026-01-01'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tarjeta', 'credit_card', 'COP', '2026-01-01'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cuenta de B', 'wallet', 'COP', '2026-01-01');

insert into public.categories (id, user_id, name, kind) values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Café', 'expense'),
  ('c0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Nunca usada', 'expense'),
  ('c0000000-0000-0000-0000-000000000009', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Café de B', 'expense');

-- Café: 2 recent uses (Nequi, then the card last), 1 use 100 days ago (Nequi).
-- Two on the same date: the later created_at decides "last".
insert into public.transactions (user_id, account_id, date, amount_minor, kind, category_id, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001',
   current_date - 100, -500000, 'expense', 'c0000000-0000-0000-0000-000000000001', now() - interval '1 hour'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001',
   current_date - 1, -500000, 'expense', 'c0000000-0000-0000-0000-000000000001', now() - interval '2 hours'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000002',
   current_date - 1, -500000, 'expense', 'c0000000-0000-0000-0000-000000000001', now() - interval '1 hour'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001',
   current_date, -500000, 'expense', 'c0000000-0000-0000-0000-000000000009', now());

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

select is(
  (select count(*)::int from public.category_usage),
  (select count(*)::int from public.categories),
  'a user gets one usage row per own category'
);

select is_empty(
  $$ select 1 from public.category_usage
     where category_id = 'c0000000-0000-0000-0000-000000000009' $$,
  'a user cannot see someone else''s usage'
);

select is(
  (select use_count from public.category_usage
   where category_id = 'c0000000-0000-0000-0000-000000000001'),
  2,
  'only uses in the last 90 days count'
);

select is(
  (select last_account_id from public.category_usage
   where category_id = 'c0000000-0000-0000-0000-000000000001'),
  'a0000000-0000-0000-0000-000000000002'::uuid,
  'last account = latest by date, then by created_at'
);

select results_eq(
  $$ select use_count, last_account_id from public.category_usage
     where category_id = 'c0000000-0000-0000-0000-000000000002' $$,
  $$ values (0, null::uuid) $$,
  'an unused category has 0 uses and no last account'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.category_usage $$,
  '42501', null,
  'anon cannot read category usage'
);

reset role;

select is(
  (select use_count from public.category_usage
   where category_id = 'c0000000-0000-0000-0000-000000000009'),
  1,
  'the other user''s usage is counted separately'
);

select * from finish();
rollback;
