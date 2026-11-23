-- pgTAP tests for public.categories: defaults, RLS, grants and shape rules.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(26);

-- The signup trigger seeds default categories for both users.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-cat-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-cat-b@test.invalid');

-- A category of B's with a known id, created as postgres.
insert into public.categories (id, user_id, name, kind)
values ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'Categoría de B', 'expense');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.categories'::regclass),
  'RLS is enabled on categories'
);

-- ---------------------------------------------------------------------------
-- Defaults (as postgres)
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from public.categories
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  26,
  'signup seeds 20 top-level and 6 subcategories'
);

select results_eq(
  $$ select system_key, kind::text from public.categories
     where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and is_system
     order by system_key $$,
  $$ values ('adjustments_in', 'income'), ('adjustments_out', 'expense'),
            ('interest_fees', 'expense'), ('other_expense', 'expense'),
            ('other_income', 'income'), ('savings_interest', 'income') $$,
  'signup seeds the six system categories with the right kinds'
);

select results_eq(
  $$ select c.name from public.categories c
     join public.categories p on p.id = c.parent_id
     where c.user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and p.name = 'Vivienda'
       and c.is_fixed and c.color = p.color
     order by c.name $$,
  $$ values ('Arriendo'), ('Internet y celular'), ('Servicios públicos') $$,
  'subcategories inherit their parent''s color and fixed flag'
);

select public.seed_default_categories('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

select is(
  (select count(*)::int from public.categories
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  26,
  'seeding again adds nothing'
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

select is(
  (select count(*)::int from public.categories),
  26,
  'a user only sees their own categories'
);

select throws_ok(
  $$ select public.seed_default_categories('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501', null,
  'a user cannot call the seed function'
);

select lives_ok(
  $$ insert into public.categories (name, kind, icon, color)
     values ('Mascotas', 'expense', 'paw-print', '#ca8a04') $$,
  'a user can create a category without sending user_id'
);

select is(
  (select user_id from public.categories where name = 'Mascotas'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'user_id defaults to the signed-in user'
);

select lives_ok(
  $$ insert into public.categories (name, kind, parent_id)
     select 'Veterinario', 'expense', id from public.categories where name = 'Mascotas' $$,
  'a user can create a subcategory'
);

select throws_ok(
  $$ insert into public.categories (name, kind, parent_id)
     select 'Vacunas', 'expense', id from public.categories where name = 'Veterinario' $$,
  '23514', 'categories have at most two levels',
  'a third level is rejected'
);

select throws_ok(
  $$ insert into public.categories (name, kind, parent_id)
     select 'Venta de cachorros', 'income', id from public.categories where name = 'Mascotas' $$,
  '23514', 'a subcategory must have the same kind as its parent',
  'a subcategory of a different kind is rejected'
);

select throws_ok(
  $$ insert into public.categories (name, kind, parent_id)
     select 'Mis otros', 'expense', id from public.categories where system_key = 'other_expense' $$,
  '23514', 'system categories can''t have or be subcategories',
  'a system category cannot have subcategories'
);

select throws_ok(
  $$ update public.categories set parent_id = (select id from public.categories where name = 'Compras')
     where name = 'Mascotas' $$,
  '23514', 'a category with subcategories can''t become a subcategory',
  'a parent cannot be moved under another category'
);

select throws_ok(
  $$ insert into public.categories (name, kind) values ('mercado', 'expense') $$,
  '23505', null,
  'sibling names are unique, ignoring case'
);

select throws_ok(
  $$ insert into public.categories (name, kind, is_system) values ('Falsa', 'expense', true) $$,
  '42501', null,
  'a user cannot set is_system (no column grant)'
);

select lives_ok(
  $$ update public.categories set name = 'Lo demás' where system_key = 'other_expense' $$,
  'a user can rename a system category'
);

select throws_ok(
  $$ update public.categories set archived_at = now() where system_key = 'other_expense' $$,
  '23514', null,
  'a system category cannot be archived'
);

select throws_ok(
  $$ update public.categories set kind = 'income' where system_key = 'interest_fees' $$,
  '23514', null,
  'a system category cannot change kind'
);

select is_empty(
  $$ delete from public.categories where system_key = 'other_income' returning id $$,
  'a system category cannot be deleted'
);

select lives_ok(
  $$ delete from public.categories where name = 'Transporte' $$,
  'a user can delete their own category'
);

select is_empty(
  $$ select name from public.categories where name in ('Gasolina', 'Transporte público', 'Taxi y apps') $$,
  'deleting a parent deletes its subcategories'
);

select throws_ok(
  $$ insert into public.categories (name, kind, parent_id)
     values ('Intruso', 'expense', 'b0000000-0000-0000-0000-000000000001') $$,
  '23514', 'parent category not found',
  'another user''s category cannot be a parent'
);

select is_empty(
  $$ update public.categories set name = 'hacked'
     where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' returning id $$,
  'a user cannot update someone else''s categories'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok(
  $$ select * from public.categories $$,
  '42501', null,
  'anon cannot read categories'
);

reset role;

select is(
  (select count(*)::int from public.categories
   where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and name <> 'hacked'),
  27,
  'the other user''s categories are unchanged'
);

select * from finish();
rollback;
