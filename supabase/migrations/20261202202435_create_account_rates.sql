-- Interest rate history and engine settings (#35, SPEC §5.2, §5.3, §6.1).

-- ---------------------------------------------------------------------------
-- account_rates: the E.A. rate of an account from a date on. A rate change is
-- a new row; the engines use the latest row on or before each day.
-- ---------------------------------------------------------------------------
create table public.account_rates (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  account_id      uuid not null references public.accounts (id) on delete cascade,
  -- Decimal fraction: 0.0935 = 9,35 % E.A. Up to 100 %: Colombia's usury cap
  -- is far below that, so anything higher is a typo.
  rate_ea         numeric(12,8) not null check (rate_ea >= 0 and rate_ea <= 1),
  effective_from  date not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (account_id, effective_from)
);

-- account_id is covered by the unique index; user_id for RLS.
create index account_rates_user_id_idx on public.account_rates (user_id);

create trigger account_rates_set_updated_at
  before update on public.account_rates
  for each row execute function public.set_updated_at();

-- A foreign key only proves the account exists, not whose it is. Runs as the
-- caller, so RLS hides other users' accounts: their ids look missing.
create function public.account_rates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.account_id <> old.account_id)
     and not exists (
       select 1 from public.accounts a where a.id = new.account_id and a.user_id = new.user_id
     ) then
    raise exception 'account not found' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.account_rates_guard() from public, anon, authenticated;

create trigger account_rates_guard
  before insert or update on public.account_rates
  for each row execute function public.account_rates_guard();

-- ---------------------------------------------------------------------------
-- RLS: users see and change only their own rates.
-- ---------------------------------------------------------------------------
alter table public.account_rates enable row level security;

create policy "account_rates: select own"
  on public.account_rates for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "account_rates: insert own"
  on public.account_rates for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "account_rates: update own"
  on public.account_rates for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "account_rates: delete own"
  on public.account_rates for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004). user_id comes from its default (auth.uid()).
-- Update lets the app upsert: a second rate on the same date replaces the
-- first. PostgREST's upsert sets every column it sends, account_id included;
-- the guard keeps a rate on the user's own accounts.
revoke all on table public.account_rates from anon, authenticated;
grant select, delete on table public.account_rates to authenticated;
grant insert (account_id, rate_ea, effective_from) on table public.account_rates to authenticated;
grant update (account_id, rate_ea, effective_from) on table public.account_rates to authenticated;

-- ---------------------------------------------------------------------------
-- engine_settings becomes user-editable: it's the user's description of their
-- bank product, validated by zod in the server action (SPEC §5.3). The engines
-- parse it again and ignore anything invalid, so a hand-written value can't
-- make them post garbage. The database only insists on a JSON object.
-- ---------------------------------------------------------------------------
alter table public.accounts
  add constraint accounts_engine_settings_object
  check (jsonb_typeof(engine_settings) = 'object');

grant insert (engine_settings), update (engine_settings) on table public.accounts to authenticated;
