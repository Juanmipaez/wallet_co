-- GMF, the 4×1000 (#36, SPEC §6.4, ADR 0009): a linked fee on every outflow
-- from a non-exempt COP account, written by a trigger in the same write.

-- ---------------------------------------------------------------------------
-- accounts.gmf_exempt becomes user-editable. Only COP savings, checking and
-- wallets can be charged GMF; every other account stays exempt (the account
-- form saves them so), which also keeps a type change from hiding fees.
-- ---------------------------------------------------------------------------
alter table public.accounts
  add constraint accounts_gmf_only_on_cop_deposits
  check (gmf_exempt or (currency = 'COP' and type in ('savings', 'checking', 'wallet')));

grant insert (gmf_exempt), update (gmf_exempt) on table public.accounts to authenticated;

-- ---------------------------------------------------------------------------
-- The fee. After an expense or transfer leg is written, create, update or
-- delete its `fee` row: −⌈0,004 · |amount|⌉ minor units, same account and
-- date, system "interest_fees" category, engine_key gmf:<outflow id>,
-- parent_tx_id = the outflow (so deleting the outflow cascades to the fee).
-- Mirrors gmfFee / appliesGmf in src/lib/finance/gmf.ts: keep both in step.
--
-- Recomputed only when the amount, account, kind or date changes, with the
-- account's current gmf_exempt: changing the flag applies from then on, and
-- editing a note never adds a fee to an old outflow.
--
-- security definer: users can't write engine rows (RLS and column grants), so
-- the trigger writes as the owner. It only touches the fee of `new`, a row
-- the caller was already allowed to write.
-- ---------------------------------------------------------------------------
create function public.transactions_gmf()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fee_key constant text := 'gmf:' || new.id;
  fee_amount bigint;
  fee_category uuid;
  pays boolean;
begin
  if tg_op = 'UPDATE'
     and new.account_id = old.account_id
     and new.amount_minor = old.amount_minor
     and new.kind = old.kind
     and new.date = old.date then
    return null;
  end if;

  select not a.gmf_exempt and a.currency = 'COP'
  into pays
  from public.accounts a
  where a.id = new.account_id;

  if not coalesce(pays, false)
     or new.amount_minor >= 0
     or new.kind not in ('expense', 'transfer') then
    delete from public.transactions t where t.parent_tx_id = new.id and t.engine_key = fee_key;
    return null;
  end if;

  fee_amount := -((abs(new.amount_minor) * 4 + 999) / 1000);

  update public.transactions t
  set account_id = new.account_id, date = new.date, amount_minor = fee_amount
  where t.parent_tx_id = new.id and t.engine_key = fee_key;

  if not found then
    select c.id into fee_category
    from public.categories c
    where c.user_id = new.user_id and c.system_key = 'interest_fees';

    insert into public.transactions
      (user_id, account_id, date, amount_minor, kind, category_id, source, engine_key, parent_tx_id)
    values
      (new.user_id, new.account_id, new.date, fee_amount, 'fee', fee_category, 'engine', fee_key, new.id);
  end if;

  return null;
end;
$$;

revoke execute on function public.transactions_gmf() from public, anon, authenticated;

-- Engine rows (the fee itself, later interest) never pay GMF.
create trigger transactions_gmf
  after insert or update of account_id, amount_minor, kind, date on public.transactions
  for each row
  when (new.source <> 'engine')
  execute function public.transactions_gmf();

-- ---------------------------------------------------------------------------
-- category_usage: count only what the user recorded. With a fee on every
-- outflow, engine rows would push "Intereses y comisiones" to the first
-- quick-add chip and make it the "last used" category of every account.
-- ---------------------------------------------------------------------------
create or replace view public.category_usage
with (security_invoker = true) as
select
  c.id as category_id,
  (count(t.id) filter (where t.date >= current_date - 90))::int as use_count,
  (
    select t2.account_id
    from public.transactions t2
    where t2.category_id = c.id and t2.source <> 'engine'
    order by t2.date desc, t2.created_at desc
    limit 1
  ) as last_account_id
from public.categories c
left join public.transactions t on t.category_id = c.id and t.source <> 'engine'
group by c.id;

-- ---------------------------------------------------------------------------
-- A transaction's GMF fee, for PostgREST embedding (a computed relationship,
-- like transfer_counterpart): the activity list shows the fee under its
-- outflow instead of as a row of its own.
--   select=*,gmf:gmf_fee(amount_minor)
-- Runs as the caller (RLS applies); null when the transaction has no fee.
-- ---------------------------------------------------------------------------
create function public.gmf_fee(public.transactions)
returns setof public.transactions
rows 1
language sql
stable
security invoker
set search_path = ''
as $$
  select t.* from public.transactions t
   where t.parent_tx_id = $1.id
     and t.engine_key = 'gmf:' || $1.id
$$;

revoke execute on function public.gmf_fee(public.transactions) from public, anon;
grant execute on function public.gmf_fee(public.transactions) to authenticated;
