-- Open sign-ups (#89, ADR 0013): removes the invite gate added in #76
-- (20261230180007_invite_codes.sql, ADR 0012). Anyone can sign up and go
-- straight from the welcome step to the app.
--
-- public.invite_codes and public.redeem_invite_code stay for now: for about a
-- minute after the merge, the previously deployed code still calls the
-- function on every welcome submit. With no flag left it returns 'ok' and uses
-- nothing. A follow-up migration drops both. profiles.invite_code_used stays.

-- Stop flagging new accounts. Dropped before the backfill below, so no account
-- can be flagged after it runs.
drop trigger on_auth_user_require_invite on auth.users;
drop function public.require_invite_code();

-- Clear the flag from everyone who signed up while the gate was live, so
-- they can finish the welcome step. Their next token no longer carries it.
update auth.users
   set raw_app_meta_data = raw_app_meta_data - 'invite_required'
 where raw_app_meta_data ? 'invite_required';
