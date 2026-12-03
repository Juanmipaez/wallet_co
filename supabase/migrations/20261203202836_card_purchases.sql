-- Installments on card purchases (#38, SPEC §5.2, §6.3).
-- Every expense on a credit card can have one card_purchases row: how many
-- installments (cuotas) it was split into, whether it was international, and
-- the card's E.A. rate on the purchase date. A card expense without a row
-- (recorded before #38) counts as 1 installment.

-- ---------------------------------------------------------------------------
-- The E.A. rate of an account on a date: its latest account_rates row on or
-- before that date, or null if there's none yet. Runs as the caller (RLS: only
-- their own rates). Kept in step with rateOn in src/lib/finance/rates.ts.
-- ---------------------------------------------------------------------------
create function public.rate_ea_on(account_id uuid, on_date date)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select r.rate_ea
    from public.account_rates r
   where r.account_id = rate_ea_on.account_id
     and r.effective_from <= rate_ea_on.on_date
   order by r.effective_from desc
   limit 1
$$;

revoke execute on function public.rate_ea_on(uuid, date) from public, anon;
grant execute on function public.rate_ea_on(uuid, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- card_purchases: 1:1 with its transaction, so transaction_id is the primary
-- key (no id of its own, like profiles ↔ auth.users). Deleting the transaction
-- (or quick-add's Undo) deletes it.
-- ---------------------------------------------------------------------------
create table public.card_purchases (
  transaction_id      uuid primary key references public.transactions (id) on delete cascade,
  user_id             uuid not null default auth.uid()
                      references auth.users (id) on delete cascade,
  installments        int not null check (installments between 1 and 48),
  -- Written only by the database (card_purchases_guard and the triggers
  -- below): the card's rate on the purchase date, null if the card has no rate
  -- for that date yet. Follows the card's rate history when it's edited.
  rate_ea_at_purchase numeric(12,8)
                      check (rate_ea_at_purchase >= 0 and rate_ea_at_purchase <= 1),
  is_international    boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index card_purchases_user_id_idx on public.card_purchases (user_id);

create trigger card_purchases_set_updated_at
  before update on public.card_purchases
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A purchase must be one of the user's expenses on one of their credit cards.
-- Runs as the caller, so RLS hides other users' rows: their ids look missing.
-- Then the rate is looked up again on every write, so whoever writes the row
-- can't choose it.
-- ---------------------------------------------------------------------------
create function public.card_purchases_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tx public.transactions;
begin
  select * into tx from public.transactions t where t.id = new.transaction_id;

  -- transaction_id can't be updated (no grant), so checking on insert is enough.
  if tg_op = 'INSERT'
     and (tx.id is null
          or tx.user_id <> new.user_id
          or tx.kind <> 'expense'
          or not exists (
            select 1 from public.accounts a where a.id = tx.account_id and a.type = 'credit_card'
          )) then
    raise exception 'a card purchase must be an expense on a credit card'
      using errcode = 'check_violation';
  end if;

  new.rate_ea_at_purchase := public.rate_ea_on(tx.account_id, tx.date);
  return new;
end;
$$;

revoke execute on function public.card_purchases_guard() from public, anon, authenticated;

create trigger card_purchases_guard
  before insert or update on public.card_purchases
  for each row execute function public.card_purchases_guard();

-- ---------------------------------------------------------------------------
-- RLS: users see and change only their own purchases.
-- ---------------------------------------------------------------------------
alter table public.card_purchases enable row level security;

create policy "card_purchases: select own"
  on public.card_purchases for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "card_purchases: insert own"
  on public.card_purchases for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "card_purchases: update own"
  on public.card_purchases for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "card_purchases: delete own"
  on public.card_purchases for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004). user_id comes from its default (auth.uid());
-- rate_ea_at_purchase is the database's. Update lets update_card_purchase
-- upsert the installments.
revoke all on table public.card_purchases from anon, authenticated;
grant select, delete on table public.card_purchases to authenticated;
grant insert (transaction_id, installments, is_international)
  on table public.card_purchases to authenticated;
grant update (installments, is_international) on table public.card_purchases to authenticated;

-- ---------------------------------------------------------------------------
-- Keep purchases in step with their transaction. When it stops being an
-- expense on a credit card (other account, other kind), the purchase goes;
-- when it moves to another card or date, its rate is looked up again.
--
-- security definer: rate_ea_at_purchase has no user grant. It only touches the
-- purchase of `new`, a transaction the caller was already allowed to write.
-- ---------------------------------------------------------------------------
create function public.transactions_card_purchase()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind <> 'expense'
     or not exists (
       select 1 from public.accounts a where a.id = new.account_id and a.type = 'credit_card'
     ) then
    delete from public.card_purchases cp where cp.transaction_id = new.id;
  else
    update public.card_purchases cp
       set rate_ea_at_purchase = public.rate_ea_on(new.account_id, new.date)
     where cp.transaction_id = new.id;
  end if;
  return null;
end;
$$;

revoke execute on function public.transactions_card_purchase() from public, anon, authenticated;

create trigger transactions_card_purchase
  after update of account_id, kind, date on public.transactions
  for each row
  when (old.account_id is distinct from new.account_id
        or old.kind is distinct from new.kind
        or old.date is distinct from new.date)
  execute function public.transactions_card_purchase();

-- ---------------------------------------------------------------------------
-- A card's rate history changed (a rate added, fixed or deleted): look up the
-- rate of each of its purchases again, so it's always the one in effect on
-- the purchase date. security definer for the same reason as above; it only
-- touches purchases on the account of the rate the caller wrote.
-- ---------------------------------------------------------------------------
create function public.account_rates_card_purchases()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.card_purchases cp
     set rate_ea_at_purchase = public.rate_ea_on(t.account_id, t.date)
    from public.transactions t
   where t.id = cp.transaction_id
     and (t.account_id = old.account_id or t.account_id = new.account_id);
  return null;
end;
$$;

revoke execute on function public.account_rates_card_purchases() from public, anon, authenticated;

create trigger account_rates_card_purchases
  after insert or update or delete on public.account_rates
  for each row execute function public.account_rates_card_purchases();

-- ---------------------------------------------------------------------------
-- An account that stops being a credit card has no purchases any more.
-- Runs as the caller: they're deleting rows of their own account.
-- ---------------------------------------------------------------------------
create function public.accounts_card_purchases()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.card_purchases cp
   using public.transactions t
   where t.id = cp.transaction_id
     and t.account_id = new.id;
  return null;
end;
$$;

revoke execute on function public.accounts_card_purchases() from public, anon, authenticated;

create trigger accounts_card_purchases
  after update of type on public.accounts
  for each row
  when (old.type = 'credit_card' and new.type <> 'credit_card')
  execute function public.accounts_card_purchases();

-- ---------------------------------------------------------------------------
-- A card expense and its installments are written together (ADR 0007): if
-- only the transaction were saved, it would silently count as 1 installment.
-- Both run as the caller: RLS, the column grants and both guards apply.
-- amount_minor is signed (negative: it's an expense).
-- ---------------------------------------------------------------------------
create function public.create_card_purchase(
  account_id       uuid,
  date             date,
  amount_minor     bigint,
  category_id      uuid,
  installments     int,
  is_international boolean default false,
  note             text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  tx_id uuid;
begin
  insert into public.transactions (account_id, date, amount_minor, kind, category_id, note)
  values (create_card_purchase.account_id, create_card_purchase.date,
          create_card_purchase.amount_minor, 'expense', create_card_purchase.category_id,
          create_card_purchase.note)
  returning id into tx_id;

  insert into public.card_purchases (transaction_id, installments, is_international)
  values (tx_id, create_card_purchase.installments, create_card_purchase.is_international);

  return tx_id;
end;
$$;

-- Rewrites one of the caller's expenses or incomes as a card expense and sets
-- its installments. Returns false if there's no such transaction (or it isn't
-- theirs, or it's a transfer, adjustment or engine row).
create function public.update_card_purchase(
  transaction_id   uuid,
  account_id       uuid,
  date             date,
  amount_minor     bigint,
  category_id      uuid,
  installments     int,
  is_international boolean default false,
  note             text default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.transactions t
     set account_id   = update_card_purchase.account_id,
         date         = update_card_purchase.date,
         amount_minor = update_card_purchase.amount_minor,
         kind         = 'expense',
         category_id  = update_card_purchase.category_id,
         note         = update_card_purchase.note
   where t.id = update_card_purchase.transaction_id
     and t.kind in ('expense', 'income');
  if not found then
    return false;
  end if;

  insert into public.card_purchases (transaction_id, installments, is_international)
  values (update_card_purchase.transaction_id, update_card_purchase.installments,
          update_card_purchase.is_international)
  on conflict on constraint card_purchases_pkey do update
    set installments     = excluded.installments,
        is_international = excluded.is_international;

  return true;
end;
$$;

revoke execute on function public.create_card_purchase(uuid, date, bigint, uuid, int, boolean, text)
  from public, anon;
revoke execute on function public.update_card_purchase(uuid, uuid, date, bigint, uuid, int, boolean, text)
  from public, anon;
grant execute on function public.create_card_purchase(uuid, date, bigint, uuid, int, boolean, text)
  to authenticated;
grant execute on function public.update_card_purchase(uuid, uuid, date, bigint, uuid, int, boolean, text)
  to authenticated;
