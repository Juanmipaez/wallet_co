-- Budget months and assignments (#52, SPEC §5.2, §9): each month the user
-- assigns received money to expense categories. Amounts are in the user's
-- base currency. To assign, carryover and received are derived, never stored.

-- ---------------------------------------------------------------------------
-- budget_months: one row per month the user has assigned money in. The
-- earliest one is where the budget starts (SPEC §9 "Starting money").
-- ---------------------------------------------------------------------------
create table public.budget_months (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid()
             references auth.users (id) on delete cascade,
  month      char(7) not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budget_months_user_month_key unique (user_id, month)
);

create trigger budget_months_set_updated_at
  before update on public.budget_months
  for each row execute function public.set_updated_at();

alter table public.budget_months enable row level security;

create policy "budget_months: select own"
  on public.budget_months for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "budget_months: insert own"
  on public.budget_months for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "budget_months: update own"
  on public.budget_months for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "budget_months: delete own"
  on public.budget_months for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004). No update grant: a month row only says "this
-- month has a budget"; its assignments are what change.
revoke all on table public.budget_months from anon, authenticated;
grant select, delete on table public.budget_months to authenticated;
grant insert (month) on table public.budget_months to authenticated;

-- ---------------------------------------------------------------------------
-- budget_assignments: money assigned to one expense category in one month.
-- A parent and its children can each have their own amount (SPEC §9). No row
-- means 0: set_budget_assignment deletes the row instead of storing 0.
-- ---------------------------------------------------------------------------
create table public.budget_assignments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  budget_month_id uuid not null references public.budget_months (id) on delete cascade,
  -- Deleting a category deletes its assignments: the money goes back to To assign.
  category_id     uuid not null references public.categories (id) on delete cascade,
  amount_minor    bigint not null check (amount_minor between 1 and 999999999999999),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint budget_assignments_month_category_key unique (budget_month_id, category_id)
);

create index budget_assignments_category_id_idx on public.budget_assignments (category_id);
create index budget_assignments_user_id_idx on public.budget_assignments (user_id);

create trigger budget_assignments_set_updated_at
  before update on public.budget_assignments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A foreign key only proves the rows exist, not whose they are. The month and
-- the category must be the assignment's user's, and the category an expense
-- one. Runs as the caller, so RLS hides other users' rows: they look missing.
-- ---------------------------------------------------------------------------
create function public.budget_assignments_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.budget_months bm
    where bm.id = new.budget_month_id and bm.user_id = new.user_id
  ) then
    raise exception 'budget month not found' using errcode = 'check_violation';
  end if;

  if not exists (
    select 1 from public.categories c
    where c.id = new.category_id and c.user_id = new.user_id and c.kind = 'expense'
  ) then
    raise exception 'only expense categories can have money assigned'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.budget_assignments_guard() from public, anon, authenticated;

create trigger budget_assignments_guard
  before insert or update on public.budget_assignments
  for each row execute function public.budget_assignments_guard();

alter table public.budget_assignments enable row level security;

create policy "budget_assignments: select own"
  on public.budget_assignments for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "budget_assignments: insert own"
  on public.budget_assignments for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "budget_assignments: update own"
  on public.budget_assignments for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "budget_assignments: delete own"
  on public.budget_assignments for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004).
revoke all on table public.budget_assignments from anon, authenticated;
grant select, delete on table public.budget_assignments to authenticated;
grant insert (budget_month_id, category_id, amount_minor)
  on table public.budget_assignments to authenticated;
grant update (amount_minor) on table public.budget_assignments to authenticated;

-- ---------------------------------------------------------------------------
-- A category that stops being an expense one (its kind is edited) can't keep
-- money assigned: the money goes back to To assign. Runs as the caller, who
-- just updated their own category.
-- ---------------------------------------------------------------------------
create function public.categories_drop_budget_assignments()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.budget_assignments ba where ba.category_id = new.id;
  return new;
end;
$$;

revoke execute on function public.categories_drop_budget_assignments() from public, anon, authenticated;

create trigger categories_drop_budget_assignments
  after update of kind on public.categories
  for each row
  when (old.kind = 'expense' and new.kind <> 'expense')
  execute function public.categories_drop_budget_assignments();

-- ---------------------------------------------------------------------------
-- set_budget_assignment: sets the money assigned to a category in a month, in
-- one database transaction (ADR 0007): creates the month row if needed, then
-- inserts, updates or (for 0) deletes the assignment.
-- Runs as the caller: RLS, grants and the guard apply as for direct writes.
-- ---------------------------------------------------------------------------
create function public.set_budget_assignment(
  month        text,
  category_id  uuid,
  amount_minor bigint
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  month_id uuid;
begin
  if set_budget_assignment.amount_minor is null or set_budget_assignment.amount_minor < 0 then
    raise exception 'the amount must be 0 or more' using errcode = 'check_violation';
  end if;

  insert into public.budget_months (month) values (set_budget_assignment.month)
  on conflict on constraint budget_months_user_month_key do nothing;

  select bm.id into month_id
  from public.budget_months bm
  where bm.user_id = (select auth.uid()) and bm.month = set_budget_assignment.month;

  if set_budget_assignment.amount_minor = 0 then
    delete from public.budget_assignments ba
    where ba.budget_month_id = month_id and ba.category_id = set_budget_assignment.category_id;
    return;
  end if;

  insert into public.budget_assignments (budget_month_id, category_id, amount_minor)
  values (month_id, set_budget_assignment.category_id, set_budget_assignment.amount_minor)
  on conflict on constraint budget_assignments_month_category_key
  do update set amount_minor = excluded.amount_minor;
end;
$$;

revoke execute on function public.set_budget_assignment(text, uuid, bigint) from public, anon;
grant execute on function public.set_budget_assignment(text, uuid, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- account_balances_on: each account's balance at the end of `p_date`, for the
-- budget's starting money (SPEC §9). Only accounts opened on or before that
-- day: opening balance + transactions dated up to it. The same ledger as
-- account_balances, cut at a date. Amounts as text, so they never pass
-- through a float. Runs as the caller: RLS shows only their accounts.
-- ---------------------------------------------------------------------------
create function public.account_balances_on(p_date date)
returns table (
  account_id    uuid,
  type          public.account_type,
  currency      char(3),
  balance_minor text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    a.id,
    a.type,
    a.currency,
    (a.opening_balance_minor + coalesce(sum(t.amount_minor), 0))::text
  from public.accounts a
  left join public.transactions t on t.account_id = a.id and t.date <= p_date
  where a.opening_date <= p_date
  group by a.id;
$$;

revoke execute on function public.account_balances_on(date) from public, anon;
grant execute on function public.account_balances_on(date) to authenticated;
