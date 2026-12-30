-- Institution presets (#74, SPEC §2 principle 5, §5.2): templates that only
-- pre-fill the account form (name, type, color, engine settings). An account
-- made from one is an ordinary account; `accounts.preset_code` remembers which
-- preset it started from.
--
-- Global, not per user: every signed-in user reads the same rows, nobody
-- writes them from the app. They change only through a new migration.
--
-- `defaults` = { "products": [{ "type": <account_type>, "engine_settings": {…} }] },
-- parsed by zod in src/lib/presets/schemas.ts against SPEC §5.3. It never
-- holds interest rates (they change too often; the user adds them) nor
-- per-customer settings (statement and due days, credit limit, last 4).

create table public.institution_presets (
  code       text primary key check (code ~ '^[a-z][a-z0-9_]{1,29}$'),
  name       text not null check (char_length(trim(name)) between 1 and 40),
  country    char(2) not null check (country ~ '^[A-Z]{2}$'),
  color      text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  logo_url   text,
  defaults   jsonb not null default '{}'::jsonb check (jsonb_typeof(defaults) = 'object'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger institution_presets_set_updated_at
  before update on public.institution_presets
  for each row execute function public.set_updated_at();

alter table public.institution_presets enable row level security;

create policy "institution_presets: signed-in users read"
  on public.institution_presets for select
  to authenticated
  using (true);

-- Explicit grants (ADR 0004).
revoke all on table public.institution_presets from anon, authenticated, service_role;
grant select on table public.institution_presets to authenticated;

-- Colombian presets. Generic defaults only: the BBVA installments are the
-- ones SPEC §5.3 records, Nu savings pay daily interest (SPEC §6.2) but the
-- rate is left to the user. Colors are dark enough for the white type icon.
insert into public.institution_presets (code, name, country, color, sort_order, defaults) values
  ('bancolombia', 'Bancolombia', 'CO', '#2c2a29', 10, '{
    "products": [
      { "type": "savings", "engine_settings": {} },
      { "type": "credit_card", "engine_settings": {} }
    ]
  }'),
  ('nu', 'Nu', 'CO', '#820ad1', 20, '{
    "products": [
      { "type": "savings", "engine_settings": { "interest_enabled": true, "day_count": 365 } },
      { "type": "credit_card", "engine_settings": {} }
    ]
  }'),
  ('bbva', 'BBVA', 'CO', '#004481', 30, '{
    "products": [
      { "type": "savings", "engine_settings": {} },
      { "type": "credit_card", "engine_settings": { "default_installments": 12, "default_installments_international": 36 } }
    ]
  }'),
  ('nequi', 'Nequi', 'CO', '#da0081', 40, '{
    "products": [
      { "type": "wallet", "engine_settings": {} }
    ]
  }'),
  ('davivienda', 'Davivienda', 'CO', '#c8102e', 50, '{
    "products": [
      { "type": "savings", "engine_settings": {} },
      { "type": "credit_card", "engine_settings": {} }
    ]
  }');

-- accounts.preset_code (there since the accounts table, unused until now:
-- null on every row) now has to name a preset.
alter table public.accounts
  add constraint accounts_preset_code_fkey
  foreign key (preset_code) references public.institution_presets (code)
  on update cascade on delete set null;

create index accounts_preset_code_idx on public.accounts (preset_code)
  where preset_code is not null;
