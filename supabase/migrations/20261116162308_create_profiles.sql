-- Profiles (SPEC §5.2) + the shared updated_at trigger used by every user table.

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current on every UPDATE.
-- ---------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user (1:1, so user_id is the primary key).
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  display_name     text,
  base_currency    char(3) not null default 'COP'
                   check (base_currency ~ '^[A-Z]{3}$'),
  locale           text not null default 'es-CO'
                   check (locale in ('es-CO', 'en')),
  -- IANA name; validated with zod in the app (a CHECK can't query pg_timezone_names).
  timezone         text not null default 'America/Bogota',
  invite_code_used text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: users read and edit only their own profile. No insert/delete policies:
-- the signup trigger creates the row, and deleting the auth user cascades.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "profiles: select own"
  on public.profiles for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "profiles: update own"
  on public.profiles for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Explicit grants (auto_expose_new_tables = false). Users can't change
-- user_id, invite_code_used or the timestamps.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name, base_currency, locale, timezone)
  on table public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Signup: create the profile when an auth user is inserted.
-- security definer so it can write past RLS; empty search_path so every
-- name is schema-qualified and can't be hijacked.
-- ---------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
