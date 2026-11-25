-- Labels (#22, SPEC §5.2): free-form tags, many per transaction, to group
-- spending across categories ("viaje", "regalo"). Expense and income only:
-- a transfer is neither, so it can't be labelled.

create table public.labels (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid()
             references auth.users (id) on delete cascade,
  -- Stored trimmed, so "Viaje" and " viaje " can't both exist.
  name       text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  -- null = no color chosen yet (labels created inline from a transaction).
  color      text check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One label per name per user, ignoring case. Also the index for user_id.
create unique index labels_user_name_key on public.labels (user_id, lower(name));

create trigger labels_set_updated_at
  before update on public.labels
  for each row execute function public.set_updated_at();

alter table public.labels enable row level security;

create policy "labels: select own"
  on public.labels for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "labels: insert own"
  on public.labels for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "labels: update own"
  on public.labels for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "labels: delete own"
  on public.labels for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004).
revoke all on table public.labels from anon, authenticated;
grant select, delete on table public.labels to authenticated;
grant insert (name, color) on table public.labels to authenticated;
grant update (name, color) on table public.labels to authenticated;

-- ---------------------------------------------------------------------------
-- transaction_labels: which labels a transaction has. Shaped as in SPEC §5.2
-- (primary key = the pair), plus user_id for RLS. No id or updated_at: a link
-- is only ever added or removed, never changed. Deleting the transaction or
-- the label removes the link.
-- ---------------------------------------------------------------------------
create table public.transaction_labels (
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  label_id       uuid not null references public.labels (id) on delete cascade,
  user_id        uuid not null default auth.uid()
                 references auth.users (id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (transaction_id, label_id)
);

-- The primary key covers transaction_id; label_id is also the Activity filter.
create index transaction_labels_label_id_idx on public.transaction_labels (label_id);
create index transaction_labels_user_id_idx on public.transaction_labels (user_id);

-- ---------------------------------------------------------------------------
-- A foreign key only proves the rows exist, not whose they are. The
-- transaction and the label must belong to the link's user, and the
-- transaction must be one the user can edit that isn't a transfer.
-- Runs as the caller, so RLS hides other users' rows: their ids look missing.
-- ---------------------------------------------------------------------------
create function public.transaction_labels_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tx public.transactions;
begin
  select * into tx from public.transactions t where t.id = new.transaction_id;
  if not found or tx.user_id <> new.user_id then
    raise exception 'transaction not found' using errcode = 'check_violation';
  end if;
  if tx.kind = 'transfer' or tx.source = 'engine' then
    raise exception 'only expenses and income can have labels'
      using errcode = 'check_violation';
  end if;

  if not exists (
    select 1 from public.labels l where l.id = new.label_id and l.user_id = new.user_id
  ) then
    raise exception 'label not found' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.transaction_labels_guard() from public, anon, authenticated;

create trigger transaction_labels_guard
  before insert on public.transaction_labels
  for each row execute function public.transaction_labels_guard();

alter table public.transaction_labels enable row level security;

create policy "transaction_labels: select own"
  on public.transaction_labels for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "transaction_labels: insert own"
  on public.transaction_labels for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "transaction_labels: delete own"
  on public.transaction_labels for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Explicit grants (ADR 0004). No update: a link is added or removed.
revoke all on table public.transaction_labels from anon, authenticated;
grant select, delete on table public.transaction_labels to authenticated;
grant insert (transaction_id, label_id) on table public.transaction_labels to authenticated;

-- ---------------------------------------------------------------------------
-- set_transaction_labels: makes `names` the transaction's labels, in one
-- database transaction (ADR 0007). Names are matched ignoring case; any that
-- don't exist yet are created (that's how "new label" works from a
-- transaction). An empty array removes every label.
-- Runs as the caller: RLS, grants and the guard apply as for direct writes.
-- Returns false if the transaction doesn't exist or isn't the caller's.
-- ---------------------------------------------------------------------------
create function public.set_transaction_labels(
  transaction_id uuid,
  names          text[]
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  wanted text[];
  label_ids uuid[];
begin
  if not exists (
    select 1 from public.transactions t where t.id = set_transaction_labels.transaction_id
  ) then
    return false;
  end if;

  -- Trimmed, without blanks or case-insensitive duplicates (first spelling wins).
  select coalesce(array_agg(n order by ord), '{}') into wanted
  from (
    select distinct on (lower(btrim(n))) btrim(n) as n, ord
    from unnest(coalesce(names, '{}')) with ordinality as u(n, ord)
    where btrim(n) <> ''
    order by lower(btrim(n)), ord
  ) d;

  if cardinality(wanted) > 10 then
    raise exception 'a transaction can have at most 10 labels'
      using errcode = 'check_violation';
  end if;

  insert into public.labels (name)
  select n from unnest(wanted) as n
  on conflict (user_id, lower(name)) do nothing;

  select coalesce(array_agg(l.id), '{}') into label_ids
  from public.labels l
  where lower(l.name) in (select lower(n) from unnest(wanted) as n);

  delete from public.transaction_labels tl
   where tl.transaction_id = set_transaction_labels.transaction_id
     and tl.label_id <> all (label_ids);

  insert into public.transaction_labels (transaction_id, label_id)
  select set_transaction_labels.transaction_id, id from unnest(label_ids) as id
  on conflict do nothing;

  return true;
end;
$$;

revoke execute on function public.set_transaction_labels(uuid, text[]) from public, anon;
grant execute on function public.set_transaction_labels(uuid, text[]) to authenticated;
