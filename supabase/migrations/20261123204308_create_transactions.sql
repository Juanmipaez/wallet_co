-- Transactions (SPEC §5.2) and derived balances.
-- Balance = opening balance + sum of transactions; it is never stored.
-- Sign convention: amount_minor > 0 = money into the account, < 0 = out.

create type public.tx_kind as enum (
  'expense', 'income', 'transfer', 'adjustment', 'interest', 'fee', 'installment_interest'
);

create table public.transactions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid()
                    references auth.users (id) on delete cascade,
  account_id        uuid not null references public.accounts (id) on delete cascade,
  -- Local calendar date in the user's timezone, not a timestamp.
  date              date not null,
  -- Minor units of the account's currency (the row has no currency of its own).
  amount_minor      bigint not null,
  kind              public.tx_kind not null,
  -- Deleting a category moves its transactions to "Otros" (trigger below);
  -- set null is only the fallback when the whole user is being deleted.
  category_id       uuid references public.categories (id) on delete set null,
  note              text check (char_length(note) <= 200),
  merchant          text check (char_length(merchant) <= 60),
  -- Links both legs of a transfer (#21).
  transfer_group_id uuid,
  -- For cross-currency transfer legs (#23).
  fx_rate           numeric(20, 10),
  source            text not null default 'user'
                    check (source in ('user', 'engine', 'reconcile')),
  -- Idempotency key for engine rows (M2), e.g. 'gmf:<tx_id>'.
  engine_key        text,
  -- e.g. a GMF fee → the outflow that caused it; deleting the outflow deletes the fee.
  parent_tx_id      uuid references public.transactions (id) on delete cascade,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint transactions_amount_nonzero check (amount_minor <> 0),
  -- Expenses and costs always take money out; income and interest earned put it in.
  -- Transfers and adjustments can go either way.
  constraint transactions_sign_matches_kind check (
    (kind not in ('expense', 'fee', 'installment_interest') or amount_minor < 0)
    and (kind not in ('income', 'interest') or amount_minor > 0)
  ),
  constraint transactions_transfer_has_group
    check ((kind = 'transfer') = (transfer_group_id is not null)),
  constraint transactions_engine_rows_have_key
    check ((source = 'engine') = (engine_key is not null))
);

-- Hot paths (DB rules), plus every foreign key.
create index transactions_user_account_date_idx on public.transactions (user_id, account_id, date);
create index transactions_user_date_idx on public.transactions (user_id, date);
create index transactions_user_category_date_idx on public.transactions (user_id, category_id, date);
create index transactions_account_id_idx on public.transactions (account_id);
create index transactions_category_id_idx on public.transactions (category_id);
create index transactions_parent_tx_id_idx on public.transactions (parent_tx_id)
  where parent_tx_id is not null;
create index transactions_transfer_group_id_idx on public.transactions (transfer_group_id)
  where transfer_group_id is not null;
create unique index transactions_account_engine_key_key
  on public.transactions (account_id, engine_key) where engine_key is not null;

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A foreign key only proves the row exists, not whose it is. Check that the
-- account and category belong to the same user as the transaction, and that
-- the category's kind matches the direction of the money.
-- Runs as the caller, so RLS hides other users' rows: their ids look missing.
-- On UPDATE only what changed is re-checked: while a user is being deleted the
-- account may already be gone when "Otros" reassignment touches the row.
-- ---------------------------------------------------------------------------
create function public.transactions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  category public.categories;
begin
  if (tg_op = 'INSERT' or new.account_id <> old.account_id)
     and not exists (
       select 1 from public.accounts a where a.id = new.account_id and a.user_id = new.user_id
     ) then
    raise exception 'account not found' using errcode = 'check_violation';
  end if;

  if new.category_id is not null
     and (tg_op = 'INSERT'
          or new.category_id is distinct from old.category_id
          or sign(new.amount_minor) <> sign(old.amount_minor)) then
    select * into category from public.categories c where c.id = new.category_id;
    if not found or category.user_id <> new.user_id then
      raise exception 'category not found' using errcode = 'check_violation';
    end if;
    if category.kind <> (case when new.amount_minor > 0 then 'income' else 'expense' end)::public.category_kind then
      raise exception 'the category kind doesn''t match the transaction'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.transactions_guard() from public, anon, authenticated;

create trigger transactions_guard
  before insert or update on public.transactions
  for each row execute function public.transactions_guard();

-- ---------------------------------------------------------------------------
-- RLS. Users write expense/income now (transfers in #21, adjustments with
-- reconcile in M2); interest, fee and installment_interest come only from the
-- engine job (service role). Engine rows can't be edited or deleted by users:
-- the job would just post them again.
-- ---------------------------------------------------------------------------
alter table public.transactions enable row level security;

create policy "transactions: select own"
  on public.transactions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "transactions: insert own"
  on public.transactions for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and kind in ('expense', 'income', 'transfer', 'adjustment')
  );

create policy "transactions: update own non-engine"
  on public.transactions for update
  to authenticated
  using (user_id = (select auth.uid()) and source <> 'engine')
  with check (
    user_id = (select auth.uid())
    and kind in ('expense', 'income', 'transfer', 'adjustment')
  );

create policy "transactions: delete own non-engine"
  on public.transactions for delete
  to authenticated
  using (user_id = (select auth.uid()) and source <> 'engine');

-- Explicit grants (ADR 0004). source, engine_key, parent_tx_id and the
-- transfer/FX columns are server-owned for now; #21 grants what transfers need.
revoke all on table public.transactions from anon, authenticated;
grant select, delete on table public.transactions to authenticated;
grant insert (account_id, date, amount_minor, kind, category_id, note, merchant)
  on table public.transactions to authenticated;
grant update (account_id, date, amount_minor, kind, category_id, note, merchant)
  on table public.transactions to authenticated;

-- ---------------------------------------------------------------------------
-- Derived balances. security_invoker so the caller's RLS applies to both
-- tables. The sum is returned as text: bigint sums are numeric in Postgres and
-- would reach the client as a JSON number, which can lose precision.
-- ---------------------------------------------------------------------------
create view public.account_balances
with (security_invoker = true) as
select
  a.id as account_id,
  (a.opening_balance_minor + coalesce(sum(t.amount_minor), 0))::text as balance_minor
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;

revoke all on table public.account_balances from anon, authenticated;
grant select on table public.account_balances to authenticated;

-- ---------------------------------------------------------------------------
-- Deleting a category moves its transactions to "Otros gastos"/"Otros ingresos"
-- of the same kind, so nothing ends up uncategorized. Fires for subcategories
-- deleted by the parent_id cascade too.
-- security definer: it must see auth.users (to skip when the user itself is
-- being deleted: everything goes anyway) and also move engine rows, which RLS
-- hides from user updates. It only touches rows of `old`, a category the
-- caller was already allowed to delete.
-- ---------------------------------------------------------------------------
create function public.categories_reassign_transactions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;

  update public.transactions t
  set category_id = (
    select c.id from public.categories c
    where c.user_id = old.user_id
      and c.system_key = case old.kind when 'expense' then 'other_expense' else 'other_income' end
      and c.id <> old.id
  )
  where t.category_id = old.id;
  return old;
end;
$$;

revoke execute on function public.categories_reassign_transactions()
  from public, anon, authenticated;

create trigger categories_reassign_transactions
  before delete on public.categories
  for each row execute function public.categories_reassign_transactions();

-- ---------------------------------------------------------------------------
-- categories_guard (from 20261123200643_create_categories.sql), plus:
-- a category with transactions can't change kind (they'd no longer match).
-- ---------------------------------------------------------------------------
create or replace function public.categories_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent public.categories;
  has_children boolean;
begin
  if tg_op = 'UPDATE' and old.is_system
     and (new.kind <> old.kind or new.parent_id is not null or new.archived_at is not null) then
    raise exception 'system categories can''t change kind, get a parent or be archived'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' and new.kind <> old.kind
     and exists (select 1 from public.transactions t where t.category_id = new.id) then
    raise exception 'a category with transactions can''t change kind'
      using errcode = 'check_violation';
  end if;

  has_children := tg_op = 'UPDATE'
    and exists (select 1 from public.categories c where c.parent_id = new.id);

  if new.parent_id is not null then
    select * into parent from public.categories c where c.id = new.parent_id;
    if not found or parent.user_id <> new.user_id or parent.id = new.id then
      raise exception 'parent category not found' using errcode = 'check_violation';
    end if;
    if parent.parent_id is not null then
      raise exception 'categories have at most two levels' using errcode = 'check_violation';
    end if;
    if parent.kind <> new.kind then
      raise exception 'a subcategory must have the same kind as its parent'
        using errcode = 'check_violation';
    end if;
    if parent.is_system or new.is_system then
      raise exception 'system categories can''t have or be subcategories'
        using errcode = 'check_violation';
    end if;
    if has_children then
      raise exception 'a category with subcategories can''t become a subcategory'
        using errcode = 'check_violation';
    end if;
  elsif has_children and new.kind <> old.kind then
    raise exception 'a category with subcategories can''t change kind'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- An account with transactions can't change currency: its amounts are minor
-- units of that currency and would silently change meaning.
-- ---------------------------------------------------------------------------
create function public.accounts_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.currency <> old.currency
     and exists (select 1 from public.transactions t where t.account_id = new.id) then
    raise exception 'an account with transactions can''t change currency'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.accounts_guard() from public, anon, authenticated;

create trigger accounts_guard
  before update on public.accounts
  for each row execute function public.accounts_guard();
