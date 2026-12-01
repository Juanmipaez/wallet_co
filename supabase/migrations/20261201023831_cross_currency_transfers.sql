-- Cross-currency transfers (#23, SPEC §5.2, §7).
-- A transfer is still two `transfer` rows sharing transfer_group_id, but the
-- accounts may now have different currencies. Then each leg keeps its own
-- amount in its own account's currency (they don't cancel out) and both store
-- the implied rate: units of the "in" currency per 1 unit of the "out"
-- currency, as typed by the user. The app computes it (src/lib/finance/fx.ts);
-- one leg is never derived from the other afterwards.
--
-- Same-currency transfers are unchanged: legs cancel out, fx_rate is null.

-- fx_rate belongs to cross-currency transfer legs only.
alter table public.transactions
  add constraint transactions_fx_rate_only_on_transfers
  check (fx_rate is null or (kind = 'transfer' and fx_rate > 0));

-- What create_transfer / update_transfer need; they run as the caller.
grant insert (fx_rate) on table public.transactions to authenticated;
grant update (fx_rate) on table public.transactions to authenticated;

-- ---------------------------------------------------------------------------
-- Pair check (replaces the one from 20261125194345_transfers.sql). Every
-- touched transfer group must, at commit, be gone (0 rows) or be exactly one
-- valid pair: two rows of the same user, in two different accounts, on the
-- same date, one leg out and one in. Then:
--   same currency      → amounts cancel out and fx_rate is null on both;
--   different currency → both legs carry the same, non-null fx_rate.
-- ---------------------------------------------------------------------------
create or replace function public.transactions_transfer_pair_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  group_id   uuid;
  legs       int;
  users      int;
  accounts   int;
  currencies int;
  dates      int;
  total      numeric;
  negatives  int;
  rates      int;
  with_rate  int;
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
           count(*) filter (where t.amount_minor < 0),
           count(distinct t.fx_rate),
           count(t.fx_rate)
      into legs, users, accounts, currencies, dates, total, negatives, rates, with_rate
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
    if dates <> 1 then
      raise exception 'both legs of a transfer must have the same date'
        using errcode = 'check_violation';
    end if;
    if currencies = 1 then
      if total <> 0 then
        raise exception 'the legs of a same-currency transfer must cancel out'
          using errcode = 'check_violation';
      end if;
      if with_rate <> 0 then
        raise exception 'a same-currency transfer has no exchange rate'
          using errcode = 'check_violation';
      end if;
    elsif with_rate <> 2 or rates <> 1 then
      raise exception 'both legs of a cross-currency transfer need the same exchange rate'
        using errcode = 'check_violation';
    end if;
  end loop;

  return null;
end;
$$;

-- create or replace keeps the existing revoke; repeated here so it's explicit.
revoke execute on function public.transactions_transfer_pair_check()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_transfer / update_transfer take both amounts now. The old signatures
-- go away (no caller can keep using them: they can't express a rate).
-- amount_out_minor and amount_in_minor are positive; fx_rate is null for a
-- same-currency transfer. The pair check enforces the rest at commit.
-- ---------------------------------------------------------------------------
drop function public.create_transfer(uuid, uuid, bigint, date, text);
drop function public.update_transfer(uuid, uuid, uuid, bigint, date, text);

create function public.create_transfer(
  from_account_id  uuid,
  to_account_id    uuid,
  amount_out_minor bigint,
  amount_in_minor  bigint,
  fx_rate          numeric,
  date             date,
  note             text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  group_id uuid := gen_random_uuid();
begin
  if amount_out_minor is null or amount_out_minor <= 0
     or amount_in_minor is null or amount_in_minor <= 0 then
    raise exception 'the amounts of a transfer must be positive'
      using errcode = 'check_violation';
  end if;

  insert into public.transactions
    (account_id, date, amount_minor, kind, note, transfer_group_id, fx_rate)
  values
    (from_account_id, create_transfer.date, -create_transfer.amount_out_minor, 'transfer',
     create_transfer.note, group_id, create_transfer.fx_rate),
    (to_account_id, create_transfer.date, create_transfer.amount_in_minor, 'transfer',
     create_transfer.note, group_id, create_transfer.fx_rate);

  return group_id;
end;
$$;

-- Rewrites both legs of one of the caller's transfers in one statement. The
-- leg going out (amount < 0) gets from_account_id, the other to_account_id.
-- Returns false if there's no such transfer (or it isn't theirs).
create function public.update_transfer(
  transfer_group_id uuid,
  from_account_id   uuid,
  to_account_id     uuid,
  amount_out_minor  bigint,
  amount_in_minor   bigint,
  fx_rate           numeric,
  date              date,
  note              text default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if amount_out_minor is null or amount_out_minor <= 0
     or amount_in_minor is null or amount_in_minor <= 0 then
    raise exception 'the amounts of a transfer must be positive'
      using errcode = 'check_violation';
  end if;

  update public.transactions t
     set account_id   = case when t.amount_minor < 0 then from_account_id else to_account_id end,
         amount_minor = case when t.amount_minor < 0
                             then -update_transfer.amount_out_minor
                             else update_transfer.amount_in_minor end,
         fx_rate      = update_transfer.fx_rate,
         date         = update_transfer.date,
         note         = update_transfer.note
   where t.transfer_group_id = update_transfer.transfer_group_id
     and t.kind = 'transfer';

  return found;
end;
$$;

revoke execute on function public.create_transfer(uuid, uuid, bigint, bigint, numeric, date, text)
  from public, anon;
revoke execute on function public.update_transfer(uuid, uuid, uuid, bigint, bigint, numeric, date, text)
  from public, anon;
grant execute on function public.create_transfer(uuid, uuid, bigint, bigint, numeric, date, text)
  to authenticated;
grant execute on function public.update_transfer(uuid, uuid, uuid, bigint, bigint, numeric, date, text)
  to authenticated;
