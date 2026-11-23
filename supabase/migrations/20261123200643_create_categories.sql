-- Categories (SPEC §5.2): income or expense, at most two levels (parent → child).
-- Every user gets a default set at signup; existing users are backfilled below.

create type public.category_kind as enum ('income', 'expense');

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 40),
  kind        public.category_kind not null,
  -- Deleting a parent deletes its subcategories (the UI confirms first).
  parent_id   uuid references public.categories (id) on delete cascade,
  -- A lucide icon name; the app validates it against its curated list.
  icon        text check (icon ~ '^[a-z0-9-]{1,40}$'),
  color       text check (color ~ '^#[0-9a-fA-F]{6}$'),
  -- Fixed vs. flexible spending; flexible feeds safe-to-spend (SPEC §9).
  is_fixed    boolean not null default false,
  -- System categories are created by the app and used by engines and reconcile.
  -- They are found by system_key (never by name, which users may change).
  is_system   boolean not null default false,
  system_key  text,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint categories_system_key_matches_flag
    check ((system_key is not null) = is_system),
  constraint categories_system_key_matches_kind check (
    system_key is null
    or (kind = 'expense' and system_key in ('interest_fees', 'adjustments_out', 'other_expense'))
    or (kind = 'income' and system_key in ('savings_interest', 'adjustments_in', 'other_income'))
  ),
  constraint categories_system_key_unique unique (user_id, system_key)
);

-- No two siblings with the same name (case-insensitive). NULLS NOT DISTINCT so
-- the rule also holds for top-level categories (parent_id is null).
create unique index categories_sibling_name_key
  on public.categories (user_id, kind, parent_id, lower(name)) nulls not distinct;

-- For the parent_id cascade and "children of X" lookups.
create index categories_parent_id_idx on public.categories (parent_id);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Shape rules a CHECK can't express (they need other rows):
--   * a parent is a top-level, non-system category of the same user and kind;
--   * a category with subcategories can't become a subcategory or change kind;
--   * system categories keep their kind, stay top-level and can't be archived.
-- Runs as the caller, so RLS hides other users' rows: their ids look missing.
-- ---------------------------------------------------------------------------
create function public.categories_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent public.categories;
  has_children boolean;
begin
  if tg_op = 'UPDATE' and old.is_system
     and (new.kind <> old.kind or new.parent_id is not null or new.archived_at is not null) then
    raise exception 'system categories can''t change kind, get a parent or be archived'
      using errcode = 'check_violation';
  end if;

  has_children := tg_op = 'UPDATE'
    and exists (select 1 from public.categories c where c.parent_id = new.id);

  if new.parent_id is not null then
    select * into parent from public.categories c where c.id = new.parent_id;
    if not found or parent.user_id <> new.user_id or parent.id = new.id then
      raise exception 'parent category not found' using errcode = 'check_violation';
    end if;
    if parent.parent_id is not null then
      raise exception 'categories have at most two levels' using errcode = 'check_violation';
    end if;
    if parent.kind <> new.kind then
      raise exception 'a subcategory must have the same kind as its parent'
        using errcode = 'check_violation';
    end if;
    if parent.is_system or new.is_system then
      raise exception 'system categories can''t have or be subcategories'
        using errcode = 'check_violation';
    end if;
    if has_children then
      raise exception 'a category with subcategories can''t become a subcategory'
        using errcode = 'check_violation';
    end if;
  elsif has_children and new.kind <> old.kind then
    raise exception 'a category with subcategories can''t change kind'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.categories_guard() from public, anon, authenticated;

create trigger categories_guard
  before insert or update on public.categories
  for each row execute function public.categories_guard();

-- ---------------------------------------------------------------------------
-- RLS: users see and change only their own categories; system ones can't be
-- deleted (account deletion still removes them through the user_id cascade).
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;

create policy "categories: select own"
  on public.categories for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "categories: insert own"
  on public.categories for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "categories: update own"
  on public.categories for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "categories: delete own non-system"
  on public.categories for delete
  to authenticated
  using (user_id = (select auth.uid()) and not is_system);

-- Explicit grants (ADR 0004). is_system and system_key are set by the app only.
revoke all on table public.categories from anon, authenticated;
grant select, delete on table public.categories to authenticated;
grant insert (name, kind, parent_id, icon, color, is_fixed)
  on table public.categories to authenticated;
grant update (name, kind, parent_id, icon, color, is_fixed, archived_at)
  on table public.categories to authenticated;

-- ---------------------------------------------------------------------------
-- Default categories. Names are user data, seeded in the default locale (es-CO).
-- Idempotent: anything that already exists (same sibling name or system_key)
-- is skipped. Only called at signup and by the one-off backfill below, so a
-- user who renames or deletes a default never gets it back.
-- ---------------------------------------------------------------------------
create function public.seed_default_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, kind, icon, color, is_fixed, is_system, system_key)
  select p_user_id, d.name, d.kind::public.category_kind, d.icon, d.color, d.is_fixed,
         d.system_key is not null, d.system_key
  from (values
    -- expense
    ('Mercado',                   'expense', 'shopping-cart',  '#16a34a', false, null),
    ('Restaurantes y domicilios', 'expense', 'utensils',       '#ea580c', false, null),
    ('Transporte',                'expense', 'car',            '#2563eb', false, null),
    ('Vivienda',                  'expense', 'house',          '#9333ea', true,  null),
    ('Salud',                     'expense', 'heart-pulse',    '#dc2626', false, null),
    ('Entretenimiento',           'expense', 'film',           '#db2777', false, null),
    ('Suscripciones',             'expense', 'repeat',         '#0891b2', true,  null),
    ('Compras',                   'expense', 'shopping-bag',   '#ca8a04', false, null),
    ('Educación',                 'expense', 'graduation-cap', '#4f46e5', false, null),
    ('Regalos',                   'expense', 'gift',           '#e11d48', false, null),
    ('Viajes',                    'expense', 'plane',          '#0d9488', false, null),
    ('Otros gastos',              'expense', 'ellipsis',       '#64748b', false, 'other_expense'),
    ('Intereses y comisiones',    'expense', 'percent',        '#64748b', false, 'interest_fees'),
    ('Ajustes',                   'expense', 'scale',          '#64748b', false, 'adjustments_out'),
    -- income
    ('Salario',                   'income',  'briefcase',      '#16a34a', false, null),
    ('Honorarios',                'income',  'laptop',         '#2563eb', false, null),
    ('Regalos recibidos',         'income',  'gift',           '#e11d48', false, null),
    ('Otros ingresos',            'income',  'ellipsis',       '#64748b', false, 'other_income'),
    ('Rendimientos',              'income',  'piggy-bank',     '#64748b', false, 'savings_interest'),
    ('Ajustes',                   'income',  'scale',          '#64748b', false, 'adjustments_in')
  ) as d(name, kind, icon, color, is_fixed, system_key)
  on conflict do nothing;

  -- Subcategories take their parent's color and fixed flag.
  insert into public.categories (user_id, name, kind, parent_id, icon, color, is_fixed)
  select p_user_id, d.name, p.kind, p.id, d.icon, p.color, p.is_fixed
  from (values
    ('Transporte', 'Gasolina',            'fuel'),
    ('Transporte', 'Transporte público',  'bus'),
    ('Transporte', 'Taxi y apps',         'car-taxi-front'),
    ('Vivienda',   'Arriendo',            'key-round'),
    ('Vivienda',   'Servicios públicos',  'lightbulb'),
    ('Vivienda',   'Internet y celular',  'wifi')
  ) as d(parent_name, name, icon)
  join public.categories p
    on p.user_id = p_user_id
   and p.kind = 'expense'
   and p.parent_id is null
   and p.name = d.parent_name
  on conflict do nothing;
end;
$$;

revoke execute on function public.seed_default_categories(uuid) from public, anon, authenticated;

-- Signup now also seeds the default categories. Same body as in
-- 20261116162308_create_profiles.sql plus the seed call.
create or replace function public.handle_new_user()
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
  perform public.seed_default_categories(new.id);
  return new;
end;
$$;

-- Backfill: users who signed up before this migration.
select public.seed_default_categories(id) from auth.users;
