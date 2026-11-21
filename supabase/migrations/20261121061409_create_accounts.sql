-- Accounts (SPEC §5.2). Balances are never stored: balance = opening balance +
-- sum of transactions (transactions arrive in a later migration).

create type public.account_type as enum (
  'cash', 'savings', 'checking', 'wallet', 'credit_card', 'loan', 'cdt', 'investment', 'other'
);

create table public.accounts (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid()
                        references auth.users (id) on delete cascade,
  name                  text not null check (char_length(trim(name)) between 1 and 60),
  type                  public.account_type not null,
  currency              char(3) not null check (currency ~ '^[A-Z]{3}$'),
  institution           text,
  preset_code           text,
  color                 text check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon                  text,
  sort_order            integer not null default 0,
  archived_at           timestamptz,
  -- Minor units of `currency`. Negative = money owed (credit cards, loans).
  opening_balance_minor bigint not null default 0,
  opening_date          date not null,
  gmf_exempt            boolean not null default true,
  last_reconciled_at    timestamptz,
  engine_settings       jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index accounts_user_id_idx on public.accounts (user_id, sort_order);

create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: users see and change only their own accounts.
-- ---------------------------------------------------------------------------
alter table public.accounts enable row level security;

create policy "accounts: select own"
  on public.accounts for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "accounts: insert own"
  on public.accounts for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "accounts: update own"
  on public.accounts for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "accounts: delete own"
  on public.accounts for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004). user_id comes from its default (auth.uid());
-- engine and reconcile columns are written by the server only (M2).
revoke all on table public.accounts from anon, authenticated;
grant select, delete on table public.accounts to authenticated;
grant insert (
  name, type, currency, institution, preset_code, color, icon, sort_order,
  opening_balance_minor, opening_date
) on table public.accounts to authenticated;
grant update (
  name, type, currency, institution, preset_code, color, icon, sort_order,
  archived_at, opening_balance_minor, opening_date
) on table public.accounts to authenticated;
