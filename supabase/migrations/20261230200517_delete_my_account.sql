-- Account deletion (#78, ADR 0014, SPEC §10): a signed-in user deletes their
-- own auth user. Every public table references auth.users with
-- `on delete cascade`, so all their rows go with it; auth's own tables
-- (sessions, identities, refresh tokens…) cascade the same way.
--
-- security definer: users have no rights on auth.users. The function takes no
-- arguments and only ever deletes auth.uid(), so a caller can delete nobody
-- but themselves. No service-role key is involved.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
