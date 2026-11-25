-- pgTAP tests for labels (#22): the labels table, transaction_labels, the
-- set_transaction_labels function and who may see or change what.
-- Everything rolls back.
begin;

create extension if not exists pgtap with schema extensions;

select plan(30);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pgtap-labels-a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pgtap-labels-b@test.invalid');

-- Made-up accounts, transactions and labels.
insert into public.accounts (id, user_id, name, type, currency, opening_balance_minor, opening_date)
values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Billetera', 'wallet', 'COP', 0, '2026-11-01'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Ahorros', 'savings', 'COP', 0, '2026-11-01');

insert into public.transactions (id, user_id, account_id, date, amount_minor, kind, transfer_group_id)
values
  -- An expense and an income to label.
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-11-20', -4500000, 'expense', null),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-11-20', 10000000, 'income', null),
  -- Both legs of a transfer, which can't be labelled.
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000001', '2026-11-20', -100000, 'transfer',
   'a2000000-0000-0000-0000-000000000000'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'a0000000-0000-0000-0000-000000000002', '2026-11-20', 100000, 'transfer',
   'a2000000-0000-0000-0000-000000000000');

insert into public.labels (id, user_id, name) values
  ('a3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Viaje'),
  ('b3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Secreto');

-- ---------------------------------------------------------------------------
-- Signed in as A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}',
  true
);

-- The labels table.
select lives_ok(
  $$ insert into public.labels (name, color) values ('Mascotas', '#16a34a') $$,
  'A can create a label'
);

select throws_ok(
  $$ insert into public.labels (name) values ('VIAJE') $$,
  '23505', null,
  'label names are unique per user, ignoring case'
);

select throws_ok(
  $$ insert into public.labels (name) values (' Fiesta ') $$,
  '23514', null,
  'label names are stored trimmed'
);

select throws_ok(
  $$ insert into public.labels (name) values ('') $$,
  '23514', null,
  'a label needs a name'
);

select throws_ok(
  $$ insert into public.labels (name) values (repeat('x', 31)) $$,
  '23514', null,
  'a label name has at most 30 characters'
);

select throws_ok(
  $$ update public.labels set user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' where name = 'Viaje' $$,
  '42501', null,
  'A cannot move a label to another user'
);

-- set_transaction_labels.
select ok(
  public.set_transaction_labels('a1000000-0000-0000-0000-000000000001',
    array['viaje', 'Regalo', ' regalo ', '', '  ']),
  'set_transaction_labels reports it found the transaction'
);

select is(
  (select array_agg(l.name order by l.name) from public.transaction_labels tl
     join public.labels l on l.id = tl.label_id
    where tl.transaction_id = 'a1000000-0000-0000-0000-000000000001'),
  array['Regalo', 'Viaje'],
  'names match existing labels ignoring case; blanks and repeats are dropped'
);

select is(
  (select count(*)::int from public.labels),
  3,
  'only the missing label is created (Viaje, Mascotas, Regalo)'
);

select ok(
  (select bool_and(user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') from public.transaction_labels),
  'links belong to the caller'
);

select ok(
  public.set_transaction_labels('a1000000-0000-0000-0000-000000000002', array['Viaje']),
  'an income can have labels too'
);

do $$ begin
  perform public.set_transaction_labels('a1000000-0000-0000-0000-000000000001', array['Regalo']);
end $$;

select is(
  (select array_agg(l.name) from public.transaction_labels tl
     join public.labels l on l.id = tl.label_id
    where tl.transaction_id = 'a1000000-0000-0000-0000-000000000001'),
  array['Regalo'],
  'setting labels again replaces them'
);

select is(
  (select count(*)::int from public.labels where name = 'Viaje'),
  1,
  'a label removed from a transaction still exists'
);

do $$ begin
  perform public.set_transaction_labels('a1000000-0000-0000-0000-000000000001', '{}');
end $$;

select is_empty(
  $$ select 1 from public.transaction_labels
      where transaction_id = 'a1000000-0000-0000-0000-000000000001' $$,
  'an empty list removes every label'
);

select throws_ok(
  $$ select public.set_transaction_labels('a1000000-0000-0000-0000-000000000001',
       array['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']) $$,
  '23514', null,
  'a transaction can have at most 10 labels'
);

select throws_ok(
  $$ select public.set_transaction_labels('a1000000-0000-0000-0000-000000000003', array['Viaje']) $$,
  '23514', null,
  'a transfer leg cannot have labels'
);

select is(
  public.set_transaction_labels('f0000000-0000-0000-0000-000000000000', array['Viaje']),
  false,
  'set_transaction_labels returns false for a transaction that does not exist'
);

select throws_ok(
  $$ insert into public.transaction_labels (transaction_id, label_id)
     values ('a1000000-0000-0000-0000-000000000001', 'b3000000-0000-0000-0000-000000000001') $$,
  '23514', null,
  'A cannot use B''s label'
);

-- Deleting either side removes the link. Viaje is on both transactions now.
do $$ begin
  perform public.set_transaction_labels('a1000000-0000-0000-0000-000000000001',
    array['Viaje', 'Regalo']);
end $$;

select is(
  (select count(*)::int from public.transaction_labels
    where transaction_id = 'a1000000-0000-0000-0000-000000000002'
       or label_id = 'a3000000-0000-0000-0000-000000000001'),
  2,
  'Viaje is on the expense and the income'
);

delete from public.labels where id = 'a3000000-0000-0000-0000-000000000001';

select is(
  (select count(*)::int from public.transaction_labels
    where label_id = 'a3000000-0000-0000-0000-000000000001'),
  0,
  'deleting a label removes it from its transactions'
);

delete from public.transactions where id = 'a1000000-0000-0000-0000-000000000001';

select is_empty(
  $$ select 1 from public.transaction_labels
      where transaction_id = 'a1000000-0000-0000-0000-000000000001' $$,
  'deleting a transaction removes its labels'
);

select is(
  (select count(*)::int from public.labels where name = 'Regalo'),
  1,
  'the labels themselves stay'
);

-- ---------------------------------------------------------------------------
-- Signed in as B
-- ---------------------------------------------------------------------------
select set_config(
  'request.jwt.claims',
  '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}',
  true
);

select is(
  (select array_agg(name) from public.labels),
  array['Secreto'],
  'B sees only their own labels'
);

select is_empty(
  $$ select 1 from public.transaction_labels $$,
  'B sees none of A''s label links'
);

select is(
  public.set_transaction_labels('a1000000-0000-0000-0000-000000000002', array['Secreto']),
  false,
  'B cannot label A''s transaction: it looks missing'
);

select is_empty(
  $$ update public.labels set name = 'Hackeado' where name = 'Mascotas' returning id $$,
  'B cannot rename A''s label'
);

select is_empty(
  $$ delete from public.labels where name = 'Mascotas' returning id $$,
  'B cannot delete A''s label'
);

select lives_ok(
  $$ insert into public.labels (name) values ('Viaje') $$,
  'B can have a label with the same name as one of A''s'
);

-- ---------------------------------------------------------------------------
-- Not signed in
-- ---------------------------------------------------------------------------
reset role;
set local role anon;

select throws_ok(
  $$ select 1 from public.labels $$,
  '42501', null,
  'anon cannot read labels'
);

select throws_ok(
  $$ select public.set_transaction_labels(gen_random_uuid(), array['Viaje']) $$,
  '42501', null,
  'anon cannot call set_transaction_labels'
);

select * from finish();
rollback;
