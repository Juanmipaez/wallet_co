-- Invite codes (#76, SPEC §3.1, ADR 0012): new sign-ups need a code, typed
-- on the welcome screen, before they can use the app.
--
-- Only accounts created after this migration are gated: a trigger marks them
-- with app_metadata.invite_required, which users can't write and which the
-- proxy reads from the JWT. Existing users carry no mark, so nothing changes
-- for them, and no backfill is needed.

-- ---------------------------------------------------------------------------
-- invite_codes: created by the owner in the SQL editor (DEVELOPMENT.md).
-- Personal by default (max_uses 1); a shared code has a higher limit.
-- ---------------------------------------------------------------------------
create table public.invite_codes (
  code        text primary key check (code ~ '^[A-Z0-9-]{4,32}$'),
  max_uses    int not null default 1 check (max_uses >= 1),
  uses        int not null default 0,
  expires_at  timestamptz,
  created_at  timestamptz not null default now(),
  check (uses between 0 and max_uses)
);

-- Not readable by users at all: RLS on with no policies, and no grants
-- (ADR 0004). Only redeem_invite_code touches it.
alter table public.invite_codes enable row level security;
revoke all on table public.invite_codes from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Mark every new auth user as needing a code. BEFORE INSERT, so the flag is
-- in the row GoTrue inserts and in the first token it issues.
-- ---------------------------------------------------------------------------
create function public.require_invite_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.raw_app_meta_data :=
    coalesce(new.raw_app_meta_data, '{}'::jsonb) || '{"invite_required": true}'::jsonb;
  return new;
end;
$$;

revoke execute on function public.require_invite_code() from public, anon, authenticated;

create trigger on_auth_user_require_invite
  before insert on auth.users
  for each row execute function public.require_invite_code();

-- ---------------------------------------------------------------------------
-- redeem_invite_code(code): uses one redemption of `code` for the caller,
-- records it in profiles.invite_code_used and clears invite_required.
-- Returns 'ok', 'invalid', 'expired' or 'used_up'.
--
-- A caller who doesn't need a code (an existing user, or one who already
-- redeemed and is retrying the welcome step) gets 'ok' and uses nothing.
--
-- security definer (ADR 0012): it writes auth.users and a table users have no
-- grant on. Both rows are locked, so two redemptions at once can't go past
-- max_uses or use two codes for one user.
-- ---------------------------------------------------------------------------
create function public.redeem_invite_code(code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid        uuid := auth.uid();
  required   boolean;
  normalized text := upper(btrim(coalesce(redeem_invite_code.code, '')));
  invite     public.invite_codes;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select coalesce((u.raw_app_meta_data ->> 'invite_required')::boolean, false)
    into required
  from auth.users u
  where u.id = uid
  for update;
  if not coalesce(required, false) then
    return 'ok';
  end if;

  select * into invite
  from public.invite_codes c
  where c.code = normalized
  for update;
  if not found then
    return 'invalid';
  end if;
  if invite.expires_at is not null and invite.expires_at <= now() then
    return 'expired';
  end if;
  if invite.uses >= invite.max_uses then
    return 'used_up';
  end if;

  update public.invite_codes c set uses = c.uses + 1 where c.code = invite.code;
  update public.profiles p set invite_code_used = invite.code where p.user_id = uid;
  update auth.users u
     set raw_app_meta_data = u.raw_app_meta_data - 'invite_required'
   where u.id = uid;

  return 'ok';
end;
$$;

revoke execute on function public.redeem_invite_code(text) from public, anon;
grant execute on function public.redeem_invite_code(text) to authenticated;
