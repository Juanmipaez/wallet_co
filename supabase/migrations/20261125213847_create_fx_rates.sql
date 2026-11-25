-- Exchange rates (#23, SPEC §7, ADR 0008): one row per day and currency, as
-- "units of `quote` per 1 USD". Any pair converts through USD:
-- rate(A → B) = rate_per_usd(B) / rate_per_usd(A). USD itself is always 1 and
-- isn't stored.
--
-- Global, not per user: every signed-in user reads the same rates. Only the
-- daily cron route (/api/cron/fx) writes them, with the secret key
-- (service_role), so users get no write policies or grants.

create table public.fx_rates (
  date         date not null,
  quote        char(3) not null check (quote ~ '^[A-Z]{3}$' and quote <> 'USD'),
  rate_per_usd numeric(20, 10) not null check (rate_per_usd > 0),
  -- Where the rate came from: 'trm' (datos.gov.co) or 'ecb' (Frankfurter).
  source       text not null check (source in ('trm', 'ecb')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (date, quote)
);

-- "Latest rate on or before a date" per quote (fx_rates_on) walks this backwards.
create index fx_rates_quote_date_idx on public.fx_rates (quote, date desc);

create trigger fx_rates_set_updated_at
  before update on public.fx_rates
  for each row execute function public.set_updated_at();

alter table public.fx_rates enable row level security;

create policy "fx_rates: signed-in users read"
  on public.fx_rates for select
  to authenticated
  using (true);

-- Explicit grants (ADR 0004). service_role bypasses RLS but still needs
-- table privileges, because new tables aren't exposed automatically.
revoke all on table public.fx_rates from anon, authenticated, service_role;
grant select on table public.fx_rates to authenticated;
grant select, insert, update on table public.fx_rates to service_role;

-- ---------------------------------------------------------------------------
-- fx_rates_on(day): for each currency, the latest rate on or before `day`,
-- with the date it's from. A date older than `day` means that day had no rate
-- (weekend, holiday, fetch failed): SPEC §7 says use the last known one and
-- flag it, so the app compares the two dates. The rate is text so it never
-- passes through a float on its way to decimal.js (PostgREST sends numeric as
-- a JSON number).
-- ---------------------------------------------------------------------------
create function public.fx_rates_on(p_date date)
returns table (quote char(3), date date, rate_per_usd text)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct on (r.quote) r.quote, r.date, r.rate_per_usd::text
  from public.fx_rates r
  where r.date <= p_date
  order by r.quote, r.date desc;
$$;

revoke execute on function public.fx_rates_on(date) from public, anon;
grant execute on function public.fx_rates_on(date) to authenticated, service_role;
