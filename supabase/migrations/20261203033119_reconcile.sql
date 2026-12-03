-- Reconcile (#41, SPEC §3.1, principle 4): the user types the real bank
-- balance, the app posts the difference as an adjustment and remembers when.

-- ---------------------------------------------------------------------------
-- reconcile_account(account, balance) posts `balance − app balance` as an
-- `adjustment` (source = 'reconcile', dated today in the user's timezone, in
-- "Ajustes" of the money's direction) and sets accounts.last_reconciled_at.
-- A difference of 0 posts nothing and only updates the date. Returns the
-- difference posted. `balance_minor` follows the sign convention: what the
-- user owes on a card is negative (the app converts what they typed).
--
-- security definer (ADR 0011): source and last_reconciled_at are server-owned
-- columns (no user grant), so the function checks the caller itself: the
-- account must be auth.uid()'s and not archived. The account row is locked so
-- two reconciles at once can't both post the same difference.
-- ---------------------------------------------------------------------------
create function public.reconcile_account(account_id uuid, balance_minor bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid        uuid := auth.uid();
  account    public.accounts;
  today      date;
  difference bigint;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  if reconcile_account.balance_minor is null then
    raise exception 'the balance is required' using errcode = 'check_violation';
  end if;

  select * into account
  from public.accounts a
  where a.id = reconcile_account.account_id and a.user_id = uid
  for update;
  if not found then
    raise exception 'account not found' using errcode = 'no_data_found';
  end if;
  if account.archived_at is not null then
    raise exception 'an archived account can''t be reconciled' using errcode = 'check_violation';
  end if;

  select (now() at time zone p.timezone)::date into today
  from public.profiles p where p.user_id = uid;
  today := coalesce(today, (now() at time zone 'America/Bogota')::date);

  -- The same balance as account_balances: opening + every transaction.
  difference := reconcile_account.balance_minor - account.opening_balance_minor
    - coalesce((select sum(t.amount_minor) from public.transactions t
                where t.account_id = account.id), 0);

  if difference <> 0 then
    insert into public.transactions
      (user_id, account_id, date, amount_minor, kind, category_id, source)
    values (
      uid, account.id, today, difference, 'adjustment',
      (select c.id from public.categories c
       where c.user_id = uid
         and c.system_key = case when difference > 0 then 'adjustments_in' else 'adjustments_out' end),
      'reconcile'
    );
  end if;

  update public.accounts a set last_reconciled_at = now() where a.id = account.id;

  return difference;
end;
$$;

revoke execute on function public.reconcile_account(uuid, bigint) from public, anon;
grant execute on function public.reconcile_account(uuid, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Users edit only their own entries. A reconcile adjustment can be deleted
-- (that undoes it) but not edited: the next reconcile is the way to change it.
-- ---------------------------------------------------------------------------
drop policy "transactions: update own non-engine" on public.transactions;

create policy "transactions: update own user rows"
  on public.transactions for update
  to authenticated
  using (user_id = (select auth.uid()) and source = 'user')
  with check (
    user_id = (select auth.uid())
    and kind in ('expense', 'income', 'transfer', 'adjustment')
  );
