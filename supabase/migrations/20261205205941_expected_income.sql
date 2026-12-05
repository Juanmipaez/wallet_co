-- Expected income (#54, SPEC §5.2, §9): money the user expects to receive but
-- hasn't yet. It never adds to To assign; it only explains a negative one.
-- Marking an item received links it to the real income transaction.

-- ---------------------------------------------------------------------------
-- expected_income: one item of money to come. status:
--   expected  — still to come (counts as expected money)
--   received  — arrived; received_tx_id is the income transaction
--   cancelled — won't come; kept so it can be restored
-- ---------------------------------------------------------------------------
create table public.expected_income (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid()
                 references auth.users (id) on delete cascade,
  date           date not null,
  -- Minor units of `currency`. Always positive: it's money coming in.
  amount_minor   bigint not null check (amount_minor between 1 and 999999999999999),
  currency       char(3) not null check (currency ~ '^[A-Z]{3}$'),
  -- Optional: where and as what it's expected. Deleting the account or the
  -- category keeps the item without it.
  account_id     uuid references public.accounts (id) on delete set null,
  category_id    uuid references public.categories (id) on delete set null,
  note           text check (char_length(note) <= 200),
  status         text not null default 'expected'
                 check (status in ('expected', 'received', 'cancelled')),
  -- Deleting the income transaction makes the item expected again
  -- (expected_income_unlink below).
  received_tx_id uuid references public.transactions (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint expected_income_received_check
    check ((status = 'received') = (received_tx_id is not null)),
  -- One transaction receives one item.
  constraint expected_income_received_tx_key unique (received_tx_id)
);

create index expected_income_user_id_date_idx on public.expected_income (user_id, date);
create index expected_income_account_id_idx on public.expected_income (account_id);
create index expected_income_category_id_idx on public.expected_income (category_id);
-- received_tx_id is indexed by its unique constraint.

create trigger expected_income_set_updated_at
  before update on public.expected_income
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A foreign key only proves the rows exist, not whose they are. The account,
-- category and received transaction must be the item's user's; the category
-- an income one; the transaction an income one; and with an account, the
-- currency is the account's. Runs as the caller, so RLS hides other users'
-- rows: they look missing. On UPDATE only what changed is re-checked (a
-- foreign key's "set null" must never fail).
-- ---------------------------------------------------------------------------
create function public.expected_income_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.account_id is not null
     and (tg_op = 'INSERT'
          or new.account_id is distinct from old.account_id
          or new.currency <> old.currency) then
    if not exists (
      select 1 from public.accounts a
      where a.id = new.account_id and a.user_id = new.user_id and a.currency = new.currency
    ) then
      raise exception 'account not found or in another currency' using errcode = 'check_violation';
    end if;
  end if;

  if new.category_id is not null
     and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id)
     and not exists (
       select 1 from public.categories c
       where c.id = new.category_id and c.user_id = new.user_id and c.kind = 'income'
     ) then
    raise exception 'only income categories can be expected' using errcode = 'check_violation';
  end if;

  if new.received_tx_id is not null
     and (tg_op = 'INSERT' or new.received_tx_id is distinct from old.received_tx_id)
     and not exists (
       select 1 from public.transactions t
       where t.id = new.received_tx_id and t.user_id = new.user_id and t.kind = 'income'
     ) then
    raise exception 'only an income transaction can receive expected income'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.expected_income_guard() from public, anon, authenticated;

create trigger expected_income_guard
  before insert or update on public.expected_income
  for each row execute function public.expected_income_guard();

-- ---------------------------------------------------------------------------
-- When the income transaction is deleted, its foreign key sets received_tx_id
-- to null; the item goes back to expected instead of breaking the received
-- check. Same if the link is removed directly.
-- ---------------------------------------------------------------------------
create function public.expected_income_unlink()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'received' and new.received_tx_id is null then
    new.status := 'expected';
  end if;
  return new;
end;
$$;

revoke execute on function public.expected_income_unlink() from public, anon, authenticated;

create trigger expected_income_unlink
  before update of received_tx_id on public.expected_income
  for each row
  when (old.received_tx_id is not null and new.received_tx_id is null)
  execute function public.expected_income_unlink();

alter table public.expected_income enable row level security;

create policy "expected_income: select own"
  on public.expected_income for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "expected_income: insert own"
  on public.expected_income for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "expected_income: update own"
  on public.expected_income for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "expected_income: delete own"
  on public.expected_income for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004). A new item is always expected; status and the
-- link change through cancel/restore and receive_expected_income, with the
-- checks above keeping them consistent.
revoke all on table public.expected_income from anon, authenticated;
grant select, delete on table public.expected_income to authenticated;
grant insert (date, amount_minor, currency, account_id, category_id, note)
  on table public.expected_income to authenticated;
grant update (date, amount_minor, currency, account_id, category_id, note, status, received_tx_id)
  on table public.expected_income to authenticated;

-- ---------------------------------------------------------------------------
-- receive_expected_income: "Mark received" (#54). Creates the income
-- transaction and links the item to it in one database transaction
-- (ADR 0007). The amount is what actually arrived, in the account's currency,
-- which can differ from what was expected. Returns the transaction's id.
-- Runs as the caller: RLS, grants and the guards apply as for direct writes.
-- ---------------------------------------------------------------------------
create function public.receive_expected_income(
  expected_income_id uuid,
  account_id         uuid,
  date               date,
  amount_minor       bigint,
  -- Omitted = none, as for transactions.
  category_id        uuid default null,
  note               text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item  public.expected_income;
  tx_id uuid;
begin
  select * into item
  from public.expected_income e
  where e.id = receive_expected_income.expected_income_id
  for update;

  if not found or item.status <> 'expected' then
    raise exception 'no pending expected income with that id' using errcode = 'no_data_found';
  end if;

  if receive_expected_income.amount_minor is null or receive_expected_income.amount_minor <= 0 then
    raise exception 'the amount received must be more than 0' using errcode = 'check_violation';
  end if;

  insert into public.transactions (account_id, date, amount_minor, kind, category_id, note)
  values (
    receive_expected_income.account_id,
    receive_expected_income.date,
    receive_expected_income.amount_minor,
    'income',
    receive_expected_income.category_id,
    receive_expected_income.note
  )
  returning id into tx_id;

  update public.expected_income e
  set status = 'received', received_tx_id = tx_id
  where e.id = item.id;

  return tx_id;
end;
$$;

revoke execute on function public.receive_expected_income(uuid, uuid, date, bigint, uuid, text)
  from public, anon;
grant execute on function public.receive_expected_income(uuid, uuid, date, bigint, uuid, text)
  to authenticated;
