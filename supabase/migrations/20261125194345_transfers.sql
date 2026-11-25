-- Transfers between accounts (#21, SPEC §5.2).
-- A transfer is two `transfer` rows sharing transfer_group_id: money out of one
-- account (amount < 0) and the same amount into another (amount > 0), on the
-- same date. Same currency only for now; cross-currency transfers come in #23.
--
-- Both legs are always written together: create_transfer / update_transfer
-- below write them in one statement, and the app deletes a transfer with
-- `delete … where transfer_group_id = …`. The pair check at commit time
-- catches anything that would leave a transfer half-written (ADR 0007).

-- A transfer moves money between the user's own accounts: it's neither an
-- expense nor an income, so it has no category (and stays out of totals).
alter table public.transactions
  add constraint transactions_transfer_has_no_category
  check (kind <> 'transfer' or category_id is null);

-- What create_transfer needs; it runs as the caller (security invoker).
grant insert (transfer_group_id) on table public.transactions to authenticated;

-- ---------------------------------------------------------------------------
-- Pair check. Every touched transfer group must, at commit, be gone (0 rows)
-- or be exactly one valid pair: two rows of the same user, in two different
-- accounts with the same currency, on the same date, amounts that cancel out.
-- security definer so it sees every row of the group, not only the caller's:
-- a group id reused across users must fail, not look fine to each of them.
-- ---------------------------------------------------------------------------
create function public.transactions_transfer_pair_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  group_id uuid;
  legs     int;
  users    int;
  accounts int;
  currencies int;
  dates    int;
  total    numeric;
  negatives int;
begin
  foreach group_id in array array_remove(array[
    case when tg_op <> 'DELETE' then new.transfer_group_id end,
    case when tg_op <> 'INSERT' then old.transfer_group_id end
  ], null) loop
    select count(*),
           count(distinct t.user_id),
           count(distinct t.account_id),
           count(distinct a.currency),
           count(distinct t.date),
           coalesce(sum(t.amount_minor), 0),
           count(*) filter (where t.amount_minor < 0)
      into legs, users, accounts, currencies, dates, total, negatives
      from public.transactions t
      join public.accounts a on a.id = t.account_id
     where t.transfer_group_id = group_id;

    continue when legs = 0;

    if legs <> 2 or users <> 1 or negatives <> 1 then
      raise exception 'a transfer needs exactly one leg out and one leg in'
        using errcode = 'check_violation';
    end if;
    if accounts <> 2 then
      raise exception 'a transfer must be between two different accounts'
        using errcode = 'check_violation';
    end if;
    if currencies <> 1 then
      raise exception 'both accounts of a transfer must have the same currency'
        using errcode = 'check_violation';
    end if;
    if dates <> 1 then
      raise exception 'both legs of a transfer must have the same date'
        using errcode = 'check_violation';
    end if;
    if total <> 0 then
      raise exception 'the legs of a transfer must cancel out'
        using errcode = 'check_violation';
    end if;
  end loop;

  return null;
end;
$$;

revoke execute on function public.transactions_transfer_pair_check()
  from public, anon, authenticated;

-- Deferred: checked at commit, so a group can be rewritten in several steps
-- inside one database transaction. Rows that aren't transfers have no group
-- id, so the loop above does nothing for them. (A WHEN clause can't cover
-- this: on DELETE it can't mention NEW.)
create constraint trigger transactions_transfer_pair
  after insert or update or delete on public.transactions
  deferrable initially deferred
  for each row
  execute function public.transactions_transfer_pair_check();

-- ---------------------------------------------------------------------------
-- create_transfer: writes both legs in one statement and returns the group id.
-- Runs as the caller: RLS, column grants and transactions_guard (the accounts
-- must be the caller's) all apply as if the app inserted the rows itself.
-- `amount_minor` is the positive amount moved.
-- ---------------------------------------------------------------------------
create function public.create_transfer(
  from_account_id uuid,
  to_account_id   uuid,
  amount_minor    bigint,
  date            date,
  note            text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  group_id uuid := gen_random_uuid();
begin
  if amount_minor is null or amount_minor <= 0 then
    raise exception 'the amount of a transfer must be positive'
      using errcode = 'check_violation';
  end if;

  insert into public.transactions
    (account_id, date, amount_minor, kind, note, transfer_group_id)
  values
    (from_account_id, create_transfer.date, -create_transfer.amount_minor, 'transfer',
     create_transfer.note, group_id),
    (to_account_id, create_transfer.date, create_transfer.amount_minor, 'transfer',
     create_transfer.note, group_id);

  return group_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- update_transfer: rewrites both legs of one of the caller's transfers in one
-- statement. The leg going out (amount < 0) gets from_account_id, the other
-- to_account_id. Returns false if there's no such transfer (or it isn't theirs).
-- ---------------------------------------------------------------------------
create function public.update_transfer(
  transfer_group_id uuid,
  from_account_id   uuid,
  to_account_id     uuid,
  amount_minor      bigint,
  date              date,
  note              text default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if amount_minor is null or amount_minor <= 0 then
    raise exception 'the amount of a transfer must be positive'
      using errcode = 'check_violation';
  end if;

  update public.transactions t
     set account_id   = case when t.amount_minor < 0 then from_account_id else to_account_id end,
         amount_minor = case when t.amount_minor < 0
                             then -update_transfer.amount_minor
                             else update_transfer.amount_minor end,
         date         = update_transfer.date,
         note         = update_transfer.note
   where t.transfer_group_id = update_transfer.transfer_group_id
     and t.kind = 'transfer';

  return found;
end;
$$;

revoke execute on function public.create_transfer(uuid, uuid, bigint, date, text)
  from public, anon;
revoke execute on function public.update_transfer(uuid, uuid, uuid, bigint, date, text)
  from public, anon;
grant execute on function public.create_transfer(uuid, uuid, bigint, date, text)
  to authenticated;
grant execute on function public.update_transfer(uuid, uuid, uuid, bigint, date, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- The other leg of a transfer, so lists can show "Nequi → BBVA". PostgREST
-- treats a function like this as a computed to-one relationship:
--   select=*,counterpart:transfer_counterpart(account_id, account:accounts(name))
-- Runs as the caller (RLS applies); null for rows that aren't transfers.
-- ---------------------------------------------------------------------------
create function public.transfer_counterpart(public.transactions)
returns setof public.transactions
rows 1
language sql
stable
security invoker
set search_path = ''
as $$
  select t.* from public.transactions t
   where t.transfer_group_id = $1.transfer_group_id
     and t.id <> $1.id
$$;

revoke execute on function public.transfer_counterpart(public.transactions) from public, anon;
grant execute on function public.transfer_counterpart(public.transactions) to authenticated;
